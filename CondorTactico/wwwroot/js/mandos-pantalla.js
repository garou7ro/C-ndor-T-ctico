// Mandos de vuelo en pantalla: cinco botones accesibles que producen las mismas acciones que el teclado.
// Incluye una línea de telemetría de solo lectura (posición, límites, disparos y actividad de la IA).
window.MandosPantalla = (function () {
    'use strict';
    const MANDOS = Object.freeze([
        { id: 'adelante', texto: 'Adelante', simbolo: '▲', clasico: 'arriba', arena: 'turbo' },
        { id: 'izquierda', texto: 'Izquierda', simbolo: '◀', clasico: 'izquierda', arena: 'izquierda' },
        { id: 'freno', texto: 'Freno', simbolo: '▼', clasico: 'abajo', arena: 'frenar' },
        { id: 'derecha', texto: 'Derecha', simbolo: '▶', clasico: 'derecha', arena: 'derecha' },
        { id: 'disparo', texto: 'Disparo', simbolo: '✦', clasico: 'disparar', arena: 'disparar' }
    ]);
    // Un clic sin puntero (lector de pantalla o automatización) equivale a una pulsación breve.
    const PULSO_MS = 220;
    const activos = new Map();
    let raiz = null, salida = null;

    const enArena = () => window.Motor3D.modoEscena() === 'ARENA';
    const tecla = (codigo, abajo) => window.dispatchEvent(new KeyboardEvent(abajo ? 'keydown' : 'keyup', { code: codigo, bubbles: true, cancelable: true }));

    function pulsar(mando, boton) {
        if (activos.has(mando.id)) return;
        const codigo = window.EntradaJuego.codigos(enArena() ? mando.arena : mando.clasico)[0];
        if (!codigo) return;
        activos.set(mando.id, { codigo, boton });
        boton.classList.add('activo');
        tecla(codigo, true);
    }
    function soltar(id) {
        const activo = activos.get(id);
        if (!activo) return;
        activos.delete(id);
        activo.boton.classList.remove('activo');
        tecla(activo.codigo, false);
    }
    const soltarTodo = () => [...activos.keys()].forEach(soltar);

    const signo = n => (n < 0 ? '−' : '+') + Math.abs(n).toFixed(1);
    function textoTelemetria(t) {
        if (!t) return '';
        if (t.modo === 'arena') {
            const ia = t.bots ? ` · IA ${t.bots} · recorrido IA ${t.recorridoIA} m · disparos IA ${t.disparosIA}` : ' · IA 0';
            return `VEL ${t.vel} · RUMBO ${t.rumbo} · DISPAROS ${t.disparos}${ia}`;
        }
        return `X ${signo(t.x)} (±${t.limiteX}) · Z ${signo(t.z)} (${signo(t.limiteZMin)} a ${signo(t.limiteZMax)}) · DISPAROS ${t.disparos}`;
    }
    function refrescar() {
        const t = window.Motor3D?.telemetria?.();
        // Control del cielo tiene su propia simulación y no publica estos datos.
        raiz.classList.toggle('oculta', !t);
        if (!t) { soltarTodo(); return; }
        const texto = textoTelemetria(t);
        if (salida.textContent !== texto) { salida.textContent = texto; salida.setAttribute('aria-label', texto); }
    }
    function iniciar() {
        const hud = document.getElementById('hud-combate');
        if (raiz || !hud) return;
        raiz = document.createElement('section');
        raiz.id = 'mandos-pantalla';
        raiz.className = 'mandos-pantalla oculta';
        raiz.setAttribute('aria-label', 'Mandos de vuelo');
        for (const mando of MANDOS) {
            const boton = document.createElement('button');
            boton.type = 'button';
            boton.id = 'mando-' + mando.id;
            boton.className = 'mando mando-' + mando.id;
            boton.tabIndex = -1;
            boton.setAttribute('aria-label', mando.texto);
            boton.title = mando.texto;
            boton.innerHTML = `<span aria-hidden="true">${mando.simbolo}</span><small aria-hidden="true">${mando.texto}</small>`;
            boton.addEventListener('pointerdown', e => {
                if (e.button !== 0) return;
                // Sin foco en el botón: Espacio sigue siendo el disparo del teclado.
                e.preventDefault();
                try { boton.setPointerCapture(e.pointerId); } catch { }
                pulsar(mando, boton);
            });
            for (const fin of ['pointerup', 'pointercancel', 'lostpointercapture']) boton.addEventListener(fin, () => soltar(mando.id));
            boton.addEventListener('click', e => {
                if (e.detail !== 0) return;
                pulsar(mando, boton);
                setTimeout(() => soltar(mando.id), PULSO_MS);
            });
            boton.addEventListener('contextmenu', e => e.preventDefault());
            raiz.appendChild(boton);
        }
        salida = document.createElement('p');
        salida.id = 'mandos-telemetria';
        salida.className = 'mandos-telemetria';
        // Nombre accesible sin anuncios continuos: cambia cinco veces por segundo
        salida.setAttribute('role', 'status');
        salida.setAttribute('aria-live', 'off');
        raiz.appendChild(salida);
        hud.appendChild(raiz);
        window.addEventListener('blur', soltarTodo);
        setInterval(refrescar, 200);
    }
    if (typeof document !== 'undefined') {
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
        else iniciar();
    }
    return { MANDOS, textoTelemetria };
})();
if (typeof module === 'object' && module.exports) module.exports = window.MandosPantalla;
