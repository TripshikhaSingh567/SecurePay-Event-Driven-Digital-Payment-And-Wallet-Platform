# scripts/verify-infra.ps1
# Verifies health of PostgreSQL, Keycloak, Mailpit, and Kafka infrastructure

$ErrorActionPreference = "Continue"

Write-Host "`n=== Verifying SecurePay Infrastructure ===" -ForegroundColor Cyan
$allPassed = $true

# 1. PostgreSQL Check
Write-Host -NoNewline "[PostgreSQL (port 5432)]... "
try {
    $pgReady = docker exec securepay-postgres pg_isready -U securepay_admin -d securepay 2>&1
    if ($LASTEXITCODE -eq 0) {
        Write-Host "PASS (Database ready: securepay)" -ForegroundColor Green
    } else {
        Write-Host "FAIL ($pgReady)" -ForegroundColor Red
        $allPassed = $false
    }
} catch {
    Write-Host "FAIL ($($_.Exception.Message))" -ForegroundColor Red
    $allPassed = $false
}

# 2. Keycloak Realm Well-Known Check
Write-Host -NoNewline "[Keycloak (realm: securepay)]... "
try {
    $kcResponse = Invoke-WebRequest -Uri "http://localhost:8080/realms/securepay/.well-known/openid-configuration" -UseBasicParsing -TimeoutSec 10 -ErrorAction Stop
    if ($kcResponse.StatusCode -eq 200) {
        Write-Host "PASS (HTTP 200 - Realm Active)" -ForegroundColor Green
    } else {
        Write-Host "FAIL (Status: $($kcResponse.StatusCode))" -ForegroundColor Red
        $allPassed = $false
    }
} catch {
    Write-Host "FAIL ($($_.Exception.Message))" -ForegroundColor Red
    $allPassed = $false
}

# 3. Mailpit API Check
Write-Host -NoNewline "[Mailpit (port 8025/1025)]... "
try {
    $mailResponse = Invoke-WebRequest -Uri "http://localhost:8025/api/v1/info" -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop
    if ($mailResponse.StatusCode -eq 200) {
        Write-Host "PASS (HTTP 200 - API Ready)" -ForegroundColor Green
    } else {
        Write-Host "FAIL (Status: $($mailResponse.StatusCode))" -ForegroundColor Red
        $allPassed = $false
    }
} catch {
    Write-Host "FAIL ($($_.Exception.Message))" -ForegroundColor Red
    $allPassed = $false
}

# 4. Kafka Topics Check
Write-Host -NoNewline "[Apache Kafka (KRaft)]... "
try {
    $kafkaOut = docker exec securepay-kafka /opt/kafka/bin/kafka-topics.sh --bootstrap-server localhost:9092 --list 2>&1
    if ($LASTEXITCODE -eq 0) {
        $topics = ($kafkaOut -split "`r?`n" | Where-Object { $_ -ne "" }) -join ", "
        Write-Host "PASS (Topics: $topics)" -ForegroundColor Green
    } else {
        Write-Host "FAIL ($kafkaOut)" -ForegroundColor Red
        $allPassed = $false
    }
} catch {
    Write-Host "FAIL ($($_.Exception.Message))" -ForegroundColor Red
    $allPassed = $false
}

Write-Host "============================================" -ForegroundColor Cyan
if ($allPassed) {
    Write-Host "ALL INFRASTRUCTURE SERVICES PASSED!`n" -ForegroundColor Green
    exit 0
} else {
    Write-Host "ONE OR MORE INFRASTRUCTURE SERVICES FAILED!`n" -ForegroundColor Red
    exit 1
}
