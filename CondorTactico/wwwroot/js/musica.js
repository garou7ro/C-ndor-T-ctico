// Motivo original sintetizado localmente: no descarga pistas ni reproduce antes de un gesto.
window.MusicaCondor = (() => {
    let contexto, master, filtro, reloj, siguiente = 0, paso = 0;
    let volumen = 0.25, silencio = false, escenaActual = 'hangar';
    const voces = new Set();
    const melodias = {
        hangar: [62, 0, 69, 0, 67, 65, 0, 62, 0, 72, 69, 0, 67, 0, 65, 0],
        combate: [62, 69, 0, 74, 72, 69, 67, 0, 65, 69, 72, 0, 67, 65, 62, 0],
        peligro: [62, 0, 65, 69, 62, 0, 65, 72, 62, 0, 65, 69, 67, 65, 62, 0],
        victoria: [62, 65, 69, 74, 0, 72, 69, 0, 67, 69, 72, 0, 74, 0, 0, 0]
    };
    function nota(midi, inicio, duracion, grave = false) {
        if (!midi || voces.size >= 12) return;
        const oscilador = contexto.createOscillator(), amplitud = contexto.createGain();
        oscilador.type = grave ? 'sine' : 'triangle';
        oscilador.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
        amplitud.gain.setValueAtTime(0, inicio);
        amplitud.gain.linearRampToValueAtTime(grave ? 0.09 : 0.045, inicio + 0.025);
        amplitud.gain.exponentialRampToValueAtTime(0.0001, inicio + duracion);
        oscilador.connect(amplitud); amplitud.connect(filtro);
        voces.add(oscilador);
        oscilador.onended = () => { voces.delete(oscilador); oscilador.disconnect(); amplitud.disconnect(); };
        oscilador.start(inicio); oscilador.stop(inicio + duracion + 0.02);
    }
    function programar() {
        if (!contexto || contexto.state !== 'running' || document.hidden || silencio || volumen <= 0) {
            if (contexto) siguiente = contexto.currentTime + 0.03;
            return;
        }
        if (siguiente < contexto.currentTime) siguiente = contexto.currentTime + 0.03;
        const pulso = 60 / (escenaActual === 'hangar' ? 72 : escenaActual === 'peligro' ? 112 : 96) / 2;
        while (siguiente < contexto.currentTime + 0.15) {
            const melodia = melodias[escenaActual];
            nota(melodia[paso % melodia.length], siguiente, pulso * 1.6);
            if (paso % 4 === 0) nota(paso % 16 < 8 ? 38 : 41, siguiente, pulso * 3.5, true);
            paso++; siguiente += pulso;
        }
    }
    function actualizarVolumen() {
        if (!master) return;
        master.gain.setTargetAtTime(silencio || document.hidden ? 0 : volumen, contexto.currentTime, 0.08);
    }
    async function activar() {
        if (silencio || volumen <= 0) return;
        try {
            if (!contexto) {
                const Clase = window.AudioContext || window.webkitAudioContext;
                if (!Clase) return;
                contexto = new Clase(); master = contexto.createGain(); filtro = contexto.createBiquadFilter();
                filtro.type = 'lowpass'; filtro.frequency.value = 2200;
                filtro.connect(master); master.connect(contexto.destination);
                siguiente = contexto.currentTime + 0.03;
                actualizarVolumen(); reloj = setInterval(programar, 80);
            }
            if (contexto.state === 'suspended') await contexto.resume();
        } catch (_) { /* El audio opcional nunca impide jugar. */ }
    }
    function configurar(nivel, mute) {
        volumen = Number.isFinite(nivel) ? Math.max(0, Math.min(1, nivel)) : 0.25;
        silencio = !!mute; actualizarVolumen();
    }
    function escena(tipo) {
        if (!Object.hasOwn(melodias, tipo) || escenaActual === tipo) return;
        escenaActual = tipo; paso = 0;
    }
    function detener() {
        clearInterval(reloj); reloj = undefined;
        for (const voz of voces) { try { voz.stop(); } catch (_) { } }
        voces.clear();
        if (contexto) { const anterior = contexto; contexto = master = filtro = undefined; anterior.close().catch(() => {}); }
    }
    document.addEventListener('pointerdown', activar, { passive: true });
    document.addEventListener('keydown', activar);
    document.addEventListener('visibilitychange', () => { actualizarVolumen(); if (contexto) siguiente = contexto.currentTime + 0.03; });
    window.addEventListener('pagehide', detener);
    return { configurar, escena, activar, detener };
})();
