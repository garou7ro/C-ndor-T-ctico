const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function arena(debug = false) {
    const timers = new Map();
    let next = 0;
    const context = {
        window: { __CONDOR_DEBUG__: debug, InterfazJuego: {} },
        performance: { now: () => 1000 },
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
            ponerMarcador: m => { marcador = m; }
        };
    return {\n        iniciar,`);
    vm.createContext(context);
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
