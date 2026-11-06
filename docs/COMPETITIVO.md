# Desarrollo competitivo

El objetivo es consolidar el combate táctico 2 contra 2: pilotaje consistente, decisiones de equipo y resultados verificables. Campaña, entrenamiento y personalización acompañan este núcleo. Los referentes de diseño son Ace Combat 7 (sensación de vuelo), War Thunder (posición y energía), Project Wingman (identidad del armamento) y Rocket League (partidas compactas y aprendizaje). La dirección artística continúa siendo andina y futurista.

## Entregas y criterios de avance

| Etapa | Entrega | Condición para avanzar |
| :--- | :--- | :--- |
| Base · 5.3.11 | Medición local acotada, presentación competitiva opcional y banco reproducible. | Regresiones de ambos motores; registrar una referencia en equipos Windows reales antes de afirmar un objetivo de FPS. |
| Pilotaje · primera entrega 5.3.12 | Reserva compartida, recuperación explícita, inercia, giro según velocidad y práctica guiada de energía. | Verificar teclado, ratón, mando y distintas frecuencias de renderizado. Persecución está incorporada en 5.3.13; evasión y evaluación de jugadores son los siguientes pasos. |
| Equilibrio | Normalizar todo el equipo competitivo y definir funciones de los dieciséis aviones. | Validar estadísticas, poderes y variantes; medir resultados por mapa, nivel y composición con muestras suficientes. |
| Modo principal | Prototipo local «Control del cielo», 2 contra 2 de unos seis minutos y objetivos anunciados. | Probar rutas, reapariciones y oportunidades de remontada; comenzar con tres mapas y una cola principal. |
| Autoridad | Extraer la simulación del renderizado y ejecutar un servidor de partida local que resuelva daño y resultado. | Pruebas de clientes manipulados, latencia, pérdida, reordenamiento y reconexión; el cliente no decide sus impactos ni su derribo. |
| Clasificatorias | Identidad central, emparejamiento por habilidad/conexión/grupos y resultados verificables. | Infraestructura anterior estable y alojamiento definido; mantener la clasificación pública pendiente hasta entonces. |
| Aprendizaje y distribución | Repeticiones verificables, informe útil de partida, espectador y distribución Windows. | Migraciones, actualización, accesibilidad y sesiones largas en Windows; progresión competitiva sin ventajas compradas. |

Cada etapa se divide en cambios pequeños en `main`, con versiones que incrementan el último componente y commits `version: cambio breve`. La lista describe objetivos futuros, no capacidades ya implementadas. El servicio actual de clasificación sigue confiando en anfitriones autorizados; esta entrega no modifica esa confianza ni publica servicios.

## Medición implementada

En **Ajustes → Gráficos** se puede elegir presentación Cinemática o Competitiva, mostrar el indicador y abrir el informe local. La presentación Competitiva aplica reducción de movimiento y destellos y desactiva la composición cinematográfica durante el vuelo. Al volver al hangar se restauran las preferencias originales. No cambia terreno, coberturas, daño, colisiones, cadencia ni sensibilidad. La calidad gráfica sigue siendo una selección independiente.

`rendimiento.js` conserva una ventana circular de hasta 1800 intervalos activos y 256 respuestas de entrada; las colas pendientes están limitadas a 64 eventos. Las estadísticas se calculan al consultar el informe o actualizar el indicador una vez por segundo. El informe no incluye nombres, cuenta, texto del fuselaje ni coordenadas de jugadores; solo se genera en memoria y no se transmite ni guarda automáticamente.

| Campo | Qué representa |
| :--- | :--- |
| FPS | Fotogramas divididos por el tiempo total de la ventana; no promedia valores instantáneos de FPS. |
| P50/P95/P99 | Percentiles de intervalos entre fotogramas, en milisegundos. Se conservan los tirones largos durante juego activo. |
| Trabajo CPU | Tiempo de actualización y envío de comandos al renderizador; no mide ejecución de GPU. |
| Entrada a render | Desde el manejo de una tecla o clic/movimiento de ratón hasta el envío de render posterior a un paso de simulación que pudo consumirlo. No incluye latencia del dispositivo, cola previa del sistema operativo ni presentación física en pantalla. No mide el mando. |
| Llamadas y triángulos | Último fotograma, sumando las pasadas de composición. Las geometrías y texturas son contadores de recursos, no bytes de memoria gráfica. |
| Fotogramas sobre 50 ms | Contador acumulado desde el reinicio; los percentiles describen la ventana actual. |
| RTT | Última estimación disponible de red en el informe de Ajustes; `null` si no hay muestra. No equivale a latencia de entrada. |

