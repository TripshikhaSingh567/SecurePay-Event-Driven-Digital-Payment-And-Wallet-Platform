# scripts/verify-merchant-flow.ps1
# End-to-End Real Flow Verification Script for Phase 5 (Merchant Backend)
# Uses curl.exe directly. Never prints secrets, tokens, or passwords.

$ErrorActionPreference = "Stop"

$keycloakUrl = "http://localhost:8080"
$backendUrl = "http://localhost:8081"
$devUserPass = if ($env:DEV_USER_PASSWORD) { $env:DEV_USER_PASSWORD } else { "Dev_Test_P@ssw0rd_123!" }

if (Test-Path "$PSScriptRoot/../.env") {
    $envLines = Get-Content "$PSScriptRoot/../.env"
    foreach ($line in $envLines) {
        $trimmed = $line.Trim()
        if ($trimmed.StartsWith("#") -or $trimmed -eq "") { continue }
        if ($trimmed -match '^DEV_USER_PASSWORD=(.*)$') {
            $devUserPass = $matches[1].Trim()
        }
    }
}

function Get-UserToken($username) {
    $resp = Invoke-RestMethod -Uri "$keycloakUrl/realms/securepay/protocol/openid-connect/token" `
        -Method Post `
        -ContentType "application/x-www-form-urlencoded" `
        -Body @{
            client_id = "securepay-dev"
            grant_type = "password"
            username = $username
            password = $devUserPass
        }
    return $resp.access_token
}

$custToken = Get-UserToken "test.customer"
$merchToken = Get-UserToken "test.merchant"

# Ensure user profiles exist in backend
Invoke-RestMethod -Uri "$backendUrl/api/me" -Method Get -Headers @{ Authorization = "Bearer $custToken" } | Out-Null
Invoke-RestMethod -Uri "$backendUrl/api/me" -Method Get -Headers @{ Authorization = "Bearer $merchToken" } | Out-Null

function Invoke-ApiCurl($title, $url, $method, $token, $bodyJson = $null, $idemKey = $null) {
    Write-Host "`n========================================================" -ForegroundColor Cyan
    Write-Host ">>> $title" -ForegroundColor Yellow
    Write-Host "========================================================" -ForegroundColor Cyan

    $argsList = @("-i", "-s", "-X", $method, $url, "-H", "Authorization: Bearer $token")
    if ($idemKey) {
        $argsList += @("-H", "Idempotency-Key: $idemKey")
    }

    $tempFile = $null
    if ($bodyJson) {
        $tempFile = [System.IO.Path]::GetTempFileName()
        [System.IO.File]::WriteAllText($tempFile, $bodyJson, [System.Text.Encoding]::UTF8)
        $argsList += @("-H", "Content-Type: application/json", "--data-binary", "@$tempFile")
    }

    $raw = & curl.exe @argsList
    if ($tempFile) {
        Remove-Item $tempFile -Force -ErrorAction SilentlyContinue
    }

    $statusLine = $raw | Where-Object { $_ -match '^HTTP/' } | Select-Object -First 1
    Write-Host "Status: $statusLine" -ForegroundColor Green

    $inBody = $false
    $bodyLines = @()
    foreach ($l in $raw) {
        if ($inBody) {
            $bodyLines += $l
        } elseif ($l.Trim() -eq "") {
            $inBody = $true
        }
    }
    $body = $bodyLines -join "`n"
    Write-Host "Body: $body"

    return @{ StatusLine = $statusLine; Body = $body }
}

# 1. Merchant creates payment request
$idemPR = "idem-pr-" + [System.Guid]::NewGuid().ToString()
$createPRJson = '{"amountMinor":150000,"reference":"INV-2026-001","description":"Consulting services","expiresInMinutes":60}'
$res1 = Invoke-ApiCurl "1. Create Payment Request (POST /api/merchant/payment-requests)" "$backendUrl/api/merchant/payment-requests" "POST" $merchToken $createPRJson $idemPR
$prData = $res1.Body | ConvertFrom-Json
$prCode = $prData.code
Write-Host "Payment Request Code: $prCode" -ForegroundColor Cyan

