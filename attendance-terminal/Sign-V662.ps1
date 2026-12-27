# Sign only with the original Hasani attendance signing key. No secrets are written to the script.
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$roots = @($env:ANDROID_HOME,$env:ANDROID_SDK_ROOT,"$env:LOCALAPPDATA\Android\Sdk",'C:\Android\Sdk','C:\AndroidSDK','C:\Android-SDK') | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -Unique
$candidates = foreach($root in $roots) {
    $buildTools=Join-Path $root 'build-tools'
    if(Test-Path -LiteralPath $buildTools) {
        Get-ChildItem -LiteralPath $buildTools -Directory | Where-Object {
            (Test-Path -LiteralPath (Join-Path $_.FullName 'apksigner.bat')) -and
            (Test-Path -LiteralPath (Join-Path $_.FullName 'aapt.exe')) -and
            (Test-Path -LiteralPath (Join-Path $_.FullName 'zipalign.exe')) -and
            ($_.Name -match '^\d+\.\d+\.\d+$')
        }
    }
}
$bt=$candidates | Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1
if(-not $bt){ throw 'Android SDK Build Tools with apksigner, aapt and zipalign are required.' }
$signer=Join-Path $bt.FullName 'apksigner.bat'
$aapt=Join-Path $bt.FullName 'aapt.exe'
$align=Join-Path $bt.FullName 'zipalign.exe'
$apk=Join-Path $PSScriptRoot 'Hasani-Smart-Attendance-V6.6.2-UNSIGNED.apk'
if(-not (Test-Path -LiteralPath $apk)){throw 'Keep this script beside the V6.6.2 unsigned APK from the build artifact.'}
$checksums=Join-Path $PSScriptRoot 'SHA256SUMS.txt'
if(-not (Test-Path -LiteralPath $checksums)){throw 'Missing APK checksum file.'}
$expected=((Get-Content -LiteralPath $checksums -TotalCount 1) -split '\s+')[0]
if($expected -notmatch '^[a-fA-F0-9]{64}$' -or (Get-FileHash -LiteralPath $apk -Algorithm SHA256).Hash -ine $expected){throw 'Unsigned APK checksum mismatch.'}
$badging = & $aapt dump badging $apk
if($LASTEXITCODE -ne 0 -or -not ($badging -match "package: name='com.hasani.attendance.test' versionCode='38' versionName='6.6.2'")){throw 'Wrong APK package or version.'}
& $align -c -p 4 $apk
if($LASTEXITCODE -ne 0){throw 'Unsigned APK is not aligned.'}
function Certificate($path){
    $lines=& $signer verify --verbose --print-certs $path
    if($LASTEXITCODE -ne 0){throw 'APK signature verification failed.'}
    $sha=@($lines | ForEach-Object { if($_ -match '^Signer #[0-9]+ certificate SHA-256 digest: ([a-fA-F0-9]{64})$'){$Matches[1]} })
    if($sha.Count -ne 1){throw 'Expected exactly one signing certificate.'}
    return $sha[0]
}
# A private user-specific config (not tracked in Git) or explicitly configured
# environment values supply the original key. No password is stored here.
$keystore=$env:HASANI_RELEASE_KEYSTORE
$alias=$env:HASANI_RELEASE_ALIAS
$config=Join-Path $PSScriptRoot 'Signing-Config.json'
if(Test-Path -LiteralPath $config -PathType Leaf){
    $private=Get-Content -Raw -LiteralPath $config | ConvertFrom-Json
    $keystore=[string]$private.keystore
    $alias=[string]$private.alias
}
if(-not $keystore -or -not $alias -or -not (Test-Path -LiteralPath $keystore -PathType Leaf) -or [IO.Path]::GetExtension($keystore) -ieq '.apk'){
    throw 'Original signing configuration or keystore missing. Keep the private Signing-Config.json beside this launcher; never create a replacement key.'
}
# If a trusted previous signed APK is already available at the conventional path,
# compare its certificate. No file selection or lookup is required.
$old=$null
$prior=Join-Path $env:USERPROFILE 'Downloads\Hasani-Previous-SIGNED.apk'
if(Test-Path -LiteralPath $prior -PathType Leaf){
    try{
        $priorBadging=& $aapt dump badging $prior
        if($LASTEXITCODE -eq 0 -and ($priorBadging -match "package: name='com.hasani.attendance.test'")){$old=Certificate $prior}
    }catch{Write-Host 'Previous APK is not a verified signed reference; skipping optional comparison.' -ForegroundColor Yellow}
}
$output=Join-Path $PSScriptRoot 'Hasani-Smart-Attendance-V6.6.2-SIGNED.apk'
if(Test-Path -LiteralPath $output){throw 'A signed output already exists. Archive it before retrying.'}
$tmp=Join-Path $PSScriptRoot ("Hasani-signing-"+[guid]::NewGuid()+".apk")
try {
    $argsForSigner=@('sign','--ks',$keystore,'--out',$tmp)
    if($alias){$argsForSigner+=@('--ks-key-alias',$alias)}
    $argsForSigner+=@($apk)
    Write-Host 'Enter the keystore password only in the Android signer prompt.'
    & $signer @argsForSigner
    if($LASTEXITCODE -ne 0){throw 'Signing failed. Confirm the original keystore, alias and password.'}
    $new=Certificate $tmp
    if($old -and $new -ine $old){throw 'Signing certificate DOES NOT MATCH installed APK. Refusing to release.'}
    & $align -c -p 4 $tmp
    if($LASTEXITCODE -ne 0){throw 'Signed APK alignment verification failed.'}
    Move-Item -LiteralPath $tmp -Destination $output
    if(-not $old){Write-Host "Original key used. Installed-certificate comparison was not available; install as an update without uninstalling." -ForegroundColor Yellow}
    Get-FileHash -LiteralPath $output -Algorithm SHA256
    Write-Host "SUCCESS: $output" -ForegroundColor Green
} finally {
    if(Test-Path -LiteralPath $tmp){Remove-Item -LiteralPath $tmp -Force}
    if(Test-Path -LiteralPath ($tmp+'.idsig')){Remove-Item -LiteralPath ($tmp+'.idsig') -Force}
}



