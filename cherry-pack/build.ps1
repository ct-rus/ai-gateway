# Build and validate the CT-RU Cherry Studio pack on Windows. Needs only Python 3.9+.
# Python (not Compress-Archive) writes the archives: Windows PowerShell 5.1 stores
# backslash paths in zip files, which Cherry Studio cannot install on macOS.
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
if (Get-Command py -ErrorAction SilentlyContinue) {
    $exe = 'py'
    $pre = @('-3')
} else {
    $exe = 'python'
    $pre = @()
}
& $exe @pre -I tools/build.py
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& $exe @pre -I tools/validate.py
exit $LASTEXITCODE
