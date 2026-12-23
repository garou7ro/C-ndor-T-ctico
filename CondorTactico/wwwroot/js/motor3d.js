// ============================================================================
// CÓNDOR TÁCTICO 3D - MOTOR GRÁFICO WEBGL 2.0 (THREE.JS PBR + FÍSICAS CCD + HUD 3D)
// Renderizado 3D de aeronaves, hangar interactivo, terrenos, jefes, barras de
// salud en espacio de mundo, físicas de proyectiles normalizadas y potenciadores
// ============================================================================

window.Motor3D = (function () {
    let scene, camera, renderer, clock;
    let contextoGraficoPerdido = false;
    let cinematica = null, bahiaHangar = null, vistaArticulo = null;
    let intensidadCinematica = 80, contrasteVisualAlto = false;
    let modoEscena = 'HANGAR'; // 'HANGAR', 'COMBATE' (vista cenital) o 'ARENA' (mundo 3D abierto, arena3d.js)

    // Luces globales
    let luzAmbiente, luzSol, luzPuntoJugador, luzRellenoAeronaves;

    // Grupo del Hangar 3D (Menú Principal / Tienda / Inventario)
    let grupoHangar = null;
    let naveHangarMesh = null;
    let radioEncuadreHangar = 3.8;
    let anilloHangar1 = null;
    let anilloHangar2 = null;
    let anguloCamaraHangar = 0;
    let previsualizacionHangar = null;
    const vistaHangar = { yaw: 0, pitch: 0, zoom: 0, manual: false };

    // Grupo del Mundo 3D de Combate (Relieve Procedural Continuo, Río y Estructuras)
    let grupoMundoCombate = null;
    let chunksTerreno = [];
    let ondasExpansivas3D = [];
    let nivelActivoCombate = 1;

    // Contenedor DOM para barras de salud flotantes de enemigos
    let contenedorBarrasEnemigosDOM = null;

    // ========================================================================
    // CONFIGURACIÓN CENTRALIZADA DE ARQUITECTURA, NIVELES (2M 30S) Y LÍMITES 3D
    // ========================================================================
    const CONFIG_MOTOR = {
        LIMITE_X_JUGADOR: 13.5,
        LIMITE_Z_MIN_JUGADOR: -6.0,
        LIMITE_Z_MAX_JUGADOR: 3.2,
        // Corredor de vuelo 100% despejado: en |x| <= 20.5 el terreno jamás supera Y = -4.8
        MITAD_CORREDOR_SEGURO_X: 20.5,
        TECHO_MAXIMO_VALLE_Y: -4.8,
        PROFUNDIDAD_LECHO_RIO_Y: -9.6,
        DURACION_OBJETIVO_NIVEL_SEG: 150, // 2 minutos y 30 segundos por nivel
        OLEADAS_POR_NIVEL_CAMPANA: 10,
        TIEMPO_TRANSICION_OLEADA_SEG: 1.45
    };

    const CONFIG_NIVELES_CAMPANA = {
        // MAPA 1: VALLE DEL TITICACA (NIVELES 1 Y 2)
        1: {
            nombreZona: 'Valle Sagrado',
            duracionObjetivo: 150,
            totalOleadas: 10,
            velocidadTerreno: 24,
            intervaloMeteoroBase: [6.8, 9.2],
            vidaBaseEnemigo: 38,
            escalaDanoEnemigo: 0.85,
        },
        2: {
            nombreZona: 'Lago Titicaca',
            duracionObjetivo: 150,
            totalOleadas: 10,
            velocidadTerreno: 25,
            intervaloMeteoroBase: [6.0, 8.2],
            vidaBaseEnemigo: 48,
            escalaDanoEnemigo: 0.95,
        },

        // MAPA 2: CAÑÓN DE LA TORMENTA (NIVELES 3 Y 4)
        3: {
            nombreZona: 'Cañón de la Tormenta',
            duracionObjetivo: 150,
            totalOleadas: 10,
            velocidadTerreno: 26,
            intervaloMeteoroBase: [5.4, 7.5],
            vidaBaseEnemigo: 58,
            escalaDanoEnemigo: 1.05,
        },
        4: {
            nombreZona: 'Ojo del Ciclón',
            duracionObjetivo: 150,
            totalOleadas: 10,
            velocidadTerreno: 28,
            intervaloMeteoroBase: [4.8, 6.8],
            vidaBaseEnemigo: 70,
            escalaDanoEnemigo: 1.15,
        },

        // MAPA 3: GLACIAR AUSTRAL (NIVELES 5 Y 6)
        5: {
            nombreZona: 'Glaciar Austral',
            duracionObjetivo: 150,
            totalOleadas: 10,
            velocidadTerreno: 29,
            intervaloMeteoroBase: [4.4, 6.2],
            vidaBaseEnemigo: 82,
            escalaDanoEnemigo: 1.25,
        },
        6: {
            nombreZona: 'Fiordo de la Aurora',
            duracionObjetivo: 150,
            totalOleadas: 10,
            velocidadTerreno: 31,
            intervaloMeteoroBase: [4.0, 5.8],
            vidaBaseEnemigo: 96,
            escalaDanoEnemigo: 1.35,
        },

        // MAPA 4: VOLCÁN EN ERUPCIÓN (NIVELES 7 Y 8)
        7: {
            nombreZona: 'Río de Magma',
            duracionObjetivo: 150,
            totalOleadas: 10,
            velocidadTerreno: 32,
            intervaloMeteoroBase: [3.6, 5.2],
            vidaBaseEnemigo: 110,
            escalaDanoEnemigo: 1.48,
        },
        8: {
            nombreZona: 'Caldera del Averno',
            duracionObjetivo: 150,
            totalOleadas: 10,
            velocidadTerreno: 34,
            intervaloMeteoroBase: [3.2, 4.6],
            vidaBaseEnemigo: 124,
            escalaDanoEnemigo: 1.60,
        },

        // MAPA 5: FORTALEZA ESPACIAL (NIVELES 9 Y 10)
        9: {
            nombreZona: 'Órbita Baja',
            duracionObjetivo: 150,
            totalOleadas: 10,
            velocidadTerreno: 35,
            intervaloMeteoroBase: [2.8, 4.2],
            vidaBaseEnemigo: 140,
            escalaDanoEnemigo: 1.72,
        },
        10: {
            nombreZona: 'Trinchera Apu-Supay',
            duracionObjetivo: 150,
            totalOleadas: 10,
            velocidadTerreno: 38,
            intervaloMeteoroBase: [2.4, 3.6],
            vidaBaseEnemigo: 158,
            escalaDanoEnemigo: 1.88,
        }
    };

    // Caché de geometrías y materiales compartidos en GPU (Cero fugas de memoria por frame)
    const recursosCompartidos3D = {
        inicializado: false,
        geomCilindroUnitario: null,
        geomEsferaUnitaria: null,
        geomHaloOrbe: null,
        geomAnilloOnda: null,
        geomOctaedroItem: null,
        geomToroItem: null,
        geomAnilloPoderFino: null,
        geomAnilloStasis: null,
        matBlancoPuro: null,
        matStasisEMP: null,
        cacheMaterialesGlow: {},
        cacheMaterialesItem: {},
        cacheTexturasTerreno: {}
    };

    function asegurarRecursosCompartidos3D() {
        if (recursosCompartidos3D.inicializado) return;
        recursosCompartidos3D.geomCilindroUnitario = new THREE.CylinderGeometry(1, 1, 1, 10);
        recursosCompartidos3D.geomCilindroUnitario.rotateX(Math.PI / 2);
        recursosCompartidos3D.geomEsferaUnitaria = new THREE.SphereGeometry(1, 14, 12);
        recursosCompartidos3D.geomHaloOrbe = new THREE.RingGeometry(0.82, 1.45, 20);
        recursosCompartidos3D.geomAnilloOnda = new THREE.RingGeometry(0.42, 0.88, 36);
        recursosCompartidos3D.geomOctaedroItem = new THREE.OctahedronGeometry(0.65, 0);
        recursosCompartidos3D.geomToroItem = new THREE.TorusGeometry(0.95, 0.06, 10, 28);
        recursosCompartidos3D.geomAnilloPoderFino = new THREE.TorusGeometry(2.15, 0.022, 10, 48);
        recursosCompartidos3D.geomAnilloStasis = new THREE.TorusGeometry(1.55, 0.055, 8, 28);
        recursosCompartidos3D.geomAnilloStasis.rotateX(Math.PI / 2);
        recursosCompartidos3D.matBlancoPuro = new THREE.MeshBasicMaterial({ color: 0xffffff });
        // Núcleo de los proyectiles: sin niebla (no se funde con el horizonte)
        recursosCompartidos3D.matNucleoProyectil = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
        recursosCompartidos3D.matStasisEMP = new THREE.MeshBasicMaterial({
            color: 0x00e5ff,
            transparent: true,
            opacity: 0.82,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });
        recursosCompartidos3D.inicializado = true;
    }

    function obtenerMaterialGlowCompartido(colorHex, opacidad = 0.88) {
        asegurarRecursosCompartidos3D();
        const clave = `${colorHex}_${opacidad}`;
        if (!recursosCompartidos3D.cacheMaterialesGlow[clave]) {
            recursosCompartidos3D.cacheMaterialesGlow[clave] = new THREE.MeshBasicMaterial({
                color: colorHex,
                transparent: true,
                opacity: opacidad,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
                side: THREE.DoubleSide
            });
        }
        return recursosCompartidos3D.cacheMaterialesGlow[clave];
    }

    // Materiales de proyectil: sin niebla ni tone mapping, para que el tono llegue puro a pantalla
    // (antes el ACES los desaturaba hasta verse blancos y la niebla los teñía con el color del mapa)
    function obtenerMaterialProyectil(colorHex, opacidad) {
        asegurarRecursosCompartidos3D();
        const cache = recursosCompartidos3D.cacheMaterialesProyectil || (recursosCompartidos3D.cacheMaterialesProyectil = {});
        const clave = `${colorHex}_${opacidad}`;
        if (!cache[clave]) {
            cache[clave] = new THREE.MeshBasicMaterial({
                color: colorHex, transparent: true, opacity: opacidad, blending: THREE.AdditiveBlending,
                depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false
            });
        }
        return cache[clave];
    }

    // Contorno oscuro (mezcla normal) bajo los disparos enemigos: la luz aditiva no puede ser más oscura
    // que el fondo, así que sobre nieve o cielos claros solo el contorno aporta contraste de luminancia
    function obtenerMaterialContorno(colorHex) {
        asegurarRecursosCompartidos3D();
        const cache = recursosCompartidos3D.cacheMaterialesContorno || (recursosCompartidos3D.cacheMaterialesContorno = {});
        if (!cache[colorHex]) {
            const c = new THREE.Color(colorHex).multiplyScalar(0.16);
            cache[colorHex] = new THREE.MeshBasicMaterial({
                color: c, transparent: true, opacity: 0.62, depthWrite: false, fog: false, toneMapped: false
            });
        }
        return cache[colorHex];
    }

    // ------------------------------------------------------------------------
    // TEORÍA DEL COLOR DE LOS DISPAROS
    // Cada mapa define un único color de amenaza, complementario de su tono dominante
    // (escenarios.js → amenaza). Todos los disparos enemigos lo usan, de modo que el
    // jugador aprende "este color = peligro" y lo distingue del paisaje. Los disparos
    // propios y aliados nunca comparten tono con la amenaza.
    // ------------------------------------------------------------------------
    // ------------------------------------------------------------------------
    // MULTIJUGADOR: cada piloto es la autoridad sobre su propio avión. Quien dispara
    // solo informa del impacto (HIT); el avión cae únicamente cuando su dueño lo
    // confirma (DOWN). Así dos jugadores nunca pueden "ganar" a la vez.
    // Aviones más resistentes y daño entre pilotos reducido: duelos de 30-60 s.
    // ------------------------------------------------------------------------
    const PVP = { factorVida: 2.2, factorEscudo: 2.0, factorDano: 0.3, vidaRivalIA: 1100, segundosSinSenal: 30 };

    function esModoPvP() {
        return estadoJuego.modalidad === 'Multijugador_1v1' || estadoJuego.modalidad === 'Multijugador_2v2';
    }

    function esModoRed() {
        return !!(estadoJuego.modalidad && estadoJuego.modalidad.startsWith('Multijugador'));
    }

    const COLOR_AMENAZA_DEFECTO = 0xff2bd6;
    const COLOR_PINTURA_DEFECTO = 0x87939d;

    function colorAmenazaActual() {
        return (escenarioActivo && escenarioActivo.colorAmenaza) || COLOR_AMENAZA_DEFECTO;
    }

    // El núcleo conserva siempre la pintura; los rivales añaden un contorno de amenaza.
    function colorDisparoAmistoso(colorHex) {
        return Number.isInteger(colorHex) ? colorHex & 0xffffff : COLOR_PINTURA_DEFECTO;
    }

    // Solo liberar recursos de propiedad exclusiva; los modelos GLTF y cachés se comparten.
    function recursoTemporal(recurso) {
        recurso.userData = recurso.userData || {};
        recurso.userData.temporalCondor = true;
        return recurso;
    }

    function liberarRecursosTemporales(obj) {
        if (!obj) return;
        const liberados = new Set(), firmas = [];
        obj.traverse(n => {
            if (n.userData && n.userData.liberarPersonalizacion) {
                n.userData.liberarPersonalizacion(); delete n.userData.liberarPersonalizacion;
            }
            if (n.userData && n.userData.firmaProyectil) { firmas.push(n); return; }
            const recursos = [n.geometry, ...(Array.isArray(n.material) ? n.material : [n.material])];
            recursos.forEach(r => {
                if (r && r.userData && r.userData.temporalCondor && !liberados.has(r)) {
                    liberados.add(r); r.dispose();
                }
            });
        });
        firmas.forEach(liberarProyectilFirma);
    }

    function retirarTemporal(obj) {
        if (obj && obj.parent) obj.parent.remove(obj);
        liberarRecursosTemporales(obj);
    }

    function liberarMallaTemporal(obj, descartarMaterialClonado = false) {
        if (!obj) return;
        if (descartarMaterialClonado && obj.material && typeof obj.material.dispose === 'function') {
            obj.material.dispose();
        }
    }

    // Entidades de la partida activa
    let estadoJuego = {
        enCurso: false,
        pausado: false,
        terminado: false,
        modalidad: 'CampanaCasual',
        nivel: 1,
        oleada: 1,
        totalOleadas: 10,
        subEscalonOleada: 0,
        refuerzosPendientes: 0,
        temporizadorRefuerzos: 0,
        temporizadorTransicionOleada: 0,
        tiempoMision: 0,
        duracionObjetivoMision: 150,
        enFaseJefe: false,
        faseJefeActual: 1,
        checkpointJefe: false,
        vidasReserva: 1,
        usoReaparicion: false,
        puntos: 0,
        combo: 1,
        comboMax: 1,
        tiempoCombo: 0,
        monedasPartida: 0,
        bajas: 0,
        disparos: 0,
        impactos: 0,
        cargaPoder: 100,
        tiempoPoderActivo: 0,
        duracionMaxPoderActivo: 6.0,
        tiempoInvulnerable: 0,
        duracionMaxInvulnerable: 5.0,
        tiempoEnemigosParalizados: 0,
        duracionMaxParalizados: 4.0,
        tiempoEfectoReparacion: 0,
        colorEfectoReparacion: 0x00e676,
        sacudidaCamara: 0,
        pasoTutorial: 1,
        progresoTutorial: 0
    };

    let jugador = {
        mesh: null,
        x: 0,
        z: 8,
        vx: 0,
        vz: 0,
        vida: 100,
        vidaMax: 100,
        escudo: 50,
        escudoMax: 50,
        cooldownDisparo: 0,
        modeloId: 'NAVE_CONDOR_X',
        colorSkin: COLOR_PINTURA_DEFECTO,
        personalizacion: null,
        velocidadBase: 20,
        cadenciaFactor: 1.0,
        // Maniobra evasiva (tonel / barrel roll) con fotogramas de invulnerabilidad
        tiempoManiobra: 0,
        cooldownManiobra: 0,
        direccionManiobra: 1,
        perfil: null
    };

    // ========================================================================
    // PERFILES DE VUELO POR AERONAVE (CADA AVIÓN SE PILOTA DE FORMA DISTINTA)
    // aceleracion/frenado: respuesta exponencial (1/s); mayor = más ágil
    // ========================================================================
    const PERFILES_VUELO = {
        NAVE_CONDOR_X: { aceleracion: 7.5, frenado: 6.0, factorVelocidad: 1.00, factorCadencia: 1.00, rollMax: 0.62, respuestaRoll: 7.0, cooldownManiobra: 1.55 },
        NAVE_F35:      { aceleracion: 10.5, frenado: 8.5, factorVelocidad: 1.06, factorCadencia: 1.12, rollMax: 0.78, respuestaRoll: 10.0, cooldownManiobra: 1.20 },
        NAVE_F22:      { aceleracion: 8.5, frenado: 5.0, factorVelocidad: 1.14, factorCadencia: 1.00, rollMax: 0.70, respuestaRoll: 8.5, cooldownManiobra: 1.40 },
        NAVE_B2:       { aceleracion: 4.6, frenado: 3.4, factorVelocidad: 0.86, factorCadencia: 0.92, rollMax: 0.34, respuestaRoll: 4.5, cooldownManiobra: 2.10, laseres: 3 },
        // v5.3: aviones con rasgo propio (factorDano, factorCarga del superpoder, regeneración de escudo por segundo)
        NAVE_HALCON:   { aceleracion: 12.5, frenado: 10.0, factorVelocidad: 1.20, factorCadencia: 1.05, rollMax: 0.86, respuestaRoll: 12.0, cooldownManiobra: 0.85 },
        NAVE_VIBORA:   { aceleracion: 9.0, frenado: 7.0, factorVelocidad: 1.08, factorCadencia: 1.05, rollMax: 0.72, respuestaRoll: 9.5, cooldownManiobra: 1.30, factorCarga: 1.4 },
        NAVE_TITAN:    { aceleracion: 4.0, frenado: 3.0, factorVelocidad: 0.80, factorCadencia: 0.85, rollMax: 0.28, respuestaRoll: 4.0, cooldownManiobra: 2.40, laseres: 3, factorDano: 1.25 },
        NAVE_VALKIRIA: { aceleracion: 9.5, frenado: 7.5, factorVelocidad: 1.10, factorCadencia: 1.08, rollMax: 0.70, respuestaRoll: 9.0, cooldownManiobra: 1.30, laseres: 3, regenEscudo: 4 }
    };
    // Identidad, modelos y equilibrio de las dieciséis naves originales.
    Object.assign(PERFILES_VUELO, window.FlotaCondor ? window.FlotaCondor.perfilesClasicos : {});

    const DURACION_MANIOBRA = 0.42;

    // Dificultad global (accesible pero con desafío real)
    const MODIFICADORES_DIFICULTAD = {
        facil:   { dano: 0.65, cadenciaEnemiga: 1.35, punteria: 0.0,  puntos: 0.8 },
        normal:  { dano: 1.00, cadenciaEnemiga: 1.00, punteria: 0.35, puntos: 1.0 },
        dificil: { dano: 1.30, cadenciaEnemiga: 0.80, punteria: 0.70, puntos: 1.3 }
    };
    let dificultadActual = 'normal';
    let intensidadSacudida = 1.0;
    let calidadGrafica = 'alta';
    let perfilVisual = 'cinematico', mostrarRendimiento = false;
    const medidorRendimiento = window.RendimientoCondor ? window.RendimientoCondor.crear() : null;
    let siguienteIndicadorRendimiento = 0;
    let inicioFotogramaAnterior = null;
    let escalaTiempo = 1.0;
    let tiempoCamaraSlowMo = 0;

    function modDificultad() {
        return MODIFICADORES_DIFICULTAD[dificultadActual] || MODIFICADORES_DIFICULTAD.normal;
    }

    // Trauma de cámara: se acumula con impactos y decae; la sacudida es trauma² (curva suave)
    function agregarTrauma(cantidad) {
        if (accesibilidadJuego.reducirMovimiento) return;
        estadoJuego.sacudidaCamara = Math.min(1.0, Math.max(estadoJuego.sacudidaCamara, 0) + cantidad);
    }

    let enemigos = [];
    let proyectiles = [];
    let suministros = [];
    let peligros = [];
    let meteoros3D = [];
    let temporizadorMeteoro = 4.0;
    let temporizadorSuministroMulti = 8.0;
    let remotosRed = {};
    let contadorIdEnemigo = 1;
    let configMultijugador = null;
    let tiempoUltimoEnvioRed = 0;
    // Reloj de red (s): avanza como mucho 0,25 s por fotograma; un atasco local no cuenta como silencio del rival
    let relojRed = 0, ultimoRelojRed = 0;
    function avanzarRelojRed() {
        const ahora = performance.now();
        if (ultimoRelojRed) relojRed += Math.min(0.25, (ahora - ultimoRelojRed) / 1000);
        ultimoRelojRed = ahora;
    }

    // Entrada de usuario (Teclado + Ratón)
    const teclas = window.EntradaJuego ? window.EntradaJuego.teclasCompatibles() : {};
    let ratonX = 0, ratonY = 0, ratonDisparando = false, usarRatonVuelo = false;

    // Mando (Gamepad API): stick analógico, gatillo de disparo y botones de acción
    const mando = { conectado: false, ejeX: 0, ejeY: 0, disparo: false, poder: false, maniobra: false, pausa: false };
    const mandoPrevio = { poder: false, maniobra: false, pausa: false, ping: false, ayuda: false, retirada: false, rescatar: false };

    function aplicarZonaMuerta(v, zona = 0.18) {
        if (Math.abs(v) < zona) return 0;
        return Math.sign(v) * (Math.abs(v) - zona) / (1 - zona);
    }

    function leerMando() {
        mando.conectado = false;
        if (!navigator.getGamepads) return;
        const lista = navigator.getGamepads();
        for (let i = 0; i < lista.length; i++) {
            const gp = lista[i];
            if (!gp || !gp.connected) continue;
            const b = (idx) => !!(gp.buttons[idx] && (gp.buttons[idx].pressed || gp.buttons[idx].value > 0.4));
            mando.conectado = true;
            mando.ejeX = window.EntradaJuego ? window.EntradaJuego.eje('horizontal') : aplicarZonaMuerta(gp.axes[0] || 0);
            mando.ejeY = window.EntradaJuego ? window.EntradaJuego.eje('vertical') : aplicarZonaMuerta(gp.axes[1] || 0);
            if (!window.EntradaJuego && b(14)) mando.ejeX = -1;
            if (!window.EntradaJuego && b(15)) mando.ejeX = 1;
            if (!window.EntradaJuego && b(12)) mando.ejeY = -1;
            if (!window.EntradaJuego && b(13)) mando.ejeY = 1;
            if (window.EntradaJuego) {
                mando.disparo = window.EntradaJuego.boton('disparar'); mando.poder = window.EntradaJuego.boton('poder');
                mando.maniobra = window.EntradaJuego.boton('tonel'); mando.pausa = window.EntradaJuego.boton('pausa');
                mando.poderArena = mando.poder; mando.maniobraArena = mando.maniobra; return;
            }
            mando.disparo = b(0) || b(7);
            mando.poder = b(1) || b(5) || b(3);
            mando.maniobra = b(2) || b(4) || b(6);
            mando.pausa = b(9);
            mando.poderArena = b(1) || b(5);
            mando.maniobraArena = b(2) || b(4);
            return;
        }
    }

    // ========================================================================
    // AUDIO WEBAUDIO SINTETIZADO MULTICANAL (DIFERENCIADO POR ACCIÓN Y PODER)
    // ========================================================================
    let audioCtx = null;
    let volumenEfectos = 0.8;
    let audioSilenciado = false;

    // Bus maestro con compresor: evita saturación cuando coinciden muchas explosiones
    let busMaestro = null;
    let sonidoCondor = null;
    let audioFirmas = null;
    let arsenalVisual = null;
    let audioFueraDeFoco = false;
    let secuenciaEscucha = 0;
    let temporizadorAlarma = 0;
    window.addEventListener('pagehide',()=>{audioFirmas?.destruir();sonidoCondor?.destruir();});

    function detenerAudioEfectos() { audioFirmas?.detener(); sonidoCondor?.detener(); }

    function inicializarAudio() {
        if (!window.SonidoCondor) return;
        if(sonidoCondor?.diagnostico().destruido){audioFirmas=null;audioCtx=busMaestro=null;sonidoCondor=null;}
        if (!sonidoCondor) sonidoCondor = window.SonidoCondor.crear();
        sonidoCondor.configurar(volumenEfectos, audioSilenciado || audioFueraDeFoco || contextoGraficoPerdido);
        audioCtx = sonidoCondor.activar();
        if (audioCtx) sonidoCondor.precalentar();
        if (audioCtx && !audioFirmas && window.ArsenalCondor) {
            busMaestro = sonidoCondor.bus();
            audioFirmas = window.ArsenalCondor.crearAudio(audioCtx, busMaestro);
        }
    }

    function sonarDisparoFirma(modeloId, opciones = {}) {
        if (audioSilenciado || audioFueraDeFoco || contextoGraficoPerdido || volumenEfectos <= .01) return;
        try {
            inicializarAudio();
            if (audioFirmas) audioFirmas.disparar(modeloId, { ...opciones,
                volumen: Math.min(.3, .22 * (opciones.volumen ?? 1)) });
            else sonarEfecto(opciones.sobrecarga ? 'disparo_overdrive' : 'disparo');
        } catch (_) { /* El combate sigue disponible si el dispositivo de audio no responde. */ }
    }

    async function escucharFirmaAvion(modeloId) {
        const secuencia = ++secuenciaEscucha;
        if (modoEscena !== 'HANGAR' || audioSilenciado || volumenEfectos <= .01) return;
        try {
            inicializarAudio();
            // Esta escucha responde a un clic. Los disparos de combate nunca esperan ni se encolan.
            if (audioCtx && audioCtx.state === 'suspended') await audioCtx.resume();
            if (secuencia === secuenciaEscucha && modoEscena === 'HANGAR') sonarDisparoFirma(modeloId, { volumen: .8 });
        } catch (_) { /* Puede no haber un dispositivo de salida disponible. */ }
    }

    function crearProyectilFirma(modeloId, color, opciones = {}) {
        if (!arsenalVisual && window.ArsenalCondor) arsenalVisual = window.ArsenalCondor.crear(THREE);
        if (arsenalVisual) return arsenalVisual.obtener(modeloId, color, {
            ...opciones, reducirDestellos: accesibilidadJuego.reducirDestellos || calidadGrafica === 'baja'
        });
        return crearMallaRayoPlasma(color, opciones.longitud || 2, .08, .24, true, opciones.amenaza);
    }

    function liberarProyectilFirma(mesh) {
        if (arsenalVisual && mesh && mesh.userData.firmaProyectil) arsenalVisual.liberar(mesh);
        else if (mesh && mesh.parent) mesh.parent.remove(mesh);
    }

    function normalizarPersonalizacion(datos) {
        return window.AcabadosCondor ? window.AcabadosCondor.normalizar(datos) : { esquema: 'ESQUEMA_LISO', sticker: 'STICKER_NINGUNO', texto: '' };
    }

    function aplicarPersonalizacionInstancia(instancia, modeloId, color, personalizacion) {
        if (!window.AcabadosCondor) return;
        const acabado = window.AcabadosCondor.aplicar(THREE, instancia, modeloId, color, normalizarPersonalizacion(personalizacion));
        if (acabado && acabado.liberar) instancia.userData.liberarPersonalizacion = () => acabado.liberar();
    }

    // Mezcla compartida: efectos, firmas y turbinas pasan por el mismo bus y limitador.
    function actualizarMotorAudio(activo, factorVelocidad, enManiobra, modeloId = jugador.modeloId, vuelo) {
        if (!sonidoCondor) return;
        sonidoCondor.motor(activo && !audioFueraDeFoco && !contextoGraficoPerdido && !audioSilenciado && volumenEfectos > .01,
            factorVelocidad, enManiobra, modeloId, vuelo);
        sonidoCondor.ambiente(!activo && modoEscena === 'HANGAR' && !audioFueraDeFoco && !audioSilenciado ? 'hangar' : null, .8);
    }

    // Una explosión lejana llega más tarde, más sorda y desde su lado.
    function sonarExplosion(distancia = 0, pan = 0, escala = 1) {
        if (audioSilenciado || audioFueraDeFoco || contextoGraficoPerdido || volumenEfectos <= .01) return;
        try { inicializarAudio(); sonidoCondor?.efecto(escala > .7 ? 'explosion_grande' : 'explosion', { distancia, pan, volumen: Math.min(1, .55 + escala * .45), retraso: Math.min(.9, distancia / 1100) }); } catch (_) { /* Audio opcional. */ }
    }

    function sonarEfecto(tipo) {
        if (audioSilenciado || audioFueraDeFoco || contextoGraficoPerdido || volumenEfectos <= .01) return;
        try { inicializarAudio(); sonidoCondor?.efecto(tipo); } catch (_) { /* Audio opcional. */ }
    }

    function sonarEspecial(tipo, param = 0) {
        if (audioSilenciado || audioFueraDeFoco || contextoGraficoPerdido || volumenEfectos <= .01) return;
        try { inicializarAudio(); sonidoCondor?.efecto(tipo,{carga:param}); } catch (_) { /* Audio opcional. */ }
    }

    // ========================================================================
    // RECURSOS DE TEXTURAS PBR, ENTORNO HDR PROCEDURAL Y RELIEVE GEOLÓGICO
    // ========================================================================
    const cargadorTexturas = new THREE.TextureLoader();
    const promesasTexturas = [];
    function cargarTexturaJuego(ruta) {
        let resolver;
        promesasTexturas.push(new Promise(r => { resolver = r; }));
        // Un fallo de carga no bloquea el arranque: el material queda sin mapa
        return cargadorTexturas.load(ruta, () => resolver(), undefined, () => resolver());
    }
    const texturasJuego = {
        meteoroRoca: cargarTexturaJuego('assets/texturas/textura_meteoro_roca.png'),
        meteoroNormal: cargarTexturaJuego('assets/texturas/textura_meteoro_normal.png'),
        particulaHumo: cargarTexturaJuego('assets/texturas/particula_humo.png'),
        particulaChispa: cargarTexturaJuego('assets/texturas/particula_chispa.png')
    };
    texturasJuego.meteoroRoca.wrapS = THREE.RepeatWrapping;
    texturasJuego.meteoroRoca.wrapT = THREE.RepeatWrapping;
    texturasJuego.meteoroNormal.wrapS = THREE.RepeatWrapping;
    texturasJuego.meteoroNormal.wrapT = THREE.RepeatWrapping;

    // Generador de Mapa de Entorno PBR (PMREM) calibrado para reflejos metálicos nítidos sin lavar los colores base
    function configurarEntornoReflejosPBR() {
        if (!renderer || typeof THREE.PMREMGenerator === 'undefined') return;
        try {
            const pmremGenerator = new THREE.PMREMGenerator(renderer);
            pmremGenerator.compileEquirectangularShader();

            const envScene = new THREE.Scene();
            envScene.background = new THREE.Color(0x19212a);

            // Domo atmosférico controlado
            const hemi = new THREE.HemisphereLight(0x6fa8dc, 0x08101c, 0.52);
            envScene.add(hemi);

            // Bandas especulares compactas para reflejos definidos en cúpulas y bordes de ataque
            const matKey = new THREE.MeshBasicMaterial({ color: 0xf4eee1 });
            const panelKey = new THREE.Mesh(new THREE.PlaneGeometry(25, 12), matKey);
            panelKey.position.set(32, 38, 24);
            panelKey.lookAt(0, 0, 0);
            envScene.add(panelKey);

            const matRim = new THREE.MeshBasicMaterial({ color: 0xb8cddf });
            const panelRim = new THREE.Mesh(new THREE.PlaneGeometry(20, 9), matRim);
            panelRim.position.set(-34, 24, -28);
            panelRim.lookAt(0, 0, 0);
            envScene.add(panelRim);

            const matGold = new THREE.MeshBasicMaterial({ color: 0x73716b });
            const panelGold = new THREE.Mesh(new THREE.PlaneGeometry(10, 6), matGold);
            panelGold.position.set(0, -28, 30);
            panelGold.lookAt(0, 0, 0);
            envScene.add(panelGold);

            const renderTarget = pmremGenerator.fromScene(envScene, 0.04);
            scene.environment = renderTarget.texture;
            pmremGenerator.dispose();
        } catch (e) { }
    }

    // ========================================================================
    // SHADERS GLSL PERSONALIZADOS (PLASMA, ESCUDO FRESNEL Y PROPULSORES)
    // ========================================================================
    const uniformsGlobalesShader = {
        uTime: { value: 0 }
    };

    function crearMaterialPlasmaGLSL(esEnemigo) {
        return new THREE.ShaderMaterial({
            uniforms: {
                uTime: uniformsGlobalesShader.uTime,
                uColorCore: { value: new THREE.Color(0xffffff) },
                uColorEdge: { value: new THREE.Color(esEnemigo ? 0xff1744 : 0x00e5ff) }
            },
            vertexShader: `
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: `
                uniform float uTime;
                uniform vec3 uColorCore;
                uniform vec3 uColorEdge;
                varying vec2 vUv;
                void main() {
                    float diamond = abs(sin((vUv.y * 14.0) - uTime * 28.0));
                    float core = smoothstep(0.0, 0.85, 1.0 - vUv.y) * (0.65 + 0.35 * diamond);
                    vec3 col = mix(uColorEdge, uColorCore, core);
                    float alpha = (1.0 - vUv.y) * (0.75 + 0.25 * sin(uTime * 35.0));
                    gl_FragColor = vec4(col * 1.4, alpha);
                }
            `,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });
    }

    function crearMaterialEscudoFresnelGLSL(colorHex, intensidadBase = 0.24) {
        return new THREE.ShaderMaterial({
            uniforms: {
                uTime: uniformsGlobalesShader.uTime,
                uColor: { value: new THREE.Color(colorHex) },
                uIntensity: { value: intensidadBase }
            },
            vertexShader: `
                varying vec3 vNormal;
                varying vec3 vViewPosition;
                void main() {
                    vNormal = normalize(normalMatrix * normal);
                    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
                    vViewPosition = -mvPosition.xyz;
                    gl_Position = projectionMatrix * mvPosition;
                }
            `,
            fragmentShader: `
                uniform float uTime;
                uniform vec3 uColor;
                uniform float uIntensity;
                varying vec3 vNormal;
                varying vec3 vViewPosition;
                void main() {
                    vec3 normal = normalize(vNormal);
                    vec3 viewDir = normalize(vViewPosition);
                    float fresnel = pow(1.0 - abs(dot(normal, viewDir)), 2.8);
                    float pulse = 0.85 + 0.15 * sin(uTime * 7.0);
                    gl_FragColor = vec4(uColor * 1.6, fresnel * uIntensity * pulse);
                }
            `,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide
        });
    }

    function crearCampoParticulas3D(cantidad, radio, colorHex, tamano = 0.14) {
        const geom = new THREE.BufferGeometry();
        const pos = new Float32Array(cantidad * 3);
        for (let i = 0; i < cantidad; i++) {
            pos[i * 3] = (Math.random() - 0.5) * radio * 2;
            pos[i * 3 + 1] = (Math.random() - 0.2) * radio * 0.8;
            pos[i * 3 + 2] = (Math.random() - 0.5) * radio * 2;
        }
        geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const mat = new THREE.PointsMaterial({
            color: colorHex,
            size: tamano,
            transparent: true,
            opacity: 0.72,
            blending: THREE.AdditiveBlending
        });
        return new THREE.Points(geom, mat);
    }

    // ========================================================================
    // POOL DE PARTÍCULAS REUTILIZABLES (CERO ALOCACIONES NI COMPILACIÓN DE
    // MATERIALES DURANTE EL COMBATE: CHISPAS ADITIVAS + HUMO VOLUMÉTRICO)
    // ========================================================================
    let sistemaParticulas = null;
    function crearPoolParticulas() {
        if (sistemaParticulas) sistemaParticulas.destruir();
        if (!window.ParticulasCondor) return;
        sistemaParticulas = window.ParticulasCondor.crear(THREE, { cantidadChispas: 420, cantidadHumo: 180,
            texturaChispa: texturasJuego.particulaChispa, texturaHumo: texturasJuego.particulaHumo, camara: camera });
        scene.add(sistemaParticulas.grupo);
    }
    function emitirParticula(esHumo, x, y, z, vx, vy, vz, vida, tamIni, tamFin, colorHex, opacidad = .95, arrastre = 1.5, gravedad = 0) {
        if (sistemaParticulas) sistemaParticulas.emitir(esHumo, x, y, z, vx, vy, vz, vida, tamIni, tamFin, colorHex, opacidad, arrastre, gravedad);
    }
    function actualizarPoolParticulas(dt, desplazamientoMundoZ) {
        if (sistemaParticulas) sistemaParticulas.actualizar(dt, desplazamientoMundoZ);
    }
    function vaciarPoolParticulas() {
        if (sistemaParticulas) sistemaParticulas.vaciar();
    }

    // ========================================================================
    // ESTELAS DE CONDENSACIÓN (CONTRAILS) EN PUNTAS DE ALA: CINTA DINÁMICA
    // ========================================================================
    const PUNTOS_ESTELA = 26;

    function crearEstela(colorHex) {
        const geom = new THREE.BufferGeometry();
        const posiciones = new Float32Array(PUNTOS_ESTELA * 2 * 3);
        const colores = new Float32Array(PUNTOS_ESTELA * 2 * 3);
        const indices = [];
        for (let i = 0; i < PUNTOS_ESTELA - 1; i++) {
            const a = i * 2, b = i * 2 + 1, c = (i + 1) * 2, d = (i + 1) * 2 + 1;
            indices.push(a, b, c, b, d, c);
        }
        geom.setIndex(indices);
        geom.setAttribute('position', new THREE.BufferAttribute(posiciones, 3));
        geom.setAttribute('color', new THREE.BufferAttribute(colores, 3));
        const mat = new THREE.MeshBasicMaterial({
            vertexColors: true,
            transparent: true,
            opacity: 1.0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide
        });
        const mesh = new THREE.Mesh(geom, mat);
        mesh.frustumCulled = false;
        mesh.renderOrder = 6;
        return { mesh, puntos: [], color: new THREE.Color(colorHex), intensidad: 0 };
    }

    function actualizarEstela(estela, x, y, z, ancho, intensidadObjetivo, dt, desplazamientoMundoZ) {
        estela.intensidad += (intensidadObjetivo - estela.intensidad) * Math.min(1, dt * 6);
        // Los puntos antiguos se desplazan con el mundo (el aire "fluye" hacia atrás)
        for (let i = 0; i < estela.puntos.length; i++) {
            estela.puntos[i].z += desplazamientoMundoZ;
        }
        estela.puntos.unshift({ x, y, z });
        if (estela.puntos.length > PUNTOS_ESTELA) estela.puntos.length = PUNTOS_ESTELA;

        const pos = estela.mesh.geometry.attributes.position.array;
        const col = estela.mesh.geometry.attributes.color.array;
        const n = estela.puntos.length;
        for (let i = 0; i < PUNTOS_ESTELA; i++) {
            const p = estela.puntos[Math.min(i, n - 1)];
            const t = i / (PUNTOS_ESTELA - 1);
            const w = ancho * (1 - t);
            const k = i * 6;
            pos[k] = p.x - w; pos[k + 1] = p.y; pos[k + 2] = p.z;
            pos[k + 3] = p.x + w; pos[k + 4] = p.y; pos[k + 5] = p.z;
            const brillo = (i < n ? (1 - t) * (1 - t) : 0) * estela.intensidad;
            col[k] = col[k + 3] = estela.color.r * brillo;
            col[k + 1] = col[k + 4] = estela.color.g * brillo;
            col[k + 2] = col[k + 5] = estela.color.b * brillo;
        }
        estela.mesh.geometry.attributes.position.needsUpdate = true;
        estela.mesh.geometry.attributes.color.needsUpdate = true;
    }

    // ========================================================================
    // LÍNEAS DE VELOCIDAD ATMOSFÉRICAS (PERCEPCIÓN DE MOVIMIENTO A ALTA VELOCIDAD)
    // ========================================================================
    let lineasVelocidad = null;
    const CANT_LINEAS_VELOCIDAD = 60;

    function crearLineasVelocidad() {
        const geom = new THREE.BufferGeometry();
        const pos = new Float32Array(CANT_LINEAS_VELOCIDAD * 2 * 3);
        const datos = [];
        for (let i = 0; i < CANT_LINEAS_VELOCIDAD; i++) {
            datos.push({
                x: (Math.random() - 0.5) * 46,
                y: -2.5 + Math.random() * 9,
                z: -70 + Math.random() * 95,
                largo: 1.8 + Math.random() * 3.5,
                vel: 0.9 + Math.random() * 0.5
            });
        }
        geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const mat = new THREE.LineBasicMaterial({
            color: 0xcfefff,
            transparent: true,
            opacity: 0.16,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });
        const lineas = new THREE.LineSegments(geom, mat);
        lineas.frustumCulled = false;
        lineas.userData.datos = datos;
        return lineas;
    }

    function actualizarLineasVelocidad(dt, velMundo, factorExtra) {
        if (!lineasVelocidad) return;
        const datos = lineasVelocidad.userData.datos;
        const pos = lineasVelocidad.geometry.attributes.position.array;
        for (let i = 0; i < datos.length; i++) {
            const d = datos[i];
            d.z += velMundo * d.vel * 1.6 * (1 + factorExtra) * dt;
            if (d.z > 26) {
                d.z = -70 - Math.random() * 20;
                d.x = (Math.random() - 0.5) * 46;
            }
            const largo = d.largo * (1 + factorExtra * 1.8);
            const k = i * 6;
            pos[k] = d.x; pos[k + 1] = d.y; pos[k + 2] = d.z;
            pos[k + 3] = d.x; pos[k + 4] = d.y; pos[k + 5] = d.z - largo;
        }
        lineasVelocidad.geometry.attributes.position.needsUpdate = true;
        lineasVelocidad.material.opacity = 0.05 + factorExtra * 0.16;
    }

    // ========================================================================
    // RETROALIMENTACIÓN DE IMPACTO EN AERONAVES (DESTELLO EMISIVO) Y CACHÉ DE NODOS
    // ========================================================================
    function obtenerNodosCacheados(root) {
        if (root.userData.nodosCache) return root.userData.nodosCache;
        const cache = { materiales: [], propulsor: null, nucleoJefe: null, haloEMP: null, cargaDisparo: null };
        root.traverse(node => {
            if (node.name === 'propulsor' && !cache.propulsor) cache.propulsor = node;
            if (node.name === 'nucleoJefe' && !cache.nucleoJefe) cache.nucleoJefe = node;
            if (node.name === 'haloEMP') cache.haloEMP = node;
            if (node.name === 'cargaDisparo') cache.cargaDisparo = node;
            if (node.isMesh && node.material && node.material.emissive && !node.material.isShaderMaterial) {
                cache.materiales.push({ mat: node.material, emisivoBase: node.material.emissive.getHex(), intensidadBase: node.material.emissiveIntensity || 0 });
            }
        });
        root.userData.nodosCache = cache;
        return cache;
    }

    // Los nodos de efectos (escudos, anillos) son hijos directos del root y sobreviven al reemplazo del GLB
    function obtenerNodoNombrado(root, nombre) {
        const mapa = root.userData.nodosEfecto || (root.userData.nodosEfecto = {});
        if (!(nombre in mapa)) mapa[nombre] = root.getObjectByName(nombre) || null;
        return mapa[nombre];
    }

    function aplicarDestelloImpacto(root, intensidad) {
        const cache = obtenerNodosCacheados(root);
        for (let i = 0; i < cache.materiales.length; i++) {
            const m = cache.materiales[i];
            if (intensidad > 0.01) {
                m.mat.emissive.setRGB(1, 0.92, 0.85);
                m.mat.emissiveIntensity = m.intensidadBase + intensidad * 1.6;
            } else {
                m.mat.emissive.setHex(m.emisivoBase);
                m.mat.emissiveIntensity = m.intensidadBase;
            }
        }
    }

    // ========================================================================
    // GESTOR DE MODELOS GLTF / GLB ORIGINALES (RECURSOS LOCALES)
    // ========================================================================
    const cargadorGLTF = typeof THREE.GLTFLoader !== 'undefined' ? new THREE.GLTFLoader() : null;
    const cacheModelosGLTF = {};
    const rutasModelosGLB = {
        'NAVE_CONDOR_X': 'assets/modelos/Condor_X.glb',
        'NAVE_F35': 'assets/modelos/F35_Lightning_II.glb',
        'NAVE_B2': 'assets/modelos/B2_Spirit.glb',
        'NAVE_F22': 'assets/modelos/F22_Raptor.glb',
        'NAVE_ENEMIGO_LIGERO': 'assets/modelos/Enemigo_Ligero.glb',
        'NAVE_ENEMIGO_ATAQUE': 'assets/modelos/Enemigo_Ataque.glb',
        'NAVE_ENEMIGO_PESADO': 'assets/modelos/Enemigo_Pesado.glb',
        'NAVE_JEFE_VALKIRIA': 'assets/modelos/Valkiria_Boss.glb',
        'NAVE_JEFE_INTERCEPTOR': 'assets/modelos/Jefe_Interceptor.glb',
        'NAVE_JEFE_FORTALEZA': 'assets/modelos/Valkiria_Boss.glb',
        'NAVE_JEFE_ORBITAL': 'assets/modelos/Jefe_Orbital.glb',
        'ASTEROIDE_VOLCANICO': 'assets/modelos/Asteroide_Volcanico.glb',
        'ITEM_ESCUDO': 'assets/modelos/Item_Escudo.glb',
        'ITEM_REPARACION': 'assets/modelos/Item_Reparacion.glb',
        'MISIL_TACTICO': 'assets/modelos/Misil_Tactico.glb'
    };

    const ESCALAS_MODELOS_GLB = {
        'NAVE_CONDOR_X': 0.78,
        'NAVE_F35': 0.74,
        'NAVE_B2': 0.62,
        'NAVE_F22': 0.72,
        'NAVE_ENEMIGO_LIGERO': 0.60,
        'NAVE_ENEMIGO_ATAQUE': 0.64,
        'NAVE_ENEMIGO_PESADO': 0.70,
        'NAVE_JEFE_VALKIRIA': 0.70,
        'NAVE_JEFE_INTERCEPTOR': 0.70, 'NAVE_JEFE_FORTALEZA': 0.70, 'NAVE_JEFE_ORBITAL': 0.70
    };

    Object.assign(rutasModelosGLB, window.FlotaCondor ? window.FlotaCondor.rutas : {});
    Object.assign(ESCALAS_MODELOS_GLB, window.FlotaCondor ? window.FlotaCondor.escalas : {});

    function calibrarMaterialesInstanciaGLB(instancia, modeloId, colorSkinHex, esEnemigo, esElite) {
        instancia.traverse(node => {
            if (node.name === 'tren_aterrizaje') node.visible = false;
            if (!node.isMesh || !node.material) return;
            node.castShadow = true; node.receiveShadow = true;
            const calibrar = original => {
                const mat = recursoTemporal(original.clone());
                const nombre = (mat.name || '').toLowerCase();
                const moderno = /^(casco_|panel_|radomo_|metal_|canopy_|trim_|emision_)/.test(nombre);
                const cristal = /canopy|glass|visor/.test(nombre);
                const casco = nombre.startsWith('casco_');
                const acento = nombre.startsWith('trim_') || (!moderno && /plasma|cyan|trim/.test(nombre));
                // Respetar rugosidad, metal, opacidad y acabado del GLB. Furtivo mate no es cromo.
                ['map','normalMap','roughnessMap','metalnessMap','emissiveMap'].forEach(clave => {
                    if (mat[clave]) mat[clave].anisotropy = Math.min(4, renderer ? renderer.capabilities.getMaxAnisotropy() : 4);
                });
                if (cristal) {
                    mat.envMapIntensity = moderno ? 1.05 : 1.2;
                    if (!moderno) { mat.metalness = Math.min(mat.metalness || 0, .35); mat.roughness = Math.max(.07, mat.roughness || .07); }
                } else if (mat.envMapIntensity !== undefined) {
                    mat.envMapIntensity = moderno ? .7 : .85;
                }
                if ((casco || acento) && !esEnemigo && Number.isInteger(colorSkinHex)) {
                    // Casco amplio y bandas contrastantes: la pintura se reconoce a distancia.
                    // Paneles, ópticas y metal conservan sus materiales originales.
                    mat.color.setHex(colorSkinHex & 0xffffff);
                    if(moderno) mat.color.convertSRGBToLinear();
                    if (nombre.startsWith('trim_')) mat.color.lerp(new THREE.Color(0xffffff), .08);
                    const pintura=window.AcabadosCondor?.pinturaPorColor?.(colorSkinHex & 0xffffff);
                    if(casco&&pintura){mat.roughness=pintura.rugosidad;mat.metalness=pintura.metalizado;}
                    if (!moderno && mat.emissive && mat.emissiveIntensity > 0) mat.emissive.setHex(colorSkinHex & 0xffffff);
                }
                if (esEnemigo && esElite && /crimson|amber|trim/.test(nombre)) {
                    mat.color.setHex(0xffb800);
                    if (mat.emissive) { mat.emissive.setHex(0xff9100); mat.emissiveIntensity = .8; }
                }
                return mat;
            };
            node.material = Array.isArray(node.material) ? node.material.map(calibrar) : calibrar(node.material);
            const nombreNodo = node.name.toLowerCase();
            const materiales = Array.isArray(node.material) ? node.material : [node.material];
            if (/flame|thruster/.test(nombreNodo) || materiales.some(m => (m.name || '').toLowerCase().startsWith('emision_'))) node.name = 'propulsor';
            if (nombreNodo.includes('core')) node.name = 'nucleoJefe';
        });
    }

    function adjuntarNodosEfectosAeronave(root, colorAcento, esEnemigo, esJefe, modeloId) {
        asegurarRecursosCompartidos3D();
        if (!esEnemigo) {
            // 1. Escudo energético conformal Fresnel (sutil para no lavar el detalle PBR del caza)
            const escudoConformal = new THREE.Mesh(
                recursoTemporal(new THREE.SphereGeometry(2.25, 22, 16)),
                recursoTemporal(crearMaterialEscudoFresnelGLSL(colorAcento, 0.06))
            );
            escudoConformal.scale.set(1.06, 0.28, 1.02);
            escudoConformal.name = 'burbujaEscudo';
            root.add(escudoConformal);

            // 2. Anillo orbital perimetral fino de Escudo Invencible (bajo el plano alar para no tapar la nave)
            const matAnilloEscudo = obtenerMaterialGlowCompartido(0x00e676, 0.42);
            const anilloEscudoActivo = new THREE.Mesh(recursosCompartidos3D.geomAnilloPoderFino, matAnilloEscudo);
            anilloEscudoActivo.scale.set(1.08, 1.08, 1.0);
            anilloEscudoActivo.position.y = -0.22;
            anilloEscudoActivo.rotation.x = Math.PI / 2;
            anilloEscudoActivo.visible = false;
            anilloEscudoActivo.name = 'anilloEscudoActivo';
            root.add(anilloEscudoActivo);

            // 3. Anillo fino y nodos de Sobrecarga de Armas (visible al activar PODER_OVERDRIVE / Fuego Triple)
            const grupoOverdrive = new THREE.Group();
            grupoOverdrive.name = 'grupoOverdriveArmas';
            grupoOverdrive.position.y = -0.20;
            grupoOverdrive.visible = false;

            const matOroGlow = obtenerMaterialGlowCompartido(0xffb800, 0.45);
            const haloOverdrive = new THREE.Mesh(recursosCompartidos3D.geomAnilloPoderFino, matOroGlow);
            haloOverdrive.scale.set(0.92, 0.92, 1.0);
            haloOverdrive.rotation.x = Math.PI / 2;
            grupoOverdrive.add(haloOverdrive);

            [-1.45, 1.45].forEach(wx => {
                const orbeArma = new THREE.Mesh(recursosCompartidos3D.geomEsferaUnitaria, matOroGlow);
                orbeArma.scale.set(0.12, 0.12, 0.28);
                orbeArma.position.set(wx, 0.18, -0.75);
                grupoOverdrive.add(orbeArma);
            });
            root.add(grupoOverdrive);

            // 4. Anillo holográfico fino de Reparación / Recarga al recoger suministros
            const matReparacion = obtenerMaterialGlowCompartido(0x00e676, 0.50);
            const anilloReparacion = new THREE.Mesh(recursosCompartidos3D.geomAnilloPoderFino, matReparacion);
            anilloReparacion.scale.set(0.95, 0.95, 1.0);
            anilloReparacion.rotation.x = Math.PI / 2;
            anilloReparacion.visible = false;
            anilloReparacion.name = 'anilloReparacion';
            root.add(anilloReparacion);
        } else {
            // Anillo electromagnético de parálisis EMP (visible cuando PODER_EMP congela enemigos)
            const haloEMP = new THREE.Mesh(recursosCompartidos3D.geomAnilloStasis, recursosCompartidos3D.matStasisEMP);
            const escalaEMP = esJefe ? 2.6 : (modeloId === 'NAVE_ENEMIGO_PESADO' ? 1.35 : 0.95);
            haloEMP.scale.set(escalaEMP, escalaEMP, escalaEMP);
            haloEMP.position.y = 0.15;
            haloEMP.visible = false;
            haloEMP.name = 'haloEMP';
            root.add(haloEMP);

            // Indicador de carga de disparo (telegrafía el ataque para permitir esquivarlo con justicia)
            const cargaDisparo = new THREE.Mesh(recursosCompartidos3D.geomEsferaUnitaria, obtenerMaterialGlowCompartido(colorAcento, 0.9));
            cargaDisparo.position.set(0, 0.35, esJefe ? 2.4 : 1.55);
            cargaDisparo.scale.set(0.001, 0.001, 0.001);
            cargaDisparo.visible = false;
            cargaDisparo.name = 'cargaDisparo';
            root.add(cargaDisparo);


        }
    }

    // Carga y procesa los GLB del catálogo en paralelo; resuelve siempre (un modelo fallido usa el respaldo procedural)
    function precargarModelosGLB(alCargarModelo) {
        if (!cargadorGLTF) {
            console.warn('[GLTF Loader] THREE.GLTFLoader no está definido en tiempo de ejecución.');
            return Promise.resolve();
        }
        const ids = Object.keys(rutasModelosGLB);
        return Promise.all(ids.map(id => new Promise(resolve => {
            const ruta = rutasModelosGLB[id];
            cargadorGLTF.load(ruta, (gltf) => {
                const modelo = gltf.scene;
                modelo.traverse((node) => {
                    if (node.isMesh) {
                        node.castShadow = true;
                        node.receiveShadow = true;
                        if (node.name.toLowerCase().includes('flame') || node.name.toLowerCase().includes('thruster')) {
                            node.name = 'propulsor';
                        }
                        if (node.name.toLowerCase().includes('core')) {
                            node.name = 'nucleoJefe';
                        }
                    }
                });
                cacheModelosGLTF[id] = modelo;
                if (alCargarModelo) alCargarModelo(id, true);
                resolve();
            }, undefined, (err) => {
                console.warn('[GLTF Loader] Error al cargar ' + ruta + ':', err);
                if (alCargarModelo) alCargarModelo(id, false);
                resolve();
            });
        })));
    }

    // ========================================================================
    // INSTANCIAS PBR DE LA FLOTA, ENEMIGOS Y JEFES
    // ========================================================================
    function crearModeloAeronave3D(modeloIdPedido, colorHex, esEnemigo = false, esJefe = false, esElite = false, personalizacion = null) {
        const root = new THREE.Group();
        const modeloId = modeloIdPedido;
        const escalaModelo = ESCALAS_MODELOS_GLB[modeloId] || 0.78;

        const colorPrimario = esEnemigo
            ? (esJefe ? 0x252a36 : 0x364052)
            : 0x182436;
        const colorAcento = esEnemigo
            ? (esJefe ? 0xff1744 : (esElite ? 0xffb800 : 0xff2d55))
            : (colorHex || 0x00dcff);
        const colorOro = 0xffb800;

        // Si el modelo GLTF reconstruido en Blender ya está en caché, instanciarlo con PBR completo
        if (cacheModelosGLTF[modeloId]) {
            const instancia = cacheModelosGLTF[modeloId].clone(true);
            const s = escalaModelo;
            instancia.scale.set(s, s, s);
            calibrarMaterialesInstanciaGLB(instancia, modeloId, colorHex, esEnemigo, esElite);
            if (!esEnemigo) aplicarPersonalizacionInstancia(instancia, modeloId, colorHex, personalizacion);

            if (esEnemigo) {
                instancia.rotation.y = Math.PI;
            }
            root.add(instancia);
            adjuntarNodosEfectosAeronave(root, colorAcento, esEnemigo, esJefe, modeloId);
            return root;
        }

        // Si aún está cargando desde disco, conectar callback para reemplazar malla provisional al terminar
        if (!cacheModelosGLTF[modeloId] && cargadorGLTF && rutasModelosGLB[modeloId]) {
            cargadorGLTF.load(rutasModelosGLB[modeloId], (gltf) => {
                const modelo = gltf.scene;
                cacheModelosGLTF[modeloId] = modelo;
                if (root && root.parent) {
                    root.userData.nodosCache = null;
                    const nombresPreservar = ['burbujaEscudo', 'escudoJefe', 'anilloEscudoActivo', 'grupoOverdriveArmas', 'anilloReparacion', 'haloEMP', 'cargaDisparo'];
                    const hijosARemover = root.children.filter(c => !nombresPreservar.includes(c.name));
                    hijosARemover.forEach(h => retirarTemporal(h));

                    const nuevaInst = modelo.clone(true);
                    const sc = escalaModelo;
                    nuevaInst.scale.set(sc, sc, sc);
                    calibrarMaterialesInstanciaGLB(nuevaInst, modeloId, colorHex, esEnemigo, esElite);
                    if (!esEnemigo) aplicarPersonalizacionInstancia(nuevaInst, modeloId, colorHex, personalizacion);
                    if (esEnemigo) {
                        nuevaInst.rotation.y = Math.PI;
                    }
                    root.add(nuevaInst);
                }
            });
        }

        // Respaldo procedural inmediato mientras termina la lectura asíncrona del primer frame
        const matCasco = new THREE.MeshStandardMaterial({
            color: colorPrimario,
            metalness: 0.45,
            roughness: 0.35
        });
        const matAcento = new THREE.MeshStandardMaterial({
            color: colorAcento,
            emissive: colorAcento,
            emissiveIntensity: 0.75,
            metalness: 0.65,
            roughness: 0.2
        });
        const matOro = new THREE.MeshStandardMaterial({
            color: colorOro,
            emissive: 0xff9100,
            emissiveIntensity: 0.4,
            metalness: 0.9,
            roughness: 0.15
        });
        const matCabina = new THREE.MeshPhysicalMaterial({
            color: esEnemigo ? 0xff1744 : 0xffb300,
            emissive: esEnemigo ? 0xaa0022 : 0x774400,
            emissiveIntensity: 0.45,
            metalness: 0.9,
            roughness: 0.08,
            clearcoat: 1.0
        });
        const matPlasma = crearMaterialPlasmaGLSL(esEnemigo);

        const geomAguja = new THREE.ConeGeometry(0.38, 3.6, 10);
        geomAguja.rotateX(-Math.PI / 2);
        const aguja = new THREE.Mesh(geomAguja, matCasco);
        root.add(aguja);

        const geomAlas = new THREE.BoxGeometry(3.8, 0.1, 1.4);
        const alas = new THREE.Mesh(geomAlas, matAcento);
        root.add(alas);

        const cabina = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), matCabina);
        cabina.scale.set(0.8, 0.6, 1.8);
        cabina.position.set(0, 0.24, -0.5);
        root.add(cabina);

        const llama = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1.1, 10), matPlasma);
        llama.rotateX(Math.PI / 2);
        llama.position.set(0, 0, 1.8);
        llama.name = 'propulsor';
        root.add(llama);

        if (esEnemigo && !esJefe) {
            root.rotation.y = Math.PI;
        }
        root.traverse(o => {
            if (o.geometry) recursoTemporal(o.geometry);
            if (o.material) recursoTemporal(o.material);
        });
        adjuntarNodosEfectosAeronave(root, colorAcento, esEnemigo, esJefe, modeloId);
        return root;
    }

    // ========================================================================
    // MODELO Y GENERACIÓN DE METEOROS / ASTEROIDES SÓLIDOS 3D (SIN HUECOS)
    // ========================================================================
    function crearMallaMeteoro3D(radio) {
        const grupo = new THREE.Group();

        if (cacheModelosGLTF['ASTEROIDE_VOLCANICO']) {
            const ast = cacheModelosGLTF['ASTEROIDE_VOLCANICO'].clone(true);
            ast.scale.set(radio * 0.95, radio * 0.95, radio * 0.95);
            ast.traverse(node => {
                if (node.isMesh && node.material) {
                    node.castShadow = true;
                    node.receiveShadow = true;
                    node.material = recursoTemporal(node.material.clone());
                    node.material.metalness = Math.min(node.material.metalness, 0.12);
                    node.material.roughness = Math.max(node.material.roughness, 0.82);
                    if (node.material.emissive) {
                        node.material.emissive.setHex(0xff5500);
                        node.material.emissiveIntensity = 0.0;
                    }
                    aplicarTinteMeteoro(node.material);
                }
            });
            ast.name = 'rocaMeteoro';
            grupo.add(ast);
            return grupo;
        }

        // Fallback procedural si aún no cargó el modelo GLB
        const geom = recursoTemporal(new THREE.IcosahedronGeometry(radio, 3));
        const pos = geom.attributes.position;
        const count = pos.count;
        const v = new THREE.Vector3();

        for (let i = 0; i < count; i++) {
            v.fromBufferAttribute(pos, i);
            const normDir = v.clone().normalize();
            const deform = Math.sin(normDir.x * 3.2 + normDir.z * 2.0) * 0.12 +
                           Math.cos(normDir.y * 3.0 - normDir.x * 2.2) * 0.08;
            v.multiplyScalar(1.0 + deform);
            pos.setXYZ(i, v.x, v.y, v.z);
        }
        geom.computeVertexNormals();

        const matRoca = new THREE.MeshStandardMaterial({
            map: texturasJuego.meteoroRoca,
            normalMap: texturasJuego.meteoroNormal,
            normalScale: new THREE.Vector2(1.8, 1.8),
            roughness: 0.88,
            metalness: 0.05,
            emissive: 0xff5500,
            emissiveIntensity: 0.0
        });

        recursoTemporal(matRoca);
        aplicarTinteMeteoro(matRoca);
        const roca = new THREE.Mesh(geom, matRoca);
        roca.name = 'rocaMeteoro';
        grupo.add(roca);
        return grupo;
    }

    function aplicarTinteMeteoro(material) {
        const tinte = escenarioActivo && escenarioActivo.tinteMeteoro;
        material.userData.emisivoBase = 0;
        if (!tinte) return;
        if (tinte.color) material.color.setHex(tinte.color).convertSRGBToLinear();
        if (tinte.emisivo && material.emissive) material.emissive.setHex(tinte.emisivo);
        if (tinte.brillo) { material.emissiveIntensity = tinte.brillo; material.userData.emisivoBase = tinte.brillo; }
        if (typeof tinte.metal === 'number') { material.metalness = tinte.metal; material.roughness = 0.45; }
    }

    function desplegarMeteoro3D(posXForzado = null, posZForzado = null) {
        if (!grupoMundoCombate) return;
        const radio = 1.45 + Math.random() * 0.95;
        const mesh = crearMallaMeteoro3D(radio);
        const esMulti = estadoJuego.modalidad && estadoJuego.modalidad.startsWith('Multijugador');

        let posX, posZ, vx, vz;

        if (esMulti && posXForzado === null) {
            // EN MODO MULTIJUGADOR: Los meteoros/obstáculos entran lateralmente desde los flancos
            const vieneDeLaIzquierda = Math.random() < 0.5;
            posX = vieneDeLaIzquierda ? -26.0 : 26.0;
            posZ = -22.0 + Math.random() * 24.0; // En la zona activa de dogfight [-22, +2]
            vx = vieneDeLaIzquierda ? (13.5 + Math.random() * 7.5) : -(13.5 + Math.random() * 7.5);
            vz = (Math.random() - 0.5) * 3.6;
        } else {
            posX = (typeof posXForzado === 'number') ? posXForzado : ((Math.random() - 0.5) * 22);
            posZ = (typeof posZForzado === 'number') ? posZForzado : -70;
            vx = (Math.random() - 0.5) * 2.4;
            vz = 15.5 + Math.random() * 3.5;
        }

        mesh.position.set(posX, 0, posZ);
        grupoMundoCombate.add(mesh);

        const vidaMeteoro = Math.round(180 + radio * 90);
        meteoros3D.push({
            idCoop: contadorEntidadCoop++,
            mesh: mesh,
            x: posX,
            z: posZ,
            vx: vx,
            vz: vz,
            rotX: (Math.random() - 0.5) * 2.0,
            rotY: (Math.random() - 0.5) * 2.0,
            radio: radio,
            vida: vidaMeteoro,
            vidaMax: vidaMeteoro,
            tiempoImpactoFlash: 0
        });

        const elAlerta = document.getElementById('hud-alerta-peligro');
        if (elAlerta) {
            const txtAlerta = document.getElementById('hud-alerta-peligro-txt');
            if (txtAlerta) txtAlerta.textContent = (escenarioActivo && escenarioActivo.tinteMeteoro && escenarioActivo.tinteMeteoro.metal) ? 'Chatarra espacial en trayectoria' : 'Meteoro en trayectoria';
            elAlerta.classList.remove('oculta');
            clearTimeout(elAlerta._timer);
            elAlerta._timer = setTimeout(() => elAlerta.classList.add('oculta'), 1600);
        }
        sonarEfecto('peligro');
    }

    // ========================================================================
    // INICIALIZACIÓN DEL MOTOR THREE.JS Y ESCENAS 3D
    // ========================================================================
    const metricasInicializacion = {};
    function inicializar(canvasElement) {
        let tSeccion = performance.now();
        const medirSeccion = (nombre) => { const ahora = performance.now(); metricasInicializacion[nombre] = Math.round(ahora - tSeccion); tSeccion = ahora; };
        clock = new THREE.Clock();
        scene = new THREE.Scene();
        scene.background = new THREE.Color(0x040914);
        scene.fog = new THREE.FogExp2(0x061022, 0.014);

        camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 280);

        renderer = new THREE.WebGLRenderer({
            canvas: canvasElement,
            antialias: true,
            alpha: false,
            powerPreference: 'high-performance',
            precision: 'highp',
            depth: true,
            stencil: false,
            preserveDrawingBuffer: false
        });
        canvasElement.addEventListener('webglcontextlost', evento => {
            evento.preventDefault(); contextoGraficoPerdido = true; acumuladorFisica = 0;
            detenerAudioEfectos();
            actualizarMotorAudio(false, 0, false);
            enemigos.filter(e => e.esJefe).forEach(en => {
                limpiarAmenazasJefe(en); limpiarProyectilesJefe(en);
                if (!esClienteCooperativo() && en.jefe) Object.assign(en.jefe, { etapa: 'transicion', restante: 1.5, duracion: 1.5, plan: null });
            });
        });
        canvasElement.addEventListener('webglcontextrestored', () => {
            contextoGraficoPerdido = false; acumuladorFisica = 0; if (clock) clock.getDelta();
            if (window.EntradaJuego) window.EntradaJuego.limpiar();
            // Los mapas de reflejos viven solo en la GPU: hay que volver a calcularlos.
            const enHangar = !!entornoGeneral; entornoGeneral = null; configurarEntornoReflejosPBR();
            if (enHangar) { entornoGeneral = scene.environment; scene.environment = bahiaHangar.atmosfera.crearEntorno(renderer, true) || entornoGeneral; }
            else if (bahiaHangar && bahiaHangar.atmosfera) bahiaHangar.atmosfera.crearEntorno(renderer, true);
            if (window.AmbienteVueloCondor) window.AmbienteVueloCondor.restaurar(serviciosArena());
        });
        renderer.setSize(window.innerWidth, window.innerHeight);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.outputEncoding = THREE.sRGBEncoding;
        renderer.toneMappingExposure = 0.96;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        if (window.CinematicaCondor) cinematica = window.CinematicaCondor.crear(renderer);
        medirSeccion('initContextoWebGLMs');

        configurarEntornoReflejosPBR();
        medirSeccion('initReflejosPBRMs');

        luzAmbiente = new THREE.HemisphereLight(0xd8ecff, 0x0e1826, 0.85);
        scene.add(luzAmbiente);

        luzSol = new THREE.DirectionalLight(0xfff6e8, 1.38);
        luzSol.position.set(22, 42, 20);
        // Sombras proyectadas de las aeronaves sobre el terreno: referencia clave de profundidad en vista cenital
        luzSol.castShadow = true;
        luzSol.shadow.mapSize.set(2048, 2048);
        luzSol.shadow.camera.left = -34;
        luzSol.shadow.camera.right = 34;
        luzSol.shadow.camera.top = 46;
        luzSol.shadow.camera.bottom = -46;
        luzSol.shadow.camera.near = 5;
        luzSol.shadow.camera.far = 110;
        luzSol.shadow.bias = -0.0006;
        luzSol.shadow.normalBias = 0.04;
        scene.add(luzSol);

        luzPuntoJugador = new THREE.PointLight(0x00e5ff, 1.15, 20);
        luzPuntoJugador.position.set(0, 3, 8);
        scene.add(luzPuntoJugador);

        luzRellenoAeronaves = new THREE.DirectionalLight(0xaad4ff, 0.65);
        luzRellenoAeronaves.position.set(-18, 45, 12);
        scene.add(luzRellenoAeronaves);

        medirSeccion('initLucesMs');
        crearPoolParticulas();
        lineasVelocidad = crearLineasVelocidad();
        lineasVelocidad.visible = false;
        scene.add(lineasVelocidad);
        aplicarCalidadGrafica();

        medirSeccion('initParticulasMs');
        construirEscenaHangar3D();
        medirSeccion('initHangarMs');
        construirEscenaCombate3D(1);
        medirSeccion('initEscenaCombateMs');
        activarModoHangar();

        configurarEventosEntrada();

        window.addEventListener('resize', () => {
            if (medidorRendimiento) medidorRendimiento.reiniciar();
            camera.aspect = window.innerWidth / window.innerHeight;
            camera.updateProjectionMatrix();
            renderer.setSize(window.innerWidth, window.innerHeight);
        });

        bucleRenderizado();
    }

    // ========================================================================
    // PRECARGA REAL DEL JUEGO (PANTALLA DE INICIO) Y CALENTAMIENTO DE LA GPU
    // ========================================================================
    function obtenerInfoGpu() {
        const info = { gpu: 'desconocida', fabricante: '', webgl2: false, maxTextura: 0, anisotropia: 0 };
        try {
            const gl = renderer.getContext();
            info.webgl2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
            info.maxTextura = gl.getParameter(gl.MAX_TEXTURE_SIZE);
            info.anisotropia = renderer.capabilities.getMaxAnisotropy();
            const dbg = gl.getExtension('WEBGL_debug_renderer_info');
            if (dbg) {
                info.gpu = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL);
                info.fabricante = gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL);
            }
        } catch (e) { }
        return info;
    }

    // Nombre corto y legible de la GPU a partir de la cadena de ANGLE
    function nombreGpuLegible(cadena) {
        const limpia = (cadena || '').replace(/\((R|TM)\)/gi, '');
        const m = /ANGLE \([^,]*,\s*(.+?)\s*(\(0x|Direct3D|,|$)/.exec(limpia);
        return (m ? m[1] : limpia).trim();
    }

    // Cede el hilo hasta el próximo fotograma; con la ventana minimizada u oculta (sin requestAnimationFrame)
    // continúa a los 100 ms para que la carga nunca se detenga
    const esperarFotograma = () => new Promise(r => {
        let hecho = false;
        const fin = () => { if (!hecho) { hecho = true; r(); } };
        requestAnimationFrame(fin);
        setTimeout(fin, 100);
    });

    // Instancia una muestra de cada modelo, material y efecto del juego, la dibuja una vez fuera de pantalla
    // (con sombras) y la descarta: los shaders quedan compilados y los buffers/texturas ya están en la GPU,
    // así no hay tirones al entrar al hangar, al despegar ni en la primera explosión.
    // three.js r128 espera a cada programa antes de pedir el siguiente. Aquí se envían todos juntos para que el
    // controlador los compile en paralelo; al dibujar después, los mismos fuentes salen ya de su caché.
    // Los programas de esta pasada no se usan: se descartan junto con el estado que three.js guardó de ellos.
    async function compilarEnParalelo(escena, camara, alProgresar) {
        const gl = renderer.getContext(), ext = gl.getExtension('KHR_parallel_shader_compile'), lista = renderer.info.programs;
        if (!ext || !renderer.properties || !lista || gl.isContextLost()) return () => { };
        const previos = lista.length, usos = lista.map(p => p.usedTimes), materiales = new Set(), comprobar = renderer.debug.checkShaderErrors;
        escena.traverse(o => { for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m) materiales.add(m); });
        const original = gl.getProgramParameter;
        try {
            renderer.debug.checkShaderErrors = false;
            // Preguntar por uniformes obligaría a esperar: en esta pasada no hacen falta.
            gl.getProgramParameter = (p, q) => q === gl.ACTIVE_UNIFORMS || q === gl.ACTIVE_ATTRIBUTES ? 0 : original.call(gl, p, q);
            if (cinematica) cinematica.calentar(escena, camara, true); else renderer.compile(escena, camara);
        } finally { delete gl.getProgramParameter; renderer.debug.checkShaderErrors = comprobar; }
        const descartados = new Set(lista.splice(previos)), nuevos = [...descartados].map(p => p.program);
        lista.forEach((p, i) => { p.usedTimes = usos[i]; });
        // También un material ya en uso puede haber recibido aquí una variante nueva (otra luz, otra niebla):
        // si apunta a un programa descartado, three.js debe prepararlo de nuevo al dibujar.
        materiales.forEach(m => {
            const datos = renderer.properties.get(m), variantes = datos.programs ? [...datos.programs.values()] : [];
            if (!datos.currentProgram || descartados.has(datos.currentProgram) || variantes.some(p => descartados.has(p))) renderer.properties.remove(m);
        });
        const pendientes = new Set(nuevos), limite = performance.now() + 20000;
        while (pendientes.size && performance.now() < limite && !gl.isContextLost()) {
            for (const p of pendientes) if (gl.getProgramParameter(p, ext.COMPLETION_STATUS_KHR)) { gl.getProgramParameter(p, gl.LINK_STATUS); pendientes.delete(p); }
            if (alProgresar) alProgresar(1 - pendientes.size / Math.max(1, nuevos.length));
            await esperarFotograma();
        }
        return () => { if (!gl.isContextLost()) nuevos.forEach(p => gl.deleteProgram(p)); };
    }

    async function calentarGPU(alProgresar) {
        const grupo = new THREE.Group();
        grupo.name = 'calentamientoGPU';
        const fabricas = [];
        (window.FlotaCondor ? window.FlotaCondor.ids : Object.keys(PERFILES_VUELO)).forEach(id => fabricas.push(() => crearModeloAeronave3D(id, 0x00dcff, false, false, false)));
        fabricas.push(() => crearModeloAeronave3D('NAVE_ENEMIGO_LIGERO', 0xff1744, true, false, false));
        fabricas.push(() => crearModeloAeronave3D('NAVE_ENEMIGO_ATAQUE', 0xff6d00, true, false, false));
        fabricas.push(() => crearModeloAeronave3D('NAVE_ENEMIGO_PESADO', 0xd500f9, true, false, false));
        fabricas.push(() => crearModeloAeronave3D('NAVE_ENEMIGO_PESADO', 0xffb800, true, false, true));
        Object.values(window.JefesCondor.familias).forEach(f => fabricas.push(() => crearModeloAeronave3D(f.modelo, 0xff1744, true, true, false)));
        fabricas.push(() => crearMallaMeteoro3D(1.6));
        if (window.ArsenalCondor) fabricas.push(() => crearProyectilFirma('NAVE_CONDOR_X', 0x00dcff));
        fabricas.push(() => {
            const g = new THREE.Group();
            g.add(crearMallaRayoPlasma(0x00e5ff, 2.0, 0.088, 0.24, true));
            const rayoEnemigo = crearMallaRayoPlasma(COLOR_AMENAZA_DEFECTO, 1.75, 0.08, 0.24, true, true);
            rayoEnemigo.position.x = -1.5;
            g.add(rayoEnemigo);
            const orbe = crearMallaOrbePlasma(COLOR_AMENAZA_DEFECTO, 0.42);
            orbe.position.x = 1.5;
            g.add(orbe);
            ['ITEM_ESCUDO', 'ITEM_REPARACION', 'MISIL_TACTICO'].forEach((id, k) => {
                if (!cacheModelosGLTF[id]) return;
                const it = cacheModelosGLTF[id].clone(true);
                it.position.x = 3 + k * 2;
                g.add(it);
            });
            asegurarRecursosCompartidos3D();
            const item = new THREE.Mesh(recursosCompartidos3D.geomOctaedroItem, new THREE.MeshStandardMaterial({ color: 0xd500f9, emissive: 0xd500f9, emissiveIntensity: 0.65, metalness: 0.8, roughness: 0.2 }));
            item.position.x = -2;
            g.add(item);
            g.add(new THREE.Mesh(recursosCompartidos3D.geomAnilloOnda, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.8, depthWrite: false })));
            return g;
        });
        const estela = crearEstela(0x00dcff);
        fabricas.push(() => estela.mesh);
        // Rocas facetadas, rayos y lluvia (tormenta), planeta orbital y trinchera emisiva
        [4, 9, 10].forEach(n => fabricas.push(() => {
            const esc = obtenerEscenario(n);
            const g = new THREE.Group();
            g.add(esc.grupo);
            return g;
        }));

        // Mundo de combate + hangar visibles con la cámara de combate: terreno, río, hitos, nubes, sombras,
        // partículas del pool y líneas de velocidad entran en la misma pasada
        emitirParticula(false, 0, 0.5, -8, 0, 0, 0, 30, 1, 1, 0xffffff, 0.9, 0, 0);
        emitirParticula(true, 2, 0.5, -8, 0, 0, 0, 30, 1, 1, 0x555555, 0.5, 0, 0);
        actualizarPoolParticulas(0, 0);
        const lineasVisiblesAntes = lineasVelocidad ? lineasVelocidad.visible : false;
        if (lineasVelocidad) lineasVelocidad.visible = true;
        const hangarVisible = grupoHangar ? grupoHangar.visible : false;
        const combateVisible = grupoMundoCombate ? grupoMundoCombate.visible : false;
        if (grupoMundoCombate) grupoMundoCombate.visible = true;
        if (grupoHangar) grupoHangar.visible = true;
        scene.add(grupo);
        const camaraCalentamiento = camera.clone();
        camaraCalentamiento.position.set(0, 17.2, 16.0);
        camaraCalentamiento.lookAt(0, 0, -10.5);
        camaraCalentamiento.updateMatrixWorld();
        const destino = new THREE.WebGLRenderTarget(256, 256);

        enCalentamiento = true;
        let soltar = null;
        try {
            const piezas = fabricas.map((fabrica, k) => {
                const obj = fabrica();
                obj.position.set((k % 6 - 2.5) * 5, 0.4, -6 - Math.floor(k / 6) * 7);
                return obj;
            });
            piezas.forEach(o => grupo.add(o));
            soltar = await compilarEnParalelo(scene, camaraCalentamiento, f => { if (alProgresar) alProgresar(f * .7); });
            piezas.forEach(o => grupo.remove(o));
            for (let k = 0; k < fabricas.length; k++) {
                grupo.add(piezas[k]);
                // Mismo buffer y misma curva tonal que en juego: los programas compilados aquí son los que se usarán.
                if (cinematica) cinematica.calentar(scene, camaraCalentamiento);
                else { renderer.setRenderTarget(destino); renderer.render(scene, camaraCalentamiento); renderer.setRenderTarget(null); }
                if (alProgresar) alProgresar(.7 + .3 * (k + 1) / fabricas.length);
                await esperarFotograma();
            }
        } finally {
            enCalentamiento = false;
            if (soltar) soltar();
            renderer.setRenderTarget(null);
            destino.dispose();
            scene.remove(grupo);
            liberarRecursosTemporales(grupo);
            estela.mesh.geometry.dispose();
            estela.mesh.material.dispose();
            vaciarPoolParticulas();
            if (lineasVelocidad) lineasVelocidad.visible = lineasVisiblesAntes;
            if (grupoMundoCombate) grupoMundoCombate.visible = combateVisible;
            if (grupoHangar) grupoHangar.visible = hangarVisible;
        }
        return renderer.info.programs ? renderer.info.programs.length : 0;
    }

    // Etapas con peso proporcional a su duración típica; alProgresar(fraccion 0..1, textoEtapa)
    async function precargarJuego(alProgresar, tiemposPrevios) {
        const t0 = performance.now();
        cargando = true;
        try { return await precargar(alProgresar, tiemposPrevios, t0); } finally { cargando = false; }
    }
    async function precargar(alProgresar, tiemposPrevios, t0) {
        const tiempos = Object.assign({}, tiemposPrevios || {}), ligero = sinAceleracion();
        const reportar = (fraccion, texto) => { if (alProgresar) alProgresar(Math.max(0, Math.min(1, fraccion)), texto); };
        const info = obtenerInfoGpu();
        const gpuCorta = nombreGpuLegible(info.gpu);

        reportar(0.04, `GPU: ${gpuCorta || 'acelerada por hardware'}`);
        await esperarFotograma();

        // 1. Texturas, fuentes y modelos en paralelo (E/S)
        let modelosListos = 0;
        const totalModelos = Object.keys(rutasModelosGLB).length;
        const tCarga = performance.now();
        const fuentes = (document.fonts && document.fonts.ready) ? document.fonts.ready.catch(() => { }) : Promise.resolve();
        await Promise.all([
            Promise.all(promesasTexturas),
            fuentes,
            precargarModelosGLB(() => {
                modelosListos++;
                reportar(0.08 + 0.6 * (modelosListos / totalModelos), `Cargando modelos 3D · ${modelosListos} de ${totalModelos}`);
            })
        ]);
        tiempos.cargaRecursosMs = Math.round(performance.now() - tCarga);

        // 2. Escenas con los modelos definitivos (sin cambios de malla visibles después)
        reportar(0.72, 'Preparando el hangar y los escenarios…');
        await esperarFotograma();
        const tEscenas = performance.now();
        actualizarNaveHangar3D(jugador.modeloId, jugador.colorSkin, jugador.personalizacion);
        tiempos.escenasMs = Math.round(performance.now() - tEscenas);

        // 3. Compilación de shaders y subida de geometría/texturas a la GPU
        reportar(0.76, 'Compilando shaders en la GPU…');
        await esperarFotograma();
        const tGpu = performance.now();
        // Sin tarjeta gráfica, compilar por adelantado cuesta más que hacerlo cuando toque.
        const programas = ligero ? 0 : await calentarGPU(f => reportar(0.76 + 0.13 * f, 'Compilando shaders en la GPU…'));
        tiempos.calentamientoGpuMs = Math.round(performance.now() - tGpu);

        // 4. Primer territorio de vuelo resuelto por adelantado: relieve, nubes y reflejos
        const tMundo = performance.now();
        if (!ligero && window.Arena3D && window.Arena3D.precalentar) {
            reportar(0.9, 'Levantando la cordillera y el lago…'); await esperarFotograma();
            try {
                enCalentamiento = true;
                const m = await window.Arena3D.precalentar(serviciosArena(), { mapa: 2, titicaca: true }, esperarFotograma, f => reportar(0.92 + 0.07 * f, 'Formando nubes sobre el Titicaca…'));
                if (m && cinematica) {
                    const cam = camera.clone(); cam.near = .5; cam.far = 30000; cam.position.set(0, 420, 0); cam.lookAt(0, 380, -600); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
                    const visible = grupoHangar && grupoHangar.visible; if (grupoHangar) grupoHangar.visible = false;
                    scene.add(m.grupo); const soltar = await compilarEnParalelo(scene, cam); cinematica.calentar(scene, cam); soltar(); scene.remove(m.grupo);
                    if (grupoHangar) grupoHangar.visible = visible;
                }
            } catch (e) { console.warn('[Carga] El territorio se preparará al despegar:', e); }
            finally { enCalentamiento = false; }
        }
        tiempos.mundoVueloMs = Math.round(performance.now() - tMundo);

        // El primer fotograma del menú se dibuja aún bajo la pantalla de carga: el fundido arranca limpio.
        cargando = false; await esperarFotograma(); await esperarFotograma();
        reportar(1, 'Listo para despegar');
        tiempos.totalPrecargaMs = Math.round(performance.now() - t0);
        tiempos.desdeInicioPaginaMs = Math.round(performance.now());

        const resultado = {
            gpu: info.gpu,
            gpuCorta,
            fabricante: info.fabricante,
            webgl2: info.webgl2,
            texturaMaxima: info.maxTextura,
            anisotropia: info.anisotropia,
            programasShader: programas,
            modelosCargados: Object.keys(cacheModelosGLTF).length + ' de ' + totalModelos,
            pixelRatio: renderer.getPixelRatio(),
            resolucion: `${window.innerWidth}x${window.innerHeight}`,
            ...metricasInicializacion,
            ...tiempos
        };
        console.log('[Cóndor Táctico 3D] Arranque:', resultado);
        return resultado;
    }

    let pixelRatioBase = 1;

    // Ultra amplía el halo de luz y las sombras; la resolución dinámica sigue protegiendo el vuelo.
    function aplicarCalidadGrafica() {
        if (!renderer) return;
        const dpr = window.devicePixelRatio || 1;
        let ratio, sombras, tamSombra;
        if (calidadGrafica === 'baja') {
            ratio = 1; sombras = false; tamSombra = 512;
        } else if (calidadGrafica === 'media') {
            ratio = Math.min(dpr, 1.25); sombras = true; tamSombra = 1024;
        } else {
            ratio = Math.min(dpr, 2); sombras = true; tamSombra = calidadGrafica === 'ultra' ? 4096 : 2048;
        }
        pixelRatioBase = ratio;
        renderer.setPixelRatio(ratio * resolucionDinamica.escala);
        renderer.setSize(window.innerWidth, window.innerHeight);
        if (renderer.shadowMap.enabled !== sombras) {
            renderer.shadowMap.enabled = sombras;
            // Forzar recompilación de materiales para activar/desactivar el muestreo de sombras
            scene.traverse(n => { if (n.material) { (Array.isArray(n.material) ? n.material : [n.material]).forEach(m => { m.needsUpdate = true; }); } });
        }
        if (luzSol && luzSol.shadow.mapSize.x !== tamSombra) {
            luzSol.shadow.mapSize.set(tamSombra, tamSombra);
            if (luzSol.shadow.map) {
                luzSol.shadow.map.dispose();
                luzSol.shadow.map = null;
            }
        }
        if (lineasVelocidad) lineasVelocidad.userData.habilitado = calidadGrafica !== 'baja';
        configurarCinematica();
    }

    // ========================================================================
    // ESCENA 1: BAHÍA DE HANGAR 3D AAA (VISTA DESPEJADA SIN OBSTRUCCIÓN DE PILARES)
    // ========================================================================
    function configurarCinematica() {
        if (cinematica) cinematica.configurar({ calidadGrafica, intensidadCinematica: perfilCompetitivoActivo() ? 0 : intensidadCinematica,
            altoContraste: contrasteVisualAlto, ...accesibilidadJuego });
    }

    function perfilCompetitivoActivo() { return perfilVisual === 'competitivo' && modoEscena !== 'HANGAR'; }
    function actualizarPresentacionCombate() {
        const competitivo = perfilCompetitivoActivo();
        accesibilidadJuego = { reducirMovimiento: accesibilidadBase.reducirMovimiento || competitivo,
            reducirDestellos: accesibilidadBase.reducirDestellos || competitivo };
        if (window.EntradaJuego) window.EntradaJuego.configurar({ ...window.EntradaJuego.configuracion(), ...accesibilidadJuego });
        document.documentElement.classList.toggle('presentacion-competitiva', competitivo);
        configurarCinematica();
    }

    function medicionCombateActiva() {
        if (document.hidden || contextoGraficoPerdido || enCalentamiento || audioFueraDeFoco) return false;
        if (modoEscena === 'ARENA') return window.Arena3D.activo() && !window.Arena3D.terminado() && !window.Arena3D.menuAbierto();
        return modoEscena === 'COMBATE' && estadoJuego.enCurso && !estadoJuego.terminado && !estadoJuego.pausado && !estadoJuego.menuRed;
    }
    function registrarEntradaRendimiento() {
        if (medidorRendimiento && medicionCombateActiva()) medidorRendimiento.entrada(performance.now());
    }
    function diagnosticoRendimiento() {
        const gpu = renderer ? obtenerInfoGpu() : null;
        return {
            version:'5.4.0', modo:modoEscena, modalidad:estadoJuego.modalidad, mapa:opcionesPartida.nivel || 1,
            perfil:perfilVisual, calidad:calidadGrafica, pixelRatio:renderer ? renderer.getPixelRatio() : null,
            resolucion:renderer ? [renderer.domElement.width,renderer.domElement.height] : null,
            escalaResolucion:Math.round(resolucionDinamica.escala*100)/100,
            entorno:gpu ? { renderizador:gpu.gpu, webgl2:gpu.webgl2, navegador:navigator.userAgent } : null,
            memoria:renderer ? { geometrias:renderer.info.memory.geometries, texturas:renderer.info.memory.textures } : null,
            medicion:medidorRendimiento ? medidorRendimiento.informe() : null,
            alcance:'Ventana de hasta 1800 fotogramas activos. CPU: envío de trabajo; entrada: evento procesado por simulación hasta envío a render. No mide GPU ni latencia física de pantalla.'
        };
    }

    function construirEscenaHangar3D() {
        if (bahiaHangar) bahiaHangar.destruir();
        bahiaHangar = window.HangarCondor.construir(THREE);
        grupoHangar = bahiaHangar.grupo;
        anilloHangar1 = bahiaHangar.anillo1;
        anilloHangar2 = bahiaHangar.anillo2;
        actualizarNaveHangar3D('NAVE_CONDOR_X', COLOR_PINTURA_DEFECTO);
        scene.add(grupoHangar);
    }

    function mostrarAvionHangar(modeloId, colorSkinHex, personalizacion) {
        if(vistaArticulo)vistaArticulo.detener();
        if (!grupoHangar) return false;
        if (naveHangarMesh) retirarTemporal(naveHangarMesh);
        naveHangarMesh = crearModeloAeronave3D(modeloId, colorSkinHex, false, false, false, personalizacion);
        // Galería de materiales: el escudo jugable no debe teñir el fuselaje ni la cabina.
        naveHangarMesh.traverse(n => { if (n.name === 'burbujaEscudo') n.visible = false; if(n.name === 'tren_aterrizaje') n.visible = true; });
        // Las células anteriores no traen tren exportado. Equipo de estacionamiento
        // exclusivo del hangar: tres apoyos, sin añadir mallas al avión en combate.
        if(!naveHangarMesh.getObjectByName('tren_aterrizaje')) {
            const caja = new THREE.Box3().setFromObject(naveHangarMesh), tam = caja.getSize(new THREE.Vector3());
            const radio = Math.max(.12,Math.min(.21,tam.x*.033)), fondo=caja.min.y-.55;
            const goma = recursoTemporal(new THREE.MeshStandardMaterial({color:0x111315,roughness:.96}));
            const acero = recursoTemporal(new THREE.MeshStandardMaterial({color:0x808b93,roughness:.36,metalness:.65}));
            const ruedas = new THREE.InstancedMesh(recursoTemporal(new THREE.CylinderGeometry(radio,radio,radio*.85,18)),goma,3);
            const puntales = new THREE.InstancedMesh(recursoTemporal(new THREE.CylinderGeometry(.035,.045,.56,8)),acero,3);
            const grupo = new THREE.Group();grupo.name='tren_hangar';
            const matriz = new THREE.Matrix4(), giro = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),Math.PI/2);
            [[0,caja.min.z+tam.z*.24],[-tam.x*.16,caja.min.z+tam.z*.61],[tam.x*.16,caja.min.z+tam.z*.61]].forEach(([x,z],i)=>{
                matriz.compose(new THREE.Vector3(x,fondo,z),giro,new THREE.Vector3(1,1,1));ruedas.setMatrixAt(i,matriz);
                matriz.compose(new THREE.Vector3(x,fondo+.28,z),new THREE.Quaternion(),new THREE.Vector3(1,1,1));puntales.setMatrixAt(i,matriz);
            });
            ruedas.castShadow=puntales.castShadow=true;grupo.add(ruedas,puntales);naveHangarMesh.add(grupo);
        }
        naveHangarMesh.scale.setScalar(1.08);
        const original = cacheModelosGLTF[modeloId];
        if (original) {
            const dimensiones = new THREE.Box3().setFromObject(original).getSize(new THREE.Vector3());
            radioEncuadreHangar = dimensiones.length() * .5 * (ESCALAS_MODELOS_GLB[modeloId] || .70) * 1.08;
        } else radioEncuadreHangar = 3.8;
        // Apoyar las ruedas en hormigón; una aeronave estacionada no levita.
        const apoyo = new THREE.Box3().setFromObject(naveHangarMesh);
        naveHangarMesh.userData.alturaEstacionada = -1.5 - apoyo.min.y;
        naveHangarMesh.position.set(.05, naveHangarMesh.userData.alturaEstacionada, 0);
        naveHangarMesh.rotation.y = Math.PI * .78;
        grupoHangar.add(naveHangarMesh);
        return true;
    }

    function actualizarNaveHangar3D(modeloId, colorSkinHex, personalizacion) {
        if (!PERFILES_VUELO[modeloId]) modeloId = 'NAVE_CONDOR_X';
        jugador.modeloId = modeloId;
        jugador.colorSkin = Number.isInteger(colorSkinHex) ? colorSkinHex & 0xffffff : COLOR_PINTURA_DEFECTO;
        jugador.personalizacion = normalizarPersonalizacion(personalizacion);
        if (!previsualizacionHangar) mostrarAvionHangar(jugador.modeloId, jugador.colorSkin, jugador.personalizacion);
    }
    function reiniciarVistaHangar() {
        vistaHangar.yaw = vistaHangar.pitch = vistaHangar.zoom = 0; vistaHangar.manual = false;
    }
    function previsualizarAvionHangar(modeloId, colorSkinHex = COLOR_PINTURA_DEFECTO, personalizacion) {
        if (modoEscena !== 'HANGAR' || !PERFILES_VUELO[modeloId] || !grupoHangar) return false;
        const mismoModelo = previsualizacionHangar && previsualizacionHangar.modeloId === modeloId;
        previsualizacionHangar = { modeloId, personalizacion: normalizarPersonalizacion(personalizacion), color: Number.isInteger(colorSkinHex) ? colorSkinHex & 0xffffff : COLOR_PINTURA_DEFECTO };
        // Comparar pinturas desde el mismo ángulo y distancia de inspección.
        if (!mismoModelo) reiniciarVistaHangar();
        return mostrarAvionHangar(modeloId, previsualizacionHangar.color, previsualizacionHangar.personalizacion);
    }
    function previsualizarArticuloHangar(config) {
        if(modoEscena!=='HANGAR'||!previsualizacionHangar||!window.VistaArticuloCondor)return false;
        if(!vistaArticulo)vistaArticulo=window.VistaArticuloCondor.crear(THREE,{
            modelo:()=>naveHangarMesh,radio:()=>radioEncuadreHangar,
            escudo:crearMaterialEscudoFresnelGLSL,proyectil:crearProyectilFirma,liberarProyectil:liberarProyectilFirma,
            misil:crearMallaMisil,liberarTemporal:liberarRecursosTemporales,
            disparo:sonarDisparoFirma,sonar:sonarEfecto,especial:sonarEspecial,
            perfil:id=>PERFILES_VUELO[id]||PERFILES_VUELO.NAVE_CONDOR_X
        });
        return vistaArticulo.iniciar({...config,nave:previsualizacionHangar.modeloId,color:previsualizacionHangar.color});
    }
    function restaurarAvionHangar() {
        previsualizacionHangar = null; reiniciarVistaHangar();
        return mostrarAvionHangar(jugador.modeloId, jugador.colorSkin, jugador.personalizacion);
    }
    function rotarAvionHangar(yaw, pitch = 0) {
        if (!Number.isFinite(yaw) || !Number.isFinite(pitch)) return;
        vistaHangar.manual = true;
        vistaHangar.yaw = (vistaHangar.yaw + Math.max(-.5, Math.min(.5, yaw))) % (Math.PI * 2);
        vistaHangar.pitch = Math.max(-.45, Math.min(.75, vistaHangar.pitch + Math.max(-.25, Math.min(.25, pitch))));
    }
    function zoomHangar(delta) {
        if (!Number.isFinite(delta)) return;
        vistaHangar.manual = true;
        vistaHangar.zoom = Math.max(-2, Math.min(3, vistaHangar.zoom + Math.max(-1, Math.min(1, delta))));
    }

    function activarModoHangar() {
        if (window.Arena3D) window.Arena3D.detener();
        const hudCombate = document.getElementById('hud-combate');
        if (hudCombate) hudCombate.classList.remove('modo-arena');
        enemigos.filter(e => e.esJefe).forEach(limpiarAmenazasJefe);
        modoEscena = 'HANGAR';
        actualizarPresentacionCombate();
        if (medidorRendimiento) medidorRendimiento.interrumpir();
        detenerAudioEfectos();
        proyectiles.forEach(p => retirarTemporal(p.mesh)); proyectiles = [];
        estadoJuego.enCurso = false;
        limpiarBarrasSaludEnemigosDOM();
        actualizarChipsPotenciadoresDOM();
        vaciarPoolParticulas();
        if (lineasVelocidad) lineasVelocidad.visible = false;
        if (jugador.estelas) jugador.estelas.forEach(e => { e.mesh.visible = false; });
        actualizarMotorAudio(false, 0, false);
        actualizarOverlayDanoDOM(0, 1);
        escalaTiempo = 1.0;
        tiempoCamaraSlowMo = 0;
        if (camera && camera.fov !== 39) {
            camera.fov = 39;
            camera.updateProjectionMatrix();
        }
        if (grupoHangar) grupoHangar.visible = true;
        if (grupoMundoCombate) grupoMundoCombate.visible = false;
        aplicarLuzHangar();
    }

    // Ocaso por el portal, luminarias frías de la nave como luz de forma y reflejos del propio lugar.
    let entornoGeneral = null;
    function aplicarLuzHangar() {
        const a = bahiaHangar && bahiaHangar.atmosfera, L = window.HangarAtmosferaCondor.LUZ;
        scene.background = new THREE.Color(0x05070a);
        scene.fog = new THREE.FogExp2(0x000000, L.densidad); scene.fog.color.setRGB(...L.niebla);
        renderer.toneMappingExposure = L.exposicion;
        if (a) {
            if (!entornoGeneral) entornoGeneral = scene.environment;
            scene.environment = a.entorno() || a.crearEntorno(renderer) || entornoGeneral;
        }
        if (luzAmbiente) { luzAmbiente.color.setRGB(...L.cielo); luzAmbiente.groundColor.setRGB(...L.suelo); luzAmbiente.intensity = L.ambiente; }
        if (luzSol) {
            luzSol.color.setRGB(...L.solColor); luzSol.intensity = L.solIntensidad;
            luzSol.position.set(...L.solPosicion); luzSol.target.position.set(0, 0, 0);
            configurarSombrasAeronaves(true);
        }
        if (luzRellenoAeronaves) { luzRellenoAeronaves.intensity = L.rellenoIntensidad; luzRellenoAeronaves.color.setRGB(...L.rellenoColor); luzRellenoAeronaves.position.set(...L.rellenoPosicion); }
    }
    function restaurarEntornoGeneral() { if (entornoGeneral) { scene.environment = entornoGeneral; entornoGeneral = null; } }

    // ========================================================================
    // ESCENA 2: MUNDO DE COMBATE (UN ESCENARIO PROPIO POR NIVEL, VER escenarios.js)
    // ========================================================================
    const PERIODO_MAPA_Z = 160.0;
    const POSICIONES_SECTORES = [0, -160, -320, -480, -640];
    const cacheEscenarios = {};
    let escenarioActivo = null;

    function configurarSombrasAeronaves(enHangar) {
        if (!luzSol) return;
        // La inspección concentra los texeles sobre la plataforma. El frente de
        // combate recupera su cobertura completa al salir del hangar.
        const c = luzSol.shadow.camera;
        c.left = enHangar ? -13 : -34; c.right = -c.left;
        c.top = enHangar ? 11 : 46; c.bottom = -c.top;
        luzSol.shadow.bias = enHangar ? -.0003 : -.0006;
        luzSol.shadow.normalBias = enHangar ? .015 : .04;
        c.updateProjectionMatrix();
    }

    // Los escenarios se construyen una vez y se reutilizan: repetir un nivel no vuelve a generar nada
    function obtenerEscenario(nivel) {
        if (!cacheEscenarios[nivel]) {
            cacheEscenarios[nivel] = window.EscenariosCombate.construir(nivel, {
                escena: scene,
                luces: { sol: luzSol, ambiente: luzAmbiente },
                renderizador: renderer,
                texturas: texturasJuego,
                sonar: (tipo) => { if (modoEscena === 'COMBATE' && !estadoJuego.pausado) sonarEfecto(tipo); },
                sacudir: (t) => agregarTrauma(t),
                reducirDestellos: () => accesibilidadJuego.reducirDestellos,
                reducirMovimiento: () => accesibilidadJuego.reducirMovimiento,
                calidadGrafica: () => calidadGrafica,
                factorClima: calidadGrafica === 'baja' ? 0.4 : (calidadGrafica === 'media' ? 0.7 : 1)
            });
        }
        return cacheEscenarios[nivel];
    }

    function construirEscenaCombate3D(nivel) {
        asegurarRecursosCompartidos3D();
        if (grupoMundoCombate) {
            // El escenario está cacheado y no pertenece a la partida que termina.
            if (escenarioActivo && escenarioActivo.grupo.parent === grupoMundoCombate) grupoMundoCombate.remove(escenarioActivo.grupo);
            retirarTemporal(grupoMundoCombate);
        }
        grupoMundoCombate = new THREE.Group();
        nivelActivoCombate = nivel;

        escenarioActivo = obtenerEscenario(nivel);
        escenarioActivo.sectores.forEach((sector, i) => { sector.position.z = POSICIONES_SECTORES[i]; });
        chunksTerreno = escenarioActivo.sectores;
        escenarioActivo.aplicarAmbiente();

        // La sombra del avión cae por delante y a un lado (siempre legible); el objetivo sigue la zona de juego
        luzSol.target.position.set(0, 0, -16);
        configurarSombrasAeronaves(false);
        if (!luzSol.target.parent) scene.add(luzSol.target);
        if (luzRellenoAeronaves) {
            luzRellenoAeronaves.intensity = 0.55;
            luzRellenoAeronaves.position.set(-16, 40, 20);
            luzRellenoAeronaves.target.position.set(0, 0, 5);
            if (!luzRellenoAeronaves.target.parent) scene.add(luzRellenoAeronaves.target);
        }

        grupoMundoCombate.add(escenarioActivo.grupo);
        scene.add(grupoMundoCombate);
    }

    // ========================================================================
    // GESTIÓN DE BARRAS DE SALUD DE ENEMIGOS EN ESPACIO DE MUNDO (DOM PROYECTADO)
    // ========================================================================
    function asegurarContenedorBarrasEnemigos() {
        if (!contenedorBarrasEnemigosDOM) {
            contenedorBarrasEnemigosDOM = document.getElementById('hud-barras-enemigos-mundo');
        }
        return contenedorBarrasEnemigosDOM;
    }

    function eliminarBarraSaludEnemigoDOM(en) {
        if (en && en.elBarraDOM) {
            if (en.elBarraDOM.parentNode) {
                en.elBarraDOM.parentNode.removeChild(en.elBarraDOM);
            }
            en.elBarraDOM = null;
        }
    }

    function limpiarBarrasSaludEnemigosDOM() {
        enemigos.forEach(en => eliminarBarraSaludEnemigoDOM(en));
        const cont = asegurarContenedorBarrasEnemigos();
        if (cont) cont.innerHTML = '';
    }

    function crearOActualizarElementoBarraEnemigo(en) {
        const cont = asegurarContenedorBarrasEnemigos();
        if (!cont) return null;

        if (!en.elBarraDOM) {
            const el = document.createElement('div');
            let modClase = '';
            if (en.esJefe) modClase = 'es-jefe';
            else if (en.esElite) modClase = 'elite';
            else if (en.modeloId === 'NAVE_ENEMIGO_PESADO') modClase = 'clase-pesado';
            else if (en.modeloId === 'NAVE_ENEMIGO_ATAQUE') modClase = 'clase-ataque';

            el.className = `barra-enemigo-mundo ${modClase}`.trim();
            const clasesHostiles = {
                NAVE_ENEMIGO_LIGERO: 'CENTINELA', NAVE_ENEMIGO_ATAQUE: 'VERDUGO', NAVE_ENEMIGO_PESADO: 'ARIETE',
                NAVE_JEFE_INTERCEPTOR: 'INTERCEPTOR', NAVE_JEFE_FORTALEZA: 'FORTALEZA', NAVE_JEFE_ORBITAL: 'ACORAZADO'
            };
            const etiquetaCorta = (en.esRemotoNet || en.esRivalMultijugador)
                ? String(en.nombre || 'Rival').slice(0, 14)
                : en.esElite ? 'ARIETE ÉLITE' : (clasesHostiles[en.modeloId] || (en.esJefe ? 'JEFE FINAL' : 'HOSTIL'));

            el.innerHTML = `
                <div class="barra-enemigo-etiqueta">
                    <span class="lbl-clase"></span>
                    <span class="lbl-hp">${Math.max(0, Math.ceil(en.vida))}</span>
                </div>
                <div class="barra-enemigo-pista">
                    <div class="barra-enemigo-lag" style="width:100%;"></div>
                    <div class="barra-enemigo-fill" style="width:100%;"></div>
                </div>
            `;
            el.querySelector('.lbl-clase').textContent = etiquetaCorta;
            cont.appendChild(el);
            en.elBarraDOM = el;
            en.elFillDOM = el.querySelector('.barra-enemigo-fill');
            en.elLagDOM = el.querySelector('.barra-enemigo-lag');
            en.elHpTxtDOM = el.querySelector('.lbl-hp');
            en.elClaseTxtDOM = el.querySelector('.lbl-clase');
        }
        return en.elBarraDOM;
    }

    const vecProyeccionTemp = new THREE.Vector3();

    function actualizarBarrasSaludEnemigosDOM(dt) {
        const cont = asegurarContenedorBarrasEnemigos();
        if (!cont || !camera) return;

        camera.updateMatrixWorld();
        const anchoPantalla = window.innerWidth;
        const altoPantalla = window.innerHeight;
        const paralizados = estadoJuego.tiempoEnemigosParalizados > 0;

        // 1. Calcular coordenadas 2D proyectadas para cada enemigo activo
        const proyectados = [];
        for (let i = 0; i < enemigos.length; i++) {
            const en = enemigos[i];
            if (en.vida <= 0 || !en.mesh) {
                eliminarBarraSaludEnemigoDOM(en);
                continue;
            }

            const el = crearOActualizarElementoBarraEnemigo(en);
            if (!el) continue;

            // Actualizar lag de daño blanco suave
            if (typeof en.vidaVisualLag !== 'number') en.vidaVisualLag = en.vida;
            if (en.vidaVisualLag > en.vida) {
                en.vidaVisualLag = Math.max(en.vida, en.vidaVisualLag - (en.vidaMax * 0.55) * dt);
            } else {
                en.vidaVisualLag = en.vida;
            }

            if (en.tiempoImpactoReciente > 0) {
                en.tiempoImpactoReciente -= dt;
                el.classList.add('impacto-reciente');
            } else {
                el.classList.remove('impacto-reciente');
            }

            if (paralizados) {
                el.classList.add('paralizado');
            } else {
                el.classList.remove('paralizado');
            }

            const offsetAltura = en.esJefe ? 2.45 : (en.modeloId === 'NAVE_ENEMIGO_PESADO' ? 1.55 : 1.25);
            vecProyeccionTemp.set(en.x, (en.mesh.position.y || 0.3) + offsetAltura, en.z);
            vecProyeccionTemp.project(camera);

            // Verificar que esté dentro del frustum visible frente a la cámara
            if (vecProyeccionTemp.z > 1.0 || vecProyeccionTemp.z < -1.0 || en.z < -92 || en.z > 12) {
                el.style.opacity = '0';
                continue;
            }

            const sx = (vecProyeccionTemp.x * 0.5 + 0.5) * anchoPantalla;
            const sy = (-vecProyeccionTemp.y * 0.5 + 0.5) * altoPantalla;

            const distCam = Math.hypot(camera.position.x - en.x, camera.position.z - en.z);
            const escalaDist = Math.max(0.76, Math.min(1.15, 36.0 / Math.max(20.0, distCam)));

            proyectados.push({
                en,
                el,
                sx,
                sy,
                escala: escalaDist
            });
        }

        // 2. Separación suave en espacio de pantalla 2D para evitar superposición ilegible
        for (let iter = 0; iter < 2; iter++) {
            for (let a = 0; a < proyectados.length; a++) {
                for (let b = a + 1; b < proyectados.length; b++) {
                    const pa = proyectados[a];
                    const pb = proyectados[b];
                    const dx = pb.sx - pa.sx;
                    const dy = pb.sy - pa.sy;
                    if (Math.abs(dx) < 82 && Math.abs(dy) < 24) {
                        const empujeY = (24 - Math.abs(dy)) * 0.5;
                        if (pa.sy <= pb.sy) {
                            pa.sy -= empujeY;
                            pb.sy += empujeY;
                        } else {
                            pa.sy += empujeY;
                            pb.sy -= empujeY;
                        }
                    }
                }
            }
        }

        // 3. Aplicar posición, escala y porcentaje de salud en tiempo real
        for (let i = 0; i < proyectados.length; i++) {
            const item = proyectados[i];
            const en = item.en;
            const el = item.el;

            const pct = Math.max(0, Math.min(100, (en.vida / Math.max(1, en.vidaMax)) * 100));
            const pctLag = Math.max(pct, Math.min(100, (en.vidaVisualLag / Math.max(1, en.vidaMax)) * 100));

            if (en.elFillDOM) {
                en.elFillDOM.style.width = `${pct.toFixed(1)}%`;
                if (pct <= 28) {
                    en.elFillDOM.style.background = 'linear-gradient(90deg, #d50000, #ff1744)';
                } else if (pct <= 55 && !en.esElite) {
                    en.elFillDOM.style.background = 'linear-gradient(90deg, #ff6d00, #ffd54f)';
                } else {
                    en.elFillDOM.style.background = '';
                }
            }
            if (en.elLagDOM) {
                en.elLagDOM.style.width = `${pctLag.toFixed(1)}%`;
            }
            if (en.elHpTxtDOM) {
                en.elHpTxtDOM.textContent = paralizados ? `EMP · ${Math.max(0, Math.ceil(en.vida))}` : `${Math.max(0, Math.ceil(en.vida))}`;
            }

            const clampedX = Math.max(48, Math.min(anchoPantalla - 48, item.sx));
            const clampedY = Math.max(54, Math.min(altoPantalla - 60, item.sy));

            el.style.opacity = '1';
            el.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0) translate(-50%, -100%) scale(${item.escala.toFixed(2)})`;
        }
    }

    // ========================================================================
    // CHIPS DE POTENCIADORES ACTIVOS EN EL HUD CON TEMPORIZADOR EN VIVO
    // ========================================================================
    function actualizarChipsPotenciadoresDOM() {
        const cont = document.getElementById('hud-potenciadores-activos');
        if (!cont) return;

        if (!estadoJuego.enCurso || estadoJuego.terminado) {
            cont.innerHTML = '';
            return;
        }

        const activos = [];
        if (estadoJuego.tiempoPoderActivo > 0) {
            activos.push({
                id: 'overdrive',
                clase: 'chip-overdrive',
                icono: 'fuego',
                nombre: 'Fuego triple',
                restante: estadoJuego.tiempoPoderActivo,
                max: estadoJuego.duracionMaxPoderActivo || 6.0
            });
        }
        if (estadoJuego.tiempoInvulnerable > 0.15) {
            activos.push({
                id: 'escudo',
                clase: 'chip-escudo',
                icono: 'escudo',
                nombre: 'Escudo invencible',
                restante: estadoJuego.tiempoInvulnerable,
                max: estadoJuego.duracionMaxInvulnerable || 5.0
            });
        }
        if (estadoJuego.tiempoEnemigosParalizados > 0) {
            activos.push({
                id: 'emp',
                clase: 'chip-emp',
                icono: 'emp',
                nombre: 'Enemigos paralizados',
                restante: estadoJuego.tiempoEnemigosParalizados,
                max: estadoJuego.duracionMaxParalizados || 4.0
            });
        }

        if (activos.length === 0) {
            if (cont.innerHTML !== '') cont.innerHTML = '';
            return;
        }

        cont.innerHTML = activos.map(a => {
            const pct = Math.max(0, Math.min(100, (a.restante / a.max) * 100));
            const expirando = a.restante <= 1.35 ? 'expirando' : '';
            const svgIco = window.IconosJuego ? window.IconosJuego.obtener(a.icono, '') : '';
            return `
                <div class="chip-potenciador-activo ${a.clase} ${expirando}">
                    <div class="chip-potenciador-cabecera">
                        <span class="chip-potenciador-nombre">${svgIco} <span>${a.nombre}</span></span>
                        <span class="chip-potenciador-tiempo">${a.restante.toFixed(1)}s</span>
                    </div>
                    <div class="chip-potenciador-barra-fondo">
                        <div class="chip-potenciador-barra-fill" style="width:${pct.toFixed(1)}%;"></div>
                    </div>
                </div>
            `;
        }).join('');
    }

    // ========================================================================
    // INICIO Y GESTIÓN DE PARTIDA 3D (CAMPAÑA 2M 30S, TUTORIAL, LIBRE Y MP)
    // ========================================================================
    // Servicios del motor que usa el mundo 3D abierto (arena3d.js)
    function serviciosArena() {
        return {
            THREE, scene, camera, renderer,
            luces: { sol: luzSol, ambiente: luzAmbiente, relleno: luzRellenoAeronaves, puntoJugador: luzPuntoJugador },
            crearModelo: (nave, color, personalizacion) => crearModeloAeronave3D(nave, color, false, false, false, personalizacion),
            crearProyectilFirma, liberarProyectilFirma, sonarDisparoFirma,
            crearCondorDorado: crearCondorDorado3D,
            aletearCondor,
            crearMallaMisil,
            liberarRecursosTemporales,
            sonarEspecial,
            emitirParticula,
            actualizarParticulas: (dt) => actualizarPoolParticulas(dt, 0),
            sonar: sonarEfecto,
            sonarExplosion,
            motorAudio: actualizarMotorAudio,
            registrarPasoSimulacion: () => { if (medidorRendimiento) medidorRendimiento.simular(); },
            colorDisparo: (c) => c,
            avisoCombate,
            teclas,
            mando,
            raton: () => ({ x: ratonX, y: ratonY, disparando: ratonDisparando }),
            usarRaton: () => usarRatonVuelo,
            intensidadSacudida: () => accesibilidadJuego.reducirMovimiento ? 0 : intensidadSacudida,
            calidadGrafica: () => calidadGrafica,
            preferenciasVisuales: () => ({ ...accesibilidadJuego, intensidadCinematica }),
            flashDano: (v) => { estadoJuego.tiempoFlashDano = Math.min(1, v); actualizarOverlayDanoDOM(v, 1); setTimeout(() => actualizarOverlayDanoDOM(0, 1), 160); },
            actualizarBarras: (p) => {
                const pct = (a, b) => Math.max(0, Math.min(100, Math.round((a / Math.max(1, b)) * 100)));
                const fijar = (id, valor, texto) => { const el = elHud(id); if (el) { if (texto) el.textContent = valor; else el.style.width = valor + '%'; } };
                const v = pct(p.vida, p.vidaMax), e = pct(p.escudo, p.escudoMax), pod = Math.round(p.cargaPoder || 0);
                fijar('hud-fill-vida', v); fijar('hud-txt-vida', v + '%', true);
                fijar('hud-fill-escudo', e); fijar('hud-txt-escudo', e + '%', true);
                fijar('hud-fill-poder', pod); fijar('hud-txt-poder', pod >= 100 ? (PC && PC.esCargable(poderEquipadoActual()) ? 'Listo · mantén R' : 'Superpoder listo') : `Superpoder ${pod}%`, true);
                const caja = elHud('hud-caja-superpoder');
                if (caja) caja.classList.toggle('listo', pod >= 100);
                actualizarOverlayDanoDOM(0, p.vida / Math.max(1, p.vidaMax));
            }
        };
    }

    function iniciarArena(config) {
        modoEscena = 'ARENA';
        actualizarPresentacionCombate();
        if (window.EntradaJuego) window.EntradaJuego.modo('arena');
        estadoJuego.modalidad = config.modalidad;
        estadoJuego.enCurso = false;
        estadoJuego.terminado = false;
        estadoJuego.pausado = false;
        estadoJuego.menuRed = false;
        configMultijugador = config.multijugador || null;
        tablaPilotos = new Map(); caidasRegistradas = new Set();
        if (configMultijugador) {
            Object.entries(configMultijugador.pilotos || {}).forEach(([nombre, p]) => tablaPilotos.set(nombre, { nombre, equipo: p.equipo || 2, derribos: 0, muertes: 0 }));
            const nombreLocal = configMultijugador.nombreLocal || (window.InterfazJuego && window.InterfazJuego.obtenerNombrePiloto()) || 'Piloto';
            tablaPilotos.set(nombreLocal, { nombre: nombreLocal, equipo: configMultijugador.equipoLocal || 1, derribos: 0, muertes: 0 });
        }
        if (grupoHangar) grupoHangar.visible = false;
        if (grupoMundoCombate) grupoMundoCombate.visible = false;
        limpiarBarrasSaludEnemigosDOM();
        vaciarPoolParticulas();
        if (lineasVelocidad) lineasVelocidad.visible = false;
        if (jugador.estelas) jugador.estelas.forEach(e => { e.mesh.visible = false; });
        const hud = document.getElementById('hud-combate');
        if (hud) hud.classList.add('modo-arena');
        const kbdPoder = document.querySelector('#hud-caja-superpoder kbd');
        if (kbdPoder) kbdPoder.textContent = 'R';
        const elMision = document.getElementById('hud-badge-mision');
        if (elMision) elMision.textContent = config.modalidad==='CampanaIntercepcion'?'Intercepción · Titicaca':config.practicaAvion && window.FormacionCondor?.nombre(config.entrenamiento?.objetivos) ? window.FormacionCondor.nombre(config.entrenamiento.objetivos) : config.modalidad === 'Multijugador_Deathmatch' ? 'Deathmatch 3D' : '2 vs 2 · Mundo 3D';
        const elReserva = document.getElementById('hud-txt-vidas-extra');
        if (elReserva) elReserva.textContent = config.modalidad==='CampanaIntercepcion'?'Una salida · sin reaparición':'Reapareces a los 3 s';
        const poder = config.poder || (window.InterfazJuego && window.InterfazJuego.obtenerPoderEquipado()) || 'PODER_EMP';
        window.Arena3D.iniciar(Object.assign({}, config, { poder }), serviciosArena());
    }

    let opcionesPartida = {}, objetivoMision = null, acumuladorFisica = 0, tiempoFisica = 0;
    let tablaPilotos = new Map(), caidasRegistradas = new Set();
    const PASO_FISICA = 1 / 120;
    const TIPOS_MISION = ['escolta', 'rescate', 'interceptacion', 'supervivencia', 'as', 'escolta', 'asalto', 'rescate', 'interceptacion', 'as'];
    const TITULOS_OBJETIVO = { escolta: 'Protege el transporte', rescate: 'Recoge las tres balizas', interceptacion: 'Intercepta a los mensajeros', supervivencia: 'Resiste la tormenta', asalto: 'Destruye las tres baterías', as: 'Derrota al as del sector' };
    let metricasPartida = {}, eventosPartida = [], senalesTacticas = [], tiempoAvisoImpacto = 0;
    let rescateEquipoUsado = false, canalRescate = null;
    let accesibilidadJuego = { reducirMovimiento: false, reducirDestellos: false };
    let accesibilidadBase = { reducirMovimiento: false, reducirDestellos: false };
    function registrarCaidaPiloto(nombre, atacante = '') {
        if (!esModoPvP() || !nombre || caidasRegistradas.has(nombre)) return;
        caidasRegistradas.add(nombre);
        const caido = tablaPilotos.get(nombre);
        if (caido) caido.muertes++;
        const vencedor = tablaPilotos.get(atacante);
        if (vencedor && atacante !== nombre) vencedor.derribos++;
    }
    function clasificacionPilotos(victoria) {
        const equipoLocal = configMultijugador && configMultijugador.equipoLocal || 1;
        return [...tablaPilotos.values()].map(p => ({ ...p, posicion: (p.equipo === equipoLocal) === !!victoria ? 1 : 2 }));
    }

    function registrarEvento(tipo, categoria, cantidad = 1) {
        eventosPartida.push({ tipo, categoria, cantidad: Math.max(0, Math.round(cantidad)), segundo: Math.round(estadoJuego.tiempoMision || 0) });
        if (eventosPartida.length > 64) eventosPartida.shift();
    }
    function crearBalizaObjetivo(x, z, color = 0x69f0ae) {
        const g = new THREE.Group();
        const mat = recursoTemporal(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthTest: false }));
        const aro = new THREE.Mesh(recursoTemporal(new THREE.TorusGeometry(1.1, 0.12, 8, 24)), mat);
        aro.rotation.x = Math.PI / 2; g.add(aro); g.position.set(x, 0.6, z);
        grupoMundoCombate.add(g); return g;
    }
    function prepararObjetivoMision() {
        if (objetivoMision) (objetivoMision.balizas || []).forEach(b => retirarTemporal(b.mesh));
        objetivoMision = null;
        if (opcionesPartida.entrenamiento || opcionesPartida.practicaAvion) {
            const e = opcionesPartida.entrenamiento || {};
            objetivoMision = { tipo: 'entrenamiento', variante: ['estaticos', 'moviles', 'enemigos'].includes(e.objetivos) ? e.objetivos : 'estaticos', cantidad: Math.max(1, Math.min(8, Number(e.cantidad) || 3)), bajas: 0, reloj: 0, completo: false };
            prepararBlancosEntrenamiento(); return;
        }
        if (estadoJuego.modalidad !== 'CampanaCasual' || opcionesPartida.forzarJefe) return;
        const tipo = TIPOS_MISION[Math.max(0, Math.min(9, estadoJuego.nivel - 1))];
        objetivoMision = { tipo, progreso: 0, total: ['rescate', 'interceptacion', 'asalto'].includes(tipo) ? 3 : (tipo === 'escolta' ? 45 : (tipo === 'supervivencia' ? 60 : 1)), integridad: 100, completo: false, balizas: [], reloj: 0 };
        estadoJuego.totalOleadas = tipo === 'as' ? 1 : 3;
        if (tipo === 'rescate') [-8, 0, 8].forEach((x, i) => objetivoMision.balizas.push({ x, z: -4 + i * 2, recogida: false, mesh: crearBalizaObjetivo(x, -4 + i * 2) }));
        if (tipo === 'escolta') { objetivoMision.transporte = crearModeloAeronave3D('NAVE_B2', 0x69f0ae); objetivoMision.transporte.position.set(0, 0, -10); grupoMundoCombate.add(objetivoMision.transporte); }
        if (tipo === 'asalto' || tipo === 'interceptacion') {
            const lista = enemigos.slice(0, 3);
            lista.forEach((en, i) => { en.objetivoEspecial = tipo; en.vidaMax = tipo === 'asalto' ? 170 : 75; en.vida = en.vidaMax; en.z = -30 - i * 4; en.x = -8 + i * 8; en.tiempoObjetivo = 0; });
        }
        avisoCombate(`Torre Killa: ${TITULOS_OBJETIVO[tipo].toLowerCase()}. Ala Inti cubre tu avance.`, 'info', 5);
    }
    function prepararBlancosEntrenamiento() {
        const m = objetivoMision;
        if (!m || m.tipo !== 'entrenamiento') return;
        estadoJuego.refuerzosPendientes = 0;
        while (enemigos.length < m.cantidad) desplegarOleadaEnemiga3D(1, true);
        enemigos.splice(m.cantidad).forEach(en => retirarTemporal(en.mesh));
        enemigos.forEach((en, i) => {
            en.blancoEntrenamiento = m.variante !== 'enemigos'; en.x = -10 + 20 * (i + 0.5) / m.cantidad; en.z = -22 - (i % 2) * 6;
            en.xEntrenamiento = en.x; en.vida = en.vidaMax = 150; en.mesh.position.set(en.x, 0.4, en.z);
        });
    }
    function actualizarObjetivoMision(dt, elapsed) {
        if (opcionesPartida.prologo && estadoJuego.tiempoMision >= 120) { finalizarMision(true); return; }
        const m = objetivoMision;
        if (!m) return;
        m.reloj += dt;
        if (m.tipo === 'entrenamiento') {
            if (!enemigos.length && m.reloj > 1) { m.reloj = 0; prepararBlancosEntrenamiento(); }
            return;
        }
        if (m.completo) return;
        if (m.tipo === 'escolta') {
            m.progreso = Math.min(m.total, m.reloj);
            m.transporte.position.x = Math.sin(elapsed * 0.6) * 5;
            proyectiles.forEach(p => {
                if (p.esEnemigo && p.activo && Math.hypot(p.x - m.transporte.position.x, p.z + 10) < 2.1) {
                    p.activo = false; m.integridad = Math.max(0, m.integridad - p.dano * 0.4);
                    crearExplosion3D(m.transporte.position.x, -10, 0xffab40, 5);
                }
            });
            if (m.integridad < 40 && !m.avisoCritico) { m.avisoCritico = true; avisoCombate('Ala Inti: el transporte pierde blindaje. Intercepta esos disparos.', 'peligro', 4); }
            if (m.integridad <= 0) { finalizarMision(false, 'TRANSPORTE_DESTRUIDO'); return; }
        } else if (m.tipo === 'supervivencia') m.progreso = Math.min(m.total, m.reloj);
        else if (m.tipo === 'rescate') m.balizas.forEach(b => {
            if (!b.recogida && Math.hypot(jugador.x - b.x, jugador.z - b.z) < 2) {
                b.recogida = true; m.progreso++; retirarTemporal(b.mesh); sonarEfecto('item'); registrarEvento('objetivo', 'rescate');
            } else if (!b.recogida) b.mesh.rotation.y += dt;
        });
        m.completo = m.progreso >= m.total;
        if (m.completo) { avisoCombate('Torre Killa: objetivo cumplido. Ala Inti: queda el comandante, apunta al punto dorado.', 'exito', 5); registrarEvento('objetivo', m.tipo); }
    }
    function textoObjetivoMision() {
        const m = objetivoMision;
        if (!m) return '';
        if (m.tipo === 'entrenamiento') return `Entrenamiento · ${m.variante} · ${m.bajas} blancos derribados · sin recompensas`;
        return `${TITULOS_OBJETIVO[m.tipo]}${m.tipo === 'interceptacion' ? ' · escape en ' + Math.max(0, 30 - Math.floor(m.reloj)) + ' s' : ''} · ${Math.floor(m.progreso)}/${m.total}${m.tipo === 'escolta' ? ' s · transporte ' + Math.ceil(m.integridad) + '%' : (m.tipo === 'supervivencia' ? ' s' : '')}`;
    }
    function enviarSenalTactica(tipo) {
        if (!esModoRed() || !estadoJuego.enCurso) return;
        const objetivo = tipo === 'marcar' ? enemigos.filter(e => e.vida > 0).reduce((a, e) => !a || Math.hypot(e.x - jugador.x, e.z - jugador.z) < Math.hypot(a.x - jugador.x, a.z - jugador.z) ? e : a, null) : null;
        const senal = { tipo, x: objetivo ? objetivo.x : jugador.x, z: objetivo ? objetivo.z : jugador.z };
        enviarRed('senalTacticaRed', { contenido: JSON.stringify(senal) });
        avisoCombate(tipo === 'ayuda' ? 'Ayuda solicitada' : (tipo === 'retirada' ? 'Señal de retirada' : 'Objetivo señalado'), 'info');
    }
    function solicitarRescateCompanero() {
        if (!esCooperativo() || estadoJuego.espectador || rescateEquipoUsado) return;
        const caido = Object.values(remotosRed).find(r => r.vida <= 0 && Math.hypot(r.x - jugador.x, r.z - jugador.z) < 6);
        if (caido) {
            if (!esClienteCooperativo()) iniciarCanalRescate(configMultijugador.nombreLocal, caido.nombre);
            else enviarRed('solicitudRecuperacionRed', { contenido: JSON.stringify({ objetivo: caido.nombre }) });
        }
    }

    function posicionPiloto(nombre) {
        if (nombre === (configMultijugador && configMultijugador.nombreLocal)) return { x: jugador.x, z: jugador.z, vida: jugador.vida, caido: estadoJuego.espectador, derribadoEn: estadoJuego.derribadoEn };
        return Object.values(remotosRed).find(r => r.nombre === nombre);
    }
    function iniciarCanalRescate(nombre, objetivo) {
        if (rescateEquipoUsado || canalRescate || !esCooperativo() || esClienteCooperativo()) return;
        const ayudante = posicionPiloto(nombre), caido = posicionPiloto(objetivo);
        if (!ayudante || !caido || ayudante.vida <= 0 || caido.vida > 0 || !Number.isFinite(caido.derribadoEn) || relojRed - caido.derribadoEn > 8 || Math.hypot(ayudante.x - caido.x, ayudante.z - caido.z) > 6) return;
        canalRescate = { nombre, objetivo, progreso: 0 };
        avisoCombate('Rescate iniciado · mantén la formación durante 3 s', 'info', 3);
    }
    function actualizarCanalRescate(dt) {
        if (!canalRescate || esClienteCooperativo()) return;
        const c = canalRescate, a = posicionPiloto(c.nombre), b = posicionPiloto(c.objetivo);
        if (!a || !b || a.vida <= 0 || b.vida > 0 || relojRed - b.derribadoEn > 8 || Math.hypot(a.x - b.x, a.z - b.z) > 6) { canalRescate = null; avisoCombate('Rescate interrumpido', 'aviso'); return; }
        c.progreso += dt;
        if (c.progreso < 3) return;
        rescateEquipoUsado = true; canalRescate = null;
        enviarRed('recuperarCompaneroRed', { contenido: JSON.stringify({ objetivo: c.objetivo }) });
        aplicarRescate(c.objetivo);
    }
    function aplicarRescate(objetivo) {
        rescateEquipoUsado = true;
        if (objetivo === configMultijugador.nombreLocal && estadoJuego.espectador) {
            estadoJuego.espectador = false; jugador.vida = Math.max(1, Math.round(jugador.vidaMax * 0.35)); jugador.escudo = 0;
            jugador.mesh.visible = true; estadoJuego.tiempoInvulnerable = 2; estadoJuego.duracionMaxInvulnerable = 2;
            registrarEvento('rescate', 'recuperado'); avisoCombate('Te recuperaron · casco al 35 %', 'exito');
        } else {
            const aliado = posicionPiloto(objetivo);
            if (aliado && aliado.vida <= 0) { aliado.vida = 35; aliado.mesh.visible = true; if (!aliado.mesh.parent) grupoMundoCombate.add(aliado.mesh); aliado.derribadoEn = null; }
        }
    }

    function iniciarPartida3D(config) {
        if(vistaArticulo)vistaArticulo.detener();
        if (medidorRendimiento) medidorRendimiento.reiniciar();
        restaurarEntornoGeneral();
        previsualizacionHangar = null; reiniciarVistaHangar();
        opcionesPartida = config; acumuladorFisica = 0; tiempoFisica = 0;
        metricasPartida = { evasionesExitosas: 0, poderesUsados: 0, suministrosRecogidos: 0, danioPorCategoria: {} }; eventosPartida = [];
        rescateEquipoUsado = false; canalRescate = null; senalesTacticas = [];
        if (['Multijugador_1v1', 'Multijugador_2v2'].includes(config.modalidad)) {
            const bonos = { NAVE_CONDOR_X: [20, 0], NAVE_F35: [0, 0], NAVE_F22: [12, 15], NAVE_B2: [0, 25], NAVE_HALCON: [-25, -10], NAVE_VIBORA: [0, 10], NAVE_TITAN: [60, 30], NAVE_VALKIRIA: [25, 25] };
            const b = (window.FlotaCondor && window.FlotaCondor.bonos[config.modeloId]) || bonos[config.modeloId] || bonos.NAVE_CONDOR_X;
            config = Object.assign({}, config, { vidaMax: 100 + b[0], escudoMax: 50 + b[1], velocidad: 21, cadenciaFactor: 1 });
            opcionesPartida = config;
        }
        if (config.prologo) { config = Object.assign({}, config, { modalidad: 'TutorialInteractivo', nivel: 2, modeloId: 'NAVE_CONDOR_X' }); opcionesPartida = config; }
        if (config.modalidad === 'CampanaIntercepcion' || config.modalidad === 'ControlDelCielo' || config.modalidad === 'Multijugador_Deathmatch' || config.modalidad === 'Multijugador_2v2_Arena') {
            iniciarArena(config);
            return;
        }
        if (window.Arena3D) window.Arena3D.detener();
        const hudCombate = document.getElementById('hud-combate');
        if (hudCombate) hudCombate.classList.remove('modo-arena');
        const kbdPoderClasico = document.querySelector('#hud-caja-superpoder kbd');
        if (kbdPoderClasico) kbdPoderClasico.textContent = 'Q';
        modoEscena = 'COMBATE';
        actualizarPresentacionCombate();
        if (window.EntradaJuego) window.EntradaJuego.modo('clasico');
        estadoJuego.ultimaCausa = null; tiempoAvisoImpacto = -10;
        if (grupoHangar) grupoHangar.visible = false;
        limpiarBarrasSaludEnemigosDOM();

        const nivelCfg = CONFIG_NIVELES_CAMPANA[config.nivel || 1] || CONFIG_NIVELES_CAMPANA[1];

        estadoJuego.modalidad = config.modalidad || 'CampanaCasual';
        configMultijugador = config.multijugador || null;
        tablaPilotos = new Map(); caidasRegistradas = new Set();
        if (configMultijugador) {
            Object.entries(configMultijugador.pilotos || {}).forEach(([nombre, p]) => tablaPilotos.set(nombre, { nombre, equipo: p.equipo || 2, derribos: 0, muertes: 0 }));
            const nombreLocal = configMultijugador.nombreLocal || (window.InterfazJuego && window.InterfazJuego.obtenerNombrePiloto()) || 'Piloto';
            tablaPilotos.set(nombreLocal, { nombre: nombreLocal, equipo: configMultijugador.equipoLocal || 1, derribos: 0, muertes: 0 });
        }
        estadoJuego.rivalesAparecidos = false;
        // Los ids de enemigos deben coincidir entre equipos cooperativos: se reinician en cada partida
        contadorIdEnemigo = 1;
        contadorEntidadCoop = 1; secuenciaCoop = 0; tiempoSnapshotCoop = 0;
        ultimoSnapshotCoop = 0; fragmentosCoop.clear(); consumidosCoop.clear();
        premiosCoop = { bajas: 0, monedas: 0, puntos: 0 }; entregasCoop = Object.create(null);
        estadoJuego.nivel = config.nivel || 1;
        estadoJuego.oleada = 1;
        estadoJuego.totalOleadas = estadoJuego.modalidad === 'CampanaCasual'
            ? nivelCfg.totalOleadas
            : (estadoJuego.modalidad === 'BatallaLibre' ? 8 : 3);
        estadoJuego.subEscalonOleada = 0;
        estadoJuego.refuerzosPendientes = 0;
        estadoJuego.temporizadorRefuerzos = 0;
        estadoJuego.temporizadorTransicionOleada = 0;
        estadoJuego.tiempoMision = 0;
        estadoJuego.duracionObjetivoMision = nivelCfg.duracionObjetivo || CONFIG_MOTOR.DURACION_OBJETIVO_NIVEL_SEG;
        estadoJuego.enFaseJefe = false;
        estadoJuego.faseJefeActual = 1;
        estadoJuego.checkpointJefe = !!config.forzarJefe;

        const elAlertaJefe = document.getElementById('hud-alerta-jefe');
        if (elAlertaJefe) elAlertaJefe.classList.add('oculta');

        estadoJuego.enCurso = true;
        estadoJuego.pausado = false;
        estadoJuego.terminado = false;
        estadoJuego.vidasReserva = 1;
        estadoJuego.usoReaparicion = false;
        estadoJuego.puntos = 0;
        estadoJuego.combo = 1;
        estadoJuego.comboMax = 1;
        estadoJuego.monedasPartida = 0;
        estadoJuego.bajas = 0;
        estadoJuego.disparos = 0;
        estadoJuego.impactos = 0;
        estadoJuego.cargaPoder = 100;
        estadoJuego.tiempoPoderActivo = 0;
        estadoJuego.duracionMaxPoderActivo = 6.0;
        estadoJuego.tiempoInvulnerable = 2.5;
        estadoJuego.duracionMaxInvulnerable = 2.5;
        estadoJuego.tiempoEnemigosParalizados = 0;
        estadoJuego.duracionMaxParalizados = 4.0;
        estadoJuego.tiempoEfectoReparacion = 0;
        estadoJuego.pasoTutorial = 1;
        estadoJuego.progresoTutorial = 0;

        construirEscenaCombate3D(estadoJuego.nivel);
        grupoMundoCombate.visible = true;
        camera.position.set(0, 17.2, 16.0);
        camera.lookAt(0, 0.0, -12.0);

        enemigos = [];
        proyectiles = [];
        suministros = [];
        peligros = [];
        meteoros3D = [];
        temporizadorMeteoro = 4.5;
        ondasExpansivas3D = [];
        remotosRed = {};
        reiniciarPoderesClasicos();

        jugador.x = 0;
        jugador.z = 2.0;
        jugador.vx = 0;
        jugador.vz = 0;
        jugador.vidaMax = config.vidaMax || 100;
        jugador.vida = jugador.vidaMax;
        jugador.escudoMax = config.escudoMax || 50;
        jugador.escudo = jugador.escudoMax;
        estadoJuego.espectador = false;
        estadoJuego.menuRed = false;
        estadoJuego.ultimoAtacante = '';
        estadoJuego.motivoFin = null;
        estadoJuego.tiempoLatidoEspectador = 0;
        // Rivales que deben caer para ganar (humanos de la sala + IA). Antes bastaba con que la lista
        // de enemigos quedara vacía, y un rival que aún no había enviado datos no contaba.
        estadoJuego.rivalesEsperados = [];
        estadoJuego.rivalesCaidos = new Set();
        if (configMultijugador) {
            const eqLocal = configMultijugador.equipoLocal || 1;
            Object.keys(configMultijugador.pilotos || {}).forEach(n => {
                const d = configMultijugador.pilotos[n];
                if (estadoJuego.modalidad !== 'Multijugador_Cooperativo' && (d.equipo || 2) !== eqLocal) estadoJuego.rivalesEsperados.push(n);
            });
            (configMultijugador.rivalesIA || []).forEach(b => estadoJuego.rivalesEsperados.push(b.nombre || 'Piloto IA'));
        }
        if (esModoPvP()) {
            jugador.vidaMax = Math.round(jugador.vidaMax * PVP.factorVida);
            jugador.vida = jugador.vidaMax;
            jugador.escudoMax = Math.round(jugador.escudoMax * PVP.factorEscudo);
            jugador.escudo = jugador.escudoMax;
            estadoJuego.vidasReserva = 0; // igualdad: nadie tiene una vida extra que el rival no ve
        }
        jugador.modeloId = config.modeloId || 'NAVE_CONDOR_X';
        jugador.colorSkin = Number.isInteger(config.colorSkin) ? config.colorSkin & 0xffffff : COLOR_PINTURA_DEFECTO;
        jugador.personalizacion = normalizarPersonalizacion(config.personalizacion);
        jugador.perfil = PERFILES_VUELO[jugador.modeloId] || PERFILES_VUELO.NAVE_CONDOR_X;
        jugador.velocidadBase = (config.velocidad || 21) * jugador.perfil.factorVelocidad;
        jugador.cadenciaFactor = (config.cadenciaFactor || 1.0) * jugador.perfil.factorCadencia;
        jugador.tiempoManiobra = 0;
        jugador.cooldownManiobra = 0;
        jugador.rollVisual = 0;

        jugador.mesh = crearModeloAeronave3D(jugador.modeloId, jugador.colorSkin, false, false, false, jugador.personalizacion);
        jugador.mesh.position.set(jugador.x, 0, jugador.z);
        jugador.mesh.renderOrder = 10;
        grupoMundoCombate.add(jugador.mesh);

        // Estelas de punta de ala (se reconstruyen con el color de la pintura equipada)
        if (jugador.estelas) jugador.estelas.forEach(e => { scene.remove(e.mesh); e.mesh.geometry.dispose(); e.mesh.material.dispose(); });
        jugador.estelas = [crearEstela(jugador.colorSkin), crearEstela(jugador.colorSkin)];
        jugador.estelas.forEach(e => scene.add(e.mesh));
        vaciarPoolParticulas();
        if (lineasVelocidad) lineasVelocidad.visible = lineasVelocidad.userData.habilitado !== false;
        escalaTiempo = 1.0;
        tiempoCamaraSlowMo = 0;
        estadoJuego.sacudidaCamara = 0;
        estadoJuego.tiempoFlashDano = 0;
        estadoJuego.dificultad = dificultadActual;
        estadoJuego.temporizadorCierreVictoria = null;
        reiniciarCamaraCombate();

        if (estadoJuego.modalidad === 'TutorialInteractivo') {
            // El suministro se crea al entrar en su instrucción, no bajo el avión inicial.
        } else if (estadoJuego.modalidad === 'Multijugador_1v1' || estadoJuego.modalidad === 'Multijugador_2v2') {
            desplegarDueloMultijugador3D();
        } else if (estadoJuego.modalidad === 'Multijugador_Cooperativo') {
            desplegarCooperativo3D();
        } else if ((estadoJuego.checkpointJefe || config.forzarJefe) && estadoJuego.modalidad === 'CampanaCasual') {
            desplegarJefeFinal3D();
        } else {
            desplegarOleadaEnemiga3D(1, false);
        }

        prepararObjetivoMision();
        if (config.expedicion && config.expedicion.activa) {
            if (config.expedicion.ventaja === 'reparar') { jugador.escudoMax += 30; jugador.escudo = jugador.escudoMax; }
            if (config.expedicion.ventaja === 'mejora') jugador.cadenciaFactor *= 1.15;
        }
        if (config.prologo) avisoCombate('Torre Killa: alerta sobre Titicaca. Ala Inti: vuela conmigo, sigue las indicaciones.', 'info', 6);
        actualizarHudDOM();
        actualizarChipsPotenciadoresDOM();
    }

    // Avión de otro piloto con su modelo y pintura; el anillo inferior indica el bando (verde aliado, rojo rival)
    function crearAeronaveDePiloto(naveId, colorHex, esRival, personalizacion) {
        const raiz = new THREE.Group();
        const modelo = crearModeloAeronave3D(PERFILES_VUELO[naveId] ? naveId : 'NAVE_CONDOR_X', colorHex ?? COLOR_PINTURA_DEFECTO, false, false, false, personalizacion);
        if (esRival) modelo.rotation.y = Math.PI;
        raiz.add(modelo);
        asegurarRecursosCompartidos3D();
        const anillo = new THREE.Mesh(recursosCompartidos3D.geomAnilloPoderFino, obtenerMaterialGlowCompartido(esRival ? 0xff3355 : 0x3ddc97, 0.55));
        anillo.rotation.x = Math.PI / 2;
        anillo.position.y = -0.3;
        anillo.scale.set(0.95, 0.95, 1);
        raiz.add(anillo);
        if (esRival) adjuntarNodosEfectosAeronave(raiz, 0xff3355, true, false, naveId);
        raiz.userData.esAeronavePiloto = true;
        return raiz;
    }

    function desplegarDueloMultijugador3D() {
        estadoJuego.oleada = 1;
        estadoJuego.totalOleadas = 1;
        estadoJuego.enFaseJefe = false;

        const rivalesIA = (configMultijugador && configMultijugador.rivalesIA) || [];
        const cantidadRivales = rivalesIA.length;
        for (let i = 0; i < cantidadRivales; i++) {
            const bot = rivalesIA[i];
            const modelo = PERFILES_VUELO[bot.nave] ? bot.nave : 'NAVE_F35';
            const meshRival = crearAeronaveDePiloto(modelo, bot.color, true, bot.personalizacion);
            const posX = (i - (cantidadRivales - 1) / 2) * 7.5;
            const posZ = -98 - i * 5.5;
            meshRival.position.set(posX, 0.4, posZ);
            grupoMundoCombate.add(meshRival);

            enemigos.push({
                id: contadorIdEnemigo++,
                mesh: meshRival,
                modeloId: modelo,
                color: colorDisparoAmistoso(bot.color),
                x: posX,
                z: posZ,
                prevX: posX,
                prevZ: posZ,
                yaw: 0,
                xMeta: posX,
                zMeta: -28.0 - i * 5.0,
                estado: 'ENTRADA',
                tiempoEstado: 0,
                tiempoPatrulla: i * 1.5,
                indice: i,
                vxRepulsion: 0,
                vzRepulsion: 0,
                vida: PVP.vidaRivalIA,
                vidaMax: PVP.vidaRivalIA,
                vidaVisualLag: PVP.vidaRivalIA,
                esJefe: false,
                esRivalMultijugador: true,
                cooldown: 2.5 + i * 0.5,
                nombre: bot.nombre || `Piloto IA ${i + 1}`
            });
        }
        if (cantidadRivales > 0) estadoJuego.rivalesAparecidos = true;
        desplegarAliadoIA();
        actualizarHudDOM();
    }

    // Compañero de IA (solo si se añadió en la sala): vuela en formación y dispara al frente
    function desplegarAliadoIA() {
        const aliados = (configMultijugador && configMultijugador.aliadosIA) || [];
        if (!aliados.length) return;
        const bot = aliados[0];
        const meshAliado = crearAeronaveDePiloto(bot.nave, bot.color, false, bot.personalizacion);
        meshAliado.position.set(3.8, 0, 2.0);
        grupoMundoCombate.add(meshAliado);
        remotosRed['aliado_coop'] = {
            mesh: meshAliado,
            modeloId: bot.nave, color: colorDisparoAmistoso(bot.color),
            x: 3.8,
            z: 2.0,
            vida: 120,
            nombre: bot.nombre || 'Compañero IA',
            cooldownDisparo: 0.25
        };
    }

    // Un solo simulador del mundo cooperativo: el anfitrión asigna identidades,
    // mueve IA/obstáculos y decide las oleadas; los invitados replican instantáneas.
    const esCooperativo = () => estadoJuego.modalidad === 'Multijugador_Cooperativo';
    const esClienteCooperativo = () => esCooperativo() && !(configMultijugador && configMultijugador.esHost);
    let secuenciaCoop = 0, tiempoSnapshotCoop = 0, contadorEntidadCoop = 1;
    let ultimoSnapshotCoop = 0, fragmentosCoop = new Map();
    const consumidosCoop = new Set();
    let premiosCoop = { bajas: 0, monedas: 0, puntos: 0 };
    let entregasCoop = Object.create(null);
    const numeroCoop = n => Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
    function emitirCooperativo(datos) {
        enviarRed('estadoCooperativoRed', { contenido: JSON.stringify(datos), fiable: datos.kind !== 'mundo' });
    }
    function enviarMundoCooperativo(dt = 0) {
        if (!esCooperativo() || esClienteCooperativo()) return;
        tiempoSnapshotCoop -= dt;
        if (tiempoSnapshotCoop > 0) return;
        tiempoSnapshotCoop = 0.2;
        const mundo = {
            oleada: estadoJuego.oleada, conJefe: estadoJuego.enFaseJefe, faseJefe: estadoJuego.faseJefeActual, tiempo: numeroCoop(estadoJuego.tiempoMision), emp: numeroCoop(estadoJuego.tiempoEnemigosParalizados),
            enemigos: enemigos.filter(e => !e.esRemotoNet).map(e => [e.id, e.modeloId, numeroCoop(e.x), numeroCoop(e.z), numeroCoop(e.vida), e.vidaMax, !!e.esElite, !!e.esJefe, e.jefe || null]),
            proyectiles: proyectiles.filter(p => p.esEnemigo && p.activo).map(p => [p.idCoop, numeroCoop(p.x), numeroCoop(p.z), numeroCoop(p.vx), numeroCoop(p.vz), p.dano, p.tipoCoop]),
            meteoros: meteoros3D.map(m => [m.idCoop, numeroCoop(m.x), numeroCoop(m.z), numeroCoop(m.vx), numeroCoop(m.vz), numeroCoop(m.radio), m.vida]),
            suministros: suministros.map(v => [v.idCoop, numeroCoop(v.x), numeroCoop(v.z), v.tipo])
        };
        const contenido = JSON.stringify(mundo);
        // Fragmentos acotados: no se aplica un mundo parcialmente recibido.
        const n = Math.ceil(contenido.length / 2000), seq = ++secuenciaCoop;
        for (let i = 0; i < n; i++) emitirCooperativo({ kind: 'mundo', seq, i, n, datos: contenido.slice(i * 2000, (i + 1) * 2000) });
    }
    function recibirMundoCooperativo(p) {
        if (!esClienteCooperativo() || p.esHost !== true) return;
        let d;
        try { d = JSON.parse(p.contenido || p.objetivo || ''); } catch (_) { return; }
        if (d.kind === 'danioJefe') {
            if (d.piloto === configMultijugador.nombreLocal && !consumidosCoop.has('J' + d.id)) {
                consumidosCoop.add('J' + d.id);
                const jefe = enemigos.find(e => e.esJefe && e.id === d.jefe);
                const actual = jefe && jefe.jefe;
                if (actual && actual.fase === d.fase && actual.ciclo === d.ciclo && !actual.emp && actual.etapa !== 'contraataque' && estadoJuego.tiempoEnemigosParalizados <= 0 && Number.isFinite(d.instante) && Math.abs(estadoJuego.tiempoMision - d.instante) <= .65 && !jugadorIntangible() && !estadoJuego.espectador) recibirDanoJugador(d.dano, 'ARMA_JEFE');
            }
            return;
        }
        if (d.kind === 'fin') {
            if (d.piloto && d.piloto !== configMultijugador.nombreLocal) return;
            // ACK no implica orden: el cierre incluye todo lo ya confirmado por el host,
            // aunque una recompensa fiable anterior aún esté esperando retransmisión.
            const entregas = Array.isArray(d.entregas) ? d.entregas : [];
            entregas.forEach(item => {
                if (!consumidosCoop.has('S' + item.id)) {
                    consumidosCoop.add('S' + item.id); aplicarSuministro(item.tipo);
                }
            });
            if (d.premios) {
                estadoJuego.bajas = d.premios.bajas;
                estadoJuego.puntos = d.premios.puntos;
                estadoJuego.monedasPartida = d.premios.monedas + entregas.reduce((n, e) => n + (e.tipo === 'monedas' ? 50 : (e.tipo === 'prisma' ? 120 : 0)), 0);
            }
            finalizarMision(!!d.victoria, d.motivo); return;
        }
        if (d.kind === 'baja') {
            if (!consumidosCoop.has('E' + d.id)) {
                consumidosCoop.add('E' + d.id);
                estadoJuego.bajas++;
                estadoJuego.monedasPartida += d.monedas;
                estadoJuego.puntos += d.puntos;
            }
            return;
        }
        if (d.kind === 'suministro') {
            if (d.piloto === configMultijugador.nombreLocal && !consumidosCoop.has('S' + d.id)) {
                consumidosCoop.add('S' + d.id);
                aplicarSuministro(d.tipo);
            }
            return;
        }
        if (d.kind !== 'mundo' || !Number.isSafeInteger(d.seq) || d.seq <= ultimoSnapshotCoop || !Number.isInteger(d.n) || d.n < 1 || d.n > 32 || !Number.isInteger(d.i) || d.i < 0 || d.i >= d.n || typeof d.datos !== 'string' || d.datos.length > 2000) return;
        if (!fragmentosCoop.has(d.seq)) fragmentosCoop.set(d.seq, { n: d.n, partes: new Map() });
        const f = fragmentosCoop.get(d.seq);
        if (f.n !== d.n) return;
        f.partes.set(d.i, d.datos);
        while (fragmentosCoop.size > 4) fragmentosCoop.delete(fragmentosCoop.keys().next().value);
        if (f.partes.size !== f.n) return;
        let mundo;
        try { mundo = JSON.parse(Array.from({ length: f.n }, (_, i) => f.partes.get(i)).join('')); } catch (_) { return; }
        if (!['enemigos', 'proyectiles', 'meteoros', 'suministros'].every(k => Array.isArray(mundo[k]) && mundo[k].length <= 500)) return;
        ultimoSnapshotCoop = d.seq;
        fragmentosCoop.clear();
        estadoJuego.oleada = mundo.oleada;
        if (typeof mundo.conJefe === 'boolean') estadoJuego.enFaseJefe = mundo.conJefe;
        if (Number.isInteger(mundo.faseJefe)) estadoJuego.faseJefeActual = mundo.faseJefe;
        estadoJuego.tiempoMision = mundo.tiempo;
        estadoJuego.tiempoEnemigosParalizados = mundo.emp || 0;
        const ids = new Set(mundo.enemigos.map(e => e[0]));
        enemigos.filter(e => !ids.has(e.id)).forEach(e => { if (e.esJefe) limpiarAmenazasJefe(e); retirarTemporal(e.mesh); eliminarBarraSaludEnemigoDOM(e); });
        enemigos = enemigos.filter(e => ids.has(e.id));
        mundo.enemigos.forEach(v => {
            let e = enemigos.find(e => e.id === v[0]);
            if (!e) {
                const mesh = crearModeloAeronave3D(v[1], 0xff6d00, true, v[7], v[6]);
                grupoMundoCombate.add(mesh);
                e = { id: v[0], modeloId: v[1], mesh, vidaMax: v[5], vidaVisualLag: v[5], esElite: v[6], esJefe: v[7], nombre: 'Escuadrón enemigo', esReplicaCoop: true };
                enemigos.push(e);
            }
            Object.assign(e, { x: v[2], z: v[3], vida: v[4] });
            if (v[8] && e.esJefe) { e.jefe = v[8]; e.nombre = window.JefesCondor.encuentro(e.jefe.nivel).nombre; adjuntarPuntoDebilJefe(e); actualizarVisualJefe(e); }
            e.mesh.position.set(e.x, 0.4, e.z);
        });
        const idsBalas = new Set(mundo.proyectiles.map(p => p[0]));
        proyectiles.filter(p => p.esEnemigo && !idsBalas.has(p.idCoop)).forEach(p => retirarTemporal(p.mesh));
        proyectiles = proyectiles.filter(p => !p.esEnemigo || idsBalas.has(p.idCoop));
        mundo.proyectiles.forEach(v => {
            if (consumidosCoop.has('P' + v[0])) return;
            let bala = proyectiles.find(p => p.esEnemigo && p.idCoop === v[0]);
            if (!bala) { crearProyectilEnemigo3D(v[1], v[2], v[3], v[4], v[5], v[6]); bala = proyectiles[proyectiles.length - 1]; bala.idCoop = v[0]; }
            Object.assign(bala, { x: v[1], z: v[2], vx: v[3], vz: v[4] });
        });
        const idsMet = new Set(mundo.meteoros.map(m => m[0]));
        meteoros3D.filter(m => !idsMet.has(m.idCoop)).forEach(m => retirarTemporal(m.mesh));
        meteoros3D = meteoros3D.filter(m => idsMet.has(m.idCoop));
        mundo.meteoros.forEach(v => {
            if (consumidosCoop.has('M' + v[0])) return;
            let met = meteoros3D.find(m => m.idCoop === v[0]);
            if (!met) { const mesh = crearMallaMeteoro3D(v[5]); grupoMundoCombate.add(mesh); met = { idCoop: v[0], mesh, radio: v[5], rotX: 0.5, rotY: 0.4 }; meteoros3D.push(met); }
            Object.assign(met, { x: v[1], z: v[2], vx: v[3], vz: v[4], vida: v[6] });
        });
        const idsSum = new Set(mundo.suministros.map(v => v[0]));
        suministros.filter(v => !idsSum.has(v.idCoop)).forEach(v => retirarTemporal(v.mesh));
        suministros = suministros.filter(v => idsSum.has(v.idCoop));
        mundo.suministros.forEach(v => {
            if (consumidosCoop.has('S' + v[0])) return;
            let item = suministros.find(s => s.idCoop === v[0]);
            if (!item) { generarSuministro3D(v[1], v[2], v[3], 0, 0); item = suministros[suministros.length - 1]; item.idCoop = v[0]; }
            item.x = v[1]; item.z = v[2];
        });
    }

    function desplegarCooperativo3D() {
        estadoJuego.oleada = 1;
        estadoJuego.totalOleadas = opcionesPartida.forzarJefe ? 1 : 6;
        estadoJuego.enFaseJefe = false;
        desplegarAliadoIA();
        if (!esClienteCooperativo()) { if (opcionesPartida.forzarJefe) desplegarJefeFinal3D(); else desplegarOleadaEnemiga3D(1, false); }
        enviarMundoCooperativo();
    }

    // Diseño de progresión táctica para 10 oleadas variadas (~2 min 30 seg por nivel)
    function obtenerPlanOleadaTactica(nivel, numOleada, esRefuerzo) {
        const cfgNivel = CONFIG_NIVELES_CAMPANA[nivel] || CONFIG_NIVELES_CAMPANA[1];
        const vidaBase = cfgNivel.vidaBaseEnemigo + numOleada * 5;

        const arquetipos = {
            1: { titulo: 'Vanguardia de Exploración', formacion: 0, naves: ['LIGERO', 'LIGERO', 'ATAQUE'], refuerzos: 2, meteoros: 0 },
            2: { titulo: 'Patrulla de Intercepción', formacion: 1, naves: ['LIGERO', 'ATAQUE', 'LIGERO'], refuerzos: 2, meteoros: 0 },
            3: { titulo: 'Escuadrón de Asalto Víbora', formacion: 2, naves: ['ATAQUE', 'LIGERO', 'ATAQUE', 'LIGERO'], refuerzos: 2, meteoros: 1 },
            4: { titulo: 'Corredor de Tormenta de Meteoros', formacion: 0, naves: ['LIGERO', 'ATAQUE', 'LIGERO'], refuerzos: 2, meteoros: 2, suministroExtra: 'escudo' },
            5: { titulo: 'Comandante de Sub-Sector (Élite)', formacion: 3, naves: ['ATAQUE', 'PESADO_ELITE', 'ATAQUE'], refuerzos: 2, meteoros: 1, suministroExtra: 'energia' },
            6: { titulo: 'Pinza Táctica de Flanco', formacion: 2, naves: ['LIGERO', 'ATAQUE', 'ATAQUE', 'LIGERO'], refuerzos: 3, meteoros: 0 },
            7: { titulo: 'División Acorazada Gólem', formacion: 3, naves: ['PESADO', 'LIGERO', 'ATAQUE', 'PESADO'], refuerzos: 2, meteoros: 1 },
            8: { titulo: 'Cinturón Sísmico de Asteroides', formacion: 1, naves: ['ATAQUE', 'LIGERO', 'ATAQUE'], refuerzos: 3, meteoros: 2, suministroExtra: 'vida' },
            9: { titulo: 'Escuadrón de Élite Pretoriano', formacion: 0, naves: ['ATAQUE', 'PESADO_ELITE', 'LIGERO', 'ATAQUE'], refuerzos: 3, meteoros: 1 },
            10: { titulo: 'Guardia Imperial del Sector', formacion: 3, naves: ['PESADO', 'ATAQUE', 'PESADO_ELITE', 'ATAQUE'], refuerzos: 2, meteoros: 1, suministroExtra: 'fuego' }
        };

        const plan = arquetipos[numOleada] || arquetipos[3];
        const listaClases = esRefuerzo
            ? (numOleada >= 6 ? ['LIGERO', 'ATAQUE', 'LIGERO'] : ['LIGERO', 'ATAQUE'])
            : plan.naves;

        return {
            titulo: plan.titulo,
            formacion: (plan.formacion + (esRefuerzo ? 1 : 0)) % 4,
            clases: listaClases,
            vidaBase: vidaBase,
            tieneRefuerzos: !esRefuerzo && plan.refuerzos > 0 && estadoJuego.modalidad !== 'TutorialInteractivo',
            meteorosEvento: esRefuerzo ? 0 : plan.meteoros,
            suministroExtra: esRefuerzo ? null : plan.suministroExtra
        };
    }

    function desplegarOleadaEnemiga3D(numOleada, esRefuerzo = false) {
        estadoJuego.oleada = numOleada;
        estadoJuego.enFaseJefe = false;

        const plan = obtenerPlanOleadaTactica(estadoJuego.nivel, numOleada, esRefuerzo);
        const cantidad = plan.clases.length;

        if (!esRefuerzo) {
            estadoJuego.subEscalonOleada = 1;
            estadoJuego.refuerzosPendientes = plan.tieneRefuerzos ? 1 : 0;
            estadoJuego.temporizadorRefuerzos = 5.4;

            if (plan.meteorosEvento > 0 && estadoJuego.modalidad !== 'TutorialInteractivo') {
                for (let m = 0; m < plan.meteorosEvento; m++) {
                    const posXMet = (m === 0) ? -7.5 + Math.random() * 5.0 : 4.5 + Math.random() * 5.0;
                    desplegarMeteoro3D(posXMet, -68 - m * 16);
                }
            }
            if (plan.suministroExtra) {
                generarSuministro3D((Math.random() - 0.5) * 12, -24, plan.suministroExtra);
            }
        } else {
            estadoJuego.subEscalonOleada = 2;
        }

        for (let i = 0; i < cantidad; i++) {
            const claveClase = plan.clases[i];
            let modelo = 'NAVE_ENEMIGO_ATAQUE';
            let nombreClase = 'Verdugo táctico';
            let factorVida = 1.05;
            let offsetZClase = -28.5;
            let colorTinte = 0xff6d00;
            let esElite = false;

            if (claveClase === 'LIGERO') {
                modelo = 'NAVE_ENEMIGO_LIGERO';
                nombreClase = 'Centinela interceptor';
                factorVida = 0.80;
                offsetZClase = -24.5;
                colorTinte = 0xff1744;
            } else if (claveClase === 'PESADO') {
                modelo = 'NAVE_ENEMIGO_PESADO';
                nombreClase = 'Ariete blindado';
                factorVida = 1.75;
                offsetZClase = -34.5;
                colorTinte = 0xd500f9;
            } else if (claveClase === 'PESADO_ELITE') {
                modelo = 'NAVE_ENEMIGO_PESADO';
                nombreClase = 'Ariete de mando [ÉLITE]';
                factorVida = 2.45;
                offsetZClase = -33.0;
                colorTinte = 0xffb800;
                esElite = true;
            }

            let xSpawn = 0;
            let zSpawn = -96;
            const spanX = Math.min(20, Math.max(10, (cantidad - 1) * 5.6));
            let xMeta = cantidad === 1 ? 0 : (-spanX / 2 + (i / (cantidad - 1)) * spanX);
            let zMeta = offsetZClase - (i % 2) * 3.2;

            if (plan.formacion === 0) {
                const dCentro = Math.abs(i - (cantidad - 1) / 2);
                xSpawn = xMeta * 1.15;
                zSpawn = -92 - dCentro * 5.0;
            } else if (plan.formacion === 1) {
                xSpawn = -13 + i * (26 / Math.max(1, cantidad - 1));
                zSpawn = -92 - i * 4.5;
            } else if (plan.formacion === 2) {
                const lado = (i % 2 === 0) ? -1 : 1;
                xSpawn = lado * (12.5 + i * 1.8);
                zSpawn = -94 - i * 3.8;
            } else {
                xSpawn = xMeta;
                zSpawn = -95 - (i % 2) * 6.0;
            }

            const meshEnemigo = crearModeloAeronave3D(modelo, colorTinte, true, false, esElite);
            if (esElite) {
                meshEnemigo.scale.multiplyScalar(1.16);
            }
            meshEnemigo.position.set(xSpawn, 0.4, zSpawn);
            grupoMundoCombate.add(meshEnemigo);

            const vidaFinal = Math.round(plan.vidaBase * factorVida);
            enemigos.push({
                id: contadorIdEnemigo++,
                mesh: meshEnemigo,
                modeloId: modelo,
                x: xSpawn,
                z: zSpawn,
                prevX: xSpawn,
                prevZ: zSpawn,
                yaw: 0,
                xMeta: Math.max(-12.0, Math.min(12.0, xMeta)),
                zMeta: zMeta,
                estado: 'ENTRADA',
                tiempoEstado: 0,
                tiempoPatrulla: i * 1.25,
                indice: enemigos.length + i,
                vxRepulsion: 0,
                vzRepulsion: 0,
                vida: vidaFinal,
                vidaMax: vidaFinal,
                vidaVisualLag: vidaFinal,
                esJefe: false,
                esElite: esElite,
                cooldown: 0.28 + i * 0.24,
                nombre: nombreClase
            });
        }
        actualizarHudDOM();
    }

    function familiaJefe(en) {
        return window.JefesCondor.familias[window.JefesCondor.encuentro(en.jefe ? en.jefe.nivel : estadoJuego.nivel).familia];
    }
    function adjuntarPuntoDebilJefe(en) {
        if (!en.mesh || en.mesh.getObjectByName('puntoDebil')) return;
        const m = new THREE.Mesh(recursoTemporal(new THREE.BoxGeometry(.65, .15, .9)), recursoTemporal(new THREE.MeshBasicMaterial({ color: 0xffd54f, toneMapped: false })));
        m.name = 'puntoDebil'; m.position.y = 2.6; m.visible = false; en.mesh.add(m);
    }
    function limpiarAmenazasJefe(en) {
        if (en.visualesJefe) en.visualesJefe.mallas.forEach(retirarTemporal);
        en.visualesJefe = null;
        if (en.mesh) { const punto = en.mesh.getObjectByName('puntoDebil'); if (punto) punto.visible = false; }
    }
    function limpiarProyectilesJefe(en) {
        proyectiles.filter(p => p.idJefe === en.id).forEach(p => retirarTemporal(p.mesh));
        proyectiles = proyectiles.filter(p => p.idJefe !== en.id);
    }
    function cajaAmenazaJefe(x, z, ancho, largo, color, opacidad, y = -.55) {
        const m = new THREE.Mesh(recursoTemporal(new THREE.BoxGeometry(1, .07, 1)), recursoTemporal(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opacidad, depthWrite: false, toneMapped: false })));
        m.position.set(x, y, z); m.scale.set(ancho, 1, largo); grupoMundoCombate.add(m); return m;
    }
    function actualizarVisualJefe(en) {
        const e = en.jefe;
        if (!e || !en.mesh) return;
        adjuntarPuntoDebilJefe(en);
        const debil = window.JefesCondor.debilidad(e), punto = en.mesh.getObjectByName('puntoDebil');
        punto.position.x = debil.x;
        punto.position.z = e.fase === 3 ? -2.3 : .5;
        punto.visible = debil.expuesta && en.vida > 0;
        // No hay destellos alternantes: forma y texto señalan la ventana incluso sin color.
        punto.material.color.setHex(debil.expuesta ? 0xffd54f : 0x76251e);
        const visible = e.plan && ['anticipacion', 'amenaza'].includes(e.etapa) && en.vida > 0;
        if (!visible) { if (en.visualesJefe) limpiarAmenazasJefe(en); punto.visible = debil.expuesta && en.vida > 0; return; }
        const clave = `${e.fase}:${e.ciclo}:${e.plan.tipo}`;
        if (!en.visualesJefe || en.visualesJefe.clave !== clave) {
            limpiarAmenazasJefe(en);
            const v = en.visualesJefe = { clave, mallas: [], minas: [], ultimoDano: Object.create(null), consumidas: new Set() };
            const agregar = m => { v.mallas.push(m); return m; };
            if (e.plan.tipo === 'bombardeo') {
                e.plan.carriles.forEach(x => { agregar(cajaAmenazaJefe(x, -10, 3.4, 47, 0x15151b, .48)); agregar(cajaAmenazaJefe(x, -10, 2.5, 47, 0xffbc64, .24)); });
                e.plan.refugios.forEach(x => agregar(cajaAmenazaJefe(x, 1, 3.4, 8, 0x7fe7dd, .13)));
            } else if (e.plan.tipo === 'minas') {
                e.plan.minas.forEach((mina, i) => {
                    const m = new THREE.Mesh(recursoTemporal(new THREE.ConeGeometry(mina.radio, .12, 3)), recursoTemporal(new THREE.MeshBasicMaterial({ color: 0xffc86a, transparent: true, opacity: .32, depthWrite: false, toneMapped: false })));
                    m.position.set(mina.x, -.4, mina.z); grupoMundoCombate.add(m); agregar(m); v.minas.push(m);
                });
            } else {
                v.haz = agregar(cajaAmenazaJefe(0, 0, .5, 1, 0xffbc64, .32, .45));
                v.borde = agregar(cajaAmenazaJefe(0, 0, 1.2, 1, 0x100c16, .4, .42));
            }
        }
        const v = en.visualesJefe, activa = e.etapa === 'amenaza';
        if (v.minas.length) v.minas.forEach(m => { m.material.opacity = activa ? .68 : .32; m.material.color.setHex(activa ? colorAmenazaActual() : 0xffc86a); });
        if (v.haz) {
            const barrido = e.plan.tipo === 'barrido';
            const x1 = barrido ? (activa ? window.JefesCondor.posicionBarrido(e) : (e.plan.sentido > 0 ? -11 : 11)) : e.plan.xFijada;
            const z1 = 12, x0 = en.x, z0 = en.z + familiaJefe(en).radioZ;
            const largo = Math.hypot(x1 - x0, z1 - z0);
            [v.haz, v.borde].forEach(m => { m.position.x = (x1 + x0) / 2; m.position.z = (z1 + z0) / 2; m.scale.z = largo; m.rotation.y = Math.atan2(x1 - x0, z1 - z0); });
            v.haz.material.opacity = activa && barrido ? .85 : .32;
            v.haz.material.color.setHex(activa ? colorAmenazaActual() : 0xffbc64);
            // La guía de intercepción no hace daño; las salvas físicas sí.
            v.haz.visible = barrido || !activa; v.borde.visible = v.haz.visible;
        }
    }
    let contadorImpactoJefe = 0;
    function aplicarAmenazaJefe(en, idZona, colisiona) {
        const v = en.visualesJefe;
        if (!v || esClienteCooperativo() || en.jefe.etapa !== 'amenaza') return;
        const ahora = estadoJuego.tiempoMision;
        const probar = (nombre, x, z, local, remoto) => {
            if (!colisiona(x, z)) return;
            const clave = nombre + ':' + idZona;
            if (en.jefe.plan.tipo === 'minas') { if (v.consumidas.has(clave)) return; }
            else if (ahora - (v.ultimoDano[clave] ?? -100) < .45) return;
            if (local && (jugadorIntangible() || estadoJuego.espectador)) return;
            if (remoto && remoto.tiempoManiobra > 0) return;
            v.ultimoDano[clave] = ahora; v.consumidas.add(clave);
            const dano = en.jefe.plan.dano;
            if (local) recibirDanoJugador(dano, 'ARMA_JEFE');
            else emitirCooperativo({ kind: 'danioJefe', piloto: nombre, dano, jefe: en.id, fase: en.jefe.fase, ciclo: en.jefe.ciclo, instante: numeroCoop(ahora), id: `${en.id}:${++contadorImpactoJefe}` });
        };
        probar(configMultijugador && configMultijugador.nombreLocal || 'local', jugador.x, jugador.z, true);
        if (esCooperativo()) Object.values(remotosRed).filter(r => r.esAliado && r.vida > 0).forEach(r => probar(r.nombre, r.x, r.z, false, r));
    }
    function dispararSalvaJefe(en, plan, numero) {
        const crear = (x, z, vx, vz, tipo) => { const p = crearProyectilEnemigo3D(x, z, vx, vz, plan.dano, tipo); p.idJefe = en.id; };
        if (plan.tipo === 'bombardeo') plan.carriles.forEach(x => crear(x, en.z + familiaJefe(en).radioZ + 1, 0, plan.velocidad, 'haz_pesado'));
        else if (plan.tipo === 'intercepcion') {
            const origen = { x: en.x + (numero % 2 ? -1 : 1) * familiaJefe(en).radioX * .55, z: en.z + familiaJefe(en).radioZ };
            const angulo = Math.atan2(plan.xFijada - origen.x, plan.zFijada - origen.z);
            [-.09, 0, .09].forEach(d => crear(origen.x, origen.z, Math.sin(angulo + d) * plan.velocidad, Math.cos(angulo + d) * plan.velocidad, 'laser_dirigido'));
        }
    }
    function actualizarEncuentroJefe(en, dt, emp) {
        if (!en.jefe || en.vida <= 0 || esClienteCooperativo()) return;
        const eventos = window.JefesCondor.avanzar(en.jefe, dt, { activo: true, vida: en.vida, vidaMax: en.vidaMax, emp, xJugador: jugador.x, zJugador: jugador.z });
        eventos.forEach(ev => {
            if (['fase', 'cancelar', 'exponer'].includes(ev.tipo)) {
                limpiarAmenazasJefe(en);
                // Ni un rayo pendiente ni una bala anterior se ocultan tras el aviso de contraataque.
                limpiarProyectilesJefe(en);
            }
            if (['anunciar', 'fase', 'exponer'].includes(ev.tipo)) {
                estadoJuego.faseJefeActual = en.jefe.fase;
                // El panel del jefe muestra la maniobra durante toda su duración.
                // Repetirla en el centro oculta al capital y sus trayectorias.
                actualizarHudDOM();
            }
            if (ev.tipo === 'salva') dispararSalvaJefe(en, ev.plan, ev.numero);
        });
        actualizarVisualJefe(en);
        if (!emp && en.jefe.etapa === 'amenaza' && en.visualesJefe) {
            if (en.jefe.plan.tipo === 'minas') en.jefe.plan.minas.forEach((m, i) => aplicarAmenazaJefe(en, i, (x, z) => Math.hypot(x - m.x, z - m.z) < m.radio));
            if (en.jefe.plan.tipo === 'barrido') {
                const z0 = en.z + familiaJefe(en).radioZ, x1 = window.JefesCondor.posicionBarrido(en.jefe);
                aplicarAmenazaJefe(en, 'barrido', (x, z) => z >= z0 && z <= 12 && Math.abs(x - (en.x + (x1 - en.x) * (z - z0) / (12 - z0))) < .95);
            }
        }
    }
    function impactaCuerpoJefe(en, p) {
        const f = familiaJefe(en), extra = p.radioColision || .22;
        const rx = f.radioX + extra, rz = f.radioZ + extra;
        return distanciaPuntoASegmento((p.prevX - en.x) / rx, (p.prevZ - en.z) / rz, (p.x - en.x) / rx, (p.z - en.z) / rz, 0, 0) <= 1;
    }

    function desplegarJefeFinal3D() {
        meteoros3D.forEach(m => retirarTemporal(m.mesh)); meteoros3D = [];
        proyectiles.filter(p => p.esEnemigo).forEach(p => retirarTemporal(p.mesh));
        proyectiles = proyectiles.filter(p => !p.esEnemigo);
        estadoJuego.enFaseJefe = true;
        estadoJuego.faseJefeActual = 1;
        estadoJuego.checkpointJefe = true;
        estadoJuego.refuerzosPendientes = 0;
        // Al iniciar desde el checkpoint del jefe la oleada quedaba en 1 y, tras derrotarlo,
        // la misión reanudaba las oleadas en lugar de declarar la victoria
        estadoJuego.oleada = estadoJuego.totalOleadas;
        sonarEfecto('poder');

        const encuentro = window.JefesCondor.encuentro(estadoJuego.nivel);
        const familia = window.JefesCondor.familias[encuentro.familia];
        const vidaJefe = encuentro.vida;
        const nombre = encuentro.nombre;
        const meshJefe = crearModeloAeronave3D(familia.modelo, 0xff1744, true, true, false);

        meshJefe.position.set(0, 0.8, -105);
        grupoMundoCombate.add(meshJefe);

        enemigos.push({
            id: contadorIdEnemigo++,
            mesh: meshJefe,
            modeloId: familia.modelo,
            jefe: window.JefesCondor.crear(estadoJuego.nivel),
            x: 0,
            z: -105,
            prevX: 0,
            prevZ: -105,
            yaw: 0,
            xMeta: 0,
            zMeta: -30.0,
            estado: 'ENTRADA',
            tiempoEstado: 0,
            tiempoPatrulla: 0,
            indice: 0,
            vxRepulsion: 0,
            vzRepulsion: 0,
            vida: vidaJefe,
            vidaMax: vidaJefe,
            vidaVisualLag: vidaJefe,
            esJefe: true,
            escoltaDesplegada: false,
            cooldown: 0.35,
            patronDisparo: 0,
            nombre: nombre
        });

        const jefe = enemigos[enemigos.length - 1];
        adjuntarPuntoDebilJefe(jefe);
        crearOndaExpansiva3D(0, -6.5, 0xff1744, 26);
        actualizarHudDOM();
    }

    // ========================================================================
    // GENERADORES DE PROYECTILES Y FÍSICAS VECTORIALES NORMALIZADAS + CCD
    // ========================================================================
    // Aplica un impacto propio. Sobre un piloto remoto solo se informa y se muestra: decide su dueño.
    function danarEnemigo(en, dano, impacto = null) {
        if (en.esJefe && esClienteCooperativo()) {
            enviarRed('solicitudCooperativaRed', { contenido: JSON.stringify({ accion: 'impactoJefe', id: en.id, dano, x: impacto && impacto.x }) });
            return;
        }
        if (en.esJefe && en.jefe) {
            const factor = window.JefesCondor.multiplicadorImpacto(en.jefe, impacto, en);
            dano *= factor;
            if (factor > 1) registrarEvento('impacto', 'puntoDebil', dano);
        }
        en.tiempoImpactoReciente = 0.16;
        en.tiempoDestello = 0.09;
        if (en.esRemotoNet) {
            if (en.idRed && en.vida > 0) {
                enviarRed('impactoRed', { objetivo: en.idRed, dano: dano });
                mostrarNumeroDano(en, Math.max(1, Math.round(dano * PVP.factorDano)));
            }
            return;
        }
        if (esClienteCooperativo()) {
            enviarRed('impactoRed', { objetivo: 'E' + en.id, dano });
            return;
        }
        en.vida -= dano;
        en.ultimoDanoLocal = true;
        if (en.esRivalMultijugador) mostrarNumeroDano(en, dano);
    }

    // Número de daño flotante sobre el objetivo (confirmación visual del impacto)
    function mostrarNumeroDano(en, valor) {
        const cont = document.getElementById('hud-barras-enemigos-mundo');
        if (!cont || !camera || !en) return;
        vecProyeccionTemp.set(en.x, 1.6, en.z);
        vecProyeccionTemp.project(camera);
        if (vecProyeccionTemp.z > 1 || vecProyeccionTemp.z < -1) return;
        const el = document.createElement('span');
        el.className = 'numero-dano';
        el.textContent = '-' + valor;
        el.style.left = ((vecProyeccionTemp.x * 0.5 + 0.5) * window.innerWidth + (Math.random() - 0.5) * 26) + 'px';
        el.style.top = ((-vecProyeccionTemp.y * 0.5 + 0.5) * window.innerHeight) + 'px';
        cont.appendChild(el);
        setTimeout(() => el.remove(), 750);
    }

    // Aviso breve en el centro del HUD (derribos, desconexiones, modo espectador)
    function avisoCombate(texto, tipo = 'info', segundos = 2.6) {
        const el = document.getElementById('hud-aviso-combate');
        if (!el) return;
        el.textContent = texto;
        el.className = 'hud-aviso-combate ' + tipo;
        void el.offsetWidth;
        el.classList.add('visible');
        clearTimeout(el._t);
        el._t = setTimeout(() => el.classList.remove('visible'), segundos * 1000);
    }

    function crearMallaRayoPlasma(colorHex, longitud = 1.8, radioCore = 0.085, radioGlow = 0.23, conPunta = false, conContorno = false) {
        asegurarRecursosCompartidos3D();
        const grupo = new THREE.Group();

        if (conContorno) {
            const matContorno = obtenerMaterialContorno(colorHex);
            const contorno = new THREE.Mesh(recursosCompartidos3D.geomCilindroUnitario, matContorno);
            contorno.scale.set(radioGlow * 1.7, radioGlow * 1.7, longitud * 1.25);
            contorno.renderOrder = 1;
            grupo.add(contorno);
            if (conPunta) {
                const puntaContorno = new THREE.Mesh(recursosCompartidos3D.geomEsferaUnitaria, matContorno);
                puntaContorno.scale.set(radioGlow * 2.1, radioGlow * 2.1, radioGlow * 2.5);
                puntaContorno.position.set(0, 0, longitud * 0.42);
                puntaContorno.renderOrder = 1;
                grupo.add(puntaContorno);
            }
        }

        const core = new THREE.Mesh(recursosCompartidos3D.geomCilindroUnitario, recursosCompartidos3D.matNucleoProyectil);
        core.scale.set(radioCore, radioCore, longitud);
        core.renderOrder = 3;
        grupo.add(core);

        const matGlow = obtenerMaterialProyectil(colorHex, 0.95);
        const glow = new THREE.Mesh(recursosCompartidos3D.geomCilindroUnitario, matGlow);
        glow.scale.set(radioGlow, radioGlow, longitud * 1.15);
        glow.renderOrder = 2;
        grupo.add(glow);

        if (conPunta) {
            const flare = new THREE.Mesh(recursosCompartidos3D.geomEsferaUnitaria, matGlow);
            flare.scale.set(radioGlow * 1.35, radioGlow * 1.35, radioGlow * 1.8);
            flare.position.set(0, 0, longitud * 0.42);
            flare.renderOrder = 2;
            grupo.add(flare);
        }

        return grupo;
    }

    function crearMallaOrbePlasma(colorHex, radio = 0.40) {
        asegurarRecursosCompartidos3D();
        const grupo = new THREE.Group();

        const contorno = new THREE.Mesh(recursosCompartidos3D.geomEsferaUnitaria, obtenerMaterialContorno(colorHex));
        contorno.scale.set(radio * 1.5, radio * 1.5, radio * 1.5);
        contorno.renderOrder = 1;
        grupo.add(contorno);

        const core = new THREE.Mesh(recursosCompartidos3D.geomEsferaUnitaria, recursosCompartidos3D.matNucleoProyectil);
        const rCore = radio * 0.45;
        core.scale.set(rCore, rCore, rCore);
        core.renderOrder = 3;
        grupo.add(core);

        const matGlow = obtenerMaterialProyectil(colorHex, 0.95);
        const glow = new THREE.Mesh(recursosCompartidos3D.geomEsferaUnitaria, matGlow);
        glow.scale.set(radio, radio, radio);
        glow.renderOrder = 2;
        grupo.add(glow);

        const halo = new THREE.Mesh(recursosCompartidos3D.geomHaloOrbe, matGlow);
        halo.scale.set(radio * 1.15, radio * 1.15, 1);
        halo.rotation.x = -Math.PI / 2;
        grupo.add(halo);

        return grupo;
    }

    // Calcula un vector de velocidad 100% normalizado con rapidez constante ||v|| = velocidadTotal
    function calcularVectorDisparoNormalizado(origenX, origenZ, destinoX, destinoZ, velocidadTotal, anguloSpreadRad = 0, conPrediccion = true) {
        // Puntería predictiva parcial (según dificultad y nivel): obliga a cambiar de rumbo, no solo a quedarse quieto
        if (conPrediccion) {
            const punteria = Math.min(0.85, modDificultad().punteria + (estadoJuego.nivel - 1) * 0.03);
            if (punteria > 0) {
                const tVuelo = Math.hypot(destinoX - origenX, destinoZ - origenZ) / Math.max(1, velocidadTotal);
                destinoX += jugador.vx * tVuelo * punteria;
                destinoZ += jugador.vz * tVuelo * punteria;
            }
        }
        let dx = destinoX - origenX;
        let dz = destinoZ - origenZ;
        const len = Math.hypot(dx, dz);
        if (len < 0.001) {
            dx = 0;
            dz = 1;
        } else {
            dx /= len;
            dz /= len;
        }
        // Garantizar siempre avance frontal hacia el corredor del jugador (+Z)
        if (dz < 0.28) {
            dz = 0.28;
            const norm = Math.hypot(dx, dz);
            dx /= norm;
            dz /= norm;
        }
        const angulo = Math.atan2(dx, dz) + anguloSpreadRad;
        return {
            vx: Math.sin(angulo) * velocidadTotal,
            vz: Math.cos(angulo) * velocidadTotal,
            yaw: angulo
        };
    }

    // Transforma el offset local del cañón (ala/proa) según la orientación yaw actual del enemigo
    function transformarOffsetBoquilla(en, localX, localZ) {
        const yaw = en.yaw || 0;
        const cosY = Math.cos(yaw);
        const sinY = Math.sin(yaw);
        return {
            x: en.x + localX * cosY + localZ * sinY,
            z: en.z - localX * sinY + localZ * cosY
        };
    }

    // Detección de Colisión Continua (CCD): distancia mínima de un punto (cx, cz) al segmento (ax,az)->(bx,bz)
    function distanciaPuntoASegmento(ax, az, bx, bz, cx, cz) {
        const abx = bx - ax;
        const abz = bz - az;
        const lenSq = abx * abx + abz * abz;
        if (lenSq < 0.000001) return Math.hypot(cx - ax, cz - az);
        const t = Math.max(0, Math.min(1, ((cx - ax) * abx + (cz - az) * abz) / lenSq));
        const projX = ax + t * abx;
        const projZ = az + t * abz;
        return Math.hypot(cx - projX, cz - projZ);
    }

    function crearDestelloBoquilla3D(x, z, colorHex) {
        emitirParticula(false, x, 0.5, z, 0, 0, 4.0, 0.09, 0.95, 0.55, colorHex, 0.92, 0, 0);
    }

    // ========================================================================
    // FÍSICA, DISPAROS 3D, POTENCIADORES Y EFECTOS DE PARTÍCULAS
    // ========================================================================
    function dispararJugador3D() {
        if (!estadoJuego.enCurso || estadoJuego.pausado || estadoJuego.terminado || estadoJuego.espectador || estadoJuego.menuRed) return;
        if (jugador.cooldownDisparo > 0) return;

        const sobrecarga = estadoJuego.tiempoPoderActivo > 0;
        jugador.cooldownDisparo = (0.16 / jugador.cadenciaFactor) * (sobrecarga ? 0.55 : 1.0);
        sonarDisparoFirma(jugador.modeloId, { sobrecarga });

        if (estadoJuego.modalidad === 'TutorialInteractivo' && estadoJuego.pasoTutorial === 2) {
            estadoJuego.progresoTutorial++;
            if (estadoJuego.progresoTutorial >= 5) {
                estadoJuego.pasoTutorial = 3;
                estadoJuego.progresoTutorial = 0;
                generarSuministro3D(6, -3, 'energia', 0, 0);
            }
        }

        const colorLaser = colorDisparoAmistoso(jugador.colorSkin);
        const offsets = ((jugador.perfil && jugador.perfil.laseres === 3) || sobrecarga)
            ? [-1.1, 0, 1.1]
            : [-0.85, 0.85];
        // Precisión real: cuenta cada láser disparado, no cada pulsación
        estadoJuego.disparos += offsets.length;

        const velLaser = 60.0;
        offsets.forEach((ox, idx) => {
            const angSpread = (sobrecarga && offsets.length === 3) ? (idx - 1) * 0.065 : 0;
            const vx = Math.sin(angSpread) * velLaser;
            const vz = -Math.cos(angSpread) * velLaser;
            const spawnX = jugador.x + ox;
            const spawnZ = jugador.z - 1.45;

            const laser = crearProyectilFirma(jugador.modeloId, colorLaser, { longitud: sobrecarga ? 2.35 : 2.15, ancho: .65, sobrecarga });
            crearDestelloBoquilla3D(spawnX, spawnZ, colorLaser);
            laser.position.set(spawnX, 0.50, spawnZ);
            laser.rotation.y = Math.atan2(vx, vz);
            grupoMundoCombate.add(laser);

            proyectiles.push({
                mesh: laser, color: colorLaser, modeloId: jugador.modeloId,
                x: spawnX,
                z: spawnZ,
                prevX: spawnX,
                prevZ: spawnZ,
                vx: vx,
                vz: vz,
                radioColision: 0.24,
                tiempoVida: 0,
                tiempoVidaMax: 2.2,
                activo: true,
                esEnemigo: false,
                dano: Math.round((sobrecarga ? 18 : 13) * factorDanoJugador() * (jugador.modeloId === 'NAVE_F22' && jugador.tiempoManiobra > 0 ? 1.3 : 1))
            });
        });

        if (window.InterfazJuego && window.InterfazJuego.enviarEstadoRed) {
            window.InterfazJuego.enviarEstadoRed(jugador.x, jugador.z, saludPorcentajeRed(), true,
                { rafaga: offsets.length + (sobrecarga ? 10 : 0), maniobra: maniobraParaRed() });
        }
    }

    function activarSuperpoderJugador() {
        if (!estadoJuego.enCurso || estadoJuego.pausado || estadoJuego.terminado || estadoJuego.espectador || estadoJuego.menuRed) return;
        if (estadoJuego.cargaPoder < 100) return;
        // v5.3: los poderes cargables se cargan mientras se mantiene la tecla (se lanzan al soltar)
        const poderPulsado = poderEquipadoActual();
        if (PC && PC.esCargable(poderPulsado)) { iniciarCargaClasica(poderPulsado); return; }

        estadoJuego.cargaPoder = 0;
        metricasPartida.poderesUsados++; registrarEvento('poder', poderEquipadoActual());
        agregarTrauma(0.5);

        if (estadoJuego.modalidad === 'TutorialInteractivo' && estadoJuego.pasoTutorial === 4) {
            estadoJuego.pasoTutorial = 5;
            desplegarOleadaEnemiga3D(1, false);
        }

        const poderId = poderEquipadoActual();

        if (poderId === 'PODER_EMP') {
            if (esClienteCooperativo()) enviarRed('solicitudCooperativaRed', { contenido: JSON.stringify({ accion: 'poder', id: 'PODER_EMP' }) });
            sonarEfecto('poder_emp');
            for (let i = proyectiles.length - 1; i >= 0; i--) {
                if (proyectiles[i].esEnemigo) {
                    crearExplosion3D(proyectiles[i].x, proyectiles[i].z, 0x00e5ff, 4);
                    retirarTemporal(proyectiles[i].mesh);
                    proyectiles.splice(i, 1);
                }
            }
            estadoJuego.duracionMaxParalizados = 4.0;
            estadoJuego.tiempoEnemigosParalizados = 4.0;
            crearOndaExpansiva3D(jugador.x, jugador.z, 0x00e5ff, 28);
            if (window.InterfazJuego) window.InterfazJuego.mostrarToast('Onda paralizante: disparos anulados y enemigos congelados');
        } else if (poderId === 'PODER_ESCUDO') {
            sonarEfecto('poder_escudo');
            estadoJuego.duracionMaxInvulnerable = 5.0;
            estadoJuego.tiempoInvulnerable = 5.0;
            jugador.escudo = Math.min(jugador.escudoMax, jugador.escudo + 35);
            crearOndaExpansiva3D(jugador.x, jugador.z, 0x00e676, 20);
            if (window.InterfazJuego) window.InterfazJuego.mostrarToast('Escudo invencible: inmunidad total durante 5 s');
        } else if (poderId === 'PODER_OVERDRIVE') {
            sonarEfecto('poder_overdrive');
            estadoJuego.duracionMaxPoderActivo = 6.0;
            estadoJuego.tiempoPoderActivo = 6.0;
            crearOndaExpansiva3D(jugador.x, jugador.z, 0xffb800, 20);
            if (window.InterfazJuego) window.InterfazJuego.mostrarToast('Fuego triple activo durante 6 s');
        } else {
            sonarEfecto('poder_solar');
            crearOndaExpansiva3D(0, -10, 0xff3d57, 34);
            enemigos.forEach(en => {
                danarEnemigo(en, 75);
                crearExplosion3D(en.x, en.z, 0xff9100, 16);
            });
            if (window.InterfazJuego) window.InterfazJuego.mostrarToast('Explosión solar: daño a todos los enemigos');
        }

        actualizarHudDOM();
        actualizarChipsPotenciadoresDOM();
    }

    // ========================================================================
    // v5.3 · PODERES CARGABLES, RASGOS DE AVIÓN Y RAREZAS (MODO CLÁSICO)
    // Con el medidor al 100 %, mantener Q/E (o clic derecho) carga el poder; al soltar se lanza.
    // ========================================================================
    const PC = window.PoderesCargables;
    let cargaClasica = null;          // carga en curso (ver poderes.js)
    let efectosPoder = [];            // rayos, agujeros negros, misiles y hologramas activos
    let senueloClasico = null;        // holograma del Salto Cuántico (atrae los disparos)
    let condorFugaz = null;           // rareza: cóndor dorado que cruza la pantalla
    let rarezasPartida = [];          // rarezas vistas en esta partida
    let condorFugazIntentado = false;
    let cargasMaximas = 0;            // poderes lanzados con la barra al máximo (logro "Al límite")

    const factorDanoJugador = () => ((jugador.perfil && jugador.perfil.factorDano) || 1) * (opcionesPartida.expedicion && opcionesPartida.expedicion.ventaja === 'riesgo' ? 1.25 : 1);
    const factorDanoPoder = () => factorDanoJugador() * (opcionesPartida.variantePoder === 'potente' ? 1.35 : (opcionesPartida.variantePoder === 'rapido' ? 0.75 : 1));
    const factorCargaJugador = () => (jugador.perfil && jugador.perfil.factorCarga) || 1;
    function sumarCargaPoder(cantidad) {
        estadoJuego.cargaPoder = Math.min(100, estadoJuego.cargaPoder + cantidad * factorCargaJugador());
    }

    function reiniciarPoderesClasicos() {
        cargaClasica = null;
        efectosPoder.forEach(e => retirarTemporal(e.g || e.mesh || (e.rayo && e.rayo.g) || (e.ref && e.ref.mesh)));
        efectosPoder = [];
        senueloClasico = null;
        condorFugaz = null;
        rarezasPartida = [];
        condorFugazIntentado = false;
        cargasMaximas = 0;
        jugador.tiempoSinDano = 0;
        if (PC) PC.ocultarCarga();
    }

    function poderEquipadoActual() {
        if(opcionesPartida.practicaAvion&&window.TiendaCondor?.poderes.includes(opcionesPartida.poder))return opcionesPartida.poder;
        return (window.InterfazJuego && window.InterfazJuego.obtenerPoderEquipado()) || 'PODER_EMP';
    }

    function puedeUsarPoderClasico() {
        return estadoJuego.enCurso && !estadoJuego.pausado && !estadoJuego.terminado && !estadoJuego.espectador && !estadoJuego.menuRed;
    }

    // Al pulsar: los poderes cargables empiezan a cargarse; el resto se activa al instante
    function iniciarCargaClasica(id) {
        if (cargaClasica || estadoJuego.cargaPoder < 100 || !puedeUsarPoderClasico()) return;
        cargaClasica = PC.crearCarga(id);
        cargaClasica.def = Object.assign({}, cargaClasica.def, { segCarga: cargaClasica.def.segCarga * (opcionesPartida.variantePoder === 'rapido' ? 0.65 : (opcionesPartida.variantePoder === 'potente' ? 1.3 : 1)) });
    }

    function soltarSuperpoderJugador() {
        if (!cargaClasica) return;
        const c = cargaClasica;
        cargaClasica = null;
        PC.ocultarCarga();
        if (!puedeUsarPoderClasico() || estadoJuego.cargaPoder < 100) return;
        if (c.nivel >= 1) cargasMaximas++;
        lanzarPoderCargadoClasico(c.id, PC.nivelFinal(c));
    }

    function lanzarPoderCargadoClasico(id, nivel) {
        estadoJuego.cargaPoder = 0;
        metricasPartida.poderesUsados++; registrarEvento('poder', poderEquipadoActual());
        agregarTrauma(0.35 + nivel * 0.35);
        if (estadoJuego.modalidad === 'TutorialInteractivo' && estadoJuego.pasoTutorial === 4) {
            estadoJuego.pasoTutorial = 5;
            desplegarOleadaEnemiga3D(1, false);
        }
        if (id === 'PODER_LANZA') lanzaPlasmaClasica(nivel);
        else if (id === 'PODER_SINGULARIDAD') singularidadClasica(nivel);
        else if (id === 'PODER_ENJAMBRE') enjambreClasico(nivel);
        else if (id === 'PODER_SALTO') saltoCuanticoClasico(nivel);
        // Los rivales en red ven el efecto (el daño lo calcula quien lanza el poder, como los láseres)
        if (esModoRed() && window.InterfazJuego && window.InterfazJuego.enviarEstadoRed) {
            window.InterfazJuego.enviarEstadoRed(jugador.x, jugador.z, saludPorcentajeRed(), true,
                { rafaga: PC.codificarEvento(id, nivel), maniobra: maniobraParaRed() });
        }
        actualizarHudDOM();
        actualizarChipsPotenciadoresDOM();
    }

    function radioEnemigo(en) {
        return en.esJefe && en.jefe ? window.JefesCondor.familias[window.JefesCondor.encuentro(en.jefe.nivel).familia].radioX : (en.esElite ? 2.85 : (en.modeloId === 'NAVE_ENEMIGO_PESADO' ? 2.5 : (en.modeloId === 'NAVE_ENEMIGO_LIGERO' ? 1.85 : 2.1)));
    }

    function matAditivo(color, opacidad) {
        return recursoTemporal(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opacidad, blending: THREE.AdditiveBlending, depthWrite: false }));
    }

    // --- Lanza de Plasma: rayo perforante que daña a todo lo que tenga delante -----------------
    function crearRayoVisual(x0, z0, x1, z1, ancho, color, y = 0.5) {
        const largo = Math.hypot(x1 - x0, z1 - z0);
        const g = new THREE.Group();
        const nucleo = new THREE.Mesh(recursoTemporal(new THREE.BoxGeometry(ancho * 0.32, ancho * 0.32, largo)), matAditivo(0xffffff, 0.95));
        const halo = new THREE.Mesh(recursoTemporal(new THREE.BoxGeometry(ancho, ancho * 0.6, largo)), matAditivo(color, 0.55));
        g.add(nucleo); g.add(halo);
        g.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
        g.rotation.y = Math.atan2(x1 - x0, z1 - z0);
        grupoMundoCombate.add(g);
        return { g, nucleo, halo };
    }

    function danarMeteoro(met, dano) {
        if (!met || !meteoros3D.includes(met) || !Number.isFinite(dano) || dano <= 0) return;
        if (esClienteCooperativo()) {
            enviarRed('solicitudCooperativaRed', { contenido: JSON.stringify({ accion: 'meteoro', id: met.idCoop, dano }) });
            return;
        }
        met.vida -= dano;
        met.tiempoImpactoFlash = 0.12;
        if (met.vida > 0) return;
        sonarEfecto('explosion_grande');
        crearExplosion3D(met.x, met.z, 0xff5722, 26);
        crearOndaExpansiva3D(met.x, met.z, 0xff9100, 18);
        agregarTrauma(0.45);
        estadoJuego.puntos += Math.round(350 * estadoJuego.combo * modDificultad().puntos);
        if (Math.random() < 0.68) generarSuministro3D(met.x, met.z, Math.random() < 0.5 ? 'monedas' : 'energia');
        retirarTemporal(met.mesh);
        meteoros3D.splice(meteoros3D.indexOf(met), 1);
    }

    function lanzaPlasmaClasica(nivel, origen = null, sentido = -1, propio = true) {
        const x0 = origen ? origen.x : jugador.x, z0 = origen ? origen.z : jugador.z - 1.4;
        const ancho = 1.0 + 2.6 * nivel;
        const color = PC.definicion('PODER_LANZA').color;
        const zFin = sentido < 0 ? -84 : 24;
        const rayo = crearRayoVisual(x0, z0, x0, zFin, ancho, color);
        efectosPoder.push({ tipo: 'rayo', t: 0, dur: 0.38 + nivel * 0.35, rayo, ancho });
        sonarEspecial('lanza', nivel);
        crearOndaExpansiva3D(x0, z0, color, 6 + nivel * 6);
        for (let k = 0; k < 14 + nivel * 18; k++) {
            const z = z0 + sentido * Math.random() * 70;
            emitirParticula(false, x0 + (Math.random() - 0.5) * ancho, 0.5, z, (Math.random() - 0.5) * 8, Math.random() * 4, 0, 0.35 + Math.random() * 0.3, 0.5 + nivel * 0.6, 0.05, color, 0.9, 2, 0);
        }
        if (!propio) return;
        const dano = Math.round((60 + 140 * nivel) * factorDanoPoder());
        let alcanzados = 0;
        enemigos.forEach(en => {
            if (en.vida <= 0 || en.z > jugador.z) return;
            if (Math.abs(en.x - x0) <= ancho * 0.5 + radioEnemigo(en)) {
                danarEnemigo(en, dano);
                crearExplosion3D(en.x, en.z, color, 12);
                alcanzados++;
            }
        });
        // El rayo también desintegra los disparos enemigos y los meteoros que atraviesa
        for (let i = proyectiles.length - 1; i >= 0; i--) {
            const p = proyectiles[i];
            if (p.esEnemigo && p.z < jugador.z && Math.abs(p.x - x0) <= ancho * 0.5 + 0.4) p.activo = false;
        }
        meteoros3D.slice().forEach(met => { if (met.z < jugador.z && Math.abs(met.x - x0) <= ancho * 0.5 + met.radio) danarMeteoro(met, dano); });
        if (alcanzados >= 3) avisoCombate(`¡Lanza de Plasma! ${alcanzados} enemigos atravesados`, 'exito', 2);
    }

    // --- Singularidad: agujero negro que atrae enemigos y disparos y luego implosiona -----------
    function singularidadClasica(nivel, centro = null, propio = true) {
        const cx = centro ? centro.x : Math.max(-18, Math.min(18, jugador.x));
        const cz = centro ? centro.z : jugador.z - (12 + 12 * nivel);
        const radio = 8 + 7 * nivel;
        const color = PC.definicion('PODER_SINGULARIDAD').color;
        const g = new THREE.Group();
        const nucleo = new THREE.Mesh(recursosCompartidos3D.geomEsferaUnitaria, recursoTemporal(new THREE.MeshBasicMaterial({ color: 0x000000 })));
        nucleo.scale.setScalar(0.01);
        const disco = new THREE.Mesh(recursoTemporal(new THREE.RingGeometry(1.15, 2.6, 48)), matAditivo(color, 0.75));
        disco.rotation.x = -Math.PI / 2;
        const disco2 = new THREE.Mesh(recursoTemporal(new THREE.RingGeometry(2.4, 3.4, 48)), matAditivo(0xff80ab, 0.35));
        disco2.rotation.x = -Math.PI / 2;
        g.add(nucleo); g.add(disco); g.add(disco2);
        g.position.set(cx, 0.6, cz);
        grupoMundoCombate.add(g);
        efectosPoder.push({ tipo: 'singularidad', t: 0, dur: 3.2 + nivel * 1.0, g, nucleo, disco, disco2, x: cx, z: cz, radio, nivel, tick: 0, propio });
        sonarEspecial('singularidad', nivel);
        avisoCombate('Singularidad abierta', 'exito', 1.6);
    }

    // --- Enjambre Cóndor: misiles teledirigidos repartidos entre los enemigos ------------------
    function crearMallaMisil(color) {
        const g = new THREE.Group();
        if (cacheModelosGLTF['MISIL_TACTICO']) {
            const m = cacheModelosGLTF['MISIL_TACTICO'].clone(true);
            m.scale.setScalar(0.62);
            g.add(m);
        } else {
            const cuerpo = new THREE.Mesh(recursoTemporal(new THREE.CylinderGeometry(0.09, 0.12, 1.3, 8)), recursoTemporal(new THREE.MeshStandardMaterial({ color: 0xdfe6ee, metalness: 0.6, roughness: 0.3 })));
            cuerpo.rotation.x = Math.PI / 2;
            g.add(cuerpo);
        }
        const llama = new THREE.Mesh(recursosCompartidos3D.geomEsferaUnitaria, matAditivo(0xff7a1a, 0.85));
        llama.scale.set(0.09, 0.09, 0.32);
        llama.position.z = 0.98;
        g.add(llama);
        return g;
    }

    function enjambreClasico(nivel, origen = null, sentido = -1, propio = true) {
        const n = PC.misilesPorCarga(nivel);
        const color = PC.definicion('PODER_ENJAMBRE').color;
        const vivos = enemigos.filter(en => en.vida > 0 && (propio ? en.z < jugador.z + 4 : true));
        vivos.sort((a, b) => Math.hypot(a.x - jugador.x, a.z - jugador.z) - Math.hypot(b.x - jugador.x, b.z - jugador.z));
        const ox = origen ? origen.x : jugador.x, oz = origen ? origen.z : jugador.z;
        for (let i = 0; i < n; i++) {
            const lado = i % 2 === 0 ? -1 : 1;
            const abre = 0.5 + Math.floor(i / 2) * 0.35;
            const mesh = crearMallaMisil(color);
            grupoMundoCombate.add(mesh);
            efectosPoder.push({
                tipo: 'misil', t: 0, dur: 3.8, mesh, propio,
                x: ox + lado * 1.2, z: oz, vx: lado * (9 + abre * 6), vz: sentido * 8,
                objetivo: propio ? (vivos.length ? vivos[i % vivos.length] : null) : null,
                retraso: i * 0.06, dano: Math.round(32 * factorDanoPoder()), sentido
            });
        }
        sonarEspecial('misil', nivel);
        if (propio) avisoCombate(`Enjambre: ${n} misiles en vuelo`, 'exito', 1.6);
    }

    // --- Salto Cuántico: teletransporte + holograma que atrae los disparos ---------------------
    function saltoCuanticoClasico(nivel) {
        const color = PC.definicion('PODER_SALTO').color;
        let dx = 0, dz = -1;
        if (teclas['ArrowLeft'] || teclas['KeyA']) dx -= 1;
        if (teclas['ArrowRight'] || teclas['KeyD']) dx += 1;
        if (teclas['ArrowUp'] || teclas['KeyW']) dz = -1;
        if (teclas['ArrowDown'] || teclas['KeyS']) dz = 1;
        if (mando.conectado && (mando.ejeX !== 0 || mando.ejeY !== 0)) { dx = mando.ejeX; dz = mando.ejeY; }
        const mag = Math.hypot(dx, dz) || 1;
        const dist = 6 + 14 * nivel;
        const x0 = jugador.x, z0 = jugador.z;
        const x1 = Math.max(-CONFIG_MOTOR.LIMITE_X_JUGADOR, Math.min(CONFIG_MOTOR.LIMITE_X_JUGADOR, x0 + dx / mag * dist));
        const z1 = Math.max(CONFIG_MOTOR.LIMITE_Z_MIN_JUGADOR, Math.min(CONFIG_MOTOR.LIMITE_Z_MAX_JUGADOR, z0 + dz / mag * dist));

        // Holograma en el punto de partida (durante unos segundos los enemigos le disparan a él)
        const holo = crearModeloAeronave3D(jugador.modeloId, color, false, false, false);
        holo.traverse(o => { if (o.isMesh) { liberarRecursosTemporales(o); o.material = matAditivo(color, 0.45); } if (o.name === 'burbujaEscudo') o.visible = false; });
        holo.position.set(x0, 0, z0);
        holo.rotation.copy(jugador.mesh.rotation);
        grupoMundoCombate.add(holo);
        senueloClasico = { x: x0, z: z0, t: 0, dur: 2.5 + 2.5 * nivel, mesh: holo };
        efectosPoder.push({ tipo: 'senuelo', ref: senueloClasico });

        for (let k = 0; k < 26; k++) {
            const a = Math.random() * Math.PI * 2;
            emitirParticula(false, x0, 0.4, z0, Math.cos(a) * 9, Math.random() * 3, Math.sin(a) * 9, 0.4, 0.6, 0.05, color, 0.9, 2, 0);
            emitirParticula(false, x1, 0.4, z1, -Math.cos(a) * 7, Math.random() * 3, -Math.sin(a) * 7, 0.4, 0.6, 0.05, 0xffffff, 0.9, 2, 0);
        }
        // Estela de "ecos" entre los dos puntos
        for (let k = 1; k <= 6; k++) {
            const f = k / 7;
            emitirParticula(false, x0 + (x1 - x0) * f, 0.45, z0 + (z1 - z0) * f, 0, 0, 0, 0.35, 1.6, 0.4, color, 0.6, 0, 0);
        }
        jugador.x = x1; jugador.z = z1;
        jugador.vx *= 0.3; jugador.vz *= 0.3;
        estadoJuego.duracionMaxInvulnerable = Math.max(1.2, estadoJuego.tiempoInvulnerable);
        estadoJuego.tiempoInvulnerable = Math.max(estadoJuego.tiempoInvulnerable, 1.2);
        // Los disparos que iban a impactar en el destino se desvanecen
        proyectiles.forEach(p => { if (p.esEnemigo && Math.hypot(p.x - x1, p.z - z1) < 4) p.activo = false; });
        crearOndaExpansiva3D(x1, z1, color, 9);
        sonarEspecial('salto', nivel);
    }

    // Los enemigos pares apuntan al holograma mientras exista (lo creen el avión real)
    function dispararEnemigoConSenuelo(en) {
        if (!senueloClasico || (en.id || 0) % 2 === 1 || en.esJefe) { dispararEnemigo3D(en); return; }
        const rx = jugador.x, rz = jugador.z;
        jugador.x = senueloClasico.x; jugador.z = senueloClasico.z;
        try { dispararEnemigo3D(en); } finally { jugador.x = rx; jugador.z = rz; }
    }

    // --- Efectos remotos (PvP clásico): el rival lanza un poder; solo se dibuja ------------------
    function mostrarPoderRemotoClasico(rem, ev, esRival) {
        const sentido = esRival ? 1 : -1;
        if (ev.id === 'PODER_LANZA') lanzaPlasmaClasica(ev.nivel, { x: rem.x, z: rem.z + 1.4 * sentido }, sentido, false);
        else if (ev.id === 'PODER_SINGULARIDAD') singularidadClasica(ev.nivel, { x: rem.x, z: rem.z + sentido * (12 + 12 * ev.nivel) }, false);
        else if (ev.id === 'PODER_ENJAMBRE') {
            enjambreClasico(ev.nivel, { x: rem.x, z: rem.z }, sentido, false);
            // Los misiles visuales del rival persiguen al jugador local
            efectosPoder.forEach(e => { if (e.tipo === 'misil' && !e.propio && !e.objetivo) e.objetivoJugador = esRival; });
        } else if (ev.id === 'PODER_SALTO') {
            for (let k = 0; k < 18; k++) {
                const a = Math.random() * Math.PI * 2;
                emitirParticula(false, rem.x, 0.4, rem.z, Math.cos(a) * 8, 2, Math.sin(a) * 8, 0.4, 0.6, 0.05, PC.definicion('PODER_SALTO').color, 0.9, 2, 0);
            }
            sonarEspecial('salto', ev.nivel);
        }
        if (esRival) avisoCombate(`${rem.nombre || 'El rival'} usó ${PC.definicion(ev.id).nombre}`, 'aviso', 1.8);
    }

    // --- Actualización por fotograma -----------------------------------------------------------
    function actualizarPoderesClasicos(dt, elapsed) {
        // 1. Carga en curso (barra en pantalla + partículas que convergen en el morro)
        if (cargaClasica) {
            if (!puedeUsarPoderClasico()) { cargaClasica = null; PC.ocultarCarga(); }
            else {
                const sobre = PC.avanzarCarga(cargaClasica, dt, sonarEspecial);
                PC.mostrarCarga(cargaClasica);
                const c = cargaClasica.def.color;
                if (Math.random() < 0.5 + cargaClasica.nivel) {
                    const a = Math.random() * Math.PI * 2, r = 2.2 - cargaClasica.nivel * 0.8;
                    emitirParticula(false, jugador.x + Math.cos(a) * r, 0.5, jugador.z - 1.6 + Math.sin(a) * r, -Math.cos(a) * r * 5, 0, -Math.sin(a) * r * 5, 0.2, 0.25 + cargaClasica.nivel * 0.3, 0.05, c, 0.9, 0, 0);
                }
                if (sobre) soltarSuperpoderJugador();
            }
        }

        // 2. Rasgo de la Valkiria: el escudo se regenera tras 3 s sin recibir daño
        jugador.tiempoSinDano = (jugador.tiempoSinDano || 0) + dt;
        const regen = jugador.perfil && jugador.perfil.regenEscudo;
        if (regen && jugador.tiempoSinDano > 3 && jugador.escudo < jugador.escudoMax && jugador.vida > 0) {
            jugador.escudo = Math.min(jugador.escudoMax, jugador.escudo + regen * dt);
        }

        // 3. Efectos activos
        for (let i = efectosPoder.length - 1; i >= 0; i--) {
            const e = efectosPoder[i];
            let fin = false;
            if (e.tipo === 'rayo') {
                e.t += dt;
                const k = 1 - e.t / e.dur;
                e.rayo.halo.material.opacity = 0.55 * Math.max(0, k);
                e.rayo.nucleo.material.opacity = 0.95 * Math.max(0, k);
                const s = 0.6 + 0.4 * Math.max(0, k) + Math.sin(elapsed * 60) * 0.05;
                e.rayo.g.scale.set(s, s, 1);
                fin = e.t >= e.dur;
                if (fin) retirarTemporal(e.rayo.g);
            } else if (e.tipo === 'singularidad') {
                e.t += dt;
                const aparicion = Math.min(1, e.t / 0.35);
                const tam = (0.9 + e.nivel * 0.8) * aparicion;
                e.nucleo.scale.setScalar(tam);
                e.disco.scale.setScalar(tam * 1.1 + Math.sin(elapsed * 9) * 0.05);
                e.disco.rotation.z += dt * 4;
                e.disco2.rotation.z -= dt * 2.5;
                e.disco2.scale.setScalar(tam * (1.2 + Math.sin(elapsed * 5) * 0.08));
                // Remolino de partículas que caen hacia el centro
                if (Math.random() < 0.9) {
                    const a = Math.random() * Math.PI * 2, r = e.radio * (0.8 + Math.random() * 0.6);
                    emitirParticula(false, e.x + Math.cos(a) * r, 0.5, e.z + Math.sin(a) * r, -Math.cos(a) * r * 1.6 - Math.sin(a) * 6, 0, -Math.sin(a) * r * 1.6 + Math.cos(a) * 6, 0.55, 0.35, 0.05, Math.random() < 0.5 ? 0xb388ff : 0xff80ab, 0.85, 0, 0);
                }
                // Atracción de enemigos (no de los jefes) y de los disparos enemigos
                enemigos.forEach(en => {
                    if (en.vida <= 0 || en.esRemotoNet || en.esReplicaCoop) return;
                    const dx = e.x - en.x, dz = e.z - en.z, d = Math.hypot(dx, dz);
                    if (d < e.radio * 1.7 && d > 0.3) {
                        const fuerza = (en.esJefe ? 1.5 : 9) * (1 - d / (e.radio * 1.7)) + 1.5;
                        en.x += dx / d * fuerza * dt;
                        en.z += dz / d * fuerza * dt;
                    }
                });
                proyectiles.forEach(p => {
                    if (!p.esEnemigo || !p.activo) return;
                    const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz);
                    if (d < e.radio * 1.9) {
                        p.vx += dx / Math.max(0.5, d) * 90 * dt;
                        p.vz += dz / Math.max(0.5, d) * 90 * dt;
                        if (d < 1.4) p.activo = false;
                    }
                });
                // Daño continuo cada 0,25 s (pocos mensajes de red)
                e.tick -= dt;
                if (e.propio && e.tick <= 0) {
                    e.tick = 0.25;
                    const danoTick = Math.round((7 + 6 * e.nivel) * factorDanoPoder());
                    enemigos.forEach(en => { if (en.vida > 0 && Math.hypot(en.x - e.x, en.z - e.z) < e.radio) danarEnemigo(en, danoTick); });
                }
                if (e.t >= e.dur) {
                    fin = true;
                    retirarTemporal(e.g);
                    sonarEspecial('implosion', e.nivel);
                    crearExplosion3D(e.x, e.z, 0xb388ff, 30);
                    crearOndaExpansiva3D(e.x, e.z, 0xb388ff, e.radio * 1.6);
                    agregarTrauma(0.5);
                    if (e.propio) {
                        const danoFinal = Math.round((45 + 55 * e.nivel) * factorDanoPoder());
                        enemigos.forEach(en => { if (en.vida > 0 && Math.hypot(en.x - e.x, en.z - e.z) < e.radio * 1.15) danarEnemigo(en, danoFinal); });
                    }
                }
            } else if (e.tipo === 'misil') {
                e.t += dt;
                if (e.t < e.retraso) { e.mesh.visible = false; continue; }
                e.mesh.visible = true;
                if (e.propio && (!e.objetivo || e.objetivo.vida <= 0 || !enemigos.includes(e.objetivo))) {
                    let mejor = null, md = 1e9;
                    enemigos.forEach(en => { if (en.vida > 0) { const d = Math.hypot(en.x - e.x, en.z - e.z); if (d < md) { md = d; mejor = en; } } });
                    e.objetivo = mejor;
                }
                const vel = 30 + Math.min(1, e.t) * 16;
                let tx = null, tz = null;
                if (e.objetivo) { tx = e.objetivo.x; tz = e.objetivo.z; }
                else if (e.objetivoJugador) { tx = jugador.x; tz = jugador.z; }
                let ang = Math.atan2(e.vx, e.vz);
                if (tx !== null && e.t > e.retraso + 0.18) {
                    const deseado = Math.atan2(tx - e.x, tz - e.z);
                    let dif = deseado - ang;
                    while (dif > Math.PI) dif -= Math.PI * 2;
                    while (dif < -Math.PI) dif += Math.PI * 2;
                    ang += Math.max(-7 * dt, Math.min(7 * dt, dif));
                }
                const vmag = Math.min(vel, Math.hypot(e.vx, e.vz) + dt * 70);
                e.vx = Math.sin(ang) * vmag; e.vz = Math.cos(ang) * vmag;
                const px = e.x, pz = e.z;
                e.x += e.vx * dt; e.z += e.vz * dt;
                e.mesh.position.set(e.x, 0.55, e.z);
                e.mesh.rotation.y = ang + Math.PI;
                if (Math.random() < 0.8) emitirParticula(true, e.x, 0.5, e.z, 0, 0.3, 0, 0.45, 0.18, 0.6, 0xc8ccd4, 0.45, 1, 0);
                if (e.propio && e.objetivo && distanciaPuntoASegmento(px, pz, e.x, e.z, e.objetivo.x, e.objetivo.z) < radioEnemigo(e.objetivo) + 0.5) {
                    danarEnemigo(e.objetivo, e.dano);
                    crearExplosion3D(e.x, e.z, 0xffab40, 10);
                    sonarEfecto('impacto');
                    estadoJuego.impactos++;
                    fin = true;
                } else if (!e.propio && e.objetivoJugador && Math.hypot(jugador.x - e.x, jugador.z - e.z) < 1.4) {
                    crearExplosion3D(e.x, e.z, 0xffab40, 8);
                    fin = true;
                }
                if (e.t > e.dur || Math.abs(e.x) > 30 || e.z < -90 || e.z > 28) fin = true;
                if (fin) retirarTemporal(e.mesh);
            } else if (e.tipo === 'senuelo') {
                const s = e.ref;
                s.t += dt;
                s.mesh.visible = Math.floor(s.t * 14) % 5 !== 0; // parpadeo holográfico
                s.mesh.position.y = Math.sin(s.t * 3) * 0.12;
                const k = 1 - s.t / s.dur;
                s.mesh.traverse(o => { if (o.isMesh && o.material) o.material.opacity = 0.45 * Math.max(0.2, k); });
                // Los disparos que alcanzan al holograma lo atraviesan sin daño
                if (s.t >= s.dur) {
                    fin = true;
                    retirarTemporal(s.mesh);
                    if (senueloClasico === s) senueloClasico = null;
                }
            }
            if (fin) efectosPoder.splice(i, 1);
        }

        // 4. Rarezas del modo clásico
        actualizarRarezasClasicas(dt, elapsed);
    }

    // ========================================================================
    // RAREZAS (MODO CLÁSICO): Cóndor Fugaz y Núcleo Prismático
    // ========================================================================
    function registrarRareza(id) {
        if (!rarezasPartida.includes(id)) rarezasPartida.push(id);
    }

    function crearCondorDorado3D(escala = 1) {
        asegurarRecursosCompartidos3D();
        const g = new THREE.Group();
        const oro = new THREE.MeshStandardMaterial({ color: 0xffc940, emissive: 0xff9d00, emissiveIntensity: 0.9, metalness: 0.9, roughness: 0.25 });
        const blanco = new THREE.MeshStandardMaterial({ color: 0xfff6dc, emissive: 0xffe9a8, emissiveIntensity: 0.6, roughness: 0.4 });
        const cuerpo = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), oro);
        cuerpo.scale.set(0.9, 0.75, 2.1);
        g.add(cuerpo);
        const collar = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.1, 8, 16), blanco);
        collar.position.z = -0.72;
        g.add(collar);
        const cabeza = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), oro);
        cabeza.position.set(0, 0.08, -1.0);
        g.add(cabeza);
        const pico = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.32, 8), blanco);
        pico.rotation.x = -Math.PI / 2;
        pico.position.set(0, 0.04, -1.3);
        g.add(pico);
        const cola = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.8, 4), oro);
        cola.rotation.x = Math.PI / 2;
        cola.scale.set(1.4, 1, 0.25);
        cola.position.z = 1.05;
        g.add(cola);
        // Alas largas con "dedos" de plumas primarias (silueta típica del cóndor andino)
        const alas = [];
        [-1, 1].forEach(lado => {
            const pivote = new THREE.Group();
            pivote.position.set(lado * 0.3, 0.1, -0.15);
            const ala = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.06, 0.9), oro);
            ala.position.x = lado * 1.2;
            pivote.add(ala);
            const banda = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.07, 0.3), blanco);
            banda.position.set(lado * 1.2, 0.01, -0.28);
            pivote.add(banda);
            for (let k = 0; k < 5; k++) {
                const pluma = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.04, 0.11), oro);
                pluma.position.set(lado * (2.6 + k * 0.04), 0, -0.3 + k * 0.17);
                pluma.rotation.y = lado * (-0.25 + k * 0.12);
                pivote.add(pluma);
            }
            g.add(pivote);
            alas.push({ pivote, lado });
        });
        const luz = new THREE.Mesh(recursosCompartidos3D.geomEsferaUnitaria, matAditivo(0xffd54f, 0.12));
        luz.material.fog = false;
        luz.scale.set(1.6, 0.5, 1.5);
        g.add(luz);
        g.scale.setScalar(escala);
        g.userData.alas = alas;
        g.userData.halo = luz;
        g.traverse(o => {
            if (o.geometry && o.geometry !== recursosCompartidos3D.geomEsferaUnitaria) recursoTemporal(o.geometry);
            if (o.material) recursoTemporal(o.material);
        });
        return g;
    }

    function aletearCondor(g, t, velocidad = 1) {
        const alas = g.userData.alas || [];
        // Planea casi siempre y aletea de vez en cuando, como un cóndor de verdad
        const ciclo = (t * 0.35) % 1;
        const aleteo = ciclo < 0.3 ? Math.sin(ciclo / 0.3 * Math.PI * 4) * 0.55 : Math.sin(t * 1.5) * 0.06;
        alas.forEach(a => { a.pivote.rotation.z = a.lado * (aleteo * velocidad + 0.08); });
        if (g.userData.halo) g.userData.halo.material.opacity = 0.1 + Math.sin(t * 6) * 0.04;
    }

    function actualizarRarezasClasicas(dt, elapsed) {
        const permitido = (estadoJuego.modalidad === 'CampanaCasual' || estadoJuego.modalidad === 'BatallaLibre') && !estadoJuego.enFaseJefe;
        // Cóndor Fugaz: como mucho uno por partida, en torno al 20 % de las partidas
        if (permitido && !condorFugaz && !condorFugazIntentado && (estadoJuego.tiempoMision || 0) > 25) {
            if (Math.random() < dt * 0.0045) {
                condorFugazIntentado = true;
                const desdeIzq = Math.random() < 0.5;
                const mesh = crearCondorDorado3D(1.6);
                const z = -26 + Math.random() * 12;
                mesh.position.set(desdeIzq ? -30 : 30, 1.2, z);
                mesh.rotation.y = desdeIzq ? -Math.PI / 2 : Math.PI / 2;
                grupoMundoCombate.add(mesh);
                condorFugaz = { mesh, x: desdeIzq ? -30 : 30, z, z0: z, vx: desdeIzq ? 11 : -11, vida: 70, t: 0 };
                registrarRareza('RAREZA_CONDOR_FUGAZ');
                sonarEspecial('rareza');
                avisoCombate('¡Un Cóndor Fugaz! Derríbalo antes de que escape', 'exito', 3);
            }
        }
        if (condorFugaz) {
            const c = condorFugaz;
            c.t += dt;
            c.x += c.vx * dt;
            c.z = c.z0 + Math.sin(c.t * 1.3) * 5;
            c.mesh.position.set(c.x, 1.2 + Math.sin(c.t * 2) * 0.3, c.z);
            c.mesh.rotation.z = Math.sin(c.t * 1.3) * 0.25 * Math.sign(c.vx);
            aletearCondor(c.mesh, c.t, 1);
            if (Math.random() < 0.7) emitirParticula(false, c.x, 1.2, c.z, -c.vx * 0.2, 0.5, 0, 0.7, 0.3, 0.05, 0xffd54f, 0.9, 0.5, 0);
            for (let i = 0; i < proyectiles.length; i++) {
                const p = proyectiles[i];
                if (!p.activo || p.esEnemigo || p.esVisual) continue;
                if (Math.hypot(p.x - c.x, p.z - c.z) < 2.2) {
                    p.activo = false;
                    c.vida -= p.dano;
                    crearExplosion3D(p.x, p.z, 0xffd54f, 5);
                }
            }
            if (c.vida <= 0) {
                retirarTemporal(c.mesh);
                condorFugaz = null;
                sonarEspecial('rareza_captura');
                crearExplosion3D(c.x, c.z, 0xffd54f, 30);
                crearOndaExpansiva3D(c.x, c.z, 0xffd54f, 16);
                for (let k = 0; k < 6; k++) generarSuministro3D(c.x + (Math.random() - 0.5) * 6, c.z + (Math.random() - 0.5) * 4, 'monedas');
                estadoJuego.monedasPartida += 300;
                estadoJuego.cargaPoder = 100;
                estadoJuego.puntos += 5000;
                registrarRareza('RAREZA_CONDOR_FUGAZ_CAZADO');
                avisoCombate('¡Cazaste al Cóndor Fugaz! +300 monedas y superpoder al máximo', 'exito', 3.2);
                actualizarHudDOM();
            } else if (Math.abs(c.x) > 34) {
                retirarTemporal(c.mesh);
                condorFugaz = null;
                avisoCombate('El Cóndor Fugaz escapó…', 'info', 2);
            }
        }
        // Núcleo prismático: el color del suministro recorre el arcoíris
        suministros.forEach(s => {
            if (s.tipo !== 'prisma' || !s.mesh) return;
            s.mesh.rotation.y += dt * 3;
            const h = (elapsed * 0.6 + s.x * 0.05) % 1;
            s.mesh.traverse(o => { if (o.isMesh && o.material && o.material.color && o.material.userData.prisma) { o.material.color.setHSL(h, 1, 0.6); if (o.material.emissive) o.material.emissive.setHSL(h, 1, 0.45); } });
        });
    }

    // Explosión en capas: destello central + bola de fuego + chispas balísticas + humo que se expande y queda atrás
    function crearExplosion3D(x, z, colorHex, cantidad = 20) {
        if (accesibilidadJuego.reducirDestellos) cantidad = Math.min(4, cantidad);
        const escala = Math.min(1.6, 0.45 + cantidad / 18);
        const y = 0.4;
        emitirParticula(false, x, y, z, 0, 0, 0, 0.14, 1.2 * escala, 4.2 * escala, 0xffffff, 0.95, 0, 0);
        if (cantidad >= 8) {
            emitirParticula(false, x, y, z, 0, 0, 0, 0.32, 1.6 * escala, 3.4 * escala, 0xffb74d, 0.85, 0, 0);
        }
        const chispas = Math.min(cantidad, 26);
        for (let i = 0; i < chispas; i++) {
            const ang = Math.random() * Math.PI * 2;
            const vel = (5 + Math.random() * 16) * (0.6 + escala * 0.4);
            emitirParticula(false, x, y, z,
                Math.cos(ang) * vel, 2 + Math.random() * 6, Math.sin(ang) * vel,
                0.35 + Math.random() * 0.45, 0.32 + Math.random() * 0.3, 0.05, colorHex, 0.95, 2.4, 9.0);
        }
        const humos = cantidad >= 8 ? Math.min(10, Math.round(cantidad / 3)) : 1;
        for (let i = 0; i < humos; i++) {
            const ang = Math.random() * Math.PI * 2;
            const vel = 1 + Math.random() * 3.5 * escala;
            emitirParticula(true, x + Math.cos(ang) * 0.4, y, z + Math.sin(ang) * 0.4,
                Math.cos(ang) * vel, 0.8 + Math.random() * 1.2, Math.sin(ang) * vel,
                0.9 + Math.random() * 0.9, 0.8 * escala, (2.6 + Math.random() * 1.6) * escala, 0x55606e, 0.55, 1.2, -0.4);
        }
    }

    function crearOndaExpansiva3D(x, z, colorHex, radioMax = 14) {
        asegurarRecursosCompartidos3D();
        const mat = new THREE.MeshBasicMaterial({
            color: colorHex,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.85,
            depthWrite: false
        });
        const anillo = new THREE.Mesh(recursosCompartidos3D.geomAnilloOnda, mat);
        anillo.rotation.x = -Math.PI / 2;
        anillo.position.set(x, 0.2, z);
        grupoMundoCombate.add(anillo);

        ondasExpansivas3D.push({
            mesh: anillo,
            escala: 1,
            escalaMax: radioMax,
            vida: 0.55
        });
    }

    function generarSuministro3D(x = null, z = null, tipoForzado = null, vxForzado = null, vzForzado = null) {
        asegurarRecursosCompartidos3D();
        const tipos = ['vida', 'escudo', 'energia', 'monedas', 'fuego'];
        let tipo = tipoForzado || tipos[Math.floor(Math.random() * tipos.length)];
        // Rareza: muy de vez en cuando aparece un Núcleo Prismático (solo campaña y batalla libre)
        if (!tipoForzado && (estadoJuego.modalidad === 'CampanaCasual' || estadoJuego.modalidad === 'BatallaLibre') && Math.random() < 0.04) tipo = 'prisma';
        const colores = {
            prisma: 0xffffff,
            vida: 0x00e676,
            escudo: 0x00e5ff,
            energia: 0xd500f9,
            monedas: 0xffd54f,
            fuego: 0xff6d00
        };

        const esMulti = estadoJuego.modalidad && estadoJuego.modalidad.startsWith('Multijugador');
        let posX, posZ, vx, vz;

        if (esMulti && x === null) {
            // EN MODO MULTIJUGADOR: Las mejoras/suministros entran lateralmente desde los flancos
            const vieneDeLaIzquierda = Math.random() < 0.5;
            posX = vieneDeLaIzquierda ? -26.0 : 26.0;
            posZ = -18.0 + Math.random() * 20.0;
            vx = vieneDeLaIzquierda ? (7.5 + Math.random() * 4.5) : -(7.5 + Math.random() * 4.5);
            vz = (Math.random() - 0.5) * 2.5;
        } else {
            posX = (typeof x === 'number') ? x : ((Math.random() - 0.5) * 18.0);
            posZ = (typeof z === 'number') ? z : -55.0;
            vx = (typeof vxForzado === 'number') ? vxForzado : 0;
            vz = (typeof vzForzado === 'number') ? vzForzado : 4.5;
        }

        const grupoItem = new THREE.Group();
        if (tipo === 'escudo' && cacheModelosGLTF['ITEM_ESCUDO']) {
            const itemInst = cacheModelosGLTF['ITEM_ESCUDO'].clone(true);
            itemInst.scale.set(0.75, 0.75, 0.75);
            grupoItem.add(itemInst);
        } else if (tipo === 'vida' && cacheModelosGLTF['ITEM_REPARACION']) {
            const itemInst = cacheModelosGLTF['ITEM_REPARACION'].clone(true);
            itemInst.scale.set(0.75, 0.75, 0.75);
            grupoItem.add(itemInst);
        } else if (tipo === 'prisma') {
            const matPrisma = new THREE.MeshStandardMaterial({ color: 0xff4fd8, emissive: 0x8a2be2, emissiveIntensity: 0.9, metalness: 0.7, roughness: 0.15 });
            matPrisma.userData.prisma = true;
            const cristal = new THREE.Mesh(recursosCompartidos3D.geomOctaedroItem, matPrisma);
            cristal.scale.setScalar(1.35);
            grupoItem.add(cristal);
            [0, 1, 2].forEach(k => {
                const aro = new THREE.Mesh(recursosCompartidos3D.geomToroItem, recursosCompartidos3D.matBlancoPuro);
                aro.rotation.set(Math.PI / 2 + k * 0.9, k * 0.6, 0);
                aro.scale.setScalar(1.1 + k * 0.12);
                grupoItem.add(aro);
            });
            registrarRareza('RAREZA_NUCLEO_PRISMATICO');
            sonarEspecial('rareza');
            avisoCombate('¡Un Núcleo Prismático! Recógelo', 'exito', 2.6);
        } else {
            if (!recursosCompartidos3D.cacheMaterialesItem[tipo]) {
                recursosCompartidos3D.cacheMaterialesItem[tipo] = new THREE.MeshStandardMaterial({
                    color: colores[tipo],
                    emissive: colores[tipo],
                    emissiveIntensity: 0.65,
                    metalness: 0.8,
                    roughness: 0.2
                });
            }
            const cubo = new THREE.Mesh(recursosCompartidos3D.geomOctaedroItem, recursosCompartidos3D.cacheMaterialesItem[tipo]);
            grupoItem.add(cubo);

            const halo = new THREE.Mesh(recursosCompartidos3D.geomToroItem, recursosCompartidos3D.matBlancoPuro);
            halo.rotation.x = Math.PI / 2;
            grupoItem.add(halo);
        }

        grupoItem.position.set(posX, 0.2, posZ);
        grupoMundoCombate.add(grupoItem);

        suministros.push({
            idCoop: contadorEntidadCoop++,
            mesh: grupoItem,
            x: posX,
            z: posZ,
            vx: vx,
            vz: vz,
            tipo: tipo
        });
    }

    // ========================================================================
    // ACTUALIZACIÓN DEL GAME LOOP 3D A 60 FPS
    // ========================================================================
    let enCalentamiento = false;
    // Mientras la pantalla de carga cubre la escena no se dibuja el hangar: toda la GPU trabaja para cargar.
    let cargando = false;
    const sinAceleracion = () => !!(renderer && window.AmbienteVueloCondor && window.AmbienteVueloCondor.porSoftware(renderer));

    // Resolución dinámica: si la GPU no sostiene ~50 FPS, la resolución interna baja por pasos (hasta 70 %)
    // y se recupera cuando sobra margen. En GPU dedicadas no llega a activarse.
    const resolucionDinamica = { escala: 1, minimo: 0.7, promedio: 1 / 60, desdeCambio: 0, ultimaBajada: -100, reloj: 0 };

    function ajustarResolucionDinamica(dtCrudo) {
        const r = resolucionDinamica;
        if ((!estadoJuego.enCurso && modoEscena !== 'ARENA') || estadoJuego.pausado || dtCrudo <= 0 || dtCrudo > 0.25) return;
        r.reloj += dtCrudo;
        r.desdeCambio += dtCrudo;
        r.promedio += (dtCrudo - r.promedio) * 0.05;
        if (r.desdeCambio < 1.5) return;
        if (r.promedio > 1 / 50 && r.escala > r.minimo) {
            r.escala = Math.max(r.minimo, r.escala - 0.1);
            r.ultimaBajada = r.reloj;
            aplicarEscalaResolucion();
        } else if (r.promedio < 1 / 58 && r.escala < 1 && r.reloj - r.ultimaBajada > 8 && r.desdeCambio > 5) {
            r.escala = Math.min(1, r.escala + 0.05);
            aplicarEscalaResolucion();
        }
    }

    function aplicarEscalaResolucion() {
        resolucionDinamica.desdeCambio = 0;
        renderer.setPixelRatio(pixelRatioBase * resolucionDinamica.escala);
    }

    function avanzarFisicaClasica(dt) {
        if (estadoJuego.pausado || estadoJuego.terminado || !estadoJuego.enCurso) { acumuladorFisica = 0; return; }
        acumuladorFisica = Math.min(0.15, acumuladorFisica + Math.max(0, dt));
        while (acumuladorFisica + 1e-10 >= PASO_FISICA) {
            tiempoFisica += PASO_FISICA;
            actualizarEscenaCombate(PASO_FISICA, tiempoFisica);
            if (medidorRendimiento) medidorRendimiento.simular();
            acumuladorFisica = Math.max(0, acumuladorFisica - PASO_FISICA);
        }
    }

    // Lo que la óptica necesita saber de cada escena.
    const opticaClasica = { modo: 'COMBATE', nivel: 1, velocidad: 0, dano: 0, destello: 0 };
    const opticaHangar = { modo: 'HANGAR', foco: [16, 95], sol: { direccion: window.HangarAtmosferaCondor ? window.HangarAtmosferaCondor.SOL : [0, 1, 0], color: [1, .62, .34], libre: .55 } };
    function contextoOptico() {
        if (modoEscena === 'HANGAR') return opticaHangar;
        if (modoEscena === 'ARENA' && window.AmbienteVueloCondor && window.AmbienteVueloCondor.activo()) return window.AmbienteVueloCondor.contexto();
        opticaClasica.modo = modoEscena; opticaClasica.nivel = modoEscena === 'ARENA' ? opcionesPartida.nivel : nivelActivoCombate;
        return opticaClasica;
    }

    function bucleRenderizado() {
        requestAnimationFrame(bucleRenderizado);
        const inicioTrabajo = performance.now();
        const intervaloMs = inicioFotogramaAnterior === null ? 0 : inicioTrabajo-inicioFotogramaAnterior;
        inicioFotogramaAnterior = inicioTrabajo;
        const dtCrudo = clock.getDelta();
        // El driver puede perder el contexto antes de entregar su evento al DOM.
        // No compilar shaders en ese intervalo: WebGL devuelve logs nulos.
        if (contextoGraficoPerdido || renderer.getContext().isContextLost()) { acumuladorFisica = 0; if (medidorRendimiento) medidorRendimiento.interrumpir(); return; }
        if (cargando) return;
        const dtReal = Math.min(dtCrudo, 0.1);
        const elapsed = clock.getElapsedTime();
        uniformsGlobalesShader.uTime.value = elapsed;

        if (modoEscena === 'HANGAR') {
            actualizarEscenaHangar(dtReal, elapsed);
        } else if (modoEscena === 'COMBATE') {
            if (luzPuntoJugador) luzPuntoJugador.visible = true;
            leerMando();
            procesarBotonesMando();
            // Cámara lenta cinemática (derribo de jefe): recupera la velocidad normal suavemente
            if (tiempoCamaraSlowMo > 0) {
                tiempoCamaraSlowMo -= dtReal;
                escalaTiempo = 0.28;
            } else {
                escalaTiempo += (1.0 - escalaTiempo) * Math.min(1, dtReal * 4.0);
            }
            avanzarFisicaClasica(dtReal * escalaTiempo);
            ajustarResolucionDinamica(dtCrudo);
            const enVuelo = estadoJuego.enCurso && !estadoJuego.pausado && !estadoJuego.terminado;
            const factorVel = jugador.velocidadBase > 0 ? Math.min(1.4, Math.hypot(jugador.vx, jugador.vz) / jugador.velocidadBase) : 0;
            actualizarMotorAudio(enVuelo, factorVel, jugador.tiempoManiobra > 0);
        } else if (modoEscena === 'ARENA') {
            leerMando();
            procesarBotonesMandoArena();
            window.Arena3D.actualizar(dtReal, elapsed);
            ajustarResolucionDinamica(dtCrudo);
        }

        if (arsenalVisual) arsenalVisual.actualizar(modoEscena === 'COMBATE' ? tiempoFisica : elapsed);
        if (!enCalentamiento) {
            const autoReset = renderer.info.autoReset;
            renderer.info.autoReset = false; renderer.info.reset();
            try {
                if (cinematica) cinematica.renderizar(scene, camera, contextoOptico());
                else renderer.render(scene, camera);
            } finally { renderer.info.autoReset = autoReset; }
        }
        if (medidorRendimiento) {
            const ahora = performance.now();
            if (medicionCombateActiva()) medidorRendimiento.fotograma(intervaloMs,ahora-inicioTrabajo,ahora,renderer.info.render.calls,renderer.info.render.triangles);
            else medidorRendimiento.interrumpir();
            const indicador = elHud('hud-rendimiento');
            if (indicador) {
                indicador.hidden = !mostrarRendimiento || modoEscena === 'HANGAR';
                if (!indicador.hidden && ahora >= siguienteIndicadorRendimiento) {
                    const informe = medidorRendimiento.informe();
                    indicador.textContent = informe.fps === null ? 'Midiendo rendimiento…' : `${Math.round(informe.fps)} FPS · P95 ${informe.fotograma.p95Ms} ms`;
                    siguienteIndicadorRendimiento = ahora+1000;
                }
            }
        }
    }

    // Paseo de cámara del menú: planos sostenidos con deriva lenta y enlaces suaves entre ellos.
    const PLANOS_HANGAR = [
        { az: .06, el: .035, dist: 1, fov: 40, lado: .26, mira: .25 },
        { az: -.42, el: -.055, dist: .84, fov: 44, lado: .27, mira: .15 },
        { az: .50, el: .30, dist: 1.06, fov: 36, lado: .24, mira: -.7 },
        { az: .22, el: .015, dist: .66, fov: 41, lado: .25, mira: -.05 },
        { az: -.20, el: .20, dist: 1.22, fov: 34, lado: .25, mira: -.3 }
    ], TRAMO_HANGAR = 13, ENLACE_HANGAR = 4.5;
    let relojHangar = 0; const punteroHangar = { x: 0, y: 0, px: 0, py: 0 }, camaraHangar = {};
    window.addEventListener('pointermove', e => { punteroHangar.x = e.clientX / innerWidth * 2 - 1; punteroHangar.y = e.clientY / innerHeight * 2 - 1; }, { passive: true });
    function planoHangar(t) {
        const n = PLANOS_HANGAR.length, i = Math.floor(t / TRAMO_HANGAR), f = t - i * TRAMO_HANGAR, a = PLANOS_HANGAR[i % n], b = PLANOS_HANGAR[(i + 1) % n];
        const x = Math.max(0, (f - TRAMO_HANGAR + ENLACE_HANGAR) / ENLACE_HANGAR), q = x * x * x * (x * (x * 6 - 15) + 10), r = {};
        for (const e in a) r[e] = a[e] + (b[e] - a[e]) * q;
        r.az += Math.sin(t * .11) * .05; r.dist += Math.sin(t * .083 + 1) * .02; return r;
    }

    function actualizarEscenaHangar(dt, elapsed) {
        // La reducción de movimiento mantiene un encuadre estable también en el menú.
        if (bahiaHangar) bahiaHangar.actualizar(dt, { ...accesibilidadJuego, calidadGrafica }, renderer.domElement.height);
        const quieto = accesibilidadJuego.reducirMovimiento, inspeccion = !!previsualizacionHangar;
        const cine = !quieto && !vistaHangar.manual && !inspeccion;
        if (!cine) elapsed = 0; else relojHangar += dt;
        const p = cine ? planoHangar(relojHangar) : PLANOS_HANGAR[0], mano = cine ? 1 : 0;
        // Sigue al puntero con suavidad: un leve paralaje que da volumen a la nave.
        const suave = 1 - Math.exp(-2.2 * dt); punteroHangar.px += (punteroHangar.x * mano - punteroHangar.px) * suave; punteroHangar.py += (punteroHangar.y * mano - punteroHangar.py) * suave;
        const base = Math.max(10, radioEncuadreHangar * (inspeccion ? 2.6 : 2.35)), compacto = window.innerWidth < 650 || window.innerHeight > window.innerWidth;
        const meta = {
            az: p.az + (quieto ? 0 : punteroHangar.px * .055), el: (inspeccion ? .52 : p.el) + vistaHangar.pitch - (quieto ? 0 : punteroHangar.py * .03),
            dist: base * p.dist + vistaHangar.zoom, fov: inspeccion ? 43 : p.fov, lado: inspeccion || compacto ? 0 : p.lado, mira: p.mira
        };
        // Al tomar el mando o inspeccionar no hay latencia; al volver al paseo, la cámara llega con calma.
        const k = quieto || inspeccion || vistaHangar.manual ? 1 : 1 - Math.exp(-3 * dt), c = camaraHangar;
        for (const e in meta) c[e] = c[e] === undefined ? meta[e] : c[e] + (meta[e] - c[e]) * k;
        if (Math.abs(camera.fov - c.fov) > .001) { camera.fov = c.fov; camera.updateProjectionMatrix(); }
        camera.position.set(Math.sin(c.az) * c.dist + .15, Math.max(-1.18, .4 + c.dist * Math.max(-.12, Math.min(1.25, c.el))), Math.cos(c.az) * c.dist);
        // El encuadre se desplaza sobre el eje derecho de la cámara: la nave queda siempre junto al menú, no debajo.
        const lado = c.lado * c.dist; camera.lookAt(.05 - Math.cos(c.az) * lado, c.mira, Math.sin(c.az) * lado);

        if (naveHangarMesh) {
            naveHangarMesh.position.y = naveHangarMesh.userData.alturaEstacionada;
            naveHangarMesh.rotation.y = Math.PI * .74 + vistaHangar.yaw;
            naveHangarMesh.rotation.z = 0;
            naveHangarMesh.rotation.x = 0;
        }
        if(vistaArticulo)vistaArticulo.actualizar(dt,accesibilidadJuego);
        if (luzPuntoJugador) luzPuntoJugador.visible = false;
        if (bahiaHangar && bahiaHangar.atmosfera) bahiaHangar.atmosfera.reflejar(renderer, scene, camera, cinematica && cinematica.compone() ? calidadGrafica : 'baja');
        if (anilloHangar1) anilloHangar1.rotation.z = elapsed * 0.5;
        if (anilloHangar2) anilloHangar2.rotation.z = -elapsed * 0.8;
    }

    // ========================================================================
    // CÁMARA DE COMBATE (RESORTE CRÍTICAMENTE AMORTIGUADO + TRAUMA + FOV DINÁMICO)
    // ========================================================================
    const camEstado = { x: 0, y: 17.2, z: 16.0, vx: 0, vy: 0, vz: 0, lookX: 0, roll: 0, fov: 50 };

    function reiniciarCamaraCombate() {
        camEstado.x = jugador.x * 0.3; camEstado.y = 17.2; camEstado.z = 16.0;
        camEstado.vx = camEstado.vy = camEstado.vz = 0;
        camEstado.lookX = jugador.x * 0.2;
        camEstado.roll = 0;
        camEstado.fov = 50;
        if (camera) {
            camera.fov = 50;
            camera.updateProjectionMatrix();
            camera.position.set(camEstado.x, camEstado.y, camEstado.z);
            camera.lookAt(camEstado.lookX, 0.0, -12.0);
        }
    }

    function resorteCamara(eje, objetivo, omega, dt) {
        const v = 'v' + eje;
        const a = omega * omega * (objetivo - camEstado[eje]) - 2 * omega * camEstado[v];
        camEstado[v] += a * dt;
        camEstado[eje] += camEstado[v] * dt;
    }

    function actualizarCamaraCombate(dt, elapsed) {
        const velMax = Math.max(1, jugador.velocidadBase);
        const latNorm = jugador.vx / velMax;
        const lonNorm = jugador.vz / velMax;

        // Anticipación: la cámara se adelanta un poco hacia donde vira el avión
        resorteCamara('x', jugador.x * 0.30 + latNorm * 1.2, 5.5, dt);
        resorteCamara('y', 17.2 + jugador.z * 0.05, 4.5, dt);
        resorteCamara('z', 16.0 + jugador.z * 0.16, 4.5, dt);
        camEstado.lookX += (jugador.x * 0.2 + latNorm * 0.8 - camEstado.lookX) * (1 - Math.exp(-5 * dt));

        const trauma = Math.max(0, estadoJuego.sacudidaCamara || 0);
        const sacudida = accesibilidadJuego.reducirMovimiento ? 0 : trauma * trauma * intensidadSacudida;
        estadoJuego.sacudidaCamara = Math.max(0, trauma - dt * 1.4);
        const t = elapsed;
        const nx = (Math.sin(t * 41.3) + Math.sin(t * 23.9 + 1.7) * 0.6) * 0.62 * sacudida * 1.3;
        const ny = (Math.sin(t * 37.1 + 0.6) + Math.sin(t * 19.3 + 2.4) * 0.6) * 0.62 * sacudida * 1.3;
        const nRoll = (Math.sin(t * 29.7 + 3.1)) * sacudida * 0.035;

        camera.position.set(camEstado.x + nx, camEstado.y + ny, camEstado.z);
        camera.lookAt(camEstado.lookX + nx * 0.4, 0.0, -10.5 + jugador.z * 0.25);

        const rollObjetivo = accesibilidadJuego.reducirMovimiento ? 0 : -latNorm * 0.035 * intensidadSacudida + (jugador.tiempoManiobra > 0 ? -jugador.direccionManiobra * 0.03 : 0);
        camEstado.roll += (rollObjetivo - camEstado.roll) * (1 - Math.exp(-4 * dt));
        camera.rotateZ(camEstado.roll + nRoll);

        // FOV: se abre al avanzar o al ejecutar el tonel (sensación de velocidad sin perder visibilidad)
        const fovObjetivo = 50 + (accesibilidadJuego.reducirMovimiento ? 0 : (lonNorm < 0 ? -lonNorm * 2.5 : 0) + (jugador.tiempoManiobra > 0 ? 4.5 : 0));
        camEstado.fov += (fovObjetivo - camEstado.fov) * (1 - Math.exp(-5 * dt));
        if (Math.abs(camera.fov - camEstado.fov) > 0.01) {
            camera.fov = camEstado.fov;
            camera.updateProjectionMatrix();
        }
    }

    // ========================================================================
    // ALERTAS DEL PILOTO: VIÑETA DE DAÑO, ALARMA DE CASCO CRÍTICO E INDICADOR DE TONEL
    // ========================================================================
    const domHud = {};
    function elHud(id) {
        if (!domHud[id] || !domHud[id].isConnected) domHud[id] = document.getElementById(id);
        return domHud[id];
    }

    function actualizarOverlayDanoDOM(flash, pctVida) {
        const el = elHud('hud-vineta-dano');
        if (!el) return;
        const critico = pctVida < 0.3 && modoEscena === 'COMBATE' && estadoJuego.enCurso;
        const pulso = critico ? (0.25 + (accesibilidadJuego.reducirDestellos ? 0 : 0.2 * Math.sin(performance.now() * 0.008))) * (1 - pctVida / 0.3) : 0;
        el.style.opacity = Math.min(1, flash * 0.9 + pulso).toFixed(3);
    }

    function actualizarAlertasJugador(dt) {
        estadoJuego.tiempoFlashDano = Math.max(0, (estadoJuego.tiempoFlashDano || 0) - dt * 2.2);
        const pctVida = jugador.vida / Math.max(1, jugador.vidaMax);
        if (window.MusicaCondor) window.MusicaCondor.escena(pctVida < 0.25 ? 'peligro' : 'combate');
        actualizarOverlayDanoDOM(estadoJuego.tiempoFlashDano, pctVida);

        if (pctVida < 0.25 && jugador.vida > 0) {
            temporizadorAlarma -= dt;
            if (temporizadorAlarma <= 0) {
                temporizadorAlarma = 0.85;
                sonarEfecto('alarma');
            }
        } else {
            temporizadorAlarma = 0;
        }

        const elMan = elHud('hud-maniobra');
        if (elMan) {
            const cd = (jugador.perfil && jugador.perfil.cooldownManiobra) || 1.5;
            const listo = jugador.cooldownManiobra <= 0;
            const pct = listo ? 100 : (1 - jugador.cooldownManiobra / cd) * 100;
            const fill = elHud('hud-fill-maniobra');
            if (fill) fill.style.width = pct.toFixed(0) + '%';
            elMan.classList.toggle('lista', listo);
        }
    }

    function ejecutarManiobraEvasiva() {
        if (modoEscena !== 'COMBATE' || !estadoJuego.enCurso || estadoJuego.pausado || estadoJuego.terminado || estadoJuego.espectador || estadoJuego.menuRed) return;
        if (jugador.cooldownManiobra > 0 || jugador.tiempoManiobra > 0) return;
        let dir = 0;
        if (teclas['ArrowLeft'] || teclas['KeyA']) dir -= 1;
        if (teclas['ArrowRight'] || teclas['KeyD']) dir += 1;
        if (mando.conectado && mando.ejeX !== 0) dir = Math.sign(mando.ejeX);
        if (dir === 0) dir = Math.abs(jugador.vx) > 1 ? Math.sign(jugador.vx) : (jugador.x > 0 ? -1 : 1);
        jugador.direccionManiobra = dir;
        jugador.tiempoManiobra = DURACION_MANIOBRA;
        jugador.cooldownManiobra = ((jugador.perfil && jugador.perfil.cooldownManiobra) || 1.5) + DURACION_MANIOBRA;
        sonarEfecto('maniobra');
    }

    // Intangible: invulnerabilidad por poder/reaparición o durante los fotogramas del tonel
    function jugadorIntangible() {
        return estadoJuego.tiempoInvulnerable > 0 || jugador.tiempoManiobra > 0 || !!estadoJuego.espectador;
    }

    function actualizarEscenaCombate(dt, elapsed) {
        if (!estadoJuego.enCurso || estadoJuego.pausado || estadoJuego.terminado) {
            // Tras el fin de la misión las explosiones terminan de disiparse detrás del informe
            if (estadoJuego.terminado && !estadoJuego.pausado) actualizarPoolParticulas(dt, 0);
            return;
        }

        avanzarRelojRed();
        actualizarCanalRescate(dt);
        const prevSegundo = Math.floor(estadoJuego.tiempoMision || 0);
        const prevDecima = Math.floor((estadoJuego.tiempoMision || 0) * 10);
        estadoJuego.tiempoMision = (estadoJuego.tiempoMision || 0) + dt;
        const nuevoSegundo = Math.floor(estadoJuego.tiempoMision);
        const nuevaDecima = Math.floor(estadoJuego.tiempoMision * 10);

        // 1. Desplazar sectores periódicos maestros (Terreno + Río + Estructuras solidarios, empalme C^∞ exacto)
        const cfgNivel = CONFIG_NIVELES_CAMPANA[nivelActivoCombate] || CONFIG_NIVELES_CAMPANA[1];
        const velTerreno = cfgNivel.velocidadTerreno || 25;
        const cicloTotalZ = PERIODO_MAPA_Z * chunksTerreno.length; // 3 * 160 = 480.0 exacto

        const desplazamientoMundoZ = dt * velTerreno;
        chunksTerreno.forEach(sector => {
            sector.position.z += desplazamientoMundoZ;
            if (sector.position.z >= PERIODO_MAPA_Z) {
                sector.position.z -= cicloTotalZ;
            }
        });
        if (escenarioActivo) escenarioActivo.actualizar(dt, elapsed, desplazamientoMundoZ);


        // 2. Temporizadores de potenciadores activos con aviso auditivo y visual de expiración
        if (estadoJuego.tiempoInvulnerable > 0) {
            const antes = estadoJuego.tiempoInvulnerable;
            estadoJuego.tiempoInvulnerable = Math.max(0, estadoJuego.tiempoInvulnerable - dt);
            if (antes > 0 && estadoJuego.tiempoInvulnerable === 0 && estadoJuego.duracionMaxInvulnerable >= 4.0) {
                sonarEfecto('fin_poder');
            }
        }
        if (estadoJuego.tiempoPoderActivo > 0) {
            const antes = estadoJuego.tiempoPoderActivo;
            estadoJuego.tiempoPoderActivo = Math.max(0, estadoJuego.tiempoPoderActivo - dt);
            if (antes > 0 && estadoJuego.tiempoPoderActivo === 0) {
                sonarEfecto('fin_poder');
            }
        }
        if (estadoJuego.tiempoEnemigosParalizados > 0) {
            const antes = estadoJuego.tiempoEnemigosParalizados;
            estadoJuego.tiempoEnemigosParalizados = Math.max(0, estadoJuego.tiempoEnemigosParalizados - dt);
            if (antes > 0 && estadoJuego.tiempoEnemigosParalizados === 0) {
                sonarEfecto('fin_poder');
            }
        }
        if (estadoJuego.tiempoEfectoReparacion > 0) {
            estadoJuego.tiempoEfectoReparacion = Math.max(0, estadoJuego.tiempoEfectoReparacion - dt);
        }

        if (estadoJuego.tiempoCombo > 0) {
            estadoJuego.tiempoCombo -= dt;
            if (estadoJuego.tiempoCombo <= 0) {
                estadoJuego.combo = 1;
                actualizarHudDOM();
            }
        }
        if (jugador.cooldownDisparo > 0) jugador.cooldownDisparo -= dt;
        actualizarPoderesClasicos(dt, elapsed);
        actualizarObjetivoMision(dt, elapsed);
        for (let i = senalesTacticas.length - 1; i >= 0; i--) {
            senalesTacticas[i].vida -= dt;
            if (senalesTacticas[i].vida <= 0) { retirarTemporal(senalesTacticas[i].mesh); senalesTacticas.splice(i, 1); }
        }
        if (estadoJuego.terminado) return;

        // Actualizar chips de potenciadores cada décima de segundo
        if (nuevaDecima !== prevDecima) {
            actualizarChipsPotenciadoresDOM();
        }

        // Despliegue dinámico del segundo escalón (refuerzos tácticos de la oleada)
        if (!esClienteCooperativo() && estadoJuego.refuerzosPendientes > 0 && !estadoJuego.enFaseJefe) {
            estadoJuego.temporizadorRefuerzos -= dt;
            if (estadoJuego.temporizadorRefuerzos <= 0 || enemigos.length <= 1) {
                estadoJuego.refuerzosPendientes--;
                desplegarOleadaEnemiga3D(estadoJuego.oleada, true);
            }
        }

        if (nuevoSegundo !== prevSegundo) {
            actualizarHudDOM();
        }

        // 3. Movimiento 3D suave de la aeronave del jugador con alabeo y efectos visuales de potenciadores
        // Entrada analógica unificada: teclado (digital), mando (stick) o ratón (proporcional a la distancia)
        let dirX = 0, dirZ = 0;
        if (teclas['ArrowLeft'] || teclas['KeyA']) dirX -= 1;
        if (teclas['ArrowRight'] || teclas['KeyD']) dirX += 1;
        if (teclas['ArrowUp'] || teclas['KeyW']) dirZ -= 1;
        if (teclas['ArrowDown'] || teclas['KeyS']) dirZ += 1;

        if (mando.conectado && (mando.ejeX !== 0 || mando.ejeY !== 0)) {
            dirX = mando.ejeX;
            dirZ = mando.ejeY;
        }

        if (usarRatonVuelo) {
            // Llegada suave: la intensidad decrece al acercarse al cursor (sin oscilación de "todo o nada")
            const metaX = ratonX * 14;
            const metaZ = 4 + ratonY * 8;
            dirX = Math.max(-1, Math.min(1, (metaX - jugador.x) / 2.6));
            dirZ = Math.max(-1, Math.min(1, (metaZ - jugador.z) / 2.6));
        }
        if (estadoJuego.espectador || estadoJuego.menuRed) { dirX = 0; dirZ = 0; }

        const magEntrada = Math.hypot(dirX, dirZ);
        if (magEntrada > 1) {
            dirX /= magEntrada;
            dirZ /= magEntrada;
        }

        // FÍSICA DE VUELO ARCADE CON INERCIA: aceleración y frenado exponenciales según el perfil del avión
        const perfil = jugador.perfil || PERFILES_VUELO.NAVE_CONDOR_X;
        const velMax = jugador.velocidadBase;
        if (escenarioActivo && escenarioActivo.corriente && !opcionesPartida.entrenamiento && estadoJuego.modalidad !== 'TutorialInteractivo') {
            const viento = escenarioActivo.corriente(estadoJuego.tiempoMision);
            jugador.vx += viento.fuerza * dt;
            if (viento.aviso && nuevoSegundo !== prevSegundo && nuevoSegundo % 8 === 0) avisoCombate(viento.direccion >= 0 ? 'Corriente hacia la derecha →' : '← Corriente hacia la izquierda', 'info', 1.8);
        }
        const tasaEje = (entrada, vel, objetivo) => {
            if (entrada === 0) return perfil.frenado;
            // Contravolante: invertir la dirección muerde más rápido para que el control se sienta preciso
            return (Math.sign(objetivo) !== Math.sign(vel) && Math.abs(vel) > 0.5) ? perfil.aceleracion * 1.45 : perfil.aceleracion;
        };
        const objVx = dirX * velMax;
        const objVz = dirZ * velMax;
        jugador.vx += (objVx - jugador.vx) * (1 - Math.exp(-tasaEje(dirX, jugador.vx, objVx) * dt));
        jugador.vz += (objVz - jugador.vz) * (1 - Math.exp(-tasaEje(dirZ, jugador.vz, objVz) * dt));

        // Maniobra evasiva (tonel): impulso lateral breve con intangibilidad
        if (jugador.cooldownManiobra > 0) jugador.cooldownManiobra = Math.max(0, jugador.cooldownManiobra - dt);
        let progresoManiobra = 0;
        if (jugador.tiempoManiobra > 0) {
            jugador.tiempoManiobra = Math.max(0, jugador.tiempoManiobra - dt);
            progresoManiobra = 1 - jugador.tiempoManiobra / DURACION_MANIOBRA;
            const empuje = velMax * 1.85 * (1 - progresoManiobra * 0.6);
            jugador.vx += (jugador.direccionManiobra * empuje - jugador.vx) * (1 - Math.exp(-16 * dt));
            if (Math.random() < 0.6) {
                emitirParticula(false, jugador.x, 0.3, jugador.z + 0.8, 0, 0, 6, 0.25, 0.7, 0.1, jugador.colorSkin, 0.6, 2, 0);
            }
        }

        jugador.x += jugador.vx * dt;
        jugador.z += jugador.vz * dt;

        // Límites blandos: el avión "apoya" contra el borde sin rebotar y pierde la velocidad hacia afuera
        if (jugador.x > CONFIG_MOTOR.LIMITE_X_JUGADOR) { jugador.x = CONFIG_MOTOR.LIMITE_X_JUGADOR; if (jugador.vx > 0) jugador.vx *= 0.2; }
        if (jugador.x < -CONFIG_MOTOR.LIMITE_X_JUGADOR) { jugador.x = -CONFIG_MOTOR.LIMITE_X_JUGADOR; if (jugador.vx < 0) jugador.vx *= 0.2; }
        if (jugador.z > CONFIG_MOTOR.LIMITE_Z_MAX_JUGADOR) { jugador.z = CONFIG_MOTOR.LIMITE_Z_MAX_JUGADOR; if (jugador.vz > 0) jugador.vz *= 0.2; }
        if (jugador.z < CONFIG_MOTOR.LIMITE_Z_MIN_JUGADOR) { jugador.z = CONFIG_MOTOR.LIMITE_Z_MIN_JUGADOR; if (jugador.vz < 0) jugador.vz *= 0.2; }

        if (jugador.mesh) {
            // Alabeo, cabeceo y guiñada derivados de la velocidad real (no de la tecla): peso y continuidad
            const latNorm = jugador.vx / Math.max(1, velMax);
            const lonNorm = jugador.vz / Math.max(1, velMax);
            const rollObjetivo = -Math.max(-1.25, Math.min(1.25, latNorm)) * perfil.rollMax;
            jugador.rollVisual = (jugador.rollVisual || 0) + (rollObjetivo - (jugador.rollVisual || 0)) * (1 - Math.exp(-perfil.respuestaRoll * dt));

            // Turbulencia visual (no altera la posición jugable): más intensa en el Cañón de la Tormenta
            const biomaAct = Math.max(1, Math.min(5, Math.ceil(nivelActivoCombate / 2)));
            const turb = biomaAct === 2 ? 2.2 : (biomaAct === 5 ? 0.6 : 1.0);
            const turbRoll = (Math.sin(elapsed * 1.7) * 0.022 + Math.sin(elapsed * 3.3 + 1.1) * 0.012) * turb;
            const turbY = (Math.sin(elapsed * 2.1) * 0.05 + Math.sin(elapsed * 4.7 + 0.4) * 0.02) * turb;

            let rollManiobra = 0;
            if (jugador.tiempoManiobra > 0) {
                const suave = progresoManiobra * progresoManiobra * (3 - 2 * progresoManiobra);
                rollManiobra = -jugador.direccionManiobra * suave * Math.PI * 2;
            }

            jugador.mesh.position.set(jugador.x, turbY, jugador.z);
            jugador.mesh.rotation.z = jugador.rollVisual + turbRoll + rollManiobra;
            const pitchObjetivo = -lonNorm * 0.17;
            jugador.mesh.rotation.x += (pitchObjetivo - jugador.mesh.rotation.x) * (1 - Math.exp(-8 * dt));
            const yawObjetivo = -latNorm * 0.10;
            jugador.mesh.rotation.y += (yawObjetivo - jugador.mesh.rotation.y) * (1 - Math.exp(-6 * dt));

            // Estelas de condensación en las puntas de ala: más intensas al virar fuerte o al hacer el tonel
            if (jugador.estelas) {
                const envergadura = (jugador.modeloId === 'NAVE_B2' || jugador.modeloId === 'NAVE_VALKIRIA') ? 2.6 : 1.85;
                const cosR = Math.cos(jugador.mesh.rotation.z);
                const sinR = Math.sin(jugador.mesh.rotation.z);
                const intensidadEstela = Math.min(1, 0.28 + Math.abs(latNorm) * 0.6 + (jugador.tiempoManiobra > 0 ? 0.6 : 0));
                [-1, 1].forEach((lado, idx) => {
                    const e = jugador.estelas[idx];
                    e.mesh.visible = true;
                    actualizarEstela(e, jugador.x + lado * envergadura * cosR, turbY + lado * envergadura * sinR * 0.5 + 0.05, jugador.z + 0.9,
                        0.07, intensidadEstela * 0.55, dt, desplazamientoMundoZ);
                });
            }

            // Humo de daño: el avión muestra visualmente su estado crítico
            if (jugador.vida < jugador.vidaMax * 0.3 && Math.random() < dt * 22) {
                emitirParticula(true, jugador.x + (Math.random() - 0.5) * 0.8, 0.3, jugador.z + 1.0, 0, 0.6, 2.0, 0.9, 0.5, 1.8, 0x3a3f47, 0.5, 1.0, -0.3);
                if (Math.random() < 0.35) emitirParticula(false, jugador.x, 0.35, jugador.z + 0.9, (Math.random() - 0.5) * 2, 1, 3, 0.25, 0.4, 0.1, 0xff7a1a, 0.9, 1.5, 0);
            }

            // Transmisión continua de telemetría de red a 20Hz (50ms) en combates multijugador
            const esPartidaRed = estadoJuego.modalidad && estadoJuego.modalidad.startsWith('Multijugador_');
            if (esPartidaRed && estadoJuego.enCurso && estadoJuego.espectador) latidoEspectador(dt);
            if (esPartidaRed && estadoJuego.enCurso && !estadoJuego.pausado && !estadoJuego.espectador) {
                tiempoUltimoEnvioRed += dt;
                if (tiempoUltimoEnvioRed >= 0.05) {
                    tiempoUltimoEnvioRed = 0;
                    if (window.InterfazJuego && window.InterfazJuego.enviarEstadoRed) {
                        window.InterfazJuego.enviarEstadoRed(jugador.x, jugador.z, saludPorcentajeRed(), false, { rafaga: 0, maniobra: maniobraParaRed() });
                    }
                }
            }

            // Actualizar efectos visuales 3D activos en la aeronave del jugador
            const burbujaEscudo = obtenerNodoNombrado(jugador.mesh, 'burbujaEscudo');
            if (burbujaEscudo && burbujaEscudo.material && burbujaEscudo.material.uniforms) {
                const invul = estadoJuego.tiempoInvulnerable > 0.15;
                burbujaEscudo.material.uniforms.uIntensity.value = invul ? 0.22 : (jugador.escudo > 0 ? 0.06 : 0.02);
                burbujaEscudo.material.uniforms.uColor.value.setHex(invul ? 0x00e676 : jugador.colorSkin);
            }

            const anilloEscudoActivo = obtenerNodoNombrado(jugador.mesh, 'anilloEscudoActivo');
            if (anilloEscudoActivo) {
                anilloEscudoActivo.visible = estadoJuego.tiempoInvulnerable > 0.15;
                if (anilloEscudoActivo.visible) {
                    anilloEscudoActivo.rotation.z = elapsed * 3.5;
                }
            }

            const grupoOverdrive = obtenerNodoNombrado(jugador.mesh, 'grupoOverdriveArmas');
            if (grupoOverdrive) {
                grupoOverdrive.visible = estadoJuego.tiempoPoderActivo > 0;
                if (grupoOverdrive.visible) {
                    grupoOverdrive.rotation.y = elapsed * 4.5;
                }
            }

            const anilloReparacion = obtenerNodoNombrado(jugador.mesh, 'anilloReparacion');
            if (anilloReparacion) {
                anilloReparacion.visible = estadoJuego.tiempoEfectoReparacion > 0;
                if (anilloReparacion.visible) {
                    const progreso = 1.0 - (estadoJuego.tiempoEfectoReparacion / 1.1);
                    anilloReparacion.position.y = -0.35 + progreso * 0.9;
                    if (anilloReparacion.material && anilloReparacion.material.color) {
                        anilloReparacion.material.color.setHex(estadoJuego.colorEfectoReparacion || 0x00e676);
                    }
                }
            }
        }

        luzPuntoJugador.position.set(jugador.x, 2.5, jugador.z);
        luzPuntoJugador.color.setHex(estadoJuego.tiempoPoderActivo > 0 ? 0xffb800 : (estadoJuego.tiempoInvulnerable > 0.2 ? 0x00e676 : 0x00e5ff));

        // Actualizar cinta de brújula de aviónica en el HUD
        const elRumbo = document.getElementById('hud-brujula-rumbo');
        const elMarcas = document.getElementById('hud-brujula-marcas');
        if (elRumbo) {
            const hdg = (360 + Math.round(jugador.x * 1.5)) % 360;
            elRumbo.textContent = `HDG ${hdg === 0 ? 360 : hdg}° // SEC-0${estadoJuego.nivel}`;
        }
        if (elMarcas) {
            elMarcas.style.transform = `translateX(${(-jugador.x * 2.8).toFixed(1)}px)`;
        }

        if (estadoJuego.modalidad === 'TutorialInteractivo' && estadoJuego.pasoTutorial === 1 && (dirX !== 0 || dirZ !== 0)) {
            estadoJuego.progresoTutorial += dt;
            if (estadoJuego.progresoTutorial >= 1.5) {
                estadoJuego.pasoTutorial = 2;
                estadoJuego.progresoTutorial = 0;
                actualizarHudDOM();
            }
        }

        if (teclas['Space'] || teclas['Enter'] || ratonDisparando || mando.disparo) {
            dispararJugador3D();
        }

        // 4. Cámara de persecución con resorte amortiguado, anticipación lateral, inclinación en virajes,
        //    FOV dinámico y sacudida suave basada en trauma (ruido continuo, no saltos aleatorios por frame)
        actualizarCamaraCombate(dt, elapsed);
        actualizarLineasVelocidad(dt, velTerreno, jugador.tiempoManiobra > 0 ? 1 : Math.min(1, Math.abs(jugador.vz) / Math.max(1, jugador.velocidadBase) * (jugador.vz < 0 ? 0.6 : 0)));
        actualizarPoolParticulas(dt, desplazamientoMundoZ);
        actualizarAlertasJugador(dt);

        // 5. Actualizar enemigos y Jefes Finales 3D con Inteligencia Táctica y Orientación Yaw
        const paralizadosEMP = estadoJuego.tiempoEnemigosParalizados > 0;
        for (let i = enemigos.length - 1; i >= 0; i--) {
            const en = enemigos[i];

            if (en.esJefe && en.mesh) {
                actualizarVisualJefe(en);
                if (!en.esReplicaCoop && en.vida > 0 && en.estado !== 'ENTRADA') {
                    actualizarEncuentroJefe(en, dt, paralizadosEMP);
                    if (estadoJuego.terminado) return;
                }
            }
            // Mostrar/ocultar halo electromagnético EMP en el modelo 3D del enemigo
            if (en.mesh) {
                const haloEMP = obtenerNodosCacheados(en.mesh).haloEMP;
                if (haloEMP) {
                    haloEMP.visible = paralizadosEMP;
                    if (paralizadosEMP) {
                        haloEMP.rotation.z = elapsed * 5.0;
                    }
                }
            }

            if (en.blancoEntrenamiento && en.vida > 0) {
                if (objetivoMision.variante === 'moviles') en.x = en.xEntrenamiento + Math.sin(elapsed * 1.8 + en.id) * 3;
                en.mesh.position.set(en.x, 0.4, en.z); continue;
            }
            if (en.objetivoEspecial === 'asalto' && en.vida > 0) {
                en.cooldown -= dt;
                if (en.cooldown <= 0) { en.cooldown = 2; dispararEnemigo3D(en); }
                en.mesh.position.set(en.x, 0.4, en.z); continue;
            }
            if (en.objetivoEspecial === 'interceptacion' && en.vida > 0) {
                en.tiempoObjetivo += dt; en.z += dt * 1.2;
                if (en.tiempoObjetivo > 30) { finalizarMision(false, 'MENSAJERO_ESCAPO'); return; }
            }
            if (en.esReplicaCoop) continue;

            if (en.esRemotoNet) {
                en.x += (en.xMeta - en.x) * Math.min(1.0, dt * 18.0);
                en.z += (en.zMeta - en.z) * Math.min(1.0, dt * 18.0);
                en.mesh.position.set(en.x, 0.4, en.z);
                const rollTarget = Math.max(-0.45, Math.min(0.45, -(en.x - (en.prevX || en.x)) * 14.0));
                if (!aplicarManiobraRemota(en, dt, rollTarget)) en.mesh.rotation.z += (rollTarget - en.mesh.rotation.z) * 8.0 * dt;
                en.prevX = en.x;
                en.prevZ = en.z;
                if (en.tiempoDestello > 0) {
                    en.tiempoDestello = Math.max(0, en.tiempoDestello - dt);
                    aplicarDestelloImpacto(en.mesh, en.tiempoDestello / 0.09);
                }
                // Sin señal del rival durante varios segundos: se da por abandonada la partida
                if (en.vida > 0 && en.ultimoPaquete && relojRed - en.ultimoPaquete > PVP.segundosSinSenal) {
                    en.vida = 0;
                    en.derribadoPorCompanero = true;
                    estadoJuego.motivoFin = 'ABANDONO_RIVAL';
                    avisoCombate(`Se perdió la conexión con ${en.nombre}`, 'aviso');
                }
                if (en.vida > 0) continue;
            }

            if (!paralizadosEMP && !en.esRemotoNet) {
                en.tiempoEstado = (en.tiempoEstado || 0) + dt;
                en.tiempoPatrulla = (en.tiempoPatrulla || 0) + dt;

                const distSeguridadMinima = en.esJefe ? 26.5 : (en.modeloId === 'NAVE_ENEMIGO_PESADO' ? 30.5 : 23.0);
                const zLimiteMaximo = jugador.z - distSeguridadMinima;

                let targetX = en.x;
                let targetZ = en.z;

                if (en.estado === 'ENTRADA') {
                    targetX = en.xMeta;
                    targetZ = en.zMeta;
                    en.z += (targetZ - en.z) * 4.8 * dt;
                    en.x += (targetX - en.x) * 3.4 * dt;

                    if (Math.abs(en.z - targetZ) < 1.4) {
                        en.estado = 'PATRULLA';
                        en.tiempoEstado = 0;
                    }
                } else if (en.estado === 'RETIRADA') {
                    const zRefugio = en.zMeta - 5.0;
                    en.z += (zRefugio - en.z) * 4.6 * dt;
                    const dirEscape = (en.indice % 2 === 0 ? 1 : -1);
                    en.x += dirEscape * 5.6 * dt;
                    if (en.tiempoEstado > 1.2 || Math.abs(en.z - zRefugio) < 1.2) {
                        en.estado = 'PATRULLA';
                        en.tiempoEstado = 0;
                    }
                } else if (en.estado === 'ATAQUE') {
                    const zAtaque = Math.min(en.zMeta + 3.0, zLimiteMaximo);
                    en.z += (zAtaque - en.z) * 3.2 * dt;
                    en.x += (jugador.x - en.x) * 1.5 * dt;
                    if (en.tiempoEstado > 1.2) {
                        en.estado = 'RETIRADA';
                        en.tiempoEstado = 0;
                    }
                } else {
                    if (en.esJefe) {
                        const familia = window.JefesCondor.familias[window.JefesCondor.encuentro(en.jefe.nivel).familia];
                        const expuesto = en.jefe.etapa === 'contraataque';
                        targetX = Math.sin(en.tiempoPatrulla * familia.frecuencia) * familia.amplitud * (expuesto ? 0.35 : 1);
                        targetZ = en.zMeta + Math.cos(en.tiempoPatrulla * 0.45) * 1.5;
                    } else if (en.modeloId === 'NAVE_ENEMIGO_LIGERO') {
                        targetX = en.xMeta + Math.sin(en.tiempoPatrulla * 1.8 + en.indice * 1.3) * 5.8;
                        targetZ = en.zMeta + Math.cos(en.tiempoPatrulla * 1.2 + en.indice) * 1.8;
                    } else if (en.modeloId === 'NAVE_ENEMIGO_PESADO') {
                        targetX = en.xMeta + Math.sin(en.tiempoPatrulla * 0.7 + en.indice) * 3.2;
                        targetZ = en.zMeta + Math.cos(en.tiempoPatrulla * 0.5) * 1.2;
                    } else {
                        targetX = en.xMeta + Math.sin(en.tiempoPatrulla * 1.3 + en.indice * 1.4) * 4.8;
                        targetZ = en.zMeta + Math.sin(en.tiempoPatrulla * 0.8) * 1.5;
                    }

                    en.x += (targetX - en.x) * 3.5 * dt;
                    en.z += (targetZ - en.z) * 2.8 * dt;

                    if (!en.esJefe && en.cooldown < 0.35 && Math.random() < 0.02) {
                        en.estado = 'ATAQUE';
                        en.tiempoEstado = 0;
                    }
                }

                // Reacción Evasiva Proactiva
                const distanciaAlJugadorZ = jugador.z - en.z;
                if (distanciaAlJugadorZ < distSeguridadMinima) {
                    const factorCompresion = distSeguridadMinima - distanciaAlJugadorZ;
                    en.z -= (factorCompresion + 2.0) * 8.5 * dt;
                    const dirEscapeX = Math.sign(en.x - jugador.x) || (en.indice % 2 === 0 ? 1 : -1);
                    en.x += dirEscapeX * 7.0 * dt;
                    en.estado = 'RETIRADA';
                    en.tiempoEstado = 0;
                }

                // Separación Mutua (Boids Repulsion)
                let repX = 0;
                let repZ = 0;
                const radioSep = (en.esJefe || en.modeloId === 'NAVE_ENEMIGO_PESADO') ? 6.2 : 3.8;
                for (let j = 0; j < enemigos.length; j++) {
                    if (i === j) continue;
                    const otro = enemigos[j];
                    const dx = en.x - otro.x;
                    const dz = en.z - otro.z;
                    const d = Math.hypot(dx, dz);
                    if (d < radioSep && d > 0.05) {
                        const fuerza = (radioSep - d) / radioSep;
                        repX += (dx / d) * fuerza * 9.5;
                        repZ += (dz / d) * fuerza * 6.0;
                    }
                }
                en.vxRepulsion = (en.vxRepulsion || 0) + (repX - (en.vxRepulsion || 0)) * 6.0 * dt;
                en.vzRepulsion = (en.vzRepulsion || 0) + (repZ - (en.vzRepulsion || 0)) * 6.0 * dt;

                en.x += en.vxRepulsion * dt;
                en.z += en.vzRepulsion * dt;

                en.z = Math.min(en.z, zLimiteMaximo);
                en.x = Math.max(-CONFIG_MOTOR.LIMITE_X_JUGADOR, Math.min(CONFIG_MOTOR.LIMITE_X_JUGADOR, en.x));

                // Inclinación 3D Dinámica (Roll, Pitch & Yaw orientado hacia el jugador)
                const velX = (en.x - (en.prevX || en.x)) / Math.max(0.001, dt);
                const velZ = (en.z - (en.prevZ || en.z)) / Math.max(0.001, dt);
                en.prevX = en.x;
                en.prevZ = en.z;

                const yawHaciaJugador = Math.atan2(jugador.x - en.x, Math.max(8.0, jugador.z - en.z));
                const maxYaw = en.esJefe ? 0.16 : (en.modeloId === 'NAVE_ENEMIGO_PESADO' ? 0.24 : 0.38);
                const yawTarget = Math.max(-maxYaw, Math.min(maxYaw, yawHaciaJugador * 0.65));
                en.yaw = (en.yaw || 0) + (yawTarget - (en.yaw || 0)) * 5.0 * dt;

                en.mesh.position.set(en.x, en.esJefe ? 0.8 : (0.2 + (en.indice % 2) * 0.25), en.z);
                const factorRoll = en.esJefe ? 0.08 : 0.28;
                const rollTarget = Math.max(-0.35, Math.min(0.35, -velX * factorRoll));
                const pitchTarget = en.estado === 'ENTRADA' ? 0.08 : (en.estado === 'RETIRADA' ? -0.12 : Math.max(-0.15, Math.min(0.15, velZ * 0.03)));
                en.mesh.rotation.z += (rollTarget - en.mesh.rotation.z) * 6.0 * dt;
                en.mesh.rotation.x += (pitchTarget - en.mesh.rotation.x) * 5.0 * dt;
                en.mesh.rotation.y = en.yaw;

                const prop = obtenerNodosCacheados(en.mesh).propulsor;
                if (prop) {
                    const escalaFuego = (en.estado === 'ENTRADA' || en.estado === 'RETIRADA') ? 1.45 : 1.0;
                    prop.scale.set(1, escalaFuego + Math.sin(en.tiempoPatrulla * 25) * 0.15, 1);
                }

                const nucleo = obtenerNodosCacheados(en.mesh).nucleoJefe;
                if (nucleo) {
                    nucleo.rotation.y += dt * 3;
                    nucleo.rotation.x += dt * 2;
                }

                // Disparo enemigo (Solo si ya completó su entrada)
                const nodosEn = obtenerNodosCacheados(en.mesh);
                if (!en.esJefe && en.estado !== 'ENTRADA') {
                    en.cooldown -= dt;
                    if (en.cooldown <= 0) {
                        const cadencia = modDificultad().cadenciaEnemiga;
                        en.cooldown = (en.esJefe
                            ? Math.max(0.85, 1.55 - estadoJuego.nivel * 0.09)
                            : (1.75 + Math.random() * 1.25)) * cadencia;
                        dispararEnemigoConSenuelo(en);
                    }
                }

                // Telegrafía del disparo: el cañón brilla y crece durante los 0.4 s previos
                if (nodosEn.cargaDisparo) {
                    const ventana = 0.4;
                    const cargando = en.estado !== 'ENTRADA' && (en.esJefe ? en.jefe && en.jefe.etapa === 'anticipacion' : en.cooldown < ventana);
                    nodosEn.cargaDisparo.visible = cargando;
                    if (cargando) {
                        const k = en.esJefe ? 1 - en.jefe.restante / Math.max(.001, en.jefe.duracion) : 1 - Math.max(0, en.cooldown) / ventana;
                        const s = (en.esJefe ? 0.75 : 0.32) * (0.25 + k * 0.75) * (1 + (accesibilidadJuego.reducirDestellos ? 0 : Math.sin(elapsed * 6) * .035));
                        nodosEn.cargaDisparo.scale.set(s, s, s);
                    }
                }

                const distJugador = Math.hypot(jugador.x - en.x, jugador.z - en.z);
                if (distJugador < 2.8) {
                    // Choque con impulso físico (sin teletransporte): ambos se repelen
                    const nx = (jugador.x - en.x) / Math.max(0.01, distJugador);
                    const nz = (jugador.z - en.z) / Math.max(0.01, distJugador);
                    jugador.vx += nx * 26;
                    jugador.vz += nz * 26;
                    en.z -= 2.5;
                    if (!jugadorIntangible()) {
                        recibirDanoJugador(15, 'COLISION_AERONAVE');
                        crearExplosion3D(jugador.x, jugador.z, 0xff9800, 10);
                    }
                }
            }

            // Destello emisivo al recibir impacto + humo cuando el enemigo está gravemente dañado
            if (en.mesh && !en.esRemotoNet) {
                if (en.tiempoDestello > 0) {
                    en.tiempoDestello = Math.max(0, en.tiempoDestello - dt);
                    aplicarDestelloImpacto(en.mesh, en.tiempoDestello / 0.09);
                }
                if (en.vida > 0 && en.vida < en.vidaMax * 0.35 && Math.random() < dt * (en.esJefe ? 30 : 12)) {
                    const r = en.esJefe ? 2.2 : 0.8;
                    emitirParticula(true, en.x + (Math.random() - 0.5) * r, 0.6, en.z - 0.5, 0, 0.8, -1.5, 1.0, 0.6, 2.2, 0x2e3238, 0.55, 0.8, -0.3);
                    if (Math.random() < 0.4) emitirParticula(false, en.x + (Math.random() - 0.5) * r, 0.6, en.z, 0, 1.2, -2, 0.3, 0.5, 0.1, 0xff6d00, 0.9, 1.2, 0);
                }
            }

            // Verificar si el enemigo fue destruido
            if (en.vida <= 0) {
                if (en.esJefe) limpiarAmenazasJefe(en);
                if (objetivoMision && objetivoMision.tipo === 'as' && en.esJefe) { objetivoMision.progreso = 1; objetivoMision.completo = true; }
                if (objetivoMision && en.objetivoEspecial) objetivoMision.progreso++;
                if (objetivoMision && objetivoMision.tipo === 'entrenamiento') objetivoMision.bajas++;
                if (estadoJuego.modalidad === 'Multijugador_Cooperativo' && !en.esRemotoNet && en.ultimoDanoLocal) {
                    enviarRed('enemigoDerribadoRed', { objetivo: 'E' + en.id });
                }
                const recompensaPropia = !en.derribadoPorCompanero;
                sonarEfecto(en.esJefe || en.esElite ? 'explosion_grande' : 'explosion');
                crearExplosion3D(en.x, en.z, en.esJefe ? 0xffb800 : 0xff5252, en.esJefe ? 28 : 18);
                crearOndaExpansiva3D(en.x, en.z, en.esJefe ? 0xffd54f : 0xff5252, en.esJefe ? 22 : 10);
                agregarTrauma(en.esJefe ? 0.95 : (en.esElite ? 0.55 : 0.32));
                if (en.esJefe) {
                    // Secuencia cinemática del derribo: cámara lenta + explosiones encadenadas
                    tiempoCamaraSlowMo = 0.9;
                    for (let k = 0; k < 4; k++) {
                        crearExplosion3D(en.x + (Math.random() - 0.5) * 6, en.z + (Math.random() - 0.5) * 4, k % 2 ? 0xff6d00 : 0xffd54f, 22);
                    }
                }

                if (esCooperativo() && !esClienteCooperativo()) {
                    const monedas = en.esJefe ? 150 : (en.esElite ? 50 : 20);
                    const puntos = Math.round((en.esJefe ? 1500 : (en.esElite ? 450 : 200)) * estadoJuego.combo * modDificultad().puntos);
                    premiosCoop.bajas++; premiosCoop.monedas += monedas; premiosCoop.puntos += puntos;
                    emitirCooperativo({ kind: 'baja', id: en.id, monedas, puntos });
                }
                if (recompensaPropia) {
                    estadoJuego.bajas++;
                    const esPiloto = en.esRivalMultijugador || en.esRemotoNet;
                    estadoJuego.monedasPartida += en.esJefe ? 150 : (en.esElite || esPiloto ? 50 : 20);
                    estadoJuego.puntos += Math.round((en.esJefe ? 1500 : (en.esElite || esPiloto ? 450 : 200)) * estadoJuego.combo * modDificultad().puntos);
                }

                if (recompensaPropia && !en.esRemotoNet && (en.esJefe || en.esElite || Math.random() < 0.45)) {
                    generarSuministro3D(en.x, en.z, en.esElite ? 'escudo' : null);
                }

                eliminarBarraSaludEnemigoDOM(en);
                retirarTemporal(en.mesh);
                enemigos.splice(i, 1);
                if (en.idRed && remotosRed[en.idRed]) {
                    delete remotosRed[en.idRed];
                }
                if (en.esRivalMultijugador && en.nombre) estadoJuego.rivalesCaidos.add(en.nombre);
                actualizarHudDOM();

                if (esModoPvP() && enemigos.length === 0 && todosLosRivalesCaidos()) {
                    finalizarMision(true);
                    return;
                }
            }
        }

        // 6. Actualizar proyectiles 3D con Detección Continua de Colisiones (CCD Segmento-Círculo)
        for (let i = proyectiles.length - 1; i >= 0; i--) {
            const p = proyectiles[i];
            if (!p.activo) {
                retirarTemporal(p.mesh);
                proyectiles.splice(i, 1);
                continue;
            }

            p.prevX = p.x;
            p.prevZ = p.z;
            p.x += p.vx * dt;
            p.z += p.vz * dt;
            p.tiempoVida = (p.tiempoVida || 0) + dt;

            p.mesh.position.set(p.x, 0.50, p.z);
            p.mesh.rotation.y = Math.atan2(p.vx, p.vz);

            // Ciclo de vida estricto y límites espaciales
            if (p.tiempoVida >= (p.tiempoVidaMax || 4.8) || p.z < -85 || p.z > 24 || Math.abs(p.x) > 26) {
                p.activo = false;
                retirarTemporal(p.mesh);
                proyectiles.splice(i, 1);
                continue;
            }

            if (p.esVisual) continue;

            if (!p.esEnemigo) {
                // A. Proyectil del Jugador -> Colisión continua contra Enemigos
                let impacto = false;
                for (let j = 0; j < enemigos.length; j++) {
                    const en = enemigos[j];
                    if (en.esRemotoNet && en.tiempoManiobra > 0) continue;
                    const radioHit = radioEnemigo(en);
                    const distSeg = distanciaPuntoASegmento(p.prevX, p.prevZ, p.x, p.z, en.x, en.z);
                    if (en.esJefe ? impactaCuerpoJefe(en, p) : distSeg <= radioHit + (p.radioColision || 0.22)) {
                        danarEnemigo(en, p.dano, { x: p.x, z: p.z });
                        if (jugador.modeloId === 'NAVE_B2') enemigos.forEach(otro => { if (otro !== en && Math.hypot(otro.x - en.x, otro.z - en.z) < 3) danarEnemigo(otro, p.dano * 0.2); });
                        sonarEfecto('impacto');
                        estadoJuego.impactos++;
                        estadoJuego.tiempoCombo = 3.2;
                        if (estadoJuego.impactos % 2 === 0 && estadoJuego.combo < 8) {
                            estadoJuego.combo++;
                            if (estadoJuego.combo > estadoJuego.comboMax) estadoJuego.comboMax = estadoJuego.combo;
                        }
                        sumarCargaPoder(5);
                        estadoJuego.puntos += 25 * estadoJuego.combo;
                        crearExplosion3D(p.x, p.z, p.color ?? jugador.colorSkin, accesibilidadJuego.reducirDestellos ? 3 : 6);
                        impacto = true;
                        actualizarHudDOM();
                        break;
                    }
                }
                if (impacto) {
                    p.activo = false;
                    retirarTemporal(p.mesh);
                    proyectiles.splice(i, 1);
                    continue;
                }

                // B. Proyectil del Jugador -> Colisión continua contra Meteoros 3D
                for (let mIdx = meteoros3D.length - 1; mIdx >= 0; mIdx--) {
                    const met = meteoros3D[mIdx];
                    const distMet = distanciaPuntoASegmento(p.prevX, p.prevZ, p.x, p.z, met.x, met.z);
                    if (distMet <= met.radio + 0.55) {
                        danarMeteoro(met, p.dano);
                        crearExplosion3D(p.x, p.z, 0xff7043, 6);
                        impacto = true;
                        actualizarHudDOM();
                        break;
                    }
                }
                if (impacto) {
                    p.activo = false;
                    retirarTemporal(p.mesh);
                    proyectiles.splice(i, 1);
                }
            } else {
                // C. Proyectil Enemigo -> Bloqueo físico contra asteroides sólidos (no atraviesa roca sólida)
                let bloqueadoPorRoca = false;
                for (let mIdx = 0; mIdx < meteoros3D.length; mIdx++) {
                    const met = meteoros3D[mIdx];
                    const distRoca = distanciaPuntoASegmento(p.prevX, p.prevZ, p.x, p.z, met.x, met.z);
                    if (distRoca <= met.radio * 0.92) {
                        crearExplosion3D(p.x, p.z, 0xff5252, 4);
                        bloqueadoPorRoca = true;
                        break;
                    }
                }
                if (bloqueadoPorRoca) {
                    p.activo = false;
                    retirarTemporal(p.mesh);
                    proyectiles.splice(i, 1);
                    continue;
                }

                // D. Proyectil Enemigo -> Colisión continua contra el Avión del Jugador
                const distJug = distanciaPuntoASegmento(p.prevX, p.prevZ, p.x, p.z, jugador.x, jugador.z);
                const radioHitJugador = 1.15 + (p.radioColision || 0.18);
                if (jugador.tiempoManiobra > 0 && distJug <= radioHitJugador + 0.8) {
                    // Esquiva en tonel: el proyectil atraviesa la estela; roce premiado con carga de poder
                    if (!p.rozado) {
                        p.rozado = true;
                        metricasPartida.evasionesExitosas++; registrarEvento('evasion', 'tonel');
                        sumarCargaPoder(jugador.modeloId === 'NAVE_F35' ? 8 : 4);
                        estadoJuego.puntos += 15;
                        emitirParticula(false, p.x, 0.5, p.z, 0, 0, 0, 0.18, 0.4, 1.4, 0xffffff, 0.7, 0, 0);
                    }
                } else if (distJug <= radioHitJugador) {
                    if (estadoJuego.tiempoInvulnerable <= 0) {
                        recibirDanoJugador(p.dano);
                    } else {
                        // Rebote energético sobre el escudo invencible
                        crearExplosion3D(p.x, p.z, 0x00e676, 5);
                    }
                    if (esClienteCooperativo()) consumidosCoop.add('P' + p.idCoop);
                    p.activo = false;
                    retirarTemporal(p.mesh);
                    proyectiles.splice(i, 1);
                }
            }
        }

        // 7. Actualizar Obstáculos y Meteoros 3D
        temporizadorMeteoro -= dt;
        if (temporizadorMeteoro <= 0 && estadoJuego.modalidad !== 'TutorialInteractivo' && !opcionesPartida.entrenamiento && !estadoJuego.enFaseJefe && !esClienteCooperativo()) {
            const rangoMet = cfgNivel.intervaloMeteoroBase || [4.8, 7.2];
            temporizadorMeteoro = rangoMet[0] + Math.random() * (rangoMet[1] - rangoMet[0]);
            desplegarMeteoro3D();
        }

        for (let i = meteoros3D.length - 1; i >= 0; i--) {
            const m = meteoros3D[i];
            m.z += m.vz * dt;
            m.x += m.vx * dt;
            m.mesh.position.set(m.x, 0, m.z);
            m.mesh.rotation.x += m.rotX * dt;
            m.mesh.rotation.y += m.rotY * dt;

            if (m.tiempoImpactoFlash > 0) {
                m.tiempoImpactoFlash -= dt;
                if (m.tiempoImpactoFlash <= 0) {
                    m.mesh.traverse(child => {
                        if (child.isMesh && child.material && child.material.emissiveIntensity !== undefined) {
                            child.material.emissiveIntensity = child.material.userData.emisivoBase || 0;
                        }
                    });
                }
            }

            m.tiempoRastro = (m.tiempoRastro || 0) + dt;
            if (m.tiempoRastro > 0.045) {
                m.tiempoRastro = 0;
                // Estela incandescente + humo de la roca en llamas (pool reutilizable)
                emitirParticula(false,
                    m.x + (Math.random() - 0.5) * m.radio * 0.45, (Math.random() - 0.5) * 0.35, m.z - m.radio * 0.8,
                    (Math.random() - 0.5) * 1.5, (Math.random() - 0.2) * 1.0, -m.vz * 0.16,
                    0.32 + Math.random() * 0.22, m.radio * (0.45 + Math.random() * 0.45), m.radio * 0.15,
                    Math.random() > 0.35 ? 0xff5722 : 0xffb300, 0.88, 0.5, 0);
                emitirParticula(true, m.x, 0.2, m.z - m.radio * 0.6, 0, 0.4, -m.vz * 0.35, 1.1, m.radio * 0.5, m.radio * 1.6, 0x4a3a33, 0.4, 0.6, -0.2);
            }

            const distJugador = Math.hypot(jugador.x - m.x, jugador.z - m.z);
            if (distJugador < m.radio + 1.25 && jugador.tiempoManiobra <= 0) {
                // Colisión con roca: daño masivo coherente (respeta escudo, invulnerabilidad y nave de reserva)
                // en lugar de la derrota instantánea anterior que ignoraba el Escudo Invencible
                sonarEfecto('explosion_grande');
                crearExplosion3D(m.x, m.z, 0xff3d00, 28);
                crearOndaExpansiva3D(m.x, m.z, 0xff1744, 25);
                const nx = (jugador.x - m.x) / Math.max(0.01, distJugador);
                const nz = (jugador.z - m.z) / Math.max(0.01, distJugador);
                jugador.vx += nx * 34;
                jugador.vz += nz * 34;
                retirarTemporal(m.mesh);
                meteoros3D.splice(i, 1);
                if (esClienteCooperativo()) consumidosCoop.add('M' + m.idCoop);
                if (estadoJuego.tiempoInvulnerable <= 0) {
                    agregarTrauma(1.0);
                    const danoRoca = Math.round(jugador.vidaMax * 0.55 + jugador.escudoMax * 0.5);
                    recibirDanoJugador(danoRoca, 'COLISION_METEORO');
                    if (estadoJuego.terminado) return;
                } else {
                    agregarTrauma(0.5);
                }
                continue;
            }

            if (m.z > 22 || Math.abs(m.x) > 28) {
                retirarTemporal(m.mesh);
                meteoros3D.splice(i, 1);
            }
        }

        // 7. Vuelo de Aliados Cooperativos y de Escuadrón (Red + IA)
        for (let rKey in remotosRed) {
            const al = remotosRed[rKey];
            if (!al || !al.mesh) continue;

            if (al.esAliado || rKey === 'aliado_coop') {
                if (rKey === 'aliado_coop' && !al.esRemotoNet) {
                    al.x = jugador.x + 3.8 + Math.sin(elapsed * 2.2) * 0.45;
                    al.z = jugador.z + Math.cos(elapsed * 1.8) * 0.35;
                    al.mesh.position.set(al.x, 0, al.z);
                    al.mesh.rotation.z = jugador.mesh ? jugador.mesh.rotation.z * 0.85 : 0;

                    al.cooldownDisparo -= dt;
                    if (al.cooldownDisparo <= 0 && enemigos.length > 0) {
                        al.cooldownDisparo = 0.32;
                        const laser = crearProyectilFirma(al.modeloId, al.color, { longitud: 1.8, ancho: .55 });
                        sonarDisparoFirma(al.modeloId, { volumen: .3, pan: .35 });
                        laser.position.set(al.x, 0.45, al.z - 1.2);
                        laser.rotation.y = Math.PI;
                        grupoMundoCombate.add(laser);
                        proyectiles.push({
                            mesh: laser,
                            color: al.color, modeloId: al.modeloId,
                            x: al.x,
                            z: al.z - 1.2,
                            prevX: al.x,
                            prevZ: al.z - 1.2,
                            vx: 0,
                            vz: -42,
                            radioColision: 0.20,
                            tiempoVida: 0,
                            tiempoVidaMax: 2.4,
                            activo: true,
                            esEnemigo: false,
                            dano: 10
                        });
                    }
                } else if (al.esRemotoNet) {
                    // Compañero sin señal: se da por perdido (antes quedaba "vivo" para siempre y, al caer
                    // tú, entrabas en modo espectador de una partida que no terminaba nunca)
                    if (al.ultimoPaquete && relojRed - al.ultimoPaquete > PVP.segundosSinSenal) {
                        grupoMundoCombate.remove(al.mesh);
                        delete remotosRed[rKey];
                        avisoCombate(`Se perdió la conexión con ${al.nombre}`, 'peligro');
                        comprobarDerrotaEquipo();
                        continue;
                    }
                    al.x += (al.xMeta - al.x) * Math.min(1.0, dt * 18.0);
                    al.z += (al.zMeta - al.z) * Math.min(1.0, dt * 18.0);
                    al.mesh.position.set(al.x, 0.0, al.z);
                    al.mesh.rotation.y = 0;
                    const rollTarget = Math.max(-0.45, Math.min(0.45, -(al.x - (al.prevX || al.x)) * 14.0));
                    if (!aplicarManiobraRemota(al, dt, rollTarget)) al.mesh.rotation.z += (rollTarget - al.mesh.rotation.z) * 8.0 * dt;
                    al.prevX = al.x;
                    al.prevZ = al.z;
                }
            }
        }

        // 8. Actualizar suministros recolectables 3D
        if (!esClienteCooperativo() && estadoJuego.modalidad && estadoJuego.modalidad.startsWith('Multijugador')) {
            temporizadorSuministroMulti -= dt;
            if (temporizadorSuministroMulti <= 0) {
                temporizadorSuministroMulti = 12.0 + Math.random() * 8.0;
                generarSuministro3D();
            }
        }

        for (let i = suministros.length - 1; i >= 0; i--) {
            const s = suministros[i];
            if (estadoJuego.modalidad !== 'TutorialInteractivo') {
                s.x += (s.vx || 0) * dt;
                s.z += (s.vz !== undefined ? s.vz : 4.5) * dt;
            }
            s.mesh.position.set(s.x, 0.2 + Math.sin(elapsed * 3.5 + i) * 0.12, s.z);
            s.mesh.rotation.y += dt * 3.2;

            if (Math.hypot(s.x - jugador.x, s.z - jugador.z) < 1.95) {
                if (esClienteCooperativo()) {
                    if (!s.ultimaSolicitud || estadoJuego.tiempoMision - s.ultimaSolicitud > 0.5) {
                        s.ultimaSolicitud = estadoJuego.tiempoMision;
                        enviarRed('solicitudCooperativaRed', { contenido: JSON.stringify({ accion: 'recoger', id: s.idCoop }) });
                    }
                    continue; // Esperar confirmación del anfitrión antes de consumir o premiar.
                } else aplicarSuministro(s.tipo);
                grupoMundoCombate.remove(s.mesh);
                suministros.splice(i, 1);
            } else if (s.z > 24 || s.z < -80 || Math.abs(s.x) > 32) {
                grupoMundoCombate.remove(s.mesh);
                suministros.splice(i, 1);
            }
        }

        // 9. Actualizar partículas y ondas expansivas 3D
        for (let i = ondasExpansivas3D.length - 1; i >= 0; i--) {
            const onda = ondasExpansivas3D[i];
            onda.vida -= dt;
            onda.escala += (onda.escalaMax - onda.escala) * 6 * dt;
            onda.mesh.scale.set(onda.escala, onda.escala, 1);
            onda.mesh.material.opacity = Math.max(0, onda.vida * 1.6);
            if (onda.vida <= 0) {
                grupoMundoCombate.remove(onda.mesh);
                liberarMallaTemporal(onda.mesh, true);
                ondasExpansivas3D.splice(i, 1);
            }
        }

        // 10. Proyectar y actualizar todas las barras de salud de enemigos en espacio de mundo
        actualizarBarrasSaludEnemigosDOM(dt);

        // 11. Verificar avance de oleada, Jefe Final o Victoria
        if (!esClienteCooperativo()) verificarProgresoMision(dt);
        enviarMundoCooperativo(dt);
    }

    // ========================================================================
    // SISTEMA DE DISPARO ENEMIGO CON TRAYECTORIAS NORMALIZADAS Y ORIENTACIÓN
    // ========================================================================
    function dispararEnemigo3D(en) {
        const cfgNivel = CONFIG_NIVELES_CAMPANA[estadoJuego.nivel] || CONFIG_NIVELES_CAMPANA[1];
        const multDano = cfgNivel.escalaDanoEnemigo || 1.0;

        if (en.esJefe) return; // Los jefes solo disparan mediante su encuentro anticipado.
        if (en.esRivalMultijugador) sonarDisparoFirma(en.modeloId, { volumen: .3 / (1 + Math.abs(en.z - jugador.z) / 25), pan: Math.max(-.8, Math.min(.8, en.x / 20)) });
        {
            if (en.modeloId === 'NAVE_ENEMIGO_PESADO') {
                // Crucero Blindado Gólem: Cañones pesados frontales o abanico triple dirigido (si es Élite)
                const velPesado = 21.5;
                if (en.esElite) {
                    [-1.25, 0, 1.25].forEach((cx, idx) => {
                        const posB = transformarOffsetBoquilla(en, cx, 1.6);
                        const spread = (idx - 1) * 0.14;
                        const vec = calcularVectorDisparoNormalizado(posB.x, posB.z, jugador.x, jugador.z, velPesado, spread);
                        crearDestelloBoquilla3D(posB.x, posB.z, 0xffb800);
                        crearProyectilEnemigo3D(posB.x, posB.z, vec.vx, vec.vz, Math.round(11 * multDano), 'haz_pesado');
                    });
                } else {
                    [-1.15, 1.15].forEach(cx => {
                        const posB = transformarOffsetBoquilla(en, cx, 1.55);
                        const vec = calcularVectorDisparoNormalizado(posB.x, posB.z, jugador.x, jugador.z, velPesado, 0);
                        crearDestelloBoquilla3D(posB.x, posB.z, 0xff0055);
                        crearProyectilEnemigo3D(posB.x, posB.z, vec.vx, vec.vz, Math.round(11 * multDano), 'laser_pesado');
                    });
                }
            } else if (en.modeloId === 'NAVE_ENEMIGO_LIGERO') {
                // Interceptor Halcón Carmesí: Disparo rápido de precisión normalizado hacia el avión del jugador
                const velLigero = 24.5;
                const posProa = transformarOffsetBoquilla(en, 0, 1.35);
                const vec = calcularVectorDisparoNormalizado(posProa.x, posProa.z, jugador.x, jugador.z, velLigero, 0);
                crearDestelloBoquilla3D(posProa.x, posProa.z, 0xff1744);
                crearProyectilEnemigo3D(posProa.x, posProa.z, vec.vx, vec.vz, Math.round(8 * multDano), 'laser_ligero');
            } else {
                // Caza Táctico Víbora: Ráfaga doble desde las alas orientadas hacia el corredor del jugador
                const velAtaque = 21.0;
                [-0.65, 0.65].forEach(ox => {
                    const posAla = transformarOffsetBoquilla(en, ox, 1.35);
                    const vec = calcularVectorDisparoNormalizado(posAla.x, posAla.z, jugador.x + ox * 0.8, jugador.z, velAtaque, 0);
                    crearDestelloBoquilla3D(posAla.x, posAla.z, en.esRivalMultijugador ? en.color : 0xff6d00);
                    crearProyectilEnemigo3D(posAla.x, posAla.z, vec.vx, vec.vz, Math.round(9 * multDano), 'laser_estandar', en.esRivalMultijugador ? en : null);
                });
            }
        }
    }

    function crearProyectilEnemigo3D(x, z, vx, vz, dano, tipo = 'laser', firmaPiloto = null) {
        const esOrbe = tipo === 'orbe_plasma';
        // Un único tono de amenaza por mapa; los tipos se distinguen por forma y tamaño
        const colorProy = firmaPiloto ? colorDisparoAmistoso(firmaPiloto.color) : colorAmenazaActual();
        const esPesado = tipo === 'haz_pesado' || tipo === 'laser_pesado';

        const mesh = firmaPiloto ? crearProyectilFirma(firmaPiloto.modeloId, colorProy, { longitud: 2.15, ancho: .65, amenaza: true }) : esOrbe
            ? crearMallaOrbePlasma(colorProy, 0.42)
            : crearMallaRayoPlasma(colorProy, tipo === 'haz_pesado' ? 2.4 : 1.75, esPesado ? 0.1 : 0.08, esPesado ? 0.27 : 0.24, true, true);

        mesh.position.set(x, 0.50, z);
        mesh.rotation.y = Math.atan2(vx, vz);
        grupoMundoCombate.add(mesh);

        proyectiles.push({
            idCoop: contadorEntidadCoop++, tipoCoop: tipo,
            mesh: mesh,
            color: colorProy, modeloId: firmaPiloto && firmaPiloto.modeloId,
            x: x,
            z: z,
            prevX: x,
            prevZ: z,
            vx: vx,
            vz: vz,
            radioColision: esOrbe ? 0.36 : 0.20,
            tiempoVida: 0,
            tiempoVidaMax: 4.8,
            activo: true,
            esEnemigo: true,
            dano: dano
        });
        return proyectiles[proyectiles.length - 1];
    }

    // Victoria por equipos: todos los rivales de la sala deben haber caído o abandonado
    function todosLosRivalesCaidos() {
        const esperados = estadoJuego.rivalesEsperados || [];
        return esperados.every(n => estadoJuego.rivalesCaidos.has(n));
    }

    // La primera conexión respeta la misma ventana de recuperación que los pilotos ya vistos.
    function comprobarRivalesAusentes() {
        if ((estadoJuego.tiempoMision || 0) < PVP.segundosSinSenal) return;
        (estadoJuego.rivalesEsperados || []).forEach(n => {
            if (estadoJuego.rivalesCaidos.has(n)) return;
            const visto = enemigos.some(e => e.nombre === n) || Object.keys(remotosRed).some(k => remotosRed[k].nombre === n);
            if (!visto) {
                estadoJuego.rivalesCaidos.add(n);
                estadoJuego.motivoFin = estadoJuego.motivoFin || 'ABANDONO_RIVAL';
                avisoCombate(`${n} no llegó a conectarse`, 'aviso');
            }
        });
        if (estadoJuego.rivalesAparecidos === false && (estadoJuego.rivalesEsperados || []).length > 0 && todosLosRivalesCaidos()) {
            estadoJuego.rivalesAparecidos = true;
        }
    }

    // Latido del piloto derribado: mantiene viva su conexión con el anfitrión (que daba por
    // desconectado a quien callaba 8 s) y repite el aviso de derribo por si el primero se perdió (UDP)
    function latidoEspectador(dt) {
        estadoJuego.tiempoLatidoEspectador = (estadoJuego.tiempoLatidoEspectador || 0) - dt;
        if (estadoJuego.tiempoLatidoEspectador > 0) return;
        estadoJuego.tiempoLatidoEspectador = 0.5;
        enviarRed('espectadorRed', { objetivo: estadoJuego.ultimoAtacante || '' });
    }

    // Impacto de otro piloto: daño reducido de PvP, sin modificador de dificultad (igual para ambos)
    function recibirDanoPiloto(dano, atacante) {
        if (estadoJuego.espectador || jugadorIntangible()) return;
        estadoJuego.ultimoAtacante = atacante || '';
        recibirDanoJugador(Math.max(1, Math.round((dano | 0) * PVP.factorDano)), null, true);
    }

    function hayAliadosVivos() {
        return Object.keys(remotosRed).some(k => { const r = remotosRed[k]; return r && !r.esRival && r.vida > 0; });
    }

    // Derribado con compañeros en el aire: se sigue la partida como espectador hasta el resultado
    function entrarModoEspectador() {
        estadoJuego.espectador = true;
        estadoJuego.derribadoEn = relojRed;
        jugador.vida = 0;
        jugador.escudo = 0;
        if (jugador.mesh) jugador.mesh.visible = false;
        sonarEfecto('explosion_grande');
        crearExplosion3D(jugador.x, jugador.z, 0xff3d00, 28);
        enviarRed('derribadoRed', { objetivo: estadoJuego.ultimoAtacante || '' });
        avisoCombate('Te derribaron · tu equipo sigue luchando', 'peligro', 4);
        actualizarHudDOM();
    }

    function comprobarDerrotaEquipo() {
        if (estadoJuego.espectador && !estadoJuego.terminado && !hayAliadosVivos()) finalizarMision(false);
    }

    // Tonel en curso para la red: dirección (-1 / 1) mientras dura, 0 si no
    function maniobraParaRed() {
        return jugador.tiempoManiobra > 0 ? (jugador.direccionManiobra < 0 ? -1 : 1) : 0;
    }

    // Tonel de un piloto remoto: mismo giro de 360° que el propio (dirección reflejada si es rival)
    function aplicarManiobraRemota(rem, dt, rollBase) {
        if (!(rem.tiempoManiobra > 0)) return false;
        rem.tiempoManiobra = Math.max(0, rem.tiempoManiobra - dt);
        const t = 1 - rem.tiempoManiobra / DURACION_MANIOBRA;
        const suave = t * t * (3 - 2 * t);
        rem.mesh.rotation.z = rollBase - rem.dirManiobra * suave * Math.PI * 2;
        return true;
    }

    function saludPorcentajeRed() {
        const total = jugador.vidaMax + jugador.escudoMax;
        return Math.max(0, Math.min(100, Math.round((Math.max(0, jugador.vida) + Math.max(0, jugador.escudo)) / Math.max(1, total) * 100)));
    }

    function recibirDanoJugador(dano, motivoDerrota = null, sinDificultad = false) {
        if (estadoJuego.espectador) return;
        jugador.tiempoSinDano = 0;
        if (opcionesPartida.expedicion && opcionesPartida.expedicion.ventaja === 'riesgo') dano *= 1.2;
        if (jugador.modeloId === 'NAVE_CONDOR_X' && jugador.escudo > 0) dano *= 0.9;
        const categoria = motivoDerrota === 'ARMA_JEFE' ? 'jefe' : (motivoDerrota === 'COLISION_METEORO' ? 'meteoro' : (motivoDerrota === 'COLISION_AERONAVE' ? 'colision' : 'laser'));
        metricasPartida.danioPorCategoria[categoria] = (metricasPartida.danioPorCategoria[categoria] || 0) + Math.round(dano);
        registrarEvento('danio', categoria, dano);
        estadoJuego.ultimaCausa = categoria === 'jefe' ? 'Arma especial del comandante' : (categoria === 'meteoro' ? 'Impacto de meteoro' : (categoria === 'colision' ? 'Colisión con aeronave' : (estadoJuego.ultimoAtacante ? `Fuego de ${estadoJuego.ultimoAtacante}` : 'Fuego enemigo')));
        if ((estadoJuego.tiempoMision || 0) - tiempoAvisoImpacto > 0.8) {
            avisoCombate(jugador.escudo > 0 ? 'Escudo absorbiendo · parte del impacto alcanza el casco' : '¡Casco expuesto! Busca reparación o haz un tonel', jugador.escudo > 0 ? 'info' : 'peligro', 1.4);
            tiempoAvisoImpacto = estadoJuego.tiempoMision || 0;
        }
        dano = Math.max(1, Math.round(dano * (sinDificultad ? 1 : modDificultad().dano)));
        estadoJuego.combo = 1;
        agregarTrauma(Math.min(0.6, 0.22 + dano / 120));
        estadoJuego.tiempoFlashDano = Math.min(1, 0.45 + dano / 60);
        sonarEfecto('dano_jugador');
        crearExplosion3D(jugador.x, jugador.z, 0xff3d57, 10);

        if (jugador.escudo > 0) {
            const absorbido = Math.min(jugador.escudo, Math.ceil(dano * 0.7));
            jugador.escudo -= absorbido;
            jugador.vida -= (dano - absorbido);
        } else {
            jugador.vida -= dano;
        }

        if (jugador.vida <= 0) {
            registrarCaidaPiloto(configMultijugador && configMultijugador.nombreLocal, estadoJuego.ultimoAtacante);
            if (estadoJuego.vidasReserva > 0) {
                estadoJuego.vidasReserva--;
                estadoJuego.usoReaparicion = true;
                jugador.vida = jugador.vidaMax;
                jugador.escudo = jugador.escudoMax;
                estadoJuego.duracionMaxInvulnerable = 3.0;
                estadoJuego.tiempoInvulnerable = 3.0;
                crearOndaExpansiva3D(jugador.x, jugador.z, 0x00e676, 16);
                if (window.InterfazJuego) {
                    window.InterfazJuego.mostrarToast('Nave de reserva desplegada');
                }
            } else if (esModoRed() && hayAliadosVivos()) {
                entrarModoEspectador();
            } else {
                jugador.vida = 0;
                sonarEfecto('explosion_grande');
                crearExplosion3D(jugador.x, jugador.z, 0xff3d00, 28);
                finalizarMision(false, motivoDerrota);
            }
        }
        actualizarHudDOM();
    }

    function aplicarSuministro(tipo) {
        if (estadoJuego.espectador) return;
        metricasPartida.suministrosRecogidos++; registrarEvento('suministro', tipo);
        if (estadoJuego.modalidad === 'TutorialInteractivo' && estadoJuego.pasoTutorial === 3) {
            estadoJuego.pasoTutorial = 4;
            estadoJuego.cargaPoder = 100;
        }

        if (tipo === 'vida') {
            sonarEfecto('item_vida');
            jugador.vida = Math.min(jugador.vidaMax, jugador.vida + 30);
            estadoJuego.tiempoEfectoReparacion = 1.1;
            estadoJuego.colorEfectoReparacion = 0x00e676;
            crearOndaExpansiva3D(jugador.x, jugador.z, 0x00e676, 9);
            if (window.InterfazJuego) window.InterfazJuego.mostrarToast('Reparación: +30 de casco');
        } else if (tipo === 'escudo') {
            sonarEfecto('item_escudo');
            jugador.escudo = Math.min(jugador.escudoMax, jugador.escudo + 25);
            estadoJuego.tiempoEfectoReparacion = 1.1;
            estadoJuego.colorEfectoReparacion = 0x00e5ff;
            crearOndaExpansiva3D(jugador.x, jugador.z, 0x00e5ff, 9);
            if (window.InterfazJuego) window.InterfazJuego.mostrarToast('Escudo: +25');
        } else if (tipo === 'energia') {
            sonarEfecto('poder_escudo');
            estadoJuego.cargaPoder = 100;
            estadoJuego.tiempoEfectoReparacion = 1.1;
            estadoJuego.colorEfectoReparacion = 0xd500f9;
            crearOndaExpansiva3D(jugador.x, jugador.z, 0xd500f9, 10);
            if (window.InterfazJuego) window.InterfazJuego.mostrarToast('Superpoder listo: pulsa Q');
        } else if (tipo === 'monedas') {
            sonarEfecto('item');
            estadoJuego.monedasPartida += 50;
            crearOndaExpansiva3D(jugador.x, jugador.z, 0xffd54f, 8);
            if (window.InterfazJuego) window.InterfazJuego.mostrarToast('+50 monedas');
        } else if (tipo === 'prisma') {
            sonarEspecial('rareza_captura');
            estadoJuego.cargaPoder = 100;
            estadoJuego.monedasPartida += 120;
            jugador.vida = Math.min(jugador.vidaMax, jugador.vida + 30);
            jugador.escudo = jugador.escudoMax;
            estadoJuego.tiempoEfectoReparacion = 1.4;
            estadoJuego.colorEfectoReparacion = 0xff4fd8;
            crearOndaExpansiva3D(jugador.x, jugador.z, 0xff4fd8, 14);
            avisoCombate('Núcleo Prismático: superpoder, escudo y +120 monedas', 'exito', 2.6);
        } else if (tipo === 'fuego') {
            sonarEfecto('item_fuego');
            estadoJuego.duracionMaxPoderActivo = 5.0;
            estadoJuego.tiempoPoderActivo = 5.0;
            crearOndaExpansiva3D(jugador.x, jugador.z, 0xffb800, 11);
            if (window.InterfazJuego) window.InterfazJuego.mostrarToast('Fuego triple activo durante 5 s');
        }

        actualizarHudDOM();
        actualizarChipsPotenciadoresDOM();
    }

    function verificarProgresoMision(dt = 0.016) {
        // Duelo: no hay victoria posible hasta que aparezca algún rival (humano o IA)
        const esDuelo = estadoJuego.modalidad === 'Multijugador_1v1' || estadoJuego.modalidad === 'Multijugador_2v2';
        if (esDuelo && !estadoJuego.rivalesAparecidos) {
            comprobarRivalesAusentes();
            return;
        }
        if (esDuelo) {
            comprobarRivalesAusentes();
            if (!todosLosRivalesCaidos()) return;
        }
        if (objetivoMision && objetivoMision.tipo === 'entrenamiento') return;
        if (enemigos.length === 0 && objetivoMision && objetivoMision.tipo !== 'as' && !objetivoMision.completo) {
            if (['escolta', 'supervivencia'].includes(objetivoMision.tipo) && objetivoMision.reloj > 3 && Math.floor(objetivoMision.reloj) % 7 === 0) desplegarOleadaEnemiga3D(estadoJuego.oleada, true);
            return;
        }
        if (enemigos.length > 0 || estadoJuego.refuerzosPendientes > 0) {
            estadoJuego.temporizadorTransicionOleada = CONFIG_MOTOR.TIEMPO_TRANSICION_OLEADA_SEG;
            return;
        }

        if (estadoJuego.modalidad === 'TutorialInteractivo') {
            if (estadoJuego.pasoTutorial >= 5) {
                finalizarMision(true);
            }
            return;
        }

        if (estadoJuego.modalidad === 'CampanaCasual' || estadoJuego.modalidad === 'BatallaLibre' || estadoJuego.modalidad === 'Multijugador_Cooperativo') {
            if (estadoJuego.oleada < estadoJuego.totalOleadas || (!estadoJuego.enFaseJefe && estadoJuego.modalidad === 'CampanaCasual')) {
                if (estadoJuego.temporizadorTransicionOleada > 0) {
                    estadoJuego.temporizadorTransicionOleada -= dt;
                    return;
                }
                estadoJuego.temporizadorTransicionOleada = CONFIG_MOTOR.TIEMPO_TRANSICION_OLEADA_SEG;

                if (estadoJuego.oleada < estadoJuego.totalOleadas) {
                    desplegarOleadaEnemiga3D(estadoJuego.oleada + 1, false);
                    return;
                } else if (!estadoJuego.enFaseJefe && estadoJuego.modalidad === 'CampanaCasual') {
                    desplegarJefeFinal3D();
                    return;
                }
            }
        }

        // Breve pausa cinemática antes del informe de victoria (deja ver la explosión final)
        if (estadoJuego.temporizadorCierreVictoria == null) {
            estadoJuego.temporizadorCierreVictoria = 1.6;
            // Sector asegurado: los proyectiles hostiles restantes se desintegran (sin derrotas injustas tras ganar)
            for (let i = proyectiles.length - 1; i >= 0; i--) {
                if (!proyectiles[i].esEnemigo) continue;
                emitirParticula(false, proyectiles[i].x, 0.5, proyectiles[i].z, 0, 0, 0, 0.2, 0.6, 0.1, 0xff5252, 0.8, 0, 0);
                retirarTemporal(proyectiles[i].mesh);
                proyectiles.splice(i, 1);
            }
            meteoros3D.forEach(m => grupoMundoCombate.remove(m.mesh));
            meteoros3D = [];
            return;
        }
        estadoJuego.temporizadorCierreVictoria -= dt;
        if (estadoJuego.temporizadorCierreVictoria > 0) return;
        finalizarMision(true);
    }

    function finalizarMision(victoria, motivoDerrota = null) {
        if (estadoJuego.terminado) return;
        if (esCooperativo() && !esClienteCooperativo()) {
            // Un cierre por destinatario evita enviar ledgers de otros pilotos y mantiene el paquete acotado.
            Object.keys(configMultijugador.pilotos || {}).forEach(piloto => emitirCooperativo({ kind: 'fin', piloto, victoria, motivo: motivoDerrota, premios: premiosCoop, entregas: entregasCoop[piloto] || [] }));
        }
        if (!victoria && esModoRed() && !estadoJuego.espectador) enviarRed('derribadoRed', { objetivo: estadoJuego.ultimoAtacante || '' });
        enemigos.filter(e => e.esJefe).forEach(limpiarAmenazasJefe);
        estadoJuego.terminado = true;
        estadoJuego.enCurso = false;
        limpiarBarrasSaludEnemigosDOM();
        actualizarChipsPotenciadoresDOM();

        let estrellas = 0;
        if (victoria) {
            estrellas = 1;
            if (jugador.vida >= jugador.vidaMax * 0.5) estrellas++;
            if (!estadoJuego.usoReaparicion && estadoJuego.comboMax >= 3) estrellas++;
        }

        if (window.InterfazJuego && window.InterfazJuego.alTerminarPartida) {
            window.InterfazJuego.alTerminarPartida({
                modalidad: estadoJuego.modalidad,
                tabla: clasificacionPilotos(victoria),
                nivelCampana: estadoJuego.nivel,
                victoria: victoria,
                motivoDerrota: motivoDerrota,
                bajas: estadoJuego.bajas,
                jefeDerrotado: victoria && estadoJuego.enFaseJefe,
                disparos: estadoJuego.disparos,
                impactos: estadoJuego.impactos,
                comboMax: estadoJuego.comboMax,
                puntaje: estadoJuego.puntos,
                estrellas: estrellas,
                monedasExtra: estadoJuego.monedasPartida,
                tiempoMisionSegundos: Math.round(estadoJuego.tiempoMision || 0),
                motivoFin: estadoJuego.motivoFin,
                atacante: estadoJuego.ultimoAtacante || '',
                fueEspectador: !!estadoJuego.espectador,
                rarezas: rarezasPartida.slice(),
                cargasMaximas,
                practicaAvion: !!(opcionesPartida.practicaAvion || opcionesPartida.entrenamiento), prologo: !!opcionesPartida.prologo,
                expedicion: opcionesPartida.expedicion || null, objetivo: objetivoMision ? { tipo: objetivoMision.tipo, completo: objetivoMision.completo, progreso: objetivoMision.progreso, total: objetivoMision.total } : null,
                metricas: metricasPartida, eventos: eventosPartida.slice(), causa: estadoJuego.ultimaCausa || motivoDerrota
            });
        }
    }

    function formatearTiempoMMSS(segundosTotales) {
        const seg = Math.max(0, Math.floor(segundosTotales || 0));
        const m = Math.floor(seg / 60);
        const s = seg % 60;
        return `${m < 10 ? '0' + m : m}:${s < 10 ? '0' + s : s}`;
    }

    // ========================================================================
    // SINCRONIZACIÓN DEL HUD Y ENTRADA DE USUARIO
    // ========================================================================
    function actualizarHudDOM() {
        const elVida = document.getElementById('hud-fill-vida');
        const elTxtVida = document.getElementById('hud-txt-vida');
        const elEscudo = document.getElementById('hud-fill-escudo');
        const elTxtEscudo = document.getElementById('hud-txt-escudo');
        const elVidasExtra = document.getElementById('hud-txt-vidas-extra');
        const elPuntos = document.getElementById('hud-txt-puntos');
        const elCombo = document.getElementById('hud-txt-combo');
        const elMonedas = document.getElementById('hud-txt-monedas');
        const elMision = document.getElementById('hud-badge-mision');
        const elPoderFill = document.getElementById('hud-fill-poder');
        const elPoderTxt = document.getElementById('hud-txt-poder');
        const elCajaJefe = document.getElementById('hud-caja-jefe');
        const elJefeNombre = document.getElementById('hud-nombre-jefe');
        const elJefeFill = document.getElementById('hud-fill-jefe');
        const elBannerTut = document.getElementById('hud-banner-tutorial');

        if (!elVida) return;

        const pctVida = Math.max(0, Math.min(100, Math.round((jugador.vida / jugador.vidaMax) * 100)));
        const pctEsc = Math.max(0, Math.min(100, Math.round((jugador.escudo / jugador.escudoMax) * 100)));
        elVida.style.width = pctVida + '%';
        elTxtVida.textContent = pctVida + '%';
        elEscudo.style.width = pctEsc + '%';
        elTxtEscudo.textContent = pctEsc + '%';
        elVidasExtra.textContent = estadoJuego.vidasReserva > 0 ? `Nave de reserva: ${estadoJuego.vidasReserva}` : 'Sin nave de reserva';

        elPuntos.textContent = estadoJuego.puntos.toLocaleString();
        elCombo.textContent = 'x' + estadoJuego.combo;
        elMonedas.textContent = `+${estadoJuego.monedasPartida}`;

        elPoderFill.style.width = Math.round(estadoJuego.cargaPoder) + '%';
        const poderListo = estadoJuego.cargaPoder >= 100;
        elPoderTxt.textContent = poderListo ? (PC && PC.esCargable(poderEquipadoActual()) ? 'Listo · mantén para cargar' : 'Superpoder listo') : `Superpoder ${Math.round(estadoJuego.cargaPoder)}%`;
        const elCajaPoder = document.getElementById('hud-caja-superpoder');
        if (elCajaPoder) elCajaPoder.classList.toggle('listo', poderListo);

        const txtReloj = formatearTiempoMMSS(estadoJuego.tiempoMision);

        if (opcionesPartida.prologo) elMision.textContent = 'Alerta sobre Titicaca';
        if (estadoJuego.modalidad === 'TutorialInteractivo') {
            elMision.textContent = `${opcionesPartida.prologo ? 'Alerta sobre Titicaca' : 'Tutorial'} · paso ${estadoJuego.pasoTutorial} de 5`;
            elBannerTut.classList.remove('oculta');
            const mensajesTut = {
                1: 'Pilota con W A S D o las flechas.',
                2: 'Dispara con Espacio o clic izquierdo (5 veces).',
                3: 'Vuela hacia el cristal brillante para recoger el suministro.',
                4: (PC && PC.esCargable(poderEquipadoActual())) ? 'Tu superpoder está listo: MANTÉN Q para cargarlo y suéltalo para lanzarlo.' : 'Tu superpoder está cargado: actívalo con Q o clic derecho.',
                5: 'Derriba las naves de prueba. Consejo: Shift hace un tonel que esquiva los disparos.'
            };
            elBannerTut.textContent = (opcionesPartida.prologo ? (estadoJuego.pasoTutorial % 2 ? 'Torre Killa: ' : 'Ala Inti: ') : '') + (mensajesTut[estadoJuego.pasoTutorial] || '');
        } else if (estadoJuego.modalidad === 'Multijugador_1v1' || estadoJuego.modalidad === 'Multijugador_2v2') {
            elBannerTut.classList.add('oculta');
            elMision.textContent = `${estadoJuego.modalidad === 'Multijugador_2v2' ? '2 vs 2' : 'Duelo'} · ${txtReloj}`;
        } else if (estadoJuego.modalidad === 'Multijugador_Cooperativo') {
            elBannerTut.classList.add('oculta');
            elMision.textContent = `Cooperativo · oleada ${estadoJuego.oleada}/${estadoJuego.totalOleadas} · ${txtReloj}`;
        } else {
            elBannerTut.classList.add('oculta');
            if (estadoJuego.enFaseJefe) {
                elMision.textContent = `${estadoJuego.modalidad === 'BatallaLibre' ? 'Batalla libre' : 'Misión ' + estadoJuego.nivel} · jefe final, fase ${estadoJuego.faseJefeActual} · ${txtReloj}`;
            } else {
                elMision.textContent = `${estadoJuego.modalidad === 'BatallaLibre' ? 'Batalla libre' : 'Misión ' + estadoJuego.nivel} · oleada ${estadoJuego.oleada}/${estadoJuego.totalOleadas} · ${txtReloj}`;
            }
        }

        if (objetivoMision && !estadoJuego.enFaseJefe) {
            elBannerTut.classList.remove('oculta'); elBannerTut.textContent = textoObjetivoMision();
        }
        const jefe = enemigos.find(e => e.esJefe || e.esRivalMultijugador);
        const patronJefe = document.getElementById('hud-patron-jefe');
        if (patronJefe) patronJefe.textContent = jefe && jefe.jefe ? window.JefesCondor.mensaje(jefe.jefe) : '';
        if (jefe) {
            elCajaJefe.classList.remove('oculta');
            const icoJefe = window.IconosJuego ? window.IconosJuego.obtener(jefe.esRivalMultijugador ? 'multijugador' : 'jefe') : '';
            elJefeNombre.innerHTML = `${icoJefe} ${jefe.nombre}`;
            elJefeFill.style.width = Math.max(0, Math.min(100, (jefe.vida / jefe.vidaMax) * 100)) + '%';
        } else {
            elCajaJefe.classList.add('oculta');
        }
    }

    function configurarEventosEntrada() {
        window.addEventListener('keydown', e => {
            if (e.target && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))) return;
            const acciones = window.EntradaJuego ? window.EntradaJuego.teclado(e.code, true) : [];
            if (!e.repeat && acciones.some(a => !['pausa','marcador'].includes(a))) registrarEntradaRendimiento();
            if (!window.EntradaJuego) teclas[e.code] = true;
            if (modoEscena === 'ARENA') {
                // Mundo 3D: Q/E son alabeo (continuo), F tonel, R superpoder, Tab marcador, Esc menú
                if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
                if (e.repeat) return;
                if (window.EntradaJuego && window.Arena3D.alPulsarAccion) acciones.forEach(a => window.Arena3D.alPulsarAccion(a, true));
                else window.Arena3D.alPulsarTecla(e.code, true);
                return;
            }
            if (e.repeat) return;
            if (acciones.includes('ping')) enviarSenalTactica('marcar');
            if (acciones.includes('ayuda')) enviarSenalTactica('ayuda');
            if (acciones.includes('retirada')) enviarSenalTactica('retirada');
            if (acciones.includes('rescatar')) solicitarRescateCompanero();
            if (window.EntradaJuego ? acciones.includes('poder') : (e.code === 'KeyQ' || e.code === 'KeyE')) {
                activarSuperpoderJugador();
            } else if (window.EntradaJuego ? acciones.includes('tonel') : (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyF')) {
                ejecutarManiobraEvasiva();
            } else if (window.EntradaJuego ? acciones.includes('pausa') : (e.code === 'KeyP' || e.code === 'Escape')) {
                if (modoEscena === 'COMBATE' && !estadoJuego.terminado) {
                    alternarPausa();
                }
            }
            // Evitar que Espacio/flechas desplacen la página o activen botones enfocados durante el combate
            if (modoEscena === 'COMBATE' && estadoJuego.enCurso && ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
                e.preventDefault();
            }
        });

        window.addEventListener('keyup', e => {
            const acciones = window.EntradaJuego ? window.EntradaJuego.teclado(e.code, false) : [];
            if (acciones.some(a => !['pausa','marcador'].includes(a))) registrarEntradaRendimiento();
            if (!window.EntradaJuego) teclas[e.code] = false;
            if (modoEscena === 'ARENA') { if (window.EntradaJuego && window.Arena3D.alPulsarAccion) acciones.forEach(a => window.Arena3D.alPulsarAccion(a, false)); else window.Arena3D.alPulsarTecla(e.code, false); return; }
            if (window.EntradaJuego ? acciones.includes('poder') : (e.code === 'KeyQ' || e.code === 'KeyE')) soltarSuperpoderJugador();
        });

        // Pausa automática al perder el foco (Alt+Tab, minimizar): estándar de juegos comerciales
        const pausarPorFoco = () => {
            audioFueraDeFoco = true;
            sonidoCondor?.pausar();
            if (medidorRendimiento) medidorRendimiento.interrumpir();
            detenerAudioEfectos();
            actualizarMotorAudio(false, 0, false);
            if (window.EntradaJuego) window.EntradaJuego.limpiar(); else Object.keys(teclas).forEach(k => { teclas[k] = false; });
            ratonDisparando = false;
            // Una carga a medias se lanza al perder el foco (no queda "pegada")
            if (modoEscena === 'ARENA') window.Arena3D.alPulsarAccion('poder', false); else soltarSuperpoderJugador();
            // En red no se abre el menú solo: la partida es compartida y el avión quedaría bloqueado
            if (modoEscena === 'COMBATE' && estadoJuego.enCurso && !estadoJuego.pausado && !estadoJuego.terminado && !esModoRed()) {
                alternarPausa();
            }
        };
        window.addEventListener('blur', pausarPorFoco);
        window.addEventListener('focus', () => { audioFueraDeFoco = false; sonidoCondor?.continuar(); sonidoCondor?.configurar(volumenEfectos,audioSilenciado); });
        document.addEventListener('visibilitychange', () => { if (document.hidden) pausarPorFoco(); });

        window.addEventListener('mousemove', e => {
            if (usarRatonVuelo && e.target && e.target.tagName === 'CANVAS') registrarEntradaRendimiento();
            const pos = { x: (e.clientX / window.innerWidth) * 2 - 1, y: (e.clientY / window.innerHeight) * 2 - 1 };
            const entrada = window.EntradaJuego ? window.EntradaJuego.raton(pos.x, pos.y) : pos;
            ratonX = entrada.x; ratonY = entrada.y;
        });

        window.addEventListener('mousedown', e => {
            if (e.target && e.target.tagName === 'CANVAS' && (e.button === 0 || e.button === 2)) registrarEntradaRendimiento();
            if (modoEscena === 'ARENA') {
                if (e.target && e.target.tagName === 'CANVAS') {
                    if (e.button === 0) ratonDisparando = true;
                    if (e.button === 2) window.Arena3D.activarSuperpoder();
                }
                return;
            }
            if (modoEscena !== 'COMBATE' || estadoJuego.pausado || estadoJuego.terminado) return;
            if (e.target && e.target.tagName === 'CANVAS') {
                if (e.button === 0) ratonDisparando = true;
                if (e.button === 2) activarSuperpoderJugador();
            }
        });

        window.addEventListener('mouseup', e => {
            ratonDisparando = false;
            if (e.button === 2) {
                if (modoEscena === 'ARENA') window.Arena3D.alPulsarAccion('poder', false);
                else soltarSuperpoderJugador();
            }
        });

        window.addEventListener('contextmenu', e => e.preventDefault());
    }

    const mandoPrevioArena = { poder: false, maniobra: false, pausa: false, tabla: false };
    function procesarBotonesMandoArena() {
        if (!mando.conectado) return;
        if (mando.poderArena && !mandoPrevioArena.poder) window.Arena3D.activarSuperpoder();
        if (!mando.poderArena && mandoPrevioArena.poder) window.Arena3D.alPulsarAccion('poder', false);
        if (mando.maniobraArena && !mandoPrevioArena.maniobra) window.Arena3D.tonel();
        if (mando.pausa && !mandoPrevioArena.pausa) window.Arena3D.alternarMenu();
        const vista = !!(window.EntradaJuego && window.EntradaJuego.boton('camara'));
        if (vista && !mandoPrevioArena.camara) window.Arena3D.alPulsarAccion('camara', true);
        mandoPrevioArena.camara = vista;
        mandoPrevioArena.poder = mando.poderArena;
        mandoPrevioArena.maniobra = mando.maniobraArena;
        mandoPrevioArena.pausa = mando.pausa;
    }

    // Botones del mando con detección de flanco (una acción por pulsación)
    function procesarBotonesMando() {
        if (!mando.conectado) {
            mandoPrevio.poder = mandoPrevio.maniobra = mandoPrevio.pausa = false;
            return;
        }
        if (window.EntradaJuego) ['ping', 'ayuda', 'retirada', 'rescatar'].forEach(accion => {
            const activa = window.EntradaJuego.boton(accion);
            if (activa && !mandoPrevio[accion]) {
                if (accion === 'rescatar') solicitarRescateCompanero();
                else enviarSenalTactica(accion === 'ping' ? 'marcar' : accion);
            }
            mandoPrevio[accion] = activa;
        });
        if (mando.poder && !mandoPrevio.poder) activarSuperpoderJugador();
        if (!mando.poder && mandoPrevio.poder) soltarSuperpoderJugador();
        if (mando.maniobra && !mandoPrevio.maniobra) ejecutarManiobraEvasiva();
        if (mando.pausa && !mandoPrevio.pausa && !estadoJuego.terminado) alternarPausa();
        mandoPrevio.poder = mando.poder;
        mandoPrevio.maniobra = mando.maniobra;
        mandoPrevio.pausa = mando.pausa;
    }

    function alternarPausa() {
        if (modoEscena === 'ARENA') {
            window.Arena3D.alternarMenu();
            return;
        }
        if (esModoRed() && modoEscena === 'COMBATE') {
            // La partida es compartida: el menú se abre sin detener la simulación
            if (estadoJuego.terminado) return;
            estadoJuego.menuRed = !estadoJuego.menuRed;
            if (window.EntradaJuego) window.EntradaJuego.limpiar(); else Object.keys(teclas).forEach(k => { teclas[k] = false; });
            if (window.InterfazJuego && window.InterfazJuego.mostrarOverlayPausa) {
                window.InterfazJuego.mostrarOverlayPausa(estadoJuego.menuRed, false, true);
            }
            return;
        }
        estadoJuego.pausado = !estadoJuego.pausado;
        if (estadoJuego.pausado) detenerAudioEfectos();
        if (window.InterfazJuego && window.InterfazJuego.mostrarOverlayPausa) {
            window.InterfazJuego.mostrarOverlayPausa(estadoJuego.pausado, estadoJuego.checkpointJefe);
        }
    }

    function enviarRed(accion, datos) {
        if (window.InterfazJuego && window.InterfazJuego.enviarAccionRed) window.InterfazJuego.enviarAccionRed(accion, datos);
    }

    function actualizarAcabadoPilotoRemoto(rem, nave, color, personalizacion) {
        const acabado = normalizarPersonalizacion(personalizacion);
        const firma = JSON.stringify([nave, color, acabado]);
        if (rem.firmaAcabado === firma) return;
        const anterior = rem.mesh;
        const nuevo = crearAeronaveDePiloto(nave, color, rem.esRival, acabado);
        nuevo.position.copy(anterior.position); nuevo.quaternion.copy(anterior.quaternion);
        nuevo.visible = anterior.visible;
        if (anterior.parent) anterior.parent.add(nuevo);
        rem.mesh = nuevo; rem.modeloId = nave; rem.color = color;
        rem.personalizacion = acabado; rem.firmaAcabado = firma;
        retirarTemporal(anterior);
    }

    function sincronizarRed(paquetes, modalidad) {
        if (modoEscena === 'ARENA') {
            if (paquetes && paquetes.length) window.Arena3D.sincronizarRed(paquetes);
            return;
        }
        if (!paquetes || !paquetes.length || !estadoJuego.enCurso) return;
        const nombreLocal = (window.InterfazJuego && window.InterfazJuego.obtenerNombrePiloto) ? window.InterfazJuego.obtenerNombrePiloto() : '';
        const modActual = modalidad || estadoJuego.modalidad || 'Multijugador_1v1';
        const esCooperativo = modActual === 'Multijugador_Cooperativo';
        const equipoLocal = (configMultijugador && configMultijugador.equipoLocal) || 1;
        const pilotos = configMultijugador ? (configMultijugador.pilotos || (configMultijugador.pilotos = {})) : {};

        for (let i = 0; i < paquetes.length; i++) {
            const p = paquetes[i];
            if (!p || !p.id || p.piloto === nombreLocal) continue;

            if (p.tipo === 'APPEARANCE') {
                if (!PERFILES_VUELO[p.nave] || !Number.isInteger(p.color) || typeof p.contenido !== 'string' || p.contenido.length > 512) continue;
                try {
                    const personalizacion = normalizarPersonalizacion(JSON.parse(p.contenido));
                    const anterior = Object.prototype.hasOwnProperty.call(pilotos, p.piloto) ? pilotos[p.piloto] : {};
                    const color = p.color & 0xffffff;
                    Object.defineProperty(pilotos, p.piloto, { value: { ...anterior, nave: p.nave, color, personalizacion }, writable: true, configurable: true, enumerable: true });
                    if (remotosRed[p.id]) actualizarAcabadoPilotoRemoto(remotosRed[p.id], p.nave, color, personalizacion);
                } catch (_) { /* Un acabado inválido no interrumpe la partida. */ }
                continue;
            }

            if (p.tipo === 'TACTICAL') {
                if (p.equipo && p.equipo !== ((configMultijugador && configMultijugador.equipoLocal) || 1)) continue;
                try { const d = JSON.parse(p.contenido); if (['marcar', 'ayuda', 'retirada'].includes(d.tipo)) {
                    avisoCombate(`${p.piloto}: ${d.tipo === 'marcar' ? 'objetivo señalado' : (d.tipo === 'ayuda' ? 'solicita ayuda' : 'retirada')}`, d.tipo === 'ayuda' ? 'aviso' : 'info');
                    const mesh = crearBalizaObjetivo(Math.max(-20, Math.min(20, d.x || 0)), Math.max(-70, Math.min(10, d.z || 0)), d.tipo === 'ayuda' ? 0xffab40 : 0x69f0ae);
                    senalesTacticas.push({ mesh, vida: 5 });
                } } catch (_) {} continue;
            }
            if (p.tipo === 'REVIVEREQ') {
                if (!esClienteCooperativo()) try { iniciarCanalRescate(p.piloto, JSON.parse(p.contenido).objetivo); } catch (_) {}
                continue;
            }
            if (p.tipo === 'REVIVE') {
                if (p.esHost) try { aplicarRescate(JSON.parse(p.contenido).objetivo); } catch (_) {}
                continue;
            }
            if (p.tipo === 'RESUMED') { tiempoSnapshotCoop = 0; enviarMundoCooperativo(); continue; }
            if (p.tipo === 'COOP') { recibirMundoCooperativo(p); continue; }
            if (p.tipo === 'COOPREQ' && esCooperativo && !esClienteCooperativo()) {
                let req; try { req = JSON.parse(p.contenido || p.objetivo || ''); } catch (_) { continue; }
                const remoto = Object.values(remotosRed).find(r => r.nombre === p.piloto && r.vida > 0);
                if (!remoto) continue;
                if (req.accion === 'recoger') {
                    const item = suministros.find(s => s.idCoop === req.id);
                    if (item && Math.hypot(item.x - remoto.x, item.z - remoto.z) < 4) {
                        retirarTemporal(item.mesh); suministros.splice(suministros.indexOf(item), 1);
                        (entregasCoop[p.piloto] || (entregasCoop[p.piloto] = [])).push({ tipo: item.tipo, id: item.idCoop });
                        emitirCooperativo({ kind: 'suministro', piloto: p.piloto, tipo: item.tipo, id: item.idCoop });
                    }
                } else if (req.accion === 'impactoJefe') {
                    const jefe = enemigos.find(e => e.esJefe && e.id === req.id);
                    if (jefe && Number.isFinite(req.dano) && relojRed - (remoto.ultimoPaquete || 0) < 2 && jefe.z < remoto.z - 2) {
                        const segundo = Math.floor(estadoJuego.tiempoMision);
                        if (!remoto.presupuestoJefe || remoto.presupuestoJefe.segundo !== segundo) remoto.presupuestoJefe = { segundo, restante: 2500, peticiones: 0 };
                        const presupuesto = remoto.presupuestoJefe;
                        const dano = Math.max(0, Math.min(500, req.dano));
                        if (presupuesto.restante >= dano && presupuesto.peticiones < 100) {
                            presupuesto.restante -= dano; presupuesto.peticiones++;
                            const impacto = Number.isFinite(req.x) && Math.abs(req.x - jefe.x) <= familiaJefe(jefe).radioX + .25 ? { x: req.x, z: jefe.z } : null;
                            danarEnemigo(jefe, dano, impacto);
                        }
                    }
                } else if (req.accion === 'poder' && req.id === 'PODER_EMP') {
                    estadoJuego.tiempoEnemigosParalizados = 4;
                    proyectiles.filter(p => p.esEnemigo).forEach(p => { p.activo = false; });
                } else if (req.accion === 'meteoro') {
                    const met = meteoros3D.find(m => m.idCoop === req.id);
                    if (met && Number.isFinite(req.dano)) danarMeteoro(met, Math.max(0, Math.min(250, req.dano)));
                }
                continue;
            }
            // Impactos dirigidos a mí o a un enemigo compartido (cooperativo)
            if (p.tipo === 'HIT') {
                if (p.objetivo === nombreLocal) {
                    recibirDanoPiloto(p.dano, p.piloto);
                } else if (esCooperativo && !esClienteCooperativo() && p.objetivo && p.objetivo[0] === 'E') {
                    const en = enemigos.find(e => 'E' + e.id === p.objetivo);
                    if (en) { if (en.esJefe) danarEnemigo(en, Math.min(500, Math.max(0, p.dano | 0))); else en.vida -= Math.max(0, p.dano | 0); en.ultimoDanoLocal = false; en.tiempoImpactoReciente = 0.16; }
                }
                continue;
            }
            if (p.tipo === 'KILL') {
                const en = !esCooperativo && enemigos.find(e => 'E' + e.id === p.objetivo);
                if (en && en.vida > 0) { en.vida = 0; en.derribadoPorCompanero = true; }
                continue;
            }
            if (p.tipo === 'LOBBY' || p.tipo === 'READY' || p.tipo === 'UNREADY' || p.tipo === 'JOIN' || p.tipo === 'START' || p.tipo === 'REMATCH' || p.tipo === 'NOREMATCH') continue;

            const datosPiloto = Object.prototype.hasOwnProperty.call(pilotos, p.piloto) ? pilotos[p.piloto] : {};
            const equipoRemoto = p.equipo || datosPiloto.equipo || 2;
            const esRival = !esCooperativo && equipoRemoto !== equipoLocal;
            // Los rivales se reflejan: cada jugador ve su propio avión abajo y al rival de frente
            const posX = esRival ? -p.x : p.x;
            const posZ = esRival ? (-p.z - 26.0) : p.z;

            let rem = remotosRed[p.id];
            // Latido nativo (ventana minimizada o juego atascado): sigue conectado, no ha abandonado
            if (p.tipo === 'ALIVE') { if (rem) rem.ultimoPaquete = relojRed || 0.001; continue; }
            // Latido de un piloto derribado: si aún lo vemos en el aire, su aviso de derribo se perdió
            if (p.tipo === 'SPEC') {
                if (!rem || !(rem.vida > 0)) continue;
                p.tipo = 'DOWN';
            }
            if (p.tipo === 'SCORE' || p.tipo === 'END') continue;
            if (p.tipo === 'DISCONNECT' || p.tipo === 'DOWN') {
                registrarCaidaPiloto(p.piloto, p.tipo === 'DOWN' ? p.objetivo : '');
                if (!rem && p.piloto && (estadoJuego.rivalesEsperados || []).includes(p.piloto)) {
                    // Rival que cayó o salió antes de que llegara su primer paquete de vuelo
                    estadoJuego.rivalesCaidos.add(p.piloto);
                    if (p.tipo === 'DISCONNECT') estadoJuego.motivoFin = 'ABANDONO_RIVAL';
                    if (!estadoJuego.rivalesAparecidos && todosLosRivalesCaidos()) estadoJuego.rivalesAparecidos = true;
                }
                if (rem && rem.vida > 0) {
                    const abandono = p.tipo === 'DISCONNECT';
                    rem.vida = 0;
                    if (rem.esRival) {
                        // Solo el dueño del avión confirma su derribo (DOWN): aquí se aplica
                        if (abandono) {
                            estadoJuego.motivoFin = 'ABANDONO_RIVAL';
                            rem.derribadoPorCompanero = true;
                            avisoCombate(`${rem.nombre} abandonó la partida`, 'aviso');
                        } else if (p.objetivo === nombreLocal) {
                            avisoCombate(`¡Derribaste a ${rem.nombre}!`, 'exito');
                        } else {
                            rem.derribadoPorCompanero = true;
                            avisoCombate(`${p.objetivo || 'Tu equipo'} derribó a ${rem.nombre}`, 'exito');
                        }
                    } else {
                        crearExplosion3D(rem.x, rem.z, 0xff9100, 18);
                        grupoMundoCombate.remove(rem.mesh);
                        if (!abandono && esCooperativo) { rem.derribadoEn = relojRed; rem.mesh.visible = false; }
                        else { retirarTemporal(rem.mesh); delete remotosRed[p.id]; }
                        avisoCombate(abandono ? `${rem.nombre} se desconectó` : (esCooperativo ? `${rem.nombre} derribado · acércate y pulsa ${window.EntradaJuego ? window.EntradaJuego.etiqueta('rescatar') : 'V'} · rescate 3 s` : `${rem.nombre} fue derribado`), 'peligro', 5);
                        comprobarDerrotaEquipo();
                    }
                }
                continue;
            }

            if (!rem) {
                const nave = PERFILES_VUELO[p.nave] ? p.nave : (datosPiloto.nave || 'NAVE_CONDOR_X');
                const color = colorDisparoAmistoso(p.color ?? datosPiloto.color);
                const personalizacion = normalizarPersonalizacion(datosPiloto.personalizacion);
                const mesh = crearAeronaveDePiloto(nave, color, esRival, personalizacion);
                mesh.position.set(posX, esRival ? 0.4 : 0.0, posZ);
                grupoMundoCombate.add(mesh);
                rem = {
                    id: 'piloto:' + p.id,
                    idRed: p.id,
                    nombre: p.piloto || (esRival ? 'Rival' : 'Aliado'),
                    mesh,
                    modeloId: nave,
                    color, personalizacion, firmaAcabado: JSON.stringify([nave, color, personalizacion]),
                    x: posX, z: posZ, prevX: posX, prevZ: posZ, xMeta: posX, zMeta: posZ,
                    yaw: 0,
                    vida: p.vida || 100,
                    vidaMax: 100,
                    vidaVisualLag: p.vida || 100,
                    esRival,
                    esRemotoNet: true,
                    esRivalMultijugador: esRival,
                    esJefe: false,
                    esAliado: !esRival,
                    cooldown: 0
                };
                remotosRed[p.id] = rem;
                if (esRival) {
                    enemigos.push(rem);
                    estadoJuego.rivalesAparecidos = true;
                }
            } else {
                rem.xMeta = posX;
                rem.zMeta = posZ;
                // La salud llega en % del total; nunca baja a 0 aquí (solo DOWN derriba)
                if (typeof p.vida === 'number' && rem.vida > 0) rem.vida = Math.max(1, Math.min(100, p.vida));
            }
            rem.ultimoPaquete = relojRed || 0.001;
            rem.ping = p.ping || 0;

            // Tonel del piloto remoto (se refleja la dirección si es rival)
            const maniobra = Math.round(p.angulo || 0);
            if (maniobra !== 0 && !(rem.tiempoManiobra > 0) && !rem.maniobraEnviada) {
                rem.tiempoManiobra = DURACION_MANIOBRA;
                rem.dirManiobra = esRival ? -maniobra : maniobra;
            }
            rem.maniobraEnviada = maniobra !== 0;

            if (p.disparo || p.tipo === 'FIRE') {
                // Misma ráfaga que ve su dueño: 2 láseres, 3 en Eclipse o abanico triple con fuego triple
                const rafaga = p.dano | 0;
                const eventoPoder = PC ? PC.decodificarEvento(rafaga) : null;
                if (eventoPoder) { mostrarPoderRemotoClasico(rem, eventoPoder, esRival); continue; }
                const abanico = rafaga >= 10;
                const cantidad = (rafaga % 10) || ((PERFILES_VUELO[rem.modeloId] || {}).laseres === 3 ? 3 : 2);
                const separaciones = cantidad === 3 ? [-1.1, 0, 1.1] : [-0.85, 0.85];
                const sentido = esRival ? 1 : -1;
                const color = colorDisparoAmistoso(p.color ?? rem.color);
                const z0 = rem.z + 1.45 * sentido;
                if (relojRed >= (rem.siguienteSonidoFirma || 0)) {
                    sonarDisparoFirma(rem.modeloId, { sobrecarga: abanico, volumen: .3 / (1 + Math.abs(rem.z - jugador.z) / 25), pan: Math.max(-.8, Math.min(.8, rem.x / 20)) });
                    rem.siguienteSonidoFirma = relojRed + .07;
                }
                separaciones.forEach((ox, idx) => {
                    const ang = (abanico && cantidad === 3) ? (idx - 1) * 0.065 : 0;
                    const vx = Math.sin(ang) * 60 * (esRival ? -1 : 1);
                    const vz = Math.cos(ang) * 60 * sentido;
                    const x0 = rem.x + ox;
                    const laser = crearProyectilFirma(rem.modeloId, color, { longitud: abanico ? 2.35 : 2.15, ancho: .65, amenaza: esRival, sobrecarga: abanico });
                    laser.position.set(x0, 0.5, z0);
                    laser.rotation.y = Math.atan2(vx, vz);
                    grupoMundoCombate.add(laser);
                    // El daño de los disparos remotos lo calcula su dueño (mensaje HIT): aquí son solo visuales
                    proyectiles.push({
                        mesh: laser, x: x0, z: z0, prevX: x0, prevZ: z0, vx, vz,
                        radioColision: 0.22, tiempoVida: 0, tiempoVidaMax: 2.2, activo: true,
                        esEnemigo: false, esVisual: true, dano: 0, color, modeloId: rem.modeloId
                    });
                });
            }
        }
    }

    return {
        inicializar,
        activarModoHangar,
        actualizarNaveHangar3D,
        previsualizarArticuloHangar, diagnosticoVistaArticulo:()=>vistaArticulo?.diagnostico()||null,
        previsualizarAvionHangar, restaurarAvionHangar, rotarAvionHangar, zoomHangar, reiniciarVistaHangar,
        iniciarPartida3D,
        sincronizarRed,
        desplegarMeteoro3D,
        activarSuperpoderJugador: () => (modoEscena === 'ARENA' ? window.Arena3D.activarSuperpoder() : activarSuperpoderJugador()),
        alternarPausa,
        sonarEfecto,
        escucharFirmaAvion,
        configurarPreferencias: function (volEfectos, silenciado, controlRaton, extras) {
            volumenEfectos = volEfectos;
            audioSilenciado = silenciado;
            usarRatonVuelo = controlRaton;
            if (extras) {
                const siguientePerfil = extras.perfilVisual === 'competitivo' ? 'competitivo' : 'cinematico';
                if (medidorRendimiento && (siguientePerfil !== perfilVisual || (extras.calidadGrafica && extras.calidadGrafica !== calidadGrafica))) medidorRendimiento.reiniciar();
                accesibilidadBase = { reducirMovimiento: !!extras.reducirMovimiento, reducirDestellos: !!extras.reducirDestellos };
                perfilVisual = siguientePerfil;
                mostrarRendimiento = !!extras.mostrarRendimiento;
                if (window.EntradaJuego) window.EntradaJuego.configurar(extras);
                if (MODIFICADORES_DIFICULTAD[extras.dificultad]) dificultadActual = extras.dificultad;
                if (typeof extras.intensidadSacudida === 'number') intensidadSacudida = Math.max(0, Math.min(1.5, extras.intensidadSacudida));
                if (typeof extras.intensidadCinematica === 'number' && Number.isFinite(extras.intensidadCinematica)) intensidadCinematica = Math.max(0, Math.min(100, extras.intensidadCinematica));
                contrasteVisualAlto = !!extras.altoContraste;
                if (['ultra', 'alta', 'media', 'baja'].includes(extras.calidadGrafica) && extras.calidadGrafica !== calidadGrafica) {
                    calidadGrafica = extras.calidadGrafica;
                    aplicarCalidadGrafica();
                }
            }
            actualizarPresentacionCombate();
            sonidoCondor?.configurar(volumenEfectos, audioSilenciado || audioFueraDeFoco);
            if (audioSilenciado || volumenEfectos <= .01) detenerAudioEfectos();
        },
        ejecutarManiobraEvasiva: () => (modoEscena === 'ARENA' ? window.Arena3D.tonel() : ejecutarManiobraEvasiva()),
        modoEscena: () => modoEscena,
        // Datos de solo lectura para los mandos en pantalla (mandos-pantalla.js)
        telemetria: () => {
            if (modoEscena === 'ARENA') return window.Arena3D.telemetria();
            if (modoEscena !== 'COMBATE' || !estadoJuego.enCurso) return null;
            return { modo: 'clasico', x: jugador.x, z: jugador.z, limiteX: CONFIG_MOTOR.LIMITE_X_JUGADOR, limiteZMin: CONFIG_MOTOR.LIMITE_Z_MIN_JUGADOR, limiteZMax: CONFIG_MOTOR.LIMITE_Z_MAX_JUGADOR, disparos: estadoJuego.disparos || 0 };
        },
        diagnosticoVisual: () => ({ calidad: calidadGrafica, intensidad: intensidadCinematica, ...(cinematica ? cinematica.diagnostico() : {}) }),
        diagnosticoRendimiento,
        reiniciarMedicionRendimiento: () => { if (medidorRendimiento) medidorRendimiento.reiniciar(); },
        obtenerAvionLocal: () => ({ nave: jugador.modeloId, color: jugador.colorSkin }),
        diagnosticoRed: () => ({
            remotos: Object.keys(remotosRed).map(k => ({ nombre: remotosRed[k].nombre, nave: remotosRed[k].modeloId, rival: !!remotosRed[k].esRival, enTonel: remotosRed[k].tiempoManiobra > 0, giro: remotosRed[k].mesh ? +remotosRed[k].mesh.rotation.z.toFixed(2) : 0 })),
            disparosRemotos: proyectiles.filter(p => p.esVisual).length
        }),
        obtenerObjetivoMision: () => objetivoMision ? { tipo: objetivoMision.tipo, progreso: objetivoMision.progreso, total: objetivoMision.total, completo: objetivoMision.completo, integridad: objetivoMision.integridad } : null,
        finalizarEntrenamiento: () => { if (modoEscena === 'ARENA' && window.Arena3D) window.Arena3D.finalizarEntrenamiento(); else if (objetivoMision && objetivoMision.tipo === 'entrenamiento') finalizarMision(true); },
        enviarSenalTactica, solicitarRescateCompanero,
        obtenerVidaJugador: () => ({ vida: Math.round(jugador.vida), escudo: Math.round(jugador.escudo) }),
        // Pruebas automáticas de los poderes cargables y las rarezas (modo clásico)
        _pruebasPoderes: window.__CONDOR_DEBUG__ === true ? {
            relojHangar: t => { relojHangar = t; },
            cargar: () => { estadoJuego.cargaPoder = 100; },
            estado: () => ({
                cargaPoder: Math.round(estadoJuego.cargaPoder), carga: cargaClasica ? +cargaClasica.nivel.toFixed(2) : null,
                efectos: efectosPoder.map(e => e.tipo), senuelo: !!senueloClasico, invulnerable: +estadoJuego.tiempoInvulnerable.toFixed(2),
                jugador: { x: +jugador.x.toFixed(1), z: +jugador.z.toFixed(1), escudo: Math.round(jugador.escudo), escudoMax: jugador.escudoMax, nave: jugador.modeloId },
                enemigos: enemigos.filter(e => !e.esRemotoNet).map(e => ({ id: e.id, vida: Math.round(e.vida), x: +e.x.toFixed(1), z: +e.z.toFixed(1) })),
                condor: condorFugaz ? { x: +condorFugaz.x.toFixed(1), z: +condorFugaz.z.toFixed(1), vida: condorFugaz.vida } : null,
                rarezas: rarezasPartida.slice(), monedasPartida: estadoJuego.monedasPartida, suministros: suministros.map(s => s.tipo), cargasMaximas
            }),
            forzarCondor: () => { condorFugazIntentado = false; estadoJuego.tiempoMision = Math.max(30, estadoJuego.tiempoMision || 0); const r = Math.random; Math.random = () => 0; try { actualizarRarezasClasicas(0.016, 0); } finally { Math.random = r; } },
            forzarPrisma: (x = 0, z = -6) => generarSuministro3D(x, z, 'prisma', 0, 0),
            danarCondor: (d) => { if (condorFugaz) condorFugaz.vida -= d; },
            danarJugador: (d) => recibirDanoJugador(d, null, true),
            invulnerable: (s) => { estadoJuego.tiempoInvulnerable = s; estadoJuego.duracionMaxInvulnerable = s; },
            avanzar: (segundos, paso = 1 / 60) => {
                let t = clock.getElapsedTime();
                for (let s = 0; s < segundos && estadoJuego.enCurso; s += paso) { t += paso; actualizarEscenaCombate(paso, t); }
            }
        } : undefined,
        precargarJuego, sinAceleracion,
        reintentarMision: function (desdeCheckpoint) {
            if (!desdeCheckpoint) estadoJuego.checkpointJefe = false;
            if (window.InterfazJuego) window.InterfazJuego.relanzarMisionActual(undefined, { forzarJefe: !!desdeCheckpoint && estadoJuego.checkpointJefe });
        },
        avanzarSiguienteNivel: function () {
            estadoJuego.checkpointJefe = false;
            estadoJuego.nivel = Math.min(10, estadoJuego.nivel + 1);
            if (window.InterfazJuego) window.InterfazJuego.relanzarMisionActual(estadoJuego.nivel);
        }
    };
})();
