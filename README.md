<div align="center">
  <img src="CondorTactico/wwwroot/assets/logo.png" alt="Emblema original del Cóndor Dorado" width="160">

  <h1>Cóndor Táctico 3D</h1>
  <p><strong>Del Lago Titicaca a la Trinchera Apu-Supay.</strong><br>Combate aéreo, identidad andina y una flota que evoluciona contigo.</p>
  <p>Versión 5.4.0 · Windows · Campaña · Multijugador · Combate autoritativo local · SQLite</p>
  <p>
    <a href="#primer-despegue">Primer despegue</a> ·
    <a href="#modos-de-juego">Modos de juego</a> ·
    <a href="#la-flota">La flota</a> ·
    <a href="#desarrollo">Desarrollo</a> ·
    <a href="#licencia">Licencia</a>
  </p>
</div>

![Render de los modelos originales de la flota de Cóndor Táctico](assets/renders/Flota_Showcase.png)

<p align="center"><em>Dieciséis cazas del jugador, tres drones de la facción Obsidiana y tres arquitecturas de jefe. Todos son los modelos GLB que utiliza el juego.</em></p>

**Cóndor Táctico** es un videojuego de combate aéreo desarrollado por **garou7ro**. Combina una campaña de diez escenarios, enfrentamientos entre pilotos y un mundo 3D de vuelo libre con progresión, personalización y cuentas locales.

Su identidad visual nace del emblema del Cóndor Dorado, las aeronaves del proyecto y escenarios como el Valle Sagrado, el Lago Titicaca y la Trinchera Apu-Supay. El logotipo y el render de esta página pertenecen al repositorio.

## Qué encontrarás

- **Dos formas de volar.** Combate de campaña con cámara de persecución y arenas 3D abiertas con altura, alabeo y vuelo en cualquier dirección.
- **Dieciséis cazas futuristas.** Proporciones aeronáuticas, cabinas, admisiones huecas, superficies de control y motores detallados. Pinturas visibles sobre el fuselaje y galería 360°.
- **Arsenal propio por avión.** Dieciséis siluetas de proyectil y sonidos sintetizados exclusivos; el disparo conserva el color de la pintura equipada.
- **Taller de personalización.** Seis pinturas nuevas, cuatro esquemas decorados, cinco stickers originales y una inscripción de hasta 18 caracteres sobre el fuselaje.
- **Poderes con carga.** Mantén la tecla, elige el momento y suelta plasma, misiles o una singularidad; también puedes usar el salto con señuelo.
- **Progreso por piloto.** Monedas, experiencia, inventario, mejoras por avión, logros, historial y clasificación MMR guardados en SQLite.
- **Salas multijugador.** Descubrimiento en LAN, invitaciones por código, equipos, selección de mapa y estado de preparación.
- **Recursos locales.** Modelos, texturas, fuentes y bibliotecas incluidos; la campaña no depende de descargar contenido al jugar.

## Primer despegue

### Requisitos

| Para | Necesitas |
| :--- | :--- |
| Ejecutar el juego | Windows 10/11, GPU y controladores compatibles con WebGL 2, runtime de Microsoft Edge WebView2. |
| Ejecutar una compilación dependiente del runtime | .NET Desktop Runtime 8 o una versión posterior compatible. El proyecto configura `RollForward=Major`. |
| Compilar | SDK de .NET 8 o posterior y acceso a NuGet durante la restauración inicial. |
| Comprobar las herramientas del repositorio | Node.js 22, utilizado también en la integración continua. |
| Regenerar arte original | Blender para modelos y renders; Python con NumPy y Pillow para texturas. Es opcional para compilar y jugar. |

