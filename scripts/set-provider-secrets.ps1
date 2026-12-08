<#
.SYNOPSIS
  Saves the Razorpay and Shiprocket credentials for Cloud Functions in Firebase Secret Manager, after checking
  them against each provider. Secrets are typed here (hidden) and are never written to the repository.

.DESCRIPTION
  Step 1 (before deploying Functions):
    powershell -ExecutionPolicy Bypass -File scripts/set-provider-secrets.ps1 -Project sassy-de13e
  Sets RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET, SHIPROCKET_CREDENTIALS and SHIPPING_WEBHOOK_SECRET, and writes
  the (public) Razorpay key id into functions/.env.<project>.

  Step 2 (after deploying Functions, so the webhook endpoints accept the new secrets):
    powershell -ExecutionPolicy Bypass -File scripts/set-provider-secrets.ps1 -Project sassy-de13e -WebhookSetup
  Walks through the Razorpay and Shiprocket webhook settings and copies each token to the clipboard in turn.

  Use -SkipRazorpay or -SkipShiprocket to set up only one provider.
#>
param(
  [Parameter(Mandatory = $true)][string]$Project,
  [switch]$WebhookSetup,
  [switch]$SkipRazorpay,
  [switch]$SkipShiprocket
)
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$functionsBase = "https://asia-south1-$Project.cloudfunctions.net"
$envFile = Join-Path $PSScriptRoot "..\functions\.env.$Project"

function Read-SecretText([string]$Prompt) {
  $secure = Read-Host -Prompt $Prompt -AsSecureString
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr).Trim() }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}

function New-WebhookToken {
  # 16 random bytes = 32 hex characters: strong, and short enough for dashboard token fields.
  $bytes = New-Object byte[] 16
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
  return -join ($bytes | ForEach-Object { $_.ToString('x2') })
}

function Set-FirebaseSecret([string]$Name, [string]$Value) {
  $file = Join-Path $env:TEMP ('sc-' + [guid]::NewGuid().ToString('N') + '.txt')
  try {
    [IO.File]::WriteAllText($file, $Value, (New-Object Text.UTF8Encoding $false))
    # --force answers the CLI's one question here: a secret first created by App Hosting (RAZORPAY_KEY_SECRET was)
    # is handed over to Functions. App Hosting does not read these secrets (apphosting.yaml has no secret entries).
    # The CLI prints only the new version's name, never the value, so its output stays visible for errors.
    & npx -y firebase-tools@15 functions:secrets:set $Name --data-file $file --project $Project --non-interactive --force
    if ($LASTEXITCODE -ne 0) { throw "Could not save $Name in Secret Manager (see the Firebase message above)." }
    Write-Host "  Saved $Name" -ForegroundColor Green
  }
  finally { Remove-Item $file -Force -ErrorAction SilentlyContinue }
}

function Get-FirebaseSecret([string]$Name) {
  $value = & npx -y firebase-tools@15 functions:secrets:access $Name --project $Project 2>$null
  if ($LASTEXITCODE -ne 0) { throw "Could not read $Name from Secret Manager." }
  return ($value -join "`n").Trim()
}

function Copy-ForPaste([string]$What, [string]$Value) {
  Read-Host "  Press Enter to copy the $What to the clipboard" | Out-Null
  Set-Clipboard -Value $Value
  Write-Host "  Copied. Paste it into the dashboard's field (Ctrl+V there, NOT in this window) and save." -ForegroundColor Yellow
  # Masked, so anything pasted here by mistake is not shown on screen.
  Read-Host '  When the dashboard has saved it, press Enter here' -AsSecureString | Out-Null
}

if ($WebhookSetup) {
  if (-not $SkipRazorpay) {
    Write-Host "`nRazorpay  (Dashboard -> Account & Settings -> Webhooks -> Add new webhook, in LIVE mode)" -ForegroundColor Cyan
    Write-Host "  Webhook URL:  $functionsBase/razorpayWebhook"
    Write-Host '  Active events: payment.authorized, payment.captured, payment.failed, order.paid, refund.processed, refund.failed'
    Copy-ForPaste 'Razorpay webhook secret' (Get-FirebaseSecret 'RAZORPAY_WEBHOOK_SECRET')
  }
  if (-not $SkipShiprocket) {
    Write-Host "`nShiprocket  (Settings -> API -> Webhooks)" -ForegroundColor Cyan
    Write-Host "  URL:   $functionsBase/shippingWebhook"
    Write-Host '  Enable the shipment status webhook and paste the token into the token / x-api-key field.'
    Copy-ForPaste 'Shiprocket webhook token' (Get-FirebaseSecret 'SHIPPING_WEBHOOK_SECRET')
  }
  Set-Clipboard -Value ' '
  Write-Host "`nDone. The clipboard has been cleared." -ForegroundColor Green
  return
}

