# Flota del futuro

La versión 5.3.9 remodela los dieciséis aviones del jugador en cinco talleres de geometría. Cada taller define cuerpos, cabinas, alas y propulsión propios. La flota combina diseños originales con reinterpretaciones futuristas de once aviones conocidos: B‑2, F‑22, F‑35, F‑15EX, F‑16, F/A‑18, Rafale, Eurofighter, Gripen, Su‑57 y J‑20. La galería identifica la referencia en una sola línea; los perfiles de vuelo y armamento siguen siendo valores arcade.

Los drones de la facción Obsidiana y los grandes capitales enemigos conservan su identidad diferenciada. Los ID y rutas históricos del jugador se mantienen para conservar inventario, mejoras, maestría y equipos.

| ID estable | Caza del jugador | Configuración |
| :--- | :--- | :--- |
| `NAVE_CONDOR_X` | Cóndor Áureo | Alas de flecha compuesta y puntas elevadas, canards y dos toberas vectoriales. |
| `NAVE_F35` | Prisma NX | Monocasco compacto, admisiones laterales en S, acceso dorsal octogonal y una turbina. |
| `NAVE_F22` | Espectro V | Cuerpo ancho en diamante, ala lambda y escapes vectoriales rectangulares. |
| `NAVE_B2` | Eclipse B‑2 | Ala volante continua en W, cabina facetada incrustada, cuatro admisiones y escapes enrasados. |
| `NAVE_HALCON` | Saeta | Flecha invertida, célula estrecha, canards y cola abierta en V. |
| `NAVE_VIBORA` | Ofidio | Delta doble, cabina facetada, sensores de hombro y cresta dorsal dentada. |
| `NAVE_TITAN` | Bastión | Hombros blindados anchos, placas cerámicas y barquillas de armamento bajo las alas. |
| `NAVE_VALKIRIA` | Serafín | Delta recortada, lomo ancho, cabina facetada y derivas abiertas en V. |
| `NAVE_F15EX` | Martillo | Dos góndolas profundas con valle central, ala trapezoidal y derivas altas. |
| `NAVE_F16V` | Aguijón | Fuselaje esbelto, cabina de burbuja, admisión ventral ovalada y deriva única. |
| `NAVE_FA18E` | Manta | Caza naval de hombros curvos, superficies integradas y colas inclinadas. |
| `NAVE_RAFALE` | Quimera | Delta ancha, raíz esculpida, canards recortados y quilla alta. |
| `NAVE_TYPHOON` | Tempestad | Delta ojival barrida, canards adelantados y doble garganta ventral. |
| `NAVE_GRIPEN_E` | Libélula | Célula ligera, canards en flecha adelantada, ala trapezoidal y motor único. |
| `NAVE_SU57` | Némesis | Cuerpo sustentador ancho, dos lomos de turbina separados y cabina panorámica. |
| `NAVE_J20` | Leviatán | Morro largo con chines, canards altos, delta recortada y quillas ventrales. |

Eclipse B‑2 tiene una envergadura de 11,6 unidades y una longitud de 7,16 antes de aplicar la escala. Su escala de presentación compartida por los modos es 0,62; los cazas usan 0,70. Así conserva el perfil ancho del bombardero dentro del espacio de combate. Las superficies de control y toberas muestran una configuración de vuelo fija. Los perfiles arcade y precios se conservan.

## Facción Obsidiana

Centinela, Verdugo y Ariete comparten blindaje facetado negro violeta, placas cerámicas, un sensor carmesí empotrado y motores de emisión cálida. Carecen de la cúpula óptica del jugador. Cada clase tiene una silueta propia y una escala acorde con su función; los modelos del jugador no reutilizan estos GLB.

Los materiales hostiles usan el prefijo `Hostil_` y un atlas propio de 512 × 512 con normales y metal/rugosidad de 256 × 256. No reciben la pintura elegida por el piloto.

## Jefes finales

