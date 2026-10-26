# Servicio de clasificación consentida

API opcional de Cóndor Táctico, .NET 8 y SQLite. Tiene cuentas remotas independientes,
consentimiento por ronda, anfitriones autorizados y una tabla pública de hasta cien
pilotos. El juego puede seguir utilizándose sin configurar este servicio.

**Modelo de confianza:** el servicio valida identidad, consentimiento, plantilla,
firma, coherencia básica e idempotencia. Confía en los anfitriones aprovisionados
para informar del combate; no ejecuta la simulación ni demuestra ausencia de trampas.
Su MMR es independiente del progreso y del MMR local del juego.

## Ejecutar y comprobar

Desde la raíz del repositorio:

```sh
dotnet run --project tools/ClasificacionServidor/ClasificacionServidor.csproj -- --urls http://127.0.0.1:5095
dotnet run --project tools/PruebasClasificacion/PruebasClasificacion.csproj
```

La segunda orden arranca su propia API en un puerto efímero, usa SQLite temporal,
ejecuta peticiones HTTP reales y elimina sus datos al terminar. No precisa un
servicio previamente iniciado ni crea respaldos.

Configuración del proceso servidor:

| Variable | Uso |
| --- | --- |
| `CONDOR_CLASIFICACION_DB` | Ruta de SQLite. Predeterminada: `clasificacion.db` en el directorio de ejecución. |
| `CONDOR_CLASIFICACION_ADMIN_TOKEN` | Credencial administrativa aleatoria de al menos 32 caracteres. Si falta, no se pueden dar de alta anfitriones. |
| `ASPNETCORE_URLS` | Direcciones de escucha; también puede usarse `--urls`. |

En un despliegue público, usar HTTPS con certificado válido o un proxy TLS
configurado, restringir el acceso administrativo y proteger los permisos de la base
de datos: contiene hashes de cuentas y claves de anfitrión. No publicar este archivo,
sus WAL ni las credenciales en Git. El límite general es 120 solicitudes por minuto
y dirección IP, con cuerpos de hasta 32 KiB. Si se utiliza un proxy, configurar las
cabeceras reenviadas con una lista explícita de proxies de confianza antes de
ajustar el límite de tasa; el código no confía automáticamente en cabeceras ajenas.

## Aprovisionar un anfitrión

El administrador envía `POST /api/servidores`, cabecera `X-Admin-Token`, cuerpo
`{"nombre":"Nombre visible del anfitrión"}`. Recibe `serverId` y `clave` una vez en
esa respuesta. Entregarlos de forma segura al proceso anfitrión autorizado, nunca
a los invitados ni al JavaScript de la interfaz.

Ejemplo PowerShell para un entorno local: las asignaciones no imprimen las claves.
La credencial administrativa se genera en memoria; debe conservarse mediante el
mecanismo seguro del despliegue si se necesita administrar después.

```powershell
$env:CONDOR_CLASIFICACION_ADMIN_TOKEN = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
# Iniciar el servidor en otra terminal con esta misma configuración administrativa.
$alta = Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:5095/api/servidores' -Headers @{'X-Admin-Token'=$env:CONDOR_CLASIFICACION_ADMIN_TOKEN} -ContentType 'application/json' -Body '{"nombre":"Anfitrión local"}'
$env:CONDOR_CLASIFICACION_URL = 'http://127.0.0.1:5095'
$env:CONDOR_CLASIFICACION_SERVIDOR_ID = $alta.serverId
$env:CONDOR_CLASIFICACION_SERVIDOR_CLAVE = $alta.clave
```

No abrir una terminal con trazado activado ni imprimir `$alta`. Los invitados solo
necesitan `CONDOR_CLASIFICACION_URL`; se identifican con su propia cuenta remota y
consienten individualmente. Las contraseñas locales del juego no se reutilizan.

## Flujo y API

Todos los cuerpos y respuestas son JSON con claves en camelCase. Los errores
utilizan `{"mensaje":"…"}` y el estado HTTP correspondiente.

