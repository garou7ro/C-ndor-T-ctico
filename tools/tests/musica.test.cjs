const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function entorno() {
    const eventos = {}, osciladores = [], intervalos = new Map();
    let creados = 0;
    const ganancias = [];
    const parametro = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime(v) { this.value = v; } });
    class AudioContext {
        constructor() { creados++; this.state = 'running'; this.currentTime = 0; this.destination = {}; }
        createGain() { const n = { gain: parametro(), connect() {}, disconnect() { this.liberado = true; } }; ganancias.push(n); return n; }
        createBiquadFilter() { return { frequency: parametro(), connect() {}, disconnect() {} }; }
        createOscillator() {
            const n = { frequency: parametro(), connect() {}, disconnect() { this.liberado = true; }, start() {}, stop() { this.detenido = true; } };
            osciladores.push(n); return n;
        }
        async close() { this.state = 'closed'; }
        async resume() { this.state = 'running'; }
    }
    const window = { AudioContext, addEventListener(k, v) { eventos[k] = v; } };
    const document = { hidden: false, addEventListener(k, v) { eventos[k] = v; } };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../../CondorTactico/wwwroot/js/musica.js'), 'utf8'), {
        window, document,
        setInterval(fn) { intervalos.set(1, fn); return 1; }, clearInterval(id) { intervalos.delete(id); }
    });
    return { api: window.MusicaCondor, eventos, document, ganancias, osciladores, intervalos, creados: () => creados };
}

test('música original respeta gesto, volumen cero, silencio y visibilidad', async () => {
    const e = entorno();
    assert.equal(e.creados(), 0);
    e.api.configurar(0, false); await e.eventos.pointerdown();
    assert.equal(e.creados(), 0, 'el volumen cero no crea audio');
    e.api.configurar(0.3, false); await e.eventos.pointerdown();
    assert.equal(e.creados(), 1);
    e.intervalos.get(1)(); assert(e.osciladores.length > 0);
    e.api.configurar(0.3, true);
    const cantidad = e.osciladores.length; e.intervalos.get(1)();
    assert.equal(e.osciladores.length, cantidad);
    assert.equal(e.ganancias[0].gain.value, 0);
    e.api.configurar(0.3, false); e.document.hidden = true; e.eventos.visibilitychange();
    assert.equal(e.ganancias[0].gain.value, 0);
    e.document.hidden = false; e.eventos.visibilitychange();
    assert.equal(e.ganancias[0].gain.value, 0.3);
});

test('cerrar la página cancela el reloj y detiene todas las voces', async () => {
    const e = entorno(); await e.api.activar(); e.intervalos.get(1)();
    assert(e.osciladores.length > 0);
    e.eventos.pagehide();
    assert.equal(e.intervalos.size, 0);
    assert(e.osciladores.every(n => n.detenido));
});
