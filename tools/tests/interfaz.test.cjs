const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { randomUUID } = require('node:crypto');

// Ejecuta la interfaz completa; únicamente sustituye DOM, motor y transporte.
function interfaz(nativo = false) {
    const elementos = new Map(), mensajes = [], previsualizaciones = [], guardados = [], temporizadores = new Map();
    let siguienteTemporizador = 0, ultimaRestauracion;
    const elemento = () => { const el = { classList: { contains: () => true, add() {}, remove() {}, toggle() {} }, style: { setProperty() {} }, dataset: {}, value: '', textContent: '', innerHTML: '', disabled: false, setAttribute() {}, appendChild() {}, insertAdjacentHTML() {}, contains(nodo) { return nodo === el; }, focus() {}, querySelectorAll: () => [], querySelector: () => elemento() }; let html = ''; Object.defineProperty(el, 'innerHTML', { get: () => html, set: v => { html = v; el.escriturasHTML = (el.escriturasHTML || 0) + 1; } }); return el; };
    const document = { documentElement: elemento(), createElement: elemento, getElementById: id => { if (!elementos.has(id)) elementos.set(id, elemento()); return elementos.get(id); }, querySelectorAll: () => [], querySelector: () => null };
    let volumen, inicio, vistaPrevia, restauraciones = 0;
    const eventos = new Map(), giros = [], zoom = [];
    const window = { TiendaCondor: require('../../CondorTactico/wwwroot/js/tienda-preview.js'), ControlCielo: require('../../CondorTactico/wwwroot/js/control-cielo.js'), addEventListener(tipo, fn) { eventos.set(tipo, [...(eventos.get(tipo) || []), fn]); }, Motor3D: { previsualizarAvionHangar(id, color, personalizacion) { vistaPrevia = id; previsualizaciones.push({ id, color, personalizacion: JSON.parse(JSON.stringify(personalizacion || {})) }); }, restaurarAvionHangar() { restauraciones++; }, rotarAvionHangar(...args) { giros.push(args); }, zoomHangar(delta) { zoom.push(delta); }, reiniciarVistaHangar() {}, actualizarNaveHangar3D(...args) { ultimaRestauracion = args; }, configurarPreferencias: v => { volumen = v; }, iniciarPartida3D: c => { inicio = c; }, sonarEfecto() {} } };
    if (nativo) window.chrome = { webview: { postMessage: s => mensajes.push(JSON.parse(s)), addEventListener() {} } };
    const contexto = vm.createContext({ window, document, crypto: { randomUUID }, localStorage: { getItem: () => null, setItem(k, v) { guardados.push(JSON.parse(v)); } }, console, setTimeout: fn => { const id = ++siguienteTemporizador; temporizadores.set(id, fn); return id; }, clearTimeout(id) { temporizadores.delete(id); }, setInterval: () => 0, clearInterval() {}, Date });
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../../CondorTactico/wwwroot/js/flota.js'), 'utf8'), contexto);
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../../CondorTactico/wwwroot/js/jefes.js'), 'utf8'), contexto);
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../../CondorTactico/wwwroot/js/acabados.js'), 'utf8'), contexto);
    let fuente = fs.readFileSync(path.join(__dirname, '../../CondorTactico/wwwroot/js/interfaz.js'), 'utf8');
    fuente = fuente.replace('    return {\n        empezarPrologo,', '    window.auditar = { tickSala, iniciarSala: estadoInicioSala, estado: () => estado, sala: () => salaMultijugador, sesion, procesarPaquetesLobby, crearSala, jugadorLocalSala, comprarItem, articulo, refrescarMenuPrincipal, procesarMensajeNativo, misionesCampana, abrirVistaArticulo, lanzarPartidaMultijugador, accionProgreso, progresarOperacionesLocal, datosOperaciones, iniciarPartidaComoAnfitrion, presenciaLocal, fichaAvionHtml, galeria: () => galeriaFlota, aplicarPersonalizacionGaleria, verificarNuevosLogros };\n    return {\n        empezarPrologo,');
    vm.runInContext(fuente, contexto);
    return { document, ui: window.InterfazJuego, a: window.auditar, mensajes, elementos, eventos, giros, zoom, previsualizaciones, guardados, temporizadores, ultimaRestauracion: () => ultimaRestauracion, volumen: () => volumen, inicio: () => inicio, vistaPrevia: () => vistaPrevia, restauraciones: () => restauraciones };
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


test('galería muestra un avión no comprado y restaura hangar sin guardar ni cambiar equipo', () => {
    const r = interfaz(true);
    r.a.sesion.iniciada = true;
    const original = JSON.stringify(r.a.estado());
    r.ui.abrirGaleriaFlota('NAVE_J20');
    assert.equal(r.vistaPrevia(), 'NAVE_J20');
    assert.match(r.elementos.get('galeria-disponibilidad').textContent, /1.400|1400|1,400/);
    assert.equal(r.elementos.get('galeria-ficha').textContent, 'Reinterpretación futurista del J‑20');
    r.ui.cerrarGaleriaFlota();
    assert.equal(r.restauraciones(), 1);
    assert.equal(JSON.stringify(r.a.estado()), original);
    assert.equal(r.mensajes.length, 0);
});

test('las ocho aeronaves nuevas conservan sus IDs y precios y las ocho anteriores siguen presentes', () => {
    const r = interfaz();
    const esperados = { NAVE_F15EX: 900, NAVE_F16V: 550, NAVE_FA18E: 750, NAVE_RAFALE: 1050, NAVE_TYPHOON: 1150, NAVE_GRIPEN_E: 650, NAVE_SU57: 1300, NAVE_J20: 1400 };
    Object.entries(esperados).forEach(([id, precio]) => assert.equal(r.a.articulo(id).precio, precio));
    ['NAVE_CONDOR_X', 'NAVE_F35', 'NAVE_F22', 'NAVE_B2', 'NAVE_HALCON', 'NAVE_VIBORA', 'NAVE_TITAN', 'NAVE_VALKIRIA'].forEach(id => assert.ok(r.a.articulo(id)));
});


test('las dieciséis fichas muestran índices arcade basados en perfiles compartidos', () => {
    const r = interfaz();
    const nuevos = ['NAVE_F15EX', 'NAVE_F16V', 'NAVE_FA18E', 'NAVE_RAFALE', 'NAVE_TYPHOON', 'NAVE_GRIPEN_E', 'NAVE_SU57', 'NAVE_J20'];
    for (const id of ['NAVE_CONDOR_X', 'NAVE_F35', 'NAVE_F22', 'NAVE_B2', 'NAVE_HALCON', 'NAVE_VIBORA', 'NAVE_TITAN', 'NAVE_VALKIRIA', ...nuevos]) {
        const html = r.a.fichaAvionHtml(id);
        const valores = [...html.matchAll(/aria-valuenow="([0-9.]+)"/g)].map(m => Number(m[1]));
        assert.equal(valores.length, 4, id);
        assert.ok(valores.every(v => v >= 0 && v <= 10), id);
        assert.match(html, /Índices base del juego/);
    }
    const blindaje = id => Number(r.a.fichaAvionHtml(id).match(/aria-label="Blindaje:[^"]+"[^>]*aria-valuenow="([0-9.]+)"/)[1]);
    assert.ok(blindaje('NAVE_F15EX') > blindaje('NAVE_GRIPEN_E'));
});


test('iniciar una partida cierra la galería antes de entregar el control al motor', () => {
    const r = interfaz(true);
    r.a.sesion.iniciada = true;
    r.ui.abrirGaleriaFlota('NAVE_SU57');
    assert.equal(r.vistaPrevia(), 'NAVE_SU57');
    r.ui.lanzarPartida('CampanaCasual', 1);
    assert.equal(r.restauraciones(), 1);
    assert.equal(r.inicio().modeloId, 'NAVE_CONDOR_X');
    // El estado de galería fue limpiado; un cierre posterior no restaura de nuevo en combate.
    r.ui.cerrarGaleriaFlota();
    assert.equal(r.restauraciones(), 1);
});


test('previsualizar una pintura no comprada no modifica el equipo ni cobra hasta confirmar', () => {
    const r = interfaz(true);
    r.a.sesion.iniciada = true;
    r.a.abrirVistaArticulo(r.a.articulo('SKIN_ORO_IMPERIAL'), 'tienda');
    assert.equal(r.a.estado().skinEquipada, 'SKIN_ESTANDAR');
    assert.equal(r.mensajes.length, 0);
    const aplicar = r.elementos.get('galeria-aplicar-pintura');
    assert.match(aplicar.textContent, /Comprar pintura/);
    aplicar.onclick();
    assert.equal(r.mensajes[0].accion, 'comprarArticulo');
    assert.equal(r.mensajes[0].id, 'SKIN_ORO_IMPERIAL');
    assert.equal(r.a.estado().skinEquipada, 'SKIN_ESTANDAR');
});

test('aplicar una pintura propia desde galería conserva el avión y guarda la apariencia elegida', () => {
    const r = interfaz(true);
    r.a.sesion.iniciada = true;
    r.a.estado().comprados.push('SKIN_ORO_IMPERIAL');
    const nave = r.a.estado().aeronaveEquipada;
    r.a.abrirVistaArticulo(r.a.articulo('SKIN_ORO_IMPERIAL'));
    r.elementos.get('galeria-aplicar-pintura').onclick();
    assert.equal(r.a.estado().aeronaveEquipada, nave);
    assert.equal(r.a.estado().skinEquipada, 'SKIN_ORO_IMPERIAL');
    const guardado = r.mensajes.find(m => m.accion === 'guardarEstado');
    assert.equal(guardado.estado.skinEquipada, 'SKIN_ORO_IMPERIAL');
    assert.equal(guardado.estado.monedas, undefined);
    assert.equal(r.elementos.get('galeria-aplicar-pintura').disabled, true);
});

test('arrastrar y usar la rueda inspecciona la nave sin interceptar pinturas ni seguir al cerrar', () => {
    const r = interfaz();
    r.ui.abrirGaleriaFlota();
    const disparar = (tipo, extra = {}) => {
        const e = { button: 0, pointerId: 1, clientX: 10, clientY: 20, target: { closest: () => null }, preventDefault() {}, ...extra };
        for (const fn of r.eventos.get(tipo) || []) fn(e);
    };
    disparar('pointerdown'); disparar('pointermove', { clientX: 50, clientY: 40 }); disparar('pointerup');
    assert.deepEqual(r.giros, [[.32, -.12]]);
    disparar('wheel', { deltaY: -100 }); assert.deepEqual(r.zoom, [-.3]);
    disparar('wheel', { deltaY: 100, target: { closest: () => ({}) } });
    disparar('pointerdown', { target: { closest: () => ({}) } });
    disparar('pointermove', { clientX: 90 });
    assert.equal(r.giros.length, 1); assert.equal(r.zoom.length, 1);
    r.ui.cerrarGaleriaFlota();
    disparar('pointerdown'); disparar('pointermove', { clientX: 200 });
    disparar('wheel', { deltaY: 100 });
    assert.equal(r.giros.length, 1); assert.equal(r.zoom.length, 1);
});


test('las diez misiones nombran los mismos jefes que el combate', () => {
    const r = interfaz();
    const contexto = vm.createContext({ window: {} });
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../../CondorTactico/wwwroot/js/jefes.js'), 'utf8'), contexto);
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../../CondorTactico/wwwroot/js/acabados.js'), 'utf8'), contexto);
    assert.equal(r.a.misionesCampana.length, 10);
    for (const mision of r.a.misionesCampana) {
        assert.equal(mision.jefe, contexto.window.JefesCondor.encuentro(mision.nivel).nombre);
    }
    assert.equal(r.a.misionesCampana[3].jefe, 'Portador Eclipse');
    assert.equal(r.a.misionesCampana[5].jefe, 'Vigía de la Aurora');
});


test('el taller previsualiza un borrador y restaura la personalización guardada al cerrar', () => {
    const r = interfaz();
    const id = r.a.estado().aeronaveEquipada;
    r.a.estado().personalizaciones[id] = { esquema: 'ESQUEMA_LISO', sticker: 'STICKER_NINGUNO', texto: 'KUNTUR' };
    r.a.abrirVistaArticulo(r.a.articulo('ESQUEMA_VECTOR'));
    assert.equal(r.previsualizaciones.at(-1).personalizacion.esquema, 'ESQUEMA_VECTOR');
    assert.equal(r.ui.obtenerPersonalizacionAvion().esquema, 'ESQUEMA_LISO');
    r.ui.cerrarGaleriaFlota(false);
    assert.equal(r.ultimaRestauracion()[2].texto, 'KUNTUR');
    assert.equal(r.ultimaRestauracion()[2].esquema, 'ESQUEMA_LISO');
    assert.equal(r.guardados.length, 0);
});

test('comprar un esquema no lo equipa ni duplica el cobro; aplicar guarda por avión', () => {
    const r = interfaz(), id = r.a.estado().aeronaveEquipada;
    r.a.estado().logros.push('LOGRO_PRIMERA_COMPRA');
    r.a.abrirVistaArticulo(r.a.articulo('ESQUEMA_VECTOR'));
    r.a.aplicarPersonalizacionGaleria();
    assert.equal(r.ui.obtenerPersonalizacionAvion().esquema, 'ESQUEMA_LISO');
    r.elementos.get('galeria-comprar-esquema').onclick();
    assert.equal(r.a.estado().monedas, 380);
    assert.equal(r.ui.obtenerPersonalizacionAvion().esquema, 'ESQUEMA_LISO');
    r.a.comprarItem(r.a.articulo('ESQUEMA_VECTOR'));
    assert.equal(r.a.estado().monedas, 380);
    r.a.aplicarPersonalizacionGaleria();
    assert.equal(r.ui.obtenerPersonalizacionAvion(id).esquema, 'ESQUEMA_VECTOR');
    assert.equal(r.ui.obtenerPersonalizacionAvion('NAVE_F35').esquema, 'ESQUEMA_LISO');
    assert.equal(r.guardados.at(-1).personalizaciones[id].esquema, 'ESQUEMA_VECTOR');
    r.ui.abrirGaleriaFlota('NAVE_J20');
    r.a.galeria().personalizacion.texto = 'PRESTADO';
    r.a.aplicarPersonalizacionGaleria();
    assert.equal(r.a.estado().personalizaciones.NAVE_J20, undefined);
});

test('el texto se normaliza a 18 caracteres y cerrar cancela la previsualización demorada', () => {
    const r = interfaz(); r.ui.abrirGaleriaFlota();
    const input = r.elementos.get('galeria-texto-fuselaje');
    input.value = '  Ｃóndor 🚀 <script> 123456789012345'; input.oninput();
    assert.equal(r.a.galeria().personalizacion.texto, 'Cóndor script 1234');
    assert.equal(r.elementos.get('galeria-texto-cuenta').textContent, '18 / 18');
    const ultimoTimer = Math.max(...r.temporizadores.keys());
    const callback = r.temporizadores.get(ultimoTimer), cantidad = r.previsualizaciones.length;
    for (const code of ['ArrowLeft', 'Escape', 'Enter']) for (const fn of r.eventos.get('keydown')) fn({ code, target: { closest: () => input }, preventDefault() { assert.fail('No interceptar la edición'); } });
    assert.equal(r.giros.length, 0);
    r.ui.cerrarGaleriaFlota(false);
    assert.equal(r.temporizadores.has(ultimoTimer), false);
    callback();
    assert.equal(r.previsualizaciones.length, cantidad);
    assert.equal(r.guardados.length, 0);
});

test('la aplicación nativa espera al perfil, impide doble envío y nunca transmite saldo', () => {
    const r = interfaz(true); r.a.sesion.iniciada = true;
    r.a.estado().comprados.push('ESQUEMA_VECTOR');
    r.a.abrirVistaArticulo(r.a.articulo('ESQUEMA_VECTOR'));
    r.a.galeria().personalizacion.texto = 'INTI 01';
    r.a.aplicarPersonalizacionGaleria(); r.a.aplicarPersonalizacionGaleria();
    const comandos = r.mensajes.filter(m => m.accion === 'guardarPersonalizacion');
    assert.deepEqual(comandos, [{ accion: 'guardarPersonalizacion', nave: 'NAVE_CONDOR_X', esquema: 'ESQUEMA_VECTOR', sticker: 'STICKER_NINGUNO', texto: 'INTI 01' }]);
    assert.equal(r.ui.obtenerPersonalizacionAvion().esquema, 'ESQUEMA_LISO');
    const perfil = JSON.parse(JSON.stringify(r.a.estado()));
    perfil.personalizaciones.NAVE_CONDOR_X = { esquema: 'ESQUEMA_VECTOR', sticker: 'STICKER_NINGUNO', texto: 'INTI 01' };
    r.a.procesarMensajeNativo({ tipo: 'resultadoAccionPerfil', accion: 'guardarPersonalizacion', ok: true, perfil });
    assert.equal(r.ui.obtenerPersonalizacionAvion().texto, 'INTI 01');
    assert.equal(r.elementos.get('galeria-aplicar-personalizacion').disabled, true);
});

test('probar en vuelo lleva pintura y acabado del borrador sin modificar equipo ni progreso', () => {
    const r = interfaz();
    r.a.abrirVistaArticulo(r.a.articulo('SKIN_AMATISTA'));
    r.a.galeria().personalizacion = { esquema: 'ESQUEMA_AURORA', sticker: 'STICKER_INTI', texto: 'ENSAYO' };
    const original = JSON.stringify(r.a.estado());
    r.elementos.get('galeria-probar').onclick();
    assert.equal(r.inicio().colorSkin, r.a.articulo('SKIN_AMATISTA').color);
    assert.equal(r.inicio().personalizacion.esquema, 'ESQUEMA_AURORA');
    assert.equal(r.inicio().personalizacion.texto, 'ENSAYO');
    assert.equal(r.inicio().practicaAvion, true);
    assert.equal(JSON.stringify(r.a.estado()), original);
    assert.equal(r.guardados.length, 0);
});

test('APPEARANCE conserva la personalización en presencia, lobby y configuración de combate', () => {
    const r = interfaz(); r.a.crearSala({ modalidad: 'Multijugador_1v1', esHost: true });
    r.a.estado().personalizaciones.NAVE_CONDOR_X = { esquema: 'ESQUEMA_LISO', sticker: 'STICKER_NINGUNO', texto: 'LOCAL' };
    assert.equal(r.a.presenciaLocal().personalizacion.texto, 'LOCAL');
    const remoto = { tipo: 'LOBBY', piloto: 'Rival', nave: 'NAVE_F35', color: 123, equipo: 2 };
    r.a.procesarPaquetesLobby([remoto, { ...remoto, tipo: 'APPEARANCE', contenido: JSON.stringify({ esquema: 'ESQUEMA_VECTOR', sticker: 'STICKER_CONDOR', texto: 'RIVAL' }) }, remoto]);
    assert.equal(r.ui.obtenerJugadoresSala().find(j => j.nombre === 'Rival').personalizacion.texto, 'RIVAL');
    r.a.lanzarPartidaMultijugador();
    assert.equal(r.inicio().multijugador.pilotos.Rival.personalizacion.esquema, 'ESQUEMA_VECTOR');
});

test('APPEARANCE antes de JOIN conserva el acabado y su caché se limita a la sala', () => {
    const r = interfaz(); r.a.crearSala({ modalidad: 'Multijugador_1v1', esHost: true });
    const remoto = { piloto: 'Rival', nave: 'NAVE_F35', color: 0, equipo: 2 };
    const acabado = { esquema: 'ESQUEMA_VECTOR', sticker: 'STICKER_RAYO', texto: 'LLEGANDO' };
    r.a.procesarPaquetesLobby([{ ...remoto, tipo: 'APPEARANCE', contenido: JSON.stringify(acabado) }]);
    assert.equal(r.ui.obtenerJugadoresSala().length, 1, 'un acabado aislado no ocupa una plaza');
    r.a.procesarPaquetesLobby([{ ...remoto, tipo: 'JOIN' }, { ...remoto, tipo: 'LOBBY' }]);
    const rival = r.ui.obtenerJugadoresSala().find(j => j.nombre === 'Rival');
    assert.equal(rival.personalizacion.texto, 'LLEGANDO');assert.equal(rival.color, 0);
    for (let i=0;i<32;i++) r.a.procesarPaquetesLobby([{ ...remoto, piloto:'Pendiente '+i, tipo:'APPEARANCE',contenido:JSON.stringify(acabado) }]);
    assert.equal(r.a.sala().acabadosPendientes.size,16);
    r.a.crearSala({ modalidad: 'Multijugador_1v1', esHost: true });
    assert.equal(r.a.sala().acabadosPendientes.size,0);
});


test('los acabados iniciales gratuitos no conceden el logro ni monedas de una compra', () => {
    const r = interfaz(), saldo = r.a.estado().monedas;
    r.a.verificarNuevosLogros();
    assert.equal(r.a.estado().logros.includes('LOGRO_PRIMERA_COMPRA'), false);
    assert.equal(r.a.estado().monedas, saldo);
    r.a.comprarItem(r.a.articulo('STICKER_RAYO'));
    assert.equal(r.a.estado().logros.includes('LOGRO_PRIMERA_COMPRA'), true);
    assert.equal(r.a.estado().monedas, saldo - 160 + 150);
});

test('Control del cielo impone práctica y no envía premios nativos aunque se omita la opción',()=>{
    const r=interfaz(true);r.a.sesion.iniciada=true;
    r.ui.lanzarPartida('ControlDelCielo',1,{modeloId:'NAVE_B2',poder:'PODER_ESCUDO'});
    assert.equal(r.inicio().practicaAvion,true);
    r.ui.alTerminarPartida({modalidad:'ControlDelCielo',nivelCampana:1,victoria:true,estrellas:0,bajas:5,monedasExtra:999,disparos:10,impactos:5,puntaje:1000,comboMax:1,tiempoMisionSegundos:360,controlCielo:{mapa:'Kuntur',segundosZona:20,autoridad:'Servidor local'}});
    assert.equal(r.mensajes.filter(m=>m.accion==='registrarResultadoPartida').length,0);
    assert.equal(r.a.estado().monedas,600);assert.equal(r.a.estado().xp,0);
});

test('poderes y mejoras de tienda se previsualizan sobre el avión equipado sin comprar ni modificar niveles',()=>{
 const r=interfaz(true);r.a.sesion.iniciada=true;r.a.estado().aeronaveEquipada='NAVE_F35';r.a.estado().monedas=0;
 for(const id of ['PODER_EMP','PODER_ESCUDO','PODER_OVERDRIVE','PODER_TERMOBARICO','PODER_LANZA','PODER_SALTO','PODER_ENJAMBRE','PODER_SINGULARIDAD','MEJORA_BLINDAJE','MEJORA_ESCUDO','MEJORA_MOTOR','MEJORA_CANON','MEJORA_ECONOMIA']){
  r.a.abrirVistaArticulo(r.a.articulo(id),'tienda');assert.equal(r.a.galeria().id,'NAVE_F35');assert.equal(r.a.galeria().articuloEfecto,id);assert.equal(r.previsualizaciones.at(-1).id,'NAVE_F35');assert.equal(r.mensajes.filter(m=>m.accion==='comprarArticulo'||m.accion==='comprarMejora').length,0);
 }
 assert.equal(r.a.estado().monedas,0);assert.equal(r.a.estado().poderEquipado,'PODER_EMP');
});

test('acceso visible, un envío por solicitud y recuperación tras contraseña incorrecta',()=>{
 const r=interfaz(true);r.a.sesion.iniciada=true;r.ui.abrirMiCuenta();
 assert(r.elementos.get('modal-cuerpo').innerHTML.includes('<h2>Iniciar sesión</h2>'));
 r.document.getElementById('cta-usuario').value='piloto_existente';r.document.getElementById('cta-contrasena').value='contraseña de prueba';r.document.getElementById('cta-recordar').checked=true;
 r.document.getElementById('cta-enviar').onclick();r.document.getElementById('cta-enviar').onclick();assert.equal(r.mensajes.filter(m=>m.accion==='iniciarSesion').length,1);assert(r.document.getElementById('cta-enviar').disabled);
 r.a.procesarMensajeNativo({tipo:'resultadoCuenta',ok:false,campo:'contrasena',mensaje:'Contraseña incorrecta'});assert.equal(r.document.getElementById('cta-enviar').disabled,false);
});

test('un fallo de escritura permite volver a intentar la compra desde su vista previa',t=>{
 const r=interfaz(true);r.a.sesion.iniciada=true;r.a.abrirVistaArticulo(r.a.articulo('PODER_ESCUDO'),'tienda');r.elementos.get('galeria-equipar').onclick();assert(r.elementos.get('galeria-equipar').disabled);
 t.mock.method(console,'error',()=>{});r.a.procesarMensajeNativo({tipo:'errorBaseDatos',mensaje:'Escritura no disponible'});
 assert.equal(r.elementos.get('galeria-equipar').disabled,false);assert.equal(r.a.estado().monedas,600);assert.equal(r.a.estado().comprados.includes('PODER_ESCUDO'),false);
});

test('la sala incompleta activa pilotos IA sola tras la espera y respeta el mínimo de cada modalidad', () => {
    for (const [modalidad, total] of [['Multijugador_1v1', 2], ['Multijugador_Deathmatch', 2], ['Multijugador_2v2', 4], ['Multijugador_Cooperativo', 2]]) {
        const r = interfaz();
        r.a.crearSala({ modalidad, esHost: true });
        r.a.tickSala();
        assert.equal(r.a.sala().jugadores.length, 1);
        assert.match(r.a.iniciarSala().motivo, /IA en/);
        r.a.sala().esperaSuplencia -= 10001;
        r.a.tickSala();
        assert.equal(r.a.sala().jugadores.filter(j => j.esBot).length, total - 1, modalidad);
        r.a.jugadorLocalSala().listo = true;
        assert.equal(r.a.iniciarSala().ok, true, modalidad);
    }
});

test('la IA no suple si el piloto es invitado o ya hay otro humano', () => {
    const invitado = interfaz();
    invitado.a.crearSala({ modalidad: 'Multijugador_1v1', esHost: false });
    invitado.a.sala().esperaSuplencia = Date.now() - 20000;
    invitado.a.tickSala();
    assert.equal(invitado.a.sala().jugadores.some(j => j.esBot), false);
    const anfitrion = interfaz();
    anfitrion.a.crearSala({ modalidad: 'Multijugador_2v2', esHost: true });
    anfitrion.a.sala().jugadores.push({ nombre: 'Rival', equipo: 2, esLocal: false, esBot: false, listo: true, visto: Date.now() });
    anfitrion.a.sala().esperaSuplencia = Date.now() - 20000;
    anfitrion.a.tickSala();
    assert.equal(anfitrion.a.sala().jugadores.some(j => j.esBot), false);
});
