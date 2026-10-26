const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const THREE = require('../../CondorTactico/wwwroot/lib/three.min.js');

function arena(debug = false) {
    const timers = new Map();
    let next = 0;
    const context = {
        window: { __CONDOR_DEBUG__: debug, InterfazJuego: {} },
        performance: { now: () => 1000 }, externalTHREE: THREE,
        setTimeout: callback => { const id = ++next; timers.set(id, callback); return id; },
        clearTimeout: id => timers.delete(id)
    };
    // Acceso de prueba solo en esta copia en memoria; el archivo del juego no se modifica.
    const source = fs.readFileSync(path.join(__dirname, '../../CondorTactico/wwwroot/js/arena3d.js'), 'utf8')
        .replace('    return {\n        iniciar,', `    window.audit = {
            preparar: () => {
                activo = true; terminado = false; yo = { equipo: 1 }; S = { sonar: () => {} };
                cfg = { nombreLocal: 'Local', modalidad: 'Multijugador_Deathmatch', esHost: false, pilotos: {}, practica: false };
                marcador = { Local: { derribos: 0, muertes: 0, equipo: 1 } };
            },
            desactivar: () => { activo = false; yo = null; },
            estado: () => ({ terminado, tiempoRestante, marcador }),
            danoPorLimites, programarSesion, liberarObjetoPropio,
            textoMarcador, leerMarcador,
            limpiarEfectos: efectos => { efectosArena = efectos; limpiarPoderesArena(); },
            ponerMarcador: m => { marcador = m; },
            pasosFijos, baseCompetitiva,
            casoVariante: variante => {
                cfg = { nombreLocal: 'Local', modalidad: 'Multijugador_Deathmatch', esHost: true, practica: true, variantePoder: variante };
                terminado = false; menuAbierto = false;
                S = { sonar: () => {}, emitirParticula: () => {} };
                yo = { nombre: 'Local', perfil: PERFILES.NAVE_CONDOR_X, cargaPoder: 100, muerto: false };
                cargaArena = null;
                iniciarCargaArena('PODER_LANZA');
                PC.avanzarCarga(cargaArena, 0.7, () => {});
                const objetivo = { nombre: 'Bot', esBot: true, pos: new externalTHREE.Vector3(), vida: 1000, escudo: 0, muerto: false, invulnerable: 0, tonel: 0 };
                danarConPoder(objetivo, 100);
                return { cargaSegundos: cargaArena.def.segCarga, nivel: cargaArena.nivel, dano: 1000 - objetivo.vida, base: PC.definicion('PODER_LANZA').segCarga };
            },
            prepararFisica: () => {
                THREE = externalTHREE;
                V = { fwd: new THREE.Vector3(), up: new THREE.Vector3(), der: new THREE.Vector3(), obj: new THREE.Vector3(), cruz: new THREE.Vector3(), tmp: new THREE.Vector3(), q: new THREE.Quaternion(), EJE_X: new THREE.Vector3(1, 0, 0), EJE_Y: new THREE.Vector3(0, 1, 0) };
                yo = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), perfil: PERFILES.NAVE_CONDOR_X, vel: 95, factorVel: 1, turbo: 1, tonel: 0, cooldownTonel: 0 };
                acumulado = 0; tiempoSimulacion = 0;
            },
            fisica: dt => simularVuelo(yo, { giro: 0.5, cabeceo: 0, alabeo: 0, turbo: false, freno: false }, dt),
            posicion: () => yo.pos.toArray(),
            prepararRescate: () => {
                cfg = { esHost: true, nombreLocal: 'Local', modalidad: 'Multijugador_2v2_Arena', pilotos: {}, practica: false };
                activo = true; terminado = false; tiempoPartida = 0; S = { sonar: () => {} };
                yo = { nombre: 'Local', equipo: 1, muerto: false, pos: new externalTHREE.Vector3() };
                remotos = { aliado: { nombre: 'Aliado', equipo: 1, muerto: true, pos: new externalTHREE.Vector3(20, 0, 0), mesh: {} }, rival: { nombre: 'Rival', equipo: 2, muerto: true, pos: new externalTHREE.Vector3(20, 0, 0), mesh: {} } };
                canalesRecuperacion = new Map(); equiposRecuperados = new Set(); eventosCombate = [];
            },
            reloj: t => { tiempoPartida = t; },
            autorizarRecuperacion,
            aliado: () => remotos.aliado,
            eventos: () => eventosCombate

        };
    return {\n        iniciar,`);
    vm.createContext(context);
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../../CondorTactico/wwwroot/js/poderes.js'), 'utf8'), context);
    vm.runInContext(source, context);
    return { api: context.window.Arena3D, audit: context.window.audit, timers };
}

