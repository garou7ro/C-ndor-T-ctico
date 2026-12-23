// Cortinilla común entre menú, vuelo y resultados. Solo es visual: nunca bloquea
// entradas ni retrasa el juego, y se apoya en el compositor (transform y opacity).
window.TransicionCondor = (function () {
    'use strict';
    let capa = null, vivas = [];
    const quieta = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('reducir-movimiento') || document.body.classList.contains('reducir-movimiento');
    function montar() {
        if (capa) return capa;
        capa = document.createElement('div'); capa.id = 'transicion-condor'; capa.setAttribute('aria-hidden', 'true');
        capa.innerHTML = '<i class="hoja izquierda"></i><i class="hoja derecha"></i><i class="filo"></i><div class="rotulo"><small></small><strong></strong></div>';
        document.body.append(capa); return capa;
    }
    // Cubre al instante y se abre mostrando la escena nueva.
    function revelar({ titulo = '', detalle = '', duracion = 950 } = {}) {
        const c = montar(); if (!c.animate) return;
        vivas.forEach(a => a.cancel()); vivas = [];
        c.querySelector('strong').textContent = titulo; c.querySelector('small').textContent = detalle; c.classList.add('visible');
        const fin = () => { vivas = []; c.classList.remove('visible'); }, op = { duration: duracion, easing: 'cubic-bezier(.7,0,.2,1)', fill: 'both' };
        const [a, b, filo, rotulo] = c.children;
        if (quieta()) { [filo, rotulo].forEach(e => { e.style.opacity = 0; }); vivas = [a, b].map(e => e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'both' })); }
        else {
            filo.style.opacity = rotulo.style.opacity = ''; const espera = titulo ? .34 : .08;
            vivas = [a.animate([{ transform: 'none' }, { transform: 'none', offset: espera }, { transform: 'translateX(-104%)' }], op), b.animate([{ transform: 'none' }, { transform: 'none', offset: espera }, { transform: 'translateX(104%)' }], op),
                filo.animate([{ transform: 'skewX(-14deg) scaleY(0)', opacity: 1 }, { transform: 'skewX(-14deg) scaleY(1)', opacity: 1, offset: espera }, { transform: 'skewX(-14deg) scaleY(1)', opacity: 0, offset: Math.min(1, espera + .3) }, { transform: 'skewX(-14deg) scaleY(1)', opacity: 0 }], op),
                rotulo.animate([{ opacity: 0, letterSpacing: '.5em' }, { opacity: 1, letterSpacing: '.2em', offset: espera * .6 }, { opacity: 1, offset: espera }, { opacity: 0, offset: Math.min(1, espera + .22) }, { opacity: 0 }], op)];
        }
        vivas[0].onfinish = fin;
    }
    return Object.freeze({ revelar, activa: () => vivas.length > 0 });
})();
