#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
command -v dotnet >/dev/null || { echo 'Instala .NET SDK 8 o posterior en el entorno.' >&2; exit 1; }
command -v node >/dev/null || { echo 'Instala Node.js 22 en el entorno.' >&2; exit 1; }
git config core.hooksPath .githooks
node tools/verificar-repositorio.cjs
for archivo in CondorTactico/wwwroot/js/*.js; do node --check "$archivo"; done
dotnet restore CondorTactico/CondorTactico.csproj -p:EnableWindowsTargeting=true
dotnet build CondorTactico/CondorTactico.csproj -c Debug -p:EnableWindowsTargeting=true --no-restore --nologo
echo 'Entorno preparado. La ejecución del juego y las pruebas gráficas necesitan Windows.'