| Familia | GLB | Lectura visual |
| :--- | :--- | :--- |
| Interceptor capital | `Jefe_Interceptor.glb` | Gran cazador de alas mecanizadas y aceleradores externos. |
| Fortaleza aérea | `Valkiria_Boss.glb` | Plataforma blindada ancha, módulos y baterías de torretas. |
| Acorazado orbital | `Jefe_Orbital.glb` | Casco naval de doble cubierta, puente y artillería pesada. |

Los modelos miden entre dieciséis y veintidós unidades de largo antes de aplicar la escala del motor; los drones estándar rondan ocho. `jefes.js` define diez encuentros y sus secuencias. Intercepción fija la puntería antes de lanzar; bombardeo deja dos corredores seguros; el barrido atraviesa el frente a velocidad acotada; las minas muestran sus zonas antes de activarse. Después del ataque, el módulo expuesto permite contraatacar. Las tres fases cambian con la integridad y el EMP interrumpe amenazas pendientes.

## Materiales y color

Los talleres de modelado construyen fuselajes y cuerpos sustentadores de múltiples secciones, alas con espesor, controles separados, chaflanes, cabinas específicas, admisiones con conductos interiores, toberas huecas y pétalos. Las regiones de pintura, grafito y metal forman parte de la geometría; la identificación visual no depende solo del color. El generador agrupa las piezas por material antes de exportar GLB. Cada nave tiene mapas embebidos de pintura de 1024 × 1024, normales de 512 × 512 y metal/rugosidad de 512 × 512.

`Casco_` usa una textura neutra clara para recibir el color seleccionado sobre una parte amplia del avión. `Trim_` recibe una variante más clara; `Panel_`, `Metal_` y `Canopy_` conservan sus acabados. El mismo material se utiliza en campaña y arena. La pintura no añade emisión al fuselaje: las luces siguen siendo elementos concretos del modelo.

La vista inicial de inspección eleva la cámara para mostrar el fuselaje, las alas y las admisiones. La navegación queda bajo el título, fuera de la silueta, y el encuadre se adapta a las dimensiones de la célula. La galería permite probar pinturas propias y de la tienda sin cambiar el equipo. Aplicar, equipar o comprar requiere pulsar el botón correspondiente. Cerrar restaura la selección actual del piloto. El modo de prueba permite volar una nave prestada sin recompensas.

## Arsenal y personalización · 5.3.10

`arsenal.js` define dieciséis perfiles visuales, de disparo y de motor. Sus proyectiles usan un shader de distancia con antialias adaptado al píxel, tres planos cruzados y seis triángulos por disparo. La geometría es compartida; se conservan hasta 96 mallas inactivas para reutilizarlas. El color del núcleo procede de la pintura y el contorno identifica al rival sin sustituirlo.

La síntesis Web Audio combina barridos de tono, armónicos, modulación de frecuencia y transitorios originales. Almacena hasta 32 buffers (normal y sobrecarga de cada avión), limita las voces a 24 y desconecta las fuentes terminadas. Un contexto suspendido descarta disparos de combate; la escucha explícita del hangar puede esperar al gesto que habilita el audio.

`particulas.js` mantiene 420 chispas y 180 partículas de humo en buffers de tamaño fijo. Son dos mallas instanciadas: como máximo dos llamadas de dibujo para las partículas. El humo se ordena respecto a la cámara; las texturas siguen perteneciendo al motor. Esta cifra no incluye terreno, aviones, armas ni posprocesado.

`acabados.js` añade patrones al material PBR y proyecta un atlas Canvas de 512 × 512 con emblemas originales y texto. Respeta cabinas, metal, normales y rugosidad; el grafito solo recibe marcas. No añade geometría de calcomanía. Cada instancia libera su referencia al atlas al retirarse y la última referencia elimina la textura.

Los seis colores nuevos se añaden a las pinturas existentes. Los esquemas Vector, Quebrada, Circuito y Aurora, y los stickers Cóndor, Rayo, Inti, Órbita y Garra se compran con monedas del juego. El esquema liso y la ausencia de sticker son gratuitos para perfiles nuevos y antiguos. La combinación se guarda por avión en `personalizaciones`, dentro de `extras_json`; las compras y la propiedad se validan en el servicio nativo. Una vista previa no modifica saldo ni equipo.

