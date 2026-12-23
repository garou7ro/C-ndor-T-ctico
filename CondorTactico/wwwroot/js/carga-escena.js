// Amanecer sobre la cordillera. La hora del día es el progreso real de la carga.
// El mismo archivo sirve como worker (OffscreenCanvas) y como script de página si no lo hay.
(function (raiz) {
    'use strict';
    const enWorker = typeof document === 'undefined';
    function crear(lienzo, opciones) {
        // Trazado por CPU en este hilo: la GPU queda libre para compilar y subir recursos.
        const g = lienzo.getContext('2d', { alpha: false, willReadFrequently: true }); if (!g) return null;
        let ancho = opciones.ancho, alto = opciones.alto, meta = .1, luz = .1, vivo = true, antes = 0, reloj = 0, quieto = !!opciones.quieto, espera = 30;
        const azar = (n => () => ((n = Math.imul(n, 1664525) + 1013904223 | 0) >>> 0) / 4294967296)(7321);
        const estrellas = Array.from({ length: 190 }, () => [azar(), azar() * .62, .4 + azar() * 1.1, azar() * 6.28]);
        const mezcla = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`, s = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
        // Paletas de cielo: noche, hora azul y sol sobre la cumbre.
        const HORAS = [[[4, 8, 18], [9, 17, 34], [20, 31, 52]], [[13, 26, 54], [58, 60, 94], [168, 98, 82]], [[36, 62, 104], [168, 116, 112], [250, 172, 96]]];
        const cielo = (i, t) => t < .5 ? mezcla(HORAS[0][i], HORAS[1][i], t * 2) : mezcla(HORAS[1][i], HORAS[2][i], t * 2 - 1);
        // Perfil de cresta que se repite sin costura: suma de senos de periodo entero.
        function perfil(semilla, n, picos) { const v = []; for (let i = 0; i < n; i++) { let y = 0; for (let k = 0; k < 7; k++) { const f = picos * (1 << k) + ((semilla * (k + 3)) % 3), x = i / n * f * Math.PI * 2 + semilla * (k * 1.7 + 1); y += (1 - Math.abs(Math.sin(x * .5))) * Math.pow(.52, k); } v.push(y / 2.05); } return v; }
        const capas = [{ v: perfil(3, 900, 3), base: .70, alto: .235, vel: .004, bruma: .72 }, { v: perfil(8, 900, 4), base: .785, alto: .20, vel: .010, bruma: .44 }, { v: perfil(14, 900, 4), base: .90, alto: .19, vel: .022, bruma: .15 }];
        function silueta(x, y, e, inclinacion) {
            g.save(); g.translate(x, y); g.rotate(inclinacion); g.scale(e, e); g.beginPath();
            g.moveTo(62, 1); g.quadraticCurveTo(40, -5, 26, -6); g.quadraticCurveTo(18, -13, 8, -11); g.lineTo(-4, -7); g.lineTo(-34, -6); g.lineTo(-50, -25); g.lineTo(-59, -25); g.lineTo(-54, -5); g.lineTo(-60, -2); g.lineTo(-59, 5); g.lineTo(-20, 7); g.lineTo(-34, 14); g.lineTo(-25, 14); g.lineTo(8, 7); g.quadraticCurveTo(40, 6, 62, 1); g.closePath(); g.fill(); g.restore();
        }
        function condor(x, y, e, t) {
            const a = Math.sin(t * .9) * .5 + Math.sin(t * .37) * .5, u = -9 - a * 5; g.save(); g.translate(x, y); g.rotate(Math.sin(t * .31) * .07); g.scale(e, e); g.beginPath();
            g.moveTo(0, -2); g.quadraticCurveTo(12, u * .7, 27, u); g.lineTo(37, u - 4); g.lineTo(34, u); g.lineTo(39, u + .5); g.lineTo(33, u + 3); g.lineTo(37, u + 5); g.quadraticCurveTo(18, u + 8, 5, 4); g.lineTo(4, 9); g.lineTo(-4, 9); g.lineTo(-5, 4); g.quadraticCurveTo(-18, u + 8, -37, u + 5); g.lineTo(-33, u + 3); g.lineTo(-39, u + .5); g.lineTo(-34, u); g.lineTo(-37, u - 4); g.lineTo(-27, u); g.quadraticCurveTo(-12, u * .7, 0, -2); g.closePath(); g.fill(); g.restore();
        }
        function pintar(t) {
            const w = ancho, h = alto, c0 = cielo(0, luz), c1 = cielo(1, luz), c2 = cielo(2, luz), sx = w * .67, sy = h * (.80 - .27 * luz);
            let d = g.createLinearGradient(0, 0, 0, h * .82); d.addColorStop(0, rgb(c0)); d.addColorStop(.55, rgb(c1)); d.addColorStop(1, rgb(c2)); g.fillStyle = d; g.fillRect(0, 0, w, h);
            const noche = 1 - s(.1, .62, luz);
            if (noche > .01) { g.fillStyle = '#dfe9ff'; for (const e of estrellas) { g.globalAlpha = noche * (.35 + .35 * Math.sin(t * 1.3 + e[3])) * (1 - e[1] * .9); g.fillRect(e[0] * w, e[1] * h, e[2] * h / 720, e[2] * h / 720); } g.globalAlpha = 1; }
            d = g.createRadialGradient(sx, sy, 0, sx, sy, h * .85); const f = s(.12, .9, luz); d.addColorStop(0, `rgba(255,214,150,${.85 * f})`); d.addColorStop(.09, `rgba(255,178,104,${.46 * f})`); d.addColorStop(.35, `rgba(240,138,92,${.17 * f})`); d.addColorStop(1, 'rgba(220,120,90,0)'); g.fillStyle = d; g.fillRect(0, 0, w, h);
            g.fillStyle = `rgba(255,240,212,${s(.25, .7, luz)})`; g.beginPath(); g.arc(sx, sy, h * .026, 0, 7); g.fill();
            capas.forEach((c, i) => {
                const n = c.v.length, ox = t * c.vel * n * .12, paso = Math.max(2, w / 420), y = x => { const p = (x / w * n * .62 + ox) % n, a = p | 0, q = p - a, v = c.v[a] + (c.v[(a + 1) % n] - c.v[a]) * q; return h * (c.base - c.alto * v * v * 1.55); };
                const roca = mezcla(mezcla([7, 11, 20], [26, 27, 42], luz), c2, c.bruma * (.45 + .35 * luz)); d = g.createLinearGradient(0, h * (c.base - c.alto), 0, h * (c.base + .1)); d.addColorStop(0, rgb(roca)); d.addColorStop(1, rgb(mezcla(roca, c2, .28 * c.bruma + .06)));
                g.fillStyle = d; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w + paso; x += paso) g.lineTo(x, y(x)); g.lineTo(w, h); g.closePath(); g.fill();
                // Filo iluminado: la ladera que mira al sol recoge la primera luz.
                if (f > .02 && i < 2) { g.strokeStyle = `rgba(255,190,128,${.55 * f * (1 - i * .4)})`; g.lineWidth = Math.max(1, h / 620); g.beginPath(); let trazo = false; for (let x = 0; x <= w; x += paso) { const a = y(x), b = y(x + paso), cara = (sx - x) * (b - a) < 0; if (cara && a < h * (c.base - c.alto * .32)) { trazo ? 0 : g.moveTo(x, a); g.lineTo(x + paso, b); trazo = true; } else trazo = false; } g.stroke(); }
            });
            d = g.createLinearGradient(0, h * .72, 0, h); d.addColorStop(0, 'rgba(5,9,15,0)'); d.addColorStop(1, 'rgba(5,9,15,.93)'); g.fillStyle = d; g.fillRect(0, h * .72, w, h * .28);
            // La patrulla cruza al ritmo de la carga; el cóndor planea delante.
            const ax = w * (.10 + .74 * luz) + Math.sin(t * .5) * h * .006, ay = h * (.43 - .17 * luz) + Math.sin(t * .8) * h * .006, e = h / 720 * .92, r = -.10 - .06 * luz;
            const cola = g.createLinearGradient(ax - w * .42, ay + w * .06, ax - h * .08, ay); cola.addColorStop(0, 'rgba(255,226,196,0)'); cola.addColorStop(1, `rgba(255,232,208,${.16 + .34 * luz})`); g.strokeStyle = cola; g.lineCap = 'round';
            for (const q of [-1, 1]) { g.lineWidth = h / 720 * 1.7; g.beginPath(); g.moveTo(ax - w * .42, ay + w * .064 + q * h * .009); g.quadraticCurveTo(ax - w * .2, ay + w * .034 + q * h * .006, ax - h * .068, ay + h * .007 + q * h * .004); g.stroke(); }
            g.fillStyle = rgb(mezcla([10, 15, 25], [32, 29, 42], luz)); silueta(ax, ay, e, r);
            condor(w * .31 + Math.sin(t * .17) * w * .02, h * .30 + Math.sin(t * .23) * h * .02, h / 720 * .95, t);
        }
        function cuadro(ahora) {
            if (!vivo) return;
            // 30 imágenes por segundo bastan; si el equipo va justo, el ritmo baja solo.
            if (ahora - antes < espera) { siguiente(cuadro); return; }
            const dt = Math.min(.1, (ahora - antes) / 1000 || 0); antes = ahora;
            if (!quieto) reloj += dt; luz += (meta - luz) * (1 - Math.exp(-1.7 * dt)); const a = performance.now(); pintar(reloj); espera = Math.max(30, Math.min(400, (performance.now() - a) * 3)); siguiente(cuadro);
        }
        const siguiente = f => raiz.requestAnimationFrame ? raiz.requestAnimationFrame(f) : setTimeout(() => f(performance.now()), 16);
        antes = performance.now(); pintar(0); siguiente(cuadro);
        return { progreso(v) { meta = .1 + .9 * v; }, medida(w, h) { ancho = lienzo.width = w; alto = lienzo.height = h; pintar(reloj); }, detener() { vivo = false; } };
    }
    if (enWorker) {
        let escena = null;
        raiz.onmessage = ({ data: d }) => { if (d.lienzo) escena = crear(d.lienzo, d); else if (!escena) return; else if (d.ancho) escena.medida(d.ancho, d.alto); else if (d.fin) { escena.detener(); raiz.close(); } else escena.progreso(d.progreso); };
    } else raiz.EscenaCargaCondor = Object.freeze({ crear });
})(typeof self !== 'undefined' ? self : this);
