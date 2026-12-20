# Windows release signing. The private key and DPAPI-protected password stay outside the checkout.
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$keys = Join-Path $env:LOCALAPPDATA 'KiteRelay/field-signing'
New-Item -ItemType Directory -Path $keys -Force | Out-Null
$store = Join-Path $keys 'field.p12'
$pass = Join-Path $keys 'password.dpapi'
$apk = 'android/app/build/outputs/apk/release/app-release-unsigned.apk'
$signer = Join-Path $env:ANDROID_HOME 'build-tools/35.0.0/lib/apksigner.jar'
if (!(Test-Path $apk) -or !(Test-Path $signer)) { throw 'Build the Android release and install Android build-tools 35.0.0 first.' }
if ((Test-Path $store) -and !(Test-Path $pass)) { throw 'Restore the signing credential before continuing.' }
if (!(Test-Path $pass)) {
    $secret = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
    ConvertTo-SecureString -String $secret -AsPlainText -Force | ConvertFrom-SecureString | Set-Content -LiteralPath $pass
}
$protected = Get-Content -LiteralPath $pass | ConvertTo-SecureString
$env:KR_SIGN_PASS = [Net.NetworkCredential]::new('', $protected).Password
try {
    if (!(Test-Path $store)) {
        & keytool -genkeypair -keystore $store -storetype PKCS12 -storepass:env KR_SIGN_PASS -alias field -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=KiteRelay Field'
        if ($LASTEXITCODE) {throw 'Unable to create signing key.'}
    }
    $out = 'android/KiteRelay-Field.apk'
    & java -jar $signer sign --ks $store --ks-pass env:KR_SIGN_PASS --ks-key-alias field --out $out $apk
    if ($LASTEXITCODE) {throw 'APK signing failed.'}
    & java -jar $signer verify --verbose $out
    if ($LASTEXITCODE) {throw 'APK verification failed.'}
    Get-FileHash $out
} finally {
    Remove-Item Env:KR_SIGN_PASS
}
