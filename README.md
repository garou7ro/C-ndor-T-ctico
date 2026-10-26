# 🦅 Cóndor Táctico 3D - Combate Aéreo en Tiempo Real

[![.NET 8.0](https://img.shields.io/badge/.NET-8.0--windows-512BD4?logo=dotnet&logoColor=white)](https://dotnet.microsoft.com/)
[![Three.js WebGL 2.0](https://img.shields.io/badge/3D%20Engine-Three.js%20WebGL%202.0-00dcff?logo=threedotjs&logoColor=white)](#-mapa-ágil-de-arquitectura-y-memoria-del-código)
[![WebView2 GPU](https://img.shields.io/badge/Host-WebView2%20GPU%20Accelerated-0078D6?logo=microsoftedge&logoColor=white)](#-mapa-ágil-de-arquitectura-y-memoria-del-código)
[![Platform: Windows](https://img.shields.io/badge/Platform-Windows%2010%2F11-0078D6?logo=windows&logoColor=white)](https://www.microsoft.com/windows)
[![Network: UDP LAN + Internet](https://img.shields.io/badge/Network-UDP%20LAN%20%2B%20Internet-blue)](#subsistema-de-red-cliente-servidor-udp)
[![Base de datos: SQLite](https://img.shields.io/badge/Base%20de%20datos-SQLite-003B57?logo=sqlite&logoColor=white)](#-base-de-datos-de-pilotos-sqlite)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE.md)

**Cóndor Táctico 3D** es un videojuego moderno de combate aéreo en **3D (Three.js WebGL 2.0 acelerado por GPU sobre .NET 8.0 + Microsoft WebView2)** desarrollado por estudiantes de la **Universidad Nacional de Juliaca (UNAJ)**.

Combina un **motor gráfico 3D en tiempo real** (aeronaves esculpidas en 3D con materiales PBR metálicos, hangar 3D orbital interactivo, 10 mapas distintos con relieve, clima e iluminación propios y Jefes Finales colosales), el **emblema oficial del Cóndor Dorado (`logo.png`)**, una **interfaz moderna e intuitiva diseñada para cualquier jugador sin tecnicismos**, y un **backend nativo C#** para persistencia JSON y multijugador UDP en Red Local (Wi-Fi / LAN) e Internet.

![Flota de Cóndor Táctico renderizada en Blender Cycles](./assets/renders/Flota_Showcase.png)

---

## 🗺️ Mapa Ágil de Arquitectura y Memoria del Código

> *Este índice sirve como memoria de navegación rápida para localizar y entender las responsabilidades de cada archivo del proyecto sin necesidad de releer el código fuente completo.*

| Directorio | Archivo | Responsabilidad Principal |
| :--- | :--- | :--- |
| **Raíz** | [`CondorTactico.slnx`](./CondorTactico.slnx) | Solución XML moderna de Visual Studio / .NET 8. |
| **Raíz** | [`logo.png`](./logo.png) | Emblema oficial del Cóndor Dorado de combate aéreo (procesado con transparencia alfa en `wwwroot/assets/logo.png`). |
| **Proyecto** | [`CondorTactico/Program.cs`](./CondorTactico/Program.cs) | Punto de entrada principal: lanza `VentanaJuego3D`. |
| **UI 3D** | [`CondorTactico/UI/VentanaJuego3D.cs`](./CondorTactico/UI/VentanaJuego3D.cs) | **Host nativo acelerado por GPU (`WebView2`)**: sirve `https://condor.local/index.html`, aplica el icono oficial y reparte cada mensaje de la interfaz entre la base de datos (`ControladorDatosJuego`) y la red (`PuenteRedJuego`). |
| **Web 3D** | [`CondorTactico/wwwroot/index.html`](./CondorTactico/wwwroot/index.html) | **Estructura de todas las pantallas**: pantalla de inicio con carga real, menú principal sobre el hangar 3D, ventana modal común, HUD de combate, pausa/resultados y notificaciones. |
| **Web 3D** | [`CondorTactico/wwwroot/css/estilos.css`](./CondorTactico/wwwroot/css/estilos.css) | **Sistema visual único**: tokens de color, escala tipográfica fluida (se adapta a resolución, escalado de Windows y relación de aspecto) y componentes reutilizables (botones, paneles, tarjetas, pestañas, barras). |
| **Motor 3D** | [`CondorTactico/wwwroot/js/motor3d.js`](./CondorTactico/wwwroot/js/motor3d.js) | **Motor Gráfico 3D (Three.js WebGL 2.0)**: Esculpe en 3D el *Cóndor Dorado X*, *Caza F-35 Relámpago* y *Bombardero B-2 Espíritu*, Hangar 3D orbital, 5 biomas 3D, Jefes Finales 3D, ondas expansivas y audio Web Audio API. |
| **UI JS** | [`CondorTactico/wwwroot/js/interfaz.js`](./CondorTactico/wwwroot/js/interfaz.js) | **Interfaz y puente C#**: cuenta de piloto (iniciar sesión / crear cuenta), campaña, multijugador (salas LAN, código directo y sala de espera con avión, pintura, equipo, mapa, reglas y MMR de cada piloto), hangar, tienda con mejoras por avión, progreso (nivel, competitivo, logros, estadísticas), ajustes, pausa y resultados. |
| **Mundo 3D** | [`CondorTactico/wwwroot/js/arena3d.js`](./CondorTactico/wwwroot/js/arena3d.js) | **Deathmatch y 2 vs 2 en un mundo 3D abierto**: vuelo libre en cualquier dirección, relieve procedural de 3,6 km con 5 ambientaciones, sincronización 3D por red (posición, altura y cuaternión), marcador oficial del anfitrión, reapariciones, pilotos IA de práctica y HUD propio (retícula con ayuda de puntería, marcadores de pilotos, radar, marcador y avisos). |
| **Poderes** | [`CondorTactico/wwwroot/js/poderes.js`](./CondorTactico/wwwroot/js/poderes.js) | **Poderes cargables y rarezas** (v5.3): datos de los 4 poderes que se cargan manteniendo la tecla, barra de carga del HUD, códigos de red de cada poder, lista de rarezas de la bitácora y azar con semilla común para que toda la sala vea el mismo fenómeno. |
| **Mapas** | [`CondorTactico/wwwroot/js/escenarios.js`](./CondorTactico/wwwroot/js/escenarios.js) | **Un escenario propio por nivel**: relieve periódico sin costuras, agua/lava/hielo, decoración instanciada, clima, relámpagos, erupciones e iluminación de cada uno de los 10 mapas. |
| **Iconos** | [`CondorTactico/wwwroot/js/iconos.js`](./CondorTactico/wwwroot/js/iconos.js) | **Iconografía lineal propia** (SVG, hereda el color del texto). |
| **Web Lib** | [`CondorTactico/wwwroot/lib/three.min.js`](./CondorTactico/wwwroot/lib/three.min.js) | Librería gráfica 3D Three.js empaquetada localmente para ejecución 100% offline. |
| **Core** | [`CondorTactico/Core/GestorEstadoGlobal.cs`](./CondorTactico/Core/GestorEstadoGlobal.cs) | **Tipos compartidos**: modalidades de partida (incluidas las del mundo 3D), carpeta de datos y piloto con sesión iniciada. |
| **Datos** | [`CondorTactico/Datos/BaseDatosJuego.cs`](./CondorTactico/Datos/BaseDatosJuego.cs) | **Base de datos SQLite** (`%LocalAppData%\CondorTacticoUNAJ\condor_tactico.db`): esquema versionado, consultas con parámetros y transacciones. |
| **Datos** | [`CondorTactico/Datos/ServicioJugadores.cs`](./CondorTactico/Datos/ServicioJugadores.cs) | **Cuentas y progreso**: registro e inicio de sesión (PBKDF2-SHA256 con sal), perfil, compras validadas en transacción, mejoras por avión, historial de partidas, MMR y traspaso del progreso antiguo. |
| **Datos** | [`CondorTactico/Datos/SistemaRango.cs`](./CondorTactico/Datos/SistemaRango.cs) | **MMR y medallas**: Elo por equipos y todos contra todos, ligas con divisiones y medallas de rango, vuelo y combate. |
| **Datos** | [`CondorTactico/Datos/CatalogoJuego.cs`](./CondorTactico/Datos/CatalogoJuego.cs) | **Precios oficiales de la tienda** (los que se cobran) e inventario inicial. |
| **Datos** | [`CondorTactico/Datos/ControladorDatosJuego.cs`](./CondorTactico/Datos/ControladorDatosJuego.cs) | **Puente interfaz ↔ base de datos**: atiende las acciones de cuenta, tienda y resultados, y recuerda la sesión en el equipo. |
| **Core** | [`CondorTactico/Core/SelectorGpuAltoRendimiento.cs`](./CondorTactico/Core/SelectorGpuAltoRendimiento.cs) | **Selección de GPU dedicada (DXGI)**: en portátiles híbridos (NVIDIA/AMD + Intel) detecta la GPU de mayor rendimiento y se la indica a WebView2 para que WebGL no use la integrada. |
| **Networking**| [`CondorTactico/Networking/RedClienteServidor.cs`](./CondorTactico/Networking/RedClienteServidor.cs) | **Motor de Red UDP LAN + Internet**: Auto-descubrimiento LAN Broadcast (`:15051`), Codificador de Invitación (`CodificadorSalaTactica` `CT-...`), modos `1v1`/`2v2`/`Coop`/`Deathmatch 3D`/`2v2 3D`; paquete con altura, orientación, velocidad y MMR. |
| **Networking**| [`CondorTactico/Networking/PuenteRedJuego.cs`](./CondorTactico/Networking/PuenteRedJuego.cs) | **Puente interfaz ↔ red**: traduce las acciones de la sala y del combate a paquetes UDP, agrupa lo recibido en `estadoRed` y envía el latido nativo `ALIVE`. Sin dependencias de Windows (se prueba en cualquier sistema). |
| **Tools** | [`tools/GeneradorModelos/generar_modelos_3d_master.py`](./tools/GeneradorModelos/generar_modelos_3d_master.py) | **Generador de modelos (Blender)**: construye y exporta los 12 GLB del juego a `wwwroot/assets/modelos/`. |
| **Tools** | [`tools/GeneradorTexturas/generar_texturas_juego.py`](./tools/GeneradorTexturas/generar_texturas_juego.py) | **Generador de texturas (NumPy + Pillow)**: roca y normales del meteoro y sprites de humo y chispas que usa el motor 3D. |
| **Tools** | [`tools/GeneradorModelos/renderizar_estudio_cycles.py`](./tools/GeneradorModelos/renderizar_estudio_cycles.py) | **Estudio de render Blender Cycles**: regenera las vistas de presentación en `assets/renders/` (solo la flota se conserva en el proyecto) desde los GLB reales del juego (vista cenital 2048 px, sprite 512 px, plano heroico 3/4 y alineación de la flota). |

---

## 🎮 Controles de Combate

| Acción | Control / Tecla | Detalle de Operación |
| :--- | :--- | :--- |
| **Volar / Mover tu Avión 3D** | `🠔 🠖 🠕 🠗` o `W A S D`, `Ratón` o stick del mando | Vuelo con inercia: cada avión acelera, frena e inclina las alas a su manera. Configurable en *Ajustes*. |
| **Disparar Cañones Láser** | `Espacio`, `Clic Izquierdo` o `A` / `RT` del mando | Dispara ráfagas dobles o triples según el avión 3D equipado. |
| **Tonel Evasivo** | `Shift` o `F`, `X` / `LB` del mando | Giro de 360° con impulso lateral: los disparos y meteoros te atraviesan durante 0.42 s. Rozar proyectiles recarga el superpoder. |
| **Activar Superpoder** | `Q`, `E`, `Clic Derecho` o `B` / `RB` del mando | Activa el superpoder equipado (*Onda Paralizante*, *Escudo Invencible*, *Fuego Triple Rápido* o *Explosión Solar*). Los **poderes cargables** (*Lanza de Plasma*, *Salto Cuántico*, *Enjambre Cóndor*, *Singularidad*) se cargan **manteniendo** la tecla y se lanzan al **soltarla**. |
| **Menú de Pausa** | `P`, `Escape` o `Start` del mando | Pausa la partida para continuar, reintentar desde el Jefe Final o volver al menú. El juego también se pausa solo al cambiar de ventana. |

### Mundo 3D (Deathmatch 3D y 2 vs 2 · Mundo 3D)

| Acción | Teclado / ratón | Mando |
| :--- | :--- | :--- |
| **Morro abajo / arriba** | `W` / `S` (o flechas; se puede invertir en *Ajustes › Controles*) | Stick izquierdo |
| **Girar** | `A` / `D` (el avión se inclina solo) | Stick izquierdo |
| **Alabeo fino (loopings, vuelo invertido)** | `Q` / `E` | — |
| **Turbo / frenar** | `Shift` / `Ctrl` | `Y` / `LT` |
| **Disparar** | `Espacio` o clic izquierdo (con ayuda de puntería si el rival está casi en la mira) | `A` / `RT` |
| **Tonel evasivo** | `F` | `X` / `LB` |
| **Superpoder** | `R` o clic derecho (mantener para cargar los poderes cargables) | `B` / `RB` |
| **Marcador** | mantener `Tab` | — |
| **Menú** (la partida sigue) | `Esc` | `Start` |

También se puede pilotar con el ratón (*Ajustes › Controles › Pilotaje: Ratón*): la distancia del cursor al centro marca cuánto giras y cabeceas.

---

## ☁️ Trabajo desde la nube y el celular

Consulta [la guía de trabajo remoto](docs/TRABAJO_REMOTO.md) para Codex Cloud, Remote y GitHub Codespaces. El repositorio incluye controles locales y de GitHub Actions para evitar subir recursos sin uso, cachés, publicaciones y datos personales.

## 🚀 Compilación y Ejecución

```powershell
# Ubicarse en el directorio raíz del proyecto
cd CondorTactico

# Compilar la solución (.NET 8.0 Windows + WebView2 3D)
dotnet build CondorTactico/CondorTactico.csproj

# Ejecutar Cóndor Táctico 3D
dotnet run --project CondorTactico/CondorTactico.csproj
```

La primera compilación descarga de NuGet `Microsoft.Web.WebView2` y `Microsoft.Data.Sqlite` (incluye el motor SQLite nativo); no hay que instalar ningún servidor de base de datos.

**Requisitos:** el SDK de .NET 8 o posterior para compilar. Para jugar basta el runtime de escritorio .NET 8 o uno más reciente (el juego usa automáticamente .NET 10/11 si falta el 8) y el runtime de Microsoft Edge WebView2, ya incluido en Windows 10/11.

**Publicar el juego (un único ejecutable con los recursos cifrados):**

```powershell
dotnet publish CondorTactico/CondorTactico.csproj -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -p:PublishReadyToRun=true -p:DebugType=none -o publicacion
```

En **Release**, la tarea `tools/Empaquetador/EmpaquetarRecursosCifrados.cs` (la compila el propio MSBuild, sin herramientas externas) minifica el JavaScript y el CSS, empaqueta `wwwroot` comprimido, lo cifra con AES-256 y lo firma con HMAC-SHA256, y lo incrusta en el ejecutable con claves nuevas en cada compilación. El juego lo descifra en memoria al arrancar (en paralelo con WebView2, ~0,5 s) y lo sirve sin escribir nada en disco ni en la caché del navegador; si el ejecutable se manipula, la firma no coincide y no carga. El ejecutable publicado ignora además las variables de entorno y directivas de WebView2 que abrirían la depuración remota. En **Debug** el juego lee la carpeta `wwwroot` como siempre. Opciones: `-p:CifrarRecursos=false` (publicar sin cifrar) y `-p:PermitirDepuracionRemota=true` (solo para pruebas automáticas).

**Diagnóstico de arranque:** cada inicio guarda los tiempos de cada fase y la GPU que usa WebGL en `%LocalAppData%\CondorTacticoUNAJ\diagnostico_arranque.log`. Para forzar la GPU integrada (por ejemplo, ante un problema de drivers), ejecuta el juego con la variable de entorno `CONDOR_GPU=integrada`; `CONDOR_PRECALENTAR_GPU=0` desactiva el despertar anticipado de la GPU dedicada.

---

## 🗄️ Base de Datos de Pilotos (SQLite)

Cada persona juega con **su propia cuenta**. Todo se guarda en `%LocalAppData%\CondorTacticoUNAJ\condor_tactico.db`, un archivo SQLite que se puede abrir con [DB Browser for SQLite](https://sqlitebrowser.org/) para revisar los datos.

| Tabla | Qué guarda |
| :--- | :--- |
| `usuarios` | Usuario, nombre de piloto (únicos en el equipo), contraseña con **PBKDF2-SHA256 (120 000 iteraciones) y sal aleatoria** — nunca en texto plano —, fecha de creación y último acceso. |
| `perfiles` | Monedas, XP, campaña, avión/pintura/poder equipados, estadísticas, **MMR** (actual y máximo), partidas y victorias competitivas, derribos/caídas entre pilotos, **segundos de vuelo** y ajustes. |
| `inventario` | Aviones, pinturas y superpoderes comprados. |
| `mejoras_nave` | Nivel de cada mejora **por avión** (`nave_id`); la mejora de economía se guarda con `nave_id = 'PILOTO'`. |
| `compras` | Registro de cada compra: artículo, avión, nivel resultante, precio y fecha. |
| `progreso_campana` / `logros` | Estrellas y mejor puntaje por misión; logros obtenidos. |
| `partidas` | Historial: modalidad, mapa, avión, resultado, posición, derribos, caídas, precisión, duración, recompensas y MMR antes/después. |
| `sesiones` | "Mantener la sesión iniciada": solo el hash SHA-256 del token (el token vive en `sesion.token`, en la carpeta del usuario de Windows). |

- **Las compras se validan en la base de datos**: precio y saldo se comprueban en C# (`CatalogoJuego.cs`) y el cobro, el artículo y el registro de la compra se guardan en una sola transacción.
- **Primera cuenta del equipo**: el progreso guardado antes de la v5.2 se traspasa a ella (las mejoras, que antes eran globales, pasan al avión que estaba equipado).
- **Juego en red local**: cada equipo tiene su base de datos con sus cuentas; en la sala se ve el rango (MMR) de cada piloto.
- El esquema se versiona con `PRAGMA user_version`: las migraciones futuras se añaden en `BaseDatosJuego.Migrar()`.

---

## ✈️ Aviones, Poderes Cargables y Rarezas (v5.3)

**Ocho aviones**, cada uno con su manejo; los cuatro nuevos tienen además un rasgo propio:

| Avión | Precio | Rasgo |
| :--- | :---: | :--- |
| Cóndor Dorado X · F-35 · F-22 · B-2 | 0 – 600 | Los de siempre (equilibrado, ágil, veloz y pesado con triple láser). |
| **Halcón Andino** | 350 | El más rápido. Tonel relámpago: se recarga en menos de 1 s. Poco blindaje. |
| **Víbora Carmesí** | 700 | El medidor de superpoder se llena un 40 % más rápido. |
| **Titán de Hierro** | 850 | Fortaleza: +60 de casco, +30 de escudo, triple cañón con +25 % de daño. Muy lento. |
| **Valkiria X-9** | 1.500 | El antiguo jefe final: triple láser y escudo que se regenera solo tras 3 s sin recibir daño. |

**Poderes cargables**: con el medidor de superpoder al 100 %, **mantén** la tecla (`Q`/`E` en campaña, `R` en el mundo 3D, o clic derecho) y aparece una **barra de carga** bajo la mira; **suelta** para lanzarlo. Un toque rápido lo lanza al 20 %; al máximo la barra parpadea y, si se mantiene demasiado, se dispara sola.

| Poder | Precio | Carga | Efecto (más carga = más fuerte) |
| :--- | :---: | :---: | :--- |
| **Lanza de Plasma** | 650 | 1,4 s | Rayo que atraviesa a todos los enemigos en línea (35 → 130 de daño; más grosor). Desintegra disparos y meteoros. |
| **Salto Cuántico** | 700 | 0,9 s | Teletransporte hacia delante (150 → 520 m en el mundo 3D) sin atravesar el relieve; deja un **holograma** que la IA persigue y a la que disparan los enemigos. |
| **Enjambre Cóndor** | 800 | 1,6 s | De 2 a 8 misiles teledirigidos repartidos entre los rivales. En red, el rival recibe el aviso «¡Misiles en camino! Haz un tonel». |
| **Singularidad** | 900 | 1,2 s | Agujero negro que **atrae** a los rivales y a sus disparos, los daña poco a poco y al final implosiona. |

En red el daño lo calcula quien lanza el poder (mensaje `HIT`, igual que los láseres); los demás ven el efecto porque el paquete `FIRE` lleva un código de poder (`100 + poder·10 + carga`) en el campo de la ráfaga, y la atracción de la Singularidad la aplica cada equipo a su propio avión.

**Rarezas** (cosas que casi nunca se ven). La primera vez que ves cada una se apunta en *Progreso › Bitácora* y da monedas:

- **Cóndor Dorado** (mundo 3D, ~30 % de las partidas): un cóndor espectral de oro que vuela en círculos sobre la arena (marca dorada en pantalla y en el radar). Atraviésalo: superpoder lleno, escudo completo, **+30 % de daño 15 s** y +150 monedas. Solo lo atrapa uno: los demás ven quién fue.
- **Fenómenos del cielo** (mundo 3D, ~35 % de las partidas): *Aurora austral*, *Lluvia de meteoros*, *Eclipse total*, *Tormenta de rayos* (¡un rayo cercano hace daño!) y *Halo solar* con parhelios. Toda la sala ve el mismo, porque la tirada usa una semilla común (mapa, reglas y pilotos de la sala).
- **Cóndor Fugaz** (campaña y batalla libre): cruza la pantalla a toda velocidad; derríbalo para ganar +300 monedas y el superpoder al máximo.
- **Núcleo Prismático** (campaña y batalla libre, 4 % de los suministros): cristal arcoíris que da superpoder, escudo, casco y +120 monedas.

Logros nuevos: *Al límite* (lanzar un poder cargado al máximo), *Leyenda dorada* (atrapar al Cóndor Dorado o cazar al Fugaz), *Testigo del cielo* (3 rarezas) y *Bitácora completa* (las 8).

---

## 🏆 MMR, Niveles y Medallas

- **MMR (Elo)**: empiezas con 1000. Solo cuentan las partidas **entre humanos** de duelo, 2 vs 2 y deathmatch (con pilotos IA es práctica). Ganar a rivales mejor clasificados sube más; las 10 primeras partidas mueven más puntos (calibración). En el deathmatch se compara tu posición final con la de cada rival.
- **Ligas**: Bronce, Plata, Oro, Platino, Diamante, Élite Cóndor y Leyenda Andina, con divisiones III, II y I. El rango aparece tras 5 partidas competitivas.
- **Nivel por tiempo de juego**: además de la XP por resultado, cada minuto de vuelo da 8 XP.
- **Medallas**: de vuelo (1, 5, 15, 40 y 100 horas), de combate (derribos y victorias competitivas) y de liga (por el MMR máximo alcanzado). Se ven en *Progreso › Competitivo* junto al historial de partidas.

---

## 📝 Registro de Estado y Avances del Proyecto

### Versión 5.3.0 — Aviones Nuevos, Poderes Cargables y Rarezas (Versión Actual)
- **4 aviones nuevos** (Halcón Andino, Víbora Carmesí, Titán de Hierro y Valkiria X-9) hechos con los modelos de los enemigos, repintados con la pintura del jugador, con perfil de vuelo propio en los dos modos y un rasgo cada uno (tonel relámpago, carga rápida, daño extra, escudo regenerativo). Cada uno tiene sus propias mejoras.
- **4 poderes cargables con barra de carga** (Lanza de Plasma, Salto Cuántico, Enjambre Cóndor, Singularidad) en la campaña, la batalla libre, el PvP clásico y el mundo 3D, sincronizados por red.
- **Rarezas y Bitácora**: Cóndor Dorado, Cóndor Fugaz, Núcleo Prismático y cinco fenómenos del cielo; nueva pestaña *Progreso › Bitácora* y 4 logros nuevos.
- Sonidos nuevos sintetizados (carga que sube de tono, rayo, agujero negro, implosión, misiles, salto y arpegio de rareza).
- Verificado con el puente de pruebas: poderes, aviones y rarezas 43/43 (también con el JavaScript minificado de Release), poderes en red entre dos humanos 14/14, rasgos de los aviones 6/6, y las pruebas anteriores (cuentas, IA, deathmatch, 2 vs 2, base de datos) sin regresiones.

### Versión 5.2.0 — Cuentas, Mundo 3D Abierto y Competitivo
- **Correcciones**:
  - **2 vs 2: salían 3 victorias.** Un piloto derribado (espectador) dejaba de enviar datos; a los 8 s el anfitrión lo daba por desconectado y dejaba de reenviarle la partida, y a los 6 s su juego creía que los rivales habían abandonado y mostraba «Victoria». Ahora el piloto caído envía un latido (`SPEC`, que además repite el aviso de derribo por si se perdió), el juego nativo envía otro (`ALIVE`) aunque la ventana esté minimizada, los compañeros sin señal también caducan y la victoria exige que caigan **todos los rivales de la sala** (antes bastaba con que la lista de enemigos visibles quedara vacía). Verificado con 4 jugadores reales en red: 2 victorias y 2 derrotas.
  - **Las mejoras son individuales por avión**: mejorar el blindaje del F-35 ya no mejora el B-2. En la tienda se elige qué avión mejorar; el hangar, la sala y la ficha de cada avión muestran sus propias mejoras. La de economía (*Imán de monedas*) sigue siendo del piloto.
- **Cuentas con base de datos SQLite**: pantalla de inicio de sesión / creación de cuenta, pilotos del equipo a un clic, "mantener la sesión iniciada", cambio de contraseña y de nombre, cerrar sesión. Ver la sección de base de datos.
- **Deathmatch 3D (hasta 8 pilotos) y 2 vs 2 en un mundo 3D abierto**: vuelo libre en todas las direcciones con física arcade (inclinación automática en los giros, turbo, freno, tonel, loopings), 5 ambientaciones según el mapa (valle con lago, cañón, glaciar, volcán con lava y órbita con asteroides), columnas de roca y anillo de montañas; reaparición a los 3 s; el anfitrión elige mapa, límite de derribos y duración y lleva el marcador oficial; marcador con `Tab`, radar, marcadores de pilotos con distancia y salud, punto de interceptación y avisos de altitud y de límite de zona; pilotos IA para practicar.
- **Competitivo**: MMR, ligas, medallas e historial (ver sección anterior); el rango aparece en el menú, en la sala de espera y en el informe final con los puntos ganados o perdidos.
- **Arquitectura**: la lógica de red y de datos salió de `VentanaJuego3D` a `PuenteRedJuego` y `ControladorDatosJuego` (sin dependencias de Windows). Verificado con un puente de pruebas que ejecuta esas mismas clases con varias páginas reales del juego conectadas por UDP: cuentas y tienda 15/15, práctica con IA 19/19, deathmatch en red 13/13, 2 vs 2 en el mundo 3D con 4 jugadores 5/5, 2 vs 2 clásico con 4 jugadores 6/6, base de datos y paquetes 81/81, y el JavaScript minificado de Release.
- **Robustez de red**: el reloj de la partida, el marcador y los latidos del mundo 3D van en tiempo real (antes, en un equipo con pocos FPS, el marcador llegaba tan tarde que los demás creían que el anfitrión se había ido), y un atasco del propio equipo ya no hace dar por desconectados a los rivales.

### Versión 5.1.0 — Pulido de Jugabilidad Profesional
- **10 mapas distintos (`escenarios.js`)**: antes los 10 niveles eran el mismo valle con un río, solo recoloreado (los dos niveles de cada zona eran idénticos). Ahora cada nivel tiene relieve, agua, decoración, clima, iluminación y obstáculos propios; las dos fases de cada zona comparten temática pero nunca diseño:

  | Nivel | Mapa | Ambientación |
  | :--- | :--- | :--- |
  | 1 | Valle Sagrado | Andenes incas, campos de cultivo, totorales y chullpas · amanecer |
  | 2 | Lago Titicaca | Lago abierto con islas flotantes de los Uros y balsas de totora · atardecer |
  | 3 | Cañón de la Tormenta | Paredes de roca estratificada, rápidos, lluvia y relámpagos |
  | 4 | Ojo del Ciclón | Llanura agrietada, mesas y chimeneas de hadas, tormenta eléctrica nocturna con rayos |
  | 5 | Glaciar Austral | Campo de hielo con grietas, río congelado, agujas de hielo y nieve |
  | 6 | Fiordo de la Aurora | Mar oscuro con témpanos e icebergs, acantilados, torres con faros y aurora polar |
  | 7 | Río de Magma | Basalto, río de lava, volcanes humeantes con cráteres incandescentes y brasas |
  | 8 | Caldera del Averno | Lago de lava con islas de roca, fuentes de lava, ceniza y erupciones periódicas |
  | 9 | Órbita Baja | Planeta con nubes en paralaje, satélites y chatarra espacial |
  | 10 | Trinchera Apu-Supay | Trinchera metálica con franjas luminosas, conductos de energía y luces de alerta |

  Los meteoros también cambian con el mapa (roca, hielo, lava o chatarra), los escenarios se construyen una sola vez y se reutilizan, y la decoración usa instanciado (una llamada de dibujo por tipo y sector).
- **Rediseño completo de la interfaz**: pantalla de inicio con porcentaje y consejos; menú principal con una acción principal clara (*Jugar*, que indica la siguiente misión) y el resto como navegación secundaria; ventanas con pestañas para campaña (misiones con la franja visual de cada mapa), multijugador, hangar, tienda (indica cuándo no alcanzan las monedas), progreso (rango, logros y estadísticas) y ajustes (juego, audio, gráficos y controles, con un único botón *Guardar*); pausa y resultados con estadísticas y recompensas; HUD reorganizado; cartel con el nombre del mapa al empezar cada misión; iconos lineales coherentes; textos breves y sin mayúsculas permanentes; *Esc* cierra ventanas.
- **Multijugador rehecho de punta a punta** (`interfaz.js`, `motor3d.js`, `RedClienteServidor.cs`, `VentanaJuego3D.cs`):
  - **Sala de espera real**: cada piloto anuncia cada segundo su avión, pintura, equipo y si está listo; quien deja de responder 6 s sale de la lista. Antes la sala mostraba un anfitrión ficticio y no se transmitía el avión ni el color.
  - **Elección de avión y pintura** entre los que tienes, con ficha comparativa (velocidad, agilidad, blindaje, potencia); **equipo A/B** en 2 vs 2; **mapa** (cualquiera de los 10) que elige el anfitrión y ven todos. Cambiar algo anula el «listo», como en cualquier sala.
  - **Solo el anfitrión empieza**, y únicamente cuando hay pilotos suficientes, todos listos y equipos equilibrados; el botón explica qué falta. Los invitados reciben la orden y el mapa.
  - **Pilotos IA solo para practicar**: se pueden añadir cuando no hay humanos y se retiran solos si entra uno.
  - **Combate sincronizado**: rivales remotos con su avión y pintura, derribables y con barra de vida; los impactos PvP y los enemigos abatidos en cooperativo se transmiten; el duelo ya no se ganaba al instante ni metía IA si había un rival humano.
  - **Salir de verdad**: abandonar la sala o la partida avisa a los demás y cierra la conexión; si el anfitrión cierra la sala, los invitados vuelven al buscador. Al terminar: *Volver a la sala* o *Salir de la sala* (sin «Reiniciar», que no tiene sentido en una partida compartida).
  - **Red**: paquete ampliado (avión, pintura, listo, objetivo y daño; compatible con el formato anterior); en salas privadas el anfitrión ignora a quien no entró con la contraseña (antes solo se comprobaba en el JOIN); el anfitrión recibía cada paquete remoto dos veces (los impactos le hacían daño doble) y contaba su propia plaza dos veces en el anuncio LAN (una sala vacía de 1 vs 1 aparecía llena).
  - **Nombre de piloto único** por defecto (`CÓNDOR-###`): con dos `CÓNDOR-01` en la misma sala los paquetes se confundían.
  - **Verificado con el ejecutable real**: anfitrión manejado por depuración remota y un segundo piloto UDP simulado; 24/24 comprobaciones (avión y color visibles, inicio bloqueado/permitido, mapa y START recibidos, duelo contra el humano, impacto de 20 que resta exactamente 20, victoria, vuelta a la sala, desconexión y sala privada).
- **Versión 5.1.2 — Protección de recursos y sincronización de combate**
  - **Recursos protegidos como en un juego comercial**: el juego publicado es un único `CondorTactico.exe` (sin carpeta `wwwroot`); código, modelos, texturas y fuentes van minificados, cifrados con AES-256 y firmados dentro del ejecutable, se descifran solo en memoria y la depuración remota de WebView2 queda bloqueada. Verificado: el código del juego no aparece ni dentro del `.exe` ni en la caché del navegador, y forzar la depuración remota no abre ningún puerto. Ver «Publicar el juego» más arriba.
  - **Ráfaga del rival completa**: se transmitía solo «disparó» y el otro jugador veía un único láser; ahora se envía la ráfaga real (2 láseres, 3 del B-2 o el abanico del fuego triple) a la misma velocidad que la del dueño.
  - **Tonel del rival visible**: la maniobra se transmite y se ve el giro de 360°; durante el tonel los disparos atraviesan al rival, igual que en su pantalla.
  - Verificado con dos ejecutables cifrados enfrentados: 28/28 comprobaciones (incluidas la ráfaga de 3 láseres del B-2 y el tonel del rival).
- **Multijugador: correcciones de la versión 5.1.1**
  - **Victoria doble corregida (crítico)**: en un duelo, cada jugador restaba vida a *su copia local* del rival con sus propios disparos; las dos copias llegaban a cero y ambos veían «Victoria». Ahora cada piloto es la autoridad sobre su avión: quien dispara solo informa del impacto y el avión cae únicamente cuando su dueño lo confirma. En 2 vs 2 y cooperativo, quien cae con compañeros en el aire sigue la partida como espectador hasta el resultado del equipo.
  - **Latencia real**: se mide con ping/pong contra el anfitrión (antes se restaban relojes de dos PCs distintos, un valor sin sentido) y se muestra en la sala para cada piloto y en el HUD durante el combate, con color según la calidad (verde, ámbar, rojo). Si un rival deja de responder 6 s, se considera que abandonó.
  - **Permiso de red al entrar en Multijugador**: la primera vez se explica el aviso del firewall de Windows y la búsqueda de salas empieza al pulsar «Activar red» (antes la búsqueda no arrancaba hasta crear o unirse a una sala, así que «Salas en tu red» nunca mostraba nada, y el aviso aparecía al crear la sala). La IP del código de sala se toma de la interfaz que realmente sale a la red, no de adaptadores virtuales (VirtualBox, Hyper-V, WSL).
  - **Nombre de piloto en el primer inicio**: una ventana de bienvenida lo pide (3-16 caracteres) antes de jugar.
  - **Aviones más resistentes en PvP**: ×2,2 de casco, ×2 de escudo y 30 % de daño entre pilotos (sin nave de reserva, para igualdad); los pilotos IA de práctica, a la misma escala. Duelo medido con fuego continuo: de ~2 s a 8-35 s.
  - **Revancha**: al terminar, «Volver a luchar» (todos votan y el anfitrión despega solo al completarse), «Volver a la sala» o «Salir de la sala». El informe explica el resultado («Derrotaste a…», «Te derribó…», «Tu rival abandonó»).
  - **Retroalimentación**: números de daño sobre el rival, destello al impactarle, avisos en el centro del HUD (derribos, desconexiones, modo espectador) y estado de la conexión en la sala.
  - **Menú en red sin pausa**: en una partida compartida, *Esc* abre el menú sin detener la simulación (antes la pausa congelaba solo tu pantalla); perder el foco de la ventana ya no bloquea el avión.
  - **Precisión**: contaba pulsaciones en lugar de láseres y podía superar el 100 %.
  - **Verificado con dos ejecutables reales enfrentados** (anfitrión e invitado manejados por depuración remota): 26/26 comprobaciones, entre ellas un único ganador en un duelo completo con fuego continuo, latencia visible, revancha y victoria por abandono.
- **Legibilidad de los disparos con teoría del color** (`escenarios.js` → `amenaza`, `motor3d.js`): antes todas las balas acababan viéndose blancas (el tone mapping ACES y la mezcla aditiva desaturaban el color), las enemigas rojas y naranjas se perdían sobre la lava y el cañón, y sobre la nieve desaparecían. Ahora:
  - Cada mapa tiene **un único color de amenaza**, complementario de su tono dominante: magenta en el Valle, el Cañón y la Órbita (verdes, ocres y azules); bermellón en el Titicaca y el Glaciar; naranja rojizo en el Fiordo; amarillo en el Ciclón y la Trinchera (violetas); verde en el Río de Magma y la Caldera (rojos y naranjas). Todos los disparos enemigos y de rivales lo usan; los tipos se distinguen por forma y tamaño.
  - **Contorno oscuro** bajo cada disparo enemigo: la luz aditiva no puede ser más oscura que el fondo, así que sobre nieve o cielos claros el contorno da el contraste de luminancia.
  - Proyectiles **sin niebla ni tone mapping**: el tono llega puro a pantalla y no se funde con el horizonte.
  - Los disparos propios y aliados usan el color de la pintura, salvo que se parezca al de la amenaza del mapa (menos de 55° en el círculo cromático): entonces pasan a cian, de modo que nunca se confunden con los enemigos.
- **Tienda, hangar y logros coherentes**: ficha comparativa de cada avión en tienda y hangar, muestra de color de cada pintura, el F-22 (450 monedas) ya no viene regalado, lo equipado siempre está en el inventario, y los logros muestran su progreso (p. ej. 3/10 misiones, 0/5 de mejora).
- **Adaptación a resoluciones y relaciones de aspecto**: escala tipográfica fluida y reglas para pantallas bajas, estrechas (4:3) y panorámicas (21:9). Verificado sin elementos fuera de pantalla en 820×512 (ventana mínima con escalado al 125 %), 1024×768, 1094×615, 1344×840 y 1536×864 px CSS. Respeta la preferencia de Windows de reducir animaciones.
- **Resolución dinámica**: si la GPU no sostiene ~50 FPS, la resolución interna baja por pasos (hasta 70 %) y se recupera cuando sobra margen. Medido en una Intel UHD 630 integrada a 1600×900: de 33–47 FPS a 50–60 FPS en los 10 mapas; en la NVIDIA no llega a activarse.
- **Física de vuelo con inercia y perfiles por avión (`motor3d.js` → `PERFILES_VUELO`)**: aceleración/frenado exponenciales, contravolante más rápido, límites blandos y alabeo/cabeceo/guiñada derivados de la velocidad real. El *F-35* es el más ágil, el *F-22* el más rápido y el *B-2* el más pesado (antes los cuatro se pilotaban igual).
- **Tonel evasivo `Shift`**: maniobra de 360° con fotogramas de intangibilidad, recarga visible en el HUD y bonificación por roce de proyectiles.
- **Cámara de persecución**: resorte críticamente amortiguado, anticipación en virajes, inclinación sutil, FOV dinámico y sacudida por *trauma* con ruido continuo (sustituye al temblor aleatorio por fotograma). Intensidad ajustable o desactivable.
- **Gráficos**: sombras reales del sol sobre terreno y río (antes el mapa de sombras estaba activo pero ninguna luz proyectaba), estelas de condensación en las puntas de ala, líneas de velocidad, corriente animada del río, explosiones por capas (destello, bola de fuego, chispas balísticas y humo que se expande), humo en aeronaves dañadas y destello emisivo al recibir impacto.
- **IA y justicia del combate**: los enemigos telegrafían cada disparo con un brillo de carga de 0.4 s y usan puntería predictiva parcial según dificultad y misión.
- **Dificultad Fácil / Normal / Difícil**, **calidad gráfica Alta / Media / Baja** y **vibración de cámara** en *Configuración*.
- **Audio**: bus maestro con compresor, capas de ruido filtrado para explosiones e impactos, zumbido continuo de turbinas que responde a la velocidad, alarma de casco crítico y sonido de tonel.
- **HUD**: viñeta roja de daño y pulso de casco crítico, indicador de recarga del tonel.
- **Soporte de mando** (Gamepad API, zona muerta analógica) y **pausa automática** al perder el foco.
- **Rendimiento**: pool fijo de 600 partículas reutilizables (antes se creaba un material por partícula en cada explosión, estela de meteoro y destello), caché de nodos de efectos (antes `getObjectByName` recorría todo el modelo GLB varias veces por fotograma) y sin `preserveDrawingBuffer`. Medido: ~3.5 ms por fotograma en calidad Alta sobre una Intel UHD 630 integrada.
- **Renders oficiales rehechos en Blender 5.2 Cycles** (`tools/GeneradorModelos/renderizar_estudio_cycles.py`): antes eran recortes de imágenes conceptuales con el fondo eliminado por umbral, y las variantes de cada modelo eran copias idénticas. Ahora se renderizan los modelos GLB reales del juego con iluminación de estudio (clave, relleno, dos contornos de color según el bando y cenital), HDRI de estudio, líneas de panel y desgaste procedurales, pintura satinada, sombra de contacto, resplandor en el plasma y fondo transparente:
  - `*_Render_UltraHD.png`: vista cenital ortográfica, proa arriba, 2048 px.
  - `*_Render_Game.png` y `F35_Render_Rival.png`: sprite de juego de 512 px (el rival con pintura carmesí).
  - `*_Render_3D_Top.png`: plano heroico en 3/4.
  - `Flota_Showcase.png`: alineación de la flota del jugador.
  - Limpieza de recursos: solo `Flota_Showcase.png` se conserva en el proyecto porque ilustra este README. Las otras 28 imágenes de presentación no son utilizadas por el juego y se regeneran con el estudio Cycles; `.gitignore` evita reincorporarlas accidentalmente.
  - Para regenerarlos: `blender -b --factory-startup --python tools/GeneradorModelos/renderizar_estudio_cycles.py -- [modelos] [--calidad final|prueba]`.
- **Arranque optimizado y aceleración por GPU dedicada**:
  - La pantalla de inicio ahora **carga el juego de verdad** (antes era un temporizador fijo mientras los modelos seguían cargando de fondo y los shaders se compilaban al despegar): texturas, los 12 modelos GLB y las fuentes en paralelo; construcción de escenas; y **precompilación de todos los shaders en la GPU**, incluidas sombras, partículas y efectos, dibujando una muestra de cada elemento fuera de pantalla. Resultado: sin tirones al entrar al hangar, al despegar ni en la primera explosión. La barra refleja el progreso real y muestra la GPU en uso.
  - **GPU dedicada en portátiles híbridos**: detección por DXGI y `--use-adapter-luid` en WebView2 (verificado: WebGL corre en la NVIDIA GeForce GTX 1050 en lugar de la Intel UHD 630). Además, la GPU dedicada se **despierta en paralelo** desde C# mientras WebView2 se inicializa (en portátiles Optimus está apagada hasta su primer uso): la creación del contexto WebGL bajó de ~950 ms a ~420 ms.
  - **SmartScreen desactivado para el host local**: WebView2 consultaba en línea la reputación de `condor.local` en cada arranque y retrasaba ~2,3 s la carga de la página (los scripts quedaban listos a los ~2,4 s; ahora a los ~0,13 s).
  - **Resultado medido** (arranque en caliente, NVIDIA GTX 1050, desde que Windows lanza el proceso hasta el menú con todo precargado): **de ~5,2 s a ~2,5 s**, con los shaders ya compilados y sin tirones posteriores.
  - Opciones de WebView2 revisadas: se retiró `--disable-gpu-driver-bug-workarounds` (desactivaba las correcciones de Chromium para drivers defectuosos y podía provocar cuelgues o artefactos) y otras opciones obsoletas; se desactivó la detección de oclusión de Windows, que podía frenar el renderizado; sin zoom, gestos ni atajos de navegador (F5, Ctrl+R...).
  - La pantalla de inicio se pinta antes de inicializar el motor, y la carga nunca se detiene aunque la ventana esté minimizada.
  - El estado de red se enviaba al motor cada 80 ms enumerando todas las interfaces de red de Windows; ahora la IP se cachea y solo se envía cuando algo cambia (o como latido cada segundo).
  - `RollForward=Major`: el juego arranca aunque el equipo solo tenga un runtime de .NET más reciente que el 8.
- **Limpieza del proyecto**: se eliminó la herramienta externa de capturas (`CapturadorRemoto`) y todos sus ganchos (API de depuración en `motor3d.js`, registro de errores en `index.html`, rutas en los generadores y `.gitignore`); el motor 2D heredado de WinForms (≈35 archivos C# que ya no se ejecutaban porque el juego solo abre `VentanaJuego3D`); las copias duplicadas de `assets/` en la raíz; las imágenes conceptuales, sprites y texturas que el juego no carga; y los scripts generadores obsoletos o que dependían de carpetas temporales externas. El juego conserva exactamente los recursos que usa (12 modelos GLB, 4 texturas, fuentes y logo). Todo lo eliminado sigue disponible en el historial de git (commit `c4a1a5f`).
- **Correcciones**:
  - El choque con meteoro causaba derrota instantánea incluso con *Escudo Invencible* o nave de reserva; ahora causa daño masivo coherente (arrasa el escudo y gran parte del casco) y respeta la invulnerabilidad.
  - Al reintentar desde el checkpoint del Jefe Final, derrotarlo reanudaba las oleadas en lugar de completar la misión.
  - Tras derrotar al último enemigo, los proyectiles enemigos restantes podían convertir una victoria en derrota; ahora se desintegran durante una pausa cinemática de victoria (cámara lenta al derribar al jefe).
  - Los choques con enemigos teletransportaban al jugador; ahora aplican un impulso físico.
  - El logro *Héroe del Cóndor* (completar las 10 misiones) se otorgaba al terminar la misión 5, y el contador de estrellas indicaba "de 15" en lugar de "de 30".
  - El logro *Avión mejorado* se otorgaba al empezar sin comprar nada, y *Vuelo con amigos* nunca se otorgaba.
  - El pulso de la lava se activaba en el nivel 4 (tormenta) en lugar de en los niveles volcánicos.

### Versión 5.0.0 — Edición 3D
- **Salto Completo a Gráficos 3D en Tiempo Real (`motor3d.js` + `VentanaJuego3D.cs`)**:
  - Integración de **Three.js WebGL 2.0** acelerado por hardware dentro de **Microsoft WebView2** en `.NET 8.0`.
  - **3 Aviones Esculpidos en 3D**: *Cóndor Dorado X* (inspirado en el logo oficial con alas invertidas y detalles de oro), *Caza F-35 Relámpago* y *Bombardero B-2 Espíritu*, con cabinas de cristal reflectante, misiles bajo las alas y conos de postcombustión en 3D.
  - **Hangar 3D Interactivo en el Menú Principal**: Cámara orbital alrededor de una plataforma circular iluminada donde el jugador inspecciona su avión 3D y cambia de modelo o pintura en tiempo real.
  - **5 Mundos 3D y Jefes Finales Colosales** (ampliados a 10 mapas distintos en la v5.1.0): *Valle del Titicaca*, *Cañón de la Tormenta*, *Glaciar Austral*, *Volcán en Erupción* y *Fortaleza Espacial*, con montañas 3D, agua/lava animada, nubes volumétricas y 5 Jefes Finales gigantes en 3D.
- **Integración del Emblema Oficial (`logo.png`)**:
  - Procesado con fondo transparente alfa e integrado en la Pantalla de Introducción, la cabecera del Menú Principal y el icono nativo de la ventana de Windows.
- **Diseño 100% Intuitivo para Cualquier Persona (Cero Tecnicismos)**:
  - Se eliminaron todos los términos técnicos internos, reemplazándolos por explicaciones claras, amigables y bien organizadas en español para todas las edades.

### Versiones Anteriores (v3.0.0 – v3.4.0)
> El motor 2D de estas versiones se retiró en la v5.1.0. Para consultarlo sin tocar tu copia de trabajo: `git worktree add ../CondorTactico-2D c4a1a5f`.

- **v3.4.0**: Motor de FX cinemáticos (`EfectosVisualesCombate.cs`), HUD militar holográfico de 5ª generación (`HudTacticoMilitar.cs`) y sintetizador de audio procedural PCM en memoria (`SintetizadorAudioTactico.cs`).
- **v3.3.0**: Pantalla de carga e introducción táctica a 60 FPS (`PantallaCarga.cs`), pipeline de precalentamiento asíncrono (`CargadorJuego.cs`) y rasterización paralela (`CacheSpritesAeronaves.cs`).
- **v3.2.0**: Corrección definitiva de controles desde el arranque (`WndProc`/`ProcessDialogKey`) y subventanas modulares.
- **v3.0.0 – v3.1.0**: Modelo vectorial B-2 Spirit AF 82-1071 con 4x SSAA, grilla espacial hash $\mathcal{O}(N+K)$, streaming asíncrono con LRU (`GestorRecursosAsincrono.cs`) y profiling en vivo (`ProfilerMotor.cs`).

---

## 👥 Equipo de Desarrollo y Créditos Institucionales

**Institución:** Universidad Nacional de Juliaca (UNAJ)  
**Escuela Profesional:** Ingeniería de Sistemas  
**Proyecto:** Cóndor Táctico 3D - Combate Aéreo en Tiempo Real  

**Autores:**
- **Ronal Abelin Larico Ccaso**
- **Clever Nandor Mamani Huallpa**
- **Jhon Yossep Hinojosa Apaza**
- **Jhon Alex Huaracallo Sucari**
- **Hector Carlos Torres Flores**
