const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { randomUUID } = require('node:crypto');

function tutorial({ nativo = true, almacenamiento = new Map() } = {}) {
    const elementos = new Map(), mensajes = [], inicios = [], listeners = new Map();
    let retornoMenu = 0;
    function elemento(id = '') {
        const clases = new Set();
        const el = {
            id, className: '', hidden: false, disabled: false, dataset: {}, value: '', textContent: '', innerHTML: '',
            classList: { contains: c => clases.has(c), add: (...cs) => cs.forEach(c => clases.add(c)), remove: (...cs) => cs.forEach(c => clases.delete(c)), toggle(c, activo) { const poner = activo ?? !clases.has(c); if (poner) clases.add(c); else clases.delete(c); return poner; } },
            style: { setProperty() {} }, setAttribute() {}, appendChild(hijo) { if (hijo.id) elementos.set(hijo.id, hijo); },
            insertAdjacentHTML() {}, contains(nodo) { return nodo === el; }, focus() { document.activeElement = el; }, querySelectorAll: () => [], querySelector: () => elemento()
        };
        return el;
    }
    const document = {
        documentElement: elemento(), activeElement: null, createElement: () => elemento(), querySelectorAll: () => [], querySelector: () => null,
        getElementById(id) { if (id === 'btn-omitir-tutorial') return elementos.get(id) || null; if (!elementos.has(id)) elementos.set(id, elemento(id)); return elementos.get(id); }
    };
    document.getElementById('hud-combate').classList.add('oculta');
    document.getElementById('overlay-resultado').classList.add('oculta');
    document.getElementById('contenedor-modal').classList.add('oculta');
    const window = {
        addEventListener(tipo, fn) { listeners.set(tipo, [...(listeners.get(tipo) || []), fn]); },
        Motor3D: { actualizarNaveHangar3D() {}, configurarPreferencias() {}, iniciarPartida3D(c) { inicios.push(c); }, activarModoHangar() { retornoMenu++; }, sonarEfecto() {} }
    };
    if (nativo) window.chrome = { webview: { postMessage: s => mensajes.push(JSON.parse(s)), addEventListener() {} } };
    const contexto = vm.createContext({ window, document, crypto: { randomUUID }, localStorage: { getItem: k => almacenamiento.get(k) || null, setItem: (k, v) => almacenamiento.set(k, v) }, console, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, Date });
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../../CondorTactico/wwwroot/js/flota.js'), 'utf8'), contexto);
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../../CondorTactico/wwwroot/js/acabados.js'), 'utf8'), contexto);
    let codigo = fs.readFileSync(path.join(__dirname, '../../CondorTactico/wwwroot/js/interfaz.js'), 'utf8');
    codigo = codigo.replace('    return {\n        empezarPrologo,', '    window.auditoriaTutorial = { sesion, estado: () => estado, procesarMensajeNativo, puedeIniciarPrologoAutomatico, aplicarPerfil };\n    return {\n        empezarPrologo,');
    vm.runInContext(codigo, contexto);
    const ui = window.InterfazJuego, auditoria = window.auditoriaTutorial;
    function sesion(invitado, extra = {}, elegir = true) { auditoria.procesarMensajeNativo({ tipo: 'estadoSesion', sesion: 'iniciada', perfil: { invitado, prologoCompletado: false, nombrePiloto: invitado ? 'Invitado' : 'Registrado', nombreConfirmado: true, ...extra } }); if(invitado&&elegir)ui.jugarComoInvitado(); }
    return { ui, auditoria, sesion, elementos, mensajes, inicios, almacenamiento, retornoMenu: () => retornoMenu, document, listeners };
}

test('una sesión nativa pendiente no dispara el tutorial antes de restaurar la cuenta', () => {
    const r = tutorial();
    r.ui.comprobarPrimerInicio(); r.ui.empezarPrologo(); r.ui.continuarVuelo();
    assert.equal(r.inicios.length, 0);
    r.sesion(false);
    r.ui.comprobarPrimerInicio(); r.ui.continuarVuelo();
    assert.equal(r.inicios.length, 0, 'una cuenta sin prologoCompletado no recibe tutorial automático');
    assert.equal(r.auditoria.sesion.cuentaRegistrada, true);
});

test('restauración y login de cuentas nunca fuerzan prólogo, incluso sin marca de completado', () => {
    for (const perfil of [{ invitado: false }, {}]) {
        const r = tutorial();
        r.auditoria.procesarMensajeNativo({ tipo: 'estadoSesion', sesion: 'iniciada', perfil: { nombrePiloto: 'Registrado', ...perfil } });
        r.ui.empezarPrologo(); r.ui.comprobarPrimerInicio(); r.ui.continuarVuelo();
        assert.equal(r.inicios.length, 0);
    }
});