| Ruta | Autorización y contrato |
| --- | --- |
| `GET /salud` | Sin autenticación; estado del servicio. |
| `POST /api/cuentas` | `{usuario,contrasena,nombre}`. Devuelve `{playerId,nombre,token,expiraEn}`. |
| `POST /api/sesiones` | `{usuario,contrasena}`. Mismo contrato de sesión; rota el token anterior. |
| `DELETE /api/sesiones` | Bearer; revoca la sesión. |
| `GET /api/clasificacion` | `{pilotos:[{playerId,nombre,mmr,partidas}],autoridad}`. Solo cuentas con partidas confirmadas. |
| `POST /api/consentimientos` | Bearer; `{rondaId}` → `{playerId,rondaId,consentimiento,expiraEn}`. Válido diez minutos, una sola ronda. |
| `POST /api/servidores` | Credencial administrativa; `{nombre}` → `{serverId,clave}`. |
| `DELETE /api/servidores/{serverId}` | Credencial administrativa; revoca el anfitrión para nuevas solicitudes. |
| `POST /api/rondas` | Firma de anfitrión; `{rondaId,modalidad,pilotos:[{playerId,consentimiento,equipo}]}`. |
| `POST /api/rondas/{rondaId}/final` | Mismo anfitrión y firma; `{duracionSeg,resultados:[{playerId,posicion,derribos,muertes}]}`. |

Las cuentas requieren usuario ASCII de 3–24 caracteres, nombre de 3–24 y contraseña
de 10–128. Se guarda una derivación PBKDF2-SHA256 con 600.000 iteraciones y sal aleatoria; los tokens se
guardan mediante SHA-256 y caducan a los treinta días.

Las modalidades aceptadas son `Multijugador_1v1`, `Multijugador_2v2`,
`Multijugador_Deathmatch` y `Multijugador_2v2_Arena`. Se exige un mínimo de dos
pilotos y se aplican los máximos de cada modalidad; los equipos deben ser
numéricamente equilibrados. Todos deben consentir la misma ronda. La identidad de
ronda admite letras, números, guiones, subrayado y dos puntos, hasta 96 caracteres.
No debe contener un secreto.

El final exige exactamente la plantilla inicial, jugadores únicos, puestos válidos,
contadores acotados y duración compatible con el tiempo transcurrido. Se admite
que existan muertes sin atacante; no se admiten más derribos que muertes. En equipos,
los miembros comparten puesto. En deathmatch el puesto respeta derribos y muertes.
El servidor calcula Elo desde sus propios valores almacenados, sin aceptar MMR de
los clientes. Inicio y final son idempotentes: repetir el mismo contenido no duplica
partidas ni puntuación; intentar cambiarlo devuelve `409`.

## Firma del anfitrión

Cabeceras `X-Servidor`, `X-Fecha` (segundos Unix) y `X-Firma`. La firma hexadecimal
es HMAC-SHA256 con la clave hexadecimal del anfitrión sobre este texto UTF-8:

```text
METODO\nRUTA\nFECHA_UNIX\nSHA256_HEXADEL_CUERPO_UTF8
```

Los separadores son saltos reales de línea. Los hexadecimales se generan en
mayúsculas. Se acepta una desviación máxima de dos minutos: sincronizar el reloj
del anfitrión. La ruta incluye la identidad de ronda en el final y no lleva query.
El consentimiento liga a cada jugador a la ronda y la firma liga el resultado al
anfitrión que abrió esa ronda. El servicio solo compara firmas en tiempo constante.

## Puente nativo del juego

`CondorTactico/Core/ClienteClasificacion.cs` acepta únicamente HTTPS, salvo HTTP en
loopback. No sigue redirecciones, no entrega el bearer al JavaScript y mantiene la
sesión remota solo en memoria. Las respuestas se limitan a un MiB incluso sin
Content-Length. Autenticación, consentimiento y cierre se serializan para evitar
carreras; errores de red no alteran el progreso local.

Acciones del puente: `clasificacionEstado`, `clasificacionRegistrar`,
`clasificacionIniciarSesion`, `clasificacionCerrarSesion`, `clasificacionConsultar`,
`clasificacionConsentir`, `clasificacionIniciarRonda` y `clasificacionFinalizarRonda`.
La respuesta tiene `tipo:"clasificacion"`, `accion`, `ok`, `mensaje`, `configurado`,
`puedePublicar`, `sesion:{id,nombre}|null` y `datos`. Las acciones con credenciales
usan campos `usuario`, `contrasena` y `nombre`; los demás cuerpos siguen el contrato
HTTP. Las credenciales de anfitrión se toman solo del entorno nativo.

Este módulo no despliega infraestructura externa ni incluye claves reales. Publicar
el servicio en Internet y distribuir credenciales de anfitrión son decisiones del
administrador del entorno.