if (-not $SkipRazorpay) {
  Write-Host "`nRazorpay" -ForegroundColor Cyan
  $keyId = (Read-Host '  Key id (rzp_live_... or rzp_test_...)').Trim()
  if ($keyId -notmatch '^rzp_(live|test)_[A-Za-z0-9]+$') { throw 'That does not look like a Razorpay key id.' }
  $keySecret = Read-SecretText '  Key secret (hidden)'
  $basic = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes("${keyId}:${keySecret}"))
  try {
    Invoke-RestMethod -Uri 'https://api.razorpay.com/v1/orders?count=1' -Headers @{ Authorization = "Basic $basic" } -TimeoutSec 20 | Out-Null
  }
  catch { throw 'Razorpay rejected this key id and secret. Check them under Account & Settings -> API Keys.' }
  Write-Host '  Razorpay accepted the key.' -ForegroundColor Green

  $hookSecret = Read-SecretText '  Webhook secret, if you already created a webhook (hidden; press Enter to generate one)'
  if (-not $hookSecret) { $hookSecret = New-WebhookToken }

  Set-FirebaseSecret 'RAZORPAY_KEY_SECRET' $keySecret
  Set-FirebaseSecret 'RAZORPAY_WEBHOOK_SECRET' $hookSecret
  $keySecret = $null; $hookSecret = $null

  if (Test-Path $envFile) {
    $lines = Get-Content $envFile
    if ($lines -match '^RAZORPAY_KEY_ID=') { $lines = $lines -replace '^RAZORPAY_KEY_ID=.*$', "RAZORPAY_KEY_ID=$keyId" }
    else { $lines += "RAZORPAY_KEY_ID=$keyId" }
    [IO.File]::WriteAllLines((Resolve-Path $envFile), $lines, (New-Object Text.UTF8Encoding $false))
    Write-Host "  Wrote the key id to functions/.env.$Project" -ForegroundColor Green
  }
  else { Write-Warning "functions/.env.$Project not found: set RAZORPAY_KEY_ID=$keyId there yourself." }
}

if (-not $SkipShiprocket) {
  Write-Host "`nShiprocket" -ForegroundColor Cyan
  $email = (Read-Host '  API user email').Trim()
  $password = Read-SecretText '  API user password (hidden)'
  try {
    $login = Invoke-RestMethod -Method Post -Uri 'https://apiv2.shiprocket.in/v1/external/auth/login' -ContentType 'application/json' `
      -Body (@{ email = $email; password = $password } | ConvertTo-Json) -TimeoutSec 20
  }
  catch { throw 'Shiprocket rejected this API user. Check it under Settings -> API (it must be the API user, not your main login).' }
  Write-Host '  Shiprocket accepted the API user.' -ForegroundColor Green

  $addresses = @()
  try {
    $pickup = Invoke-RestMethod -Uri 'https://apiv2.shiprocket.in/v1/external/settings/company/pickup' -Headers @{ Authorization = "Bearer $($login.token)" } -TimeoutSec 20
    $addresses = @($pickup.data.shipping_address | Where-Object { $_ })
  }
  catch { Write-Warning 'Could not list pickup addresses; enter them by hand.' }

  if ($addresses.Count -gt 0) {
    Write-Host '  Pickup addresses:'
    for ($i = 0; $i -lt $addresses.Count; $i++) { Write-Host ("   [{0}] {1}  ({2}, PIN {3})" -f ($i + 1), $addresses[$i].pickup_location, $addresses[$i].city, $addresses[$i].pin_code) }
    $choice = 1
    if ($addresses.Count -gt 1) { $choice = [int](Read-Host '  Number of the address parcels are picked up from') }
    if ($choice -lt 1 -or $choice -gt $addresses.Count) { throw 'No such pickup address.' }
    $pickupLocation = [string]$addresses[$choice - 1].pickup_location
    $pickupPin = [string]$addresses[$choice - 1].pin_code
  }
  else {
    $pickupLocation = (Read-Host '  Pickup location nickname (exactly as in Shiprocket -> Settings -> Pickup Addresses)').Trim()
    $pickupPin = (Read-Host '  Pickup PIN code').Trim()
  }
  if ($pickupPin -notmatch '^\d{6}$') { throw 'The pickup PIN code must be 6 digits.' }

  $credentials = @{ email = $email; password = $password; pickupLocation = $pickupLocation; pickupPin = $pickupPin } | ConvertTo-Json -Compress
  Set-FirebaseSecret 'SHIPROCKET_CREDENTIALS' $credentials
  Set-FirebaseSecret 'SHIPPING_WEBHOOK_SECRET' (New-WebhookToken)
  $password = $null; $credentials = $null
}

Write-Host "`nSecrets saved. Next: deploy Functions, then run this script again with -WebhookSetup." -ForegroundColor Green
