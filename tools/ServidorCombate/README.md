# Servidor local de combate

Ejecuta Control del cielo con una autoridad independiente del render. Requiere Node.js 22 o posterior. El cliente Windows sigue usando .NET y WebView2; no necesita Node.js para practicar con IA.

Desde la raíz del repositorio:

```sh
npm ci --omit=dev --ignore-scripts
npm run servidor:combate -- --mapa 1
```

En el juego: Centro de operaciones → Control del cielo → selecciona el mismo mapa → Servidor local → Conectar. Abre cuatro clientes en el mismo equipo. `--mapa 1`, `2` y `3` corresponden a Kuntur, Inti y Supay. `--puerto 15160` cambia el puerto. `--practica` permite un cliente y tres pilotos IA. Para detener el proceso, pulsa Ctrl+C.

El servicio escucha exclusivamente en `127.0.0.1`; no publica nada en Internet. `http://127.0.0.1:15160` muestra estado y métricas sin credenciales ni datos de cuenta. La dirección del juego es `ws://127.0.0.1:15160`.

La simulación corre a 60 Hz. Entradas acotadas, secuencias crecientes, tiempo de disparo, energía, maniobras, movimiento, colisiones, barridos relativos, daños, reaparición, captura y resultado se resuelven aquí. No existe un mensaje de cliente que imponga posición, salud, impacto o puntuación. El render predice movimiento con la misma física y reconcilia entradas pendientes; interpola a los otros pilotos. Los estados binarios se emiten a 20 Hz con máximo de 8.5 KiB por estado, cuatro pilotos y 256 proyectiles. Los metadatos cosméticos se envían al cambiar la plantilla.

Una desconexión neutraliza los controles tras 250 ms y reserva el puesto hasta treinta segundos. La credencial aleatoria de reanudación vive solo en memoria y no sustituye autenticación pública. Orígenes externos, mensajes grandes, exceso de entradas y clientes que acumulan tráfico se rechazan. Al terminar y salir todos, la siguiente conexión inicia otra partida. Si se abandona antes del despegue, un puesto se libera al caducar la reserva.

Estas partidas son locales, sin premios ni MMR. La API de clasificación y las salas UDP anteriores siguen siendo sistemas separados: no se anuncian como clasificatorias verificadas por este servidor. Publicar competición exigiría identidad de servidor, cuentas remotas, transporte público y operación; por decisión del proyecto, esa infraestructura permanece sin desplegar.

Verificación: `npm test` comprueba cuatro clientes WebSocket reales, entradas manipuladas, reanudación y protocolo binario. `npm run test:browser` comprueba conexión, controles, pausa sin detener al servidor, reconexión y regreso al menú con el motor real.