El hangar, pausa, menú de arena, pérdida de foco, ventana oculta y pérdida del contexto no producen muestras. Se omite el primer intervalo al reanudar. La medición se reinicia al comenzar partida, redimensionar o cambiar calidad/perfil. El cambio automático de resolución permanece activo; el informe indica la escala y resolución al consultarlo. Al comparar resultados se deben revisar esos valores para evitar atribuir una mejora a una resolución interna menor.

La API inmutable de controles se añadió en 5.3.11. En 5.3.12 se aplica también en el bucle de arena, donde aún quedaba una copia por fotograma. La API de copia continúa disponible para editar ajustes; los mapas de teclas y botones de la referencia de lectura también están congelados.

## Pilotaje 3D · 5.3.12

`pilotaje.js` contiene reglas numéricas independientes de Three.js, utilizadas por jugador e IA de arena. Campaña conserva su sistema de movimiento. Las velocidades base, daños y cadencias de los dieciséis perfiles no cambian; la velocidad efectiva y la autoridad de giro sí dependen de las decisiones de pilotaje.

- Turbo consume 32 % de reserva por segundo. Agotarlo bloquea su encendido hasta soltarlo y recuperar 25 %; mantenerlo pulsado no produce microimpulsos de recarga y consumo.
- Frenar tiene prioridad y no consume turbo. La recuperación es del 14 % por segundo tras una espera de 0,75 segundos desde el último gasto. Turbo y freno simultáneos permiten frenar y recuperar, pero para rearmar un turbo agotado sigue siendo necesario soltarlo.
- Tonel consume 24 % de esa misma reserva y reduce la velocidad en un 7 % del crucero del avión, respetando el mínimo. Mantiene duración, enfriamiento e invulnerabilidad; exige energía además de enfriamiento. Sin dirección elegida gira a la derecha; el alabeo explícito tiene prioridad sobre el giro de teclado, cursor o mando.
- Soltar turbo deja perder el exceso de velocidad gradualmente; el freno actúa de forma más rápida. La gravedad arcade conserva la relación entre ascenso, picado y velocidad. Los giros y el cabeceo tienen un coste de velocidad; la máxima eficiencia de giro está cerca del 85 % de crucero y disminuye hacia los extremos, conservando control a baja velocidad.
- Reaparecer restaura energía, rearme y enfriamiento del tonel. Una reaparición durante la práctica reinicia la lección a una altura de instrucción segura.

La barra existente muestra energía y el estado del tonel, con texto para agotamiento y recuperación. No se añade una segunda reserva. La presentación competitiva mantiene visibles las mismas señales.

**Gestión de energía** se elige en el entrenamiento de mundo 3D. Usa el avión seleccionado, sin enemigos ni fenómenos aleatorios: un segundo de impulso por encima del 115 % de crucero, soltar hasta recuperar 95 % y completar un tonel. Muestra las teclas reasignadas y confirma el resultado al finalizar. Su pausa detiene vuelo, energía y avance de la lección, sin aplicar esa regla a las partidas de red. No concede progreso ni recompensas y no modifica el inventario; no funciona como certificación de habilidad ni altera el emparejamiento.

La física sigue ejecutándose a 60 pasos por segundo. Las pruebas comparan trayectorias y reservas de los dieciséis modelos con renderizado simulado de 20, 30, 60, 144 y 240 FPS; comprueban teclado reasignado, ratón y mando. La equivalencia matemática no sustituye pruebas físicas de dispositivos o de equilibrio entre jugadores. Las reglas siguen ejecutándose en clientes; el servidor autoritativo continúa siendo una etapa pendiente.

## Banco de navegador

Instalar las dependencias indicadas en el README y ejecutar desde la raíz:

```sh
npm run medir:rendimiento -- --segundos=15 --perfil=competitivo --calidad=media --salida=/tmp/condor-rendimiento.json
```

En Windows, usar una ruta de salida válida para ese equipo. `--salida` es opcional y crea un informe nuevo; no sobrescribe archivos existentes. Los informes son resultados de medición, no forman parte del repositorio. `CHROMIUM_PATH` permite indicar un Chromium ya instalado.

