# Cóndor Táctico

Juego de Windows: .NET 8/WinForms aloja Three.js en WebView2. SQLite guarda
cuentas y progreso; UDP conecta las partidas. El código web vive en
`CondorTactico/wwwroot`; los generadores de Blender están en `tools/GeneradorModelos`.

## Git y recursos

- Trabajar y crear commits directamente en `main`.
- Conservar commits de cambios de versión importantes, agrupando los ajustes menores.
- No incluir preparación ni instrucciones de trabajo remoto desde el celular.
- Mantener el repositorio limpio en cada commit y subida a GitHub.
- Versionar código, herramientas reproducibles y recursos que el juego o la
  documentación utilizan. Conservar los GLB, texturas, fuentes y bibliotecas locales
  que permiten jugar sin conexión.
- No añadir bin/obj, publicaciones, cachés, archivos temporales, bases de datos,
  credenciales, copias de seguridad ni renders regenerables. La única imagen
  conservada de `assets/renders` es `Flota_Showcase.png`, usada en el README.
- Antes de eliminar un recurso, revisar referencias en C#, HTML, CSS, JavaScript,
  documentación y rutas construidas dinámicamente. Conservar sus generadores.
- Al añadir recursos activos, añadir también su referencia real. No crear
  referencias ficticias para pasar la validación.
- Ejecutar `node tools/verificar-repositorio.cjs` y comprobar `git diff --check`
  antes de subir. El hook valida el contenido preparado para el commit.
- No reescribir el historial para eliminar binarios antiguos sin una solicitud
  explícita. Los ejecutables se distribuyen como artefactos, no como código fuente.

## Validación

- JavaScript: `node --check` en los archivos modificados.
- Windows: `dotnet build CondorTactico/CondorTactico.csproj -c Debug` y
  `dotnet build CondorTactico/CondorTactico.csproj -c Release`.
- En Linux, compilar con `-p:EnableWindowsTargeting=true`; el ejecutable
  WinForms/WebView2 se prueba en Windows.
- No afirmar que una compilación valida el vuelo, gráficos, audio o multijugador.
- Blender MCP local depende de Blender abierto en el equipo Windows; no asumir
  acceso a ese servidor desde un contenedor de nube.
