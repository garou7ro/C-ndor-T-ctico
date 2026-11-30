# Referencia de calidad: vuelo, combate y escenarios

Evaluación: 7 de noviembre de 2026. Prioridad del proyecto: vuelo/combate y gráficos. Primera entrega en desarrollo sobre 5.3.20; no certifica equivalencia con un juego comercial.

## Alcance de la referencia

Ace Combat 7 no está instalado en este equipo. No se analizaron su ejecutable, sus recursos ni su código. La referencia externa procede de [las características publicadas por Bandai Namco](https://en.bandainamcoent.eu/ace-combat/news/new-features-and-story-details-of-ace-combat-7-skies-unknown) y de las entrevistas con sus creadores: [parte 1](https://www.bandainamcostudios.com/en/behind-the-game/205) y [parte 2](https://www.bandainamcostudios.com/en/behind-the-game/252). Describen la presencia del cielo en el juego y la prioridad de conservar la sensación de control; no proporcionan algoritmos ni valores de vuelo que podamos verificar.

La lectura del código de Cóndor Táctico confirma dos sistemas diferentes: campaña con movimiento sobre un plano y arena con orientación y posición 3D. Esa diferencia es una brecha principal para la referencia solicitada. REA se utilizó para observar la ejecución del proyecto, no para sustituir la lectura del repositorio.

## Primera entrega implementada

Actualización de presentación: esta base inicial se revisó tras la evaluación del usuario. La [auditoría visual con REA](AUDITORIA_VISUAL_REA.md) documenta el sistema actual de paisaje, color, nubes y HUD. En las arenas terrestres nuevas sustituye los bancos instanciados descritos en la entrega inicial de abajo.

Disponible en **Centro de operaciones → Entrenamiento → Mundo 3D**, Deathmatch 3D y 2 vs 2 de arena. Control del cielo conserva su presentación y núcleo autoritativo actuales.

- **Seguimiento persistente.** Un rival cercano a la mira se selecciona inicialmente y permanece seleccionado al maniobrar, hasta salir de 2400 m, desaparecer o ser derribado. `T` cambia de rival; pulsar el stick izquierdo del mando hace lo mismo. La acción se puede reasignar en teclado y mediante el mapa de mando existente. En Ajustes aparece como «Cambiar objetivo (arena 3D)». La pausa ignora esta acción.
- **Información de persecución.** El panel muestra nombre, distancia y velocidad de cierre o separación. Conserva el marcador y la flecha existente cuando el blanco sale de pantalla. El nombre se anuncia al cambiar, sin anunciar cada actualización de distancia.
- **Solución de cañón.** La anticipación resuelve el encuentro entre proyectil y velocidad actual del rival. No ofrece solución cuando excede la vida del proyectil (1,45 s) o el límite de asistencia existente (1100 m). El círculo señala dónde apuntar; el rival puede maniobrar y la cobertura puede detener el proyectil. Conserva el cono de asistencia de 0,07 radianes: seguir un blanco detrás del avión no gira las balas hacia él.
- **Bancos de nubes.** Nueve bancos originales con capas instanciadas y ruido procedural sustituyen los 44 sprites antiguos. Una única malla produce volumen aparente y la niebla cambia gradualmente al atravesarlos. No utiliza raymarching ni es volumetría real. Las calidades dibujan 54/90/126/162 capas; centros y cálculo de densidad permanecen comunes, aunque la apariencia varía con el detalle. La órbita queda excluida. Reducir movimiento congela el ruido decorativo.

Las nubes son presentación: no ocultan contactos del radar ni alteran adquisición, IA, armas o colisiones. Añadir consecuencias tácticas al clima requiere reglas compartidas con la autoridad. Esta base no añade misiles estándar.

## Operación de campaña 3D implementada

**Campaña → Preparar operación → Despegar** abre «Intercepción sobre el Titicaca». Es una operación independiente de las diez misiones clásicas, con resultados propios y la aeronave equipada. Reutiliza `VueloCondor`, los controles, energía, daño y armas de arena. Las reglas de objetivos viven en `campana-vuelo.js`, separadas del renderizado y de SQLite.

1. Leer el briefing antes de iniciar el reloj y alcanzar el aro de salida.
2. Navegar entre tres sectores e interceptar un enlace móvil en cada uno. Cada enlace tiene dos escoltas y 110 segundos antes de escapar. Torre Killa indica el objetivo y el sistema selecciona el enlace al comenzar cada encuentro.
3. Regresar a la baliza segura a menos de 180 m. Derribar los tres enlaces sin regresar todavía no concede victoria.

La salida dispone de siete minutos de simulación. Perder el avión, dejar escapar un enlace o agotar el tiempo causa derrota. No hay reaparición. Pausar congela objetivos, vuelo, disparos y reloj; reiniciar crea una salida nueva. El mundo de Titicaca tiene su propia entrada de caché, lago elevado, relieve bajo, rocas escasas y cielo de atardecer; no es todavía la reconstrucción detallada del escenario propuesta para la etapa gráfica.

Victoria: 480 monedas base, más derribos y las mejoras de economía existentes; la experiencia incluye tiempo de vuelo. Las tres estrellas premian completar, volver en cinco minutos y conservar al menos 50 % del casco. SQLite guarda el máximo de estrellas y puntos en `operacionTiticaca`; repetir un resultado ya registrado no duplica premios. Las derrotas conservan la mejor marca. La operación no desbloquea niveles clásicos ni modifica MMR. El guardado anterior continúa funcionando, sin cambiar el esquema de base de datos.

Se mantiene JavaScript para integrar la misión con el renderizado existente y C# para el guardado transaccional. Las reglas de misión son independientes y deterministas. La autorización para usar otros lenguajes se aplicará cuando una medición identifique una parte que necesite migración; no se ha evaluado ni iniciado un cambio de motor.

## Evidencia de ejecución con REA

El banco abrió Edge con un perfil temporal sin cuenta, sirviendo el juego en loopback. Preparó las partidas y REA observó pasivamente. La página anterior utilizó los scripts originales de HEAD; la posterior utilizó el árbol modificado.

| Comprobación | Evidencia | Alcance |
| :--- | :--- | :--- |
| Arena anterior, controles y datos de vuelo | `ev_d6679feecccda11bc8ffcd293129e830fc5b4f706f3786144b3dd52ef8bdf723` | Página local en ejecución, sin panel nuevo. |
| Panel posterior: seguimiento, separación y anticipación | `ev_2876000db151bf33482625294ae103489cfd78c69cdd31a8c9e1e560f7481672` | Texto y estructura accesible; no demuestra por sí solo exactitud física. |
| Imagen anterior | `ev_eddf1b201c3cf6106a2989f980eb523adab41b118547e8d8ed4ded63ce478e78` | Captura puntual de la arena original. |
| Imagen posterior | `ev_cdc6539c687964a63cc7bbdd25bafe0a07795c0ac1cf818ba00500ba57b777e9` | Captura puntual de la escena modificada. |
| Operación 3D: informe de Torre Killa y salida sin reaparición | `ev_06b9880274e0d05d60c7353526e26ad515045478b45dd737313663b3e2dab2fb` | Ejecución del juego sin modificaciones de prueba: informe de derrota con cero intercepciones; no prueba de victoria humana. |

REA observa desde su conexión, sin cubrir toda la actividad previa. Las escenas cambian posición, tiempo y fenómenos: no son una comparación sincronizada de rendimiento ni de fidelidad. Las pruebas deterministas y de navegador comprueban los comportamientos específicos. El paquete completo de evidencia se conserva como artefacto local de esta evaluación, fuera del repositorio.

## Verificación

- `npm test`: 151 pruebas aprobadas, incluyendo selección, intercepción, atmósfera, reglas de la operación y regresiones de vuelo, red, inventario e interfaz.
- `node --test tools/tests/blancos-browser.cjs`: juego completo, teclado reasignado, mando simulado por pulsación, persistencia al girar, pausa, pérdida del blanco y caducidad del tiro.
- `node --test tools/tests/atmosfera-browser.cjs`: shader real, cuatro calidades, una llamada de dibujo del módulo y liberación de recursos.
- `dotnet build CondorTactico/CondorTactico.csproj -c Debug --no-restore`: compilación correcta, sin errores ni advertencias.
- `dotnet build CondorTactico/CondorTactico.csproj -c Release --no-restore`: compilación con los recursos web cifrados.
- `dotnet run --project tools/PruebasLogica/PruebasLogica.csproj`: 41 pruebas aprobadas, incluyendo recompensa fija de la operación, idempotencia, mejores marcas y conservación de campaña/MMR.
- `node --test tools/tests/campana-vuelo-browser.cjs`: briefing, pausa/reinicio, tres intercepciones, regreso obligatorio, derrota por escape/colisión, recarga del guardado y salida posterior a arena. La prueba prepara posiciones y daño y fija el movimiento del jugador en una copia de prueba para aislar los objetivos; no representa una sesión humana completa.

Las pruebas gráficas utilizan `CHROMIUM_PATH=C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe` y SwiftShader. Comprueban funcionamiento en navegador; no certifican 60 FPS en GPU física ni sustituyen WebView2. El mando es simulado: falta probar un dispositivo físico.

Los scripts web usan finales de línea LF mediante `.gitattributes`: las pruebas que insertan observadores en una copia en memoria necesitan que sus anclas funcionen también en Windows.

## Entregas siguientes

| Orden | Entrega propuesta | Criterio de aceptación |
| :--- | :--- | :--- |
| 1 | Implementada: operación independiente de intercepción sobre el Titicaca, con vuelo libre, briefing y tres enlaces móviles. | Reglas, guardado y recorrido automatizado comprobados. Falta evaluar una sesión humana de 5–8 minutos y calibrar dificultad con teclado/mando; no convertir las diez misiones antes de esa evaluación. |
| 2 | Pilotaje avanzado opcional y cámara refinada. | Ejes locales, alabeo y giro deliberados; teclado/ratón/mando; equivalencia a 30/60/144 Hz y reducción de movimiento. Mantener el perfil asistido para aprender. |
| 3 | Misil estándar, adquisición, recarga y alerta direccional. | Estados de búsqueda/adquisición/lanzamiento, alcance y giro limitados, aviso de amenaza y evasión comprobable. Autoridad de impactos antes de habilitarlo en Control del cielo. |
| 4 | Escenario Titicaca/cordillera con terreno, iluminación, agua y nubes integrados. | Cuatro calidades; sin transparencias rotas ni recursos acumulados al reiniciar. Medir GPU, memoria y fotogramas en Windows identificado. Separar tratamiento visual de reglas climáticas. |
| 5 | Prueba de calidad de la misión completa. | Sesiones humanas de teclado/mando, legibilidad de blancos y obstáculos, 30 minutos de estabilidad. Objetivo propuesto de 60 FPS a 1080p/Media en hardware definido; no publicarlo antes de medirlo. |

La base de blancos/atmósfera y una operación independiente de campaña de vuelo libre están implementadas. Pilotaje avanzado, misiles estándar, atmósfera táctica, conversión de las diez misiones y equivalencia de calidad con Ace Combat 7 siguen pendientes. La aceptación humana y el rendimiento físico continúan abiertos.