test('solo el host autenticado puede publicar SCORE o END', () => {
    const { api, audit } = arena();
    audit.preparar();
    api.sincronizarRed([{ piloto: 'Intruso', tipo: 'END', objetivo: 'T=0;Intruso:99:0' }]);
    assert.equal(audit.estado().terminado, false);
    assert.equal(audit.estado().marcador.Intruso, undefined);
    api.sincronizarRed([{ piloto: 'Host', esHost: true, tipo: 'SCORE', objetivo: 'T=15;Local:2:1' }]);
    assert.equal(audit.estado().tiempoRestante, 15);
    assert.equal(audit.estado().marcador.Local.derribos, 2);
    api.sincronizarRed([{ piloto: 'Host', esHost: true, tipo: 'END', objetivo: 'T=0;Local:3:1' }]);
    assert.equal(audit.estado().terminado, true);
});

test('daño de límites conserva treinta puntos por segundo a diferentes FPS', () => {
    const { audit } = arena();
    for (const fps of [20, 30, 60, 144, 240]) {
        const piloto = {};
        let damage = 0;
        for (let i = 0; i < fps * 5; i++) damage += audit.danoPorLimites(piloto, 1 / fps);
        assert.equal(damage, 150, `FPS ${fps}`);
    }
});

test('detener cancela callbacks y un callback ya encolado no contamina una sesión nueva', () => {
    const { api, audit, timers } = arena();
    audit.preparar();
    let calls = 0;
    audit.programarSesion(() => calls++, 1400);
    const stale = [...timers.values()][0];
    audit.desactivar();
    api.detener();
    assert.equal(timers.size, 0);
    audit.preparar();
    stale();
    assert.equal(calls, 0);
    audit.programarSesion(() => calls++, 1400);
    [...timers.values()][0]();
    assert.equal(calls, 1);
});

test('efectos propios liberan geometrías y materiales compartidos entre sus mallas una sola vez', () => {
    const { audit } = arena();
    let geometrias = 0, materiales = 0, removidos = 0;
    const geometry = { dispose: () => geometrias++ };
    const material = { dispose: () => materiales++ };
    const effect = { parent: { remove: () => removidos++ }, traverse: fn => {
        fn({ geometry, material }); fn({ geometry, material: [material] });
    }};
    audit.limpiarEfectos([{ tipo: 'singularidad', g: effect }]);
    assert.equal(geometrias, 1);
    assert.equal(materiales, 1);
    assert.equal(removidos, 1);
    audit.liberarObjetoPropio(effect, false);
    assert.equal(geometrias, 1, 'no liberar geometrías GLB cuando solo se poseen materiales');
});

test('marcador de ocho nombres Unicode permanece completo en el formato de protocolo ampliado', () => {
    const { audit } = arena();
    audit.preparar();
    const rows = {};
    for (let i = 1; i <= 8; i++) rows[`ÁÉÍÓÚÑáéíóúñ000${i}`] = { derribos: i, muertes: 2 };
    audit.ponerMarcador(rows);
    const payload = audit.textoMarcador(true);
    assert(payload.length > 480 && payload.length <= 4096);
    const result = audit.leerMarcador(payload);
    assert.equal(Object.keys(result.filas).length, 8);
    for (const [nombre, row] of Object.entries(rows)) assert.equal(result.filas[nombre].derribos, row.derribos);
});

