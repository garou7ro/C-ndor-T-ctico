const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function entorno() {
    const eventos = {}, osciladores = [], fuentes = [], intervalos = new Map(), contextos = [], ganancias = [], filtros = [], compresores = [];
    let ondas=0,buffers=0;
    const parametro = () => ({ value: 0, eventos:[], setValueAtTime(v,t) {this.value=v;this.eventos.push(['set',v,t]);}, linearRampToValueAtTime(v,t) {this.eventos.push(['ramp',v,t]);}, exponentialRampToValueAtTime(v,t) {this.eventos.push(['exp',v,t]);}, setTargetAtTime(v,t,c) { this.value = v;this.eventos.push(['target',v,t,c]); }, cancelAndHoldAtTime(t){this.eventos.push(['hold',t]);},cancelScheduledValues(){} });
    const nodo = () => ({connect(){},disconnect(){this.liberado=true;}});
    const fuente = ctx => {const n={...nodo(),frequency:parametro(),detune:parametro(),setPeriodicWave(w){this.onda=w;},start(t){this.inicio=t;},stop(t=ctx.currentTime){this.detenido=true;this.fin=t;}};fuentes.push(n);return n;};
    class AudioContext {
        constructor() { contextos.push(this); this.state = 'running'; this.currentTime = 0; this.sampleRate=44100;this.destination = {}; }
        createGain() { const n = { ...nodo(),gain: parametro() }; ganancias.push(n); return n; }
        createBiquadFilter() { const n={...nodo(),frequency:parametro(),Q:parametro()};filtros.push(n);return n; }
        createOscillator() {const n=fuente(this);osciladores.push(n);return n;}
        createBufferSource(){return fuente(this);}
        createDelay(){return {...nodo(),delayTime:parametro()};}
        createDynamicsCompressor(){const n={...nodo(),threshold:parametro(),knee:parametro(),ratio:parametro(),attack:parametro(),release:parametro()};compresores.push(n);return n;}
        createPeriodicWave(){ondas++;return {id:ondas};}
        createBuffer(c,n){buffers++;const a=new Float32Array(n);return {getChannelData:()=>a};}
        async close() { this.state = 'closed'; }
        async resume() { this.state = 'running'; }
    }
    const window = { AudioContext, addEventListener(k, v) { eventos[k] = v; } };
    const document = { hidden: false, addEventListener(k, v) { eventos[k] = v; } };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../../CondorTactico/wwwroot/js/musica.js'), 'utf8'), {
        window, document,
        setInterval(fn) { intervalos.set(1, fn); return 1; }, clearInterval(id) { intervalos.delete(id); }
    });
    function avanzar(t){const c=contextos.at(-1);while(c.currentTime<t){c.currentTime=Math.min(t,c.currentTime+.08);for(const f of fuentes)if(!f.terminado&&f.fin<=c.currentTime){f.terminado=true;f.onended?.();}for(const fn of intervalos.values())fn();}}
    return { api: window.MusicaCondor, eventos, document, ganancias, filtros, compresores, osciladores, fuentes, intervalos,contextos,avanzar,creados:()=>contextos.length,caches:()=>({ondas,buffers}) };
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
    assert.equal(e.ganancias[0].gain.value, 0.3*.7, 'reserva de margen en la mezcla');
});

test('cerrar la página cancela el reloj y detiene todas las voces', async () => {
    const e = entorno(); await e.api.activar(); e.intervalos.get(1)();
    assert(e.osciladores.length > 0);
    e.eventos.pagehide();
    assert.equal(e.intervalos.size, 0);
    assert(e.osciladores.every(n => n.detenido));
    assert(e.fuentes.every(n=>n.liberado));
    assert.equal(e.contextos[0].state,'closed');
});

test('partitura conserva pads largos, timbres cacheados y compresión con margen',async()=>{
    const e=entorno();await e.api.activar();e.intervalos.get(1)();
    assert(e.osciladores.filter(o=>o.fin-o.inicio>7).length>=6,'tres voces armónicas dobles, sin secuencia de bips cortos');
    assert(e.osciladores.some(o=>o.onda),'ondas armónicas originales');
    assert.deepEqual(e.caches(),{ondas:3,buffers:1});
    assert.equal(e.compresores[0].threshold.value,-20);assert.equal(e.compresores[0].ratio.value,3);
    e.avanzar(20);assert.deepEqual(e.caches(),{ondas:3,buffers:1},'reutiliza tablas y ruido');
    e.api.detener();
});

test('cambio de escena hace fundido y no crea otro contexto; peligro añade ritmo sin exceder voces',async()=>{
    const e=entorno();await e.api.activar();e.avanzar(1);const hangar=e.fuentes.length;
    e.api.escena('combate');e.avanzar(4);assert(e.fuentes.length>hangar+8);
    assert(e.ganancias.some(g=>g.gain.eventos.some(x=>x[0]==='hold')&&g.gain.eventos.some(x=>x[0]==='ramp'&&x[1]===0)),'bus anterior se desvanece');
    e.api.escena('peligro');let maximo=0;
    for(let t=4.1;t<25;t+=.1){e.avanzar(t);maximo=Math.max(maximo,e.fuentes.filter(v=>!v.terminado&&v.fin>t).length);}
    assert(maximo<=40,`máximo de fuentes activas: ${maximo}`);
    assert(e.fuentes.some(f=>f.buffer),'percusión de ruido filtrado');
    assert.equal(e.creados(),1);assert.deepEqual(e.caches(),{ondas:3,buffers:1});
    e.api.escena('victoria');e.avanzar(27);e.api.detener();assert.equal(e.intervalos.size,0);
});

test('mute, volumen cero y ventana oculta no programan fuentes muertas; reanudación y cierre son seguros',async()=>{
    const e=entorno();e.api.escena('peligro');assert.equal(e.creados(),0);await e.api.activar();e.avanzar(1);
    e.api.configurar(0,false);const cantidad=e.fuentes.length;e.avanzar(3);assert.equal(e.fuentes.length,cantidad);assert(e.fuentes.every(f=>f.terminado));
    e.api.configurar(1,false);e.avanzar(4);assert(e.fuentes.length>cantidad);assert.equal(e.ganancias[0].gain.value,.7);
    e.document.hidden=true;e.eventos.visibilitychange();const n=e.fuentes.length;e.avanzar(6);assert.equal(e.fuentes.length,n);assert(e.fuentes.every(f=>f.terminado));
    e.document.hidden=false;e.eventos.visibilitychange();e.avanzar(7);assert(e.fuentes.length>n);
    e.api.detener();e.api.detener();await e.api.activar();assert.equal(e.creados(),2);assert.equal(e.intervalos.size,1);e.api.detener();
});

test('muestra offline es explícita y valida escena y duración sin activar audio en vivo',async()=>{
    const e=entorno();await assert.rejects(e.api.renderizarMuestra('desconocida',10),/Escena/);await assert.rejects(e.api.renderizarMuestra('hangar',60),/Duración/);
    assert.equal(e.creados(),0);assert.equal(e.intervalos.size,0);
});