La red transmite `APPEARANCE` como evento fiable cuando cambia el acabado y lo repone al incorporarse o reconectar. No amplía los paquetes de posición y disparo. El receptor conserva posición y salud al cambiar la malla. La inscripción normaliza Unicode, elimina controles y símbolos no admitidos, y limita a 18 puntos de código.

`arsenal-browser.cjs`, `cosmeticos-browser.cjs` y `combate-acabados-browser.cjs` comprueban píxeles reales, compra y persistencia, color con sobrecarga, renderizado de modelos y liberación de recursos. Las cifras de draw calls se verifican en Chromium; no constituyen una promesa de FPS en una GPU concreta.

## Regenerar el arte

Se ha probado con Blender 4.3.2 y NumPy. No hace falta Blender para jugar: los GLB y los dieciséis retratos WebP están incluidos. El generador no descarga modelos ni imágenes.

Generar todos los modelos:

```bash
blender --background --factory-startup --threads 4 --python-exit-code 1 \
  --python tools/GeneradorModelos/generar_flota_futurista.py --
```

Renderizar los retratos desde los GLB existentes:

```bash
blender --background --factory-startup --threads 4 --python-exit-code 1 \
  --python tools/GeneradorModelos/generar_flota_futurista.py -- \
  --solo-retratos --retratos CondorTactico/wwwroot/assets/flota \
  --formato WEBP --muestras 64
```

Renderizar la lámina del README desde los veintidós GLB:

```bash
blender --background --factory-startup --threads 4 --python-exit-code 1 \
  --python tools/GeneradorModelos/generar_flota_futurista.py -- \
  --solo-showcase --showcase assets/renders/Flota_Showcase.png --muestras 64
```

Añadir un ID, por ejemplo `NAVE_B2`, permite trabajar en una sola nave. El generador de la flota distribuye la geometría entre `arte_alas_volantes.py`, `arte_cazas_americanos.py`, `arte_cazas_europeos.py`, `arte_cazas_originales.py` y `arte_cazas_orientales.py`. El generador maestro delega los cazas a este módulo y las seis unidades hostiles a `generar_flota_enemiga.py`. El color de los retratos de estudio muestra propuestas de pintura; el modelo del juego recibe la apariencia elegida por el piloto.

## Verificación

`flota-activos.test.cjs` valida las dieciséis geometrías, índices, normales, UV y mapas embebidos, con límites por nave de 32.000 triángulos, diez primitivas y cinco MiB. El presupuesto de geometría se concentra en las superficies curvas, conductos y acabados del jugador, manteniendo el límite de llamadas de dibujo y texturas. Proyecta cada malla en el plano de juego y compara las siluetas de los 120 pares de aeronaves; cambiar solo la pintura no supera esa prueba. También comprueba la proporción ancha del ala volante B‑2.

Las pruebas de navegador cargan los GLB reales, comprueban el color renderizado, recorren la galería y prueban las dieciséis naves en campaña y arena. Verifican el encuadre completo del B‑2, F‑22, F‑35 y J‑20 a 1024 × 576 y 1920 × 1080, la navegación fuera de sus alas y el desplazamiento real de la cámara al usar el zoom. La validación nativa comprueba inventario, compra, equipo, maestría y persistencia. Los perfiles y precios son valores de equilibrio arcade.

Regenerar únicamente los modelos hostiles:

```bash
blender --background --factory-startup --threads 4 --python-exit-code 1 \
  --python tools/GeneradorModelos/generar_flota_enemiga.py --
```

`enemigos-activos.test.cjs` valida la identidad, mapas y geometría de las seis unidades hostiles. Los capitales tienen un presupuesto independiente de 25.000 triángulos por modelo. Las pruebas de jefes comprueban anticipación, refugios, velocidad del barrido, ventanas de respuesta, EMP, colisiones y autoridad cooperativa.
