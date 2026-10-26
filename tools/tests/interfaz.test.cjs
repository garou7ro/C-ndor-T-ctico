const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { randomUUID } = require('node:crypto');

// Ejecuta la interfaz completa; únicamente sustituye DOM, motor y transporte.
function interfaz(nativo = false) {
    const elementos = new Map(), mensajes = [];
    const elemento = () => ({ classList: { contains: () => true, add() {}, remove() {}, toggle() {} }, style: { setProperty() {} }, dataset: {}, value: '', textContent: '', innerHTML: '', disabled: false, appendChild() {}, querySelectorAll: () => [], querySelector: () => elemento() });
    const document = { createElement: elemento, getElementById: id => { if (!elementos.has(id)) elementos.set(id, elemento()); return elementos.get(id); }, querySelectorAll: () => [] };
    let volumen, inicio;
    const window = { addEventListener() {}, Motor3D: { actualizarNaveHangar3D() {}, configurarPreferencias: v => { volumen = v; }, iniciarPartida3D: c => { inicio = c; }, sonarEfecto() {} } };
    if (nativo) window.chrome = { webview: { postMessage: s => mensajes.push(JSON.parse(s)), addEventListener() {} } };
    const contexto = vm.createContext({ window, document, crypto: { randomUUID }, localStorage: { getItem: () => null, setItem() {} }, console, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, Date });
    let fuente = fs.readFileSync(path.join(__dirname, '../../CondorTactico/wwwroot/js/interfaz.js'), 'utf8');
    fuente = fuente.replace('    return {\n        inicializarUI:', '    window.auditar = { estado: () => estado, sala: () => salaMultijugador, sesion, procesarPaquetesLobby, crearSala, jugadorLocalSala, comprarItem, articulo, refrescarMenuPrincipal, procesarMensajeNativo, lanzarPartidaMultijugador };\n    return {\n        inicializarUI:');
    vm.runInContext(fuente, contexto);
    return { ui: window.InterfazJuego, a: window.auditar, mensajes, elementos, volumen: () => volumen, inicio: () => inicio };
}

test('cero volumen llega al motor y cambiar avión sincroniza sala e invalida listo', () => {
    const r = interfaz();
    r.a.estado().config.volumenEfectos = 0;
    r.a.refrescarMenuPrincipal();
    assert.equal(r.volumen(), 0);
    r.a.crearSala({ modalidad: 'Multijugador_1v1', esHost: true });
    r.a.jugadorLocalSala().listo = true;
    r.ui.cambiarNaveRapidoHangar();
    assert.equal(r.a.jugadorLocalSala().nave, 'NAVE_F35');
    assert.equal(r.a.jugadorLocalSala().listo, false);
    r.a.lanzarPartidaMultijugador();
    assert.equal(r.inicio().modeloId, r.a.jugadorLocalSala().nave);
});

test('regalo durante compra no envía saldo ni lo incrementa desde JavaScript', () => {
    const r = interfaz(true);
    r.a.sesion.iniciada = true;
    r.a.comprarItem(r.a.articulo('NAVE_F22'));
    r.ui.reclamarRecompensaDiaria();
    r.ui.reclamarRecompensaDiaria();
    assert.equal(r.a.estado().monedas, 600);
    assert.equal(r.mensajes.filter(m => m.accion === 'reclamarRegaloDiario').length, 1);
    assert.equal(r.mensajes.some(m => m.accion === 'guardarEstado'), false);
    const regalo = r.mensajes.find(m => m.accion === 'reclamarRegaloDiario');
    assert.equal(regalo.estado, undefined);
});

test('resultado repetido solo se registra una vez y C# decide economía nativa', () => {
    const r = interfaz(true);
    r.a.sesion.iniciada = true;
    r.ui.lanzarPartida('CampanaCasual', 1);
    const res = { modalidad: 'CampanaCasual', nivelCampana: 1, victoria: true, estrellas: 3, bajas: 0, monedasExtra: 0, disparos: 0, impactos: 0, puntaje: 0, comboMax: 1, tiempoMisionSegundos: 60 };
    r.ui.alTerminarPartida(res);
    r.ui.alTerminarPartida(res);
    const enviados = r.mensajes.filter(m => m.accion === 'registrarResultadoPartida');
    assert.equal(enviados.length, 1);
    assert.match(enviados[0].partidaId, /^[a-f0-9-]{36}$/);
    assert.equal(r.a.estado().monedas, 600);
    assert.equal(r.a.estado().xp, 0);
    assert.equal(r.a.estado().nivelMaxCampana, 1);
    assert.equal(r.mensajes.some(m => m.accion === 'guardarEstado'), false);
});

test('checkpoint se transmite explícitamente y no contamina una partida nueva', () => {
    const r = interfaz();
    r.ui.lanzarPartida('CampanaCasual', 4);
    r.ui.relanzarMisionActual(undefined, { forzarJefe: true });
    assert.equal(r.inicio().forzarJefe, true);
    r.ui.lanzarPartida('CampanaCasual', 1);
    assert.equal(r.inicio().forzarJefe, false);
});


test('solo el anfitrión autenticado puede cambiar mapa e iniciar la sala', () => {
    const r = interfaz();
    r.a.crearSala({ modalidad: 'Multijugador_1v1', esHost: false });
    r.a.procesarPaquetesLobby([{ tipo: 'LOBBY', piloto: 'intruso', esHost: false, objetivo: 'MAPA=8' }, { tipo: 'START', piloto: 'intruso', esHost: false }]);
    assert.equal(r.a.sala().mapa, 1);
    assert.equal(r.inicio(), undefined);
    r.a.procesarPaquetesLobby([{ tipo: 'START', piloto: 'anfitrion', esHost: true, objetivo: 'MAPA=3' }]);
    assert.equal(r.inicio().nivel, 3);
});

test('el MMR cero se conserva al anunciar presencia de sala', () => {
    const r = interfaz(true);
    r.a.estado().competitivo.mmr = 0;
    r.a.crearSala({ modalidad: 'Multijugador_1v1', esHost: true });
    const presencia = r.mensajes.find(m => m.accion === 'presenciaRed');
    assert.equal(presencia.mmr, 0);
});
