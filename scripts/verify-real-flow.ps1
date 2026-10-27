# scripts/verify-real-flow.ps1
# Full End-to-End Real Flow Verification Script for Feature 6A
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
$adminToken = Get-UserToken "test.admin"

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

# 1. Add beneficiary test.customer2
$addBenJson = '{"email":"test.customer2@example.com","nickname":"CustomerTwo"}'
$res1 = Invoke-ApiCurl "1. Add Beneficiary (test.customer2)" "$backendUrl/api/beneficiaries" "POST" $custToken $addBenJson
$benData = $res1.Body | ConvertFrom-Json
$beneficiaryId = $benData.id
if (-not $beneficiaryId) {
    # If already exists from earlier run, fetch it
    $benList = Invoke-RestMethod -Uri "$backendUrl/api/beneficiaries" -Method Get -Headers @{ Authorization = "Bearer $custToken" }
    $beneficiaryId = $benList.content[0].id
    Write-Host "Using existing Beneficiary ID: $beneficiaryId"
}

# 2. Small transfer that completes (50,000 paise = 500 INR)
$idemSmall = "idem-small-" + [System.Guid]::NewGuid().ToString()
$smallPayload = "{`"beneficiaryId`":`"$beneficiaryId`",`"amountMinor`":50000,`"note`":`"Lunch payment`"}"
$res2 = Invoke-ApiCurl "2. Small Transfer (50,000 minor units -> Low Risk / Completes)" "$backendUrl/api/transfers" "POST" $custToken $smallPayload $idemSmall

# Wait 2 seconds for outbox poller & kafka consumer to execute
Start-Sleep -Seconds 2

# Check sender transactions
Invoke-ApiCurl "2b. Sender Transactions List (Verify COMPLETED transfer)" "$backendUrl/api/transactions" "GET" $custToken

# 3. Transfer above the amount threshold that becomes HELD (2,600,000 paise = 26,000 INR > 25,000 INR threshold)
$idemHeld = "idem-held-" + [System.Guid]::NewGuid().ToString()
$heldPayload = "{`"beneficiaryId`":`"$beneficiaryId`",`"amountMinor`":2600000,`"note`":`"High value transfer`"}"
$res3 = Invoke-ApiCurl "3. High Value Transfer (2,600,000 minor units -> HELD for review)" "$backendUrl/api/transfers" "POST" $custToken $heldPayload $idemHeld

# Wait 2 seconds for fraud evaluation and alert creation
Start-Sleep -Seconds 2

# 4. Admin alert list and detail with explained rules
$res4List = Invoke-ApiCurl "4a. Admin Fraud Alert List (GET /api/admin/fraud-alerts?status=OPEN)" "$backendUrl/api/admin/fraud-alerts?status=OPEN" "GET" $adminToken
$listData = $res4List.Body | ConvertFrom-Json
$alertId = $listData.content[0].id

$res4Detail = Invoke-ApiCurl "4b. Admin Fraud Alert Detail (GET /api/admin/fraud-alerts/$alertId)" "$backendUrl/api/admin/fraud-alerts/$alertId" "GET" $adminToken

# 5. Admin Approve
$approvePayload = '{"note":"Customer phone verified by admin"}'
$res5 = Invoke-ApiCurl "5. Admin Approve (POST /api/admin/fraud-alerts/$alertId/approve)" "$backendUrl/api/admin/fraud-alerts/$alertId/approve" "POST" $adminToken $approvePayload

# 6. A second held transfer rejected
$idemReject = "idem-reject-" + [System.Guid]::NewGuid().ToString()
$rejectPayload = "{`"beneficiaryId`":`"$beneficiaryId`",`"amountMinor`":2600000,`"note`":`"Second high value transfer to reject`"}"
$res6Init = Invoke-ApiCurl "6a. Second High Value Transfer (2,600,000 minor units -> HELD)" "$backendUrl/api/transfers" "POST" $custToken $rejectPayload $idemReject

Start-Sleep -Seconds 2

$openAlerts = Invoke-RestMethod -Uri "$backendUrl/api/admin/fraud-alerts?status=OPEN" -Method Get -Headers @{ Authorization = "Bearer $adminToken" }
$secondAlertId = $openAlerts.content[0].id

$rejectPayload = '{"note":"Suspected fraud, transfer rejected and hold reversed"}'
$res6Reject = Invoke-ApiCurl "6b. Admin Reject (POST /api/admin/fraud-alerts/$secondAlertId/reject)" "$backendUrl/api/admin/fraud-alerts/$secondAlertId/reject" "POST" $adminToken $rejectPayload

# 7. Repeated decision returning 409
$repeatPayload = '{"note":"Attempting duplicate decision"}'
$res7 = Invoke-ApiCurl "7. Repeated Decision on Alert (POST /api/admin/fraud-alerts/$secondAlertId/reject -> Expect 409)" "$backendUrl/api/admin/fraud-alerts/$secondAlertId/reject" "POST" $adminToken $repeatPayload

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
WHERE la.type = 'SYSTEM' OR up.email IN ('test.customer@example.com', 'test.customer2@example.com')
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
