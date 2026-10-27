# scripts/dev-seed-keycloak.ps1
# Seeds local Keycloak development users: test.customer and test.merchant
# Reads configuration from environment variables or root .env file.
# NEVER prints passwords or tokens.

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Net.Http

Write-Host "`n=== Seeding Keycloak Development Users ===" -ForegroundColor Cyan

# 1. Resolve configuration from Environment or .env
$keycloakUrl = if ($env:KEYCLOAK_URL) { $env:KEYCLOAK_URL } else { "http://localhost:8080" }
$adminUser = $env:KEYCLOAK_ADMIN
$adminPass = $env:KEYCLOAK_ADMIN_PASSWORD
$devUserPass = $env:DEV_USER_PASSWORD

if (Test-Path "$PSScriptRoot/../.env") {
    $envLines = Get-Content "$PSScriptRoot/../.env"
    foreach ($line in $envLines) {
        $trimmed = $line.Trim()
        if ($trimmed.StartsWith("#") -or $trimmed -eq "") { continue }
        if (-not $adminUser -and $trimmed -match '^KEYCLOAK_ADMIN=(.*)$') {
            $adminUser = $matches[1].Trim()
        }
        if (-not $adminPass -and $trimmed -match '^KEYCLOAK_ADMIN_PASSWORD=(.*)$') {
            $adminPass = $matches[1].Trim()
        }
        if (-not $devUserPass -and $trimmed -match '^DEV_USER_PASSWORD=(.*)$') {
            $devUserPass = $matches[1].Trim()
        }
    }
}

if (-not $adminUser) { $adminUser = "admin" }
if (-not $adminPass) { $adminPass = "admin_local_dev_password_change_me" }
if (-not $devUserPass) { $devUserPass = "Dev_Test_P@ssw0rd_123!" }

# 2. Obtain Keycloak Admin Access Token
try {
    $tokenResponse = Invoke-RestMethod -Uri "$keycloakUrl/realms/master/protocol/openid-connect/token" `
        -Method Post `
        -ContentType "application/x-www-form-urlencoded" `
        -Body @{
            client_id = "admin-cli"
            username = $adminUser
            password = $adminPass
            grant_type = "password"
        }
    $adminToken = $tokenResponse.access_token
} catch {
    Write-Host "[ERROR] Failed to authenticate as admin on $keycloakUrl : $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

$headers = @{
    Authorization = "Bearer $adminToken"
    "Content-Type" = "application/json"
}

# 3. Helper function to seed or update a user
function Seed-KeycloakUser {
    param (
        [string]$Username,
        [string]$Email,
        [string]$FirstName,
        [string]$LastName,
        [string]$RoleName
    )

    $realm = "securepay"
    Write-Host -NoNewline "Processing user [$Username] (Role: $RoleName)... "

    # Check if user already exists
    $existingUsers = @(Invoke-RestMethod -Uri "$keycloakUrl/admin/realms/$realm/users?username=$Username&exact=true" `
        -Method Get -Headers $headers) | Where-Object { $_ -and $_.id }
    if ($existingUsers.Count -eq 0) {
        $existingUsers = @(Invoke-RestMethod -Uri "$keycloakUrl/admin/realms/$realm/users?email=$Email&exact=true" `
            -Method Get -Headers $headers) | Where-Object { $_ -and $_.id }
    }

    $userId = $null
    if ($existingUsers.Count -gt 0) {
        $userId = $existingUsers[0].id
        # Update user attributes and credentials
        $updateBody = @{
            username = $Username
            email = $Email
            firstName = $FirstName
            lastName = $LastName
            enabled = $true
            emailVerified = $true
            requiredActions = @()
        } | ConvertTo-Json
        Invoke-RestMethod -Uri "$keycloakUrl/admin/realms/$realm/users/$userId" `
            -Method Put -Headers $headers -Body $updateBody

        $pwdBody = @{
            type = "password"
            value = $devUserPass
            temporary = $false
        } | ConvertTo-Json
        Invoke-RestMethod -Uri "$keycloakUrl/admin/realms/$realm/users/$userId/reset-password" `
            -Method Put -Headers $headers -Body $pwdBody
    } else {
        # Create user
        $createBody = @{
            username = $Username
            email = $Email
            firstName = $FirstName
            lastName = $LastName
            enabled = $true
            emailVerified = $true
            requiredActions = @()
            credentials = @(
                @{
                    type = "password"
                    value = $devUserPass
                    temporary = $false
                }
            )
        } | ConvertTo-Json -Depth 5
        
        $handler = [System.Net.Http.HttpClientHandler]::new()
        $handler.AllowAutoRedirect = $false
        $httpClient = [System.Net.Http.HttpClient]::new($handler)
        $content = [System.Net.Http.StringContent]::new($createBody, [System.Text.Encoding]::UTF8, "application/json")
        $httpClient.DefaultRequestHeaders.Authorization = [System.Net.Http.Headers.AuthenticationHeaderValue]::new("Bearer", $adminToken)
        $resp = $httpClient.PostAsync("$keycloakUrl/admin/realms/$realm/users", $content).Result
        if (-not $resp.IsSuccessStatusCode) {
            $errContent = $resp.Content.ReadAsStringAsync().Result
            throw "Failed to create user: $($resp.StatusCode) $errContent"
        }
        $location = $resp.Headers.Location
        if ($location) {
            $userId = ($location.ToString() -split "/")[-1]
        } else {
            $createdUsers = @(Invoke-RestMethod -Uri "$keycloakUrl/admin/realms/$realm/users?username=$Username&exact=true" `
                -Method Get -Headers $headers) | Where-Object { $_ -and $_.id }
            $userId = $createdUsers[0].id
        }
        $httpClient.Dispose()
    }

    # Fetch role representation
    $role = Invoke-RestMethod -Uri "$keycloakUrl/admin/realms/$realm/roles/$RoleName" `
        -Method Get -Headers $headers

    # Assign role
    $roleJson = "[ $($role | ConvertTo-Json) ]"
    Invoke-RestMethod -Uri "$keycloakUrl/admin/realms/$realm/users/$userId/role-mappings/realm" `
        -Method Post -Headers $headers -Body $roleJson

    Write-Host "PASS (ID: $($userId.Substring(0,8))...)" -ForegroundColor Green
}

