$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$root = Split-Path -LiteralPath $PSScriptRoot
$pref = Join-Path $root 'data\setup-language.txt'
if (-not $env:MONTAGE_CONSOLE_LANG -and (Test-Path -LiteralPath $pref)) { $env:MONTAGE_CONSOLE_LANG=(Get-Content -LiteralPath $pref -Raw).Trim() }
$assets = Join-Path $root 'runtime\ai'
[IO.Directory]::CreateDirectory($assets) | Out-Null
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
$ProgressPreference = 'SilentlyContinue'
function Get-Asset($name,$url,$hash) {
    $out = Join-Path $assets $name
    if ((Test-Path -LiteralPath $out -PathType Leaf) -and (Get-FileHash -LiteralPath $out).Hash -eq $hash) { return $out }
    $temp = Join-Path $assets ([guid]::NewGuid().ToString('N') + '.partial')
    try {
        if ($env:MONTAGE_CONSOLE_LANG -eq "de") { Write-Host "Datei wird geladen: $name ..." } else { Write-Host "Downloading $name ..." }
        Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $temp
        if ((Get-FileHash -LiteralPath $temp).Hash -ne $hash) { if ($env:MONTAGE_CONSOLE_LANG -eq "de") { throw "Ungueltige Pruefsumme: $name" }; throw "Checksum mismatch for $name" }
        Move-Item -Force -LiteralPath $temp -Destination $out
        return $out
    } finally { if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp } }
}
if (-not $env:MODEL_URL -and -not $env:GGUF_PATH) {
    $gguf = Get-Asset 'qwen2.5-1.5b-instruct-q4_k_m.gguf' 'https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf' '6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e'
    $zip = Get-Asset 'llama-b12870-bin-win-cpu-x64.zip' 'https://github.com/ggml-org/llama.cpp/releases/download/b12870/llama-b12870-bin-win-cpu-x64.zip' '438a0cd2fb300cc5c98ca9297b7be1f28a9325580ba4aed303b26ee3dc7c1332'
    $dir = Join-Path $assets 'llama-b12870'
    $marker = Join-Path $dir '.ready'
    if (-not (Test-Path -LiteralPath $marker)) {
        Expand-Archive -Force -LiteralPath $zip -DestinationPath $dir
        [IO.File]::WriteAllText($marker,'b12870')
    }
    $env:LLAMA_SERVER_BIN = (Get-ChildItem -LiteralPath $dir -Recurse -Filter 'llama-server.exe' | Select-Object -First 1).FullName
    $env:GGUF_PATH = $gguf
}
$node = Join-Path $root 'runtime\node\node.exe'
if (-not (Test-Path -LiteralPath $node -PathType Leaf)) { $node = (Get-Command node.exe -CommandType Application).Source }
$env:PATH = (Split-Path -LiteralPath $node) + ';' + $env:PATH
$env:NPM_CONFIG_CACHE = Join-Path $root 'data\npm-cache'
& $node (Join-Path $root 'tools\start.mjs')
exit $LASTEXITCODE