test('el invitado puede saltar desde el primer fotograma y la omisión no concede premios', () => {
    const r = tutorial(); r.sesion(true);
    assert.equal(r.inicios.length, 1);
    const boton = r.elementos.get('btn-omitir-tutorial');
    assert.ok(boton && !boton.hidden);
    assert.equal(boton.type, 'button'); assert.equal(boton.tabIndex, 0);
    boton.focus(); assert.equal(r.document.activeElement, boton);
    boton.onclick();
    assert.equal(r.retornoMenu(), 1);
    assert.equal(r.elementos.get('hud-combate').classList.contains('oculta'), true);
    assert.equal(boton.hidden, true);
    assert.equal(r.auditoria.estado().prologoCompletado, true);
    assert.equal(r.auditoria.estado().monedas, 600);
    assert.equal(r.auditoria.estado().partidas, 0);
    assert.equal(r.mensajes.filter(m => m.accion === 'omitirPrologo').length, 1);
    assert.equal(r.mensajes.some(m => m.accion === 'registrarResultadoPartida'), false);
    r.ui.alTerminarPartida({ modalidad: 'TutorialInteractivo', victoria: true });
    assert.equal(r.mensajes.some(m => m.accion === 'registrarResultadoPartida'), false, 'un callback tardío no premia un tutorial omitido');
    r.ui.comprobarPrimerInicio(); r.ui.empezarPrologo();
    assert.equal(r.inicios.length, 1, 'la comprobación de arranque pendiente no reabre el prólogo');
});

test('una cuenta autenticada llegada mientras se iniciaba el prólogo vuelve al menú', () => {
    const r = tutorial(); r.sesion(true);
    assert.equal(r.inicios.length, 1);
    r.sesion(false);
    assert.equal(r.retornoMenu(), 1);
    assert.equal(r.elementos.get('btn-omitir-tutorial').hidden, true);
    r.ui.comprobarPrimerInicio(); r.ui.continuarVuelo();
    assert.equal(r.inicios.length, 1);
});

test('omisión confirmada persiste en la siguiente restauración nativa del invitado', () => {
    const r = tutorial(); r.sesion(true); r.elementos.get('btn-omitir-tutorial').onclick();
    r.auditoria.procesarMensajeNativo({ tipo: 'resultadoAccionPerfil', accion: 'omitirPrologo', ok: true, perfil: { invitado: true, prologoCompletado: true } });
    const nueva = tutorial(); nueva.sesion(true, { prologoCompletado: r.auditoria.estado().prologoCompletado });
    nueva.ui.comprobarPrimerInicio(); nueva.ui.continuarVuelo();
    assert.equal(nueva.inicios.length, 0);
});

test('tutorial manual autenticado se puede saltar y la práctica prestada conserva sus controles', () => {
    const r = tutorial(); r.sesion(false);
    r.ui.lanzarPartida('TutorialInteractivo', 1);
    const boton = r.elementos.get('btn-omitir-tutorial');
    assert.equal(boton.hidden, false);
    boton.onclick();
    r.ui.lanzarPartida('TutorialInteractivo', 1, { practicaAvion: true, entrenamiento: { cantidad: 4 } });
    assert.equal(boton.hidden, true, 'no convertir finalizar práctica en omitir tutorial');
    assert.equal(r.inicios.at(-1).practicaAvion, true);
});

test('la omisión local queda guardada y Escape sigue reservado a pausa del motor', () => {
    const almacenamiento = new Map();
    const r = tutorial({ nativo: false, almacenamiento }); r.ui.inicializarUI(); r.ui.comprobarPrimerInicio();r.ui.jugarComoInvitado();
    r.elementos.get('btn-omitir-tutorial').onclick();
    const guardado = JSON.parse(almacenamiento.get('condor_tactico_3d_estado'));
    assert.equal(guardado.prologoCompletado, true);
    const nueva = tutorial({ nativo: false, almacenamiento }); nueva.ui.inicializarUI(); nueva.ui.comprobarPrimerInicio();
    assert.equal(nueva.inicios.length, 0);
    const manual = tutorial(); manual.sesion(false); manual.ui.lanzarPartida('TutorialInteractivo', 1);
    for (const escucha of manual.listeners.get('keydown') || []) escucha({ code: 'Escape', preventDefault() {}, stopImmediatePropagation() {} });
    assert.equal(manual.retornoMenu(), 0, 'la interfaz no consume Escape para abandonar');
    assert.equal(manual.mensajes.some(m => m.accion === 'omitirPrologo'), false);
});

test('elegir invitado precede al tutorial y no obliga a escribir un nombre',()=>{
 const r=tutorial();r.sesion(true,{nombrePiloto:'Cóndor-A41F9B20'},false);r.ui.comprobarPrimerInicio();assert.equal(r.inicios.length,0);assert.equal(r.elementos.get('inicio-nombre'),undefined);
 // El nombre forma parte del selector, sin campo obligatorio de registro.
 assert(r.elementos.get('modal-cuerpo').innerHTML.includes('Cóndor-A41F9B20'));r.ui.jugarComoInvitado();assert.equal(r.inicios.length,1);assert.equal(r.auditoria.estado().nombrePiloto,'Cóndor-A41F9B20');
});

test('restauración pendiente no se convierte en invitado y una cuenta recordada cierra el selector',()=>{
 const r=tutorial();r.ui.jugarComoInvitado();assert.equal(r.mensajes.filter(m=>m.accion==='iniciarInvitado').length,0);r.ui.abrirModal('bienvenida');r.sesion(false);assert.equal(r.elementos.get('contenedor-modal').classList.contains('oculta'),true);assert.equal(r.inicios.length,0);
});