El banco arranca el juego completo, muestra el HUD y recorre entrenamiento de campaña, arena del valle y arena orbital. Usa B‑2, tres dianas, disparo continuo, una semilla fija y dos segundos de preparación por escenario. La duración admite entre 3 y 120 segundos; tres segundos sirven para comprobar el circuito y resultan insuficientes para sacar conclusiones de rendimiento. Se usa un contexto de navegador aislado sin cuentas ni servicios remotos.

El modo predeterminado fuerza SwiftShader para una comprobación portable. `--gpu=auto` solicita el renderizador que seleccione Chromium; hay que verificar su nombre en el informe porque puede recurrir a software. Ninguno de los dos modos ejecuta WinForms/WebView2. Para comparar perfiles, ejecutar uno después del otro con el mismo equipo, resolución, calidad, duración y carga de fondo; repetir al menos tres veces y comparar la variación, no un porcentaje de mejora de una sola muestra.

## Validación nativa pendiente de equipo Windows

1. Registrar versión del ejecutable, Windows, WebView2, CPU, GPU/controlador, resolución, frecuencia de pantalla y calidad. Definir un equipo mínimo y otro recomendado con modelos concretos antes de publicar requisitos de rendimiento.
2. Completar el recorrido del banco en la aplicación, y sesiones de al menos diez minutos en campaña y arena. Probar Cinemática y Competitiva manteniendo la misma calidad; copiar el informe local después de cada recorrido.
3. Probar teclado, ratón y mando, reasignaciones, pérdida de foco, pantalla completa, reapariciones y pérdida/recuperación del contexto. La medición de teclado/ratón no permite afirmar una cifra de latencia física de extremo a extremo.
4. Objetivo inicial propuesto: 60 FPS a 1080p/Media en el equipo de referencia. Evaluar también P95/P99, resolución interna, cierres y crecimiento de recursos entre partidas. La compilación cruzada y los resultados de SwiftShader no certifican ese objetivo.

Las pruebas automatizadas cubren aritmética, límites de memoria, exclusión de pausas y respuestas pendientes; Chromium comprueba ambos modos, render, persistencia del perfil y conservación de controles y mundo al cambiar la presentación.

## Persecución · 5.3.13

El entrenamiento 3D permite elegir Persecución táctica. El instructor usa un GLB real y un aro de referencia de shader propio, con ruta circular segura. Exige dos segundos dentro de la mira a 100–550 m y después cuatro segundos continuos a 150–350 m, diferencia de velocidad de hasta 30 m/s y al menos 25 % de energía. Perder el criterio reinicia el tramo continuo y se registra en el informe. La pausa congela al instructor y la simulación; al salir se libera su modelo y el aro. No otorga monedas, XP ni rango.

## Evasión · 5.3.14

La práctica de evasión anuncia cada ataque 0,85 segundos antes de disparar y mantiene fija la trayectoria. El vuelo del proyectil dura 0,6 segundos. Se puede salir de la línea o ejecutar un tonel durante el contacto; un tonel demasiado temprano deja de proteger al llegar el ataque. La comprobación usa segmentos relativos para evitar atravesar al avión entre pasos. Tres evasiones completan el ejercicio; los impactos de práctica no quitan vida ni escudo. Avisos y proyectiles se congelan en pausa y se liberan al salir. El informe muestra intentos y evasiones, sin premios ni progreso.

## Control del cielo (5.3.16)

Centro de operaciones → Control del cielo. Dos equipos de dos pilotos, seis minutos y meta de 120 puntos: ocupar una esfera de 180 m suma un punto por segundo al equipo; un derribo suma cinco. Dos aliados no duplican la captura y la presencia rival la detiene. La zona rota cada 70 segundos; se anuncia la siguiente durante los últimos doce. Un empate abre hasta treinta segundos de prórroga. Reaparición en tres segundos, con protección que impide capturar hasta terminar.

Kuntur, Inti y Supay comparten posiciones de objetivos pero tienen coberturas propias y simétricas. La geometría sólida visible procede de los mismos descriptores que las colisiones continuas. El escenario conserva sus coberturas en todas las calidades. El cielo, la señal de captura, los grabados y la cordillera/anillo son procedurales originales; se respetan reducción de movimiento y destellos.

Los dieciséis aviones se reparten entre multirrol, interceptor, asalto y escolta. Todos están disponibles en este modo con estadísticas base, sin otorgar propiedad ni gastar monedas. EMP, escudo y salto usan la misma reserva y variante neutra. El daño se reparte entre los cañones de cada ráfaga; no se multiplica por llevar triple láser. El tiempo teórico de derribo entre cualquier pareja está entre tres y ocho segundos con todos los disparos acertados; esto no sustituye pruebas humanas de equilibrio.

