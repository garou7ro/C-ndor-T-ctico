# Desarrollo desde la nube y el celular

Repositorio: https://github.com/garou7ro/C-ndor-T-ctico (privado).

## Mantener Git limpio

Después de clonar, instalar los controles locales:

```sh
git config core.hooksPath .githooks
node tools/verificar-repositorio.cjs
```

Se necesita Node.js 22. `pre-commit` valida el índice completo, incluidas
adiciones forzadas que `.gitignore` no bloquearía. `pre-push` revisa el commit de
cada rama o etiqueta que se sube. GitHub Actions vuelve a revisar lo confirmado y compila Debug y Release
en Windows. No se publican ejecutables automáticamente.

En GitHub, proteger `main` mediante una regla que requiera pull request y los
controles `Repositorio limpio` y `Compilar Windows`. Los hooks son locales y
pueden omitirse; el workflow por sí solo informa fallos, no impide una subida ni
una fusión. La protección requiere activación y disponibilidad en el plan de
GitHub de este repositorio privado. Estas reglas no borran binarios del historial.

Al añadir un recurso, demostrar su uso real en el código. Las rutas dinámicas que
el verificador no pueda reconocer necesitan actualizar también el verificador.
El logo original es una fuente de diseño; el showcase ilustra el README.

## Codex Cloud: trabajar con la PC apagada

1. Abrir ChatGPT web o escritorio con la misma cuenta del celular.
2. Elegir trabajar en Cloud y crear un entorno con este repositorio privado.
   Dar acceso a la integración GitHub si lo solicita.
3. Preparar .NET SDK 8, Node.js 22 y Git; usar
   `bash tools/cloud/setup.sh` como comando de preparación y permitir la
   restauración de NuGet. Revisar los resultados y publicar el entorno.
4. En ChatGPT móvil, abrir Codex y seleccionar ese entorno. Pedir cambios,
   revisar sus diferencias y crear pull requests.

El código C# se puede compilar desde Linux con Windows targeting. WinForms,
WebView2, GPU, audio y el multijugador real se verifican en Windows. Actions aporta
la compilación Windows; no sustituye una prueba del juego abierto.

## GitHub Codespaces: editor y terminal en el navegador

Desde el repositorio, abrir Code > Codespaces y crear un espacio. La carpeta
`.devcontainer` configura .NET y Node, instala los hooks y compila. Se puede abrir
su editor web desde el navegador del celular. Codespaces puede consumir cuota o
generar cargos según la cuenta; crear el espacio es una acción del propietario.
El contenedor está preparado para desarrollo y compilación, no para ejecutar la
ventana Windows del juego. No es necesario para usar Codex Cloud.

## Remote: controlar la PC Windows y Blender desde el celular

Usar Remote en ChatGPT móvil y vincular el equipo desde los controles de acceso
remoto de la aplicación de escritorio. Elegir el equipo Windows y el proyecto.
Mantener el equipo encendido y conectado para ejecutar el juego o trabajar con
Blender MCP. La configuración de MCP pertenece al equipo y no se sube al repositorio.
No exponer el puerto local 9876 a Internet: Remote controla el host que ya tiene
acceso local a Blender.

La disponibilidad de Cloud, Remote y Codespaces depende de la cuenta y sus permisos.
El repositorio prepara el flujo; el acceso de la cuenta y la publicación del entorno
se completan en la interfaz del servicio.

Fuentes oficiales:
- https://learn.chatgpt.com/docs/cloud
- https://developers.openai.com/blog/mastering-codex-remote-for-engineering
- https://docs.github.com/en/codespaces/overview
- https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches
