// Encuentros deterministas: anticipar, ejecutar y dejar una ventana de respuesta.
// Este módulo no depende de DOM, WebGL ni temporizadores de pared.
(function (raiz) {
    'use strict';
    const FAMILIAS = Object.freeze({
        interceptor: Object.freeze({ modelo: 'NAVE_JEFE_INTERCEPTOR', radioX: 5.2, radioZ: 4.4, debilX: 3.3, amplitud: 7, frecuencia: 0.65 }),
        fortaleza: Object.freeze({ modelo: 'NAVE_JEFE_FORTALEZA', radioX: 5.8, radioZ: 5.5, debilX: 4, amplitud: 3.8, frecuencia: 0.27 }),
        orbital: Object.freeze({ modelo: 'NAVE_JEFE_ORBITAL', radioX: 6.8, radioZ: 6.1, debilX: 5, amplitud: 5.1, frecuencia: 0.39 })
    });
    const DATOS = [
        ['Comandante Kuntur-I', 'interceptor', 650, ['intercepcion', 'bombardeo'], 1.1, 0],
        ['Crucero Fluvial Titikaka', 'fortaleza', 820, ['bombardeo', 'barrido'], 1.12, 1],
        ['Comandante Tempestad', 'interceptor', 960, ['barrido', 'intercepcion', 'minas'], 1.05, 2],
        ['Portador Eclipse', 'orbital', 1100, ['barrido', 'minas', 'bombardeo'], 1.08, 3],
        ['Vanguardia Ártica Illimani', 'fortaleza', 1250, ['bombardeo', 'minas', 'barrido'], 1.02, 4],
        ['Vigía de la Aurora', 'orbital', 1380, ['minas', 'barrido', 'intercepcion'], 1.06, 0],
        ['Caza Ígneo Quimera', 'interceptor', 1520, ['intercepcion', 'minas', 'bombardeo', 'barrido'], 0.98, 1],
        ['Valkiria Volcánica X-9', 'fortaleza', 1680, ['bombardeo', 'barrido', 'minas', 'bombardeo'], 1, 2],
        ['Dreadnought Centinela Apu', 'orbital', 1900, ['minas', 'intercepcion', 'barrido', 'minas'], 0.96, 3],
        ['Acorazado Orbital Apu-Supay', 'orbital', 2150, ['barrido', 'bombardeo', 'intercepcion', 'minas'], 0.94, 4]
    ];
    const ENCUENTROS = Object.freeze(DATOS.map((d, i) => Object.freeze({ nivel: i + 1, nombre: d[0], familia: d[1], vida: d[2], patrones: Object.freeze(d[3]), ritmo: d[4], variante: d[5] })));
    const clamp = (n, a, b) => Math.max(a, Math.min(b, Number.isFinite(n) ? n : 0));
    function encuentro(nivel) { return ENCUENTROS[Math.max(0, Math.min(9, Math.floor(Number(nivel) || 1) - 1))]; }
    function crear(nivel) {
        return { nivel: encuentro(nivel).nivel, fase: 1, etapa: 'entrada', restante: 0.9, duracion: 0.9, ciclo: 0, plan: null, rafagas: 0, emp: false };
    }
    function faseParaVida(vida, max) { const p = clamp(vida / Math.max(1, max), 0, 1); return p > 0.68 ? 1 : (p > 0.35 ? 2 : 3); }
    function planificar(e, info) {
        const d = encuentro(e.nivel), tipo = d.patrones[e.ciclo % d.patrones.length];
        const indice = (d.variante + e.ciclo + e.fase - 1) % 5;
        const carriles = [-10, -5, 0, 5, 10], refugios = [carriles[indice], carriles[(indice + 1) % 5]];
        const sentido = (d.variante + e.ciclo) % 2 ? -1 : 1;
        return { tipo, sentido, xFijada: clamp(info.xJugador, -11, 11), zFijada: clamp(info.zJugador, -6, 3.2),
            carriles: carriles.filter(x => !refugios.includes(x)), refugios,
            minas: [-8, 0, 8].map((x, i) => ({ x: x + (d.variante % 2 ? 0.6 : -0.6), z: [-4, 2, -1][(i + d.variante) % 3], radio: 2.1 })),
            anticipacion: Math.max(1.25, (tipo === 'minas' ? 1.9 : (tipo === 'barrido' ? 1.7 : 1.5)) * d.ritmo),
            duracion: tipo === 'barrido' ? 2.5 : (tipo === 'minas' ? 3.2 : 1.1), dano: 12 + e.fase * 2,
            velocidad: tipo === 'intercepcion' ? 23 + e.fase : 20 + e.fase
        };
    }
    function cambiarEtapa(e, etapa, duracion) { e.etapa = etapa; e.restante = e.duracion = duracion; }
    function avanzar(e, dt, info) {
        const eventos = [];
        if (!e || !info || info.vida <= 0 || !Number.isFinite(dt) || dt <= 0 || !info.activo) return eventos;
        const fase = faseParaVida(info.vida, info.vidaMax);
        if (fase !== e.fase) {
            e.fase = fase; e.plan = null; cambiarEtapa(e, 'transicion', 1.2);
            eventos.push({ tipo: 'fase', fase });
        }
        if (info.emp) {
            if (!e.emp) { e.emp = true; e.plan = null; cambiarEtapa(e, 'contraataque', 2.8); eventos.push({ tipo: 'cancelar' }); }
            return eventos;
        }
        e.emp = false;
        let restante = Math.min(dt, 1);
        for (let pasos = 0; restante > 1e-9 && pasos < 16; pasos++) {
            const consumir = Math.min(restante, e.restante);
            e.restante = Math.max(0, e.restante - consumir); restante -= consumir;
            if (e.etapa === 'amenaza' && e.plan && ['bombardeo', 'intercepcion'].includes(e.plan.tipo)) {
                const disparadas = Math.min(3, Math.floor((e.duracion - e.restante) / .38) + 1);
                while (e.rafagas < disparadas) { e.rafagas++; eventos.push({ tipo: 'salva', plan: e.plan, numero: e.rafagas }); }
            }
            if (e.restante > 1e-9) break;
            if (['entrada', 'transicion', 'reposo'].includes(e.etapa)) {
                e.plan = planificar(e, info); e.rafagas = 0;
                cambiarEtapa(e, 'anticipacion', e.plan.anticipacion); eventos.push({ tipo: 'anunciar', plan: e.plan });
            } else if (e.etapa === 'anticipacion') {
                cambiarEtapa(e, 'amenaza', e.plan.duracion); eventos.push({ tipo: 'activar', plan: e.plan });
            } else if (e.etapa === 'amenaza') {
                cambiarEtapa(e, 'contraataque', 2.7 + (e.fase === 3 ? .3 : 0)); eventos.push({ tipo: 'exponer' });
            } else {
                e.ciclo++; e.plan = null; cambiarEtapa(e, 'reposo', .65);
            }
        }
        return eventos;
    }
    function debilidad(e) {
        const f = FAMILIAS[encuentro(e.nivel).familia];
        return { x: e.fase === 1 ? -f.debilX : (e.fase === 2 ? f.debilX : 0), radio: 1.15, expuesta: e.etapa === 'contraataque' || !!e.emp };
    }
    function multiplicadorImpacto(e, impacto, centro) {
        const punto = debilidad(e);
        return punto.expuesta && impacto && Number.isFinite(impacto.x) && Math.abs(impacto.x - centro.x - punto.x) <= punto.radio ? 1.9 : .65;
    }
    function posicionBarrido(e) {
        const p = clamp((e.duracion - e.restante) / Math.max(.001, e.duracion), 0, 1);
        return (e.plan && e.plan.sentido < 0 ? 1 : -1) * (11 - 22 * p);
    }
    function mensaje(e) {
        if (e.etapa === 'contraataque') return 'Contraataca: módulo ámbar expuesto';
        if (e.etapa === 'transicion') return `Fase ${e.fase}: cambio de armamento`;
        if (!e.plan) return 'Mantén distancia y prepara el contraataque';
        if (e.plan.tipo === 'bombardeo') return `Bombardeo · refugios ${e.plan.refugios.map(x => x < -2 ? 'izquierda' : (x > 2 ? 'derecha' : 'centro')).join(' / ')}`;
        if (e.plan.tipo === 'barrido') return `Barrido ${e.plan.sentido > 0 ? 'izquierda → derecha' : 'derecha → izquierda'} · esquiva detrás del haz`;
        if (e.plan.tipo === 'minas') return 'Minas orbitales marcadas · sal de los triángulos';
        return 'Intercepción · sal de la trayectoria marcada';
    }
    const api = Object.freeze({ encuentro, encuentros: ENCUENTROS, familias: FAMILIAS, crear, avanzar, debilidad, multiplicadorImpacto, posicionBarrido, mensaje });
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (raiz) raiz.JefesCondor = api;
})(typeof window !== 'undefined' ? window : null);
