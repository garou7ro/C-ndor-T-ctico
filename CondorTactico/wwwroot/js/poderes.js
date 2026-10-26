// ============================================================================
// CÓNDOR TÁCTICO 3D - PODERES CARGABLES Y RAREZAS (v5.3)
// Datos compartidos por el modo clásico (motor3d.js), el mundo 3D (arena3d.js)
// y la interfaz (tienda, bitácora). Aquí también vive la barra de carga del HUD.
//
// Poder cargable: con el medidor de superpoder al 100 %, MANTÉN la tecla del
// poder para cargarlo (barra en pantalla) y SUELTA para lanzarlo. Cuanto más
// cargado, más fuerte. Si lo mantienes al máximo demasiado tiempo se dispara solo.
// ============================================================================

window.PoderesCargables = (function () {
    const DEFINICIONES = {
        PODER_LANZA: {
            nombre: 'Lanza de Plasma', color: 0x7cf7ff, colorCss: '#7cf7ff', segCarga: 1.4,
            corto: 'Rayo perforante',
            describir: (n) => `Daño ${Math.round(35 + 95 * n)} · atraviesa a todos`
        },
        PODER_SINGULARIDAD: {
            nombre: 'Singularidad', color: 0xb388ff, colorCss: '#b388ff', segCarga: 1.2,
            corto: 'Agujero negro',
            describir: (n) => `Agujero negro a ${Math.round(180 + 220 * n)} m`
        },
        PODER_ENJAMBRE: {
            nombre: 'Enjambre Cóndor', color: 0xffab40, colorCss: '#ffab40', segCarga: 1.6,
            corto: 'Misiles teledirigidos',
            describir: (n) => `${misilesPorCarga(n)} misiles teledirigidos`
        },
        PODER_SALTO: {
            nombre: 'Salto Cuántico', color: 0x69f0ae, colorCss: '#69f0ae', segCarga: 0.9,
            corto: 'Teletransporte + señuelo',
            describir: (n) => `Salto de ${Math.round(150 + 370 * n)} m y señuelo`
        }
    };

    // Códigos de evento por red (viajan en el campo "ráfaga" de un paquete FIRE): 100 + poder*10 + carga (0-9)
    const CODIGOS_RED = { PODER_LANZA: 1, PODER_SINGULARIDAD: 2, PODER_ENJAMBRE: 3, PODER_SALTO: 4, RAREZA_CAPTURA: 6 };
    const PODER_POR_CODIGO = Object.keys(CODIGOS_RED).reduce((m, k) => { m[CODIGOS_RED[k]] = k; return m; }, {});

    const NIVEL_MINIMO = 0.2;          // un toque rápido lanza el poder al 20 %
    const SEG_SOBRECARGA = 1.6;        // al máximo durante este tiempo, se lanza solo

    function misilesPorCarga(n) { return 2 + Math.round(6 * Math.max(0, Math.min(1, n))); }
    function esCargable(id) { return !!DEFINICIONES[id]; }
    function definicion(id) { return DEFINICIONES[id] || null; }

    function codificarEvento(id, nivel) {
        const c = CODIGOS_RED[id];
        if (!c) return 0;
        return 100 + c * 10 + Math.max(0, Math.min(9, Math.round((nivel || 0) * 9)));
    }
    function decodificarEvento(valor) {
        valor = valor | 0;
        if (valor < 100 || valor > 199) return null;
        const id = PODER_POR_CODIGO[Math.floor((valor - 100) / 10)];
        return id ? { id, nivel: ((valor - 100) % 10) / 9 } : null;
    }

    // ------------------------------------------------------------------------
    // Estado de una carga en curso (uno por motor; el jugador solo carga uno a la vez)
    // ------------------------------------------------------------------------
    function crearCarga(id) {
        return { id, def: DEFINICIONES[id], t: 0, nivel: 0, lleno: false, tiempoLleno: 0, ultimoPulso: 0 };
    }

    // Avanza la carga; devuelve true si debe dispararse sola por sobrecarga
    function avanzarCarga(c, dt, sonar) {
        c.t += dt;
        const antes = c.nivel;
        c.nivel = Math.min(1, c.t / c.def.segCarga);
        if (sonar) {
            c.ultimoPulso -= dt;
            if (c.ultimoPulso <= 0 && c.nivel < 1) { c.ultimoPulso = 0.12; sonar('carga', c.nivel); }
            if (antes < 1 && c.nivel >= 1) sonar('carga_llena', 1);
        }
        if (c.nivel >= 1) { c.lleno = true; c.tiempoLleno += dt; }
        return c.tiempoLleno >= SEG_SOBRECARGA;
    }

    function nivelFinal(c) { return Math.max(NIVEL_MINIMO, c ? c.nivel : 0); }

    // ------------------------------------------------------------------------
    // Barra de carga en pantalla (debajo de la mira)
    // ------------------------------------------------------------------------
    let dom = null;
    function asegurarDom() {
        if (dom && document.body.contains(dom.raiz)) return dom;
        const padre = document.getElementById('hud-combate') || document.body;
        const raiz = document.createElement('div');
        raiz.id = 'hud-carga-poder';
        raiz.className = 'hud-carga-poder oculta';
        raiz.innerHTML = '<div class="carga-cab"><b class="carga-nombre"></b><span class="carga-pct"></span></div>' +
            '<div class="carga-pista"><i class="carga-relleno"></i><span class="carga-marca" style="left:20%"></span><span class="carga-marca" style="left:50%"></span><span class="carga-marca" style="left:80%"></span></div>' +
            '<small class="carga-detalle"></small>';
        padre.appendChild(raiz);
        dom = { raiz, nombre: raiz.querySelector('.carga-nombre'), pct: raiz.querySelector('.carga-pct'), relleno: raiz.querySelector('.carga-relleno'), detalle: raiz.querySelector('.carga-detalle') };
        return dom;
    }

    function mostrarCarga(c) {
        const d = asegurarDom();
        const n = nivelFinal(c);
        d.raiz.classList.remove('oculta');
        d.raiz.classList.toggle('llena', c.nivel >= 1);
        d.raiz.classList.toggle('sobrecarga', c.tiempoLleno > SEG_SOBRECARGA * 0.55);
        d.raiz.style.setProperty('--color-carga', c.def.colorCss);
        d.nombre.textContent = c.def.nombre;
        d.pct.textContent = c.nivel >= 1 ? '¡MÁXIMO! Suelta' : Math.round(c.nivel * 100) + '%';
        d.relleno.style.width = (c.nivel * 100).toFixed(1) + '%';
        d.detalle.textContent = c.def.describir(n);
    }

    function ocultarCarga() {
        if (dom) dom.raiz.classList.add('oculta');
    }

    // ------------------------------------------------------------------------
    // RAREZAS: cosas que casi nunca se ven. Se guardan en la bitácora del piloto.
    // ------------------------------------------------------------------------
    const RAREZAS = [
        { id: 'RAREZA_CONDOR_DORADO', nombre: 'Cóndor Dorado', donde: 'Mundo 3D', desc: 'Un cóndor espectral de oro cruza el cielo. Vuela a través de él: superpoder al máximo y aura dorada.', premio: 150 },
        { id: 'RAREZA_CONDOR_FUGAZ', nombre: 'Cóndor Fugaz', donde: 'Campaña y batalla libre', desc: 'Un cóndor dorado cruza la pantalla a toda velocidad. Derríbalo antes de que escape.', premio: 200 },
        { id: 'RAREZA_NUCLEO_PRISMATICO', nombre: 'Núcleo Prismático', donde: 'Campaña y batalla libre', desc: 'Un suministro de arcoíris que aparece muy de vez en cuando: superpoder completo y monedas.', premio: 100 },
        { id: 'RAREZA_AURORA', nombre: 'Aurora austral', donde: 'Mundo 3D', desc: 'Cortinas de luz verde y violeta ondean sobre el campo de batalla.', premio: 60 },
        { id: 'RAREZA_METEOROS', nombre: 'Lluvia de meteoros', donde: 'Mundo 3D', desc: 'Estrellas fugaces atraviesan el cielo durante toda la partida.', premio: 60 },
        { id: 'RAREZA_ECLIPSE', nombre: 'Eclipse total', donde: 'Mundo 3D', desc: 'La luna tapa el sol: el día se vuelve noche y aparece la corona solar.', premio: 80 },
        { id: 'RAREZA_TORMENTA', nombre: 'Tormenta de rayos', donde: 'Mundo 3D', desc: 'Relámpagos caen del cielo. Cuidado: un rayo puede dañarte si pasas cerca.', premio: 80 },
        { id: 'RAREZA_HALO_SOLAR', nombre: 'Halo solar', donde: 'Mundo 3D', desc: 'Un anillo de luz de 22° rodea al sol, como en los días más fríos de los Andes.', premio: 60 }
    ];
    const FENOMENOS = ['RAREZA_AURORA', 'RAREZA_METEOROS', 'RAREZA_ECLIPSE', 'RAREZA_TORMENTA', 'RAREZA_HALO_SOLAR'];

    // Número pseudoaleatorio determinista a partir de un texto (todos los equipos de la sala sacan lo mismo)
    function azarDesde(texto) {
        let h = 2166136261;
        const s = String(texto || '');
        for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
        return function () {
            h += 0x6D2B79F5;
            let t = h;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function rareza(id) { return RAREZAS.find(r => r.id === id) || null; }

    return {
        DEFINICIONES, RAREZAS, FENOMENOS, NIVEL_MINIMO, SEG_SOBRECARGA,
        esCargable, definicion, misilesPorCarga, codificarEvento, decodificarEvento,
        crearCarga, avanzarCarga, nivelFinal, mostrarCarga, ocultarCarga,
        azarDesde, rareza
    };
})();
