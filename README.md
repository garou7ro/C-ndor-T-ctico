# 🦅 Cóndor Táctico 3D - Combate Aéreo en Tiempo Real

[![.NET 8.0](https://img.shields.io/badge/.NET-8.0--windows-512BD4?logo=dotnet&logoColor=white)](https://dotnet.microsoft.com/)
[![Three.js WebGL 2.0](https://img.shields.io/badge/3D%20Engine-Three.js%20WebGL%202.0-00dcff?logo=threedotjs&logoColor=white)](#-mapa-ágil-de-arquitectura-y-memoria-del-código)
[![WebView2 GPU](https://img.shields.io/badge/Host-WebView2%20GPU%20Accelerated-0078D6?logo=microsoftedge&logoColor=white)](#-mapa-ágil-de-arquitectura-y-memoria-del-código)
[![Platform: Windows](https://img.shields.io/badge/Platform-Windows%2010%2F11-0078D6?logo=windows&logoColor=white)](https://www.microsoft.com/windows)
[![Network: UDP LAN + Internet](https://img.shields.io/badge/Network-UDP%20LAN%20%2B%20Internet-blue)](#subsistema-de-red-cliente-servidor-udp)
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
| **Proyecto** | [`CondorTactico/Program.cs`](./CondorTactico/Program.cs) | Punto de entrada principal: inicializa `GestorEstadoGlobal` y lanza `VentanaJuego3D`. |
| **UI 3D** | [`CondorTactico/UI/VentanaJuego3D.cs`](./CondorTactico/UI/VentanaJuego3D.cs) | **Host nativo acelerado por GPU (`WebView2`)**: sirve `https://condor.local/index.html`, aplica el icono oficial `logo.png` y conecta el motor 3D con `GestorEstadoGlobal` y `GestorRedClienteServidor`. |
| **Web 3D** | [`CondorTactico/wwwroot/index.html`](./CondorTactico/wwwroot/index.html) | **Estructura de todas las pantallas**: pantalla de inicio con carga real, menú principal sobre el hangar 3D, ventana modal común, HUD de combate, pausa/resultados y notificaciones. |
| **Web 3D** | [`CondorTactico/wwwroot/css/estilos.css`](./CondorTactico/wwwroot/css/estilos.css) | **Sistema visual único**: tokens de color, escala tipográfica fluida (se adapta a resolución, escalado de Windows y relación de aspecto) y componentes reutilizables (botones, paneles, tarjetas, pestañas, barras). |
| **Motor 3D** | [`CondorTactico/wwwroot/js/motor3d.js`](./CondorTactico/wwwroot/js/motor3d.js) | **Motor Gráfico 3D (Three.js WebGL 2.0)**: Esculpe en 3D el *Cóndor Dorado X*, *Caza F-35 Relámpago* y *Bombardero B-2 Espíritu*, Hangar 3D orbital, 5 biomas 3D, Jefes Finales 3D, ondas expansivas y audio Web Audio API. |
| **UI JS** | [`CondorTactico/wwwroot/js/interfaz.js`](./CondorTactico/wwwroot/js/interfaz.js) | **Interfaz y puente C#**: campaña, multijugador (salas LAN, código directo y sala de espera con avión, pintura, equipo y mapa), hangar, tienda, progreso, ajustes, pausa y resultados; economía, logros y guardado. |
| **Mapas** | [`CondorTactico/wwwroot/js/escenarios.js`](./CondorTactico/wwwroot/js/escenarios.js) | **Un escenario propio por nivel**: relieve periódico sin costuras, agua/lava/hielo, decoración instanciada, clima, relámpagos, erupciones e iluminación de cada uno de los 10 mapas. |
| **Iconos** | [`CondorTactico/wwwroot/js/iconos.js`](./CondorTactico/wwwroot/js/iconos.js) | **Iconografía lineal propia** (SVG, hereda el color del texto). |
| **Web Lib** | [`CondorTactico/wwwroot/lib/three.min.js`](./CondorTactico/wwwroot/lib/three.min.js) | Librería gráfica 3D Three.js empaquetada localmente para ejecución 100% offline. |
| **Core** | [`CondorTactico/Core/GestorEstadoGlobal.cs`](./CondorTactico/Core/GestorEstadoGlobal.cs) | **Estado global y persistencia JSON (`%LocalAppData%\CondorTacticoUNAJ`)**: Perfil del piloto, monedas, experiencia, catálogo de tienda, niveles desbloqueados y logros. |
| **Core** | [`CondorTactico/Core/SelectorGpuAltoRendimiento.cs`](./CondorTactico/Core/SelectorGpuAltoRendimiento.cs) | **Selección de GPU dedicada (DXGI)**: en portátiles híbridos (NVIDIA/AMD + Intel) detecta la GPU de mayor rendimiento y se la indica a WebView2 para que WebGL no use la integrada. |
| **Networking**| [`CondorTactico/Networking/RedClienteServidor.cs`](./CondorTactico/Networking/RedClienteServidor.cs) | **Motor de Red UDP LAN + Internet**: Auto-descubrimiento LAN Broadcast (`:15051`), Codificador de Invitación (`CodificadorSalaTactica` `CT-...`), modos `1v1`/`2v2`/`Coop`. |
| **Tools** | [`tools/GeneradorModelos/generar_modelos_3d_master.py`](./tools/GeneradorModelos/generar_modelos_3d_master.py) | **Generador de modelos (Blender)**: construye y exporta los 12 GLB del juego a `wwwroot/assets/modelos/`. |
| **Tools** | [`tools/GeneradorTexturas/generar_texturas_juego.py`](./tools/GeneradorTexturas/generar_texturas_juego.py) | **Generador de texturas (NumPy + Pillow)**: roca y normales del meteoro y sprites de humo y chispas que usa el motor 3D. |
| **Tools** | [`tools/GeneradorModelos/renderizar_estudio_cycles.py`](./tools/GeneradorModelos/renderizar_estudio_cycles.py) | **Estudio de render Blender Cycles**: genera todos los renders de `assets/renders/` desde los GLB reales del juego (vista cenital 2048 px, sprite 512 px, plano heroico 3/4 y alineación de la flota). |

---

## 🎮 Controles de Combate

| Acción | Control / Tecla | Detalle de Operación |
| :--- | :--- | :--- |
| **Volar / Mover tu Avión 3D** | `🠔 🠖 🠕 🠗` o `W A S D`, `Ratón` o stick del mando | Vuelo con inercia: cada avión acelera, frena e inclina las alas a su manera. Configurable en *Ajustes*. |
| **Disparar Cañones Láser** | `Espacio`, `Clic Izquierdo` o `A` / `RT` del mando | Dispara ráfagas dobles o triples según el avión 3D equipado. |
| **Tonel Evasivo** | `Shift` o `F`, `X` / `LB` del mando | Giro de 360° con impulso lateral: los disparos y meteoros te atraviesan durante 0.42 s. Rozar proyectiles recarga el superpoder. |
| **Activar Superpoder** | `Q`, `E`, `Clic Derecho` o `B` / `RB` del mando | Activa el superpoder equipado (*Onda Paralizante*, *Escudo Invencible*, *Fuego Triple Rápido* o *Explosión Solar*). |
| **Menú de Pausa** | `P`, `Escape` o `Start` del mando | Pausa la partida para continuar, reintentar desde el Jefe Final o volver al menú. El juego también se pausa solo al cambiar de ventana. |

---

## 🚀 Compilación y Ejecución

```powershell
# Ubicarse en el directorio raíz del proyecto
cd JuegoAviones

# Compilar la solución (.NET 8.0 Windows + WebView2 3D)
dotnet build CondorTactico.slnx

# Ejecutar Cóndor Táctico 3D
dotnet run --project CondorTactico/CondorTactico.csproj
```

**Requisitos:** el SDK de .NET 8 o posterior para compilar. Para jugar basta el runtime de escritorio .NET 8 o uno más reciente (el juego usa automáticamente .NET 10/11 si falta el 8) y el runtime de Microsoft Edge WebView2, ya incluido en Windows 10/11.

**Publicar el juego (un único ejecutable con los recursos cifrados):**

```powershell
dotnet publish CondorTactico/CondorTactico.csproj -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -p:PublishReadyToRun=true -p:DebugType=none -o publicacion
```

En **Release**, la tarea `tools/Empaquetador/EmpaquetarRecursosCifrados.cs` (la compila el propio MSBuild, sin herramientas externas) minifica el JavaScript y el CSS, empaqueta `wwwroot` comprimido, lo cifra con AES-256 y lo firma con HMAC-SHA256, y lo incrusta en el ejecutable con claves nuevas en cada compilación. El juego lo descifra en memoria al arrancar (en paralelo con WebView2, ~0,5 s) y lo sirve sin escribir nada en disco ni en la caché del navegador; si el ejecutable se manipula, la firma no coincide y no carga. El ejecutable publicado ignora además las variables de entorno y directivas de WebView2 que abrirían la depuración remota. En **Debug** el juego lee la carpeta `wwwroot` como siempre. Opciones: `-p:CifrarRecursos=false` (publicar sin cifrar) y `-p:PermitirDepuracionRemota=true` (solo para pruebas automáticas).

**Diagnóstico de arranque:** cada inicio guarda los tiempos de cada fase y la GPU que usa WebGL en `%LocalAppData%\CondorTacticoUNAJ\diagnostico_arranque.log`. Para forzar la GPU integrada (por ejemplo, ante un problema de drivers), ejecuta el juego con la variable de entorno `CONDOR_GPU=integrada`; `CONDOR_PRECALENTAR_GPU=0` desactiva el despertar anticipado de la GPU dedicada.

---

## 📝 Registro de Estado y Avances del Proyecto

### Versión 5.1.0 — Pulido de Jugabilidad Profesional (Versión Actual)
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
