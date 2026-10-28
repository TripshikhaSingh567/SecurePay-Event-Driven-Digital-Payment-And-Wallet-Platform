# scripts/verify-platform-flow.ps1
# Feature 8A Platform Verification Script: Notifications, Audit, Admin Lists, Health, Config, Maintenance Mode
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

# Ensure user profiles exist in backend
Invoke-RestMethod -Uri "$backendUrl/api/me" -Method Get -Headers @{ Authorization = "Bearer $custToken" } | Out-Null
Invoke-RestMethod -Uri "$backendUrl/api/me" -Method Get -Headers @{ Authorization = "Bearer $adminToken" } | Out-Null

# Fund test.customer wallet with 10,000 INR if needed
& powershell -ExecutionPolicy Bypass -File "$PSScriptRoot/dev-fund-wallet.ps1" -Email "test.customer@example.com" -AmountMinor 1000000 | Out-Null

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

    $outputStr = $raw -join "`n"
    Write-Host $outputStr

    return $raw
}

# 1. Setup Beneficiary for customer transfer
$addBenJson = '{"email":"test.customer2@example.com","nickname":"CustomerTwo"}'
$resBen = & curl.exe -s -X POST "$backendUrl/api/beneficiaries" -H "Authorization: Bearer $custToken" -H "Content-Type: application/json" -d $addBenJson
$benData = $resBen | ConvertFrom-Json -ErrorAction SilentlyContinue
$beneficiaryId = if ($benData -and $benData.id) { $benData.id } else {
    $benList = Invoke-RestMethod -Uri "$backendUrl/api/beneficiaries" -Method Get -Headers @{ Authorization = "Bearer $custToken" }
    $benList.content[0].id
}

# 2. Notifications after a small transfer
$idemTransfer = "idem-tf-" + [System.Guid]::NewGuid().ToString()
$transferBody = "{`"beneficiaryId`":`"$beneficiaryId`",`"amountMinor`":5000,`"note`":`"Small coffee`"}"
Invoke-ApiCurl "2a. Perform Small Transfer (50.00 INR = 5000 paise)" "$backendUrl/api/transfers" "POST" $custToken $transferBody $idemTransfer

Start-Sleep -Seconds 3

Invoke-ApiCurl "2b. Customer Notifications (GET /api/notifications)" "$backendUrl/api/notifications" "GET" $custToken
Invoke-ApiCurl "2c. Customer Unread Notification Count (GET /api/notifications/unread-count)" "$backendUrl/api/notifications/unread-count" "GET" $custToken

# 3. GET /api/admin/audit-logs with a filter
Invoke-ApiCurl "3. Admin Audit Logs Filtered by Action (GET /api/admin/audit-logs?action=TRANSFER_INITIATED)" "$backendUrl/api/admin/audit-logs?action=TRANSFER_INITIATED" "GET" $adminToken

# 4. GET /api/admin/users
Invoke-ApiCurl "4. Admin Users List (GET /api/admin/users?page=0&size=5)" "$backendUrl/api/admin/users?page=0&size=5" "GET" $adminToken

# 5. GET /api/admin/health
Invoke-ApiCurl "5. Admin System Health (GET /api/admin/health)" "$backendUrl/api/admin/health" "GET" $adminToken

# 6. PUT /api/admin/config/transfer.max_amount_minor with a valid and an invalid value
$validConfigJson = '{"value":"2000000"}'
Invoke-ApiCurl "6a. Admin Update Config - Valid Value (2,000,000 paise)" "$backendUrl/api/admin/config/transfer.max_amount_minor" "PUT" $adminToken $validConfigJson

$invalidConfigJson = '{"value":"-500"}'
Invoke-ApiCurl "6b. Admin Update Config - Invalid Value (-500 paise, expect 400)" "$backendUrl/api/admin/config/transfer.max_amount_minor" "PUT" $adminToken $invalidConfigJson

# Reset back to original
$resetConfigJson = '{"value":"1000000"}'
& curl.exe -s -X PUT "$backendUrl/api/admin/config/transfer.max_amount_minor" -H "Authorization: Bearer $adminToken" -H "Content-Type: application/json" -d $resetConfigJson | Out-Null

# 7. Maintenance mode on (money endpoint returns 503) and then off
$maintOnJson = '{"value":"true"}'
Invoke-ApiCurl "7a. Turn Maintenance Mode ON (PUT /api/admin/config/ops.maintenance_mode)" "$backendUrl/api/admin/config/ops.maintenance_mode" "PUT" $adminToken $maintOnJson

$idemMaint = "idem-maint-" + [System.Guid]::NewGuid().ToString()
$maintTransferBody = "{`"beneficiaryId`":`"$beneficiaryId`",`"amountMinor`":1000,`"note`":`"During maintenance`"}"
Invoke-ApiCurl "7b. Money Endpoint Blocked during Maintenance Mode (Expect HTTP 503)" "$backendUrl/api/transfers" "POST" $custToken $maintTransferBody $idemMaint

$maintOffJson = '{"value":"false"}'
Invoke-ApiCurl "7c. Turn Maintenance Mode OFF (PUT /api/admin/config/ops.maintenance_mode)" "$backendUrl/api/admin/config/ops.maintenance_mode" "PUT" $adminToken $maintOffJson
