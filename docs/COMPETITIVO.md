# Desarrollo competitivo

El objetivo es consolidar el combate táctico 2 contra 2: pilotaje consistente, decisiones de equipo y resultados verificables. Campaña, entrenamiento y personalización acompañan este núcleo. Los referentes de diseño son Ace Combat 7 (sensación de vuelo), War Thunder (posición y energía), Project Wingman (identidad del armamento) y Rocket League (partidas compactas y aprendizaje). La dirección artística continúa siendo andina y futurista.

## Entregas y criterios de avance

| Etapa | Entrega | Condición para avanzar |
| :--- | :--- | :--- |
| Base · 5.3.11 | Medición local acotada, presentación competitiva opcional y banco reproducible. | Regresiones de ambos motores; registrar una referencia en equipos Windows reales antes de afirmar un objetivo de FPS. |
| Pilotaje | Evaluar conservación de velocidad, altura, turbo y coste de maniobras; ejercicios de persecución y evasión. | Comparar teclado, ratón y mando; verificar independencia de la frecuencia de renderizado y respuestas posibles a cada habilidad. |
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

La lectura de configuración de arena ahora reutiliza una referencia inmutable. La API de copia continúa disponible para editar ajustes; los mapas de teclas y botones de la referencia de lectura también están congelados.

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
