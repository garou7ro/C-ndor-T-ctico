# Flota contemporánea de Cóndor Táctico

La versión 5.3.6 conserva las ocho aeronaves anteriores y añade ocho cazas: hay **dieciséis aeronaves y diez cazas reales**. El B-2 es un bombardero y se cuenta por separado. Cóndor, Halcón, Víbora, Titán y Valkiria son diseños del universo del juego.

La selección reúne cazas actuales de distintos fabricantes y funciones. No establece una clasificación militar absoluta: los perfiles, precios, armas, daños y defensas son valores del shooter arcade. Los modelos son interpretaciones artísticas originales, con una longitud normalizada para que se puedan distinguir durante el combate.

| ID estable | Modelo | Rasgos de silueta |
| :--- | :--- | :--- |
| `NAVE_F22` | F-22 Raptor | Ala de bordes alineados, doble deriva inclinada y dos toberas con elementos planos. |
| `NAVE_F35` | F-35A Lightning II | Fuselaje ancho, un motor y doble deriva inclinada. |
| `NAVE_F15EX` | F-15EX Eagle II | Doble motor, dos derivas casi verticales y alas convencionales. |
| `NAVE_F16V` | F-16V Viper | Fuselaje estrecho, toma ventral, un motor y una deriva. |
| `NAVE_FA18E` | F/A-18E Super Hornet | Extensiones de raíz alar, alas anchas y doble deriva inclinada. |
| `NAVE_RAFALE` | Dassault Rafale C | Ala delta, canards y dos motores. |
| `NAVE_TYPHOON` | Eurofighter Typhoon | Ala delta, canards adelantados, toma inferior y dos motores. |
| `NAVE_GRIPEN_E` | Saab Gripen E | Delta compacta, canards, un motor y una deriva. |
| `NAVE_SU57` | Sukhoi Su-57 | Centro sustentador ancho, motores separados y dos derivas inclinadas. |
| `NAVE_J20` | Chengdu J-20 | Fuselaje largo, canards, ala posterior y dos derivas inclinadas. |

La información general de identificación se puede contrastar en los sitios de [Lockheed Martin](https://www.lockheedmartin.com/en-us/products.html), [Boeing](https://www.boeing.com/defense), [Dassault Aviation](https://www.dassault-aviation.com/en/defense/rafale/), [Eurofighter](https://www.eurofighter.com/), [Saab](https://www.saab.com/products/gripen-e-series), [UAC](https://www.uacrussia.ru/en/) y [AVIC](https://www.avic.com/en/). El proyecto no incorpora modelos o fotografías descargados de esos sitios.

## Modelos, materiales y recursos

El generador crea fuselajes mediante secciones longitudinales, superficies alares con espesor, canards, derivas, cabinas, marcos, conductos de admisión, góndolas, toberas, ventilaciones y luces de posición. Las piezas se agrupan por material para limitar las llamadas de dibujo.

Cada caza incluye mapas embebidos: pintura de 1024 × 1024, normales de 512 × 512 y metal/rugosidad de 512 × 512. La calibración del motor conserva estos mapas y los acabados mates; la personalización solo cambia los acentos. Los retratos son renders transparentes de estudio, convertidos a WebP para las tarjetas. La lámina del README importa los GLB del juego y compone una escena de diez aeronaves.

Presupuestos comprobados automáticamente por `flota-activos.test.cjs`: diez geometrías distintas, posiciones y normales finitas, índices válidos, mapas PBR embebidos, hasta diez materiales, hasta quince mil triángulos por caza y archivos menores de cinco MiB. Las pruebas de navegador comprueban que los modelos se cargan, se pueden examinar y participan en ambos motores.

## Regenerar

Se ha probado con Blender 4.3.2 y NumPy. Los archivos GLB y WebP ya están incluidos para jugar; Blender solo hace falta para desarrollar arte.

Generar los diez GLB:

```bash
blender --background --factory-startup --python-exit-code 1 \
  --python tools/GeneradorModelos/generar_cazas_contemporaneos.py --
```

Regenerar los retratos de interfaz importando los GLB existentes:

```bash
blender --background --factory-startup --python-exit-code 1 \
  --python tools/GeneradorModelos/generar_cazas_contemporaneos.py -- \
  --solo-retratos --retratos CondorTactico/wwwroot/assets/flota \
  --formato WEBP --muestras 64
```

Regenerar la lámina original del README:

```bash
blender --background --factory-startup --python-exit-code 1 \
  --python tools/GeneradorModelos/generar_cazas_contemporaneos.py -- \
  --solo-showcase --showcase assets/renders/Flota_Showcase.png --muestras 64
```

Se puede añadir un ID, por ejemplo `NAVE_F22`, para trabajar únicamente en ese avión. El generador maestro delega estos diez cazas al mismo módulo para evitar que los constructores antiguos sobrescriban sus materiales o geometrías. Las versiones de Blender sin OpenImageDenoise generan los renders sin ese filtro.

## Galería y progreso

La galería 360° muestra tanto aeronaves adquiridas como bloqueadas, con controles de giro horizontal/vertical y zoom. Separa su estado del equipo del piloto y restaura el modelo equipado al cerrarse. Los IDs anteriores no se renombraron: inventario, mejoras y equipos guardados se conservan. Las nuevas aeronaves participan en tienda, maestría, práctica, campaña, arena y multijugador.
