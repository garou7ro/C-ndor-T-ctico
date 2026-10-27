# Flota del futuro

La versión 5.3.7 transforma las dieciséis plazas del hangar en naves originales de ciencia ficción. Los cazas actuales sirven como referencia de lectura aeronáutica; las geometrías y los nombres visibles son propios. Los ID históricos y las rutas existentes se mantienen para conservar inventario, mejoras, maestría y equipos guardados.

| ID estable | Nave | Construcción que define su silueta |
| :--- | :--- | :--- |
| `NAVE_CONDOR_X` | Cóndor Áureo | Creciente con tres plumas independientes por lado. |
| `NAVE_F35` | Prisma NX | Rombo de planos facetados sin cola convencional. |
| `NAVE_F22` | Espectro V | Ala quebrada en W y góndolas externas. |
| `NAVE_B2` | Eclipse | Anillo con vacío central y cabina en el arco delantero. |
| `NAVE_HALCON` | Saeta | Alas adelantadas y dos largueros finos. |
| `NAVE_VIBORA` | Ofidio | Dos carenas sinuosas en S y membranas cortas. |
| `NAVE_TITAN` | Bastión | Dos cascos blindados, puente y arbotantes exteriores. |
| `NAVE_VALKIRIA` | Serafín | Cuatro alas a dos alturas formando una X. |
| `NAVE_F15EX` | Martillo | Gran travesaño delantero y popa estrecha. |
| `NAVE_F16V` | Aguijón | Fuselaje de aguja, canards cortos y aro posterior. |
| `NAVE_FA18E` | Manta | Ala lenticular ondulada sin cola ni góndolas largas. |
| `NAVE_RAFALE` | Quimera | Proa de tridente con huecos entre sus tres puntas. |
| `NAVE_TYPHOON` | Tempestad | Dos aros hexagonales laterales alrededor de un eje central. |
| `NAVE_GRIPEN_E` | Libélula | Cuatro alas estrechas separadas. |
| `NAVE_SU57` | Némesis | Delta invertida, colmillos adelantados y popa bífida. |
| `NAVE_J20` | Leviatán | Tres cascos longitudinales y blindaje escalonado. |

## Materiales y color

El generador modela superficies cerradas, chaflanes, cabinas con marcos, toberas huecas y pétalos, radiadores y canales luminosos. Agrupa las piezas por material antes de exportar GLB. Cada nave tiene mapas embebidos de pintura de 1024 × 1024, normales de 512 × 512 y metal/rugosidad de 512 × 512.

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

Renderizar la lámina del README desde los mismos dieciséis GLB:

```bash
blender --background --factory-startup --python-exit-code 1 \
  --python tools/GeneradorModelos/generar_flota_futurista.py -- \
  --solo-showcase --showcase assets/renders/Flota_Showcase.png --muestras 64
```

Añadir un ID, por ejemplo `NAVE_B2`, permite trabajar en una sola nave. El generador maestro delega toda la flota a este módulo; los modelos enemigos tienen constructores separados. El color de los retratos de estudio muestra propuestas de pintura; el modelo del juego recibe la apariencia elegida por el piloto.

## Verificación

`flota-activos.test.cjs` valida las dieciséis geometrías, índices, normales, UV y mapas embebidos, con límites por nave de 15.000 triángulos, diez primitivas y cinco MiB. Proyecta cada malla en el plano de juego y compara las siluetas de los 120 pares de aeronaves; cambiar solo la pintura no supera esa prueba.

Las pruebas de navegador cargan los GLB reales, comprueban el color renderizado, recorren la galería y prueban las dieciséis naves en campaña y arena. La validación nativa comprueba inventario, compra, equipo, maestría y persistencia. Los perfiles y precios son valores de equilibrio arcade.
