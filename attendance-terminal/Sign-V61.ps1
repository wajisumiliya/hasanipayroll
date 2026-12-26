# Sign only with the original Hasani attendance signing key. No secrets are written to the script.
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
Add-Type -AssemblyName System.Windows.Forms
function Pick-File($title,$filter) {
    $d = New-Object System.Windows.Forms.OpenFileDialog
    $d.Title=$title; $d.Filter=$filter; $d.CheckFileExists=$true
    if ($d.ShowDialog() -ne [System.Windows.Forms.DialogResult]::OK) { throw 'File selection cancelled.' }
    $selected=$d.FileName; $d.Dispose(); return $selected
}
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
$apk=Join-Path $PSScriptRoot 'Hasani-Smart-Attendance-V6.1-UNSIGNED.apk'
if(-not (Test-Path -LiteralPath $apk)){throw 'Keep this script beside the V6.1 unsigned APK from the build artifact.'}
$checksums=Join-Path $PSScriptRoot 'SHA256SUMS.txt'
if(-not (Test-Path -LiteralPath $checksums)){throw 'Missing APK checksum file.'}
$expected=((Get-Content -LiteralPath $checksums -TotalCount 1) -split '\s+')[0]
if($expected -notmatch '^[a-fA-F0-9]{64}$' -or (Get-FileHash -LiteralPath $apk -Algorithm SHA256).Hash -ine $expected){throw 'Unsigned APK checksum mismatch.'}
$badging = & $aapt dump badging $apk
if($LASTEXITCODE -ne 0 -or -not ($badging -match "package: name='com.hasani.attendance.test' versionCode='29' versionName='6.1'")){throw 'Wrong APK package or version.'}
& $align -c -p 4 $apk
if($LASTEXITCODE -ne 0){throw 'Unsigned APK is not aligned.'}
$prior=Pick-File 'Select the ORIGINAL signed Hasani attendance APK previously installed on your devices' 'Android APK (*.apk)|*.apk'
$badging = & $aapt dump badging $prior
if($LASTEXITCODE -ne 0 -or -not ($badging -match "package: name='com.hasani.attendance.test'")){throw 'Previous APK is not the Hasani attendance package.'}
function Certificate($path){
    $lines=& $signer verify --verbose --print-certs $path
    if($LASTEXITCODE -ne 0){throw 'APK signature verification failed.'}
    $sha=@($lines | ForEach-Object { if($_ -match '^Signer #[0-9]+ certificate SHA-256 digest: ([a-fA-F0-9]{64})$'){$Matches[1]} })
    if($sha.Count -ne 1){throw 'Expected exactly one signing certificate.'}
    return $sha[0]
}
$old=Certificate $prior
$keystore=Pick-File 'Select your ORIGINAL Android signing keystore (NOT an APK)' 'Keystore (*.jks;*.keystore;*.p12;*.pfx)|*.jks;*.keystore;*.p12;*.pfx|All files (*.*)|*.*'
if([IO.Path]::GetExtension($keystore) -ieq '.apk' -or $keystore -eq $prior -or $keystore -eq $apk){throw 'Select the real keystore, not an APK.'}
$alias=(Read-Host 'Original keystore alias (press Enter if it contains one key)').Trim().Trim('"')
$output=Join-Path $PSScriptRoot 'Hasani-Smart-Attendance-V6.1-SIGNED.apk'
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
    if($new -ine $old){throw 'Signing certificate DOES NOT MATCH installed APK. Refusing to release.'}
    & $align -c -p 4 $tmp
    if($LASTEXITCODE -ne 0){throw 'Signed APK alignment verification failed.'}
    Move-Item -LiteralPath $tmp -Destination $output
    Get-FileHash -LiteralPath $output -Algorithm SHA256
    Write-Host "SUCCESS: $output" -ForegroundColor Green
} finally {
    if(Test-Path -LiteralPath $tmp){Remove-Item -LiteralPath $tmp -Force}
    if(Test-Path -LiteralPath ($tmp+'.idsig')){Remove-Item -LiteralPath ($tmp+'.idsig') -Force}
}
