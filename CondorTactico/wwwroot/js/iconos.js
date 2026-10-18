// ============================================================================
// CÓNDOR TÁCTICO 3D - ICONOGRAFÍA VECTORIAL PROPIA
// Iconos lineales de trazo uniforme (24 px) que heredan el color del texto
// (currentColor), para una interfaz coherente y legible. Solo la moneda y las
// estrellas conservan color propio porque comunican valor.
// ============================================================================

window.IconosJuego = (function () {
    const trazo = (contenido) => `<svg viewBox="0 0 24 24" class="ico-svg" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${contenido}</svg>`;

    const catalogo = {
        jugar: trazo('<path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none"/>'),
        campana: trazo('<path d="M3 20l6-9 4 5 3-4 5 8z"/><circle cx="16" cy="6" r="2"/>'),
        multijugador: trazo('<circle cx="8" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M2.5 19c.8-3.4 3-5 5.5-5s4.7 1.6 5.5 5M14 14.6c.9-.4 1.9-.6 3-.6 2.2 0 3.9 1.4 4.5 4"/>'),
        tienda: trazo('<path d="M4 8h16l-1.2 11.2a1 1 0 0 1-1 .8H6.2a1 1 0 0 1-1-.8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>'),
        hangar: trazo('<path d="M12 3l2.2 6.3L21 11l-6.8 1.7L12 21l-2.2-8.3L3 11l6.8-1.7z"/>'),
        avion: trazo('<path d="M12 2.5c.9 0 1.5 1.2 1.5 3v4.2l7.5 4.3v2l-7.5-2.2v4.4l2.5 1.8v1.5L12 20.3 8 21.5V20l2.5-1.8v-4.4L3 16v-2l7.5-4.3V5.5c0-1.8.6-3 1.5-3z"/>'),
        progreso: trazo('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
        ajustes: trazo('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/>'),
        logros: trazo('<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5v1.5A3.5 3.5 0 0 0 8.5 11M16 6h3v1.5A3.5 3.5 0 0 1 15.5 11M12 13v4M8.5 20h7M10 17h4"/>'),
        salir: trazo('<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l-4-4 4-4M6 12h10"/>'),
        moneda: '<svg viewBox="0 0 24 24" class="ico-svg ico-moneda" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#ffc23d"/><circle cx="12" cy="12" r="6.6" fill="none" stroke="#9a6a00" stroke-width="1.4"/><path d="M12 8.2l1.2 2.5 2.7.4-2 1.9.5 2.7-2.4-1.3-2.4 1.3.5-2.7-2-1.9 2.7-.4z" fill="#fff2c2"/></svg>',
        regalo: trazo('<rect x="3.5" y="9" width="17" height="11" rx="1"/><path d="M2.5 9h19M12 9v11M12 9c-1.8-3.6-5.5-3.6-5.5-1.3S9.6 9 12 9zm0 0c1.8-3.6 5.5-3.6 5.5-1.3S14.4 9 12 9z"/>'),
        vida: trazo('<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.2 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>'),
        escudo: trazo('<path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.9-7.5-9.5V6z"/>'),
        velocidad: trazo('<path d="M13 2.5L5 13.5h6l-1 8 8-11h-6z"/>'),
        fuego: trazo('<path d="M8 3v11M12 3v11M16 3v11M5 14h14l-1.5 6h-11z"/>'),
        poder: trazo('<path d="M12 2.5l2.4 6.6 6.6 2.4-6.6 2.4L12 20.5l-2.4-6.6-6.6-2.4 6.6-2.4z"/>'),
        estrellaLlena: '<svg viewBox="0 0 24 24" class="ico-svg ico-estrella llena" aria-hidden="true"><path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z" fill="#ffc23d"/></svg>',
        estrellaVacia: '<svg viewBox="0 0 24 24" class="ico-svg ico-estrella vacia" aria-hidden="true"><path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z" fill="none" stroke="currentColor" stroke-width="1.4" opacity="0.45"/></svg>',
        jefe: trazo('<path d="M3 8l4.5 3L12 4l4.5 7L21 8l-2 10H5z"/><path d="M5 21h14"/>'),
        candado: trazo('<rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
        check: trazo('<path d="M4.5 12.5l5 5L20 7"/>'),
        cerrar: trazo('<path d="M6 6l12 12M18 6L6 18"/>'),
        pausa: trazo('<path d="M8.5 5v14M15.5 5v14"/>'),
        copiar: trazo('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
        wifi: trazo('<path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.5" r="1" fill="currentColor"/>'),
        internet: trazo('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.5 3.7 5.5 3.7 9s-1.2 6.5-3.7 9c-2.5-2.5-3.7-5.5-3.7-9S9.5 5.5 12 3z"/>'),
        rotar: trazo('<path d="M20 11a8 8 0 0 0-14.3-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.5L20 16M20 20v-4h-4"/>'),
        meteoro: trazo('<circle cx="15" cy="9" r="5"/><path d="M11.5 12.5L3 21M9 9.5L4 14.5M14.5 14.5L9.5 19.5"/>'),
        alerta: trazo('<path d="M12 3.5l9.5 16.5h-19z"/><path d="M12 10v4.5"/><circle cx="12" cy="17.3" r=".6" fill="currentColor"/>'),
        pantalla: trazo('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'),
        usuario: trazo('<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c.9-4 3.8-6 7.5-6s6.6 2 7.5 6"/>'),
        emp: trazo('<circle cx="12" cy="12" r="9" stroke-dasharray="3 2.5"/><path d="M13 6l-4 7h3l-1 5 4-7h-3z"/>'),
        radar: trazo('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 12l6-5"/>'),
        diana: trazo('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>'),
        mapa: trazo('<path d="M3 6.5l6-2.5 6 2.5 6-2.5v13.5l-6 2.5-6-2.5-6 2.5z"/><path d="M9 4v13.5M15 6.5V20"/>'),
        reloj: trazo('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>'),
        sonido: trazo('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>'),
        grafico: trazo('<rect x="3" y="4.5" width="18" height="12" rx="1.5"/><path d="M8.5 20.5h7M12 16.5v4"/>'),
        mando: trazo('<path d="M7 7h10a5 5 0 0 1 4.9 6l-.8 4a2.5 2.5 0 0 1-4.3 1.2L14.5 16h-5l-2.3 2.2a2.5 2.5 0 0 1-4.3-1.2l-.8-4A5 5 0 0 1 7 7z"/><path d="M8 10v4M6 12h4"/><circle cx="16" cy="11" r=".8" fill="currentColor"/><circle cx="17.5" cy="13.5" r=".8" fill="currentColor"/>'),
        flecha: trazo('<path d="M9 5l7 7-7 7"/>'),
        objetivo: trazo('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>')
    };

    function inyectarDefs() {
        // Se conserva por compatibilidad: los iconos ya no dependen de definiciones globales
    }

    function obtener(nombre, claseExtra = '') {
        const svg = catalogo[nombre] || catalogo.poder;
        if (!claseExtra) return svg;
        return svg.replace('class="ico-svg', `class="ico-svg ${claseExtra}`);
    }

    return {
        inyectarDefs,
        obtener
    };
})();
