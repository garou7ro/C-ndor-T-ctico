# Rediseño de presentación Kuntur

## Alcance entregado

La entrada al juego se organiza alrededor de una aeronave estacionada y una lista de operaciones. Se sustituyeron el escaparate octogonal y las tarjetas del menú por una composición de hangar militar, una marca tipográfica y navegación numerada. Las pantallas de campaña, ajustes, multijugador, galería, carga, pausa y resultados comparten superficies mates, líneas finas y acentos de latón.

El hangar se construye en geometría tridimensional: hormigón PBR, marcas de caucho, juntas, puerta industrial, cerchas, luminarias y equipo de mantenimiento. Son 353 piezas instanciadas, 5.038 triángulos y 21 llamadas de dibujo en su prueba aislada. Estas cifras corresponden al escenario del hangar, no al coste total del juego.

Se rehízo el Cóndor como interceptor monomotor original: ala recortada, admisión ventral, cabina oscura, una deriva y turbina detallada. Conserva los identificadores de progreso y personalización. Tiene 19.384 triángulos, ocho materiales, diez primitivas y texturas embebidas de hasta 1.024 píxeles. El F35 conserva su geometría con acabados más mates. Ambos retratos se regeneraron desde sus GLB reales con Blender/Cycles.

El tren del Cóndor aparece en el hangar y se oculta al crear su modelo de vuelo. Las otras células usan apoyos de estacionamiento exclusivos del hangar. La inspección cambia la elevación de cámara, sin inclinar las ruedas a través del suelo. No se añadió una animación de retracción del tren.

La pintura seleccionada se convierte de sRGB a lineal antes de aplicarse a los materiales GLTF; la salida se convierte a sRGB una sola vez. Esto evita que la pintura gris se vea blanquecina. La iluminación de estudio usa reflejos neutrales.

La preparación de Intercepción sobre el Titicaca muestra un esquema de las tres rutas y la base, obtenido de `CampanaVueloCondor.definicion`. Está identificado como esquema sin escala; no representa cartografía real. Las órdenes se desplazan con rueda o teclado. Se conserva el foco dentro del diálogo y se restaura al cerrar; las cinco opciones del menú responden a flechas, Inicio, Fin y Enter.

## Referencia y evidencia

Referencia proporcionada por el usuario: [gameplay de Ace Combat 7](https://www.youtube.com/watch?v=MPfZjw_4mug&t=385s). Se observó el tramo 6:25–6:29 en el reproductor: caza gris, vista trasera cercana, nubes y HUD verde fino. Ese tramo no muestra sus menús. La composición del menú y el hangar de Kuntur es una interpretación original de aviación militar; no se extrajeron recursos ni código del juego de referencia.

REA realizó acciones declaradas sobre el juego real en Edge: cargar menú, preparar escena comparable y abrir briefing. Se usaron perfiles desechables, resolución 1.280 × 720, calidad media y movimiento reducido. El banco `tools/auditar-visual-rea.cjs --menu` conserva en memoria los archivos anteriores al iniciarse; debe arrancar antes de modificar recursos para obtener una nueva comparación. El modo normal del banco conserva la escena de vuelo de la auditoría anterior.

| Registro | Evidencia REA | Resultado |
| --- | --- | --- |
| Menú anterior | `ev_83043ea545edf60812054520ee7c6267779a8d03725ac924237a370ae38e2224` | Captura completa |
| Menú final | `ev_ca1e1133f4197bc24882d08cf58db85dad9594fc94ce4a27aef2185e31744752` | Captura completa; sin errores observados |
| Comparación | `ev_31c3f306e073f02857e9402bb6a64ff0c31a3c572904497b18322e153d780ab2` | Cuatro pasos alineados; presentación cambiada |
| Briefing final | `ev_915787f7b17b7a7407402d9dd6e595291d5bc2d834e4391be08f60f43c4e2b2b` | Captura completa; sin errores observados |

Los prefijos locales `/antes/` y `/despues/` se normalizaron explícitamente en la comparación. Los PNG y el paquete de evidencia se guardaron en el directorio de visualizaciones del chat, fuera del repositorio.

## Verificación

- 156 pruebas generales aprobadas.
- Diez comprobaciones adicionales aprobadas: flota/materiales, navegación y estacionamiento, presentación integrada del vuelo y cuatro calidades.
- Menú y briefing comprobados a 960 × 540, 1.280 × 720 y 1.920 × 1.080; la prueba automática también cubre 390 × 844.
- Galería y retorno, foco de diálogos, órdenes desplazables con teclado, apoyo de ruedas y separación de las acciones del briefing comprobados.
- Release compilado con 88 recursos incorporados; cero advertencias y errores de compilación.

Las capturas verifican el aspecto y los recorridos observados. No certifican igualdad gráfica con Ace Combat 7 ni rendimiento en la ventana nativa con una GPU física. El paisaje y las nubes siguen siendo los sistemas procedurales del proyecto; no se sustituyó el motor ni se implementaron todos los sistemas y recursos de una producción AAA.
