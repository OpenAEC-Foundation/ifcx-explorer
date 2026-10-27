param(
 [string]$PileSource = 'C:\Users\bjorn\Documents\OpenAEC\Pile Plan Studio',
 [switch]$Install,
 [switch]$Start
)
$ErrorActionPreference = 'Stop'
$studioRoot = Split-Path -Parent $PSScriptRoot
$studioPins = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'pins.json') -Raw | ConvertFrom-Json
$nodeCommand = (Get-Command node -ErrorAction Stop).Source
$npmCommand = (Get-Command npm.cmd -ErrorAction Stop).Source
foreach ($studioName in @('planner','calc','pile')) {
 $pin = $studioPins.$studioName
 $checkout = Join-Path $studioRoot $pin.path
 if (-not (Test-Path -LiteralPath $checkout)) {
  $source = if ($studioName -eq 'pile') { $PileSource } else { $pin.url }
  if ($studioName -eq 'pile' -and -not (Test-Path -LiteralPath $source)) { throw 'Pinned Pile Plan commit is local: supply -PileSource with the existing checkout. No public deployment is performed.' }
  & git clone --no-checkout $source $checkout
  if ($LASTEXITCODE -ne 0) { throw "Clone failed: $studioName" }
  & git -C $checkout checkout --detach $pin.commit
  if ($LASTEXITCODE -ne 0) { throw "Pinned commit missing: $studioName" }
 }
 $head = & git -C $checkout rev-parse HEAD
 if ($head -ne $pin.commit) { throw "Unexpected source revision in $checkout; existing work is preserved." }
 $patch = Join-Path $PSScriptRoot "$studioName.patch"
 & git -C $checkout apply --reverse --check $patch 2>$null
 if ($LASTEXITCODE -ne 0) {
  & git -C $checkout apply --check $patch
  if ($LASTEXITCODE -ne 0) { throw "Patch conflicts: $studioName. Existing work is preserved." }
  & git -C $checkout apply $patch
  if ($LASTEXITCODE -ne 0) { throw "Apply failed: $studioName" }
 }
 $appRoot = Join-Path $checkout $pin.appPath
 $src = Join-Path $appRoot 'src'
 $receiver = (Get-Content -LiteralPath (Join-Path $PSScriptRoot 'receiver.ts') -Raw).Replace('../viewer/src/studios/protocol','./ifcx-protocol')
 Set-Content -LiteralPath (Join-Path $src 'ifcx-receiver.ts') -Value $receiver -Encoding utf8
 Copy-Item -LiteralPath (Join-Path $studioRoot 'viewer/src/studios/protocol.ts') -Destination (Join-Path $src 'ifcx-protocol.ts')
 Push-Location $appRoot
 try {
  if ($Install -or -not (Test-Path -LiteralPath 'node_modules')) {
   & $npmCommand ci --no-audit --no-fund
   if ($LASTEXITCODE -ne 0) { throw "Dependencies failed: $studioName" }
  }
  if ($studioName -eq 'pile' -and -not (Test-Path -LiteralPath 'src/core/wasm/pile-plan-wasm/pile_plan_wasm_bg.wasm')) {
   & $npmCommand run build:wasm
   if ($LASTEXITCODE -ne 0) { throw 'Pile Plan WASM build failed; install wasm-pack and wasm32-unknown-unknown.' }
  }
  if ($Start) {
   $listener = Get-NetTCPConnection -LocalPort $pin.port -State Listen -ErrorAction SilentlyContinue
   if ($listener) { Write-Host "${studioName}: port $($pin.port) already listening; leaving process intact." }
   else {
    $server = Start-Process -FilePath $nodeCommand -ArgumentList @('node_modules/vite/bin/vite.js','--host','127.0.0.1','--port',"$($pin.port)",'--strictPort') -WorkingDirectory $appRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $checkout 'ifcx-dev.stdout.log') -RedirectStandardError (Join-Path $checkout 'ifcx-dev.stderr.log')
    Write-Host "$studioName running as process $($server.Id) at http://127.0.0.1:$($pin.port)/"
   }
  }
 } finally { Pop-Location }
}
Write-Host 'Open http://127.0.0.1:5173/ and use Planning, Begroting or Fundering. Start the viewer separately with its existing dev command.'
