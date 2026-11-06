// Medición local acotada. Los percentiles se calculan al consultar, nunca en cada fotograma.
(function (raiz, fabrica) {
    'use strict';
    const api = fabrica();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (raiz) raiz.RendimientoCondor = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
    'use strict';
    function crear(capacidad = 1800) {
        capacidad = Number.isInteger(capacidad) ? Math.max(60, Math.min(3600, capacidad)) : 1800;
        const tiempos = new Float64Array(capacidad), trabajos = new Float64Array(capacidad);
        const respuestas = new Float64Array(256), pendientes = new Float64Array(64);
        const simuladas = new Uint8Array(64);
        let cantidad = 0, cursor = 0, total = 0, omitidos = 0, interrupciones = 0, largos = 0;
        let entradas = 0, cursorEntrada = 0, descartadas = 0, omitir = true, llamadas = 0, triangulos = 0;
        let inicioPendiente = 0, cuentaPendiente = 0;
        function limpiarEntradas() { descartadas += cuentaPendiente; inicioPendiente = cuentaPendiente = 0; }
        function interrumpir() { if (!omitir) interrupciones++; omitir = true; limpiarEntradas(); }
        function reiniciar() {
            cantidad = cursor = total = omitidos = interrupciones = largos = 0;
            entradas = cursorEntrada = descartadas = llamadas = triangulos = 0;
            inicioPendiente = cuentaPendiente = 0; omitir = true;
        }
        function entrada(ahora) {
            if (!Number.isFinite(ahora) || ahora < 0) return;
            if (cuentaPendiente === 64) { inicioPendiente = (inicioPendiente + 1) % 64; cuentaPendiente--; descartadas++; }
            const i = (inicioPendiente + cuentaPendiente++) % 64;
            pendientes[i] = ahora; simuladas[i] = 0;
        }
        function simular() {
            for (let j = 0; j < cuentaPendiente; j++) simuladas[(inicioPendiente + j) % 64] = 1;
        }
        function fotograma(ms, trabajoMs, ahora, drawCalls = 0, tris = 0) {
            if (!Number.isFinite(ms) || ms <= 0 || !Number.isFinite(trabajoMs) || trabajoMs < 0 || !Number.isFinite(ahora)) return;
            if (omitir) { omitir = false; omitidos++; limpiarEntradas(); return; }
            tiempos[cursor] = ms; trabajos[cursor] = trabajoMs;
            cursor = (cursor + 1) % capacidad; cantidad = Math.min(capacidad, cantidad + 1); total++;
            if (ms > 50) largos++;
            llamadas = Math.max(0, Number.isFinite(drawCalls) ? drawCalls : 0);
            triangulos = Math.max(0, Number.isFinite(tris) ? tris : 0);
            while (cuentaPendiente) {
                const i = inicioPendiente, duracion = ahora - pendientes[i];
                if (!simuladas[i] && duracion <= 500) break;
                inicioPendiente = (inicioPendiente + 1) % 64; cuentaPendiente--;
                if (!simuladas[i] || duracion < 0) { descartadas++; continue; }
                respuestas[cursorEntrada] = duracion; cursorEntrada = (cursorEntrada + 1) % 256; entradas++;
            }
        }
        const redondear = n => Math.round(n * 100) / 100;
        function estadisticas(buffer, n) {
            if (!n) return { muestras:0, mediaMs:null, p50Ms:null, p95Ms:null, p99Ms:null, maxMs:null };
            const datos = Array.from(buffer.subarray(0, n)).sort((a,b) => a-b);
            const p = q => redondear(datos[Math.max(0, Math.ceil(n*q)-1)]);
            return { muestras:n, mediaMs:redondear(datos.reduce((a,b)=>a+b,0)/n), p50Ms:p(.5), p95Ms:p(.95), p99Ms:p(.99), maxMs:p(1) };
        }
        function informe() {
            const cuadros = estadisticas(tiempos,cantidad), cpu = estadisticas(trabajos,cantidad);
            let suma = 0; for (let i=0;i<cantidad;i++) suma += tiempos[i];
            return {
                capacidad, totalFotogramas:total, omitidos, interrupciones, fotogramasSobre50Ms:largos,
                fps: cantidad ? redondear(cantidad*1000/suma) : null, fotograma:cuadros, trabajoCPU:cpu,
                entradaARender:estadisticas(respuestas,Math.min(256,entradas)), entradasTotales:entradas,
                entradasDescartadas:descartadas, entradasPendientes:cuentaPendiente, llamadas, triangulos
            };
        }
        return Object.freeze({ entrada, simular, fotograma, interrumpir, reiniciar, informe });
    }
    return Object.freeze({ crear });
});