# 4. Seed test.customer and test.merchant
try {
    Seed-KeycloakUser -Username "test.customer" -Email "test.customer@example.com" `
        -FirstName "Test" -LastName "Customer" -RoleName "CUSTOMER"

    Seed-KeycloakUser -Username "test.merchant" -Email "test.merchant@example.com" `
        -FirstName "Test" -LastName "Merchant" -RoleName "MERCHANT"

    Seed-KeycloakUser -Username "test.customer2" -Email "test.customer2@example.com" `
        -FirstName "Second" -LastName "Customer" -RoleName "CUSTOMER"

    Seed-KeycloakUser -Username "test.admin" -Email "test.admin@example.com" `
        -FirstName "System" -LastName "Admin" -RoleName "ADMIN"

    Write-Host "============================================" -ForegroundColor Cyan
    Write-Host -NoNewline "Verifying dev token issuance via [securepay-dev]... "
    $devTokenResponse = Invoke-RestMethod -Uri "$keycloakUrl/realms/securepay/protocol/openid-connect/token" `
        -Method Post `
        -ContentType "application/x-www-form-urlencoded" `
        -Body @{
            client_id = "securepay-dev"
            grant_type = "password"
            username = "test.customer"
            password = $devUserPass
        }
    if ($devTokenResponse.access_token) {
        Write-Host "PASS (Token verified)" -ForegroundColor Green
    }
    Write-Host "KEYCLOAK DEV SEED COMPLETED SUCCESSFULLY!`n" -ForegroundColor Green
    Write-Host "Note: Use 'securepay-dev' (LOCAL DEV ONLY) for password grant tokens in CLI/scripts." -ForegroundColor Yellow
    Write-Host "      'securepay-web' enforces Authorization Code + PKCE (password grant disabled).`n" -ForegroundColor Yellow
} catch {
    $errorMsg = $_.Exception.Message
    if ($_.Exception.Response) {
        $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
        $errorMsg += " | Details: " + $reader.ReadToEnd()
    }
    Write-Host "`n[ERROR] Seeding failed: $errorMsg`n$($_.ScriptStackTrace)" -ForegroundColor Red
    exit 1
}
