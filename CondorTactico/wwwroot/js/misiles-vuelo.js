// Misiles guiados, bloqueo de blanco y bengalas para el vuelo contra la IA.
// Reglas puras: no conoce Three.js, el HUD ni el audio. Todo sale por `o.evento` y por la telemetría.
(function (raiz, fabricar) {
    'use strict';
    const api = fabricar();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (raiz) raiz.MisilesVueloCondor = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
    'use strict';
    const reglas = Object.freeze({
        municion: 4, recarga: 13, bengalas: 3, recargaBengalas: 16, tiempoBloqueo: 1.05, cono: .30, conoPerdida: .46,
        alcance: 1300, minimo: 90, cadencia: .7, dano: 72, vel: 340, giro: 2.0, vida: 6.5, radio: 11,
        rival: Object.freeze({ vel: 238, giro: 1.12, vida: 7.5, radio: 8.5, dano: 44, minimo: 250, maximo: 1050, tonel: 190 })
    });
    const DIFICULTAD = Object.freeze({ facil: { espera: 30, max: 1, inicial: 26 }, normal: { espera: 21, max: 1, inicial: 16 }, dificil: { espera: 13, max: 2, inicial: 9 } });
    const lon = v => Math.hypot(v.x, v.y, v.z), limitar = (v, a, b) => Math.max(a, Math.min(b, v));
    const frente = q => ({ x: -2 * (q.x * q.z + q.w * q.y), y: -2 * (q.y * q.z - q.w * q.x), z: -(1 - 2 * (q.x * q.x + q.y * q.y)) });
    function distSegmento(a, b, c) { const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, l = x * x + y * y + z * z, t = l > 0 ? limitar(((c.x - a.x) * x + (c.y - a.y) * y + (c.z - a.z) * z) / l, 0, 1) : 0; return Math.hypot(a.x + x * t - c.x, a.y + y * t - c.y, a.z + z * t - c.z); }
    // Gira un vector de velocidad hacia una dirección sin superar `maximo` radianes.
    function girar(v, d, maximo) {
        const lv = lon(v) || 1, ld = lon(d) || 1, a = { x: v.x / lv, y: v.y / lv, z: v.z / lv }, b = { x: d.x / ld, y: d.y / ld, z: d.z / ld }, c = limitar(a.x * b.x + a.y * b.y + a.z * b.z, -1, 1), ang = Math.acos(c);
        if (ang < 1e-5) return; const s = Math.sin(ang), k = Math.min(1, maximo / ang);
        if (s < 1e-4) { v.x += b.z * lv * .05; v.z -= b.x * lv * .05; return; }
        const p = Math.sin((1 - k) * ang) / s, q = Math.sin(k * ang) / s; v.x = (a.x * p + b.x * q) * lv; v.y = (a.y * p + b.y * q) * lv; v.z = (a.z * p + b.z * q) * lv;
    }

    function crear(o) {
        const nivel = DIFICULTAD[o.dificultad] || DIFICULTAD.normal, azar = o.azar || Math.random;
        const e = { municion: reglas.municion, recarga: 0, bengalas: reglas.bengalas, recargaBengalas: 0, bloqueo: 0, objetivo: null, bloqueado: false, cadencia: 0, esperaRival: nivel.inicial };
        const misiles = [], senuelos = []; let serie = 0;
        const velDe = p => { const f = frente(p.quat); return { x: f.x * p.vel, y: f.y * p.vel, z: f.z * p.vel }; };
        function soltarBloqueo() { if (e.bloqueado) o.evento('bloqueo_perdido'); e.bloqueo = 0; e.bloqueado = false; e.objetivo = null; }
        // `blanco` es el objetivo ya elegido por el piloto: el bloqueo no roba esa decisión.
        function apuntar(dt, yo, blanco) {
            if (!yo || yo.muerto || !blanco || blanco.muerto || e.municion <= 0) { soltarBloqueo(); return; }
            if (e.objetivo !== blanco) { soltarBloqueo(); e.objetivo = blanco; }
            const r = { x: blanco.pos.x - yo.pos.x, y: blanco.pos.y - yo.pos.y, z: blanco.pos.z - yo.pos.z }, d = lon(r) || 1, f = frente(yo.quat), ang = Math.acos(limitar((r.x * f.x + r.y * f.y + r.z * f.z) / d, -1, 1));
            const dentro = d < reglas.alcance && d > reglas.minimo && ang < (e.bloqueado ? reglas.conoPerdida : reglas.cono), antes = e.bloqueado;
            e.bloqueo = limitar(e.bloqueo + (dentro ? dt / reglas.tiempoBloqueo : -dt / .45), 0, 1);
            if (e.bloqueo >= 1) e.bloqueado = true; else if (e.bloqueo <= 0) e.bloqueado = false;
            if (e.bloqueado && !antes) o.evento('bloqueo', { objetivo: blanco }); else if (!e.bloqueado && antes) o.evento('bloqueo_perdido');
        }
        function nuevo(dueno, objetivo, hostil) {
            const v = velDe(dueno), lado = serie++ % 2 ? 1 : -1, f = frente(dueno.quat), n = Math.hypot(f.x, f.z) || 1;
            const m = { id: serie, dueno, objetivo, hostil, t: 0, pos: { x: dueno.pos.x - f.z / n * lado * 5, y: dueno.pos.y - 2, z: dueno.pos.z + f.x / n * lado * 5 }, vel: { x: v.x, y: v.y - 9, z: v.z }, senuelo: null, evadido: false };
            m.prev = { ...m.pos }; misiles.push(m); o.evento('lanzado', { misil: m, hostil }); return m;
        }
        function lanzar(yo) {
            if (!yo || yo.muerto || e.cadencia > 0) return false;
            if (e.municion <= 0) { o.evento('sin_municion', { espera: Math.ceil(reglas.recarga - e.recarga) }); return false; }
            if (!e.bloqueado || !e.objetivo) { o.evento('sin_bloqueo'); return false; }
            e.municion--; e.cadencia = reglas.cadencia; nuevo(yo, e.objetivo, false); return true;
        }
        function soltarBengalas(yo) {
            if (!yo || yo.muerto) return false; if (e.bengalas <= 0) { o.evento('sin_bengalas'); return false; }
            e.bengalas--; const v = velDe(yo);
            for (let i = 0; i < 6; i++) { const a = (i - 2.5) * .42; senuelos.push({ x: yo.pos.x, y: yo.pos.y - 1, z: yo.pos.z, vx: v.x * .45 + Math.cos(a) * v.z * .22, vy: -9 + (i % 2) * 7, vz: v.z * .45 - Math.cos(a) * v.x * .22 + Math.sin(a) * 26, t: -i * .07, dur: 2.7 }); }
            for (const m of misiles) if (m.hostil && !m.evadido && azar() < .88) { m.senuelo = senuelos[senuelos.length - 1 - (m.id % 6)]; evadir(m, 'bengalas'); }
            o.evento('bengalas'); return true;
        }
        function evadir(m, modo) { if (m.evadido) return; m.evadido = true; m.vida = Math.min(reglas.rival.vida, m.t + 2.2); if (!m.senuelo) m.objetivo = null; o.evento('evadido', { modo }); }
        const hostiles = () => misiles.filter(m => m.hostil && !m.evadido);
        // Un rival con la mira encima puede disparar; nunca más de los que permite la dificultad.
        function rivalPuede(b, yo) {
            if (e.esperaRival > 0 || !yo || yo.muerto || yo.invulnerable > 0 || b.muerto || hostiles().length >= nivel.max) return false;
            const r = { x: yo.pos.x - b.pos.x, y: yo.pos.y - b.pos.y, z: yo.pos.z - b.pos.z }, d = lon(r), f = frente(b.quat);
            if (d < reglas.rival.minimo || d > reglas.rival.maximo || (r.x * f.x + r.y * f.y + r.z * f.z) / d < .93) return false;
            e.esperaRival = nivel.espera * (.8 + azar() * .5); nuevo(b, yo, true); return true;
        }
        function actualizar(dt, yo) {
            e.cadencia = Math.max(0, e.cadencia - dt); e.esperaRival = Math.max(0, e.esperaRival - dt);
            if (e.municion < reglas.municion) { e.recarga += dt; if (e.recarga >= reglas.recarga) { e.recarga = 0; e.municion++; o.evento('recarga'); } }
            if (e.bengalas < reglas.bengalas) { e.recargaBengalas += dt; if (e.recargaBengalas >= reglas.recargaBengalas) { e.recargaBengalas = 0; e.bengalas++; } }
            for (let i = senuelos.length - 1; i >= 0; i--) { const s = senuelos[i]; s.t += dt; if (s.t < 0) { if (yo) { s.x = yo.pos.x; s.y = yo.pos.y - 1; s.z = yo.pos.z; } continue; } s.vy -= 9 * dt; const k = Math.exp(-.7 * dt); s.vx *= k; s.vz *= k; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; if (s.t > s.dur) senuelos.splice(i, 1); }
            for (let i = misiles.length - 1; i >= 0; i--) {
                const m = misiles[i], R = m.hostil ? reglas.rival : reglas; m.t += dt; m.prev.x = m.pos.x; m.prev.y = m.pos.y; m.prev.z = m.pos.z;
                const ob = m.objetivo && !m.objetivo.muerto ? m.objetivo : null, guia = m.senuelo || (ob && ob.pos);
                if (guia && m.t > .22) {
                    const d = { x: guia.x - m.pos.x, y: guia.y - m.pos.y, z: guia.z - m.pos.z }, dist = lon(d), v = Math.max(80, lon(m.vel));
                    if (!m.senuelo) { const w = velDe(ob), t = Math.min(1.6, dist / v) * .85; d.x += w.x * t; d.y += w.y * t; d.z += w.z * t; }
                    girar(m.vel, d, R.giro * dt);
                    // El tonel solo rompe la guía cuando el misil ya está encima: exige leer la distancia.
                    if (m.hostil && ob === yo && !m.evadido && yo.tonel > 0 && dist < R.tonel) evadir(m, 'tonel');
                }
                const v = lon(m.vel) || 1, nv = Math.min(R.vel, v + (m.t > .22 ? 330 : 0) * dt); m.vel.x *= nv / v; m.vel.y *= nv / v; m.vel.z *= nv / v;
                m.pos.x += m.vel.x * dt; m.pos.y += m.vel.y * dt; m.pos.z += m.vel.z * dt;
                let fin = null;
                if (ob && !m.evadido && distSegmento(m.prev, m.pos, ob.pos) < R.radio) fin = 'impacto';
                else if (m.pos.y < o.suelo(m.pos.x, m.pos.z)) fin = 'suelo';
                else if (o.obstaculo && o.obstaculo(m.pos)) fin = 'obstaculo';
                else if (m.t > (m.vida || R.vida)) { fin = 'agotado'; if (m.hostil && !m.evadido) o.evento('evadido', { modo: 'distancia' }); }
                if (fin) { misiles.splice(i, 1); if ((fin === 'suelo' || fin === 'obstaculo') && m.hostil && !m.evadido) o.evento('evadido', { modo: 'relieve' }); o.evento('fin', { misil: m, motivo: fin, dano: fin === 'impacto' ? R.dano : 0 }); }
            }
        }
        function telemetria(yo) {
            const h = hostiles(); let cerca = null, dc = Infinity; for (const m of h) { const d = yo ? Math.hypot(m.pos.x - yo.pos.x, m.pos.y - yo.pos.y, m.pos.z - yo.pos.z) : Infinity; if (d < dc) { dc = d; cerca = m; } }
            return { municion: e.municion, maximo: reglas.municion, recarga: e.recarga / reglas.recarga, bengalas: e.bengalas, maximoBengalas: reglas.bengalas, bloqueo: e.bloqueo, bloqueado: e.bloqueado, objetivo: e.objetivo, amenaza: cerca, distancia: dc, amenazas: h.length };
        }
        return { apuntar, lanzar, soltarBengalas, rivalPuede, actualizar, telemetria, misiles, senuelos, estado: e, vaciar() { misiles.length = senuelos.length = 0; } };
    }
    return Object.freeze({ reglas, crear, distSegmento, frente });
});
