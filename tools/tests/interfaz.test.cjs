const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { randomUUID } = require('node:crypto');

// Ejecuta la interfaz completa; únicamente sustituye DOM, motor y transporte.
function interfaz(nativo = false) {
    const elementos = new Map(), mensajes = [];
    const elemento = () => { const el = { classList: { contains: () => true, add() {}, remove() {}, toggle() {} }, style: { setProperty() {} }, dataset: {}, value: '', textContent: '', innerHTML: '', disabled: false, appendChild() {}, insertAdjacentHTML() {}, focus() {}, querySelectorAll: () => [], querySelector: () => elemento() }; let html = ''; Object.defineProperty(el, 'innerHTML', { get: () => html, set: v => { html = v; el.escriturasHTML = (el.escriturasHTML || 0) + 1; } }); return el; };
    const document = { createElement: elemento, getElementById: id => { if (!elementos.has(id)) elementos.set(id, elemento()); return elementos.get(id); }, querySelectorAll: () => [] };
    let volumen, inicio;
    const window = { addEventListener() {}, Motor3D: { actualizarNaveHangar3D() {}, configurarPreferencias: v => { volumen = v; }, iniciarPartida3D: c => { inicio = c; }, sonarEfecto() {} } };
    if (nativo) window.chrome = { webview: { postMessage: s => mensajes.push(JSON.parse(s)), addEventListener() {} } };
    const contexto = vm.createContext({ window, document, crypto: { randomUUID }, localStorage: { getItem: () => null, setItem() {} }, console, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, Date });
    let fuente = fs.readFileSync(path.join(__dirname, '../../CondorTactico/wwwroot/js/interfaz.js'), 'utf8');
    fuente = fuente.replace('    return {\n        empezarPrologo,', '    window.auditar = { estado: () => estado, sala: () => salaMultijugador, sesion, procesarPaquetesLobby, crearSala, jugadorLocalSala, comprarItem, articulo, refrescarMenuPrincipal, procesarMensajeNativo, lanzarPartidaMultijugador, accionProgreso, progresarOperacionesLocal, datosOperaciones, iniciarPartidaComoAnfitrion, presenciaLocal };\n    return {\n        empezarPrologo,');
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


test('guardar y aplicar uno de tres equipos restaura selección sin comprar artículos', () => {
    const r = interfaz();
    r.a.accionProgreso('guardarLoadout', { slot: 1, nombre: 'Mi flota', nave: 'NAVE_CONDOR_X', skin: 'SKIN_ESTANDAR', poder: 'PODER_EMP' });
    r.ui.cambiarNaveRapidoHangar();
    assert.equal(r.a.estado().aeronaveEquipada, 'NAVE_F35');
    r.a.accionProgreso('equiparLoadout', { slot: 1 });
    assert.equal(r.a.estado().aeronaveEquipada, 'NAVE_CONDOR_X');
    assert.equal(r.a.estado().monedas, 600);
});

test('la práctica de un avión prestado no concede progreso ni modifica equipo guardado', () => {
    const r = interfaz();
    r.ui.lanzarPartida('TutorialInteractivo', 1, { modeloId: 'NAVE_VALKIRIA', practicaAvion: true, entrenamiento: { objetivos: 'moviles', cantidad: 4 } });
    assert.equal(r.inicio().modeloId, 'NAVE_VALKIRIA');
    assert.equal(r.inicio().entrenamiento.cantidad, 4);
    const res = { modalidad: 'TutorialInteractivo', nivelCampana: 1, victoria: true, estrellas: 3, bajas: 8, monedasExtra: 80, disparos: 20, impactos: 20, puntaje: 800, comboMax: 8, tiempoMisionSegundos: 60 };
    r.ui.alTerminarPartida(res);
    assert.equal(r.a.estado().aeronaveEquipada, 'NAVE_CONDOR_X');
    assert.equal(r.a.estado().monedas, 600);
    assert.equal(r.a.estado().xp, 0);
    assert.equal(r.a.estado().partidas, 0);
});

test('los contratos avanzan solo si están elegidos y recompensa una sola vez al completar', () => {
    const r = interfaz();
    r.a.accionProgreso('elegirContrato', { id: 'CONTRATO_PRECISION' });
    const res = { nivelCampana: 1, disparos: 10, impactos: 5, tiempoMisionSegundos: 60, victoria: true, metricas: {} };
    r.a.progresarOperacionesLocal(res);
    assert.equal(r.a.estado().monedas, 600);
    r.a.progresarOperacionesLocal(res);
    assert.equal(r.a.estado().monedas, 850);
    r.a.progresarOperacionesLocal(res);
    assert.equal(r.a.estado().monedas, 850);
});

test('expedición obliga a elegir entre etapas y finaliza después de tres victorias', () => {
    const r = interfaz();
    r.a.accionProgreso('iniciarExpedicion');
    const id = r.a.estado().expedicion.id;
    const res = { expedicionId: id, nivelCampana: 1, disparos: 0, impactos: 0, tiempoMisionSegundos: 20, victoria: true, metricas: {} };
    r.a.progresarOperacionesLocal(res);
    assert.equal(r.a.estado().expedicion.etapa, 1);
    assert.equal(r.a.estado().expedicion.pendienteEleccion, true);
    r.a.accionProgreso('elegirVentajaExpedicion', { opcion: 'reparar' });
    assert.equal(r.inicio().expedicion.ventaja, 'reparar');
    r.a.progresarOperacionesLocal(res);
    r.a.accionProgreso('elegirVentajaExpedicion', { opcion: 'riesgo' });
    r.a.progresarOperacionesLocal(res);
    assert.equal(r.a.estado().expedicion.activa, false);
    assert.equal(r.a.estado().monedas, 1100);
});

test('publicar clasificación espera al servicio y usa consentimientos de la misma ronda', () => {
    const r = interfaz(true);
    r.a.sesion.iniciada = true;
    r.a.estado().invitado = false;
    r.a.estado().red.proximaPartidaId = 'sesion:1';
    r.a.crearSala({ modalidad: 'Multijugador_1v1', esHost: true });
    r.a.sala().jugadores[0].listo = true;
    r.a.sala().jugadores.push({ nombre: 'Rival', nave: 'NAVE_F35', equipo: 2, esLocal: false, esBot: false, listo: true, playerId: 'rival-id', consentimiento: 'rival-token', rondaClasificacion: 'sesion:1' });
    r.a.procesarMensajeNativo({ tipo: 'clasificacion', accion: 'clasificacionEstado', ok: true, configurado: true, puedePublicar: true, sesion: { id: 'propio-id' } });
    r.a.procesarMensajeNativo({ tipo: 'clasificacion', accion: 'clasificacionConsentir', ok: true, datos: { playerId: 'propio-id', consentimiento: 'propio-token', rondaId: 'sesion:1' } });
    r.a.sala().publicarClasificacion = true;
    r.a.iniciarPartidaComoAnfitrion();
    assert.equal(r.mensajes.some(m => m.accion === 'iniciarCombateMultijugador'), false);
    const peticion = r.mensajes.find(m => m.accion === 'clasificacionIniciarRonda');
    assert.equal(peticion.rondaId, 'sesion:1');
    assert.equal(peticion.pilotos.length, 2);
    r.a.procesarMensajeNativo({ tipo: 'clasificacion', accion: 'clasificacionIniciarRonda', ok: true });
    assert.equal(r.mensajes.filter(m => m.accion === 'iniciarCombateMultijugador').length, 1);
});

test('cambiar plantilla mientras se autoriza una ronda evita un START publicado con datos viejos', () => {
    const r = interfaz(true);
    r.a.sesion.iniciada = true; r.a.estado().invitado = false; r.a.estado().red.proximaPartidaId = 'sesion:1';
    r.a.crearSala({ modalidad: 'Multijugador_1v1', esHost: true });
    r.a.sala().jugadores[0].listo = true;
    r.a.sala().jugadores.push({ nombre: 'Rival', nave: 'NAVE_F35', color: 255, equipo: 2, esLocal: false, esBot: false, listo: true, playerId: 'rival-id', consentimiento: 'rival-token', rondaClasificacion: 'sesion:1' });
    r.a.procesarMensajeNativo({ tipo: 'clasificacion', accion: 'clasificacionConsentir', ok: true, datos: { playerId: 'propio-id', consentimiento: 'propio-token', rondaId: 'sesion:1' } });
    r.a.sala().publicarClasificacion = true; r.a.iniciarPartidaComoAnfitrion();
    r.a.sala().jugadores[1].playerId = 'otro-id';
    r.a.procesarMensajeNativo({ tipo: 'clasificacion', accion: 'clasificacionIniciarRonda', ok: true });
    assert.equal(r.mensajes.some(m => m.accion === 'iniciarCombateMultijugador'), false);
});


test('una respuesta tardía de omitir prólogo no reemplaza el nombre de equipo ni bloquea guardarlo', () => {
    const r = interfaz(true);
    r.a.sesion.iniciada = true;
    r.a.accionProgreso('omitirPrologo');
    r.ui.abrirOperaciones('loadouts');
    const entrada = r.elementos.get('loadout-nombre-1');
    entrada.isConnected = true;
    entrada.value = 'Escuadrón Titicaca';
    entrada.oninput();
    const cuerpo = r.elementos.get('modal-cuerpo');
    const escrituras = cuerpo.escriturasHTML;
    r.a.procesarMensajeNativo({ tipo: 'resultadoAccionPerfil', accion: 'omitirPrologo', ok: true, perfil: { prologoCompletado: true, loadouts: [] } });
    assert.equal(cuerpo.escriturasHTML, escrituras, 'omitir no vuelve a dibujar un formulario distinto');
    assert.equal(entrada.value, 'Escuadrón Titicaca');
    r.a.accionProgreso('guardarLoadout', { slot: 1, nombre: entrada.value, nave: 'NAVE_CONDOR_X', skin: 'SKIN_ESTANDAR', poder: 'PODER_EMP' });
    assert.equal(r.mensajes.find(m => m.accion === 'guardarLoadout').nombre, 'Escuadrón Titicaca');
    entrada.value = 'Escuadrón Nuevo'; entrada.oninput();
    r.a.procesarMensajeNativo({ tipo: 'resultadoAccionPerfil', accion: 'guardarLoadout', ok: true, perfil: { loadouts: [{ slot: 1, nombre: 'Escuadrón Titicaca', nave: 'NAVE_CONDOR_X', skin: 'SKIN_ESTANDAR', poder: 'PODER_EMP' }] } });
    assert(cuerpo.innerHTML.includes('value="Escuadrón Nuevo"'), 'la confirmación conserva los cambios escritos después del envío');
});

test('omitir prólogo pendiente permite guardar un equipo sin perder el segundo comando', () => {
    const r = interfaz(true); r.a.sesion.iniciada = true;
    r.a.accionProgreso('omitirPrologo');
    r.a.accionProgreso('guardarLoadout', { slot: 1, nombre: 'Escuadrón Titicaca', nave: 'NAVE_CONDOR_X', skin: 'SKIN_ESTANDAR', poder: 'PODER_EMP' });
    assert.deepEqual(r.mensajes.map(m => m.accion), ['omitirPrologo', 'guardarLoadout']);
});
