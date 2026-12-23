// Entrada compartida por ambos motores; los eventos físicos se traducen una sola vez.
window.EntradaJuego = (function () {
    'use strict';
    const BASE = Object.freeze({
        arriba: ['KeyW', 'ArrowUp'], abajo: ['KeyS', 'ArrowDown'], izquierda: ['KeyA', 'ArrowLeft'], derecha: ['KeyD', 'ArrowRight'],
        disparar: ['Space', 'Enter'], tonel: ['KeyF'], poder: ['KeyR'], pausa: ['Escape', 'KeyP'],
        turbo: ['ShiftLeft', 'ShiftRight'], frenar: ['ControlLeft', 'ControlRight'], alabeoIzq: ['KeyQ'], alabeoDer: ['KeyE'],
        marcador: ['Tab'], objetivo: ['KeyT'], ping: ['KeyG'], ayuda: ['KeyH'], retirada: ['KeyB'], rescatar: ['KeyV'],
        misil: ['KeyX'], bengalas: ['KeyC'], camara: ['KeyZ']
    });
    const BOTONES = Object.freeze({ disparar: [0, 7], tonel: [2, 4], poder: [1, 5], pausa: [9], turbo: [3], frenar: [6], marcador: [8], objetivo: [10], ping: [12], ayuda: [13], retirada: [14], rescatar: [15], misil: [11, 12], bengalas: [13], camara: [15] });
    const pulsadas = new Set();
    let opciones = {}, perfil = 'clasico';
    const clamp = (n, a, b, def) => Number.isFinite(Number(n)) ? Math.max(a, Math.min(b, Number(n))) : def;
    function defaults() {
        return Object.assign({}, BASE, perfil === 'clasico' ? { poder: ['KeyQ', 'KeyE', 'KeyR'], tonel: ['ShiftLeft', 'ShiftRight', 'KeyF'], alabeoIzq: [], alabeoDer: [] } : {});
    }
    function normalizarMapa(mapa, mando = false) {
        const result = {};
        if (!mapa || typeof mapa !== 'object' || Array.isArray(mapa)) return result;
        for (const accion of Object.keys(BASE)) {
            if (!Object.prototype.hasOwnProperty.call(mapa, accion)) continue;
            const values = Array.isArray(mapa[accion]) ? mapa[accion] : [mapa[accion]];
            const valid = [...new Set(values.filter(v => mando ? Number.isInteger(v) && v >= 0 && v < 32 : typeof v === 'string' && /^(?:Key[A-Z]|Digit[0-9]|Arrow(?:Up|Down|Left|Right)|Shift(?:Left|Right)|Control(?:Left|Right)|Alt(?:Left|Right)|Space|Enter|Escape|Tab|Backspace|BracketLeft|BracketRight|Comma|Period|Slash|Semicolon|Quote|Minus|Equal)$/.test(v)))];
            if (valid.length) result[accion] = valid.slice(0, 4);
        }
        return result;
    }
    function configurar(config = {}) {
        const anterior = JSON.stringify(opciones);
        opciones = {
            mapaTeclas: normalizarMapa(config.mapaTeclas), mapaMando: normalizarMapa(config.mapaMando, true),
            sensibilidadRaton: clamp(config.sensibilidadRaton, 0.25, 3, 1), sensibilidadMando: clamp(config.sensibilidadMando, 0.25, 3, 1),
            zonaMuerta: clamp(config.zonaMuerta, 0.05, 0.5, 0.15), invertirCabeceo: !!config.invertirCabeceo,
            reducirMovimiento: !!config.reducirMovimiento, reducirDestellos: !!config.reducirDestellos, altoContraste: !!config.altoContraste,
            escalaHUD: clamp(config.escalaHUD, 100, 150, 100)
        };
        for (const mapa of [opciones.mapaTeclas, opciones.mapaMando]) {
            Object.values(mapa).forEach(Object.freeze); Object.freeze(mapa);
        }
        Object.freeze(opciones);
        if (JSON.stringify(opciones) !== anterior) limpiar();
        return configuracion();
    }
    function configuracion() { return JSON.parse(JSON.stringify(opciones)); }
    function modo(m) { if (m === 'clasico' || m === 'arena') { perfil = m; limpiar(); } }
    function codigos(accion) { return (opciones.mapaTeclas || {})[accion] || defaults()[accion] || []; }
    function botones(accion) { return (opciones.mapaMando || {})[accion] || BOTONES[accion] || []; }
    function teclado(code, abajo) {
        const antes = pulsadas.has(code);
        if (abajo) pulsadas.add(code); else pulsadas.delete(code);
        if (antes === !!abajo) return [];
        return Object.keys(BASE).filter(a => codigos(a).includes(code));
    }
    function gamepad() {
        if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
        return [...navigator.getGamepads()].find(p => p && p.connected) || null;
    }
    function boton(accion) {
        const p = gamepad();
        return !!p && botones(accion).some(b => p.buttons[b] && (p.buttons[b].pressed || p.buttons[b].value > 0.4));
    }
    function accion(a) { return codigos(a).some(c => pulsadas.has(c)) || boton(a); }
    function curva(v, zona, sensibilidad) {
        v = clamp(v, -1, 1, 0);
        if (Math.abs(v) <= zona) return 0;
        return clamp(Math.sign(v) * (Math.abs(v) - zona) / (1 - zona) * sensibilidad, -1, 1, 0);
    }
    function eje(nombre) {
        const p = gamepad();
        const i = nombre === 'horizontal' ? 0 : 1;
        return p ? curva(p.axes[i], opciones.zonaMuerta || 0.15, opciones.sensibilidadMando || 1) : 0;
    }
    function raton(x, y) {
        return { x: curva(x, 0.05, opciones.sensibilidadRaton || 1), y: curva(y, 0.05, opciones.sensibilidadRaton || 1) };
    }
    function limpiar() { pulsadas.clear(); }
    function etiqueta(a) { return codigos(a).map(c => c.replace(/^Key/, '').replace(/^Digit/, '')).join(' / '); }
    // Compatibilidad para las lecturas continuas de los motores; remapear una acción sustituye sus teclas antiguas.
    const proxy = new Proxy({}, {
        get: (_, code) => Object.keys(defaults()).some(a => defaults()[a].includes(code) && accion(a)),
        set: (_, code, v) => { teclado(code, !!v); return true; },
        ownKeys: () => [...new Set(Object.values(defaults()).flat())],
        getOwnPropertyDescriptor: () => ({ configurable: true, enumerable: true })
    });
    configurar();
    return { configurar, configuracion, lectura: () => opciones, modo, teclado, accion, eje, raton, limpiar, etiqueta, codigos, botones, boton,
        predeterminados: () => JSON.parse(JSON.stringify(BASE)), teclasCompatibles: () => proxy, acciones: () => Object.keys(BASE), resetPredeterminados: () => configurar({ ...opciones, mapaTeclas: {}, mapaMando: {} }) };
})();