# 2. Customer looks up payment request by code
$res2 = Invoke-ApiCurl "2. Customer Lookup Payment Request (GET /api/payment-requests/$prCode)" "$backendUrl/api/payment-requests/$prCode" "GET" $custToken

# 3. Customer pays payment request
$idemPay = "idem-pay-" + [System.Guid]::NewGuid().ToString()
$res3 = Invoke-ApiCurl "3. Customer Pays Payment Request (POST /api/payment-requests/$prCode/pay)" "$backendUrl/api/payment-requests/$prCode/pay" "POST" $custToken $null $idemPay
$payData = $res3.Body | ConvertFrom-Json
$txId = $payData.transactionId

# Wait 3 seconds for outbox poller and kafka consumer to complete saga
Start-Sleep -Seconds 3

# 4. Merchant payments list and detail
$res4List = Invoke-ApiCurl "4a. Merchant Payments List (GET /api/merchant/payments)" "$backendUrl/api/merchant/payments" "GET" $merchToken
$res4Detail = Invoke-ApiCurl "4b. Merchant Payment Detail (GET /api/merchant/payments/$txId)" "$backendUrl/api/merchant/payments/$txId" "GET" $merchToken

# 5. Merchant summary
$res5Summary = Invoke-ApiCurl "5. Merchant Summary (GET /api/merchant/summary)" "$backendUrl/api/merchant/summary" "GET" $merchToken

# 6. Merchant partial refund (50,000 paise out of 150,000)
$idemRefund = "idem-ref-" + [System.Guid]::NewGuid().ToString()
$refundJson = '{"amountMinor":50000,"reason":"Customer requested partial refund","notes":"Approved by manager"}'
$res6Refund = Invoke-ApiCurl "6. Partial Refund 500 INR (POST /api/merchant/payments/$txId/refunds)" "$backendUrl/api/merchant/payments/$txId/refunds" "POST" $merchToken $refundJson $idemRefund

# 7. Over-refund returning 422
$idemOverRefund = "idem-overref-" + [System.Guid]::NewGuid().ToString()
$overRefundJson = '{"amountMinor":150000,"reason":"Attempting refund exceeding refundable balance"}'
$res7OverRefund = Invoke-ApiCurl "7. Over-Refund Expect 422 (POST /api/merchant/payments/$txId/refunds)" "$backendUrl/api/merchant/payments/$txId/refunds" "POST" $merchToken $overRefundJson $idemOverRefund

# 8. Check merchant summary and payment detail after refund
Invoke-ApiCurl "8a. Merchant Payment Detail After Refund (GET /api/merchant/payments/$txId)" "$backendUrl/api/merchant/payments/$txId" "GET" $merchToken
Invoke-ApiCurl "8b. Merchant Summary After Refund (GET /api/merchant/summary)" "$backendUrl/api/merchant/summary" "GET" $merchToken

Write-Host "`n========================================================" -ForegroundColor Cyan
Write-Host ">>> SQL: Balances and Double-Entry Equilibrium" -ForegroundColor Yellow
Write-Host "========================================================" -ForegroundColor Cyan

$sqlQuery = @"
SELECT 
    la.id AS account_id,
    la.type,
    la.code,
    up.email,
    la.balance_minor,
    ROUND(la.balance_minor / 100.0, 2) AS balance_inr
FROM ledger_account la
LEFT JOIN user_profile up ON la.owner_user_id = up.id
WHERE la.type = 'SYSTEM' OR up.email IN ('test.customer@example.com', 'test.merchant@example.com')
ORDER BY la.type, up.email;

SELECT 
    direction,
    COUNT(*) as entry_count,
    SUM(amount_minor) as sum_minor,
    ROUND(SUM(amount_minor) / 100.0, 2) as sum_inr
FROM ledger_entry
GROUP BY direction;
"@

$sqlResult = $sqlQuery | docker exec -i securepay-postgres psql -U securepay_admin -d securepay
Write-Host $sqlResult
