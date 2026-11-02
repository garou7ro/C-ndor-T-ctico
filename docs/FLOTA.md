# Flota del futuro

La versión 5.3.8 distingue tres identidades: cazas modernos y futuristas del jugador, drones de la facción Obsidiana y grandes capitales enemigos. La geometría del jugador conserva proporciones aeronáuticas, cabina, admisiones, alas y controles. Los ID y rutas históricos se mantienen para conservar inventario, mejoras, maestría y equipos.

| ID estable | Caza del jugador | Configuración |
| :--- | :--- | :--- |
| `NAVE_CONDOR_X` | Cóndor Áureo | Flecha compuesta, canards y doble deriva inclinada. |
| `NAVE_F35` | Prisma NX | Delta compacta, un motor y dos derivas. |
| `NAVE_F22` | Espectro V | Ala lambda furtiva y dos toberas vectoriales. |
| `NAVE_B2` | Eclipse | Ala volante amplia con borde de salida quebrado. |
| `NAVE_HALCON` | Saeta | Flecha invertida, canards y cola en V. |
| `NAVE_VIBORA` | Ofidio | Delta doble estrecha y una deriva. |
| `NAVE_TITAN` | Bastión | Caza pesado de hombros anchos y ala trapezoidal. |
| `NAVE_VALKIRIA` | Serafín | Delta recortada, canards y cola en V. |
| `NAVE_F15EX` | Martillo | Ala de geometría variable y doble motor. |
| `NAVE_F16V` | Aguijón | Morro largo y ala de intercepción muy barrida. |
| `NAVE_FA18E` | Manta | Ala integrada suave y puntas caídas. |
| `NAVE_RAFALE` | Quimera | Tres superficies: canards, ala principal y estabilizadores. |
| `NAVE_TYPHOON` | Tempestad | Delta ojival y dos motores espaciados. |
| `NAVE_GRIPEN_E` | Libélula | Caza ligero con canards largos y un motor. |
| `NAVE_SU57` | Némesis | Flecha avanzada, chines y doble deriva. |
| `NAVE_J20` | Leviatán | Interceptor pesado largo con puntas plegables. |

Las alas de Martillo y las puntas de Leviatán muestran una configuración fija de vuelo; no se anuncia una animación de geometría variable. Los perfiles arcade y precios se conservan.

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

El generador modela fuselajes continuos de múltiples secciones, alas lenticulares, elevones separados, chaflanes, cabinas con marcos, admisiones con conductos interiores, toberas huecas, pétalos y radiadores. Agrupa las piezas por material antes de exportar GLB. Cada nave tiene mapas embebidos de pintura de 1024 × 1024, normales de 512 × 512 y metal/rugosidad de 512 × 512.

`Casco_` usa una textura neutra clara para recibir el color seleccionado sobre una parte amplia del avión. `Trim_` recibe una variante más clara; `Panel_`, `Metal_` y `Canopy_` conservan sus acabados. El mismo material se utiliza en campaña y arena. La pintura no añade emisión al fuselaje: las luces siguen siendo elementos concretos del modelo.

La galería permite probar pinturas propias y de la tienda sin cambiar el equipo. Aplicar, equipar o comprar requiere pulsar el botón correspondiente. Cerrar restaura la selección actual del piloto. El modo de prueba permite volar una nave prestada sin recompensas.

## Regenerar el arte

Se ha probado con Blender 4.3.2 y NumPy. No hace falta Blender para jugar: los GLB y los dieciséis retratos WebP están incluidos. El generador no descarga modelos ni imágenes.

Generar todos los modelos:

```bash
blender --background --factory-startup --python-exit-code 1 \
  --python tools/GeneradorModelos/generar_flota_futurista.py --
```

Renderizar los retratos desde los GLB existentes:

```bash
blender --background --factory-startup --python-exit-code 1 \
  --python tools/GeneradorModelos/generar_flota_futurista.py -- \
  --solo-retratos --retratos CondorTactico/wwwroot/assets/flota \
  --formato WEBP --muestras 64
```

Renderizar la lámina del README desde los veintidós GLB:

```bash
blender --background --factory-startup --python-exit-code 1 \
  --python tools/GeneradorModelos/generar_flota_futurista.py -- \
  --solo-showcase --showcase assets/renders/Flota_Showcase.png --muestras 64
```

Añadir un ID, por ejemplo `NAVE_B2`, permite trabajar en una sola nave. El generador maestro delega los cazas a este módulo y las seis unidades hostiles a `generar_flota_enemiga.py`. El color de los retratos de estudio muestra propuestas de pintura; el modelo del juego recibe la apariencia elegida por el piloto.

## Verificación

`flota-activos.test.cjs` valida las dieciséis geometrías, índices, normales, UV y mapas embebidos, con límites por nave de 15.000 triángulos, diez primitivas y cinco MiB. Proyecta cada malla en el plano de juego y compara las siluetas de los 120 pares de aeronaves; cambiar solo la pintura no supera esa prueba.

Las pruebas de navegador cargan los GLB reales, comprueban el color renderizado, recorren la galería y prueban las dieciséis naves en campaña y arena. La validación nativa comprueba inventario, compra, equipo, maestría y persistencia. Los perfiles y precios son valores de equilibrio arcade.

Regenerar únicamente los modelos hostiles:

```bash
blender --background --factory-startup --threads 4 --python-exit-code 1 \
  --python tools/GeneradorModelos/generar_flota_enemiga.py --
```

`enemigos-activos.test.cjs` valida la identidad, mapas y geometría de las seis unidades hostiles. Los capitales tienen un presupuesto independiente de 25.000 triángulos por modelo. Las pruebas de jefes comprueban anticipación, refugios, velocidad del barrido, ventanas de respuesta, EMP, colisiones y autoridad cooperativa.