test('la API de manipulación solo está disponible cuando el host habilita Debug', () => {
    assert.equal(arena().api._pruebas, undefined);
    assert.equal(typeof arena(true).api._pruebas.avanzar, 'function');
});


test('paso fijo mantiene vuelo y giros equivalentes con distintas tasas de render', () => {
    const positions = [];
    for (const fps of [5, 15, 30, 60, 144]) {
        const { audit } = arena(); audit.prepararFisica();
        for (let i = 0; i < fps * 6; i++) audit.pasosFijos(1 / fps, audit.fisica);
        positions.push(audit.posicion());
    }
    positions.forEach(position => position.forEach((value, i) => assert(Math.abs(value - positions[0][i]) < 1e-6)));
});

test('rescate exige aliado derribado, proximidad, canal sostenido y una sola carga por equipo', () => {
    const { audit } = arena(); audit.prepararRescate();
    assert.equal(audit.autorizarRecuperacion('Local', 'Rival'), false);
    audit.aliado().pos.x = 200;
    assert.equal(audit.autorizarRecuperacion('Local', 'Aliado'), false);
    audit.aliado().pos.x = 20;
    for (let i = 0; i < 15; i++) { audit.reloj(i * 0.2); assert.equal(audit.autorizarRecuperacion('Local', 'Aliado'), false); }
    audit.reloj(3.01); assert.equal(audit.autorizarRecuperacion('Local', 'Aliado'), true);
    assert.equal(audit.aliado().muerto, false);
    audit.aliado().muerto = true;
    audit.reloj(10); assert.equal(audit.autorizarRecuperacion('Local', 'Aliado'), false);
    assert.equal(audit.eventos().filter(e => e.tipo === 'rescate').length, 1);
});

test('interrumpir el canal de rescate obliga a comenzar otra vez', () => {
    const { audit } = arena(); audit.prepararRescate();
    audit.autorizarRecuperacion('Local', 'Aliado');
    audit.reloj(2); assert.equal(audit.autorizarRecuperacion('Local', 'Aliado'), false);
    audit.reloj(3.01); assert.equal(audit.autorizarRecuperacion('Local', 'Aliado'), false);
    assert.equal(audit.aliado().muerto, true);
});


test('normalización competitiva conserva identidad de aeronave y excluye compras', () => {
    const { audit } = arena();
    const halcon = audit.baseCompetitiva('NAVE_HALCON');
    const titan = audit.baseCompetitiva('NAVE_TITAN');
    assert(halcon.perfil.max > titan.perfil.max);
    assert(halcon.vidaMax < titan.vidaMax);
    assert.equal(titan.vidaMax, 256);
    titan.perfil.max = 999;
    assert.equal(audit.baseCompetitiva('NAVE_TITAN').perfil.max, 125, 'un resultado no altera el preset compartido');
});


test('variantes de arena compensan carga y daño sin mutar las definiciones compartidas', () => {
    const { audit } = arena();
    const rapido = audit.casoVariante('rapido');
    const potente = audit.casoVariante('potente');
    const equilibrado = audit.casoVariante('equilibrado');
    assert.equal(rapido.dano, 75); assert.equal(potente.dano, 135); assert.equal(equilibrado.dano, 100);
    assert(Math.abs(rapido.cargaSegundos - 1.4 * 0.65) < 1e-9);
    assert(Math.abs(potente.cargaSegundos - 1.4 * 1.3) < 1e-9);
    assert(rapido.nivel > equilibrado.nivel && equilibrado.nivel > potente.nivel);
    [rapido, potente, equilibrado].forEach(caso => assert.equal(caso.base, 1.4));
});