La práctica ejecuta exactamente el núcleo de combate de 60 Hz dentro de un Web Worker, con tres pilotos IA. La pausa detiene esa práctica. Entradas, movimiento, colisiones, poderes, impactos, reapariciones y marcador pertenecen a esa autoridad. El render recibe estados a 20 Hz. Estas partidas no otorgan progreso ni MMR.

## Autoridad independiente y red local (5.3.17)

Control del cielo puede usar el [servidor local de combate](../tools/ServidorCombate/README.md). Comparte física y reglas con la práctica; el render solo transmite controles. La predicción guarda como máximo 120 entradas y las reconcilia contra el último control aplicado por la autoridad. Los otros pilotos se interpolan entre estados; al perder conexión se detiene la predicción tras 250 ms. El menú neutraliza los controles pero no pausa al servidor. La reconexión automática conserva identidad y estadísticas, con una ventana de treinta segundos.

Los barridos de proyectiles comparan el primer impacto contra jugadores en movimiento y cobertura, independientemente del orden de los pilotos. Los estados binarios están acotados y se valida longitud, versión, identidades y números finitos. Las pruebas de integración envían intentos de teletransporte, salud y daño falsos, rechazan mensajes HIT y verifican reanudación real.

## Acabado y medición (5.3.18)

Las torres de Kuntur, las agujas de Inti y los bastiones de Supay usan troncos de prisma distintos. El recorte de colisión utiliza las mismas caras, inclinación y rotación que la geometría visible. Los materiales PBR añaden estratos, vetas de hielo, acabado metálico y grabados de chakana originales. Las señales de piloto combinan triángulo/azul para aliados y cuadrado/naranja para rivales, sin alterar el color de su pintura.

`node tools/medir-combate.cjs --salida informe.json` simula tres partidas completas con cuatro IA y registra percentil 95 del paso, proyectiles simultáneos, tamaño de estado y resultados. Es una carga reproducible de CPU y protocolo, no una prueba de GPU ni de equilibrio humano. El tiempo dentro del objetivo cuenta también cuando está disputado; la puntuación se detiene mientras hay ambos equipos.

## Validación nativa de Windows (5.3.19)

`./tools/validar-windows.ps1 -Configuracion Ambas` abre la ventana real del juego en Debug y Release, con WebView2 y SQLite aislados en un directorio temporal. Comprueba carga de recursos, controles sintéticos, energía, persecución, evasión y los tres mapas de Control del cielo; detecta errores de JavaScript/shader, exige fotogramas y vuelve al menú entre escenarios. El perfil temporal se elimina al cerrar y no se copia ni modifica el perfil del jugador. El servicio de recursos cifrados incluye explícitamente las solicitudes de trabajadores y sus importaciones.

Los informes JSON incluyen Windows, .NET, renderizador WebGL, resolución, percentiles de fotograma y CPU, memoria de recursos y estado del combate. Actions ejecuta ambos tipos de compilación y adjunta los informes. `-Segundos 1800` permite una sesión de carga larga por escenario en un equipo de prueba. La prueba usa controles sintéticos: la respuesta de mandos físicos, audio en altavoces, latencia real de pantalla, estabilidad térmica y rendimiento con una GPU concreta se deben comprobar en ese hardware. No se certifican desde Linux ni desde un ejecutor virtual de CI.

## Escala gráfica (5.3.20)

Las cordilleras exteriores son un terreno continuo de crestas fractales, con cumbres nevadas, en lugar de montañas cónicas repetidas. Se sitúan fuera del límite jugable. La calibración lineal del color conserva contraste entre suelo, cobertura y pintura; el escudo activo y la protección al reaparecer se ven sobre el avión con una envolvente tenue. Calidad alta y ultra usan materiales físicos con barniz y detalle procedural; media y baja reducen el coste de sombreado con materiales estándar. Objetivos, siluetas sólidas, señales de equipo y reglas permanecen visibles en todas las calidades.

El salto bloqueado por cobertura conserva su carga y avisa al piloto. Una ausencia individual de más de treinta segundos resuelve la partida por abandono; si ambos equipos quedan en esa situación, termina en empate. Control del cielo impone el modo de práctica incluso si quien lo inicia omite esa opción, para evitar recompensas accidentales en este laboratorio local.
