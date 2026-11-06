param(
    [ValidateSet('Debug','Release','Ambas')][string]$Configuracion = 'Ambas',
    [ValidateRange(3,1800)][int]$Segundos = 8,
    [string]$DirectorioInforme = (Join-Path $env:TEMP 'condor-validacion-windows')
)
$ErrorActionPreference = 'Stop'
$raizProyecto = Split-Path $PSScriptRoot -Parent
$runtimeEquipo = Join-Path ${env:ProgramFiles(x86)} 'Microsoft\EdgeWebView\Application'
$runtimeUsuario = Join-Path $env:LOCALAPPDATA 'Microsoft\EdgeWebView\Application'
if (!(Test-Path $runtimeEquipo) -and !(Test-Path $runtimeUsuario)) {
    $instaladorWebView = Join-Path $env:TEMP ('condor-webview-' + [guid]::NewGuid().ToString('N') + '.exe')
    try {
        Invoke-WebRequest 'https://go.microsoft.com/fwlink/p/?LinkId=2124703' -OutFile $instaladorWebView
        $procesoInstalacion = Start-Process $instaladorWebView -ArgumentList '/silent','/install' -Wait -PassThru
        if ($procesoInstalacion.ExitCode -ne 0) { throw "WebView2 Runtime devolvió $($procesoInstalacion.ExitCode)." }
    } finally { Remove-Item $instaladorWebView -ErrorAction SilentlyContinue }
}
New-Item $DirectorioInforme -ItemType Directory -Force | Out-Null
$configuraciones = if ($Configuracion -eq 'Ambas') { @('Debug','Release') } else { @($Configuracion) }
Push-Location $raizProyecto
try {
    foreach ($tipoCompilacion in $configuraciones) {
        $rutaInforme = Join-Path $DirectorioInforme ("experiencia-" + $tipoCompilacion.ToLower() + '.json')
        dotnet run --project tools/PruebasWindows/PruebasWindows.csproj -c $tipoCompilacion -- --segundos $Segundos --salida $rutaInforme
        if ($LASTEXITCODE -ne 0) { throw "Falló la experiencia nativa $tipoCompilacion. Informe: $rutaInforme" }
    }
} finally { Pop-Location }
Write-Host "Informes nativos: $DirectorioInforme"
