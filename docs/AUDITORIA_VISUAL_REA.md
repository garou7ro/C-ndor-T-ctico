# Auditoría visual y reconstrucción de la presentación 3D

## Problema y referencia

Las primeras entregas añadieron mecánicas, pero conservaron terreno ondulado de baja definición, columnas repetidas, agua con filamentos anchos y un horizonte cubierto de niebla blanca. No eran un salto visual hacia la referencia solicitada. Además, la operación 3D estaba detrás de varias opciones mientras la entrada principal llevaba a la campaña cenital.

La referencia de dirección visual es la [explicación de los artistas de Bandai Namco](https://www.bandainamcostudios.com/en/recruit/career/interview/414), incluida su imagen de paisaje: escala aérea, sombras del relieve, brillo lacustre y nubes con iluminación y volumen. Ace Combat 7 no está instalado: no se decompiló ni se extrajeron sus recursos. La referencia no establece algoritmos ni valores internos del juego.

## Observaciones, hipótesis y cambios comprobados

| Hallazgo | Evidencia y corrección |
| :--- | :--- |
| La imagen original parecía una arena de obstáculos flotando sobre agua estampada. | Captura anterior de la escena real con REA. El terreno y el agua se sustituyeron por una superficie andina continua, costa irregular, detalles de vegetación/roca y reflejo solar con Fresnel. Las columnas se retiran en las arenas terrestres nuevas. Cambian sus rutas y coberturas; no es solamente un cambio cosmético. |
| Los materiales nuevos se veían demasiado oscuros en el juego aunque sus pruebas aisladas tenían color correcto. | Revisión del renderizador y la composición: faltaban salida sRGB y conversión final de la composición. Se corrigió esa ruta. Una prueba de píxel de gris lineal 0,18 comprueba salida sRGB de aproximadamente 118/255, tanto en render directo como compuesto, para evitar omitir o duplicar gamma. |
| Las nubes se distinguían al mirar arriba en una prueba aislada, pero no desde la cámara de persecución. | El límite de 150 m por paso dejaba sin integrar buena parte de la capa en rayos oblicuos. Se integra todo el intervalo y se usa densidad de bancos con lóbulos 3D. La prueba usa ahora cámara frontal, FOV 64 y calidad media. |
| El escenario quedaba encajonado detrás de montañas cercanas y paneles grandes. | Cordillera exterior de hasta 18 km, con crecimiento alejado del área jugable; HUD de instrumentación ligero y brújula de rumbo real. El botón principal «Despegar» abre la preparación del vuelo 3D. Las diez misiones anteriores continúan en «Campaña clásica». |

## Uso de REA: comparación controlada

`node tools/auditar-visual-rea.cjs` inicia un servidor exclusivo en loopback, puerto 9430. Al arrancar toma una copia en memoria de los scripts, estilos y HTML anteriores a la edición. `/antes/` sirve esa copia y `/despues/` sirve el árbol actual. No lo inicies de nuevo esperando recuperar una versión antigua: cada arranque toma una base nueva.

El banco introduce los mismos observadores de prueba en ambas versiones y prepara una escena congelada: aeronave Prisma NX, pintura fija gris, posición `(0,700,650)`, cámara `(0,708.5,680)`, objetivo de cámara `(0,704,590)`, FOV 64, semilla 5322, 1280×720 y calidad media. Se utiliza el renderizador y la composición del juego, con las mismas preferencias. La congelación y los observadores pertenecen solo al servidor de prueba; no se incorporan a la aplicación.

REA realizó las acciones declaradas: pulsar «Preparar escena comparable», esperar la marca de escena lista y capturar imagen, DOM y accesibilidad. Se empleó un navegador temporal sin cuenta. Después se compararon las capturas por `step_id`, normalizando únicamente los prefijos `/antes/` y `/despues/`.

| Registro | ID de evidencia |
| :--- | :--- |
| Captura anterior completa | `ev_13e36a92ae164a9013cb720d16b2ce4b73243d658c0b1b949e522f90220f910f` |
| Captura final completa | `ev_26a52e3c4c5f871cc434bf5a1d13e1523b7f5fcaff5ba76dba77abf3bcbaf769` |
| Comparación | `ev_37caefd46402daba9c3e1ebc190bb06025f8134f61ca1374984f422acaf3799e` |

Ambas capturas terminaron completas, sin errores de página o consola en el escenario. REA alineó los cuatro pasos y devolvió `changed`. Ese resultado demuestra una diferencia observada, no certifica calidad artística ni equivalencia con Ace Combat 7. La identidad completa del ejecutable permanece fuera de esta observación de navegador. El paquete de evidencia y la comparación visual se guardan como artefactos locales fuera del repositorio.

## Implementación y límites

- `paisaje-realista.js`: misma triangulación para dibujo y colisión, costa, agua, sombra del relieve y ruido procedural con mipmaps. Tres llamadas de dibujo y menos de 140 mil triángulos de terreno/horizonte; se conserva por mapa en la caché.
- `cielo-volumetrico.js`: raymarching de densidad 3D y auto-sombra solar. Una llamada de dibujo, 12/18/26/36 pasos según calidad. Es un volumen de fondo entre 1100–2300 m, por encima del techo de vuelo de 950 m: no se atraviesa ni oculta aeronaves del primer plano. Se aprecia ruido espacial y escalonado en calidad media; no hay acumulación temporal.
- `hud-vuelo.css`: instrumentación periférica, tipografía más ligera y diferenciación por forma/texto. Se conserva la personalización de controles, escalado y contraste alto. La pintura estándar pasa a gris aeronáutico; el resto de pinturas y el equipo guardado mantienen sus IDs.
- La campaña cenital y Control del cielo conservan sus mapas y reglas. La conversión de color sRGB se aplica también a esas presentaciones. El terreno nuevo afecta a la operación Titicaca y a las arenas de vuelo libre terrestres. La órbita conserva su sistema.
- No hay texturas de satélite, ciudades detalladas, meteorología táctica, cabina funcional ni calidad de assets equivalente a un juego comercial. Se establece una nueva base de presentación, no una equivalencia AAA.

## Comprobaciones

156 pruebas generales aprobadas. Pruebas gráficas específicas: cielo, paisaje, conversión de color, integración de cuatro calidades y caché, y recorrido completo de la operación con pausa, reinicio, victoria, derrota y guardado. Las pruebas aisladas verifican liberación de geometrías/texturas y que el cielo no borra objetos opacos delante. Las de colisión comparan la altura de los triángulos dibujados con la altura consultada por la simulación.

La compilación Release incluye los nuevos shaders y estilos dentro del paquete cifrado. Estas comprobaciones no certifican 60 FPS en una GPU física; la comparación congelada no produce una medición de rendimiento.
