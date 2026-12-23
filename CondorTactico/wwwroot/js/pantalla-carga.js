// Controla la pantalla de carga: escena animada, etapas, cifra y consejos.
// API: PantallaCarga.progreso(fracción, etapa) · completar() · retirar()
window.PantallaCarga = (function () {
    'use strict';
    const $ = id => document.getElementById(id), raizCarga = $('pantalla-carga');
    const ETAPAS = [[0, 'motor'], [.08, 'flota'], [.72, 'hangar'], [.76, 'shaders'], [.9, 'territorio']];
    const CONSEJOS = [
        ['Combate', 'Mantén a un rival en el visor hasta oír el tono firme y lanza el misil con X.'],
        ['Defensa', 'Si suena la alerta de misil, suelta bengalas con C y rompe el viraje.'],
        ['Maniobra', 'Shift hace un tonel: los disparos te atraviesan durante un instante.'],
        ['Audacia', 'Volar rasante o rozar a un rival a toda velocidad suma puntos de audacia.'],
        ['Cabina', 'Z cambia la cámara: persecución, vista táctica o morro.'],
        ['Superpoder', 'Rozar proyectiles durante el tonel recarga el superpoder.'],
        ['Superpoder', 'Los poderes cargables se cargan manteniendo la tecla: suéltala cuando la barra llegue al máximo.'],
        ['Reconocimiento', 'Los enemigos brillan justo antes de disparar.'],
        ['Hangar', 'Cada avión tiene su propio manejo: prueba Prisma NX si buscas agilidad.'],
        ['Hangar', 'Las mejoras son de cada avión: elige en la tienda cuál quieres mejorar.'],
        ['Competición', 'Ganar partidas competitivas entre humanos sube tu MMR y tu liga.'],
        ['Leyenda', 'Dicen que a veces un Cóndor Dorado cruza el cielo. Vuela a través de él.'],
        ['Bitácora', 'Algunas partidas traen fenómenos raros: auroras, eclipses, tormentas… Apúntalos.']
    ];
    let quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
    try { quieto = quieto || !!(JSON.parse(localStorage.getItem('condor_tactico_3d_estado') || '{}').config || {}).reducirMovimiento; } catch (_) { /* sin preferencias guardadas */ }
    let trabajador = null, local = null, meta = 0, visto = 0, retirada = false, turno = Math.floor(Math.random() * CONSEJOS.length);

    // El trabajo pesado ocupa el hilo principal; la escena se dibuja en otro para no congelarse.
    (function iniciarEscena() {
        const lienzo = $('lienzo-carga'), medida = () => { const e = Math.min(devicePixelRatio || 1, 1440 / Math.max(1, innerWidth)); return { ancho: Math.max(2, Math.round(innerWidth * e)), alto: Math.max(2, Math.round(innerHeight * e)) }; };
        if (!lienzo) return;
        const m = medida(), enPagina = () => {
            const s = document.createElement('script'); s.src = 'js/carga-escena.js';
            s.onload = () => { const nuevo = lienzo.cloneNode(); lienzo.replaceWith(nuevo); nuevo.width = m.ancho; nuevo.height = m.alto; if (!retirada) { local = window.EscenaCargaCondor.crear(nuevo, { ...m, quieto }); if (local) local.progreso(meta); } }; document.head.append(s);
        };
        lienzo.width = m.ancho; lienzo.height = m.alto;
        try {
            if (!lienzo.transferControlToOffscreen || !window.Worker) throw new Error('sin OffscreenCanvas');
            trabajador = new Worker(new URL('js/carga-escena.js', document.baseURI));
            trabajador.onerror = () => { trabajador = null; enPagina(); };
            const fuera = lienzo.transferControlToOffscreen(); trabajador.postMessage({ lienzo: fuera, ...m, quieto }, [fuera]);
        } catch (_) { trabajador = null; enPagina(); }
        window.addEventListener('resize', () => { if (retirada) return; const n = medida(); if (trabajador) trabajador.postMessage(n); else if (local) local.medida(n.ancho, n.alto); });
    })();

    const consejo = $('consejo-carga'), etiqueta = $('etiqueta-consejo');
    function mostrarConsejo() {
        const [tema, texto] = CONSEJOS[turno]; etiqueta.textContent = tema; consejo.textContent = texto;
        if (!quieto && consejo.animate) consejo.parentElement.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'ease-out' });
    }
    mostrarConsejo();
    const rotacion = setInterval(() => { turno = (turno + 1) % CONSEJOS.length; mostrarConsejo(); }, 4200);

    function pintarCifra() {
        if (retirada) return;
        visto += (meta - visto) * .16; if (meta - visto < .004) visto = meta;
        $('porcentaje-carga').textContent = Math.round(visto * 100) + '%'; requestAnimationFrame(pintarCifra);
    }
    requestAnimationFrame(pintarCifra);

    function progreso(fraccion, etapa) {
        meta = Math.max(meta, Math.min(1, fraccion));
        $('barra-carga-fill').style.transform = `scaleX(${meta})`;
        const barra = $('barra-carga'); if (barra) barra.setAttribute('aria-valuenow', Math.round(meta * 100));
        if (trabajador) trabajador.postMessage({ progreso: meta }); else if (local) local.progreso(meta);
        ETAPAS.forEach(([desde, nombre], i) => {
            const e = raizCarga.querySelector(`[data-etapa="${nombre}"]`), hasta = i + 1 < ETAPAS.length ? ETAPAS[i + 1][0] : 1;
            if (e) e.dataset.estado = meta >= hasta ? 'lista' : meta >= desde ? 'activa' : 'espera';
        });
        if (etapa) { if (etapa.startsWith('GPU')) $('texto-gpu-carga').textContent = etapa; else $('texto-carga').textContent = etapa; }
    }
    function completar() { progreso(1); visto = 1; $('porcentaje-carga').textContent = '100%'; raizCarga.classList.add('completa'); }
    function retirar() {
        if (retirada) return; retirada = true; clearInterval(rotacion); raizCarga.classList.add('oculta');
        // La escena sigue viva mientras dura el fundido y después libera su hilo.
        setTimeout(() => { if (trabajador) trabajador.postMessage({ fin: true }); if (local) local.detener(); trabajador = local = null; }, 1100);
    }
    return Object.freeze({ progreso, completar, retirar, quieto: () => quieto });
})();