WebView2 suele estar instalado en Windows; si falta, instala el [Evergreen Runtime de Microsoft](https://developer.microsoft.com/microsoft-edge/webview2/). El runtime de escritorio y el SDK se obtienen en [Descargas de .NET](https://dotnet.microsoft.com/download/dotnet/8.0).

### Compilar y ejecutar

Abre una terminal **en la raíz del repositorio**, donde están `README.md` y la carpeta `CondorTactico`:

```powershell
dotnet restore CondorTactico/CondorTactico.csproj
dotnet build CondorTactico/CondorTactico.csproj -c Debug --no-restore
dotnet run --project CondorTactico/CondorTactico.csproj -c Debug --no-build
```

NuGet restaura WebView2 y `Microsoft.Data.Sqlite`, incluido su motor nativo. **No necesitas instalar un servidor de base de datos.** Los comandos apuntan al proyecto para funcionar también con SDK que no admitan el formato de solución `.slnx`.

Al entrar puedes elegir **Jugar como invitado**, con un nombre aleatorio y progreso guardado en este equipo, o **Iniciar sesión**. **Crear cuenta** es una opción independiente y conserva el progreso actual del invitado. El acceso a la cuenta permanece visible en la cabecera del menú.

El invitado puede jugar el prólogo «Alerta sobre el Titicaca» o pulsar **Saltar tutorial** desde el primer momento. Una cuenta recordada entra directamente al menú, incluso sin haber completado el prólogo. El inicio de sesión recupera el progreso de esa cuenta y mantiene separado el de otros pilotos.

El inventario inicial incluye el Cóndor Áureo y Prisma NX, la pintura estándar y la Onda Paralizante; cada piloto comienza con 600 monedas. Desde **Centro de operaciones** puedes probar las dieciséis aeronaves antes de comprarlas.

## Una partida, un objetivo y algo que dominar

**Intercepción sobre el Titicaca** se abre en **Campaña → Preparar operación**. Incluye briefing, vuelo libre 3D, tres enlaces móviles con escoltas y regreso obligatorio a una zona segura. Dispone de siete minutos, pausa completa y una sola salida sin reaparición. Guarda sus mejores estrellas y puntos por separado de las diez misiones clásicas y otorga recompensas locales; no cambia el MMR. El [plan de evolución](docs/REFERENCIA_ACE_COMBAT_7.md) describe sus pruebas y lo que falta evaluar.

- **Aprender jugando:** prólogo asistido de hasta dos minutos, comunicaciones de Torre Killa y Ala Inti y entrenamiento configurable con dianas estáticas, móviles o enemigos. Los aviones prestados no generan monedas ni progreso.
- **Campaña con objetivos:** escolta de un transporte que recibe daño, intercepción de mensajeros antes de que escapen, asalto a baterías, rescate de balizas, supervivencia y caza de un as. Los jefes anuncian fases y alternan blindaje y puntos débiles.
- **Expediciones:** tres misiones enlazadas con una elección entre etapas: reparar, mejorar o aceptar riesgo a cambio de más recompensa.
- **Maestría por avión:** cinco desafíos diferentes y una pintura exclusiva al completar tres; el premio es cosmético. Tres contratos elegibles permiten orientar la sesión sin exigir entrar un día determinado.
- **Tres equipos guardados:** conserva combinaciones de avión, pintura y poder. Los poderes cargables tienen variantes equilibrada, rápida o potente con compensación entre tiempo de carga y daño.
- **Combate legible:** señales distintas de escudo y casco, historial breve de eventos, causas de daño e informe de recompensas. La simulación usa pasos fijos y la música original sintetizada cambia entre hangar, combate, peligro y victoria.
- **Cooperación:** señales de objetivo, ayuda y retirada; mantén la recuperación junto a un aliado derribado para rescatarlo. El anfitrión valida equipo, proximidad y una única carga de rescate por equipo y partida.

## Controles y accesibilidad a tu medida

En Ajustes puedes reasignar teclado y botones de mando, cambiar sensibilidad de ratón y mando, zona muerta e inversión de cabeceo. Hay opciones de contraste, tamaño del HUD, reducción de destellos y movimiento, además de volúmenes independientes para efectos y música.

La música se genera localmente y comienza después de una interacción; no descarga pistas. Las señales tácticas predeterminadas son `G` (objetivo), `H` (ayuda) y `B` (retirada). Mantén `V` para recuperar un aliado cercano durante la ventana de rescate; requiere tres segundos y restaura el 35 % del casco.

## Modos de juego

| Modalidad | Propuesta |
| :--- | :--- |
| Tutorial interactivo | Aprende a pilotar, disparar y utilizar las acciones de combate. |
| Campaña | Diez misiones con escenarios propios, oleadas, jefes y progreso por estrellas. |
| Batalla libre | Combate sin seguir el avance de la campaña. |
| Duelo 1 vs 1 | Enfrentamiento directo entre pilotos. |
| Equipos 2 vs 2 | Coordinación entre dos equipos. |
| Cooperativo | Combate compartido contra oleadas enemigas. |
| Deathmatch 3D | Todos contra todos en un mundo abierto, con reapariciones y marcador. |
| 2 vs 2 · Mundo 3D | Combate por equipos con vuelo libre en tres dimensiones. |
| Control del cielo | Dos equipos, zonas rotatorias, seis minutos y tres mapas originales; práctica con IA o servidor autoritativo local. |

Control del cielo está en **Centro de operaciones → Control del cielo**. Los 16 aviones están disponibles con valores base y tres poderes comunes. Las partidas no alteran inventario ni MMR. La práctica usa un trabajador independiente; para conectar cuatro clientes, consulta el [servidor local de combate](tools/ServidorCombate/README.md).

Las salas permiten pilotos IA para practicar cuando no hay otros humanos. Si el anfitrión sigue solo a los 10 segundos, la IA ocupa automáticamente los puestos que faltan para el mínimo. En partidas de red, abrir el menú no detiene la simulación.

### Diez escenarios de campaña

| Misión | Escenario | Identidad del entorno |
| :---: | :--- | :--- |
| 1 | Valle Sagrado | Relieve andino y vegetación. |
| 2 | Lago Titicaca | Agua y paisaje del altiplano. |
| 3 | Cañón de la Tormenta | Paredes rocosas y clima adverso. |
| 4 | Ojo del Ciclón | Tormenta e iluminación eléctrica. |
| 5 | Glaciar Austral | Hielo y relieve glaciar. |
| 6 | Fiordo de la Aurora | Agua fría y auroras. |
| 7 | Río de Magma | Corrientes de lava. |
| 8 | Caldera del Averno | Ceniza y actividad volcánica. |
| 9 | Órbita Baja | Planeta, satélites y restos espaciales. |
| 10 | Trinchera Apu-Supay | Estructuras metálicas y energía. |

Los escenarios se construyen en [escenarios.js](CondorTactico/wwwroot/js/escenarios.js). El relieve, la decoración, el clima y los colores de amenaza distinguen cada misión.

## Dirección visual

El acceso principal **Despegar** prepara ahora el vuelo libre sobre el Titicaca. Las arenas terrestres usan relieve continuo con costa, agua con reflejo solar, sombras del terreno y cielo con nubes calculadas por raymarching; el HUD se organiza como instrumentación periférica. Se corrigió la salida sRGB del renderizado y de la composición. La [auditoría visual con REA](docs/AUDITORIA_VISUAL_REA.md) conserva el método de comparación, evidencias y límites del resultado.

La [evaluación con Ace Combat 7 como referencia](docs/REFERENCIA_ACE_COMBAT_7.md) documenta la primera entrega de seguimiento persistente de objetivos, solución de interceptación y bancos de nubes atravesables para la arena, sus pruebas y las siguientes etapas. En mundo 3D, `T` cambia el blanco; el panel muestra distancia y cierre o separación.

La **bahía Kuntur** abre el hangar hacia una cordillera en tres planos. Su plataforma de obsidiana, costillas de metal, friso escalonado y luces de cobre y verde mineral se construyen en [hangar.js](CondorTactico/wwwroot/js/hangar.js); no utilizan imágenes de catálogo.

Cada territorio tiene su propia paleta de cielo, horizonte y detalles de entorno. El agua muestra corrientes y normales suaves; la lava combina corteza oscura y canales incandescentes. El glaciar incorpora filamentos de aurora y los planetas orbitales tienen volumen, nubes y un borde atmosférico. Los materiales procedurales de arena añaden vetas y detalle sin descargar texturas al jugar.

En **Ajustes → Gráficos** puedes elegir:

| Calidad | Tratamiento |
| :--- | :--- |
| Baja | Render directo, sin sombras ni composición de luz; menos detalle ambiental. Se usa por defecto si el equipo no tiene tarjeta gráfica. |
| Media | Sombras de 1024 y tratamiento suave del color, sin halo de luz. |
| Alta | Sombras de 2048 y halo luminoso calculado a un cuarto de la resolución por eje. |
| Ultra | Sombras de 4096 y halo a media resolución por eje; mayor coste de GPU. |

**Luz cinematográfica** ajusta el tratamiento entre 0 y 100 %. El valor 0 lo desactiva; el contraste alto utiliza render directo y la reducción de destellos elimina el halo. El HUD se dibuja por separado para conservar texto y señales nítidos. La reducción de movimiento estabiliza el hangar y suprime las variaciones decorativas de cámara. La resolución interna se adapta durante el vuelo; el rendimiento final depende del equipo.

La composición conserva antialias mediante MSAA cuando está disponible y reutiliza sus buffers; redimensionar o cambiar de calidad libera los anteriores. Las pruebas de navegador recorren los diez escenarios, perfiles gráficos, tamaños de ventana y pérdida y recuperación del contexto WebGL.

Cada avión tiene una firma de disparo propia, desde la **Corona Eclipse** del B‑2 hasta el **Tridente Quimera** y la **Pluma solar** del Cóndor. Los shaders dibujan sus perfiles y el color equipado se conserva incluso con sobrecarga; los disparos de pilotos rivales añaden un borde de amenaza. Web Audio sintetiza el timbre de cada arma y motor. Los controles de cámara de la galería incluyen una escucha de la firma.

Las chispas y el humo se agrupan en dos mallas instanciadas, con capacidad de 600 partículas. El arsenal reutiliza geometría y materiales; el audio limita las voces simultáneas y reutiliza sus muestras sintetizadas. Estos cambios conservan el daño, la cadencia y las colisiones de las armas.

En **Ajustes → Gráficos → Presentación de combate**, el perfil **Competitiva** estabiliza la cámara y reduce destellos y halo durante el vuelo. Conserva el detalle gráfico, la pintura y los ajustes del hangar. **Mostrar rendimiento** añade un indicador opcional de FPS y P95; el informe local permite comparar sesiones sin enviar datos. El [plan competitivo y protocolo de medición](docs/COMPETITIVO.md) explica el alcance, los límites y las siguientes entregas.

### Imagen, carga y sonido

La escena se dibuja en HDR y la curva tonal se aplica una sola vez, al final. Sobre ella actúan el halo en cascada, los rayos de sol, la oclusión ambiental y un grano fino ([cinematica.js](CondorTactico/wwwroot/js/cinematica.js)).

| Módulo | Qué hace |
| :--- | :--- |
| [luz-cielo.js](CondorTactico/wwwroot/js/luz-cielo.js) · [ambiente-vuelo.js](CondorTactico/wwwroot/js/ambiente-vuelo.js) | Luz, cielo y reflejos de cada territorio; se reconstruyen si se pierde el contexto gráfico. |
| [relieve-campana.js](CondorTactico/wwwroot/js/relieve-campana.js) · [vida-paisaje.js](CondorTactico/wwwroot/js/vida-paisaje.js) · [orbita.js](CondorTactico/wwwroot/js/orbita.js) | Relieve de campaña, vida del paisaje y espacio. |
| [efectos-vuelo.js](CondorTactico/wwwroot/js/efectos-vuelo.js) · [misiles-vuelo.js](CondorTactico/wwwroot/js/misiles-vuelo.js) | Explosiones y estelas; reglas de misiles y bengalas, separadas del dibujo. |
| [hangar-atmosfera.js](CondorTactico/wwwroot/js/hangar-atmosfera.js) | Atardecer, suelo mojado con reflejo y polvo en el menú. |
| [carga-escena.js](CondorTactico/wwwroot/js/carga-escena.js) · [pantalla-carga.js](CondorTactico/wwwroot/js/pantalla-carga.js) · [transicion.js](CondorTactico/wwwroot/js/transicion.js) | Pantalla de carga animada en su propio hilo y cortinilla entre menú y vuelo. |
| [sonido.js](CondorTactico/wwwroot/js/sonido.js) · [musica.js](CondorTactico/wwwroot/js/musica.js) | Efectos y motor por capas; música andina que sigue la tensión del combate. |

## La flota

Los precios se expresan en monedas del juego. La fuente de los importes cobrados es [CatalogoJuego.cs](CondorTactico/Datos/CatalogoJuego.cs).

| Aeronave | Precio | Perfil |
| :--- | ---: | :--- |
| **Cóndor Áureo** | Inicial | Flecha compuesta, canards y doble deriva; equilibrio y resistencia. |
| **Prisma NX** | Inicial | Delta compacta monomotor; giro ágil y cadencia alta. |
| **Espectro V** | 450 | Ala lambda y toberas vectoriales; velocidad. |
| **Eclipse B‑2** | 600 | Ala volante continua de cuatro conductos; triple láser y escudo. |
| **Saeta** | 350 | Flecha invertida y canards; tonel rápido y poco blindaje. |
| **Ofidio** | 700 | Delta doble y monoderiva; carga del superpoder un 40 % más rápida. |
| **Bastión** | 850 | Caza pesado de hombros anchos; triple cañón pesado. |
| **Serafín** | 1.500 | Delta recortada, canards y cola en V; escudo regenerativo. |
| **Martillo** | 900 | Góndolas separadas, alas trapezoidales y derivas altas; reserva de casco. |
| **Aguijón** | 550 | Morro largo y planos de intercepción; giro ágil y recuperación rápida. |
| **Manta** | 750 | Célula naval integrada y colas inclinadas; resistencia y control. |
| **Quimera** | 1.050 | Delta amplia, canards y deriva alta; agilidad y cadencia. |
| **Tempestad** | 1.150 | Delta ojival y motores espaciados; aceleración e intercepción. |
| **Libélula** | 650 | Caza ligero de canards largos; respuesta inmediata y tonel corto. |
| **Némesis** | 1.300 | Flecha avanzada, chines y doble deriva; maniobrabilidad. |
| **Leviatán** | 1.400 | Interceptor largo con canards altos y quillas ventrales; velocidad y escudo. |

Cada avión tiene una célula modelada para su identidad: el ala continua del Eclipse B‑2, las góndolas separadas del Martillo, la flecha invertida del Saeta y los hombros curvos del Cóndor Áureo. Once diseños reinterpretan aviones conocidos —B‑2, F‑22, F‑35, F‑15EX, F‑16, F/A‑18, Rafale, Eurofighter, Gripen, Su‑57 y J‑20— dentro del universo futurista del juego. La galería indica la inspiración; los perfiles de vuelo son arcade. Los IDs anteriores se conservan: las compras, mejoras, maestrías y equipos guardados siguen asociados a la misma plaza de la flota.

El color elegido pinta el casco y sus bandas amplias; los paneles de grafito, el metal y las cabinas conservan su material. Los mapas PBR neutros mantienen las juntas y la rugosidad al cambiar de pintura. Las pruebas comparan las siluetas de los 120 pares de aeronaves y verifican el cambio visible de color en WebGL.

**Explorar flota 360°** abre una galería desde el menú o desde las tarjetas de tienda, hangar y entrenamiento. Permite ver también aviones bloqueados, rotar horizontal y verticalmente, acercar, alejar y restablecer la vista; el encuadre se adapta al tamaño del avión y el zoom desplaza realmente la cámara. Al salir se recupera el avión equipado. La vista previa conserva tu equipo hasta que pulses una acción explícita: equipar, aplicar pintura o comprar. Las pinturas se prueban directamente sobre el modelo. Arrastra para girar y utiliza la rueda para acercarte; cambiar de pintura conserva el encuadre.

Todos los artículos de la tienda se pueden previsualizar antes de comprar, incluso sin monedas. Pinturas, esquemas, stickers, poderes y mejoras se muestran sobre el avión equipado; las aeronaves muestran el modelo que estás inspeccionando. Los poderes incluyen una demostración visual a escala y las mejoras comparan el nivel actual con el siguiente. **Probar en vuelo** permite ensayar el artículo con el motor real, sin comprarlo, cambiar el equipo guardado ni recibir recompensas.

El taller de la galería organiza **Pintura, Esquema, Stickers y Texto** en cuatro pestañas. Puedes previsualizar artículos antes de comprarlos y probar el acabado en vuelo. Comprar un esquema o sticker lo añade al inventario; **Aplicar al avión** guarda la combinación elegida. Cada avión conserva su esquema, sticker e inscripción, también al recuperar un equipo guardado. El texto admite letras, números, espacios, punto, guion y guion bajo; se dibuja sobre la superficie del fuselaje. Los acabados viajan con el piloto en multijugador.

El hangar permite elegir aeronave y pintura. Las mejoras de blindaje, escudo, motor y cañón pertenecen a cada avión; la mejora de economía pertenece al piloto.

### Enemigos y capitales

Los drones de la **facción Obsidiana** comparten blindaje facetado negro violeta, placas cerámicas, sensores carmesí y armamento mecanizado; no utilizan las cabinas ni las pinturas del jugador. Centinela es el interceptor ligero, Verdugo el asaltante y Ariete la unidad pesada.

Los diez finales de campaña utilizan tres arquitecturas de gran escala: interceptor capital, fortaleza aérea y acorazado orbital. Cada encuentro tiene una secuencia propia de intercepción, bombardeo por corredores, barrido y minas. Los avisos preceden al daño; después del ataque se abre una ventana para golpear el módulo expuesto. Las fases cambian con la integridad del jefe y la Onda Paralizante interrumpe su armamento. El detalle de los modelos está en [Flota y amenazas](docs/FLOTA.md).

### Poderes cargables

Además de Onda Paralizante, Escudo Invencible, Fuego Triple Rápido y Explosión Solar, la versión 5.3 incorpora:

| Poder | Precio | Carga máxima | Uso |
| :--- | ---: | :---: | :--- |
| **Lanza de Plasma** | 650 | 1,4 s | Rayo perforante que aumenta su daño con la carga. |
| **Salto Cuántico** | 700 | 0,9 s | Desplazamiento hacia delante y holograma de distracción. |
| **Enjambre Cóndor** | 800 | 1,6 s | Entre dos y ocho misiles teledirigidos. |
| **Singularidad** | 900 | 1,2 s | Atracción, daño progresivo e implosión final. |

Con el medidor al 100 %, **mantén la tecla de poder y suéltala para lanzar**. La barra bajo la mira indica la carga; un toque rápido activa la potencia mínima y una carga máxima sostenida termina disparándose automáticamente. Las definiciones compartidas están en [poderes.js](CondorTactico/wwwroot/js/poderes.js).

## Controles

### Campaña y combate clásico

| Acción | Teclado y ratón | Mando |
| :--- | :--- | :--- |
| Pilotar | `W A S D`, flechas o ratón configurable | Stick izquierdo |
| Disparar | `Espacio` o clic izquierdo | `A` / `RT` |
| Tonel evasivo | `Shift` o `F` | `X` / `LB` |
| Superpoder | `Q`, `E` o clic derecho | `B` / `RB` |
| Menú de pausa | `P` o `Esc` | `Start` |

### Mundo 3D

| Acción | Teclado y ratón | Mando |
| :--- | :--- | :--- |
| Cabecear y girar | `W S` y `A D`, o flechas | Stick izquierdo |
| Alabeo fino | `Q` / `E` | — |
| Turbo / frenar | `Shift` / `Ctrl` | `Y` / `LT` |
| Disparar | `Espacio` o clic izquierdo | `A` / `RT` |
| Tonel evasivo | `F` | `X` / `LB` |
| Superpoder | `R` o clic derecho | `B` / `RB` |
| Misil guiado | `X` | Pulsar stick derecho o cruceta arriba |
| Bengalas | `C` | Cruceta abajo |
| Cambiar cámara | `Z` | Cruceta derecha |
| Ver marcador | Mantener `Tab` | — |
| Abrir menú | `Esc` | `Start` |

En el mundo 3D, **turbo y tonel comparten energía**. El tonel consume 24 %; al agotar el turbo debes soltarlo y recuperar al menos 25 % para volver a impulsarte. La recuperación comienza tras una breve espera. Frenar tiene prioridad y conserva la reserva; soltar el turbo conserva inercia. Los giros cerrados pierden velocidad y frenar hasta el mínimo reduce la autoridad de giro. Subir frena y picar acelera.

Los **misiles guiados** necesitan mantener al rival centrado un segundo para fijarlo. Llevas cuatro y se reponen con el tiempo. Los rivales también los lanzan: suelta bengalas, haz un tonel cuando el misil esté cerca o úsalo contra el relieve. Volar rasante, encadenar derribos y esquivar misiles carga antes el superpoder. Si rozas el suelo rebotas con daño en lugar de estrellarte.

En **Centro de operaciones → Probar aviones**, elige **Mundo 3D libre → Gestión de energía** para aprender a acelerar, recuperar reserva y ejecutar un tonel con cualquier avión prestado. La práctica no concede monedas, experiencia ni rango.

En **Ajustes → Controles** puedes cambiar el pilotaje a ratón e invertir el cabeceo. También hay opciones de dificultad, audio, calidad gráfica y sacudida de cámara.

## Multijugador

Todos los participantes deben utilizar la misma versión del juego. La 5.3.3 amplía el protocolo con recuperación del enlace y metadatos de ronda; no debe mezclarse con versiones anteriores. Los nombres de piloto deben ser distintos dentro de una sala.

1. Abre **Multijugador** y activa la red. Permite el acceso del juego en el firewall de Windows para la red en la que vayas a jugar.
2. Crea una sala o entra en una de las detectadas en la LAN. También puedes introducir el código de invitación `CT-…` del anfitrión.
3. Elige avión, pintura y equipo. El anfitrión configura modalidad, mapa y reglas.
4. Marca **Listo**. El anfitrión inicia cuando hay suficientes pilotos y los equipos cumplen las condiciones de la modalidad.

| Comunicación | Puerto UDP predeterminado |
| :--- | :---: |
| Partida del anfitrión | `15050` |
| Descubrimiento de salas LAN | `15051` |

**Para jugar por Internet**, la dirección y el puerto del anfitrión deben ser accesibles desde el otro equipo. El código de invitación codifica una dirección IPv4, puerto y modalidad: no proporciona un servidor de retransmisión ni atraviesa NAT por sí mismo. Según la conexión, puede ser necesario configurar el router; una dirección privada de LAN no es accesible directamente desde Internet.

Una interrupción breve activa la recuperación automática durante hasta 30 segundos. Al volver el enlace se conserva la sesión y el anfitrión envía el estado de la partida. Reiniciar o cerrar el proceso anfitrión requiere una sala nueva. El diagnóstico muestra RTT, jitter y una estimación de reintentos.

En competitivo se utilizan valores base por aeronave sin las mejoras compradas, conservando el manejo y los rasgos de cada modelo.

La red se implementa en [RedClienteServidor.cs](CondorTactico/Networking/RedClienteServidor.cs) y su puente con la interfaz en [PuenteRedJuego.cs](CondorTactico/Networking/PuenteRedJuego.cs).

## Cuentas y datos del piloto

El invitado y las cuentas son **locales al equipo**. El registro convierte el invitado sin perder su inventario, contratos, maestría ni equipos guardados. Los invitados pueden jugar y progresar, pero no obtener MMR competitivo.

El esquema 3 conserva cuentas y progreso anteriores e incorpora maestrías, contratos, expediciones e informes. Las cuentas son **locales al equipo**. El juego almacena los datos en:

```text
%LocalAppData%\CondorTactico\
├── condor_tactico.db         Base de datos de cuentas y progreso
├── sesion.token             Sesión recordada, si se activa
└── diagnostico_arranque.log Diagnóstico de inicio y GPU
```

SQLite conserva perfiles, inventario, compras, mejoras por avión, estrellas, logros, historial de partidas y MMR. El registro de una compra y el descuento se realizan en una misma transacción. Las contraseñas se derivan con **PBKDF2-SHA256**, sal aleatoria y 120.000 iteraciones; las sesiones recordadas se validan mediante el hash del token.

Al actualizar a la versión 5.3.1, la migración conserva cuentas y progreso. Las sesiones recordadas antiguas se invalidan una vez: inicia sesión de nuevo. Las nuevas sesiones caducan a los 30 días y se revocan al cambiar la contraseña.

El esquema se versiona con `PRAGMA user_version`. El progreso anterior a la incorporación de cuentas puede migrarse a la primera cuenta creada en el equipo. Estos archivos personales no se versionan en Git.

## Desarrollo

### Arquitectura

```text
VentanaJuego3D · Windows Forms + WebView2
  ├── Interfaz web · HTML + CSS + JavaScript
  │     ├── motor3d.js · campaña y combate clásico
  │     ├── arena3d.js · vuelo libre y combate en mundo 3D
  │     ├── escenarios.js · diez entornos de campaña
  │     └── poderes.js · poderes cargables y fenómenos compartidos
  ├── ControladorDatosJuego → ServicioJugadores → SQLite
  └── PuenteRedJuego → RedClienteServidor → UDP
```

| Área | Punto de entrada |
| :--- | :--- |
| Inicio y ventana nativa | [Program.cs](CondorTactico/Program.cs) · [VentanaJuego3D.cs](CondorTactico/UI/VentanaJuego3D.cs) |
| Pantallas, estilos e interacción | [index.html](CondorTactico/wwwroot/index.html) · [estilos.css](CondorTactico/wwwroot/css/estilos.css) · [interfaz.js](CondorTactico/wwwroot/js/interfaz.js) |
| Motores de combate | [motor3d.js](CondorTactico/wwwroot/js/motor3d.js) · [arena3d.js](CondorTactico/wwwroot/js/arena3d.js) |
| Modelos y recursos web | [wwwroot/assets](CondorTactico/wwwroot/assets) · [bibliotecas locales](CondorTactico/wwwroot/lib) |
| Esquema y operaciones de datos | [BaseDatosJuego.cs](CondorTactico/Datos/BaseDatosJuego.cs) · [ServicioJugadores.cs](CondorTactico/Datos/ServicioJugadores.cs) |
| Clasificación y medallas | [SistemaRango.cs](CondorTactico/Datos/SistemaRango.cs) |
| Selección de GPU | [SelectorGpuAltoRendimiento.cs](CondorTactico/Core/SelectorGpuAltoRendimiento.cs) |
| Empaquetado de recursos | [EmpaquetarRecursosCifrados.cs](tools/Empaquetador/EmpaquetarRecursosCifrados.cs) |

Three.js dibuja el juego dentro de WebView2; C# gestiona la ventana, los datos y la comunicación UDP. Abrir el HTML en un navegador independiente no reproduce el puente nativo de cuentas y red.

### Validación del repositorio

Desde la raíz:

```powershell
node tools/verificar-repositorio.cjs
npm test
dotnet run --project tools/PruebasLogica/PruebasLogica.csproj
dotnet run --project tools/PruebasRed/PruebasRed.csproj
dotnet run --project tools/PruebasClasificacion/PruebasClasificacion.csproj
git diff --check
dotnet build CondorTactico/CondorTactico.csproj -c Debug
dotnet build CondorTactico/CondorTactico.csproj -c Release
```

Para ejecutar las regresiones del motor en un navegador real:

```sh
npm ci --ignore-scripts
npx playwright install chromium
npm run test:browser
```

En Linux, la instalación del navegador puede requerir `npx playwright install --with-deps chromium`. También se puede usar un Chromium instalado indicando `CHROMIUM_PATH`. Las suites recorren el tutorial, checkpoint, meteoros, objetivos, entrenamiento, recursos gráficos y cooperativo. La auditoría visual recorre los diez mapas, calidad, accesibilidad, tamaños de ventana, memoria y recuperación del contexto WebGL. Otra suite conecta la interfaz con el controlador C# y SQLite reales para probar invitado, cuenta y progreso. El runner serializa los navegadores para no competir por la GPU.

Comprueba la sintaxis de un JavaScript modificado con `node --check ruta/al/archivo.js`. Los [controles de GitHub Actions](.github/workflows/validacion.yml) revisan la limpieza, ejecutan las pruebas del verificador, comprueban JavaScript y compilan Debug y Release en Windows.

Para activar los mismos controles locales de contenido antes de confirmar o subir cambios:

```sh
git config core.hooksPath .githooks
```

Las regresiones de lógica cubren economía, persistencia y sesiones; las de red utilizan sockets locales, y las de JavaScript ejercitan estados del motor y la interfaz sin necesitar una GPU.

Las compilaciones en Linux requieren `-p:EnableWindowsTargeting=true`. Las pruebas de Chromium, SQLite y UDP local también pueden ejecutarse en Linux. **La aplicación WinForms/WebView2 y el rendimiento gráfico y sonoro del equipo final deben comprobarse en Windows**; una compilación correcta no sustituye esa validación.

### Publicar para Windows

```powershell
dotnet publish CondorTactico/CondorTactico.csproj -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -p:PublishReadyToRun=true -p:DebugType=none -o publicacion
```

Esta configuración incluye el runtime de .NET; WebView2 sigue siendo un requisito del equipo de destino. En Release, MSBuild minifica los recursos web, los comprime, los cifra con AES-256 y añade autenticación HMAC-SHA256 antes de incrustarlos. Se cargan en memoria al iniciar. Este empaquetado protege la distribución de recursos, pero no garantiza que un ejecutable sea imposible de analizar.

En Debug se utiliza la carpeta `wwwroot`. Para una publicación sin cifrado existe `-p:CifrarRecursos=false`; `-p:PermitirDepuracionRemota=true` habilita la opción de diagnóstico para pruebas. Las publicaciones y salidas de compilación quedan fuera del control de versiones.

### Arte y recursos originales

El proyecto conserva sus modelos GLB, texturas, fuentes, bibliotecas y generadores. La lámina de este README se renderiza en Blender Cycles importando las veintidós geometrías del juego: dieciséis cazas, tres drones y tres capitales. Los retratos de las tarjetas proceden de los mismos cazas.

| Recurso | Herramienta del proyecto |
| :--- | :--- |
| Modelos 3D de la flota completa | [generar_modelos_3d_master.py](tools/GeneradorModelos/generar_modelos_3d_master.py) |
| Cazas del jugador, retratos y lámina | [generar_flota_futurista.py](tools/GeneradorModelos/generar_flota_futurista.py) |
| Facción Obsidiana y jefes | [generar_flota_enemiga.py](tools/GeneradorModelos/generar_flota_enemiga.py) |
| Otras vistas de estudio con Blender Cycles | [renderizar_estudio_cycles.py](tools/GeneradorModelos/renderizar_estudio_cycles.py) |
| Texturas y partículas con NumPy y Pillow | [generar_texturas_juego.py](tools/GeneradorTexturas/generar_texturas_juego.py) |
| Emblema original | [logo.png](logo.png) |

Los recursos necesarios para ejecutar el juego ya están incluidos. Se conservan los dieciséis retratos WebP utilizados por la interfaz y `Flota_Showcase.png`, mostrada en este README. Las demás vistas de estudio se regeneran fuera del repositorio. El proceso, los presupuestos de recursos y la personalización están documentados en [Flota del futuro](docs/FLOTA.md).

## Diagnóstico rápido

| Situación | Qué revisar |
| :--- | :--- |
| La ventana no carga el contenido | Instalación de WebView2 y contenido de `diagnostico_arranque.log`. |
| No aparece una sala LAN | Misma red local, permiso de firewall y UDP `15051`; revisar si la red aísla a sus clientes. |
| Un código funciona en LAN, pero no por Internet | Dirección accesible del anfitrión, puerto de partida y configuración NAT del router. |
| El juego usa una GPU inesperada | GPU registrada en el diagnóstico y controladores del equipo. |
| Hay fallos en un equipo con dos GPU | Probar `CONDOR_GPU=integrada` antes de abrir el juego. |
| Se necesita aislar el precalentamiento de GPU | Usar `CONDOR_PRECALENTAR_GPU=0` antes de abrir el juego. |

## Evolución del proyecto

| Versión | Hito conservado en el historial |
| :--- | :--- |
| **5.4.0** | Añade mandos en pantalla (Adelante, Freno, Izquierda, Derecha y Disparo) y suplencia automática con IA cuando la sala no llega al mínimo. |
| **5.3.22** | Aclara la entrada como invitado con nombre automático, el acceso y el registro de cuentas con progreso conservado. |
| **5.3.21** | Permite previsualizar toda la tienda sobre el avión equipado y probar poderes y mejoras sin comprarlos. |
| **5.3.20** | Pule Control del cielo: cordilleras fractales, escudos visibles, materiales escalables, saltos bloqueados sin coste y resolución de ausencias. |
| **5.3.19** | Automatiza seis escenarios en WinForms y WebView2 reales, aislando los datos y comprobando recursos de trabajadores en Release. |
| **5.3.18** | Refina escenarios con materiales PBR, prismas de colisión exactos, señales de equipo y medición de carga. |
| **5.3.17** | Conecta Control del cielo a un servidor autoritativo local, con estados binarios, predicción y reconexión. |
| **5.3.16** | Añade Control del cielo 2v2, tres mapas originales y práctica con IA en un trabajador independiente. |
| **5.3.15** | Física compartida de vuelo y cuatro roles para Control del cielo, sin mejoras de pago y con presupuesto de fuego por ráfaga. |
| **5.3.14** | Práctica de evasión con ataques anunciados, trazado fijo, proyectil de entrenamiento y evaluación de tres evasiones sin daño ni premios. |
| **5.3.13** | Práctica de persecución con instructor 3D, criterios de orientación/distancia/energía e informe de seguimiento sin premios. |
| **5.3.12** | Reserva compartida de turbo y tonel en arena, recuperación al soltar, inercia y giro según velocidad; práctica guiada y lectura de controles sin copia en el bucle. |
| **5.3.11** | Presentación competitiva opcional, medición local de fotogramas y respuesta de entrada, banco reproducible y API inmutable de lectura de controles. |
| **5.3.10** | Personalización por avión con esquemas, stickers y texto; dieciséis firmas de proyectil y audio, partículas instanciadas y sincronización de acabados en red. |
| **5.3.9** | Remodela los dieciséis aviones con células propias, destaca el ala volante Eclipse B‑2, renueva materiales y retratos y ajusta el encuadre y zoom del hangar. |
| **5.3.8** | Cazas futuristas aeronáuticos, facción enemiga coherente, tres capitales de gran escala y diez encuentros con ataques anticipados y contraataques. |
| **5.3.7** | Rediseña las dieciséis naves con siluetas de ciencia ficción, pintura de casco, menú simplificado y tutorial opcional según sesión. |
| **5.3.6** | Dieciséis aeronaves, diez cazas reales con modelos PBR propios, retratos de estudio y galería 360° sin cambiar el equipamiento. |
| **5.3.5** | Bahía Kuntur, dirección artística de mundos, fluidos y atmósferas procedurales, interfaz inmersiva, composición de luz y calidad Ultra. |
| **5.3.4** | Nombre inicial de invitado distinto por equipo y estable entre sesiones. |
| **5.3.3** | Entrada como invitado, prólogo, misiones con objetivos, entrenamiento, maestría, contratos, expediciones, controles y accesibilidad, señales y rescates, reconexión y clasificación opcional. |
| **5.3.2** | Servicio opcional de clasificación consentida, cliente nativo y pruebas HTTP. |
| **5.3.1** | Corrige economía, tutorial, checkpoint, sincronización cooperativa, sesiones de red, marcador y recursos gráficos; incorpora pruebas de regresión. |
| **5.3.0** | Cuentas SQLite, mejoras por avión, MMR, mundo 3D, flota ampliada y poderes cargables. |
| **5.1.2** | Recursos cifrados y sincronización de ráfagas y maniobras. |
| **5.1.1** | Correcciones de resultado, latencia y revancha en multijugador. |
| **5.1** | Combate 3D, diez mapas y renovación del multijugador. |
| **3.4** | Efectos visuales, HUD y audio del motor anterior. |
| **3.3** | Pantalla de carga e introducción táctica. |
| **3.2** | Controles y ventanas del motor anterior. |

## Clasificación compartida opcional

El juego incluye un [servicio .NET y SQLite de clasificación](tools/ClasificacionServidor/README.md), separado de las cuentas y del MMR locales. Cada participante inicia sesión en su cuenta remota y consiente la próxima ronda; solo un anfitrión autorizado puede registrar su inicio y resultado. El servicio valida firma, plantilla, coherencia e idempotencia y calcula su propio Elo.

Sin una URL configurada, el juego local sigue funcionando. Para publicarlo hacen falta alojamiento HTTPS y credenciales seguras de administración y anfitrión; no se incluyen ni se solicitan claves en el chat. La documentación del módulo explica ejecución, configuración y aprovisionamiento.

Este servicio confía en anfitriones autorizados: no simula el combate y no constituye un sistema antitrampas. Las pruebas lo ejecutan y verifican mediante HTTP local; eso no equivale a tener un servicio público desplegado.

## Licencia

Desarrollado por **garou7ro**. Distribuido bajo la [licencia MIT](LICENSE.md). Las bibliotecas de terceros conservan sus respectivos avisos y licencias.
