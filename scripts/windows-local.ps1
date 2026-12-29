# Runs the isolated test inside an already installed WSL2 Linux distribution.
# No installation, port forwarding, remote connection or Windows service changes.
param(
 [Parameter(Mandatory=$true)][ValidatePattern('^/[^\r\n]*$')][string]$LinuxProjectDir,
 [switch]$Prepare,
 [ValidateSet('web','smoke','demo-payment','native','native-demo-payment')][string]$Mode='web'
)
$ErrorActionPreference='Stop'
if (-not (Get-Command wsl.exe -ErrorAction SilentlyContinue)) { throw 'Install WSL2 and a Linux distribution yourself, then reopen this script. See README.' }
if ($Prepare) {
 & wsl.exe --cd $LinuxProjectDir -- bash scripts/prepare-local.sh
 if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}
$Args=@('scripts/preview-local.sh')
if ($Mode -ne 'web') { $Args+=('--'+$Mode) }
& wsl.exe --cd $LinuxProjectDir -- bash @Args
exit $LASTEXITCODE
