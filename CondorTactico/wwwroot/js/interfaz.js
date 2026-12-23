// ============================================================================
// CÓNDOR TÁCTICO 3D - INTERFAZ DE USUARIO Y PUENTE NATIVO C#
// Menús, ventanas, pausa, resultados y notificaciones sobre un único sistema
// visual (ver css/estilos.css).
// v5.2: cuentas de piloto con base de datos (el host C# guarda todo en SQLite),
// mejoras por avión, MMR/medallas y los modos del mundo 3D abierto.
// Sin el host nativo (abriendo index.html en un navegador) se usa localStorage.
// ============================================================================

window.InterfazJuego = (function () {
    // Catálogo (sincronizado con GestorEstadoGlobal.cs)
    const catalogoArticulos = [
        // Aviones
        { id: 'NAVE_CONDOR_X', nombre: 'Cóndor Áureo', categoria: 'Aeronave', precio: 0, color: 0x87939d, desc: 'El avión insignia: equilibrado, resistente y con doble cañón.' },
        { id: 'NAVE_F35', nombre: 'Prisma NX', categoria: 'Aeronave', precio: 0, color: 0x75848f, desc: 'Caza compacto monomotor: manejo ágil y cadencia sostenida.' },
        { id: 'NAVE_F22', nombre: 'Espectro V', categoria: 'Aeronave', precio: 450, color: 0x687580, desc: 'Caza furtivo de ala lambda: velocidad y estabilidad.' },
        { id: 'NAVE_B2', nombre: 'Eclipse B‑2', categoria: 'Aeronave', precio: 600, color: 0x424b53, desc: 'Ala volante pesada con triple láser y escudo reforzado.' },
        // v5.3
        { id: 'NAVE_HALCON', nombre: 'Saeta', categoria: 'Aeronave', precio: 350, color: 0x9f9e94, desc: 'El más rápido de todos. Su tonel se recarga en menos de un segundo, pero aguanta poco.' },
        { id: 'NAVE_VIBORA', nombre: 'Ofidio', categoria: 'Aeronave', precio: 700, color: 0x657166, desc: 'Caza de ataque: su medidor de superpoder se llena un 40 % más rápido.' },
        { id: 'NAVE_TITAN', nombre: 'Bastión', categoria: 'Aeronave', precio: 850, color: 0x887c69, desc: 'Una fortaleza voladora: blindaje enorme y triple cañón pesado (+25 % de daño). Muy lento.' },
        { id: 'NAVE_VALKIRIA', nombre: 'Serafín', categoria: 'Aeronave', precio: 1500, color: 0x7a7c87, desc: 'Escolta de delta recortada con triple láser y escudo regenerativo.' },

        // Una sola colección de libreas y acabados para el catálogo y la galería.
        ...window.AcabadosCondor.catalogo.filter(a=>a.categoria==='Apariencia'),

        // Mejoras (niveles 1 a 5). Las cuatro primeras son de cada avión: mejorar Prisma NX no mejora Eclipse.
        { id: 'MEJORA_BLINDAJE', nombre: 'Blindaje', categoria: 'Mejora', precioBase: 180, nivelMax: 5, porAvion: true, desc: '+20 de casco por nivel.' },
        { id: 'MEJORA_ESCUDO', nombre: 'Escudo', categoria: 'Mejora', precioBase: 200, nivelMax: 5, porAvion: true, desc: '+15 de escudo por nivel.' },
        { id: 'MEJORA_MOTOR', nombre: 'Motores', categoria: 'Mejora', precioBase: 200, nivelMax: 5, porAvion: true, desc: '+10 % de velocidad por nivel.' },
        { id: 'MEJORA_CANON', nombre: 'Cañones', categoria: 'Mejora', precioBase: 220, nivelMax: 5, porAvion: true, desc: '+15 % de cadencia de disparo por nivel.' },
        { id: 'MEJORA_ECONOMIA', nombre: 'Imán de monedas', categoria: 'Mejora', precioBase: 200, nivelMax: 5, porAvion: false, desc: '+20 % de monedas y experiencia por nivel, con cualquier avión.' },

        // Superpoderes [Q]
        { id: 'PODER_EMP', nombre: 'Onda Paralizante', categoria: 'Poder', precio: 0, desc: 'Borra los disparos enemigos y congela a los rivales 4 s.' },
        { id: 'PODER_ESCUDO', nombre: 'Escudo Invencible', categoria: 'Poder', precio: 400, desc: 'Inmunidad total durante 5 s y recarga de escudo.' },
        { id: 'PODER_OVERDRIVE', nombre: 'Fuego Triple', categoria: 'Poder', precio: 550, desc: 'Ráfagas triples a máxima cadencia durante 6 s.' },
        { id: 'PODER_TERMOBARICO', nombre: 'Explosión Solar', categoria: 'Poder', precio: 750, desc: 'Una onda gigante que daña a todos los enemigos y jefes.' },
        // v5.3: poderes cargables. Con el medidor lleno, mantén la tecla para cargar y suelta para lanzar
        { id: 'PODER_LANZA', nombre: 'Lanza de Plasma', categoria: 'Poder', precio: 650, desc: 'Carga un rayo que atraviesa a todos los enemigos en línea. Más carga, más daño y más grosor.' },
        { id: 'PODER_SALTO', nombre: 'Salto Cuántico', categoria: 'Poder', precio: 700, desc: 'Te teletransporta hacia delante y deja un holograma que confunde al enemigo. Más carga, más lejos.' },
        { id: 'PODER_ENJAMBRE', nombre: 'Enjambre Cóndor', categoria: 'Poder', precio: 800, desc: 'Fija objetivos mientras cargas y suelta una nube de misiles teledirigidos (de 2 a 8).' },
        { id: 'PODER_SINGULARIDAD', nombre: 'Singularidad', categoria: 'Poder', precio: 900, desc: 'Abre un agujero negro que atrae a los enemigos y sus disparos, y luego implosiona.' }
    ];

    // El taller comparte sus artículos con el render; C# mantiene la autoridad de precios.
    // Las pinturas ya están arriba: aquí solo esquemas y stickers, sin repetir artículos en la tienda.
    if (window.AcabadosCondor) catalogoArticulos.push(...window.AcabadosCondor.catalogo.filter(a => a.categoria !== 'Apariencia').map(a => ({ ...a })));

    // Modelos distintos de la galería; los precios cobrados se sincronizan con C#.
    const ampliacionFlota = [
        ['NAVE_F15EX', 'Martillo', 900], ['NAVE_F16V', 'Aguijón', 550],
        ['NAVE_FA18E', 'Manta', 750], ['NAVE_RAFALE', 'Quimera', 1050],
        ['NAVE_TYPHOON', 'Tempestad', 1150], ['NAVE_GRIPEN_E', 'Libélula', 650],
        ['NAVE_SU57', 'Némesis', 1300], ['NAVE_J20', 'Leviatán', 1400]
    ];
    ampliacionFlota.forEach(([id, nombre, precio]) => {
        const ficha = window.FlotaCondor && window.FlotaCondor.obtener(id);
        catalogoArticulos.push({ id, nombre: ficha ? ficha.nombre : nombre, precio, categoria: 'Aeronave', color: 0x8caeb8,
            desc: ficha ? ficha.rasgo : 'Nave original del universo Cóndor, con manejo y armamento propios.' });
    });

    // Una sola identidad visible para catálogo, hangar, tienda y galería.
    catalogoArticulos.filter(a => a.categoria === 'Aeronave').forEach(a => {
        const ficha = window.FlotaCondor && window.FlotaCondor.obtener(a.id);
        if (ficha) { a.nombre = ficha.nombre; a.desc = ficha.rasgo; }
    });

    // Campaña: cada misión tiene su propio mapa (ver escenarios.js)
    const misionesCampana = [
        { nivel: 1, mapa: 'Valle Sagrado', momento: 'Amanecer', titulo: 'Incursión inicial', jefe: 'Comandante Kuntur-I', recompensa: 350, franja: 'linear-gradient(135deg, #3f7a2a 0%, #8a8a3a 55%, #2f6fa8 100%)', desc: 'Defiende el valle de los andenes de las primeras patrullas invasoras.' },
        { nivel: 2, mapa: 'Lago Titicaca', momento: 'Atardecer', titulo: 'Bastión de los Uros', jefe: 'Crucero Fluvial Titikaka', recompensa: 480, franja: 'linear-gradient(135deg, #c98a5a 0%, #8a4a6a 50%, #24507a 100%)', desc: 'Protege las islas flotantes y derriba el crucero de asalto.' },
        { nivel: 3, mapa: 'Cañón de la Tormenta', momento: 'Lluvia', titulo: 'Vuelo a baja cota', jefe: 'Comandante Tempestad', recompensa: 650, franja: 'linear-gradient(135deg, #7a3820 0%, #c39a6e 50%, #55626f 100%)', desc: 'Atraviesa el cañón bajo la lluvia esquivando relámpagos y cazas furtivos.' },
        { nivel: 4, mapa: 'Ojo del Ciclón', momento: 'Tormenta nocturna', titulo: 'Garganta del rayo', jefe: 'Portador Eclipse', recompensa: 850, franja: 'linear-gradient(135deg, #2a2050 0%, #6a3e8a 50%, #181530 100%)', desc: 'Entra en el centro de la tormenta eléctrica y derriba al bombardero furtivo.' },
        { nivel: 5, mapa: 'Glaciar Austral', momento: 'Mediodía helado', titulo: 'Grietas árticas', jefe: 'Vanguardia Ártica Illimani', recompensa: 1100, franja: 'linear-gradient(135deg, #e8f2fa 0%, #8ab8dc 50%, #2a5a8a 100%)', desc: 'Sobrevuela el campo de hielo y elimina los puestos avanzados.' },
        { nivel: 6, mapa: 'Fiordo de la Aurora', momento: 'Noche polar', titulo: 'Fortaleza helada', jefe: 'Vigía de la Aurora', recompensa: 1400, franja: 'linear-gradient(135deg, #0e2a3e 0%, #2a8a7a 55%, #5a3aa8 100%)', desc: 'Entre témpanos y bajo la aurora, asalta la fortaleza del fiordo.' },
        { nivel: 7, mapa: 'Río de Magma', momento: 'Crepúsculo ígneo', titulo: 'Corriente ardiente', jefe: 'Caza Ígneo Quimera', recompensa: 1750, franja: 'linear-gradient(135deg, #1a1414 0%, #8a2a0e 50%, #ff7a1a 100%)', desc: 'Sigue el río de lava entre volcanes activos y lluvia de brasas.' },
        { nivel: 8, mapa: 'Caldera del Averno', momento: 'Erupción', titulo: 'Corazón del volcán', jefe: 'Valkiria Volcánica X-9', recompensa: 2200, franja: 'linear-gradient(135deg, #200808 0%, #5a1606 45%, #e8500e 100%)', desc: 'Enfrenta a la Valkiria sobre el lago de lava de la caldera.' },
        { nivel: 9, mapa: 'Órbita Baja', momento: 'Lado diurno', titulo: 'Campo de chatarra', jefe: 'Dreadnought Centinela Apu', recompensa: 2800, franja: 'linear-gradient(135deg, #02050c 0%, #15508a 55%, #3a6a2a 100%)', desc: 'Rompe el cerco orbital entre satélites y restos a la deriva.' },
        { nivel: 10, mapa: 'Trinchera Apu-Supay', momento: 'Alerta roja', titulo: 'Batalla final', jefe: 'Acorazado Orbital Apu-Supay', recompensa: 3800, franja: 'linear-gradient(135deg, #08040e 0%, #3a2a5a 50%, #9a3aff 100%)', desc: 'Recorre la trinchera de la estación y destruye el núcleo del acorazado.' }
    ];

    // El cartel de misión y el combate muestran el mismo encuentro, sin nombres duplicados.
    if (window.JefesCondor) misionesCampana.forEach(m => {
        m.jefe = window.JefesCondor.encuentro(m.nivel).nombre;
    });

    const listaLogros = [
        { id: 'LOGRO_PRIMERA_VICTORIA', titulo: 'Primera victoria', desc: 'Gana tu primera partida en cualquier modo.', premio: 150 },
        { id: 'LOGRO_CAZADOR_10', titulo: 'Piloto defensor', desc: 'Derriba 10 aviones enemigos.', premio: 250 },
        { id: 'LOGRO_CAZADOR_50', titulo: 'As de los cielos', desc: 'Derriba 50 aviones enemigos.', premio: 600 },
        { id: 'LOGRO_COMBO_5', titulo: 'Puntería perfecta', desc: 'Consigue una cadena x5.', premio: 300 },
        { id: 'LOGRO_PRIMER_JEFE', titulo: 'Cazador de gigantes', desc: 'Derrota a tu primer jefe final.', premio: 350 },
        { id: 'LOGRO_CAMPANA_COMPLETA', titulo: 'Héroe del Cóndor', desc: 'Completa las 10 misiones de la campaña.', premio: 2500 },
        { id: 'LOGRO_PRIMERA_COMPRA', titulo: 'Avión mejorado', desc: 'Compra tu primer artículo o mejora.', premio: 150 },
        { id: 'LOGRO_MEJORA_MAX', titulo: 'Potencia máxima', desc: 'Sube cualquier mejora al nivel 5.', premio: 700 },
        { id: 'LOGRO_MILLONARIO', titulo: 'Tesoro dorado', desc: 'Reúne 2.000 monedas o más.', premio: 400 },
        { id: 'LOGRO_MULTIJUGADOR', titulo: 'Vuelo con amigos', desc: 'Juega una partida multijugador.', premio: 300 },
        // v5.3
        { id: 'LOGRO_CARGA_MAXIMA', titulo: 'Al límite', desc: 'Lanza un poder cargable con la barra al máximo.', premio: 250 },
        { id: 'LOGRO_LEYENDA_DORADA', titulo: 'Leyenda dorada', desc: 'Atrapa al Cóndor Dorado del mundo 3D o caza al Cóndor Fugaz.', premio: 600 },
        { id: 'LOGRO_TESTIGO', titulo: 'Testigo del cielo', desc: 'Descubre 3 rarezas distintas.', premio: 400 },
        { id: 'LOGRO_BITACORA', titulo: 'Bitácora completa', desc: 'Descubre las 8 rarezas del juego.', premio: 2000 }
    ];
    const rarezasDescubiertas = () => estado.logros.filter(id => id.startsWith('RAREZA_')).length;
    const totalRarezas = () => (window.PoderesCargables ? window.PoderesCargables.RAREZAS.length : 8);

    const RANGOS = ['Piloto Novato', 'Cadete del Aire', 'Teniente Cóndor', 'Capitán de Escuadrón', 'Comandante Dorado', 'Leyenda de los Cielos'];
    const NOMBRES_MODALIDAD = {
        Multijugador_1v1: '1 vs 1 · Duelo',
        Multijugador_2v2: '2 vs 2 · Por equipos',
        Multijugador_Cooperativo: 'Cooperativo',
        Multijugador_Deathmatch: 'Deathmatch 3D · Todos contra todos',
        Multijugador_2v2_Arena: '2 vs 2 · Mundo 3D'
    };
    const MEJORAS_AVION = ['MEJORA_BLINDAJE', 'MEJORA_ESCUDO', 'MEJORA_MOTOR', 'MEJORA_CANON'];
    const IDS_AVIONES = window.FlotaCondor ? window.FlotaCondor.ids : ['NAVE_CONDOR_X', 'NAVE_F35', 'NAVE_F22', 'NAVE_B2', 'NAVE_HALCON', 'NAVE_VIBORA', 'NAVE_TITAN', 'NAVE_VALKIRIA', ...ampliacionFlota.map(a => a[0])];
    const esModoArena = (m) => m === 'Multijugador_Deathmatch' || m === 'Multijugador_2v2_Arena';
    const esModoCompetitivo = (m) => ['Multijugador_1v1', 'Multijugador_2v2', 'Multijugador_Deathmatch', 'Multijugador_2v2_Arena'].includes(m);

    // Con el host nativo (WebView2) los datos viven en la base de datos de la cuenta
    const conBaseDatos = () => !!(window.chrome && window.chrome.webview);
    let sesion = { iniciada: false, pendiente: true, cuentaRegistrada: false, cuentas: [], hayCuentas: false, rutaBaseDatos: '' };
    let compraEnCurso = false;
    let regaloEnCurso = false;
    let partidaActivaId = null;
    let accionProgresoPendiente = null;
    const accionesProgresoEnCurso = new Set();
    let borradoresLoadout = {};
    let prologoPendiente = false;
    let tutorialOmitidoEnSesion = false;
    let entradaConfirmada=false,entradaInvitadoSolicitada=false,cuentaEnCurso=false;
    let cancelarCapturaTecla = null;
    const resultadosProcesados = new Set();

    const crearEstadoInicial = () => ({
        invitado: true, prologoCompletado: false, loadouts: [], maestria: {}, contratos: [], expedicion: null,
        nombrePiloto: 'CÓNDOR-01',
        monedas: 600,
        xp: 0,
        nivelMaxCampana: 1,
        aeronaveEquipada: 'NAVE_CONDOR_X',
        skinEquipada: 'SKIN_ESTANDAR',
        poderEquipado: 'PODER_EMP',
        personalizaciones: {},
        comprados: ['NAVE_CONDOR_X', 'NAVE_F35', 'SKIN_ESTANDAR', 'PODER_EMP', 'ESQUEMA_LISO', 'STICKER_NINGUNO'],
        // Mejoras del avión por avión, y la del piloto (economía) aparte
        mejorasNave: {},
        mejoras: { MEJORA_ECONOMIA: 0 },
        competitivo: { mmr: 1000, mmrMax: 1000, partidasClasificatorias: 0, victoriasClasificatorias: 0, derribosPvp: 0, muertesPvp: 0, segundosVuelo: 0, rango: null, medallas: [], proximas: [] },
        historial: [],
        estrellasNivel: {},
        logros: [],
        partidas: 0,
        victorias: 0,
        bajas: 0,
        jefes: 0,
        comboMax: 1,
        ultimoDiaRecompensa: '',
        rachaDias: 0,
        config: {
            volumenEfectos: 85, volumenMusica: 25,
            audioSilenciado: false,
            controlRaton: false,
            pantallaCompleta: false,
            idioma: 'ES',
            dificultad: 'normal',
            calidadGrafica: 'alta',
            perfilVisual: 'cinematico', mostrarRendimiento: false,
            intensidadCinematica: 80,
            intensidadSacudida: 1.0, reducirMovimiento: false, reducirDestellos: false, altoContraste: false, escalaHUD: 100, sensibilidadRaton: 1, sensibilidadMando: 1, zonaMuerta: 0.15, mapaTeclas: {}, variantePoder: 'equilibrado'
        },
        red: {
            ipLocal: '',
            puerto: 15050,
            codigoSala: '',
            salasLan: [],
            conectados: 1,
            latencia: -1,
            activo: false,
            buscando: false
        }
    });
    let estado = crearEstadoInicial();

    // En equipos sin tarjeta gráfica se empieza en Baja; si el piloto elige otra calidad, manda su elección.
    const calidadEfectiva = () => !estado.config.calidadElegida && window.Motor3D.sinAceleracion?.() ? 'baja' : estado.config.calidadGrafica || 'alta';

    const CONFIG_POR_DEFECTO = { volumenEfectos: 85, volumenMusica: 25, audioSilenciado: false, controlRaton: false, invertirCabeceo: false, pantallaCompleta: false, idioma: 'ES', dificultad: 'normal', calidadGrafica: 'alta', perfilVisual: 'cinematico', mostrarRendimiento: false, intensidadCinematica: 80, intensidadSacudida: 1.0 };

    let ultimaConfigPartida = { modalidad: 'CampanaCasual', nivel: 1 };
    let salaMultijugador = null;
    let seccionModalActual = null;
    let focoAntesModal = null;
    let galeriaFlota = null;
    let temporizadorTextoFlota = null;
    let personalizacionPendiente = null;

    // ========================================================================
    // UTILIDADES DE PRESENTACIÓN
    // ========================================================================
    function ico(nombre, clase = '') {
        return window.IconosJuego ? window.IconosJuego.obtener(nombre, clase) : '';
    }

    function estrellasHtml(cantidad, grandes = false) {
        let html = `<span class="estrellas${grandes ? ' grandes' : ''}" aria-label="${cantidad} de 3 estrellas">`;
        for (let i = 1; i <= 3; i++) html += ico(i <= cantidad ? 'estrellaLlena' : 'estrellaVacia');
        return html + '</span>';
    }

    const formatoNumero = (n) => Number(n || 0).toLocaleString('es-PE');
    const escapar = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const sonar = (tipo) => { if (window.Motor3D) window.Motor3D.sonarEfecto(tipo); };

    function crearPestanas(contenedor, lista, activa, alCambiar) {
        contenedor.innerHTML = '';
        lista.forEach(p => {
            const b = document.createElement('button');
            b.className = 'pestana' + (p.id === activa ? ' activa' : '');
            b.innerHTML = `${p.ico ? ico(p.ico) : ''}<span>${p.texto}</span>${p.contador !== undefined ? `<span class="contador">${p.contador}</span>` : ''}`;
            b.onclick = () => { if (p.id !== activa) { sonar('click'); alCambiar(p.id); } };
            contenedor.appendChild(b);
        });
    }

    function articulo(id) {
        return catalogoArticulos.find(a => a.id === id);
    }

    // Ficha de cada avión en escala 1-10 (velocidad, agilidad, blindaje y potencia de fuego)
    const FICHAS_AVION = {
        NAVE_CONDOR_X: { rasgo: 'Equilibrado', velocidad: 6, agilidad: 6, blindaje: 8, fuego: 7, arma: 'Doble cañón' },
        NAVE_F35: { rasgo: 'Ágil', velocidad: 7, agilidad: 9, blindaje: 5, fuego: 7, arma: 'Doble cañón rápido' },
        NAVE_F22: { rasgo: 'Veloz', velocidad: 9, agilidad: 7, blindaje: 7, fuego: 6, arma: 'Doble cañón' },
        NAVE_B2: { rasgo: 'Pesado', velocidad: 4, agilidad: 3, blindaje: 9, fuego: 9, arma: 'Triple láser' },
        NAVE_HALCON: { rasgo: 'Rapidísimo', velocidad: 10, agilidad: 9, blindaje: 3, fuego: 5, arma: 'Doble cañón ligero', especial: 'Tonel relámpago' },
        NAVE_VIBORA: { rasgo: 'Ataque', velocidad: 8, agilidad: 8, blindaje: 5, fuego: 7, arma: 'Doble cañón', especial: 'Superpoder +40 % más rápido' },
        NAVE_TITAN: { rasgo: 'Fortaleza', velocidad: 3, agilidad: 2, blindaje: 10, fuego: 10, arma: 'Triple cañón pesado', especial: '+25 % de daño por disparo' },
        NAVE_VALKIRIA: { rasgo: 'Legendario', velocidad: 8, agilidad: 7, blindaje: 8, fuego: 9, arma: 'Triple láser', especial: 'Escudo regenerativo' }
    };

    function datosAvionMundo(id) {
        return window.FlotaCondor ? window.FlotaCondor.obtener(id) : null;
    }

    function retratoAvionHtml(id) {
        const f = datosAvionMundo(id);
        if (!f) return '';
        const foto = f.retrato ? `<img class="flota-retrato" src="${escapar(f.retrato)}" alt="Render original del modelo ${escapar(f.nombre)}" loading="lazy" decoding="async">` : '';
        return foto;
    }

    function normalizarPersonalizacion(p) {
        return window.AcabadosCondor ? window.AcabadosCondor.normalizar(p) : { esquema: 'ESQUEMA_LISO', sticker: 'STICKER_NINGUNO', texto: '' };
    }

    function obtenerPersonalizacionAvion(id = estado.aeronaveEquipada) {
        return normalizarPersonalizacion(estado.personalizaciones && estado.personalizaciones[id]);
    }

    function previsualizarPersonalizacion() {
        if (!galeriaFlota) return;
        window.Motor3D.previsualizarAvionHangar(galeriaFlota.id, (articulo(galeriaFlota.skin) || {}).color ?? obtenerColorSkinActual(), galeriaFlota.personalizacion);
    }

    function abrirVistaArticulo(art, origen) {
        abrirGaleriaFlota(art.categoria === 'Aeronave' ? art.id : estado.aeronaveEquipada, origen);
        if (!galeriaFlota) return;
        galeriaFlota.categoriaOrigen = art.categoria;
        if(['Poder','Mejora'].includes(art.categoria)){galeriaFlota.articuloEfecto=art.id;actualizarPersonalizacionGaleria();return;}
        if (art.categoria === 'Apariencia') { galeriaFlota.skin = art.id; galeriaFlota.panel = 'pintura'; }
        if (art.categoria === 'Esquema') { galeriaFlota.personalizacion.esquema = art.id; galeriaFlota.panel = 'esquema'; }
        if (art.categoria === 'Sticker') { galeriaFlota.personalizacion.sticker = art.id; galeriaFlota.panel = 'sticker'; }
        previsualizarPersonalizacion();
        actualizarPersonalizacionGaleria();
    }

    function abrirGaleriaFlota(id = estado.aeronaveEquipada, origen) {
        if (partidaRedEnCurso || !IDS_AVIONES.includes(id) || !window.Motor3D || !window.Motor3D.previsualizarAvionHangar) return;
        clearTimeout(temporizadorTextoFlota); temporizadorTextoFlota = null;
        const previa = galeriaFlota, mismoAvion = previa && previa.id === id;
        const skin = mismoAvion ? previa.skin : estado.skinEquipada;
        const personalizacion = mismoAvion ? normalizarPersonalizacion(previa.personalizacion) : obtenerPersonalizacionAvion(id);
        if (window.Motor3D.previsualizarAvionHangar(id, (articulo(skin) || {}).color ?? obtenerColorSkinActual(), personalizacion) === false) return;
        galeriaFlota = { id, skin, personalizacion, panel: previa ? previa.panel : 'pintura', categoriaOrigen: previa && previa.categoriaOrigen, origen: origen || (previa && previa.origen) || seccionModalActual, foco: previa ? previa.foco : document.activeElement };
        seccionModalActual = null;
        document.getElementById('contenedor-modal').classList.add('oculta');
        const overlay = document.getElementById('galeria-flota');
        overlay.classList.remove('oculta');
        document.documentElement.classList.add('galeria-activa');
        const f = datosAvionMundo(id), art = articulo(id);
        document.getElementById('galeria-nombre').textContent = f ? f.nombre : art.nombre;
        document.getElementById('galeria-ficha').textContent = f ? (f.inspiracion ? `Reinterpretación futurista del ${f.inspiracion}` : f.rol) : 'Diseño original de Cóndor Táctico';
        document.getElementById('galeria-descripcion').textContent = art.desc;
        document.getElementById('galeria-disponibilidad').textContent = estado.comprados.includes(id) ? 'En tu hangar' : `Disponible en la tienda · ${formatoNumero(art.precio)} monedas`;
        document.getElementById('galeria-indice').textContent = `${IDS_AVIONES.indexOf(id) + 1} / ${IDS_AVIONES.length}`;
        document.getElementById('galeria-taller').hidden=false;document.getElementById('galeria-articulo').hidden=true;
        document.querySelector('.galeria-selector')?.removeAttribute('hidden');
        document.querySelectorAll('[data-galeria-rotar]').forEach(b => { b.onclick = () => window.Motor3D.rotarAvionHangar(Number(b.dataset.galeriaRotar), Number(b.dataset.galeriaCabeceo || 0)); });
        document.querySelectorAll('[data-galeria-zoom]').forEach(b => { b.onclick = () => window.Motor3D.zoomHangar(Number(b.dataset.galeriaZoom)); });
        document.querySelectorAll('[data-taller-panel]').forEach(b => { b.onclick = () => { galeriaFlota.panel = b.dataset.tallerPanel; actualizarPersonalizacionGaleria(); }; });
        document.getElementById('galeria-restablecer').onclick = () => window.Motor3D.reiniciarVistaHangar();
        document.getElementById('galeria-escuchar').onclick = () => window.Motor3D.escucharFirmaAvion?.(galeriaFlota.id);
        document.getElementById('galeria-volver').onclick = () => cerrarGaleriaFlota();
        const siguiente = delta => abrirGaleriaFlota(IDS_AVIONES[(IDS_AVIONES.indexOf(galeriaFlota.id) + delta + IDS_AVIONES.length) % IDS_AVIONES.length]);
        document.getElementById('galeria-anterior').onclick = () => siguiente(-1);
        document.getElementById('galeria-siguiente').onclick = () => siguiente(1);
        actualizarPersonalizacionGaleria();
        if (!previa) document.getElementById('galeria-volver').focus();
    }

    function aplicarPersonalizacionGaleria() {
        if (!galeriaFlota || personalizacionPendiente || compraEnCurso) return;
        const { id } = galeriaFlota, p = normalizarPersonalizacion(galeriaFlota.personalizacion);
        if (!estado.comprados.includes(id) || ![p.esquema, p.sticker].every(x => estado.comprados.includes(x))) return;
        clearTimeout(temporizadorTextoFlota); temporizadorTextoFlota = null;
        galeriaFlota.personalizacion = p;
        if (conBaseDatos()) {
            personalizacionPendiente = { nave: id, ...p };
            enviarComandoNativo('guardarPersonalizacion', personalizacionPendiente);
            actualizarPersonalizacionGaleria();
            return;
        }
        estado.personalizaciones[id] = p;
        guardarEstadoLocal();
        refrescarMenuPrincipal();
        mostrarToast('Personalización aplicada a ' + nombreAvion(id));
        actualizarPersonalizacionGaleria();
    }

    function actualizarTallerGaleria() {
        const { id, panel, personalizacion: p } = galeriaFlota;
        document.querySelectorAll('[data-taller-panel]').forEach(b => {
            const seleccionado = b.dataset.tallerPanel === panel;
            b.setAttribute('aria-selected', String(seleccionado)); b.tabIndex = seleccionado ? 0 : -1;
        });
        for (const nombre of ['pintura', 'esquema', 'sticker', 'texto']) document.getElementById('taller-' + nombre).hidden = nombre !== panel;
        const bloqueado = !!personalizacionPendiente || compraEnCurso;
        for (const [clave, categoria] of [['esquema', 'Esquema'], ['sticker', 'Sticker']]) {
            const contenedor = document.getElementById('galeria-' + clave + 's');
            contenedor.innerHTML = catalogoArticulos.filter(a => a.categoria === categoria).map(a => `<button type="button" class="taller-opcion ${a.id === p[clave] ? 'seleccionada' : ''}" data-${clave}="${a.id}" aria-pressed="${a.id === p[clave]}" ${bloqueado ? 'disabled' : ''}><span aria-hidden="true" class="taller-simbolo">${escapar(a.simbolo || '◇')}</span><span>${escapar(a.nombre)}</span><small>${estado.comprados.includes(a.id) ? 'En tu hangar' : formatoNumero(a.precio) + ' monedas'}</small></button>`).join('');
            contenedor.querySelectorAll('[data-' + clave + ']').forEach(b => { b.onclick = () => {
                galeriaFlota.personalizacion[clave] = b.dataset[clave]; previsualizarPersonalizacion(); actualizarPersonalizacionGaleria();
                contenedor.querySelector('[data-' + clave + '="' + b.dataset[clave] + '"]')?.focus();
            }; });
            const actual = articulo(p[clave]), boton = document.getElementById('galeria-comprar-' + clave);
            const propia = !actual || estado.comprados.includes(actual.id);
            boton.hidden = propia;
            boton.disabled = bloqueado || !actual || estado.monedas < actual.precio;
            boton.textContent = actual ? (estado.monedas < actual.precio ? `Faltan ${formatoNumero(actual.precio - estado.monedas)} monedas` : `Comprar ${categoria.toLowerCase()} · ${formatoNumero(actual.precio)}`) : '';
            boton.onclick = () => { if (actual && !propia) { comprarItem(actual); actualizarPersonalizacionGaleria(); } };
        }
        const input = document.getElementById('galeria-texto-fuselaje');
        if (document.activeElement !== input) input.value = p.texto;
        input.disabled = bloqueado;
        document.getElementById('galeria-texto-cuenta').textContent = `${Array.from(p.texto).length} / 18`;
        input.oninput = () => {
            if (!galeriaFlota) return;
            galeriaFlota.personalizacion.texto = normalizarPersonalizacion({ ...galeriaFlota.personalizacion, texto: input.value }).texto;
            document.getElementById('galeria-texto-cuenta').textContent = `${Array.from(galeriaFlota.personalizacion.texto).length} / 18`;
            clearTimeout(temporizadorTextoFlota);
            const vista = galeriaFlota;
            temporizadorTextoFlota = setTimeout(() => { if (galeriaFlota === vista) { previsualizarPersonalizacion(); actualizarPersonalizacionGaleria(); } }, 120);
        };
        input.onblur = () => { if (galeriaFlota) input.value = galeriaFlota.personalizacion.texto; };
        const aplicar = document.getElementById('galeria-aplicar-personalizacion');
        aplicar.hidden = panel === 'pintura';
        const enHangar = estado.comprados.includes(id), propia = [p.esquema, p.sticker].every(x => estado.comprados.includes(x));
        const igual = JSON.stringify(obtenerPersonalizacionAvion(id)) === JSON.stringify(normalizarPersonalizacion(p));
        aplicar.textContent = personalizacionPendiente ? 'Guardando…' : !enHangar ? 'Requiere este avión' : !propia ? 'Adquiere los elementos elegidos' : igual ? 'Personalización aplicada' : 'Aplicar al avión';
        aplicar.disabled = bloqueado || !enHangar || !propia || igual;
        aplicar.onclick = aplicarPersonalizacionGaleria;
    }

    function planVistaArticulo(id,nave=estado.aeronaveEquipada) {
        const art=articulo(id);return window.TiendaCondor?.plan(art,estadisticasAvion(nave),nivelMejora(id,nave));
    }

    function actualizarVistaTecnica() {
        const g=galeriaFlota,art=articulo(g.articuloEfecto),plan=planVistaArticulo(art.id,g.id);if(!plan)return;
        document.getElementById('galeria-taller').hidden=true;document.getElementById('galeria-articulo').hidden=false;
        document.querySelector('.galeria-selector')?.setAttribute('hidden','');
        document.getElementById('galeria-nombre').textContent=art.nombre;
        document.getElementById('galeria-ficha').textContent='Vista previa · '+nombreAvion(g.id);
        document.getElementById('galeria-saldo').textContent=formatoNumero(estado.monedas)+' monedas';
        document.getElementById('vista-articulo-avion').textContent=nombreAvion(g.id);
        document.getElementById('vista-articulo-detalle').textContent=art.desc;
        document.getElementById('galeria-descripcion').textContent='Prueba de campaña · las mejoras no se aplican al competitivo.';
        const c=plan.comparacion;
        document.getElementById('vista-articulo-comparacion').innerHTML=c?`<strong>${escapar(c.nombre)}</strong><div class="vista-cambio"><span>${c.antes}${c.unidad}</span><span aria-label="pasa a">→</span><b>${c.despues}${c.unidad}</b></div><small>Nivel ${plan.nivelActual} → ${plan.nivelPrueba}</small>`:etiquetaPoderHtml(art.id);
        const demostrar=()=>window.Motor3D.previsualizarArticuloHangar?.(plan);
        document.getElementById('vista-articulo-repetir').onclick=demostrar;
        if(g.nivelDemostrado!==plan.nivelActual){g.nivelDemostrado=plan.nivelActual;demostrar();}
        const comprado=estado.comprados.includes(art.id),equipado=estado.poderEquipado===art.id,mejora=art.categoria==='Mejora',costo=mejora?art.precioBase*(plan.nivelActual+1):art.precio;
        const b=document.getElementById('galeria-equipar');
        document.getElementById('galeria-disponibilidad').textContent=mejora?`Nivel ${plan.nivelActual} / ${art.nivelMax}`:equipado?'Poder equipado':comprado?'En tu hangar':`Disponible · ${formatoNumero(costo)} monedas`;
        b.disabled=compraEnCurso||(mejora?plan.maximo||estado.monedas<costo:equipado||!comprado&&estado.monedas<costo);
        b.textContent=compraEnCurso?'Guardando…':mejora?(plan.maximo?'Nivel máximo':estado.monedas<costo?'Faltan '+formatoNumero(costo-estado.monedas)+' monedas':`Mejorar a nivel ${plan.nivelPrueba} · ${formatoNumero(costo)}`):equipado?'Poder equipado':comprado?'Equipar poder':estado.monedas<costo?'Faltan '+formatoNumero(costo-estado.monedas)+' monedas':`Comprar y equipar · ${formatoNumero(costo)}`;
        b.onclick=()=>{if(mejora)comprarMejora(art,costo,g.id);else if(comprado)equiparItem(art,true);else comprarItem(art);actualizarPersonalizacionGaleria();};
        document.getElementById('galeria-equipo').hidden=true;
        document.getElementById('galeria-probar').onclick=()=>{const extra={modeloId:g.id,practicaAvion:true,pruebaArticulo:art.id,poder:plan.poder||estado.poderEquipado,entrenamiento:{objetivos:'estaticos',cantidad:3}};cerrarGaleriaFlota(false);if(salaMultijugador)salirDeSala('Saliste de la sala para probar un artículo.');lanzarPartida('TutorialInteractivo',1,extra);};
    }

    function actualizarPersonalizacionGaleria() {
        if (!galeriaFlota) return;
        if(galeriaFlota.articuloEfecto){actualizarVistaTecnica();return;}
        document.getElementById('galeria-saldo').textContent = `${formatoNumero(estado.monedas)} monedas`;
        const { id, skin } = galeriaFlota;
        const nave = articulo(id), pintura = articulo(skin);
        const pinturas = catalogoArticulos.filter(a => a.categoria === 'Apariencia' && (!a.soloRecompensa || estado.comprados.includes(a.id)));
        const selector = document.getElementById('galeria-pinturas');
        selector.innerHTML = pinturas.map(a => `<button type="button" class="pintura-opcion ${a.id === skin ? 'seleccionada' : ''}" data-pintura="${a.id}" aria-pressed="${a.id === skin}" aria-label="Previsualizar ${escapar(a.nombre)}${estado.comprados.includes(a.id) ? '' : ' · ' + a.precio + ' monedas'}" title="${escapar(a.desc)}" style="--pintura:#${a.color.toString(16).padStart(6, '0')}"><span class="pintura-muestra" aria-hidden="true"></span><span class="pintura-opcion-datos"><span class="pintura-opcion-nombre">${escapar(a.nombre)}</span><span class="pintura-acabado">${escapar(a.acabado||'Satinado')}</span></span><small>${estado.comprados.includes(a.id) ? 'En hangar' : formatoNumero(a.precio)+' CR'}</small></button>`).join('');
        selector.querySelectorAll('[data-pintura]').forEach(b => { b.onclick = () => {
            galeriaFlota.skin = b.dataset.pintura;
            previsualizarPersonalizacion();
            actualizarPersonalizacionGaleria();
            const elegido = selector.querySelector(`[data-pintura="${galeriaFlota.skin}"]`);
            if (elegido) elegido.focus();
        }; });
        document.getElementById('galeria-pintura-nombre').textContent = pintura.nombre;
        const aplicar = document.getElementById('galeria-aplicar-pintura');
        const propia = estado.comprados.includes(skin), aplicada = estado.skinEquipada === skin;
        aplicar.textContent = propia ? (aplicada ? 'Pintura equipada' : 'Aplicar pintura') : `Comprar pintura · ${formatoNumero(pintura.precio)}`;
        aplicar.disabled = compraEnCurso || (propia && aplicada) || (!propia && estado.monedas < pintura.precio);
        if (!propia && estado.monedas < pintura.precio) aplicar.textContent = `Faltan ${formatoNumero(pintura.precio - estado.monedas)} monedas`;
        aplicar.onclick = () => { if (propia) equiparItem(pintura, true); else comprarItem(pintura); actualizarPersonalizacionGaleria(); };
        document.getElementById('galeria-equipo').hidden=false;
        const equipar = document.getElementById('galeria-equipar');
        const enHangar = estado.comprados.includes(id), enUso = estado.aeronaveEquipada === id;
        equipar.textContent = enHangar ? (enUso ? 'Nave equipada' : 'Equipar nave') : `Comprar nave · ${formatoNumero(nave.precio)}`;
        equipar.disabled = compraEnCurso || (enHangar && enUso) || (!enHangar && estado.monedas < nave.precio);
        if (!enHangar && estado.monedas < nave.precio) equipar.textContent = `Faltan ${formatoNumero(nave.precio - estado.monedas)} monedas`;
        equipar.onclick = () => { if (enHangar) equiparItem(nave, true); else comprarItem(nave); actualizarPersonalizacionGaleria(); };
        document.getElementById('galeria-probar').onclick = () => {
            const personalizacion = normalizarPersonalizacion(galeriaFlota.personalizacion), colorSkin = pintura.color;
            cerrarGaleriaFlota(false);
            if (salaMultijugador) salirDeSala('Saliste de la sala para probar una nave.');
            lanzarPartida('TutorialInteractivo', 1, { modeloId: id, personalizacion, colorSkin, practicaAvion: true, entrenamiento: { objetivos: 'moviles', dificultad: 'normal', cantidad: 4 } });
        };
        document.getElementById('galeria-equipo').onclick = () => { cerrarGaleriaFlota(false); abrirModal('inventario', 'Poder'); };
        actualizarTallerGaleria();
    }

    function cerrarGaleriaFlota(volver = true) {
        if (!galeriaFlota) return;
        arrastreFlota = null;
        clearTimeout(temporizadorTextoFlota); temporizadorTextoFlota = null;
        const { origen, foco, categoriaOrigen } = galeriaFlota;
        galeriaFlota = null;
        document.getElementById('galeria-flota').classList.add('oculta');
        document.documentElement.classList.remove('galeria-activa');
        window.Motor3D.actualizarNaveHangar3D(estado.aeronaveEquipada, obtenerColorSkinActual(), obtenerPersonalizacionAvion());
        window.Motor3D.restaurarAvionHangar();
        if (volver && origen === 'entrenamiento') abrirModal('operaciones', 'entrenamiento');
        else if (volver && (origen === 'tienda' || origen === 'inventario')) {
            abrirModal(origen, categoriaOrigen || 'Aeronave');
            document.querySelector('#contenedor-modal button')?.focus();
        }
        else if (volver && foco && foco.isConnected) foco.focus();
    }

    function fichaAvionHtml(id) {
        let f = FICHAS_AVION[id];
        const flota = window.FlotaCondor, perfil = flota && flota.perfilesClasicos[id];
        if (perfil) {
            // Índices relativos a los perfiles base de este juego; nunca cifras del avión real.
            const perfiles = Object.values(flota.perfilesClasicos);
            const fuego = p => (p.laseres || 2) * p.factorCadencia * (p.factorDano || 1);
            const indice = (v, max) => Math.max(0, Math.min(10, v / max * 10));
            const bono = flota.bonos[id] || [0, 0];
            f = {
                velocidad: indice(perfil.factorVelocidad, Math.max(...perfiles.map(p => p.factorVelocidad))),
                agilidad: indice(perfil.respuestaRoll, Math.max(...perfiles.map(p => p.respuestaRoll))),
                blindaje: indice(100 + bono[0], Math.max(...Object.values(flota.bonos).map(b => 100 + b[0]))),
                fuego: indice(fuego(perfil), Math.max(...perfiles.map(fuego))),
                arma: `${perfil.laseres || 2} láseres · Cadencia ×${perfil.factorCadencia.toLocaleString('es-PE')}`,
                especial: (flota.obtener(id) || {}).rasgo
            };
        }
        if (!f) return '';
        const fila = (nombre, v) => `<div class="ficha-fila"><span>${nombre}</span><div class="ficha-barra" role="meter" aria-label="${nombre}: índice arcade relativo" aria-valuemin="0" aria-valuemax="10" aria-valuenow="${v.toFixed(1)}"><i style="width:${v * 10}%"></i></div></div>`;
        return `<div class="ficha-avion">${fila('Velocidad', f.velocidad)}${fila('Agilidad', f.agilidad)}${fila('Blindaje', f.blindaje)}${fila('Fuego', f.fuego)}<small>${f.arma}</small>${f.especial ? `<small class="ficha-especial">${ico('poder')} ${escapar(f.especial)}</small>` : ''}<small class="ficha-arcade-aviso">Índices base del juego · Sin mejoras</small></div>`;
    }

    // Etiqueta de los poderes que se cargan manteniendo la tecla
    function etiquetaPoderHtml(id) {
        const P = window.PoderesCargables;
        if (!P || !P.esCargable(id)) return '';
        const d = P.definicion(id);
        return `<div class="poder-cargable" style="--color-carga:${d.colorCss}"><span class="insignia">Cargable</span><small>Mantén la tecla para cargar (${d.segCarga.toLocaleString('es-PE')} s) y suelta para lanzar</small><i></i></div>`;
    }

    const limpiarNombre = (n) => String(n || '').replace(/[|\n\r]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);

    // La introducción automática es opcional y solo pertenece al perfil invitado.
    function puedeIniciarPrologoAutomatico() {
        return entradaConfirmada && estado.invitado === true && !estado.prologoCompletado && !tutorialOmitidoEnSesion &&
            (!conBaseDatos() || (sesion.iniciada && !sesion.pendiente && !sesion.cuentaRegistrada));
    }

    function comprobarPrimerInicio() {
        if (!menuVisible() || seccionModalActual || galeriaFlota || conBaseDatos()&&sesion.pendiente) return;
        if(estado.invitado&&!entradaConfirmada){abrirModal('bienvenida');return;}
        if(puedeIniciarPrologoAutomatico())empezarPrologo();
    }

    function jugarComoInvitado() {
        if(cuentaEnCurso)return;
        if(conBaseDatos()&&sesion.pendiente){mostrarToast('Cargando tu perfil…');return;}
        if(conBaseDatos()&&(!sesion.iniciada||!estado.invitado)){
            entradaInvitadoSolicitada=true;enviarComandoNativo('iniciarInvitado');return;
        }
        entradaInvitadoSolicitada=false;entradaConfirmada=true;
        estado.entradaConfirmada=true;estado.nombreConfirmado=true;
        if(!conBaseDatos()){estado.invitado=true;asegurarNombreUnico();guardarEstadoLocal();}
        seccionModalActual=null;document.getElementById('contenedor-modal').classList.add('oculta');
        refrescarMenuPrincipal();comprobarPrimerInicio();
    }

    function renderizarBienvenida() {
        pestanasModal().innerHTML='';
        cuerpoModal().innerHTML=`<div class="inicio-eleccion"><img class="bienvenida-logo" src="assets/logo.png" alt=""><span class="etiqueta">Tu escuadrón te espera</span><h2>Elige cómo jugar</h2><p>Vuela ahora o continúa con tu cuenta.</p><button id="inicio-invitado" type="button" class="boton primario inicio-opcion"><strong>Jugar como invitado</strong><span id="inicio-nombre">${escapar(estado.nombrePiloto)}</span><small>Nombre automático · progreso guardado en este equipo</small></button><button id="inicio-acceso" type="button" class="boton secundario inicio-opcion"><strong>Iniciar sesión</strong><small>Continúa con el progreso de tu cuenta</small></button><button id="inicio-registro" type="button" class="boton fantasma">Crear cuenta</button></div>`;
        document.getElementById('inicio-invitado').onclick=jugarComoInvitado;
        document.getElementById('inicio-acceso').onclick=()=>abrirModal('cuenta','acceso');
        document.getElementById('inicio-registro').onclick=()=>abrirModal('cuenta','registro');
        document.getElementById('inicio-invitado').focus();
    }

    // Nombre por defecto único: dos pilotos con 'CÓNDOR-01' no podrían distinguirse en una sala
    // Lo equipado siempre debe estar en el inventario (partidas guardadas antiguas o perfiles mezclados)
    function normalizarInventario() {
        if (!Array.isArray(estado.comprados)) estado.comprados = [];
        if (!estado.mejorasNave || typeof estado.mejorasNave !== 'object') estado.mejorasNave = {};
        if (!estado.mejoras || typeof estado.mejoras !== 'object') estado.mejoras = {};
        // Formato anterior (v5.1): mejoras globales -> pasan al avión que estaba equipado
        const antiguas = MEJORAS_AVION.filter(m => (estado.mejoras[m] || 0) > 0);
        if (antiguas.length) {
            const destino = estado.mejorasNave[estado.aeronaveEquipada] || (estado.mejorasNave[estado.aeronaveEquipada] = {});
            antiguas.forEach(m => { destino[m] = Math.max(destino[m] || 0, estado.mejoras[m]); });
        }
        MEJORAS_AVION.forEach(m => { delete estado.mejoras[m]; });
        if (typeof estado.mejoras.MEJORA_ECONOMIA !== 'number') estado.mejoras.MEJORA_ECONOMIA = 0;
        IDS_AVIONES.forEach(n => {
            const d = estado.mejorasNave[n] || (estado.mejorasNave[n] = {});
            MEJORAS_AVION.forEach(m => { if (typeof d[m] !== 'number') d[m] = 0; });
        });
        if (!estado.competitivo || typeof estado.competitivo !== 'object') estado.competitivo = { mmr: 1000, medallas: [], proximas: [] };
        ['NAVE_CONDOR_X', 'NAVE_F35', 'SKIN_ESTANDAR', 'PODER_EMP', 'ESQUEMA_LISO', 'STICKER_NINGUNO'].forEach(id => { if (!estado.comprados.includes(id)) estado.comprados.push(id); });
        if (!estado.comprados.includes(estado.aeronaveEquipada)) estado.aeronaveEquipada = 'NAVE_CONDOR_X';
        if (!estado.comprados.includes(estado.skinEquipada)) estado.skinEquipada = 'SKIN_ESTANDAR';
        if (!estado.comprados.includes(estado.poderEquipado)) estado.poderEquipado = 'PODER_EMP';
        const anteriores = estado.personalizaciones || {}; estado.personalizaciones = {};
        IDS_AVIONES.filter(id => estado.comprados.includes(id)).forEach(id => {
            const p = normalizarPersonalizacion(anteriores[id]);
            if (!estado.comprados.includes(p.esquema)) p.esquema = 'ESQUEMA_LISO';
            if (!estado.comprados.includes(p.sticker)) p.sticker = 'STICKER_NINGUNO';
            estado.personalizaciones[id] = p;
        });
    }

    function asegurarNombreUnico() {
        if (estado.nombrePiloto && estado.nombrePiloto !== 'CÓNDOR-01') return false;
        estado.nombrePiloto = 'CÓNDOR-' + crypto.randomUUID().replace(/-/g,'').slice(0,8).toUpperCase();
        return true;
    }

    // ========================================================================
    // PUENTE CON C# WEBVIEW2 Y PERSISTENCIA
    // ========================================================================
    function enviarComandoNativo(accion, datos = {}) {
        try {
            if (window.chrome && window.chrome.webview) {
                window.chrome.webview.postMessage(JSON.stringify({ accion, ...datos }));
            }
        } catch (e) { }
    }

    const CLAVE_LOCAL = 'condor_tactico_3d_estado';

    // El host recibe preferencias, nunca saldos o progreso como snapshots del cliente.
    function estadoParaGuardar() {
        return {
            aeronaveEquipada: estado.aeronaveEquipada,
            skinEquipada: estado.skinEquipada,
            poderEquipado: estado.poderEquipado,
            config: estado.config,
            redPermitida: !!estado.redPermitida
        };
    }

    function guardarEstadoLocal() {
        if (conBaseDatos()) {
            if (sesion.iniciada) enviarComandoNativo('guardarEstado', { estado: estadoParaGuardar() });
            return;
        }
        try {
            localStorage.setItem(CLAVE_LOCAL, JSON.stringify(estado));
        } catch (e) { }
    }

    // Progreso guardado antes de las cuentas (v5.1): se traspasa a la primera cuenta del equipo
    function leerProgresoAntiguo() {
        try {
            const g = localStorage.getItem(CLAVE_LOCAL);
            return g ? JSON.parse(g) : null;
        } catch (e) { return null; }
    }

    // Precios oficiales del servidor (lo que se cobra); aquí solo quedan textos y colores
    function sincronizarCatalogo(tabla) {
        if (!Array.isArray(tabla)) return;
        tabla.forEach(t => {
            let art = articulo(t.id);
            if (!art && t.categoria === 'Apariencia' && typeof t.nombre === 'string' && typeof t.color === 'number') {
                art = { soloRecompensa: !!t.soloRecompensa, id: t.id, nombre: t.nombre, categoria: 'Apariencia', precio: 0, color: t.color, desc: t.desc || 'Distintivo de maestría' };
                catalogoArticulos.push(art);
            }
            if (!art) return;
            art.soloRecompensa = !!t.soloRecompensa;
            if (art.categoria === 'Mejora') { art.precioBase = t.precioBase; art.nivelMax = t.nivelMax; art.porAvion = !!t.porAvion; }
            else art.precio = t.precio;
        });
    }

    function aplicarPerfil(perfil) {
        if (!perfil) return;
        const red = estado.red;
        const base = crearEstadoInicial();
        estado = Object.assign(base, perfil, { red });
        estado.config = Object.assign({}, CONFIG_POR_DEFECTO, perfil.config || {});
        normalizarInventario();
        sincronizarEquipamientoSala();
    }

    function cargarEstadoInicial() {
        if (!conBaseDatos()) {
            // Modo navegador (sin el juego nativo): progreso en localStorage, como antes
            const parsed = leerProgresoAntiguo();
            if (parsed) {
                estado = Object.assign(estado, parsed);
                estado.config = Object.assign({}, CONFIG_POR_DEFECTO, estado.config || {});
            }
            sesion.pendiente = false;
            estado.invitado=true;entradaConfirmada=!!(estado.entradaConfirmada||estado.prologoCompletado);
            normalizarInventario();
            if (asegurarNombreUnico()) guardarEstadoLocal();
            return;
        }

        window.chrome.webview.addEventListener('message', ev => {
            try {
                const msg = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data;
                procesarMensajeNativo(msg);
            } catch (e) { console.error('[Interfaz] Mensaje nativo:', e); }
        });
        enviarComandoNativo('solicitarEstadoInicial');
    }

    const menuVisible = () => !document.getElementById('capa-menu-principal').classList.contains('oculta');

    function procesarMensajeNativo(msg) {
        if (!msg || !msg.tipo) return;
        switch (msg.tipo) {
            case 'estadoSesion': {
                sincronizarCatalogo(msg.catalogo);
                sesion.pendiente = false;
                sesion.rutaBaseDatos = msg.rutaBaseDatos || '';
                if(Array.isArray(msg.cuentas))sesion.cuentas=msg.cuentas;
                if(typeof msg.hayCuentas==='boolean')sesion.hayCuentas=msg.hayCuentas;
                if (msg.sesion === 'iniciada' && msg.perfil) {
                    const eraNueva = !sesion.iniciada;
                    sesion.iniciada = true;
                    aplicarPerfil(msg.perfil);
                    // Una sesión restaurada sin la marca explícita de invitado es una cuenta.
                    estado.invitado = msg.perfil.invitado === true;
                    sesion.cuentaRegistrada = !estado.invitado;
                    if(!estado.invitado){entradaConfirmada=true;finalizarSolicitudCuenta();for(const id of ['cta-contrasena','cta-repetir']){const campo=document.getElementById(id);if(campo)campo.value='';}}
                    if (!estado.invitado && prologoPendiente) { partidaActivaId = null; volverAlMenuPrincipal(); }
                    if (['cuenta','bienvenida'].includes(seccionModalActual) && (!estado.invitado||entradaInvitadoSolicitada)) {
                        seccionModalActual = null;
                        document.getElementById('contenedor-modal').classList.add('oculta');
                    }
                    refrescarMenuPrincipal();
                    if (eraNueva) mostrarToast(estado.invitado ? 'Tu progreso de invitado se guarda en este equipo.' : (msg.mensaje || `¡Bienvenido de vuelta, ${estado.nombrePiloto}!`));
                    if(entradaInvitadoSolicitada)jugarComoInvitado();else if(eraNueva)comprobarPrimerInicio();
                } else {
                    sesion.iniciada = false;
                    sesion.cuentaRegistrada = false;
                    sesion.cuentas = Array.isArray(msg.cuentas) ? msg.cuentas : [];
                    sesion.hayCuentas = !!msg.hayCuentas;
                    if (salaMultijugador) salirDeSala();
                    estado = Object.assign(crearEstadoInicial(), { red: estado.red });
                    refrescarMenuPrincipal();
                    if (msg.mensaje) mostrarToast(msg.mensaje);
                    entradaConfirmada=false;if(menuVisible())abrirModal('bienvenida');
                }
                break;
            }
            case 'clasificacion':
                procesarClasificacion(msg);
                break;
            case 'resultadoAccionPerfil': {
                const accion = msg.accion || accionProgresoPendiente;
                const navePersonalizada = personalizacionPendiente && personalizacionPendiente.nave;
                if (accion === 'guardarPersonalizacion') personalizacionPendiente = null;
                if (accionProgresoPendiente === accion) accionProgresoPendiente = null;
                accionesProgresoEnCurso.delete(accion);
                if (msg.perfil) aplicarPerfil(msg.perfil);
                refrescarMenuPrincipal();
                if (msg.mensaje) mostrarToast(msg.mensaje);
                const vistaRelacionada = { guardarLoadout: 'loadouts', equiparLoadout: 'loadouts', elegirContrato: 'contratos', iniciarExpedicion: 'expedicion', elegirVentajaExpedicion: 'expedicion', abandonarExpedicion: 'expedicion' }[accion];
                if (seccionModalActual === 'operaciones' && ultimaOperacion === vistaRelacionada) renderizarOperaciones(ultimaOperacion);
                if (msg.ok && (accion === 'iniciarExpedicion' || accion === 'elegirVentajaExpedicion')) continuarExpedicion();
                if (accion === 'guardarPersonalizacion' && galeriaFlota) {
                    if (msg.ok && galeriaFlota.id === navePersonalizada) { galeriaFlota.personalizacion = obtenerPersonalizacionAvion(navePersonalizada); previsualizarPersonalizacion(); }
                    actualizarPersonalizacionGaleria();
                }
                break;
            }
            case 'resultadoCuenta':
                finalizarSolicitudCuenta();
                if (!msg.ok) mostrarErrorCuenta(msg.campo, msg.mensaje);
                break;
            case 'resultadoCompra':
                compraEnCurso = false;
                if (msg.perfil) aplicarPerfil(msg.perfil);
                sonar(msg.ok ? (msg.accion?.startsWith('comprar')?'compra':'item') : 'error');
                refrescarMenuPrincipal();
                if (msg.ok) {
                    const art = articulo(msg.id) || {};
                    const texto = art.categoria === 'Mejora'
                        ? `${art.nombre}: nivel ${nivelMejora(msg.id, msg.nave)}${art.porAvion ? ' en ' + nombreAvion(msg.nave) : ''}`
                        : ['Esquema', 'Sticker'].includes(art.categoria) ? `Compraste ${art.nombre}` : `Compraste y equipaste ${art.nombre || 'el artículo'}`;
                    mostrarToast(texto);
                } else {
                    mostrarToast(msg.mensaje || 'No se pudo completar la compra');
                }
                if (seccionModalActual === 'tienda') renderizarModalTienda(ultimaCategoriaTienda);
                if (galeriaFlota) actualizarPersonalizacionGaleria();
                break;
            case 'resultadoRegalo':
                regaloEnCurso = false;
                if (msg.perfil) aplicarPerfil(msg.perfil);
                refrescarMenuPrincipal();
                mostrarToast(msg.mensaje || (msg.ok ? `Regalo del día: +${msg.premio} monedas` : 'No se pudo reclamar el regalo'));
                break;
            case 'resultadoPartidaRegistrado':
                if (msg.perfil) aplicarPerfil(msg.perfil);
                if (msg.datos) {
                    if (msg.datos.competitivo) estado.competitivo = msg.datos.competitivo;
                    if (msg.datos.historial) estado.historial = msg.datos.historial;
                    if (!msg.datos.partidaId || msg.datos.partidaId === partidaActivaId) {
                        mostrarResultadoCompetitivo(msg.datos);
                        mostrarPremiosRegistrados(msg.datos);
                    }
                    refrescarMenuPrincipal();
                }
                break;
            case 'resultadoNombre':
                if (msg.ok) {
                    estado.nombrePiloto = msg.nombrePiloto;
                    refrescarMenuPrincipal();
                    mostrarToast('Nombre actualizado');
                } else {
                    mostrarToast(msg.mensaje || 'No se pudo cambiar el nombre');
                }
                break;
            case 'resultadoContrasena':
                mostrarToast(msg.ok ? 'Contraseña actualizada' : (msg.mensaje || 'No se pudo cambiar la contraseña'));
                if (msg.ok && seccionModalActual === 'ajustes') renderizarModalAjustes('cuenta');
                break;
            case 'errorBaseDatos':
                finalizarSolicitudCuenta();personalizacionPendiente=null;
                accionProgresoPendiente = null;
                accionesProgresoEnCurso.clear();
                regaloEnCurso = false;
                compraEnCurso = false;
                sesion.pendiente = false;
                refrescarMenuPrincipal();
                if(galeriaFlota)actualizarPersonalizacionGaleria();
                const pendiente = document.getElementById('fin-monedas');
                if (pendiente && pendiente.textContent.includes('Guardando')) pendiente.textContent = 'No se pudo guardar el resultado';
                mostrarToast(msg.mensaje || 'Error de la base de datos');
                console.error('[Base de datos]', msg.mensaje, msg.ruta);
                break;
            case 'estadoRed':
                if (!msg.red) break;
                if (consentimientoRonda && msg.red.proximaPartidaId && consentimientoRonda.rondaId !== msg.red.proximaPartidaId) consentimientoRonda = null;
                if (msg.red.errorConexion && msg.red.errorConexion !== estado.red.errorConexion) mostrarToast(msg.red.errorConexion);
                estado.red = Object.assign(estado.red, msg.red);
                actualizarListaLobbyRed();
                actualizarIndicadoresRed();
                if (msg.red.paquetes && msg.red.paquetes.length > 0) {
                    procesarPaquetesLobby(msg.red.paquetes);
                    if (window.Motor3D && window.Motor3D.sincronizarRed) {
                        window.Motor3D.sincronizarRed(msg.red.paquetes, msg.red.modalidad);
                    }
                }
                break;
        }
    }

    // ------------------------------------------------------------------------
    // CUENTA: INICIAR SESIÓN / CREAR CUENTA
    // ------------------------------------------------------------------------
    function renderizarCuenta(vista) {
        vista = vista || 'acceso';
        crearPestanas(pestanasModal(), [
            { id: 'acceso', ico: 'usuario', texto: 'Iniciar sesión' },
            { id: 'registro', ico: 'check', texto: 'Crear cuenta' }
        ], vista, renderizarCuenta);
        const cuerpo = cuerpoModal();
        const legado = !sesion.hayCuentas && leerProgresoAntiguo();
        const cuentas = sesion.cuentas || [];
        const campo = (id, etiqueta, tipo, extra = '') => `
            <div class="campo">
                <label for="cta-${id}">${etiqueta}</label>
                <input id="cta-${id}" class="entrada" type="${tipo}" autocomplete="off" spellcheck="false" ${extra} />
                <small class="ayuda" data-error="${id}"></small>
            </div>`;
        cuerpo.innerHTML = `
            <div class="cuenta">
                <div class="cuenta-lado">
                    <img class="bienvenida-logo" src="assets/logo.png" alt="" />
                    <h2>${vista==='acceso'?'Iniciar sesión':'Crear cuenta'}</h2>
                    <p>${vista==='acceso'?'Accede al progreso de tu cuenta en este equipo.':'Tu progreso actual de invitado se conservará al crear la cuenta.'}</p>
                    ${!conBaseDatos()?'<p class="aviso-caja">Las cuentas están disponibles en la aplicación de Windows. Aquí puedes jugar como invitado.</p>':''}
                    ${cuentas.length ? `<span class="etiqueta">Pilotos en este equipo</span>
                    <div class="cuenta-lista">${cuentas.map(c => `<button class="cuenta-chip" data-usuario="${escapar(c.usuario)}">${ico('usuario')}<span><strong>${escapar(c.nombrePiloto)}</strong><small>${escapar(c.usuario)} · ${escapar((c.rango && c.rango.nombre) || '')}</small></span></button>`).join('')}</div>` : ''}
                </div>
                <form class="cuenta-formulario" id="cta-form" autocomplete="off" onsubmit="return false">
                    ${vista === 'acceso'
                        ? campo('usuario', 'Usuario', 'text', 'maxlength="20"') + campo('contrasena', 'Contraseña', 'password', 'maxlength="64"')
                        : campo('usuario', 'Usuario (para iniciar sesión)', 'text', 'maxlength="20" placeholder="p. ej. condor_01"')
                          + campo('piloto', 'Nombre de piloto (lo ven los demás)', 'text', 'maxlength="16"')
                          + campo('contrasena', 'Contraseña (mínimo 6 caracteres)', 'password', 'maxlength="64"')
                          + campo('repetir', 'Repite la contraseña', 'password', 'maxlength="64"')}
                    <label class="casilla"><input id="cta-recordar" type="checkbox" checked /><span>Recordarme en este equipo</span></label>
                    ${vista === 'registro' && legado ? `<div class="aviso-caja">${ico('check')}<span>Se traspasará a esta cuenta el progreso que ya tenías guardado en este equipo (${formatoNumero(legado.monedas || 0)} monedas).</span></div>` : ''}
                    <button id="cta-enviar" class="boton primario bloque" data-vista="${vista}" type="button" ${!conBaseDatos()||cuentaEnCurso?'disabled':''}>${ico(vista === 'acceso' ? 'jugar' : 'check')}<span>${vista==='acceso'?'Iniciar sesión':'Crear cuenta'}</span></button>
                    <button id="cta-invitado" type="button" class="boton fantasma bloque" ${cuentaEnCurso?'disabled':''}>Jugar como invitado</button>
                    <p class="cuenta-alterno">${vista === 'acceso' ? '¿Primera vez? <button type="button" data-ir="registro">Crea tu cuenta</button>' : '¿Ya tienes cuenta? <button type="button" data-ir="acceso">Inicia sesión</button>'}</p>
                </form>
            </div>`;
        const $ = (id) => document.getElementById('cta-' + id);
        cuerpo.querySelectorAll('[data-ir]').forEach(b => { b.onclick = () => { sonar('click'); renderizarCuenta(b.dataset.ir); }; });
        cuerpo.querySelectorAll('[data-usuario]').forEach(b => {
            b.onclick = () => {
                sonar('click');
                if (vista !== 'acceso') renderizarCuenta('acceso');
                $('usuario').value = b.dataset.usuario;
                $('contrasena').focus();
            };
        });
        cuerpo.querySelectorAll('input').forEach(inp => {
            inp.oninput = () => limpiarErroresCuenta();
            inp.onkeydown = (e) => { if (e.key === 'Enter') enviar(); };
        });
        const enviar = () => {
            if(cuentaEnCurso||!conBaseDatos())return;
            limpiarErroresCuenta();
            const usuario = $('usuario').value.trim();
            const contrasena = $('contrasena').value;
            const recordar = $('recordar').checked;
            if (usuario.length < 3) return mostrarErrorCuenta('usuario', 'Escribe tu usuario (mínimo 3 caracteres).');
            if (contrasena.length < (vista === 'acceso' ? 1 : 6)) return mostrarErrorCuenta('contrasena', vista === 'acceso' ? 'Escribe tu contraseña.' : 'La contraseña debe tener al menos 6 caracteres.');
            let accion,datos;
            if (vista === 'acceso') {
                accion='iniciarSesion';datos={usuario,contrasena,recordar};
            } else {
                const piloto = limpiarNombre($('piloto').value);
                if (piloto.length < 3) return mostrarErrorCuenta('piloto', 'El nombre de piloto debe tener entre 3 y 16 caracteres.');
                if ($('repetir').value !== contrasena) return mostrarErrorCuenta('repetir', 'Las contraseñas no coinciden.');
                datos = { usuario, contrasena, nombrePiloto: piloto, recordar };
                if (legado) datos.legado = legado;
                accion='registrarCuenta';
            }
            cuentaEnCurso=true;const btn=$('enviar');btn.disabled=true;btn.textContent=vista==='acceso'?'Iniciando sesión…':'Creando cuenta…';$('invitado').disabled=true;
            enviarComandoNativo(accion,datos);
        };
        $('enviar').onclick=enviar;$('invitado').onclick=jugarComoInvitado;
        if(vista==='registro'&&estado.invitado)$('piloto').value=estado.nombrePiloto;
        const formulario=$('form');setTimeout(()=>{if(seccionModalActual==='cuenta'&&formulario===document.getElementById('cta-form')&&!formulario.contains?.(document.activeElement)){const u=$('usuario');(u.value?$('contrasena'):u).focus();}},60);
        if (vista === 'acceso' && cuentas.length === 1) $('usuario').value = cuentas[0].usuario;
    }

    function finalizarSolicitudCuenta(){
        cuentaEnCurso=false;const boton=document.getElementById('cta-enviar'),invitado=document.getElementById('cta-invitado');
        if(boton){boton.disabled=!conBaseDatos();boton.textContent=boton.dataset.vista==='registro'?'Crear cuenta':'Iniciar sesión';}
        if(invitado)invitado.disabled=false;
    }

    function limpiarErroresCuenta() {
        document.querySelectorAll('.cuenta [data-error]').forEach(el => { el.textContent = ''; el.classList.remove('error'); });
        document.querySelectorAll('.cuenta .entrada.error').forEach(el => el.classList.remove('error'));
    }

    function mostrarErrorCuenta(campo, mensaje) {
        sonar('peligro');
        const el = document.querySelector(`.cuenta [data-error="${campo}"]`) || document.querySelector('.cuenta [data-error="usuario"]');
        if (el) { el.textContent = mensaje; el.classList.add('error'); }
        const inp = document.getElementById('cta-' + campo);
        if (inp) { inp.classList.add('error'); inp.focus(); }
        const btn = document.getElementById('cta-enviar');
        if (btn) btn.disabled = false;
        if (!el) mostrarToast(mensaje);
    }

    function cerrarSesion() {
        borradoresLoadout = {};
        entradaConfirmada=false;
        if (!conBaseDatos()) return;
        if (salaMultijugador) salirDeSala();
        sonar('click');
        enviarComandoNativo('cerrarSesion', { estado: estadoParaGuardar() });
        sesion.iniciada = false;sesion.pendiente=true;
    }

    // ------------------------------------------------------------------------
    // RANGO COMPETITIVO (mismas ligas que Datos/SistemaRango.cs)
    // ------------------------------------------------------------------------
    const LIGAS = [
        ['Bronce', 0, '#c77b48'], ['Plata', 900, '#b8c6d6'], ['Oro', 1100, '#ffc23d'], ['Platino', 1300, '#5ee6d0'],
        ['Diamante', 1500, '#6fb8ff'], ['Élite Cóndor', 1700, '#c77dff'], ['Leyenda Andina', 1900, '#ff5470']
    ];

    function rangoDesdeMmr(mmr) {
        mmr = Math.max(0, mmr | 0);
        let i = 0;
        LIGAS.forEach((l, k) => { if (mmr >= l[1]) i = k; });
        if (i === LIGAS.length - 1) return { nombre: LIGAS[i][0], color: LIGAS[i][2] };
        const inicio = i === 0 ? 600 : LIGAS[i][1];
        const tramo = (LIGAS[i + 1][1] - inicio) / 3;
        const div = mmr < inicio + tramo ? 'III' : (mmr < inicio + tramo * 2 ? 'II' : 'I');
        return { nombre: `${LIGAS[i][0]} ${div}`, color: LIGAS[i][2] };
    }

    function rangoPropio() {
        const c = estado.competitivo || {};
        if (c.rango) return c.rango;
        const r = rangoDesdeMmr(c.mmr ?? 1000);
        return { nombre: r.nombre, color: r.color, calibrando: false };
    }

    function insigniaRangoHtml(rango, mmr, pequena = true) {
        if (!rango) return '';
        return `<span class="insignia-mmr ${pequena ? '' : 'grande'}" style="--liga:${rango.color || '#a2b4c9'}">${ico('logros')}<span>${escapar(rango.nombre)}${mmr ? ` · ${mmr}` : ''}</span></span>`;
    }

    // ========================================================================
    // PROGRESO DEL PILOTO
    // ========================================================================
    function calcularNivelJugador() {
        return 1 + Math.floor(Math.sqrt(Math.max(0, estado.xp) / 120));
    }

    function obtenerRangoAmigable(nivel) {
        return RANGOS[Math.min(RANGOS.length - 1, nivel - 1)];
    }

    function progresoNivel() {
        const niv = calcularNivelJugador();
        const xpBase = (niv - 1) * (niv - 1) * 120;
        const xpMeta = niv * niv * 120;
        return { niv, xpBase, xpMeta, pct: Math.max(0, Math.min(100, ((estado.xp - xpBase) / Math.max(1, xpMeta - xpBase)) * 100)) };
    }

    function obtenerColorSkinActual() {
        const item = articulo(estado.skinEquipada);
        return item ? item.color : 0x87939d;
    }

    function fechaDiaLocal(fecha = new Date()) {
        return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
    }

    function regaloDisponible() {
        return estado.ultimoDiaRecompensa !== fechaDiaLocal();
    }

    // Nivel de una mejora en un avión concreto (las mejoras son individuales por avión)
    function nivelMejora(idMejora, nave) {
        if (idMejora === 'MEJORA_ECONOMIA') return estado.mejoras.MEJORA_ECONOMIA || 0;
        const d = estado.mejorasNave[nave || estado.aeronaveEquipada];
        return d ? (d[idMejora] || 0) : 0;
    }

    // Casco y escudo base que cada avión suma sobre los valores comunes
    const BONOS_AVION = {
        NAVE_CONDOR_X: { vida: 20, escudo: 0 }, NAVE_F35: { vida: 0, escudo: 0 }, NAVE_F22: { vida: 12, escudo: 15 }, NAVE_B2: { vida: 0, escudo: 25 },
        NAVE_HALCON: { vida: -25, escudo: -10 }, NAVE_VIBORA: { vida: 0, escudo: 10 }, NAVE_TITAN: { vida: 60, escudo: 30 }, NAVE_VALKIRIA: { vida: 25, escudo: 25 }
    };

    function estadisticasAvion(naveId) {
        const nave = naveId || estado.aeronaveEquipada;
        const compartidos = window.FlotaCondor && window.FlotaCondor.bonos[nave];
        const bono = compartidos ? { vida: compartidos[0], escudo: compartidos[1] } : (BONOS_AVION[nave] || BONOS_AVION.NAVE_F35);
        const nBlindaje = nivelMejora('MEJORA_BLINDAJE', nave);
        const nEscudo = nivelMejora('MEJORA_ESCUDO', nave);
        const nMotor = nivelMejora('MEJORA_MOTOR', nave);
        const nCanon = nivelMejora('MEJORA_CANON', nave);
        return {
            vida: 100 + nBlindaje * 20 + bono.vida,
            escudo: 50 + nEscudo * 15 + bono.escudo,
            velocidad: 21 * (1 + nMotor * 0.1),
            cadencia: 1 + nCanon * 0.15,
            nBlindaje,
            nEscudo,
            nMotor,
            nCanon
        };
    }

    // Resumen corto de las mejoras de un avión (sala de espera, hangar)
    function resumenMejorasHtml(nave) {
        const s = estadisticasAvion(nave);
        const total = s.nBlindaje + s.nEscudo + s.nMotor + s.nCanon;
        if (!total) return '<small class="mejoras-resumen vacio">Sin mejoras</small>';
        return `<small class="mejoras-resumen">${[['Blindaje', s.nBlindaje], ['Escudo', s.nEscudo], ['Motor', s.nMotor], ['Cañón', s.nCanon]].filter(x => x[1] > 0).map(([n, v]) => `${n} ${v}`).join(' · ')}</small>`;
    }

    // ========================================================================
    // MENÚ PRINCIPAL Y HANGAR 3D
    // ========================================================================
    // El hangar, la sala y el motor consumen la misma selección de equipamiento.
    function sincronizarEquipamientoSala() {
        if (!salaMultijugador || partidaRedEnCurso) return;
        const yo = jugadorLocalSala();
        if (!yo) return;
        const color = obtenerColorSkinActual();
        const personalizacion = obtenerPersonalizacionAvion();
        if (yo.nave === estado.aeronaveEquipada && yo.color === color && JSON.stringify(yo.personalizacion) === JSON.stringify(personalizacion)) return;
        yo.personalizacion = personalizacion;
        yo.nave = estado.aeronaveEquipada;
        yo.color = color;
        yo.listo = false;
        enviarPresencia();
        if (seccionModalActual === 'multijugador') renderizarSalaEspera();
    }

    function refrescarMenuPrincipal() {
        sincronizarEquipamientoSala();
        aplicarAccesibilidad();
        if (window.MusicaCondor) window.MusicaCondor.configurar((estado.config.volumenMusica ?? 25) / 100, !!estado.config.audioSilenciado);
        actualizarObjetivosMenu();
        const { niv, pct } = progresoNivel();
        document.getElementById('ui-nombre-piloto').textContent = conBaseDatos() && !sesion.iniciada ? 'Sin sesión' : estado.nombrePiloto;
        document.getElementById('ui-rango-piloto').textContent = `${estado.invitado?'Invitado · ':''}Nivel ${niv} · ${obtenerRangoAmigable(niv)}`;
        const elMmr = document.getElementById('ui-mmr-piloto');
        if (elMmr) {
            const r = rangoPropio();
            elMmr.innerHTML = insigniaRangoHtml(r, r.calibrando ? 0 : (estado.competitivo.mmr ?? 1000));
            elMmr.title = r.calibrando ? `Juega ${r.partidasParaRango} partidas competitivas más para obtener tu rango` : 'Rango competitivo (MMR)';
        }
        document.getElementById('ui-barra-xp').style.width = Math.max(4, pct) + '%';
        document.getElementById('ui-monedas-top').textContent = formatoNumero(estado.monedas);

        const btnRegalo = document.getElementById('btn-regalo-diario');
        if (btnRegalo) {
            btnRegalo.classList.toggle('disponible', regaloDisponible());
            btnRegalo.title = 'Se renueva a medianoche según la fecha local del equipo. La racha requiere días consecutivos.';
            btnRegalo.disabled = regaloEnCurso || (conBaseDatos() && !sesion.iniciada);
        }

        const siguiente = misionesCampana[Math.min(9, Math.max(0, estado.nivelMaxCampana - 1))];
        const elSiguiente = document.getElementById('menu-siguiente-mision');
        if (elSiguiente) elSiguiente.textContent = 'Intercepción sobre el Titicaca';

        const naveInfo = articulo(estado.aeronaveEquipada) || catalogoArticulos[0];
        const skinInfo = articulo(estado.skinEquipada) || articulo('SKIN_ESTANDAR');
        const poderInfo = articulo(estado.poderEquipado) || articulo('PODER_EMP');
        const identidad = datosAvionMundo(estado.aeronaveEquipada);
        document.getElementById('hangar-codigo-serie').textContent = identidad ? identidad.generacion : 'Escuadrón Cóndor';
        document.getElementById('hangar-nombre-nave').textContent = identidad ? identidad.nombre : naveInfo.nombre;
        document.getElementById('hangar-sub-nave').textContent = `${skinInfo.nombre} · ${poderInfo.nombre}`;

        const s = estadisticasAvion();
        document.getElementById('stat-txt-vida').textContent = s.vida;
        document.getElementById('stat-bar-vida').style.width = Math.min(100, (s.vida / 260) * 100) + '%';
        document.getElementById('stat-txt-escudo').textContent = s.escudo;
        document.getElementById('stat-bar-escudo').style.width = Math.min(100, (s.escudo / 155) * 100) + '%';
        document.getElementById('stat-txt-vel').textContent = (100 + s.nMotor * 10) + '%';
        document.getElementById('stat-bar-vel').style.width = (50 + s.nMotor * 10) + '%';
        document.getElementById('stat-txt-fuego').textContent = (100 + s.nCanon * 15) + '%';
        document.getElementById('stat-bar-fuego').style.width = (50 + s.nCanon * 10) + '%';

        if (window.Motor3D) {
            if (!galeriaFlota) window.Motor3D.actualizarNaveHangar3D(estado.aeronaveEquipada, obtenerColorSkinActual(), obtenerPersonalizacionAvion());
            window.Motor3D.configurarPreferencias(
                (estado.config.volumenEfectos ?? 80) / 100,
                !!estado.config.audioSilenciado,
                !!estado.config.controlRaton,
                {
                    ...estado.config,
                    dificultad: estado.config.dificultad || 'normal',
                    calidadGrafica: calidadEfectiva(),
                    intensidadCinematica: estado.config.intensidadCinematica ?? 80,
                    reducirMovimiento: !!estado.config.reducirMovimiento,
                    reducirDestellos: !!estado.config.reducirDestellos,
                    altoContraste: !!estado.config.altoContraste,
                    intensidadSacudida: typeof estado.config.intensidadSacudida === 'number' ? estado.config.intensidadSacudida : 1.0,
                    invertirCabeceo: !!estado.config.invertirCabeceo
                }
            );
        }
    }

    function cambiarNaveRapidoHangar() {
        sonar('click');
        const navesDisponibles = IDS_AVIONES.filter(id => estado.comprados.includes(id));
        const idx = navesDisponibles.indexOf(estado.aeronaveEquipada);
        estado.aeronaveEquipada = navesDisponibles[(idx + 1) % navesDisponibles.length];
        guardarEstadoLocal();
        refrescarMenuPrincipal();
    }

    function reclamarRecompensaDiaria() {
        if (conBaseDatos()) {
            if (!sesion.iniciada || regaloEnCurso) return;
            regaloEnCurso = true;
            enviarComandoNativo('reclamarRegaloDiario');
            refrescarMenuPrincipal();
            return;
        }
        if (!regaloDisponible()) {
            sonar('click');
            mostrarToast('Ya recibiste el regalo de hoy. Vuelve mañana.');
            return;
        }
        sonar('item');
        const ahora = new Date();
        const hoy = fechaDiaLocal(ahora);
        const ayer = fechaDiaLocal(new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() - 1));
        estado.rachaDias = estado.ultimoDiaRecompensa === ayer ? (estado.rachaDias || 0) + 1 : 1;
        estado.ultimoDiaRecompensa = hoy;
        const premio = 200 + Math.min(300, (estado.rachaDias - 1) * 50);
        estado.monedas += premio;
        estado.xp += 100;
        guardarEstadoLocal();
        refrescarMenuPrincipal();
        mostrarToast(`Regalo del día ${estado.rachaDias}: +${premio} monedas y +100 XP`);
        if (seccionModalActual === 'progreso') renderizarModalProgreso('rango');
    }

    // ========================================================================
    // VENTANA MODAL
    // ========================================================================
    const SECCIONES = {
        casual: { ico: 'campana', titulo: 'Campaña' },
        multijugador: { ico: 'multijugador', titulo: 'Multijugador' },
        bienvenida: { ico: 'usuario', titulo: 'Cóndor Táctico' },
        cuenta: { ico: 'usuario', titulo: 'Cuenta de piloto' },
        tienda: { ico: 'tienda', titulo: 'Tienda' },
        inventario: { ico: 'hangar', titulo: 'Hangar' },
        progreso: { ico: 'logros', titulo: 'Progreso' },
        ajustes: { ico: 'ajustes', titulo: 'Ajustes' },
        operaciones: { ico: 'mapa', titulo: 'Centro de operaciones' }
    };

    function abrirModal(seccion, subseccion) {
        if (galeriaFlota) cerrarGaleriaFlota(false);
        sonar('click');
        if (conBaseDatos() && !sesion.iniciada && seccion !== 'cuenta') {
            if (sesion.pendiente) { mostrarToast('Conectando con la base de datos…'); return; }
            seccion = 'cuenta'; subseccion = undefined;
        }
        if (seccion === 'logros') { seccion = 'progreso'; subseccion = 'logros'; }
        seccionModalActual = seccion;
        const contenedor = document.getElementById('contenedor-modal');
        if(contenedor.classList.contains('oculta')) focoAntesModal=document.activeElement;
        contenedor.dataset.seccion = seccion;
        delete contenedor.dataset.vista;
        contenedor.classList.toggle('entrada-inicial',seccion==='bienvenida');
        const info = SECCIONES[seccion] || SECCIONES.casual;
        document.getElementById('modal-titulo').innerHTML = `${ico(info.ico)}<span>${info.titulo}</span>`;
        document.getElementById('contenedor-modal').classList.toggle('obligatorio', seccion === 'bienvenida' || seccion === 'cuenta');
        document.getElementById('contenedor-modal').classList.remove('oculta');

        if (seccion === 'casual') renderizarModalCasual(subseccion || 'misiones');
        else if (seccion === 'multijugador') abrirMultijugador(subseccion);
        else if (seccion === 'bienvenida') renderizarBienvenida();
        else if (seccion === 'cuenta') renderizarCuenta(subseccion);
        else if (seccion === 'tienda') renderizarModalTienda(subseccion || 'Aeronave');
        else if (seccion === 'inventario') renderizarModalInventario(subseccion || 'Aeronave');
        else if (seccion === 'progreso') renderizarModalProgreso(subseccion || 'rango');
        else if (seccion === 'ajustes') renderizarModalAjustes(null);
        else if (seccion === 'operaciones') renderizarOperaciones(subseccion || 'entrenamiento');
        if(!contenedor.contains(document.activeElement)) contenedor.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
    }

    function cerrarModal() {
        if (cancelarCapturaTecla) cancelarCapturaTecla();
        if (!seccionModalActual) return;
        if (seccionModalActual === 'bienvenida') return; // Elegir una entrada antes de jugar.
        if (seccionModalActual === 'cuenta' && conBaseDatos() && !sesion.iniciada) return; // hay que iniciar sesión
        sonar('click');
        seccionModalActual = null;
        document.getElementById('contenedor-modal').classList.add('oculta');
        if(focoAntesModal?.isConnected) focoAntesModal.focus({preventScroll:true});
        focoAntesModal=null;
    }

    const pestanasModal = () => document.getElementById('modal-pestanas');
    const cuerpoModal = () => {
        const c = document.getElementById('modal-cuerpo');
        c.scrollTop = 0;
        return c;
    };

    // ------------------------------------------------------------------------
    // 1. CAMPAÑA
    // ------------------------------------------------------------------------
    function renderizarModalCasual(pestana) {
        crearPestanas(pestanasModal(), [
            { id: 'misiones', ico: 'mapa', texto: 'Misiones' },
            { id: 'entrenamiento', ico: 'diana', texto: 'Entrenamiento' }
        ], pestana, renderizarModalCasual);
        const cuerpo = cuerpoModal();

        if (pestana === 'entrenamiento') {
            cuerpo.innerHTML = `
                <div class="grilla anchas">
                    <div class="tarjeta">
                        <div class="tarjeta-cabecera"><span class="insignia acento">${ico('diana')} Tutorial</span><span class="insignia">5 pasos</span></div>
                        <h3 class="tarjeta-titulo">Aprende a pilotar</h3>
                        <p class="tarjeta-texto">Movimiento, disparo, suministros y superpoder, paso a paso y sin presión.</p>
                        <div class="tarjeta-pie"><button class="boton secundario" data-accion="tutorial">${ico('jugar')}<span>Empezar tutorial</span></button></div>
                    </div>
                    <div class="tarjeta">
                        <div class="tarjeta-cabecera"><span class="insignia oro">${ico('velocidad')} Batalla libre</span><span class="insignia">8 oleadas</span></div>
                        <h3 class="tarjeta-titulo">Partida rápida</h3>
                        <p class="tarjeta-texto">Acción directa sin jefe final, ideal para probar aviones y mejoras.</p>
                        <div class="tarjeta-pie"><button class="boton secundario" data-accion="libre">${ico('jugar')}<span>Jugar ahora</span></button></div>
                    </div>
                </div>`;
            cuerpo.querySelector('[data-accion="tutorial"]').onclick = () => lanzarPartida('TutorialInteractivo', 1);
            cuerpo.querySelector('[data-accion="libre"]').onclick = () => lanzarPartida('BatallaLibre', 1);
            return;
        }

        const totalEstrellas = Object.values(estado.estrellasNivel).reduce((a, b) => a + b, 0);
        const siguiente = Math.min(10, estado.nivelMaxCampana);
        const cabecera = document.createElement('div');
        cabecera.className = 'aviso-caja';
        cabecera.style.marginBottom = '1rem';
        cabecera.innerHTML = `${ico('logros')}<span>Estrellas de campaña: <strong>${totalEstrellas} de 30</strong> · Siguiente: <strong>Misión ${siguiente}</strong></span>`;
        const btnContinuar = document.createElement('button');
        btnContinuar.className = 'boton primario pequeno';
        btnContinuar.innerHTML = `${ico('jugar')}<span>Continuar</span>`;
        btnContinuar.onclick = () => lanzarPartida('CampanaCasual', siguiente);
        cabecera.appendChild(btnContinuar);
        cuerpo.innerHTML = '';
        cuerpo.appendChild(cabecera);

        const operacion=document.createElement('article');operacion.className='panel operacion-vuelo';
        const mejor=estado.operacionTiticaca||{};
        operacion.innerHTML=`<div><span class="etiqueta">OPERACIÓN · VUELO LIBRE 3D</span><h3>Intercepción sobre el Titicaca</h3><p>Localiza tres enlaces Obsidiana, evita sus escoltas y regresa al punto seguro. Una salida, siete minutos y vuelo en todas las direcciones.</p><p>${mejor.estrellas?`Mejor resultado: ${mejor.estrellas} / 3 estrellas · ${formatoNumero(mejor.mejorPuntaje||0)} puntos`:'Operación independiente · conserva el avance de tus diez misiones.'}</p></div><button id="campana-vuelo-preparar" class="boton primario">Preparar operación</button>`;
        cuerpo.appendChild(operacion);
        operacion.querySelector('button').onclick=()=>mostrarBriefingVuelo(cuerpo);

        const grid = document.createElement('div');
        grid.className = 'grilla';
        misionesCampana.forEach(m => {
            const desbloqueado = m.nivel <= estado.nivelMaxCampana;
            const est = estado.estrellasNivel[m.nivel] || 0;
            const completada = est > 0;
            const card = document.createElement('div');
            card.className = 'tarjeta mision' + (desbloqueado ? '' : ' bloqueada') + (m.nivel === siguiente && desbloqueado && !completada ? ' destacada' : '');
            card.innerHTML = `
                <div class="mision-franja" style="--franja:${m.franja}">
                    <span class="mision-numero">MISIÓN ${m.nivel}</span>
                    <span class="mision-mapa">${m.mapa}</span>
                </div>
                <div class="mision-cuerpo">
                    <div class="mision-cabecera">
                        ${completada ? estrellasHtml(est) : (desbloqueado ? '<span class="insignia acento">Disponible</span>' : `<span class="insignia">${ico('candado')} Bloqueada</span>`)}
                        <span class="insignia">${m.momento}</span>
                    </div>
                    <h3 class="tarjeta-titulo">${m.titulo}</h3>
                    <p class="tarjeta-texto">${m.desc}</p>
                    <div class="tarjeta-meta">
                        <span>${ico('jefe')}${m.jefe}</span>
                        <span>${ico('moneda')}+${formatoNumero(m.recompensa)}</span>
                    </div>
                    <div class="tarjeta-pie">
                        <button class="boton ${desbloqueado ? (completada ? 'secundario' : 'primario') : ''}" ${desbloqueado ? '' : 'disabled'}>
                            ${desbloqueado ? `${ico('jugar')}<span>${completada ? 'Repetir' : 'Jugar'}</span>` : `<span>Completa la misión ${m.nivel - 1}</span>`}
                        </button>
                    </div>
                </div>`;
            if (desbloqueado) card.querySelector('button').onclick = () => lanzarPartida('CampanaCasual', m.nivel);
            grid.appendChild(card);
        });
        cuerpo.appendChild(grid);
    }

    function mostrarBriefingVuelo(cuerpo){
        document.getElementById('contenedor-modal').dataset.vista='briefing';
        document.getElementById('modal-titulo').innerHTML='<span>Preparación de misión</span><small>OP. 01 / TITICACA</small>';
        pestanasModal().innerHTML='';
        const d=window.CampanaVueloCondor.definicion;
        // Proyección local de las balizas reales; el fondo es un esquema, no cartografía geográfica.
        const punto=p=>[360+p[0]*.36,45+(p[2]+400)*.18];
        const base=punto(d.base),sectores=d.rutas.map(punto),ruta=[base,...sectores,base].map(p=>p.join(',')).join(' ');
        const controles=accion=>`<kbd>${escapar(window.EntradaJuego.etiqueta(accion))}</kbd>`;
        const mejor=estado.operacionTiticaca||{};
        cuerpo.innerHTML=`<article class="briefing-vuelo">
            <section class="briefing-cartografia" aria-label="Esquema de ruta de la operación">
                <div class="briefing-mapa-cabecera"><span>TORRE KILLA / SECTOR TITICACA</span><span>N ↑ · ESQUEMA TÁCTICO</span></div>
                <svg class="briefing-mapa" viewBox="0 0 720 360" role="img" aria-label="Esquema sin escala: desde la base, interceptar los sectores uno, dos y tres, y regresar a la base.">
                    <defs><pattern id="cuadricula-briefing" width="60" height="60" patternUnits="userSpaceOnUse"><path d="M60 0H0V60" fill="none" stroke="#a9c5d215"/><path d="M27 30h6m-3-3v6" stroke="#a9c5d218"/></pattern></defs>
                    <path class="mapa-topografia" d="M0 0H283L256 50 285 89 246 121 272 160 215 203 245 237 205 280 222 314 180 355 198 390 140 416 178 450 118 492 145 529 93 570 108 603 76 650H0Z"/>
                    <path class="mapa-topografia" d="M720 0H617L642 56 609 91 637 144 588 169 612 201 568 248 604 290 556 330 591 373 539 416 562 454 517 498 542 549 503 600 526 650H720Z"/>
                    <g class="mapa-relieve"><path d="M0 58 173 39 214 73 182 108 221 146 169 192 196 231 150 270 173 309 127 352 148 389 93 426 124 461 65 508 91 547 43 594 62 650"/><path d="M0 114 104 89 157 125 118 166 149 206 102 246 126 287 77 329 103 368 50 412 73 452 19 495 40 539 0 577"/><path d="M720 85 667 112 692 150 649 189 673 234 626 278 654 325 610 369 642 414 597 461 621 502 579 548 608 595 565 650"/></g>
                    <rect width="720" height="650" fill="url(#cuadricula-briefing)"/>
                    <polyline class="mapa-ruta" points="${ruta}"/>
                    ${sectores.map((p,i)=>`<g><circle class="mapa-sector" cx="${p[0]}" cy="${p[1]}" r="55"/><path d="M${p[0]-8} ${p[1]}h16m-8-8v16" stroke="#d9bd87"/><circle class="mapa-punto" cx="${p[0]}" cy="${p[1]}" r="3"/><text class="mapa-etiqueta" x="${p[0]+17}" y="${p[1]-14}">0${i+1}</text><text class="mapa-subetiqueta" x="${p[0]+17}" y="${p[1]+3}">INTERCEPCIÓN</text></g>`).join('')}
                    <path d="M${base[0]} ${base[1]-11}l10 18-10-4-10 4Z" fill="#d5e4ec"/>
                    <text class="mapa-etiqueta" x="${base[0]+20}" y="${base[1]+4}">BASE / REGRESO</text>
                    <text class="mapa-subetiqueta" x="25" y="338">TITICACA · ALTIPLANO PERUANO</text><text class="mapa-subetiqueta" x="537" y="338">ESQUEMA / SIN ESCALA</text>
                </svg>
                <div class="briefing-mapa-pie"><span>── RUTA DE NAVEGACIÓN</span><span>◯ SECTOR DE INTERCEPCIÓN</span></div>
                <div class="briefing-carga"><div><span>AERONAVE ASIGNADA</span><strong>${escapar(nombreAvion(estado.aeronaveEquipada))}</strong><small>${escapar((articulo(estado.skinEquipada)||{}).nombre||'Titanio satinado')} · ${escapar((articulo(estado.poderEquipado)||{}).nombre||'Onda Paralizante')}</small></div><small>${mejor.estrellas?`Mejor resultado: ${mejor.estrellas}/3 estrellas · ${formatoNumero(mejor.mejorPuntaje||0)} puntos`:'Estrellas: completar · volver en 5 min · conservar al menos 50 % del casco.'}</small></div>
            </section>
            <section class="briefing-ordenes" tabindex="0" aria-label="Órdenes de misión">
                <p class="briefing-indice">OPERACIÓN 01 / INTERCEPCIÓN AÉREA</p><h3>Intercepción<br>sobre el Titicaca</h3>
                <p class="briefing-resumen">Tres enlaces Obsidiana cruzan el sector con escolta. Intercepta cada enlace antes de que escape y regresa al punto seguro.</p>
                <dl class="briefing-datos"><div><dt>Tiempo de misión</dt><dd>07:00</dd></div><div><dt>Blancos prioritarios</dt><dd>03 ENLACES</dd></div><div><dt>Ventana por enlace</dt><dd>${d.ventana} SEG</dd></div><div><dt>Recompensa base</dt><dd>${d.recompensa} CR</dd></div></dl>
                <ol class="briefing-secuencia"><li><div><strong>Salida</strong>Alcanza la primera baliza e identifica el enlace.</div></li><li><div><strong>Intercepción</strong>Derriba los tres enlaces antes de que escapen.</div></li><li><div><strong>Regreso</strong>Vuelve a menos de ${d.radio} metros de la base. Sin reaparición.</div></li></ol>
            </section>
            <footer class="briefing-pie"><div class="briefing-controles">${controles('arriba')} ${controles('abajo')} Morro &nbsp; ${controles('izquierda')} ${controles('derecha')} Giro &nbsp; ${controles('objetivo')} Blanco &nbsp; ${controles('disparar')} Cañón<br><strong>Perder el avión, dejar escapar un enlace o agotar el tiempo termina la operación.</strong> La pausa detiene la misión. El resultado se guarda aparte de la campaña clásica.</div><div class="briefing-acciones"><button id="campana-vuelo-volver" class="boton secundario">Volver a campaña</button><button id="campana-vuelo-despegar" class="boton primario">Despegar <span aria-hidden="true">→</span></button></div></footer>
        </article>`;
        document.getElementById('campana-vuelo-despegar').onclick=()=>lanzarPartida('CampanaIntercepcion',2);
        document.getElementById('campana-vuelo-volver').onclick=()=>abrirModal('casual');
        document.getElementById('campana-vuelo-despegar').focus({preventScroll:true});
    }

    // ------------------------------------------------------------------------
    // 2. MULTIJUGADOR
    // Sala real: cada piloto anuncia cada segundo su avión, pintura, equipo y si
    // está listo; solo el anfitrión elige el mapa y empieza la partida. Los pilotos
    // de IA son para practicar sin rivales humanos y se retiran si entra uno.
    // ------------------------------------------------------------------------
    const REQUISITOS_SALA = {
        Multijugador_Deathmatch: { min: 2, max: 8, texto: 'Mundo 3D abierto: de 2 a 8 pilotos, todos contra todos, vuelo libre en cualquier dirección.', nuevo: true },
        Multijugador_2v2_Arena: { min: 4, max: 4, texto: 'Mundo 3D abierto: dos equipos de dos, gana el equipo con más derribos.', nuevo: true },
        Multijugador_1v1: { min: 2, max: 2, texto: 'Duelo clásico: un piloto contra otro.' },
        Multijugador_2v2: { min: 4, max: 4, texto: 'Clásico: dos equipos de dos, gana el último equipo en el aire.' },
        Multijugador_Cooperativo: { min: 2, max: 4, texto: 'De 2 a 4 pilotos contra las oleadas enemigas.' }
    };
    const MODALIDAD_POR_CODIGO = { 3: 'Multijugador_1v1', 4: 'Multijugador_2v2', 5: 'Multijugador_Cooperativo', 6: 'Multijugador_Deathmatch', 7: 'Multijugador_2v2_Arena' };
    const SUFIJO_MODALIDAD = { Multijugador_1v1: '-3', Multijugador_2v2: '-4', Multijugador_Cooperativo: '-5', Multijugador_Deathmatch: '-6', Multijugador_2v2_Arena: '-7' };
    const esPorEquipos = (m) => m === 'Multijugador_2v2' || m === 'Multijugador_2v2_Arena';
    let temporizadorSala = null;
    let partidaRedEnCurso = false;

    // Al entrar al multijugador: la primera vez se explica el permiso de red de Windows; después
    // la búsqueda de salas se activa directamente (el firewall pregunta en ese momento, no al crear sala)
    function abrirMultijugador(subseccion) {
        if (!estado.redPermitida) return renderizarPermisoRed();
        enviarComandoNativo('activarRedMultijugador');
        renderizarModalMultijugador(subseccion || 'explorador');
    }

    function renderizarPermisoRed() {
        pestanasModal().innerHTML = '';
        const cuerpo = cuerpoModal();
        cuerpo.innerHTML = `
            <div class="permiso-red">
                <div class="permiso-red-icono">${ico('wifi')}</div>
                <h2>Activar el juego en red</h2>
                <p>Para encontrar salas y jugar con otros pilotos, Cóndor Táctico necesita usar tu red local (Wi-Fi o cable).</p>
                <ol class="pasos">
                    <li><strong>Pulsa «Activar red».</strong> El juego empezará a buscar salas.</li>
                    <li><strong>Windows mostrará un aviso del firewall</strong> la primera vez. Marca <em>Redes privadas</em> y pulsa <em>Permitir</em>.</li>
                    <li>Si lo cerraste por error, vuelve a abrir el juego o permítelo en <em>Firewall de Windows › Permitir una aplicación</em>.</li>
                </ol>
                <div class="acciones">
                    <button id="red-btn-activar" class="boton primario">${ico('wifi')}<span>Activar red</span></button>
                    <button id="red-btn-cancelar" class="boton fantasma">Ahora no</button>
                </div>
            </div>`;
        document.getElementById('red-btn-activar').onclick = () => {
            estado.redPermitida = true;
            guardarEstadoLocal();
            sonar('item');
            enviarComandoNativo('activarRedMultijugador');
            mostrarToast('Red activada: buscando salas');
            renderizarModalMultijugador('explorador');
        };
        document.getElementById('red-btn-cancelar').onclick = cerrarModal;
    }

    // Latencia: verde < 60 ms, ámbar < 130 ms, rojo a partir de ahí
    function clasePing(ms) {
        if (ms == null || ms < 0) return 'sin-dato';
        return ms < 60 ? 'bueno' : (ms < 130 ? 'medio' : 'malo');
    }

    function textoPing(j) {
        if (j.esBot) return '';
        if (j.esLocal) {
            if (salaMultijugador.esHost) return 'Anfitrión';
            return estado.red.latencia >= 0 ? `${estado.red.latencia} ms` : 'Midiendo…';
        }
        if (j.esHost) return 'Anfitrión';
        return j.ping > 0 ? `${j.ping} ms` : '—';
    }

    function pingDe(j) {
        if (j.esLocal) return salaMultijugador.esHost ? 0 : estado.red.latencia;
        if (j.esHost) return 0;
        return j.ping > 0 ? j.ping : -1;
    }

    // Refresca en su sitio la latencia de la sala y del HUD (sin volver a dibujar la ventana)
    function actualizarIndicadoresRed() {
        if (!salaMultijugador) return;
        document.querySelectorAll('[data-ping-de]').forEach(el => {
            const j = salaMultijugador.jugadores.find(x => x.nombre === el.dataset.pingDe);
            if (!j) return;
            el.textContent = textoPing(j);
            el.className = 'ping ' + (j.esHost || (j.esLocal && salaMultijugador.esHost) ? 'anfitrion' : clasePing(pingDe(j)));
        });
        const estadoCon = document.getElementById('lobby-conexion');
        if (estadoCon) estadoCon.innerHTML = textoConexion();
        const hud = document.getElementById('hud-red');
        if (hud && partidaRedEnCurso) {
            const ms = salaMultijugador.esHost ? 0 : estado.red.latencia;
            hud.classList.remove('oculta');
            hud.className = 'hud-red ' + (salaMultijugador.esHost ? 'anfitrion' : clasePing(ms));
            document.getElementById('hud-txt-ping').textContent = salaMultijugador.esHost ? 'Anfitrión' : (ms >= 0 ? `${ms} ms` : 'Sin señal');
        }
    }

    function textoConexion() {
        if (estado.red.recuperando || estado.red.estadoConexion === 'recuperando') return '<span class="ping medio">Recuperando conexión… tu plaza se conserva durante 30 s.</span>';
        if (estado.red.estadoConexion === 'desconectado') return '<span class="ping malo">Sin conexión. Vuelve a unirte a la sala.</span>';
        const sala = salaMultijugador;
        if (!sala) return '';
        if (sala.esHost) {
            const n = humanosRemotos().length;
            return `<span class="ping anfitrion">${ico('wifi')}</span><span>Sala abierta · ${n === 0 ? 'esperando pilotos' : n === 1 ? '1 piloto conectado' : n + ' pilotos conectados'}</span>`;
        }
        const conectado = humanosRemotos().some(j => j.esHost);
        if (!conectado) return `<span class="ping sin-dato">${ico('wifi')}</span><span>Conectando con el anfitrión…</span>`;
        const ms = estado.red.latencia;
        return `<span class="ping ${clasePing(ms)}">${ico('wifi')}</span><span>Conectado al anfitrión · ${ms >= 0 ? ms + ' ms' : 'midiendo latencia'} · variación ${estado.red.jitterMs || 0} ms · reintentos ${Number(estado.red.perdidaPct || 0).toFixed(1)} %</span>`;
    }

    const jugadorLocalSala = () => salaMultijugador && salaMultijugador.jugadores.find(j => j.esLocal);
    const humanosRemotos = () => salaMultijugador ? salaMultijugador.jugadores.filter(j => !j.esLocal && !j.esBot) : [];
    // Partida de red en curso (desde el inicio hasta el informe final)
    const salaEnCombate = () => partidaRedEnCurso;
    const nombreAvion = (id) => (articulo(id) || {}).nombre || 'Avión';
    const colorCss = (c) => '#' + (Number(c) & 0xffffff).toString(16).padStart(6, '0');

    function crearSala(datos) {
        const req = REQUISITOS_SALA[datos.modalidad] || REQUISITOS_SALA.Multijugador_1v1;
        const equipo = (datos.modalidad === 'Multijugador_Cooperativo' || datos.modalidad === 'Multijugador_Deathmatch') ? 1 : (datos.esHost ? 1 : 2);
        salaMultijugador = Object.assign({
            mapa: 1,
            acabadosPendientes: new Map(),
            limiteDerribos: datos.modalidad === 'Multijugador_2v2_Arena' ? 15 : 10,
            duracionMin: 5,
            creadaEn: Date.now(),
            minJugadores: req.min,
            maxJugadores: req.max,
            jugadores: [{
                id: estado.nombrePiloto, nombre: estado.nombrePiloto, esLocal: true, esBot: false,
                nave: estado.aeronaveEquipada, color: obtenerColorSkinActual(), personalizacion: obtenerPersonalizacionAvion(), equipo, listo: false, visto: Date.now(),
                mmr: (estado.competitivo && estado.competitivo.mmr) ?? 1000
            }]
        }, datos);
        clearInterval(temporizadorSala);
        temporizadorSala = setInterval(tickSala, 1000);
        enviarPresencia();
    }

    function presenciaLocal() {
        const yo = jugadorLocalSala();
        return {
            nave: yo.nave,
            color: yo.color,
            personalizacion: obtenerPersonalizacionAvion(),
            listo: !!yo.listo,
            equipo: yo.equipo,
            mmr: (estado.competitivo && estado.competitivo.mmr) ?? 1000,
            playerId: consentimientoRonda && consentimientoRonda.rondaId === estado.red.proximaPartidaId ? consentimientoRonda.playerId : '',
            consentimiento: consentimientoRonda && consentimientoRonda.rondaId === estado.red.proximaPartidaId ? consentimientoRonda.consentimiento : '',
            rondaClasificacion: consentimientoRonda && consentimientoRonda.rondaId === estado.red.proximaPartidaId ? consentimientoRonda.rondaId : '',
            // El anfitrión anuncia mapa, límite de derribos y duración (mundo 3D)
            objetivo: salaMultijugador.esHost ? `MAPA=${salaMultijugador.mapa};LIM=${salaMultijugador.limiteDerribos};T=${salaMultijugador.duracionMin}` : ''
        };
    }

    function enviarPresencia() {
        if (salaMultijugador) enviarComandoNativo('presenciaRed', presenciaLocal());
    }

    // Latido de la sala: anuncia la presencia propia y retira a quien dejó de responder
    function tickSala() {
        if (!salaMultijugador) { clearInterval(temporizadorSala); return; }
        if (salaEnCombate()) return;
        if (!document.getElementById('overlay-resultado').classList.contains('oculta') && salaMultijugador.votosRevancha) {
            // En el informe final: seguir anunciándose para que la sala no nos dé por perdidos
            enviarComandoNativo('presenciaRed', Object.assign(presenciaLocal(), { listo: salaMultijugador.votosRevancha.has(estado.nombrePiloto) }));
        } else {
            enviarPresencia();
        }
        const ahora = Date.now();
        const antes = salaMultijugador.jugadores.length;
        salaMultijugador.jugadores = salaMultijugador.jugadores.filter(j => {
            if (j.esLocal || j.esBot || ahora - j.visto < 30000) return true;
            mostrarToast(`${j.nombre} salió de la sala`);
            return false;
        });
        const sinRespuesta = !salaMultijugador.esHost && humanosRemotos().length === 0 && ahora - salaMultijugador.creadaEn > 8000;
        const suplencia = suplirAusentesConIA(ahora);
        const cambio = suplencia || antes !== salaMultijugador.jugadores.length || sinRespuesta !== !!salaMultijugador.sinRespuesta;
        salaMultijugador.sinRespuesta = sinRespuesta;
        if (cambio && seccionModalActual === 'multijugador') renderizarSalaEspera();
    }

    function salirDeSala(aviso) {
        if (!salaMultijugador) return;
        enviarComandoNativo('salirSalaRed', presenciaLocal());
        clearInterval(temporizadorSala);
        salaMultijugador = null;
        if (aviso) mostrarToast(aviso);
    }

    function procesarPaquetesLobby(paquetes) {
        if (!paquetes || paquetes.length === 0 || !salaMultijugador) return;
        let huboCambio = false;
        const ahora = Date.now();
        for (let i = 0; i < paquetes.length; i++) {
            const p = paquetes[i];
            if (!p || p.piloto === estado.nombrePiloto) continue;

            if (['DENIED_PASSWORD', 'DENIED_NAME', 'DENIED_FULL'].includes(p.tipo)) {
                sonar('peligro');
                salirDeSala(p.tipo === 'DENIED_FULL' ? 'La sala está llena. Elige otra sala.' : p.tipo === 'DENIED_NAME' ? 'Ese nombre de piloto ya está en uso en la sala. Cámbialo en Ajustes.' : 'Contraseña incorrecta: el anfitrión rechazó la conexión');
                if (seccionModalActual === 'multijugador') renderizarModalMultijugador('codigo');
                return;
            }
            if (p.tipo === 'APPEARANCE') {
                const piloto = salaMultijugador.jugadores.find(j => !j.esLocal && !j.esBot && j.nombre === p.piloto);
                if (!IDS_AVIONES.includes(p.nave)) continue;
                try {
                    const personalizacion = normalizarPersonalizacion(JSON.parse(p.contenido));
                    if (!piloto) {
                        // UDP puede entregar el acabado fiable antes que la presencia del piloto.
                        const pendientes = salaMultijugador.acabadosPendientes;
                        if (pendientes.has(p.piloto) || pendientes.size < 16) pendientes.set(p.piloto, { nave: p.nave, color: p.color, personalizacion });
                        continue;
                    }
                    piloto.nave = p.nave;
                    if (Number.isInteger(p.color) && p.color >= 0 && p.color <= 0xffffff) piloto.color = p.color;
                    piloto.personalizacion = personalizacion;
                    piloto.visto = ahora;
                    huboCambio = true;
                } catch (_) { /* Un paquete incompleto no reemplaza el acabado anterior. */ }
                continue;
            }
            if (p.tipo === 'DISCONNECT') {
                salaMultijugador.acabadosPendientes.delete(p.piloto);
                const saliente = salaMultijugador.jugadores.find(j => !j.esLocal && !j.esBot && j.nombre === p.piloto);
                if (saliente && saliente.esHost && salaEnCombate()) salaMultijugador.anfitrionSalio = true;
                if (salaMultijugador.votosRevancha) {
                    salaMultijugador.votosRevancha.delete(p.piloto);
                    if (saliente) setTimeout(actualizarEstadoRevancha, 0);
                }
                if (saliente && saliente.esHost && !salaEnCombate()) {
                    clearInterval(temporizadorSala);
                    salaMultijugador = null;
                    sonar('peligro');
                    mostrarToast('El anfitrión cerró la sala');
                    if (seccionModalActual === 'multijugador') renderizarModalMultijugador('explorador');
                    return;
                }
                const antes = salaMultijugador.jugadores.length;
                salaMultijugador.jugadores = salaMultijugador.jugadores.filter(j => j.esLocal || j.esBot || j.nombre !== p.piloto);
                if (antes !== salaMultijugador.jugadores.length) {
                    huboCambio = true;
                    if (!salaEnCombate()) mostrarToast(`${p.piloto} salió de la sala`);
                }
                continue;
            }
            if (p.tipo === 'START') {
                if (!salaMultijugador.esHost && p.esHost === true && !salaEnCombate()) {
                    if (p.objetivo && p.objetivo.startsWith('MAPA=')) leerOpcionesAnfitrion(p.objetivo);
                    mostrarToast(salaMultijugador.votosRevancha ? '¡Revancha! Despegando…' : 'El anfitrión inició la partida');
                    lanzarPartidaMultijugador();
                    return;
                }
                continue;
            }
            if (p.tipo === 'RESUMED') { const recuperado = salaMultijugador.jugadores.find(j => j.nombre === p.piloto); if (recuperado) recuperado.visto = ahora; mostrarToast('Conexión recuperada. El vuelo continúa.'); continue; }
            if (p.tipo === 'ALIVE' || p.tipo === 'SPEC') {
                const jv = salaMultijugador.jugadores.find(x => !x.esLocal && !x.esBot && x.nombre === p.piloto);
                if (jv) jv.visto = ahora;
                continue;
            }
            if (p.tipo === 'REMATCH' || p.tipo === 'NOREMATCH') {
                if (!salaMultijugador.votosRevancha) salaMultijugador.votosRevancha = new Set();
                if (p.tipo === 'REMATCH') {
                    if (!salaMultijugador.votosRevancha.has(p.piloto)) mostrarToast(`${p.piloto} quiere la revancha`);
                    salaMultijugador.votosRevancha.add(p.piloto);
                } else {
                    salaMultijugador.votosRevancha.delete(p.piloto);
                    mostrarToast(`${p.piloto} volvió a la sala`);
                }
                const jr = salaMultijugador.jugadores.find(x => x.nombre === p.piloto);
                if (jr) { jr.visto = ahora; if (p.ping) jr.ping = p.ping; }
                actualizarEstadoRevancha();
                continue;
            }
            if (!['JOIN', 'LOBBY', 'READY', 'UNREADY', 'STATE', 'FIRE'].includes(p.tipo)) continue;

            let j = salaMultijugador.jugadores.find(x => !x.esLocal && !x.esBot && x.nombre === p.piloto);
            if (!j) {
                if (salaEnCombate()) continue;
                if (salaMultijugador.jugadores.filter(x => !x.esBot).length >= salaMultijugador.maxJugadores) continue;
                j = { id: p.piloto, nombre: p.piloto, esLocal: false, esBot: false, listo: false };
                salaMultijugador.jugadores.push(j);
                const bots = salaMultijugador.jugadores.filter(x => x.esBot).length;
                if (bots > 0) {
                    salaMultijugador.jugadores = salaMultijugador.jugadores.filter(x => !x.esBot);
                    mostrarToast(`Entró ${p.piloto}. Se retiraron los pilotos de IA: la partida será entre humanos.`);
                } else if (!salaEnCombate()) {
                    mostrarToast(`Entró ${p.piloto}`);
                }
                sonar('item');
                huboCambio = true;
            }
            if (p.playerId !== undefined) j.playerId = p.playerId;
            if (p.consentimiento !== undefined) j.consentimiento = p.consentimiento;
            if (p.rondaClasificacion !== undefined) j.rondaClasificacion = p.rondaClasificacion;
            const listoAntes = j.listo, naveAntes = j.nave, colorAntes = j.color, equipoAntes = j.equipo;
            if (p.nave) {
                if (j.nave !== p.nave) j.personalizacion = normalizarPersonalizacion();
                j.nave = p.nave;
            }
            if (Number.isInteger(p.color) && p.color >= 0 && p.color <= 0xffffff) j.color = p.color;
            const acabadoPendiente = salaMultijugador.acabadosPendientes.get(p.piloto);
            if (acabadoPendiente) {
                if (acabadoPendiente.nave === j.nave) {
                    j.personalizacion = acabadoPendiente.personalizacion;
                    if (Number.isInteger(acabadoPendiente.color) && acabadoPendiente.color >= 0 && acabadoPendiente.color <= 0xffffff) j.color = acabadoPendiente.color;
                }
                salaMultijugador.acabadosPendientes.delete(p.piloto);
            }
            if (p.equipo) j.equipo = (salaMultijugador.modalidad === 'Multijugador_Cooperativo' || salaMultijugador.modalidad === 'Multijugador_Deathmatch') ? 1 : p.equipo;
            if (p.tipo === 'READY') j.listo = true;
            else if (p.tipo === 'UNREADY') j.listo = false;
            else if (p.tipo === 'LOBBY' || p.tipo === 'JOIN') j.listo = !!p.listo;
            j.visto = ahora;
            if (p.ping) j.ping = p.ping;
            if (p.mmr) { if (j.mmr !== p.mmr) huboCambio = true; j.mmr = p.mmr; }
            if (!salaMultijugador.esHost && p.esHost === true && p.objetivo && p.objetivo.startsWith('MAPA=')) {
                j.esHost = true;
                if (leerOpcionesAnfitrion(p.objetivo)) huboCambio = true;
            }
            if (j.listo !== listoAntes || j.nave !== naveAntes || j.color !== colorAntes || j.equipo !== equipoAntes) huboCambio = true;
        }
        if (huboCambio && seccionModalActual === 'multijugador' && !salaEnCombate()) renderizarSalaEspera();
        actualizarIndicadoresRed();
    }

    // "MAPA=3;LIM=10;T=5" -> opciones de la sala que elige el anfitrión. Devuelve true si algo cambió.
    function leerOpcionesAnfitrion(texto) {
        const sala = salaMultijugador;
        if (!sala || !texto) return false;
        const op = {};
        String(texto).split(';').forEach(par => { const [k, v] = par.split('='); if (k && v !== undefined) op[k.trim()] = parseInt(v, 10); });
        const antes = `${sala.mapa}|${sala.limiteDerribos}|${sala.duracionMin}`;
        if (op.MAPA) sala.mapa = Math.min(10, Math.max(1, op.MAPA));
        if (op.LIM) sala.limiteDerribos = Math.min(50, Math.max(3, op.LIM));
        if (op.T) sala.duracionMin = Math.min(20, Math.max(2, op.T));
        return antes !== `${sala.mapa}|${sala.limiteDerribos}|${sala.duracionMin}`;
    }

    function conectarASalaMultijugador(codigo, modalidad, password) {
        codigo = (codigo || '').trim().toUpperCase();
        const partes = codigo.split('-');
        if (partes.length < 3 || partes[0] !== 'CT' || partes[1].length !== 8) {
            mostrarToast('El código no es válido. Tiene la forma CT-XXXXXXXX-XXXX-X.');
            return;
        }
        const mod = MODALIDAD_POR_CODIGO[parseInt(partes[3], 10)] || modalidad || 'Multijugador_1v1';
        crearSala({ codigo, modalidad: mod, esHost: false, password: password || '' });
        enviarComandoNativo('unirseConCodigo', Object.assign({ codigo, password: password || '' }, presenciaLocal()));
        sonar('click');
        mostrarToast('Conectando con la sala…');
        renderizarSalaEspera();
    }

    function renderizarModalMultijugador(vista) {
        if (salaMultijugador) return renderizarSalaEspera();
        const salas = Array.isArray(estado.red.salasLan) ? estado.red.salasLan : [];
        if (vista === 'sala') vista = 'explorador';
        crearPestanas(pestanasModal(), [
            { id: 'explorador', ico: 'wifi', texto: 'Salas en tu red', contador: salas.length },
            { id: 'crear', ico: 'multijugador', texto: 'Crear sala' },
            { id: 'codigo', ico: 'copiar', texto: 'Unirse con código' }
        ], vista, renderizarModalMultijugador);
        const cuerpo = cuerpoModal();

        if (vista === 'explorador') {
            if (salas.length === 0) {
                cuerpo.innerHTML = `
                    <div class="vacio">
                        ${ico('radar')}
                        <h3>Buscando salas en tu red…</h3>
                        <p>Las salas creadas en tu red Wi-Fi o LAN aparecen aquí automáticamente. Para jugar por Internet, el anfitrión comparte su código de sala.</p>
                        <div class="acciones">
                            <button class="boton primario" data-ir="crear">${ico('multijugador')}<span>Crear sala</span></button>
                            <button class="boton secundario" data-ir="codigo">${ico('copiar')}<span>Tengo un código</span></button>
                        </div>
                    </div>`;
                cuerpo.querySelectorAll('[data-ir]').forEach(b => { b.onclick = () => { sonar('click'); renderizarModalMultijugador(b.dataset.ir); }; });
                return;
            }
            cuerpo.innerHTML = `<div class="grilla anchas">${salas.map(s => {
                const incompatible = s.versionProtocolo !== 2;
                const llena = s.jugadores >= s.maxJugadores || incompatible;
                return `
                <div class="tarjeta">
                    <div class="tarjeta-cabecera">
                        <span class="insignia ${s.requierePassword ? 'aviso' : 'exito'}">${s.requierePassword ? `${ico('candado')} Privada` : 'Pública'}</span>
                        <span class="insignia ${llena ? 'peligro' : ''}">${s.jugadores} / ${s.maxJugadores}</span>
                    </div>
                    <h3 class="tarjeta-titulo">${escapar(s.nombre)}</h3>
                    <div class="tarjeta-meta">
                        <span>${ico('usuario')}${escapar(s.host)}</span>
                        <span>${ico('multijugador')}${NOMBRES_MODALIDAD[s.modalidad] || escapar(s.modalidad)}</span>
                    </div>
                    ${s.requierePassword ? `<div class="campo-linea oculta" data-caja="${escapar(s.codigo)}"><input type="password" class="entrada" placeholder="Contraseña" data-pass="${escapar(s.codigo)}" /><button class="boton secundario pequeno" data-confirmar="${escapar(s.codigo)}" data-modalidad="${escapar(s.modalidad)}">${ico('check')}<span>Entrar</span></button></div>` : ''}
                    <div class="tarjeta-pie"><button class="boton ${llena ? '' : 'primario'}" ${llena ? 'disabled' : ''} data-unirse="${escapar(s.codigo)}" data-pass-req="${s.requierePassword ? 1 : 0}" data-modalidad="${escapar(s.modalidad)}">${incompatible ? 'Actualiza el juego de la sala' : llena ? 'Sala llena' : `${ico('jugar')}<span>Unirse</span>`}</button></div>
                </div>`;
            }).join('')}</div>`;
            cuerpo.querySelectorAll('[data-unirse]:not([disabled])').forEach(b => {
                b.onclick = () => {
                    const cod = b.dataset.unirse;
                    if (b.dataset.passReq === '1') {
                        const caja = cuerpo.querySelector(`[data-caja="${cod}"]`);
                        if (caja) { caja.classList.toggle('oculta'); const inp = caja.querySelector('input'); if (inp) inp.focus(); }
                    } else {
                        conectarASalaMultijugador(cod, b.dataset.modalidad, '');
                    }
                };
            });
            cuerpo.querySelectorAll('[data-confirmar]').forEach(b => {
                b.onclick = () => {
                    const inp = cuerpo.querySelector(`[data-pass="${b.dataset.confirmar}"]`);
                    conectarASalaMultijugador(b.dataset.confirmar, b.dataset.modalidad, inp ? inp.value.trim() : '');
                };
            });
        } else if (vista === 'crear') {
            cuerpo.innerHTML = `
                <div class="panel formulario">
                    <div class="campo"><label for="mp-crear-nombre">Nombre de la sala</label><input id="mp-crear-nombre" class="entrada" maxlength="32" value="Escuadrón de ${escapar(estado.nombrePiloto)}" /></div>
                    <div class="campo"><label>Modalidad</label>
                        <div class="opciones-modalidad" id="mp-crear-modalidad">
                            ${Object.keys(REQUISITOS_SALA).map((m, k) => `<button type="button" class="opcion-modalidad ${k === 0 ? 'activa' : ''}" data-modalidad="${m}"><strong>${NOMBRES_MODALIDAD[m]}${REQUISITOS_SALA[m].nuevo ? ' <span class="insignia oro">Nuevo</span>' : ''}</strong><small>${REQUISITOS_SALA[m].texto} · hasta ${REQUISITOS_SALA[m].max} pilotos</small></button>`).join('')}
                        </div>
                    </div>
                    <div class="fila-ajuste">
                        <div class="fila-ajuste-texto"><strong>Sala privada</strong><small>Solo podrán entrar quienes tengan la contraseña.</small></div>
                        <label class="interruptor"><input id="mp-chk-password" type="checkbox" /><span></span></label>
                    </div>
                    <div id="mp-box-password" class="campo oculta"><label for="mp-crear-password">Contraseña</label><input id="mp-crear-password" type="password" class="entrada" maxlength="24" /></div>
                    <button id="mp-btn-confirmar-crear" class="boton primario bloque">${ico('multijugador')}<span>Crear sala</span></button>
                </div>`;
            let modalidadElegida = Object.keys(REQUISITOS_SALA)[0];
            cuerpo.querySelectorAll('.opcion-modalidad').forEach(b => {
                b.onclick = () => {
                    sonar('click');
                    modalidadElegida = b.dataset.modalidad;
                    cuerpo.querySelectorAll('.opcion-modalidad').forEach(x => x.classList.toggle('activa', x === b));
                };
            });
            const chk = document.getElementById('mp-chk-password');
            chk.onchange = () => {
                document.getElementById('mp-box-password').classList.toggle('oculta', !chk.checked);
                if (chk.checked) document.getElementById('mp-crear-password').focus();
            };
            document.getElementById('mp-btn-confirmar-crear').onclick = () => {
                const nom = document.getElementById('mp-crear-nombre').value.trim() || `Escuadrón de ${estado.nombrePiloto}`;
                const pass = chk.checked ? document.getElementById('mp-crear-password').value.trim() : '';
                if (chk.checked && !pass) {
                    mostrarToast('Escribe una contraseña o desactiva la sala privada');
                    return;
                }
                crearSala({ codigo: '', nombreSala: nom, modalidad: modalidadElegida, esHost: true, requierePassword: chk.checked, password: pass });
                enviarComandoNativo('iniciarSalaRed', Object.assign({ rol: 'host', modalidad: modalidadElegida, nombreSala: nom, password: pass }, presenciaLocal()));
                sonar('poder');
                renderizarSalaEspera();
            };
        } else {
            cuerpo.innerHTML = `
                <div class="panel formulario">
                    <div class="campo"><label for="mp-input-codigo-directo">Código de la sala</label>
                        <div class="campo-linea">
                            <input id="mp-input-codigo-directo" class="entrada" placeholder="CT-C0A80132-3ACA-3" maxlength="24" />
                            <button id="mp-btn-pegar-codigo" class="boton secundario">${ico('copiar')}<span>Pegar</span></button>
                        </div>
                    </div>
                    <div class="campo"><label for="mp-input-password-directo">Contraseña (solo si la sala es privada)</label><input id="mp-input-password-directo" type="password" class="entrada" /></div>
                    <button id="mp-btn-unirse-codigo-directo" class="boton primario bloque">${ico('check')}<span>Unirse a la sala</span></button>
                    <p class="tarjeta-texto">El anfitrión ve el código en su sala de espera. Para jugar por Internet, su router debe permitir conexiones UDP al puerto 15050.</p>
                </div>`;
            document.getElementById('mp-btn-pegar-codigo').onclick = async () => {
                try {
                    if (navigator.clipboard) {
                        const txt = await navigator.clipboard.readText();
                        if (txt) document.getElementById('mp-input-codigo-directo').value = txt.trim();
                    }
                } catch (e) { }
            };
            document.getElementById('mp-btn-unirse-codigo-directo').onclick = () => {
                conectarASalaMultijugador(document.getElementById('mp-input-codigo-directo').value, null, document.getElementById('mp-input-password-directo').value.trim());
            };
        }
    }

    // Comprueba si la sala cumple las condiciones para empezar y explica qué falta
    function estadoInicioSala() {
        const sala = salaMultijugador;
        const n = sala.jugadores.length;
        if (n < sala.minJugadores) {
            const segundos = sala.esperaSuplencia ? Math.max(0, Math.ceil((ESPERA_SUPLENCIA_MS - (Date.now() - sala.esperaSuplencia)) / 1000)) : 0;
            return { ok: false, motivo: `Faltan ${sala.minJugadores - n} piloto${sala.minJugadores - n > 1 ? 's' : ''}${segundos ? ` · IA en ${segundos} s` : ''}` };
        }
        const sinListo = sala.jugadores.filter(j => !j.listo).length;
        if (sinListo > 0) return { ok: false, motivo: `${sinListo} piloto${sinListo > 1 ? 's' : ''} sin confirmar` };
        if (esPorEquipos(sala.modalidad)) {
            const a = sala.jugadores.filter(j => j.equipo === 1).length;
            if (a !== 2) return { ok: false, motivo: 'Cada equipo necesita 2 pilotos' };
        }
        if (sala.modalidad === 'Multijugador_1v1' && sala.jugadores.filter(j => j.equipo === 1).length !== 1) return { ok: false, motivo: 'Debe haber un piloto en cada bando' };
        return { ok: true, motivo: 'Todo listo' };
    }

    // Suplencia automática: si el anfitrión sigue solo, la IA ocupa los puestos que faltan para el mínimo.
    // Con otros humanos conectados no se añade IA: el protocolo de red no replica sus aviones.
    const ESPERA_SUPLENCIA_MS = 10000;
    function puedeSuplirSala() {
        const sala = salaMultijugador;
        return !!sala && sala.esHost && humanosRemotos().length === 0 && sala.jugadores.length < sala.minJugadores;
    }
    function suplirAusentesConIA(ahora) {
        const sala = salaMultijugador;
        if (!puedeSuplirSala()) { sala.esperaSuplencia = null; return false; }
        if (!sala.esperaSuplencia) sala.esperaSuplencia = ahora;
        if (ahora - sala.esperaSuplencia < ESPERA_SUPLENCIA_MS) {
            // Solo cambia el texto: redibujar la sala cada segundo cerraría los selectores abiertos
            const motivo = document.querySelector('.lobby-estado .insignia');
            if (motivo) motivo.textContent = estadoInicioSala().motivo;
            return false;
        }
        let agregados = 0;
        while (sala.jugadores.length < sala.minJugadores) { agregarPilotoIA(); agregados++; }
        sala.esperaSuplencia = null;
        mostrarToast(`Sala incompleta: ${agregados === 1 ? 'se activó 1 piloto IA' : `se activaron ${agregados} pilotos IA`}`);
        sonar('item');
        return true;
    }
    function agregarPilotoIA() {
        const sala = salaMultijugador;
        let n = 1;
        while (sala.jugadores.some(j => j.id === 'IA_' + n)) n++;
        const naves = ['NAVE_F35', 'NAVE_F22', 'NAVE_B2', 'NAVE_CONDOR_X', 'NAVE_HALCON', 'NAVE_VIBORA', 'NAVE_TITAN'];
        const colores = catalogoArticulos.filter(a => a.categoria === 'Apariencia').map(a => a.color);
        const equipoA = sala.jugadores.filter(j => j.equipo === 1).length;
        const equipo = (sala.modalidad === 'Multijugador_Cooperativo' || sala.modalidad === 'Multijugador_Deathmatch') ? 1 : (sala.modalidad === 'Multijugador_1v1' ? 2 : (equipoA < 2 ? 1 : 2));
        sala.jugadores.push({ id: 'IA_' + n, nombre: `Piloto IA ${n}`, esBot: true, esLocal: false, nave: naves[(n - 1) % naves.length], color: colores[(n + 1) % colores.length], equipo, listo: true });
    }

    function cambiarSeleccionSala(cambios) {
        const yo = jugadorLocalSala();
        Object.assign(yo, cambios);
        // Cambiar de avión, pintura o equipo anula la confirmación (como en cualquier sala de juego)
        if (!('listo' in cambios)) yo.listo = false;
        if (cambios.nave) estado.aeronaveEquipada = cambios.nave;
        if (cambios.color !== undefined) {
            const skin = catalogoArticulos.find(a => a.categoria === 'Apariencia' && a.color === cambios.color);
            if (skin) estado.skinEquipada = skin.id;
        }
        guardarEstadoLocal();
        refrescarMenuPrincipal();
        enviarPresencia();
        sonar('click');
        renderizarSalaEspera();
    }

    function renderizarSalaEspera() {
        const sala = salaMultijugador;
        if (!sala) return renderizarModalMultijugador('explorador');
        const yo = jugadorLocalSala();
        crearPestanas(pestanasModal(), [{ id: 'sala', ico: 'multijugador', texto: NOMBRES_MODALIDAD[sala.modalidad] }], 'sala', () => { });
        const cuerpo = document.getElementById('modal-cuerpo');
        const scroll = cuerpo.scrollTop;
        const sufijo = SUFIJO_MODALIDAD[sala.modalidad];
        const codigo = sala.esHost
            ? (estado.red.activo && (estado.red.codigoSala || '').endsWith(sufijo) ? estado.red.codigoSala : '')
            : sala.codigo;
        const inicio = estadoInicioSala();
        const esDosContraDos = esPorEquipos(sala.modalidad);
        const esFfa = sala.modalidad === 'Multijugador_Deathmatch';
        const arena = esModoArena(sala.modalidad);
        const navesPropias = catalogoArticulos.filter(a => a.categoria === 'Aeronave' && estado.comprados.includes(a.id));
        const pinturasPropias = catalogoArticulos.filter(a => a.categoria === 'Apariencia' && estado.comprados.includes(a.id));
        const puedeBots = sala.esHost && humanosRemotos().length === 0 && sala.jugadores.length < sala.maxJugadores;
        const mapa = misionesCampana[sala.mapa - 1] || misionesCampana[0];

        const tarjetaPiloto = (j) => `
            <div class="slot ${j.listo ? 'listo' : ''} ${j.esLocal ? 'propio' : ''}">
                <div class="tarjeta-cabecera">
                    <span class="insignia ${sala.modalidad === 'Multijugador_Cooperativo' || esFfa ? 'acento' : (j.equipo === 1 ? 'acento' : 'oro')}">${sala.modalidad === 'Multijugador_Cooperativo' ? 'Escuadrón' : (esFfa ? 'Por su cuenta' : (j.equipo === 1 ? 'Equipo A' : 'Equipo B'))}</span>
                    <span class="insignia ${j.listo ? 'exito' : 'aviso'}">${j.listo ? 'Listo' : 'Eligiendo'}</span>
                </div>
                <span class="slot-nombre">${ico(j.esBot ? 'objetivo' : 'usuario')}<span class="slot-nombre-texto">${escapar(j.nombre)}</span>${j.esLocal ? '<small>Tú</small>' : ''}${j.esBot ? '<small>IA</small>' : ''}${j.esHost || (j.esLocal && sala.esHost) ? '<small>Anfitrión</small>' : ''}</span>
                <span class="slot-detalle"><span class="muestra-mini" style="background:${colorCss(j.color)}"></span>${escapar(nombreAvion(j.nave))}</span>
                ${j.esBot ? '<span class="slot-rango"><span class="insignia" title="Las partidas con IA no cuentan para el MMR">IA de práctica</span></span>' : `<span class="slot-rango">${insigniaRangoHtml(j.esLocal ? rangoPropio() : rangoDesdeMmr(j.mmr ?? 1000), j.mmr ?? 1000)}</span>`}
                ${j.esBot ? '' : `<span class="slot-ping"><span data-ping-de="${escapar(j.nombre)}" class="ping ${j.esHost || (j.esLocal && sala.esHost) ? 'anfitrion' : clasePing(pingDe(j))}">${textoPing(j)}</span></span>`}
                ${j.esBot && sala.esHost ? `<button class="boton fantasma pequeno" data-quitar="${escapar(j.id)}">${ico('cerrar')}<span>Quitar</span></button>` : ''}
            </div>`;

        let huecos = '';
        for (let k = sala.jugadores.length; k < sala.maxJugadores; k++) {
            huecos += `<div class="slot vacio-slot"><span class="insignia">Puesto ${k + 1}</span><span class="slot-nombre">Esperando piloto…</span><span class="slot-detalle">${sala.esHost ? 'Comparte el código de la sala' : 'Puesto libre'}</span>
                ${puedeBots && k === sala.jugadores.length ? `<button class="boton fantasma pequeno" data-bot="1">${ico('objetivo')}<span>Añadir piloto IA</span></button>` : ''}</div>`;
        }

        cuerpo.innerHTML = `
            <div class="lobby">
                <div class="panel lobby-cabecera">
                    <div>
                        <span class="etiqueta">${escapar(sala.nombreSala || 'Sala')} · ${sala.esHost ? 'Eres el anfitrión' : 'Invitado'}</span>
                        <div class="lobby-codigo">${escapar(codigo || 'Generando código…')}</div>
                        <div id="lobby-conexion" class="lobby-conexion">${textoConexion()}</div>
                    </div>
                    <div class="lobby-acciones">
                        <button id="lobby-btn-copiar" class="boton secundario">${ico('copiar')}<span>Copiar código</span></button>
                        <button id="lobby-btn-salir" class="boton peligro">${ico('salir')}<span>Salir de la sala</span></button>
                    </div>
                </div>
                ${sala.sinRespuesta ? `<div class="aviso-caja peligro">${ico('alerta')}<span>No hay respuesta del anfitrión. Comprueba el código y que ambos estéis en la misma red (o que el puerto 15050 esté abierto).</span></div>` : ''}
                <div class="lobby-cuerpo">
                    <div class="panel lobby-config">
                        <span class="etiqueta">Tu avión</span>
                        <div class="selector-avion">
                            ${navesPropias.map(a => {
                                const f = FICHAS_AVION[a.id];
                                return `<button class="opcion-avion ${yo.nave === a.id ? 'activa' : ''}" data-nave="${a.id}"><strong>${a.nombre}</strong><small>${f ? f.rasgo : escapar((datosAvionMundo(a.id) || {}).rasgo || '')}</small></button>`;
                            }).join('')}
                        </div>
                        ${fichaAvionHtml(yo.nave)}
                        ${resumenMejorasHtml(yo.nave)}
                        <span class="etiqueta">Pintura</span>
                        <div class="muestras">
                            ${pinturasPropias.map(a => `<button class="muestra ${yo.color === a.color ? 'activa' : ''}" data-color="${a.color}" title="${escapar(a.nombre)}" style="--muestra:${colorCss(a.color)}"></button>`).join('')}
                        </div>
                        ${esDosContraDos ? `<span class="etiqueta">Equipo</span><div class="segmentado" data-equipo-sel><button data-equipo="1" class="${yo.equipo === 1 ? 'activo' : ''}">Equipo A</button><button data-equipo="2" class="${yo.equipo === 2 ? 'activo' : ''}">Equipo B</button></div>` : ''}
                        <span class="etiqueta">${arena ? 'Mundo' : 'Mapa'}</span>
                        ${sala.esHost
                            ? `<select id="lobby-mapa" class="selector">${misionesCampana.map(m => `<option value="${m.nivel}" ${m.nivel === sala.mapa ? 'selected' : ''}>${m.mapa} · ${m.momento}</option>`).join('')}</select>`
                            : `<div class="mapa-elegido" style="--franja:${mapa.franja}"><strong>${mapa.mapa}</strong><small>${mapa.momento} · elige el anfitrión</small></div>`}
                        ${arena ? `<span class="etiqueta">Reglas</span>
                            ${sala.esHost
                                ? `<div class="reglas-arena">
                                    <label>Gana quien llegue a<select id="lobby-limite" class="selector">${[5, 10, 15, 20, 30].map(v => `<option value="${v}" ${v === sala.limiteDerribos ? 'selected' : ''}>${v} derribos</option>`).join('')}</select></label>
                                    <label>o al acabar el tiempo<select id="lobby-duracion" class="selector">${[3, 5, 8, 10, 15].map(v => `<option value="${v}" ${v === sala.duracionMin ? 'selected' : ''}>${v} minutos</option>`).join('')}</select></label>
                                   </div>`
                                : `<div class="mapa-elegido"><strong>${sala.limiteDerribos} derribos${esDosContraDos ? ' por equipo' : ''} o ${sala.duracionMin} min</strong><small>Reapareces a los 3 s de caer · elige el anfitrión</small></div>`}` : ''}
                    </div>
                    <div class="lobby-pilotos">
                        <div class="lobby-estado">
                            <span>${sala.jugadores.length} de ${sala.maxJugadores} pilotos · ${sala.jugadores.filter(j => j.listo).length} listos</span>
                            <span class="insignia ${inicio.ok ? 'exito' : 'aviso'}">${inicio.motivo}</span>
                        </div>
                        <div class="lobby-slots">${sala.jugadores.map(tarjetaPiloto).join('')}${huecos}</div>
                        <div class="lobby-pie">
                            <button id="lobby-btn-toggle-listo" class="boton ${yo.listo ? 'exito' : 'secundario'}">${ico('check')}<span>${yo.listo ? 'Listo' : 'Marcar como listo'}</span></button>
                            ${sala.esHost
                                ? `<button id="lobby-btn-iniciar-despegue" class="boton primario" ${inicio.ok ? '' : 'disabled'}>${ico('jugar')}<span>${inicio.ok ? 'Empezar partida' : inicio.motivo}</span></button>`
                                : `<button class="boton" disabled>${ico('reloj')}<span>${inicio.ok ? 'Esperando al anfitrión' : inicio.motivo}</span></button>`}
                        </div>
                    </div>
                </div>
            </div>`;
        cuerpo.scrollTop = scroll;
        panelClasificacionSala(cuerpo);

        document.getElementById('lobby-btn-copiar').onclick = () => {
            if (!codigo) { mostrarToast('El código aún se está generando'); return; }
            if (navigator.clipboard) navigator.clipboard.writeText(codigo).catch(() => { });
            sonar('click');
            mostrarToast('Código copiado: compártelo con tus rivales');
        };
        document.getElementById('lobby-btn-salir').onclick = () => {
            salirDeSala('Saliste de la sala');
            renderizarModalMultijugador('explorador');
        };
        document.getElementById('lobby-btn-toggle-listo').onclick = () => {
            yo.listo = !yo.listo;
            enviarComandoNativo('marcarListoRed', presenciaLocal());
            sonar(yo.listo ? 'item' : 'click');
            mostrarToast(yo.listo ? 'Estás listo. Esperando al resto…' : 'Ya no estás listo');
            renderizarSalaEspera();
        };
        cuerpo.querySelectorAll('[data-nave]').forEach(b => { b.onclick = () => { if (b.dataset.nave !== yo.nave) cambiarSeleccionSala({ nave: b.dataset.nave }); }; });
        cuerpo.querySelectorAll('[data-color]').forEach(b => { b.onclick = () => { const c = parseInt(b.dataset.color, 10); if (c !== yo.color) cambiarSeleccionSala({ color: c }); }; });
        cuerpo.querySelectorAll('[data-equipo]').forEach(b => { b.onclick = () => { const e = parseInt(b.dataset.equipo, 10); if (e !== yo.equipo) cambiarSeleccionSala({ equipo: e }); }; });
        const selMapa = document.getElementById('lobby-mapa');
        if (selMapa) selMapa.onchange = () => { sala.mapa = parseInt(selMapa.value, 10); enviarPresencia(); sonar('click'); renderizarSalaEspera(); };
        const selLimite = document.getElementById('lobby-limite');
        if (selLimite) selLimite.onchange = () => { sala.limiteDerribos = parseInt(selLimite.value, 10); enviarPresencia(); sonar('click'); };
        const selDuracion = document.getElementById('lobby-duracion');
        if (selDuracion) selDuracion.onchange = () => { sala.duracionMin = parseInt(selDuracion.value, 10); enviarPresencia(); sonar('click'); };
        cuerpo.querySelectorAll('[data-quitar]').forEach(b => {
            b.onclick = () => { sala.jugadores = sala.jugadores.filter(j => j.id !== b.dataset.quitar); sonar('click'); renderizarSalaEspera(); };
        });
        const btnBot = cuerpo.querySelector('[data-bot]');
        if (btnBot) btnBot.onclick = () => {
            agregarPilotoIA();
            sonar('item');
            renderizarSalaEspera();
        };
        const btnIniciar = document.getElementById('lobby-btn-iniciar-despegue');
        if (btnIniciar) btnIniciar.onclick = () => {
            if (!estadoInicioSala().ok) return;
            iniciarPartidaComoAnfitrion();
        };
    }

    // Arranca la partida con la composición de la sala (pilotos humanos e IA de práctica)
    function iniciarPartidaComoAnfitrion() {
        if (registroRondaEnCurso) return;
        const sala = salaMultijugador;
        if (!sala?.publicarClasificacion) { publicacionRonda = null; despegarAnfitrion(); return; }
        const rondaId = estado.red.proximaPartidaId;
        const pilotos = plantillaClasificacionActual();
        if (!esModoCompetitivo(sala.modalidad) || !rondaId || pilotos.some(j => j.esBot || !j.playerId || !j.consentimiento || j.rondaClasificacion !== rondaId)) {
            ofrecerVueloLocal('Todos los pilotos humanos deben autorizar la misma ronda para publicarla.'); return;
        }
        registroRondaEnCurso = true;
        publicacionRonda = { sala, rondaId, pilotos: pilotos.map(j => Object.assign({}, j)), confirmada: false, publicada: false };
        enviarComandoNativo('clasificacionIniciarRonda', { rondaId, modalidad: sala.modalidad, pilotos: pilotos.map(j => ({ playerId: j.playerId, consentimiento: j.consentimiento, equipo: j.equipo })) });
        mostrarToast('Verificando la autorización de todos los pilotos…');
    }

    function lanzarPartidaMultijugador() {
        const sala = salaMultijugador;
        sala.votosRevancha = null;
        partidaRedEnCurso = true;
        const yo = jugadorLocalSala();
        const bots = sala.jugadores.filter(j => j.esBot);
        const coop = sala.modalidad === 'Multijugador_Cooperativo';
        const ffa = sala.modalidad === 'Multijugador_Deathmatch';
        const pilotos = {};
        humanosRemotos().forEach(j => { pilotos[j.nombre] = { nave: j.nave, color: j.color, personalizacion: normalizarPersonalizacion(j.personalizacion), equipo: j.equipo, mmr: j.mmr ?? 1000 }; });
        const datosBot = (b) => ({ nombre: b.nombre, nave: b.nave, color: b.color, personalizacion: normalizarPersonalizacion(b.personalizacion), equipo: b.equipo });
        // Competitiva: solo humanos (con IA es práctica y no mueve el MMR)
        sala.clasificatoria = bots.length === 0 && humanosRemotos().length > 0 && esModoCompetitivo(sala.modalidad);
        lanzarPartida(sala.modalidad, sala.mapa, {
            multijugador: {
                equipoLocal: coop || ffa ? 1 : yo.equipo,
                pilotos,
                rivalesIA: coop ? [] : bots.filter(b => ffa || b.equipo !== yo.equipo).map(datosBot),
                aliadosIA: (coop ? bots : (ffa ? [] : bots.filter(b => b.equipo === yo.equipo))).map(datosBot),
                // Mundo 3D: el anfitrión lleva el marcador oficial y decide el final
                esHost: !!sala.esHost,
                nombreHost: sala.esHost ? estado.nombrePiloto : (sala.jugadores.find(j => j.esHost) || {}).nombre,
                nombreLocal: estado.nombrePiloto,
                mmrLocal: (estado.competitivo && estado.competitivo.mmr) ?? 1000,
                limiteDerribos: sala.limiteDerribos || 10,
                duracionSeg: (sala.duracionMin || 5) * 60,
                invertirCabeceo: !!estado.config.invertirCabeceo,
                clasificatoria: sala.clasificatoria
            }
        });
        sala.jugadores.forEach(j => { if (!j.esBot) j.listo = false; });
        actualizarIndicadoresRed();
    }

    // ---------------- Revancha: todos los pilotos humanos votan; el anfitrión despega al completarse
    function votarRevancha(quiere) {
        const sala = salaMultijugador;
        if (!sala) return;
        if (!sala.votosRevancha) sala.votosRevancha = new Set();
        if (quiere) sala.votosRevancha.add(estado.nombrePiloto);
        else sala.votosRevancha.delete(estado.nombrePiloto);
        enviarComandoNativo('revanchaRed', Object.assign(presenciaLocal(), { listo: quiere }));
        sonar(quiere ? 'item' : 'click');
        actualizarEstadoRevancha();
    }

    function actualizarEstadoRevancha() {
        const sala = salaMultijugador;
        const el = document.getElementById('fin-revancha-estado');
        if (!sala || !sala.votosRevancha) return;
        const humanos = sala.jugadores.filter(j => !j.esBot);
        const faltan = sala.minJugadores - sala.jugadores.length;
        if (el) {
            const filas = humanos.map(j => {
                const voto = sala.votosRevancha.has(j.nombre);
                return `<span class="voto ${voto ? 'si' : ''}">${ico(voto ? 'check' : 'reloj')}${escapar(j.esLocal ? 'Tú' : j.nombre)}</span>`;
            }).join('');
            let texto;
            if (sala.anfitrionSalio) texto = 'El anfitrión cerró la sala.';
            else if (faltan > 0) texto = 'Tu rival salió de la sala: vuelve a la sala para esperar a otro piloto.';
            else if (humanos.every(j => sala.votosRevancha.has(j.nombre))) texto = sala.esHost ? '¡Todos listos! Despegando…' : '¡Todos listos! El anfitrión inicia la revancha…';
            else texto = sala.votosRevancha.has(estado.nombrePiloto) ? 'Esperando a que el resto acepte la revancha…' : '¿Otra ronda? Vota para volver a luchar.';
            el.innerHTML = `<div class="votos">${filas}</div><p>${texto}</p>`;
            const btn = document.getElementById('fin-btn-revancha');
            if (btn) {
                const yaVoto = sala.votosRevancha.has(estado.nombrePiloto);
                btn.disabled = faltan > 0 || !!sala.anfitrionSalio;
                btn.classList.toggle('exito', yaVoto);
                btn.classList.toggle('primario', !yaVoto);
                btn.querySelector('span').textContent = yaVoto ? 'Esperando revancha…' : 'Volver a luchar';
            }
        }
        // El anfitrión lanza la revancha cuando todos los humanos la aceptaron
        if (sala.esHost && !partidaRedEnCurso && faltan <= 0 && humanos.length > 0 && humanos.every(j => sala.votosRevancha.has(j.nombre))) {
            setTimeout(() => {
                if (salaMultijugador === sala && !partidaRedEnCurso && sala.votosRevancha && humanos.every(j => sala.votosRevancha.has(j.nombre))) {
                    iniciarPartidaComoAnfitrion();
                }
            }, 900);
        }
    }

    function actualizarListaLobbyRed() {
        if (seccionModalActual !== 'multijugador') return;
        if (salaMultijugador) {
            // El código de sala del anfitrión llega desde el host nativo justo después de crearla
            if (salaMultijugador.esHost && !salaMultijugador.codigoMostrado && estado.red.activo && estado.red.codigoSala) {
                salaMultijugador.codigoMostrado = true;
                renderizarSalaEspera();
            }
            return;
        }
        const pestanaActiva = pestanasModal().querySelector('.pestana.activa .contador');
        const total = Array.isArray(estado.red.salasLan) ? estado.red.salasLan.length : 0;
        if (pestanaActiva && pestanaActiva.textContent !== String(total)) renderizarModalMultijugador('explorador');
    }

    // ------------------------------------------------------------------------
    // 3. TIENDA
    // ------------------------------------------------------------------------
    let ultimaCategoriaTienda = 'Aeronave';
    let naveTiendaMejoras = null; // avión que se está mejorando en la pestaña Mejoras

    function renderizarModalTienda(categoria) {
        ultimaCategoriaTienda = categoria;
        crearPestanas(pestanasModal(), [
            { id: 'Aeronave', ico: 'avion', texto: 'Aviones' },
            { id: 'Apariencia', ico: 'hangar', texto: 'Pinturas' },
            { id: 'Esquema', ico: 'hangar', texto: 'Esquemas' },
            { id: 'Sticker', ico: 'logro', texto: 'Stickers' },
            { id: 'Mejora', ico: 'progreso', texto: 'Mejoras' },
            { id: 'Poder', ico: 'poder', texto: 'Superpoderes' }
        ], categoria, renderizarModalTienda);
        const cuerpo = cuerpoModal();
        cuerpo.innerHTML = '';

        if (categoria === 'Mejora') return renderizarMejorasTienda(cuerpo);

        const grid = document.createElement('div');
        grid.className = 'grilla';
        catalogoArticulos.filter(a => a.categoria === categoria && (!a.soloRecompensa || estado.comprados.includes(a.id))).forEach(art => {
            const card = document.createElement('div');
            card.className = 'tarjeta';
            const adquirido = estado.comprados.includes(art.id);
            const equipado = [estado.aeronaveEquipada, estado.skinEquipada, estado.poderEquipado, ...Object.values(obtenerPersonalizacionAvion()).slice(0, 2)].includes(art.id);
            const alcanza = estado.monedas >= art.precio;
            if (equipado) card.classList.add('equipada');
            const muestra = art.categoria === 'Apariencia' ? `<span class="muestra-mini grande" style="background:#${art.color.toString(16).padStart(6, '0')}"></span>` : '';
            card.innerHTML = `
                ${art.categoria === 'Aeronave' ? retratoAvionHtml(art.id) : ''}
                <div class="tarjeta-cabecera">${muestra}<h3 class="tarjeta-titulo">${art.nombre}</h3>${equipado ? '<span class="insignia acento">Equipado</span>' : (adquirido ? '<span class="insignia exito">En tu hangar</span>' : '')}</div>
                <p class="tarjeta-texto">${art.desc}</p>
                ${art.categoria === 'Aeronave' ? `<details class="tarjeta-detalles"><summary>Rendimiento</summary>${fichaAvionHtml(art.id)}${adquirido ? resumenMejorasHtml(art.id) : ''}</details>` : ''}
                ${art.categoria === 'Poder' ? etiquetaPoderHtml(art.id) : ''}
                <div class="tarjeta-pie">
                    ${!adquirido?`<span class="precio">${formatoNumero(art.precio)} monedas</span>`:''}<button class="boton secundario" data-ver-articulo="${art.id}">${art.categoria==='Aeronave'?'Ver avión':'Ver en mi avión'}</button>
                </div>`;
            card.querySelector('[data-ver-articulo]').onclick=()=>abrirVistaArticulo(art,'tienda');
            grid.appendChild(card);
        });
        cuerpo.appendChild(grid);
    }

    // Mejoras: se elige el avión y se mejora solo ese (cada avión guarda sus propios niveles)
    function renderizarMejorasTienda(cuerpo) {
        const nave=estado.aeronaveEquipada;naveTiendaMejoras=nave;
        const s = estadisticasAvion(nave);

        const selector = document.createElement('div');
        selector.className = 'panel selector-mejoras';
        selector.innerHTML = `
            <div class="selector-mejoras-texto">
                <span class="etiqueta">Avión a mejorar</span>
                <small>Las mejoras de casco, escudo, motores y cañones son de cada avión.</small>
            </div>
            <strong>${escapar(nombreAvion(nave))}</strong>
            <div class="selector-mejoras-stats">
                <span>${ico('vida')} Casco <strong>${s.vida}</strong></span>
                <span>${ico('escudo')} Escudo <strong>${s.escudo}</strong></span>
                <span>${ico('velocidad')} Velocidad <strong>${100 + s.nMotor * 10}%</strong></span>
                <span>${ico('fuego')} Cadencia <strong>${100 + s.nCanon * 15}%</strong></span>
            </div>`;
        cuerpo.appendChild(selector);
        const grid = document.createElement('div');
        grid.className = 'grilla';
        catalogoArticulos.filter(a => a.categoria === 'Mejora').forEach(art => {
            const nivel = nivelMejora(art.id, nave);
            const esMax = nivel >= art.nivelMax;
            const costo = art.precioBase * (nivel + 1);
            const alcanza = estado.monedas >= costo;
            const card = document.createElement('div');
            card.className = 'tarjeta' + (art.porAvion ? '' : ' mejora-piloto');
            card.innerHTML = `
                <div class="tarjeta-cabecera"><h3 class="tarjeta-titulo">${art.nombre}</h3><span class="insignia ${esMax ? 'exito' : ''}">Nivel ${nivel}/${art.nivelMax}</span></div>
                <span class="insignia ${art.porAvion ? 'acento' : 'oro'} ambito-mejora">${art.porAvion ? `${ico('avion')} ${escapar(nombreAvion(nave))}` : `${ico('usuario')} Del piloto · todos los aviones`}</span>
                <p class="tarjeta-texto">${art.desc}</p>
                <div class="mejora-niveles">${Array.from({ length: art.nivelMax }, (_, i) => `<span class="${i < nivel ? 'lleno' : ''}"></span>`).join('')}</div>
                <div class="tarjeta-pie">
                    <span class="precio">${esMax?'Nivel máximo':formatoNumero(costo)+' monedas'}</span><button class="boton secundario" data-ver-articulo="${art.id}">Ver en mi avión</button>
                </div>`;
            card.querySelector('[data-ver-articulo]').onclick=()=>abrirVistaArticulo(art,'tienda');
            grid.appendChild(card);
        });
        cuerpo.appendChild(grid);
    }

    function comprarMejora(art, costo, nave) {
        if (estado.monedas < costo || compraEnCurso) return;
        if (conBaseDatos()) {
            // La base de datos valida el precio y el saldo, y guarda el nivel de ESTE avión
            compraEnCurso = true;
            enviarComandoNativo('comprarMejora', { id: art.id, nave: art.porAvion ? nave : '', estado: estadoParaGuardar() });
            if(galeriaFlota)actualizarPersonalizacionGaleria();else renderizarModalTienda('Mejora');
            return;
        }
        sonar('compra');
        estado.monedas -= costo;
        if (art.porAvion) {
            const d = estado.mejorasNave[nave] || (estado.mejorasNave[nave] = {});
            d[art.id] = (d[art.id] || 0) + 1;
        } else {
            estado.mejoras[art.id] = (estado.mejoras[art.id] || 0) + 1;
        }
        verificarNuevosLogros();
        guardarEstadoLocal();
        refrescarMenuPrincipal();
        if(galeriaFlota)actualizarPersonalizacionGaleria();else renderizarModalTienda('Mejora');
        mostrarToast(`${art.nombre}: nivel ${nivelMejora(art.id, nave)}${art.porAvion ? ' en ' + nombreAvion(nave) : ''}`);
    }

    function comprarItem(art) {
        if (!art || estado.comprados.includes(art.id) || estado.monedas < art.precio || compraEnCurso) return;
        if (conBaseDatos()) {
            compraEnCurso = true;
            enviarComandoNativo('comprarArticulo', { id: art.id, estado: estadoParaGuardar() });
            if (!galeriaFlota) renderizarModalTienda(art.categoria);
            return;
        }
        sonar('compra');
        estado.monedas -= art.precio;
        if (!estado.comprados.includes(art.id)) estado.comprados.push(art.id);
        equiparItem(art, true, null);
        verificarNuevosLogros();
        guardarEstadoLocal();
        refrescarMenuPrincipal();
        if (!galeriaFlota) renderizarModalTienda(art.categoria);
        mostrarToast(['Esquema', 'Sticker'].includes(art.categoria) ? `Compraste ${art.nombre}` : `Compraste y equipaste ${art.nombre}`);
    }

    function equiparItem(art, silencioso = false, volverA = 'inventario') {
        if (!silencioso) sonar('click');
        if (art.categoria === 'Aeronave') estado.aeronaveEquipada = art.id;
        if (art.categoria === 'Apariencia') estado.skinEquipada = art.id;
        if (art.categoria === 'Poder') estado.poderEquipado = art.id;
        guardarEstadoLocal();
        refrescarMenuPrincipal();
        if (silencioso) return;
        mostrarToast(`Equipado: ${art.nombre}`);
        if (volverA === 'tienda') renderizarModalTienda(art.categoria);
        else renderizarModalInventario(art.categoria);
    }

    // ------------------------------------------------------------------------
    // 4. HANGAR (equipar lo que ya tienes)
    // ------------------------------------------------------------------------
    function renderizarModalInventario(categoria) {
        const cuenta = (cat) => catalogoArticulos.filter(a => a.categoria === cat && estado.comprados.includes(a.id)).length;
        crearPestanas(pestanasModal(), [
            { id: 'Aeronave', ico: 'avion', texto: 'Aviones', contador: cuenta('Aeronave') },
            { id: 'Apariencia', ico: 'hangar', texto: 'Pinturas', contador: cuenta('Apariencia') },
            { id: 'Esquema', ico: 'hangar', texto: 'Esquemas', contador: cuenta('Esquema') },
            { id: 'Sticker', ico: 'logro', texto: 'Stickers', contador: cuenta('Sticker') },
            { id: 'Poder', ico: 'poder', texto: 'Superpoderes', contador: cuenta('Poder') }
        ], categoria, renderizarModalInventario);
        const cuerpo = cuerpoModal();
        const propios = catalogoArticulos.filter(a => a.categoria === categoria && estado.comprados.includes(a.id));
        const bloqueados = catalogoArticulos.filter(a => a.categoria === categoria && !estado.comprados.includes(a.id)).length;
        cuerpo.innerHTML = '';
        const herramientas = document.createElement('div');
        herramientas.className = 'equipo-herramientas';
        herramientas.innerHTML = '<span>Tu equipo</span><button class="boton secundario pequeno" data-equipo-mejorar>Mejorar nave</button><button class="boton fantasma pequeno" data-equipo-catalogo>Ver tienda</button>';
        herramientas.querySelector('[data-equipo-mejorar]').onclick = () => abrirModal('tienda', 'Mejora');
        herramientas.querySelector('[data-equipo-catalogo]').onclick = () => abrirModal('tienda', categoria);
        cuerpo.appendChild(herramientas);
        const grid = document.createElement('div');
        grid.className = 'grilla';
        propios.forEach(art => {
            const equipado = [estado.aeronaveEquipada, estado.skinEquipada, estado.poderEquipado, ...Object.values(obtenerPersonalizacionAvion()).slice(0, 2)].includes(art.id);
            const card = document.createElement('div');
            card.className = 'tarjeta' + (equipado ? ' equipada' : '');
            card.innerHTML = `
                ${art.categoria === 'Aeronave' ? retratoAvionHtml(art.id) : ''}
                <div class="tarjeta-cabecera">${art.categoria === 'Apariencia' ? `<span class="muestra-mini grande" style="background:#${art.color.toString(16).padStart(6, '0')}"></span>` : ''}<h3 class="tarjeta-titulo">${art.nombre}</h3>${equipado ? '<span class="insignia acento">Equipado</span>' : ''}</div>
                <p class="tarjeta-texto">${art.desc}</p>
                ${art.categoria === 'Aeronave' ? `<details class="tarjeta-detalles"><summary>Rendimiento</summary>${fichaAvionHtml(art.id)}</details>` : ''}
                ${art.categoria === 'Poder' ? etiquetaPoderHtml(art.id) : ''}
                <div class="tarjeta-pie">${['Aeronave', 'Apariencia', 'Esquema', 'Sticker'].includes(art.categoria) ? '<button class="boton secundario">Ver y elegir</button>' : equipado ? `<button class="boton" disabled>${ico('check')}<span>En uso</span></button>` : `<button class="boton secundario">${ico('hangar')}<span>Equipar</span></button>`}</div>`;
            if (['Aeronave', 'Apariencia', 'Esquema', 'Sticker'].includes(art.categoria)) card.querySelector('button').onclick = () => abrirVistaArticulo(art, 'inventario');
            else if (!equipado) card.querySelector('button').onclick = () => equiparItem(art);
            grid.appendChild(card);
        });
        cuerpo.appendChild(grid);
        if (bloqueados > 0) {
            const aviso = document.createElement('div');
            aviso.className = 'aviso-caja';
            aviso.style.marginTop = '1rem';
            aviso.innerHTML = `${ico('tienda')}<span>Hay ${bloqueados} más disponibles en la tienda.</span>`;
            const ir = document.createElement('button');
            ir.className = 'boton secundario pequeno';
            ir.textContent = 'Ver en la tienda';
            ir.onclick = () => abrirModal('tienda', categoria);
            aviso.appendChild(ir);
            cuerpo.appendChild(aviso);
        }
    }

    // ------------------------------------------------------------------------
    // 5. PROGRESO (rango, logros y estadísticas)
    // ------------------------------------------------------------------------
    // Bitácora de rarezas: lo que casi nunca se ve (se guarda con los logros de la cuenta)
    function renderizarBitacora(cuerpo) {
        const P = window.PoderesCargables;
        if (!P) { cuerpo.innerHTML = ''; return; }
        const n = rarezasDescubiertas(), total = P.RAREZAS.length;
        cuerpo.innerHTML = `
            <div class="bitacora-cabecera">
                <p class="tarjeta-texto">Cosas que muy pocas veces aparecen en el cielo. La primera vez que veas cada una se apunta aquí y te da monedas.</p>
                <div class="barra"><div class="barra-relleno" style="width:${(n / total) * 100}%"></div></div>
                <strong>${n} / ${total}</strong>
            </div>
            <div class="grilla">${P.RAREZAS.map(r => {
                const ok = estado.logros.includes(r.id);
                return `
                    <div class="tarjeta rareza ${ok ? 'descubierta' : 'oculta-rareza'}">
                        <div class="tarjeta-cabecera"><span class="insignia ${ok ? 'oro' : ''}">${ok ? `${ico('estrellaLlena')} Descubierta` : `${ico('candado')} Sin descubrir`}</span><span class="precio">${ico('moneda')}+${formatoNumero(r.premio)}</span></div>
                        <h3 class="tarjeta-titulo">${ok ? escapar(r.nombre) : '? ? ?'}</h3>
                        <p class="tarjeta-texto">${ok ? escapar(r.desc) : 'Sigue volando: quizá la veas en tu próxima partida.'}</p>
                        <small class="donde">${ico('mapa')} ${escapar(r.donde)}</small>
                    </div>`;
            }).join('')}</div>`;
    }

    // Rarezas vistas en una partida: las nuevas se apuntan en la bitácora y dan su premio
    function procesarRarezas(lista) {
        const P = window.PoderesCargables;
        const nuevas = [];
        if (!P || !Array.isArray(lista)) return nuevas;
        if (lista.includes('RAREZA_CONDOR_DORADO_CAPTURADO') || lista.includes('RAREZA_CONDOR_FUGAZ_CAZADO')) estado.cazoLeyenda = true;
        lista.forEach(id => {
            const r = P.rareza(id);
            if (!r || estado.logros.includes(id)) return;
            estado.logros.push(id);
            estado.monedas += r.premio;
            nuevas.push(r);
        });
        return nuevas;
    }

    function renderizarModalProgreso(pestana) {
        const obtenidos = estado.logros.filter(id => listaLogros.some(l => l.id === id)).length;
        crearPestanas(pestanasModal(), [
            { id: 'rango', ico: 'progreso', texto: 'Nivel' },
            { id: 'competitivo', ico: 'diana', texto: 'Competitivo', contador: (estado.competitivo.medallas || []).length || undefined },
            { id: 'logros', ico: 'logros', texto: 'Logros', contador: `${obtenidos}/${listaLogros.length}` },
            { id: 'rarezas', ico: 'estrellaLlena', texto: 'Bitácora', contador: `${rarezasDescubiertas()}/${totalRarezas()}` },
            { id: 'estadisticas', ico: 'grafico', texto: 'Estadísticas' }
        ], pestana, renderizarModalProgreso);
        const cuerpo = cuerpoModal();

        if (pestana === 'competitivo') return renderizarCompetitivo(cuerpo);
        if (pestana === 'rarezas') return renderizarBitacora(cuerpo);

        if (pestana === 'logros') {
            const misionesHechas = Object.keys(estado.estrellasNivel).filter(k => estado.estrellasNivel[k] > 0).length;
            const progreso = {
                LOGRO_PRIMERA_VICTORIA: [estado.victorias, 1],
                LOGRO_CAZADOR_10: [estado.bajas, 10],
                LOGRO_CAZADOR_50: [estado.bajas, 50],
                LOGRO_COMBO_5: [estado.comboMax, 5],
                LOGRO_PRIMER_JEFE: [estado.jefes, 1],
                LOGRO_CAMPANA_COMPLETA: [misionesHechas, 10],
                LOGRO_MEJORA_MAX: [nivelMaximoMejoras(), 5],
                LOGRO_MILLONARIO: [estado.monedas, 2000],
                LOGRO_TESTIGO: [rarezasDescubiertas(), 3],
                LOGRO_BITACORA: [rarezasDescubiertas(), totalRarezas()]
            };
            cuerpo.innerHTML = `<div class="grilla">${listaLogros.map(l => {
                const ok = estado.logros.includes(l.id);
                const pr = progreso[l.id];
                const actual = pr ? Math.min(pr[0], pr[1]) : 0;
                return `
                    <div class="tarjeta ${ok ? 'equipada' : ''}">
                        <div class="tarjeta-cabecera"><span class="insignia ${ok ? 'exito' : ''}">${ok ? `${ico('check')} Obtenido` : 'Pendiente'}</span><span class="precio">${ico('moneda')}+${formatoNumero(l.premio)}</span></div>
                        <h3 class="tarjeta-titulo">${l.titulo}</h3>
                        <p class="tarjeta-texto">${l.desc}</p>
                        ${!ok && pr && pr[1] > 1 ? `<div class="progreso-logro"><div class="barra"><div class="barra-relleno" style="width:${(actual / pr[1]) * 100}%"></div></div><span>${formatoNumero(actual)} / ${formatoNumero(pr[1])}</span></div>` : ''}
                    </div>`;
            }).join('')}</div>`;
            return;
        }

        if (pestana === 'estadisticas') {
            const totalEstrellas = Object.values(estado.estrellasNivel).reduce((a, b) => a + b, 0);
            const tasa = estado.partidas > 0 ? Math.round((estado.victorias / estado.partidas) * 100) : 0;
            cuerpo.innerHTML = `
                <div class="datos-grandes">
                    <div class="dato-grande"><span>Partidas</span><strong>${formatoNumero(estado.partidas)}</strong></div>
                    <div class="dato-grande"><span>Victorias</span><strong>${formatoNumero(estado.victorias)}</strong></div>
                    <div class="dato-grande"><span>Tasa de victoria</span><strong>${tasa}%</strong></div>
                    <div class="dato-grande"><span>Derribos</span><strong>${formatoNumero(estado.bajas)}</strong></div>
                    <div class="dato-grande"><span>Jefes derrotados</span><strong>${formatoNumero(estado.jefes)}</strong></div>
                    <div class="dato-grande"><span>Mejor cadena</span><strong>x${estado.comboMax}</strong></div>
                    <div class="dato-grande"><span>Estrellas</span><strong>${totalEstrellas}/30</strong></div>
                    <div class="dato-grande"><span>Racha diaria</span><strong>${estado.rachaDias || 0} días</strong></div>
                    <div class="dato-grande"><span>Tiempo de vuelo</span><strong>${formatoHoras(estado.competitivo.segundosVuelo || 0)}</strong></div>
                </div>`;
            return;
        }

        const { niv, xpBase, xpMeta, pct } = progresoNivel();
        const disponible = regaloDisponible();
        cuerpo.innerHTML = `
            <div class="panel resumen-rango">
                <div class="insignia-rango">${niv}</div>
                <div class="rango-datos">
                    <span class="etiqueta">Rango actual</span>
                    <span class="rango-nombre">${obtenerRangoAmigable(niv)}</span>
                    <div class="barra"><div class="barra-relleno" style="width:${pct}%"></div></div>
                    <div class="rango-xp"><span>${formatoNumero(estado.xp - xpBase)} / ${formatoNumero(xpMeta - xpBase)} XP</span><span>Siguiente: ${obtenerRangoAmigable(niv + 1)}</span></div>
                </div>
            </div>
            <h3 class="seccion-titulo">Escalafón</h3>
            <div class="escalafon">${RANGOS.map((r, i) => `<span class="insignia ${i + 1 < niv ? 'exito' : (i + 1 === niv ? 'oro' : '')}">${i + 1}. ${r}</span>`).join('')}</div>
            <h3 class="seccion-titulo">Regalo diario</h3>
            <div class="aviso-caja">
                ${ico('regalo')}
                <span>${disponible ? `Tu regalo de hoy está listo (racha: ${estado.rachaDias || 0} días).` : 'Ya recibiste el regalo de hoy. Vuelve mañana para mantener la racha.'}</span>
                <button id="prog-btn-diario" class="boton ${disponible ? 'primario' : ''} pequeno" ${disponible ? '' : 'disabled'}>${disponible ? 'Reclamar' : 'Reclamado'}</button>
            </div>`;
        const btn = document.getElementById('prog-btn-diario');
        if (disponible) btn.onclick = reclamarRecompensaDiaria;
    }

    const formatoHoras = (seg) => {
        seg = Math.max(0, seg | 0);
        const h = Math.floor(seg / 3600), m = Math.floor((seg % 3600) / 60);
        return h > 0 ? `${h} h ${m} min` : `${m} min`;
    };

    const NOMBRE_CORTO_MODO = {
        CampanaCasual: 'Campaña', CampanaIntercepcion: 'Intercepción Titicaca', BatallaLibre: 'Batalla libre', TutorialInteractivo: 'Tutorial',
        Multijugador_1v1: 'Duelo', Multijugador_2v2: '2 vs 2', Multijugador_Cooperativo: 'Cooperativo',
        Multijugador_Deathmatch: 'Deathmatch 3D', Multijugador_2v2_Arena: '2 vs 2 · 3D'
    };

    // MMR, liga y división, medallas (rango, vuelo y combate) e historial de partidas
    function renderizarCompetitivo(cuerpo) {
        const c = estado.competitivo || {};
        const r = rangoPropio();
        const mmr = c.mmr ?? 1000;
        const pct = r.mmrSiguiente > 0 ? Math.max(0, Math.min(100, ((mmr - r.mmrMinimo) / Math.max(1, r.mmrSiguiente - r.mmrMinimo)) * 100)) : 100;
        const pc = c.partidasClasificatorias || 0;
        const tasa = pc > 0 ? Math.round(((c.victoriasClasificatorias || 0) / pc) * 100) : 0;
        const kd = (c.muertesPvp || 0) > 0 ? ((c.derribosPvp || 0) / c.muertesPvp).toFixed(2) : String(c.derribosPvp || 0);
        const medallas = c.medallas || [];
        const proximas = c.proximas || [];
        const historial = estado.historial || [];
        cuerpo.innerHTML = `
            <div class="panel resumen-rango competitivo" style="--liga:${r.color || '#a2b4c9'}">
                <div class="emblema-liga">${ico('logros')}</div>
                <div class="rango-datos">
                    <span class="etiqueta">Rango competitivo</span>
                    <span class="rango-nombre">${escapar(r.nombre)}</span>
                    ${r.calibrando
                        ? `<div class="rango-xp"><span>Juega ${r.partidasParaRango} partida${r.partidasParaRango === 1 ? '' : 's'} competitiva${r.partidasParaRango === 1 ? '' : 's'} más para obtener tu rango.</span><span>MMR provisional: ${mmr}</span></div>`
                        : `<div class="barra"><div class="barra-relleno" style="width:${pct}%;background:var(--liga)"></div></div>
                           <div class="rango-xp"><span>${mmr} MMR · máximo ${c.mmrMax || mmr}</span><span>${r.mmrSiguiente > 0 ? `Siguiente división: ${r.mmrSiguiente}` : 'Liga máxima'}</span></div>`}
                </div>
            </div>
            <p class="tarjeta-texto nota-mmr">El MMR sube al ganar y baja al perder en las partidas entre pilotos humanos (duelo, 2 vs 2 y deathmatch). Ganar a rivales mejor clasificados da más puntos. Las partidas con pilotos IA no cuentan.</p>
            <div class="datos-grandes">
                <div class="dato-grande"><span>Partidas competitivas</span><strong>${formatoNumero(pc)}</strong></div>
                <div class="dato-grande"><span>Victorias</span><strong>${tasa}%</strong></div>
                <div class="dato-grande"><span>Derribos / caídas</span><strong>${formatoNumero(c.derribosPvp || 0)} / ${formatoNumero(c.muertesPvp || 0)}</strong></div>
                <div class="dato-grande"><span>Proporción</span><strong>${kd}</strong></div>
                <div class="dato-grande"><span>Tiempo de vuelo</span><strong>${formatoHoras(c.segundosVuelo || 0)}</strong></div>
            </div>
            <h3 class="seccion-titulo">Medallas</h3>
            ${medallas.length ? `<div class="medallas">${medallas.map(m => `<div class="medalla" style="--medalla:${m.color}"><span class="medalla-icono">${ico(m.tipo === 'vuelo' ? 'avion' : (m.tipo === 'rango' ? 'logros' : 'diana'))}</span><strong>${escapar(m.nombre)}</strong><small>${escapar(m.desc)}</small></div>`).join('')}</div>`
                : `<div class="aviso-caja">${ico('logros')}<span>Aún no tienes medallas. Vuela una hora o gana una partida competitiva para conseguir la primera.</span></div>`}
            ${proximas.length ? `<h3 class="seccion-titulo">Próximas medallas</h3><div class="grilla">${proximas.map(m => `
                <div class="tarjeta"><div class="tarjeta-cabecera"><h3 class="tarjeta-titulo">${escapar(m.nombre)}</h3><span class="muestra-mini" style="background:${m.color}"></span></div>
                <div class="progreso-logro"><div class="barra"><div class="barra-relleno" style="width:${Math.min(100, (m.actual / Math.max(1, m.meta)) * 100)}%"></div></div><span>${formatoNumero(m.actual)} / ${formatoNumero(m.meta)} ${escapar(m.unidad)}</span></div></div>`).join('')}</div>` : ''}
            <h3 class="seccion-titulo">Últimas partidas</h3>
            ${historial.length ? `<div class="tabla-historial">${historial.map(h => `
                <div class="fila-historial ${h.victoria ? 'victoria' : 'derrota'}">
                    <span class="resultado">${h.victoria ? 'Victoria' : 'Derrota'}</span>
                    <span>${escapar(NOMBRE_CORTO_MODO[h.modalidad] || h.modalidad)}${h.posicion ? ` · ${h.posicion}º de ${h.jugadores}` : ''}</span>
                    <span>${h.derribos} derribos${h.muertes ? ` · ${h.muertes} caídas` : ''}</span>
                    <span>${formatoHoras(h.duracion)}</span>
                    <span class="delta ${h.mmrDelta > 0 ? 'sube' : (h.mmrDelta < 0 ? 'baja' : '')}">${h.mmrDelta == null ? '—' : (h.mmrDelta > 0 ? '+' : '') + h.mmrDelta + ' MMR'}</span>
                    <small>${escapar(h.fecha)}</small>
                </div>`).join('')}</div>` : `<p class="tarjeta-texto">${conBaseDatos() ? 'Todavía no hay partidas registradas.' : 'El historial se guarda en la base de datos del juego (no disponible en el navegador).'}</p>`}`;
    }

    // ------------------------------------------------------------------------
    // 6. AJUSTES (juego, audio, gráficos y controles; un único guardado)
    // ------------------------------------------------------------------------
    let borradorAjustes = null;

    function renderizarModalAjustes(pestana) {
        if (cancelarCapturaTecla) cancelarCapturaTecla();
        if (!pestana) {
            borradorAjustes = Object.assign({}, CONFIG_POR_DEFECTO, estado.config, { calidadGrafica: calidadEfectiva(), nombrePiloto: estado.nombrePiloto });
            pestana = 'juego';
        }
        crearPestanas(pestanasModal(), [
            { id: 'juego', ico: 'usuario', texto: 'Juego' },
            { id: 'audio', ico: 'sonido', texto: 'Audio' },
            { id: 'graficos', ico: 'grafico', texto: 'Gráficos' },
            { id: 'controles', ico: 'mando', texto: 'Controles' },
            { id: 'accesibilidad', ico: 'usuario', texto: 'Accesibilidad' }
        ].concat(conBaseDatos() ? [{ id: 'cuenta', ico: 'usuario', texto: 'Cuenta' }] : []), pestana, renderizarModalAjustes);
        const cuerpo = cuerpoModal();
        const b = borradorAjustes;
        if (pestana === 'cuenta') return renderizarAjustesCuenta(cuerpo);
        const fila = (titulo, texto, control) => `<div class="fila-ajuste"><div class="fila-ajuste-texto"><strong>${titulo}</strong><small>${texto}</small></div><div class="fila-ajuste-control">${control}</div></div>`;
        const segmentado = (id, opciones, valor) => `<div class="segmentado" data-seg="${id}">${opciones.map(([v, t]) => `<button data-valor="${v}" class="${String(valor) === String(v) ? 'activo' : ''}">${t}</button>`).join('')}</div>`;
        let html = '<div class="ajustes-grupo">';

        if (pestana === 'juego') {
            html += fila('Nombre de piloto', 'Se muestra en el menú y en las salas multijugador.', `<input id="cfg-nombre" class="entrada" maxlength="16" value="${escapar(b.nombrePiloto)}" />`);
            html += fila('Variante de poder', 'Rápida: carga más corta y menor potencia. Potente: más carga y mayor daño.', segmentado('variantePoder', [['equilibrado', 'Equilibrada'], ['rapido', 'Rápida'], ['potente', 'Potente']], b.variantePoder || 'equilibrado'));
            html += fila('Dificultad', 'Fácil: menos daño. Difícil: los enemigos apuntan a donde te mueves y ganas +30 % de puntos.', segmentado('dificultad', [['facil', 'Fácil'], ['normal', 'Normal'], ['dificil', 'Difícil']], b.dificultad));
        } else if (pestana === 'audio') {
            html += fila('Volumen de efectos', 'Disparos, motores, explosiones y alertas.', `<input id="cfg-volumen" class="rango" type="range" min="0" max="100" value="${b.volumenEfectos}" /><span class="valor-rango" data-valor-de="cfg-volumen">${b.volumenEfectos}%</span>`);
            html += fila('Música', 'Volumen de la música durante tu vuelo.', `<input id="cfg-musica" class="rango" type="range" min="0" max="100" value="${b.volumenMusica ?? 25}" /><span class="valor-rango" data-valor-de="cfg-musica">${b.volumenMusica ?? 25}%</span>`);
            html += fila('Silenciar todo', 'Desactiva todos los sonidos del juego.', `<label class="interruptor"><input id="cfg-silencio" type="checkbox" ${b.audioSilenciado ? 'checked' : ''} /><span></span></label>`);
        } else if (pestana === 'graficos') {
            html += fila('Presentación de combate', 'Competitiva estabiliza la cámara y reduce destellos y halo durante el vuelo. El hangar conserva tus ajustes.', segmentado('perfilVisual', [['cinematico', 'Cinemática'], ['competitivo', 'Competitiva']], b.perfilVisual || 'cinematico'));
            html += fila('Calidad gráfica', 'Elige el detalle de sombras y atmósfera. Ultra prioriza la presentación visual y exige más GPU.', segmentado('calidadGrafica', [['baja', 'Baja'], ['media', 'Media'], ['alta', 'Alta'], ['ultra', 'Ultra']], b.calidadGrafica));
            html += fila('Luz cinematográfica', 'Ajusta el halo luminoso y el tratamiento del color. 0 % desactiva este efecto.', `<input id="cfg-cinematica" class="rango" type="range" min="0" max="100" value="${b.intensidadCinematica ?? 80}" /><span class="valor-rango" data-valor-de="cfg-cinematica">${b.intensidadCinematica ?? 80}%</span>`);
            html += fila('Vibración de cámara', 'Temblor en explosiones e impactos. 0 % lo desactiva.', `<input id="cfg-sacudida" class="rango" type="range" min="0" max="100" value="${Math.round(b.intensidadSacudida * 100)}" /><span class="valor-rango" data-valor-de="cfg-sacudida">${Math.round(b.intensidadSacudida * 100)}%</span>`);
            html += fila('Pantalla completa', 'También con la tecla F11.', `<button id="cfg-btn-fullscreen" class="boton secundario pequeno">${ico('pantalla')}<span>Alternar</span></button>`);
            html += fila('Mostrar rendimiento', 'FPS y tiempo del 95 % de los fotogramas durante el vuelo. Un tiempo menor indica mayor fluidez.', `<label class="interruptor"><input id="cfg-rendimiento" type="checkbox" ${b.mostrarRendimiento ? 'checked' : ''} /><span></span></label>`);
            html += '<details class="informe-rendimiento"><summary id="cfg-informe-rendimiento">Informe local de rendimiento</summary><p class="ayuda">Selecciona y copia este informe para comparar equipos o comunicar un problema. Las mediciones permanecen en esta sesión.</p><textarea id="cfg-informe-datos" class="entrada" rows="8" readonly aria-label="Informe de rendimiento"></textarea></details>';
        } else if (pestana === 'accesibilidad') {
            html += '<p class="tarjeta-texto">Adapta la presentación a tu forma de jugar.</p>';
        } else {
            html += fila('Pilotaje', 'Con teclado (WASD o flechas) o siguiendo el cursor del ratón.', segmentado('controlRaton', [['false', 'Teclado'], ['true', 'Ratón']], b.controlRaton));
            html += fila('Mundo 3D: invertir cabeceo', 'Normal: W baja el morro y S lo sube (como un avión real). Invertido: W sube.', segmentado('invertirCabeceo', [['false', 'Normal'], ['true', 'Invertido']], !!b.invertirCabeceo));
            html += `<h3 class="seccion-titulo">Controles</h3><div class="lista-teclas">
                ${[['Mover', ['W', 'A', 'S', 'D'], 'Stick izq.'], ['Disparar', ['Espacio', 'Clic izq.'], 'A / RT'], ['Tonel evasivo', ['Shift', 'F'], 'X / LB'], ['Superpoder', ['Q', 'E', 'Clic der.'], 'B / RB'], ['Pausa', ['Esc', 'P'], 'Start'], ['Pantalla completa', ['F11'], '']]
                    .map(([accion, teclas, mando]) => `<div class="tecla-fila"><span>${accion}</span><span class="teclas">${teclas.map(t => `<kbd>${t}</kbd>`).join('')}${mando ? `<kbd>${ico('mando')} ${mando}</kbd>` : ''}</span></div>`).join('')}
            </div>
            <h3 class="seccion-titulo">Mundo 3D (Deathmatch y 2 vs 2 3D)</h3><div class="lista-teclas">
                ${[['Cabeceo (morro arriba / abajo)', ['W', 'S'], 'Stick izq.'], ['Girar', ['A', 'D'], 'Stick izq.'], ['Alabeo fino', ['Q', 'E'], ''], ['Acelerar / frenar', ['Shift', 'Ctrl'], 'RT / LT'], ['Disparar', ['Espacio', 'Clic izq.'], 'A'], ['Tonel evasivo', ['F'], 'X / LB'], ['Superpoder', ['R', 'Clic der.'], 'B / RB'], ['Marcador', ['Tab'], 'Select']]
                    .map(([accion, teclas, mando]) => `<div class="tecla-fila"><span>${accion}</span><span class="teclas">${teclas.map(t => `<kbd>${t}</kbd>`).join('')}${mando ? `<kbd>${ico('mando')} ${mando}</kbd>` : ''}</span></div>`).join('')}
            </div>`;
        }
        html += `</div><div class="pie-ajustes">
            <button id="cfg-btn-reset" class="boton fantasma">${ico('rotar')}<span>Restaurar valores</span></button>
            <button id="cfg-btn-guardar" class="boton primario">${ico('check')}<span>Guardar</span></button>
        </div>`;
        cuerpo.innerHTML = html;
        if (pestana === 'controles' || pestana === 'accesibilidad') configurarControlesAvanzados(cuerpo, b, pestana === 'accesibilidad');

        const nombre = document.getElementById('cfg-nombre');
        if (nombre) nombre.oninput = () => { b.nombrePiloto = nombre.value; };
        const rangos = { 'cfg-cinematica': (v) => { b.intensidadCinematica = v; }, 'cfg-musica': (v) => { b.volumenMusica = v; }, 'cfg-volumen': (v) => { b.volumenEfectos = v; }, 'cfg-sacudida': (v) => { b.intensidadSacudida = v / 100; } };
        Object.keys(rangos).forEach(id => {
            const r = document.getElementById(id);
            if (!r) return;
            const pintar = () => { r.style.setProperty('--valor', r.value + '%'); const et = cuerpo.querySelector(`[data-valor-de="${id}"]`); if (et) et.textContent = r.value + '%'; };
            pintar();
            r.oninput = () => { rangos[id](parseInt(r.value, 10)); pintar(); };
        });
        const silencio = document.getElementById('cfg-silencio');
        if (silencio) silencio.onchange = () => { b.audioSilenciado = silencio.checked; };
        cuerpo.querySelectorAll('[data-seg]').forEach(seg => {
            seg.querySelectorAll('button').forEach(btn => {
                btn.onclick = () => {
                    sonar('click');
                    const clave = seg.dataset.seg;
                    b[clave] = (clave === 'controlRaton' || clave === 'invertirCabeceo') ? btn.dataset.valor === 'true' : btn.dataset.valor;
                    seg.querySelectorAll('button').forEach(x => x.classList.toggle('activo', x === btn));
                };
            });
        });
        const fs = document.getElementById('cfg-btn-fullscreen');
        if (fs) fs.onclick = alternarPantallaCompleta;
        const rendimiento = document.getElementById('cfg-rendimiento');
        if (rendimiento) rendimiento.onchange = () => { b.mostrarRendimiento = rendimiento.checked; };
        const informe = document.getElementById('cfg-informe-rendimiento');
        if (informe) informe.onclick = () => {
            const datos = window.Motor3D && window.Motor3D.diagnosticoRendimiento ? window.Motor3D.diagnosticoRendimiento() : { medicion:null };
            datos.red = { rttMs: Number.isFinite(estado.red.latencia) && estado.red.latencia >= 0 ? estado.red.latencia : null };
            document.getElementById('cfg-informe-datos').value = JSON.stringify(datos,null,2);
        };

        document.getElementById('cfg-btn-guardar').onclick = () => {
            const nombreNuevo = limpiarNombre(b.nombrePiloto);
            if (salaMultijugador && nombreNuevo !== estado.nombrePiloto) {
                mostrarToast('Sal de la sala multijugador para cambiar tu nombre');
                return;
            }
            if (nombreNuevo.length < 3) {
                mostrarToast('El nombre debe tener al menos 3 caracteres');
                return;
            }
            if (conBaseDatos()) {
                // El nombre es único por equipo: lo valida la base de datos
                if (nombreNuevo !== estado.nombrePiloto) enviarComandoNativo('cambiarNombrePiloto', { nombre: nombreNuevo });
            } else {
                estado.nombrePiloto = nombreNuevo;
            }
            estado.nombreConfirmado = true;
            const { nombrePiloto, ...config } = b;
            if (config.calidadGrafica !== calidadEfectiva()) config.calidadElegida = true;
            estado.config = Object.assign({}, estado.config, config);
            guardarEstadoLocal();
            refrescarMenuPrincipal();
            sonar('item');
            cerrarModal();
            mostrarToast('Ajustes guardados');
        };
        document.getElementById('cfg-btn-reset').onclick = () => {
            borradorAjustes = Object.assign({}, CONFIG_POR_DEFECTO, { nombrePiloto: b.nombrePiloto });
            renderizarModalAjustes(pestana);
            mostrarToast('Valores restaurados. Pulsa Guardar para aplicarlos.');
        };
    }

    function renderizarAjustesCuenta(cuerpo) {
        const creado = estado.creadoEn ? String(estado.creadoEn).slice(0, 10) : '—';
        cuerpo.innerHTML = `
            <div class="ajustes-grupo">
                <div class="fila-ajuste"><div class="fila-ajuste-texto"><strong>Usuario</strong><small>Con él inicias sesión en este equipo.</small></div><div class="fila-ajuste-control"><span class="insignia acento">${ico('usuario')} ${escapar(estado.usuario || '')}</span></div></div>
                <div class="fila-ajuste"><div class="fila-ajuste-texto"><strong>Piloto desde</strong><small>Fecha de creación de la cuenta.</small></div><div class="fila-ajuste-control"><span class="insignia">${escapar(creado)}</span></div></div>
                <div class="fila-ajuste"><div class="fila-ajuste-texto"><strong>Tu progreso</strong><small>Se guarda automáticamente en este equipo.</small></div><div class="fila-ajuste-control"><span class="insignia exito">${ico('check')} Guardado automático</span></div></div>
            </div>
            <h3 class="seccion-titulo">Cambiar contraseña</h3>
            <div class="panel formulario">
                <div class="campo"><label for="cfg-pass-actual">Contraseña actual</label><input id="cfg-pass-actual" type="password" class="entrada" maxlength="64" /></div>
                <div class="campo"><label for="cfg-pass-nueva">Nueva contraseña (mínimo 6 caracteres)</label><input id="cfg-pass-nueva" type="password" class="entrada" maxlength="64" /></div>
                <button id="cfg-btn-pass" class="boton secundario">${ico('candado')}<span>Cambiar contraseña</span></button>
            </div>
            <div class="pie-ajustes">
                <span class="tarjeta-texto">¿Va a jugar otra persona en este equipo?</span>
                <button id="cfg-btn-cerrar-sesion" class="boton peligro">${ico('salir')}<span>Cerrar sesión</span></button>
            </div>`;
        document.getElementById('cfg-btn-pass').onclick = () => {
            const actual = document.getElementById('cfg-pass-actual').value;
            const nueva = document.getElementById('cfg-pass-nueva').value;
            if (nueva.length < 6) { mostrarToast('La nueva contraseña debe tener al menos 6 caracteres'); return; }
            enviarComandoNativo('cambiarContrasena', { actual, nueva });
        };
        document.getElementById('cfg-btn-cerrar-sesion').onclick = () => {
            seccionModalActual = null;
            document.getElementById('contenedor-modal').classList.add('oculta');
            cerrarSesion();
        };
    }

    // ========================================================================
    // PARTIDAS, PAUSA Y RESULTADOS
    // ========================================================================
    function lanzarPartida(modalidad, nivel, extra) {
        if(modalidad==='CampanaIntercepcion')nivel=2;
        if (galeriaFlota) cerrarGaleriaFlota(false);
        if (conBaseDatos() && !sesion.iniciada) { abrirModal('cuenta'); return; }
        if (seccionModalActual) {
            seccionModalActual = null;
            document.getElementById('contenedor-modal').classList.add('oculta');
        }
        partidaActivaId = crypto.randomUUID();
        extra = extra || {};
        if(modalidad==='ControlDelCielo')extra={...extra,practicaAvion:true};
        ultimaConfigPartida = { modalidad, nivel, extra };

        document.getElementById('capa-menu-principal').classList.add('oculta');
        document.getElementById('overlay-resultado').classList.add('oculta');
        document.getElementById('hud-combate').classList.remove('oculta');

        const modeloPartida = extra.modeloId || estado.aeronaveEquipada;
        const prueba=extra.practicaAvion&&extra.pruebaArticulo?planVistaArticulo(extra.pruebaArticulo,modeloPartida):null;
        const s = prueba?prueba.stats:estadisticasAvion(modeloPartida);
        window.Motor3D.iniciarPartida3D({
            modalidad: modalidad,
            nivel: nivel,
            forzarJefe: !!(extra && extra.forzarJefe),
            modeloId: modeloPartida,
            prologo: !!extra.prologo,
            practicaAvion: !!extra.practicaAvion,
            entrenamiento: extra.entrenamiento,
            control: extra.control,
            poder: prueba?.poder||extra.poder,
            expedicion: extra.expedicion,
            variantePoder: estado.config.variantePoder || 'equilibrado',
            colorSkin: extra.colorSkin ?? obtenerColorSkinActual(),
            personalizacion: normalizarPersonalizacion(extra.personalizacion ?? obtenerPersonalizacionAvion(modeloPartida)),
            vidaMax: s.vida,
            escudoMax: s.escudo,
            velocidad: s.velocidad,
            cadenciaFactor: s.cadencia,
            multijugador: extra && extra.multijugador ? extra.multijugador : null
        });
        window.TransicionCondor?.revelar({ titulo: etiquetaPartidaActual(), detalle: 'Autorizado para despegar', duracion: 1250 });
        sonar('arranque');
        mostrarIntroMision(modalidad, nivel);
        actualizarSalidaTutorial();
        if (window.MusicaCondor) { window.MusicaCondor.activar(); window.MusicaCondor.escena('combate'); }
    }

    function despegueRapido() {
        lanzarPartida('CampanaCasual', Math.min(10, estado.nivelMaxCampana));
    }

    // Cartel breve con el mapa al empezar (identidad de cada nivel)
    function mostrarIntroMision(modalidad, nivel) {
        const el = document.getElementById('hud-intro-mision');
        if (!el) return;
        if(esModoArena(modalidad)&&ultimaConfigPartida.extra?.practicaAvion&&window.FormacionCondor?.nombre(ultimaConfigPartida.extra.entrenamiento?.objetivos)) {el.classList.remove('visible');return;}
        let etiqueta, titulo, detalle;
        if(modalidad==='CampanaIntercepcion'){
            etiqueta='Operación · vuelo libre 3D';titulo='Intercepción sobre el Titicaca';detalle='Tres enlaces · regresa al punto seguro';
        } else if (modalidad === 'ControlDelCielo') {
            etiqueta='2 vs 2 · Control del cielo';titulo=window.ControlCielo.mapa(nivel).nombre;detalle='Ocupa el anillo · 1 punto por segundo · derribo +5';
        } else if (modalidad === 'CampanaCasual') {
            const m = misionesCampana[nivel - 1] || misionesCampana[0];
            etiqueta = `Misión ${m.nivel}`; titulo = m.mapa; detalle = m.momento;
        } else if (modalidad === 'TutorialInteractivo') {
            etiqueta = 'Entrenamiento'; titulo = 'Tutorial'; detalle = 'Sigue las indicaciones';
        } else if (modalidad === 'BatallaLibre') {
            etiqueta = 'Batalla libre'; titulo = 'Partida rápida'; detalle = '8 oleadas';
        } else {
            const m = misionesCampana[nivel - 1] || misionesCampana[0];
            etiqueta = NOMBRES_MODALIDAD[modalidad] || 'Multijugador'; titulo = m.mapa; detalle = m.momento;
            if (esModoArena(modalidad) && salaMultijugador) detalle = modalidad === 'Multijugador_Deathmatch'
                ? `Todos contra todos · gana quien llegue a ${salaMultijugador.limiteDerribos} derribos o el mejor en ${salaMultijugador.duracionMin} min`
                : `Gana el primer equipo en ${salaMultijugador.limiteDerribos} derribos o el mejor en ${salaMultijugador.duracionMin} min`;
        }
        document.getElementById('hud-intro-etiqueta').textContent = etiqueta;
        document.getElementById('hud-intro-titulo').textContent = titulo;
        document.getElementById('hud-intro-detalle').textContent = detalle;
        el.classList.add('oculta');
        void el.offsetWidth; // reinicia la animación aunque se repita la misión
        el.classList.remove('oculta');
        clearTimeout(el._t);
        el._t = setTimeout(() => el.classList.add('oculta'), 3300);
    }

    function volverAlMenuPrincipal() {
        partidaRedEnCurso = false;
        prologoPendiente = false;
        const hudRed = document.getElementById('hud-red');
        if (hudRed) hudRed.classList.add('oculta');
        window.Motor3D.activarModoHangar();
        if (window.MusicaCondor) window.MusicaCondor.escena('hangar');
        document.getElementById('hud-combate').classList.add('oculta');
        document.getElementById('overlay-resultado').classList.add('oculta');
        document.getElementById('capa-menu-principal').classList.remove('oculta');
        window.TransicionCondor?.revelar();
        actualizarSalidaTutorial();
        refrescarMenuPrincipal();
    }

    function etiquetaPartidaActual() {
        if(ultimaConfigPartida.extra?.practicaAvion&&window.FormacionCondor?.nombre(ultimaConfigPartida.extra.entrenamiento?.objetivos)) return window.FormacionCondor.nombre(ultimaConfigPartida.extra.entrenamiento.objetivos);
        const { modalidad, nivel } = ultimaConfigPartida;
        if(modalidad==='CampanaIntercepcion')return 'Intercepción sobre el Titicaca';
        if (modalidad === 'CampanaCasual') {
            const m = misionesCampana[nivel - 1] || misionesCampana[0];
            return `Misión ${m.nivel} · ${m.mapa}`;
        }
        if (modalidad === 'ControlDelCielo') return 'Control del cielo · '+window.ControlCielo.mapa(nivel).nombre;
        if (modalidad === 'TutorialInteractivo') return 'Tutorial';
        if (modalidad === 'BatallaLibre') return 'Batalla libre';
        const m = misionesCampana[nivel - 1] || misionesCampana[0];
        return `${NOMBRES_MODALIDAD[modalidad] || 'Multijugador'} · ${m.mapa}`;
    }

    const esPartidaMultijugador = () => String(ultimaConfigPartida.modalidad || '').startsWith('Multijugador');

    function mostrarOverlayPausa(pausado, tieneCheckpoint, enRed = false) {
        const overlay = document.getElementById('overlay-resultado');
        if (!pausado) {
            overlay.classList.add('oculta');
            return;
        }
        overlay.classList.remove('oculta');
        overlay.dataset.vista='pausa';
        overlay.classList.toggle('translucido', enRed);
        overlay.innerHTML = `
            <div class="overlay-panel">
                <div class="overlay-cabecera">
                    <span class="etiqueta">${etiquetaPartidaActual()}</span>
                    <h2 class="overlay-titulo">${enRed ? 'Menú' : 'Pausa'}</h2>
                    ${enRed ? `<p class="overlay-subtitulo">La partida sigue en curso: los demás pilotos no se detienen.</p>` : ''}
                </div>
                <div class="overlay-acciones">
                    ${ultimaConfigPartida.extra?.practicaAvion ? '<button id="pausa-btn-finalizar" class="boton secundario bloque">Finalizar vuelo de prueba</button>' : ''}
                    ${esTutorialEnCurso() ? '<button id="pausa-btn-omitir" class="boton fantasma bloque">Saltar tutorial y volver al menú</button>' : ''}
                    <button id="pausa-btn-reanudar" class="boton primario bloque">${ico('jugar')}<span>Continuar</span></button>
                    ${tieneCheckpoint && !esPartidaMultijugador() ? `<button id="pausa-btn-check" class="boton secundario bloque">${ico('jefe')}<span>Reiniciar desde el jefe</span></button>` : ''}
                    ${esPartidaMultijugador() ? '' : `<button id="pausa-btn-reiniciar" class="boton secundario bloque">${ico('rotar')}<span>Reiniciar misión</span></button>`}
                    <button id="pausa-btn-menu" class="boton fantasma bloque">${ico('salir')}<span>${esPartidaMultijugador() ? 'Abandonar partida' : 'Salir al menú'}</span></button>
                </div>
                <p class="overlay-pista">Pulsa <kbd>Esc</kbd> para continuar</p>
            </div>`;
        const finalizarPrueba = document.getElementById('pausa-btn-finalizar');
        if (finalizarPrueba) finalizarPrueba.onclick = () => window.Motor3D.finalizarEntrenamiento();
        const omitir = document.getElementById('pausa-btn-omitir');
        if (omitir) omitir.onclick = omitirTutorial;
        document.getElementById('pausa-btn-reanudar').onclick = () => window.Motor3D.alternarPausa();
        const btnCheck = document.getElementById('pausa-btn-check');
        if (btnCheck) btnCheck.onclick = () => window.Motor3D.reintentarMision(true);
        const btnReiniciar = document.getElementById('pausa-btn-reiniciar');
        if (btnReiniciar) btnReiniciar.onclick = () => window.Motor3D.reintentarMision(false);
        document.getElementById('pausa-btn-menu').onclick = () => confirmarAbandono(() => {
            if (esPartidaMultijugador()) salirDeSala('Abandonaste la partida');
            if (ultimaConfigPartida.extra?.expedicion) accionProgreso('abandonarExpedicion');
            overlay.classList.remove('translucido');
            volverAlMenuPrincipal();
        }, () => mostrarOverlayPausa(true, tieneCheckpoint, enRed));
        document.getElementById('pausa-btn-reanudar').focus();
    }

    function alTerminarPartida(res) {
        document.getElementById('overlay-resultado').dataset.vista='resultado';
        res = Object.assign({}, res, { prologo: !!(ultimaConfigPartida.extra && ultimaConfigPartida.extra.prologo), practicaAvion: !!(ultimaConfigPartida.extra && ultimaConfigPartida.extra.practicaAvion), expedicionId: ultimaConfigPartida.extra?.expedicion?.id || '' });
        if (!partidaActivaId || resultadosProcesados.has(partidaActivaId)) return;
        resultadosProcesados.add(partidaActivaId);
        actualizarSalidaTutorial();
        const nativo = conBaseDatos();
        publicarResultadoRonda(res);
        if (window.MusicaCondor) window.MusicaCondor.escena(res.victoria ? 'victoria' : 'hangar');
        sonar(res.victoria ? 'victoria' : 'derrota');
        if (!nativo && !res.practicaAvion) {
            estado.partidas++;
            if (res.victoria) estado.victorias++;
            estado.bajas += res.bajas;
            if (res.jefeDerrotado) estado.jefes++;
            if (res.comboMax > estado.comboMax) estado.comboMax = res.comboMax;
            if (res.modalidad && res.modalidad.startsWith('Multijugador') && !estado.logros.includes('LOGRO_MULTIJUGADOR')) estado.jugoMultijugador = true;

        }
        const bonoEco = 1 + (estado.mejoras.MEJORA_ECONOMIA || 0) * 0.2;
        const misionInfo = misionesCampana[res.nivelCampana - 1] || misionesCampana[0];
        const esMulti = !!(res.modalidad && res.modalidad.startsWith('Multijugador'));
        const premioVictoria = esMulti ? 400 : misionInfo.recompensa;
        const baseMonedas = (res.victoria ? premioVictoria : 60) + res.monedasExtra + res.bajas * 15;
        const monedasGanadas = res.practicaAvion ? 0 : Math.round(baseMonedas * bonoEco);
        // Experiencia por resultado + por tiempo de vuelo (8 XP por minuto): jugar más sube de nivel
        const xpVuelo = Math.floor(Math.max(0, res.tiempoMisionSegundos || 0) / 60) * 8;
        const xpGanada = res.practicaAvion ? 0 : Math.round(((res.victoria ? 180 : 50) + xpVuelo) * bonoEco);
        let rarezasNuevas = [], nuevosLogros = [];
        if (!nativo && !res.practicaAvion) {
            estado.monedas += monedasGanadas;
            estado.xp += xpGanada;

            if (res.victoria && res.modalidad === 'CampanaCasual') {
                if (res.nivelCampana >= estado.nivelMaxCampana && res.nivelCampana < 10) estado.nivelMaxCampana = res.nivelCampana + 1;
                const prevEst = estado.estrellasNivel[res.nivelCampana] || 0;
                if (res.estrellas > prevEst) estado.estrellasNivel[res.nivelCampana] = res.estrellas;
            }
            if(res.victoria&&res.modalidad==='CampanaIntercepcion')estado.operacionTiticaca={estrellas:Math.max(estado.operacionTiticaca?.estrellas||0,res.estrellas),mejorPuntaje:Math.max(estado.operacionTiticaca?.mejorPuntaje||0,res.puntaje)};

            if (res.cargasMaximas > 0) estado.cargaMaximaLograda = true;
            rarezasNuevas = procesarRarezas(res.rarezas);
            nuevosLogros = verificarNuevosLogros();
            progresarOperacionesLocal(res);
            guardarEstadoLocal();
        }
        if (!res.practicaAvion) enviarComandoNativo('registrarResultadoPartida', Object.assign({}, res, {
            partidaId: partidaActivaId, nave: estado.aeronaveEquipada,
            competitivo: datosCompetitivos(res)
        }));

        const precision = res.disparos > 0 ? Math.round((res.impactos / res.disparos) * 100) : 0;
        const t = Math.max(0, res.tiempoMisionSegundos || 0);
        const tiempo = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
        const porMeteoro = !res.victoria && res.motivoDerrota === 'COLISION_METEORO';
        const haySiguiente = res.victoria && res.modalidad === 'CampanaCasual' && res.nivelCampana < 10 && !res.expedicionId;
        const enSala = esMulti && !!salaMultijugador && !salaMultijugador.anfitrionSalio;
        const tituloFin = esMulti
            ? (res.empate ? 'Empate' : (res.victoria ? (res.modalidad === 'Multijugador_Cooperativo' ? 'Misión cumplida' : 'Victoria') : 'Derrota'))
            : (res.victoria ? 'Misión cumplida' : res.operacion3d?'Operación fallida':(porMeteoro ? 'Impacto de meteoro' : 'Avión derribado'));
        const rivales = esMulti && salaMultijugador ? salaMultijugador.jugadores.filter(j => !j.esLocal && j.equipo !== (jugadorLocalSala() || {}).equipo).map(j => j.nombre) : [];
        let subtituloMulti = '';
        const arena = esModoArena(res.modalidad);
        if (arena) {
            const lider = (res.tabla || [])[0];
            if (res.modalidad === 'Multijugador_Deathmatch') subtituloMulti = res.posicion === 1 && !res.empate ? `¡Primer puesto con ${res.bajas} ${res.bajas === 1 ? 'derribo' : 'derribos'}!` : res.empate ? 'Empate en el primer puesto.' : `Quedaste ${res.posicion}º de ${(res.tabla || []).length}${lider ? ` · ganó ${lider.nombre}` : ''}.`;
            else subtituloMulti = res.empate ? 'Empate entre los dos equipos.' : (res.victoria ? `Tu equipo ganó ${res.marcadorEquipos || ''}.` : `El equipo rival ganó ${res.marcadorEquipos || ''}.`);
            if (res.motivoFin === 'ABANDONO_RIVAL') subtituloMulti += ' Los rivales abandonaron la partida.';
        } else if (esMulti) {
            if (res.motivoFin === 'ABANDONO_RIVAL') subtituloMulti = 'Tu rival abandonó la partida o perdió la conexión.';
            else if (res.modalidad === 'Multijugador_Cooperativo') subtituloMulti = res.victoria ? 'El escuadrón resistió todas las oleadas.' : 'El escuadrón fue derribado.';
            else if (res.victoria) subtituloMulti = rivales.length ? `Derrotaste a ${rivales.join(' y ')}.` : 'Ganaste el combate.';
            else subtituloMulti = res.atacante ? `Te derribó ${res.atacante}.` : 'Tu equipo fue derribado.';
        }

        const overlay = document.getElementById('overlay-resultado');
        overlay.classList.remove('oculta');
        overlay.innerHTML = `
            <div class="overlay-panel ancho">
                <div class="overlay-cabecera">
                    <span class="etiqueta">${etiquetaPartidaActual()}</span>
                    <h2 class="overlay-titulo ${res.victoria ? 'victoria' : 'derrota'}">${tituloFin}</h2>
                    ${esMulti ? `<p class="overlay-subtitulo">${escapar(subtituloMulti)}</p>` : res.victoria ? estrellasHtml(res.estrellas, true) : `<p class="overlay-subtitulo">${res.operacion3d ? 'Consulta el informe de Torre Killa y prepara otra salida.' : porMeteoro ? 'Esquiva las rocas con A / D, atraviésalas con un tonel (Shift) o destrúyelas a distancia.' : 'Usa el tonel (Shift) para esquivar ráfagas y vigila el brillo que anuncia cada disparo.'}</p>`}
                </div>
                ${arena ? tablaMarcadorHtml(res.tabla || [], res.modalidad) : ''}
                <div class="datos-grandes">
                    <div class="dato-grande"><span>Puntos</span><strong>${formatoNumero(res.puntaje)}</strong></div>
                    <div class="dato-grande"><span>Derribos</span><strong>${res.bajas}</strong></div>
                    ${arena ? `<div class="dato-grande"><span>Caídas</span><strong>${res.muertes || 0}</strong></div>` : ''}
                    <div class="dato-grande"><span>Precisión</span><strong>${precision}%</strong></div>
                    <div class="dato-grande"><span>Mejor cadena</span><strong>x${res.comboMax}</strong></div>
                    <div class="dato-grande"><span>Tiempo</span><strong>${tiempo}</strong></div>
                </div>
                <div class="recompensas">
                    <span id="fin-monedas" class="recompensa">${ico('moneda')}${nativo && !res.practicaAvion ? 'Guardando…' : '+' + formatoNumero(monedasGanadas)}</span>
                    <span id="fin-xp" class="recompensa xp">${ico('progreso')}${nativo && !res.practicaAvion ? 'Guardando…' : '+' + xpGanada + ' XP'}</span>
                    ${esModoCompetitivo(res.modalidad) ? `<span id="fin-competitivo" class="recompensa mmr">${salaMultijugador && salaMultijugador.clasificatoria ? (conBaseDatos() ? 'Calculando MMR…' : 'MMR: solo en el juego nativo') : 'Práctica: no cuenta para el MMR'}</span>` : ''}
                </div>
                <div id="fin-medallas"></div>
                <div class="informe-explicado">${explicarResultado(res)}<div id="fin-desglose" aria-live="polite"></div></div>
                ${rarezasNuevas.length ? `<div class="fin-rarezas">${rarezasNuevas.map(r => `<span class="insignia">${ico('estrellaLlena')} Rareza descubierta: ${escapar(r.nombre)} · +${r.premio}</span>`).join('')}</div>` : ''}
                ${nuevosLogros.length ? `<div class="logros-nuevos">${nuevosLogros.map(n => `<span class="insignia oro">${ico('logros')} ${n}</span>`).join('')}</div>` : ''}
                <div class="overlay-acciones">
                    ${esMulti ? `
                    ${enSala ? `<div id="fin-revancha-estado" class="revancha-estado"></div>
                    <button id="fin-btn-revancha" class="boton primario bloque">${ico('rotar')}<span>Volver a luchar</span></button>
                    <div class="fila">
                        <button id="fin-btn-sala" class="boton secundario">${ico('multijugador')}<span>Volver a la sala</span></button>
                        <button id="fin-btn-menu" class="boton fantasma">${ico('salir')}<span>Salir de la sala</span></button>
                    </div>` : `<p class="overlay-subtitulo">${salaMultijugador && salaMultijugador.anfitrionSalio ? 'El anfitrión cerró la sala.' : ''}</p>
                    <button id="fin-btn-menu" class="boton primario bloque">${ico('salir')}<span>Menú principal</span></button>`}` : `
                    ${haySiguiente
                        ? `<button id="fin-btn-sig" class="boton primario bloque">${ico('jugar')}<span>Siguiente misión</span></button>`
                        : `<button id="fin-btn-reintentar" class="boton primario bloque">${ico('rotar')}<span>${res.victoria ? 'Jugar de nuevo' : 'Reintentar'}</span></button>`}
                    <div class="fila">
                        ${haySiguiente ? `<button id="fin-btn-reintentar" class="boton secundario">${ico('rotar')}<span>Repetir</span></button>` : `<button id="fin-btn-tienda" class="boton secundario">${ico('tienda')}<span>Mejorar avión</span></button>`}
                        <button id="fin-btn-menu" class="boton fantasma">${ico('salir')}<span>Menú</span></button>
                    </div>`}
                </div>
            </div>`;

        if (res.expedicionId) {
            const acciones = overlay.querySelector('.overlay-acciones');
            if (acciones) acciones.insertAdjacentHTML('afterbegin', '<button id="fin-expedicion" class="boton primario bloque">Planificar siguiente etapa</button>');
            const btnExp = document.getElementById('fin-expedicion');
            if (btnExp) btnExp.onclick = () => { volverAlMenuPrincipal(); abrirModal('operaciones', 'expedicion'); };
        }
        if (res.prologo) prologoPendiente = false;
        if (res.prologo && res.victoria) estado.prologoCompletado = true;
        if (esMulti) {
            partidaRedEnCurso = false;
            const hudRed = document.getElementById('hud-red');
            if (hudRed) hudRed.classList.add('oculta');
            if (enSala) {
                salaMultijugador.votosRevancha = salaMultijugador.votosRevancha || new Set();
                actualizarEstadoRevancha();
                document.getElementById('fin-btn-revancha').onclick = () => votarRevancha(!salaMultijugador.votosRevancha.has(estado.nombrePiloto));
                document.getElementById('fin-btn-sala').onclick = () => {
                    votarRevancha(false);
                    salaMultijugador.votosRevancha = null;
                    volverAlMenuPrincipal();
                    abrirModal('multijugador');
                };
                document.getElementById('fin-btn-menu').onclick = () => { salirDeSala('Saliste de la sala'); volverAlMenuPrincipal(); };
            } else {
                document.getElementById('fin-btn-menu').onclick = () => {
                    if (salaMultijugador) { clearInterval(temporizadorSala); enviarComandoNativo('salirSalaRed', {}); salaMultijugador = null; }
                    volverAlMenuPrincipal();
                };
            }
            return;
        }
        const btnSig = document.getElementById('fin-btn-sig');
        if (btnSig) btnSig.onclick = () => window.Motor3D.avanzarSiguienteNivel();
        document.getElementById('fin-btn-reintentar').onclick = () => window.Motor3D.reintentarMision(false);
        const btnTienda = document.getElementById('fin-btn-tienda');
        if (btnTienda) {
            if (res.practicaAvion) { const prueba=articulo(ultimaConfigPartida.extra?.pruebaArticulo);btnTienda.textContent=prueba?'Volver a la vista previa':'Probar otro avión';btnTienda.onclick=()=>{volverAlMenuPrincipal();if(prueba)abrirVistaArticulo(prueba,'tienda');else abrirModal('operaciones','entrenamiento');}; }
            else btnTienda.onclick = () => { volverAlMenuPrincipal(); abrirModal('tienda', 'Mejora'); };
        }
        if (res.expedicionId) { document.getElementById('fin-btn-reintentar').classList.add('oculta'); if (btnTienda) btnTienda.classList.add('oculta'); }
        document.getElementById('fin-btn-menu').onclick = volverAlMenuPrincipal;
    }

    // Mejor nivel alcanzado en cualquier mejora de cualquier avión (o la del piloto)
    function nivelMaximoMejoras() {
        let max = estado.mejoras.MEJORA_ECONOMIA || 0;
        Object.keys(estado.mejorasNave || {}).forEach(n => MEJORAS_AVION.forEach(m => { max = Math.max(max, estado.mejorasNave[n][m] || 0); }));
        return max;
    }

    // Datos para el MMR (los calcula la base de datos): MMR de aliados y rivales, o la tabla del deathmatch
    function datosCompetitivos(res) {
        if (!esModoCompetitivo(res.modalidad)) return null;
        const sala = salaMultijugador;
        const datos = { clasificatoria: !!(sala && sala.clasificatoria), derribos: res.bajas || 0, muertes: res.muertes || 0, empate: !!res.empate, aliados: [], rivales: [] };
        if (res.modalidad === 'Multijugador_Deathmatch' && Array.isArray(res.tabla)) {
            datos.posicion = res.posicion || 1;
            datos.tabla = res.tabla.filter(f => !f.esLocal && !f.esBot).map(f => ({ mmr: f.mmr ?? 1000, posicion: f.posicion }));
            if (res.tabla.some(f => f.esBot)) datos.clasificatoria = false;
            return datos;
        }
        if (sala) {
            const yo = jugadorLocalSala() || {};
            sala.jugadores.filter(j => !j.esLocal && !j.esBot).forEach(j => {
                (j.equipo === yo.equipo ? datos.aliados : datos.rivales).push(j.mmr ?? 1000);
            });
            // Rivales que ya salieron de la sala: se usa el MMR anunciado al empezar
            if (datos.rivales.length === 0 && res.mmrRivales) datos.rivales = res.mmrRivales;
        }
        if (Array.isArray(res.tabla) && res.tabla.some(f => f.esBot)) datos.clasificatoria = false;
        return datos;
    }

    function mostrarPremiosRegistrados(d) {
        const moneda = document.getElementById('fin-monedas'), xp = document.getElementById('fin-xp');
        if (moneda) moneda.textContent = `+${formatoNumero(d.monedasGanadas || 0)} monedas`;
        if (xp) xp.textContent = `+${d.xpGanada || 0} XP`;
        const detalle = document.getElementById('fin-desglose');
        if (detalle) {
            const j = d.jugabilidad || {};
            detalle.innerHTML = `<p>Recompensa de vuelo: ${d.monedasGanadas || 0} monedas y ${d.xpGanada || 0} XP.</p><p>${j.maestriaNuevos ? `Maestría: ${j.maestriaNuevos} desafío(s) nuevo(s). ` : ''}${j.cosmeticoDesbloqueado ? 'Pintura de maestría conseguida. ' : ''}${j.premioExpedicion ? `Expedición: +${j.premioExpedicion} monedas. ` : ''}${(j.contratosCompletados || []).map(c => `${escapar(c.nombre || c)} completado`).join(' · ')}</p>`;
        }
        const premios = [].concat(d.nuevosLogros || [], (d.rarezasNuevas || []).map(r => `${r.nombre}: +${r.premio}`));
        if (premios.length) mostrarToast(premios.join(' · '));
    }

    function mostrarResultadoCompetitivo(d) {
        const el = document.getElementById('fin-competitivo');
        if (el && d.clasificatoria) {
            const subio = d.delta > 0;
            const cambioLiga = d.rangoAntes && d.rangoDespues && d.rangoAntes.nombre !== d.rangoDespues.nombre;
            if (d.delta !== 0) el.classList.add(subio ? 'sube' : 'baja');
            el.innerHTML = `${ico('logros')}${d.delta > 0 ? '+' : ''}${d.delta} MMR · ${escapar(d.rangoDespues ? d.rangoDespues.nombre : '')}${cambioLiga ? ` <small>${subio ? '¡Subiste' : 'Bajaste'} de ${escapar(d.rangoAntes.nombre)}!</small>` : ''}`;
        }
        const med = document.getElementById('fin-medallas');
        if (med && d.nuevasMedallas && d.nuevasMedallas.length) {
            med.innerHTML = `<div class="logros-nuevos">${d.nuevasMedallas.map(m => `<span class="insignia oro" style="--medalla:${m.color}">${ico('logros')} Medalla: ${escapar(m.nombre)}</span>`).join('')}</div>`;
            sonar('poder');
        }
    }

    // Marcador del mundo 3D (derribos, caídas y posición de cada piloto)
    function tablaMarcadorHtml(tabla, modalidad) {
        if (!tabla.length) return '';
        const equipos = modalidad === 'Multijugador_2v2_Arena';
        return `<div class="marcador-final">${tabla.map(f => `
            <div class="fila-marcador ${f.esLocal ? 'propia' : ''} ${equipos ? (f.equipo === 1 ? 'equipo-a' : 'equipo-b') : ''}">
                <span class="pos">${f.posicion}º</span>
                <span class="nombre">${escapar(f.nombre)}${f.esLocal ? ' <small>Tú</small>' : ''}${f.esBot ? ' <small>IA</small>' : ''}</span>
                ${equipos ? `<span class="equipo">${f.equipo === 1 ? 'Equipo A' : 'Equipo B'}</span>` : ''}
                <span class="kd"><strong>${f.derribos}</strong> ${f.derribos === 1 ? 'derribo' : 'derribos'} · ${f.muertes} ${f.muertes === 1 ? 'caída' : 'caídas'}</span>
            </div>`).join('')}</div>`;
    }

    function verificarNuevosLogros() {
        const recien = [];
        function evalLogro(id, cond) {
            if (!cond || estado.logros.includes(id)) return;
            estado.logros.push(id);
            const info = listaLogros.find(l => l.id === id);
            if (info) {
                estado.monedas += info.premio;
                recien.push(info.titulo);
            }
        }
        evalLogro('LOGRO_PRIMERA_VICTORIA', estado.victorias >= 1);
        evalLogro('LOGRO_CAZADOR_10', estado.bajas >= 10);
        evalLogro('LOGRO_CAZADOR_50', estado.bajas >= 50);
        evalLogro('LOGRO_COMBO_5', estado.comboMax >= 5);
        evalLogro('LOGRO_PRIMER_JEFE', estado.jefes >= 1);
        // La campaña tiene 10 misiones (antes se otorgaba al completar la 5)
        evalLogro('LOGRO_CAMPANA_COMPLETA', (estado.estrellasNivel[10] || 0) >= 1);
        evalLogro('LOGRO_PRIMERA_COMPRA', estado.comprados.some(id => (articulo(id)?.precio || 0) > 0) || nivelMaximoMejoras() > 0);
        evalLogro('LOGRO_MEJORA_MAX', nivelMaximoMejoras() >= 5);
        evalLogro('LOGRO_MILLONARIO', estado.monedas >= 2000);
        evalLogro('LOGRO_MULTIJUGADOR', !!estado.jugoMultijugador);
        evalLogro('LOGRO_CARGA_MAXIMA', !!estado.cargaMaximaLograda);
        evalLogro('LOGRO_LEYENDA_DORADA', !!estado.cazoLeyenda);
        evalLogro('LOGRO_TESTIGO', rarezasDescubiertas() >= 3);
        evalLogro('LOGRO_BITACORA', rarezasDescubiertas() >= totalRarezas());
        return recien;
    }

    function mostrarToast(texto) {
        const toast = document.getElementById('toast-notificacion');
        if (!toast) return;
        toast.textContent = texto;
        toast.classList.add('oculta');
        void toast.offsetWidth;
        toast.classList.remove('oculta');
        clearTimeout(toast._timer);
        toast._timer = setTimeout(() => toast.classList.add('oculta'), 2200);
        toast.onclick = () => {
            clearTimeout(toast._timer);
            toast.classList.add('oculta');
        };
    }

    function alternarPantallaCompleta() {
        enviarComandoNativo('alternarPantallaCompleta');
        try {
            if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => { });
            else document.exitFullscreen().catch(() => { });
        } catch (e) { }
    }

    // Inspección directa sobre el hangar; los botones y paneles mantienen su interacción.
    let arrastreFlota = null;
    const sobreVistaFlota = e => galeriaFlota && e.target &&
        !e.target.closest?.('button, summary, input, select, textarea, a, .galeria-personalizar, .galeria-pie, .galeria-cabecera, #contenedor-modal');
    window.addEventListener('pointerdown', e => {
        if (e.button !== 0 || !sobreVistaFlota(e)) return;
        arrastreFlota = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    window.addEventListener('pointermove', e => {
        if (!galeriaFlota || !arrastreFlota || e.pointerId !== arrastreFlota.id) return;
        const dx = e.clientX - arrastreFlota.x, dy = e.clientY - arrastreFlota.y;
        arrastreFlota.x = e.clientX; arrastreFlota.y = e.clientY;
        window.Motor3D.rotarAvionHangar(dx * .008, -dy * .006);
        e.preventDefault();
    });
    const soltarFlota = () => { arrastreFlota = null; };
    window.addEventListener('pointerup', soltarFlota);
    window.addEventListener('pointercancel', soltarFlota);
    window.addEventListener('blur', soltarFlota);
    window.addEventListener('wheel', e => {
        if (!sobreVistaFlota(e) || !Number.isFinite(e.deltaY) || e.deltaY === 0) return;
        window.Motor3D.zoomHangar(Math.sign(e.deltaY) * .3);
        e.preventDefault();
    }, { passive: false });

    window.addEventListener('keydown', (e) => {
        if(seccionModalActual && e.code==='Tab') {
            const controles=[...document.querySelectorAll('#contenedor-modal button:not(:disabled),#contenedor-modal input:not(:disabled),#contenedor-modal select:not(:disabled),#contenedor-modal textarea:not(:disabled),#contenedor-modal summary,#contenedor-modal [tabindex="0"]')].filter(b=>b.tabIndex>=0&&b.getClientRects().length>0);
            if(controles.length) { const i=controles.indexOf(document.activeElement);e.preventDefault();controles[(i+(e.shiftKey?-1:1)+controles.length)%controles.length].focus(); }
            return;
        }
        if (galeriaFlota && e.code === 'Tab') {
            const botones = Array.from(document.querySelectorAll('#galeria-flota button:not(:disabled), #galeria-flota input:not(:disabled), #galeria-flota summary')).filter(b => b.tabIndex >= 0 && b.getClientRects().length > 0);
            if (botones.length) {
                const indice = botones.indexOf(document.activeElement);
                const siguiente = (indice + (e.shiftKey ? -1 : 1) + botones.length) % botones.length;
                e.preventDefault();
                botones[siguiente].focus();
            }
            return;
        }
        if (galeriaFlota && e.target.closest?.('input, textarea, select')) return;
        if (galeriaFlota && e.target.closest?.('[data-taller-panel]') && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.code)) {
            const pestañas = Array.from(document.querySelectorAll('[data-taller-panel]'));
            const actual = pestañas.indexOf(e.target.closest('[data-taller-panel]'));
            const siguiente = e.code === 'Home' ? 0 : e.code === 'End' ? pestañas.length - 1 : (actual + (e.code === 'ArrowLeft' ? -1 : 1) + pestañas.length) % pestañas.length;
            e.preventDefault(); e.stopImmediatePropagation();
            pestañas[siguiente].click(); pestañas[siguiente].focus();
            return;
        }
        if(galeriaFlota?.articuloEfecto&&['ArrowLeft','ArrowRight'].includes(e.code)){e.preventDefault();window.Motor3D.rotarAvionHangar(e.code==='ArrowLeft'?-.2:.2);return;}
        if (galeriaFlota && (e.code === 'Escape' || !e.target.closest?.('.selector-pinturas')) && ['Escape', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Equal', 'Minus', 'Home'].includes(e.code)) {
            e.preventDefault();
            e.stopImmediatePropagation();
            if (e.code === 'Escape') cerrarGaleriaFlota();
            else if (e.code === 'Home') window.Motor3D.reiniciarVistaHangar();
            else if (e.code === 'Equal' || e.code === 'Minus') window.Motor3D.zoomHangar(e.code === 'Equal' ? -.3 : .3);
            else window.Motor3D.rotarAvionHangar(e.code === 'ArrowLeft' ? -.2 : e.code === 'ArrowRight' ? .2 : 0, e.code === 'ArrowUp' ? -.15 : e.code === 'ArrowDown' ? .15 : 0);
            return;
        }
        if (e.code === 'Escape' && !seccionModalActual) {
            const mas = document.querySelector('.menu-mas[open]');
            if (mas) { mas.open = false; mas.querySelector('summary')?.focus(); e.preventDefault(); return; }
        }
        if (e.code === 'F11') {
            e.preventDefault();
            alternarPantallaCompleta();
        } else if (e.code === 'Escape' && seccionModalActual) {
            // Esc cierra la ventana abierta en el menú (en combate Esc pausa, lo gestiona el motor)
            e.preventDefault();
            cerrarModal();
        }
    });

    // Progresión y despliegue: las mismas acciones alimentan el host y el modo navegador.
    let ultimaOperacion = 'entrenamiento';
    function empezarPrologo() {
        if (prologoPendiente || !puedeIniciarPrologoAutomatico()) return;
        prologoPendiente = true;
        lanzarPartida('TutorialInteractivo', 2, { prologo: true });
    }

    function esTutorialEnCurso() {
        return !!partidaActivaId && !resultadosProcesados.has(partidaActivaId) && ultimaConfigPartida.modalidad === 'TutorialInteractivo' &&
            !ultimaConfigPartida.extra?.practicaAvion && !ultimaConfigPartida.extra?.entrenamiento &&
            !document.getElementById('hud-combate').classList.contains('oculta');
    }

    function actualizarSalidaTutorial() {
        let boton = document.getElementById('btn-omitir-tutorial');
        if (!boton) {
            boton = document.createElement('button');
            boton.id = 'btn-omitir-tutorial';
            document.getElementById('hud-combate').appendChild(boton);
        }
        boton.type = 'button';
        boton.className = 'boton fantasma hud-omitir-tutorial';
        boton.tabIndex = 0;
        boton.textContent = 'Saltar tutorial';
        boton.setAttribute('aria-label', 'Saltar tutorial y volver al menú');
        boton.onclick = omitirTutorial;
        boton.hidden = !esTutorialEnCurso();
    }

    function omitirTutorial() {
        if (!esTutorialEnCurso()) return;
        tutorialOmitidoEnSesion = true;
        // Evita que la comprobación de arranque pendiente lo reabra antes del ACK nativo.
        estado.prologoCompletado = true;
        partidaActivaId = null;
        accionProgreso('omitirPrologo');
        volverAlMenuPrincipal();
    }

    function datosOperaciones() {
        if (!Array.isArray(estado.loadouts)) estado.loadouts = [];
        if (!estado.maestria) estado.maestria = {};
        if (!Array.isArray(estado.contratos) || !estado.contratos.length) estado.contratos = [
            { id: 'CONTRATO_EXPLORADOR', nombre: 'Explorador andino', desc: 'Completa partidas en tres mapas distintos.', meta: 3, progreso: 0, premio: 300 },
            { id: 'CONTRATO_PRECISION', nombre: 'Puntería de cóndor', desc: 'Termina dos partidas con al menos 35 % de precisión y diez disparos.', meta: 2, progreso: 0, premio: 250 },
            { id: 'CONTRATO_SUMINISTROS', nombre: 'Ruta de suministros', desc: 'Recoge cinco suministros durante tus partidas.', meta: 5, progreso: 0, premio: 250 }
        ];
    }

    function actualizarObjetivosMenu() {
        datosOperaciones();
        const objetivo = document.getElementById('menu-objetivo');
        const contrato = estado.contratos.find(c => c.elegido && !c.completo);
        const m = estado.maestria[estado.aeronaveEquipada] || {};
        const jugar = document.getElementById('menu-cta-texto');
        if (jugar) jugar.textContent = estado.expedicion?.activa ? 'Continuar expedición' : 'Iniciar operación';
        if (objetivo) objetivo.innerHTML = `<strong>Tu siguiente objetivo</strong><span>${contrato ? `${escapar(contrato.nombre)} · ${contrato.progreso || 0}/${contrato.meta}` : `Misión ${Math.min(10, estado.nivelMaxCampana)} · consigue tres estrellas`}</span><small>Maestría de ${escapar(nombreAvion(estado.aeronaveEquipada))}: ${m.nivel || 0}/5</small>`;
        const cuenta = document.getElementById('menu-cuenta');
        if (cuenta) cuenta.textContent = estado.invitado ? 'Iniciar sesión' : 'Mi cuenta';
    }

    function accionProgreso(accion, datos = {}) {
        if (conBaseDatos()) {
            if (accionesProgresoEnCurso.has(accion)) { mostrarToast('Guardando tu selección…'); return; }
            accionesProgresoEnCurso.add(accion);
            accionProgresoPendiente = accion;
            enviarComandoNativo(accion, datos);
            return;
        }
        datosOperaciones();
        if (accion === 'guardarLoadout') {
            estado.loadouts = estado.loadouts.filter(l => l.slot !== datos.slot);
            estado.loadouts.push(Object.assign({}, datos));
        } else if (accion === 'equiparLoadout') {
            const l = estado.loadouts.find(x => x.slot === datos.slot);
            if (!l || ![l.nave, l.skin, l.poder].every(id => estado.comprados.includes(id))) return mostrarToast('Ese equipo contiene un artículo que aún no tienes.');
            estado.aeronaveEquipada = l.nave; estado.skinEquipada = l.skin; estado.poderEquipado = l.poder;
        } else if (accion === 'elegirContrato') {
            estado.contratos.forEach(c => { c.elegido = c.id === datos.id && !c.completo; });
        } else if (accion === 'iniciarExpedicion') {
            estado.expedicion = { id: crypto.randomUUID(), activa: true, niveles: [1, 3, 5].map(n => Math.min(Math.max(1, estado.nivelMaxCampana), n)), etapa: 0, pendienteEleccion: false, ventaja: '' };
        } else if (accion === 'elegirVentajaExpedicion') {
            if (!estado.expedicion?.activa || !estado.expedicion.pendienteEleccion) return;
            estado.expedicion.ventaja = datos.opcion;
            estado.expedicion.pendienteEleccion = false;
        } else if (accion === 'abandonarExpedicion') {
            estado.expedicion = null;
        } else if (accion === 'omitirPrologo') {
            estado.prologoCompletado = true;
        }
        guardarEstadoLocal(); refrescarMenuPrincipal();
        if (seccionModalActual === 'operaciones') renderizarOperaciones(ultimaOperacion);
        if (accion === 'iniciarExpedicion' || accion === 'elegirVentajaExpedicion') continuarExpedicion();
    }

    function continuarExpedicion() {
        const e = estado.expedicion;
        if (!e?.activa || e.pendienteEleccion) return;
        lanzarPartida('CampanaCasual', e.niveles[e.etapa], { expedicion: Object.assign({}, e) });
    }

    function progresarOperacionesLocal(res) {
        datosOperaciones();
        if (res.prologo) prologoPendiente = false;
        if (res.prologo && res.victoria) estado.prologoCompletado = true;
        const nave = ultimaConfigPartida.extra?.modeloId || estado.aeronaveEquipada;
        const m = estado.maestria[nave] || (estado.maestria[nave] = { desafios: [], nivel: 0, xp: 0 });
        if (!Array.isArray(m.desafios)) m.desafios = [];
        const metricas = res.metricas || {};
        const precision = res.disparos >= 10 && res.impactos / res.disparos >= 0.35;
        const condiciones = { vuelo: res.tiempoMisionSegundos >= 60, precision, victoria: !!res.victoria, esquiva: (metricas.evasionesExitosas || 0) > 0, poder: (metricas.poderesUsados || 0) > 0 };
        Object.entries(condiciones).forEach(([id, ok]) => { if (ok && !m.desafios.includes(id)) m.desafios.push(id); });
        m.nivel = m.xp = m.desafios.length;
        if (m.nivel >= 3) {
            const id = 'SKIN_MAESTRIA_' + nave.replace('NAVE_', '');
            if (!articulo(id)) catalogoArticulos.push({ id, nombre: 'Maestría · ' + nombreAvion(nave), categoria: 'Apariencia', color: 0x928d80 + Math.max(0,window.FlotaCondor.ids.indexOf(nave))*0x010101, precio: 0, desc: 'Aleación de escuadrón satinada, conseguida con tres desafíos de esta aeronave.' });
            if (!estado.comprados.includes(id)) estado.comprados.push(id);
        }
        estado.contratos.filter(c => c.elegido && !c.completo).forEach(c => {
            if (c.id === 'CONTRATO_EXPLORADOR') { c.mapas = [...new Set([...(c.mapas || []), res.nivelCampana])]; c.progreso = c.mapas.length; }
            if (c.id === 'CONTRATO_PRECISION' && precision) c.progreso++;
            if (c.id === 'CONTRATO_SUMINISTROS') c.progreso += metricas.suministrosRecogidos || 0;
            if (c.progreso >= c.meta) { c.completo = true; c.elegido = false; estado.monedas += c.premio; mostrarToast(`Contrato cumplido: +${c.premio} monedas`); }
        });
        if (estado.expedicion?.activa && res.expedicionId === estado.expedicion.id) {
            if (!res.victoria) estado.expedicion.activa = false;
            else if (++estado.expedicion.etapa >= 3) { estado.expedicion.activa = false; estado.monedas += 500; mostrarToast('Expedición completada: +500 monedas'); }
            else estado.expedicion.pendienteEleccion = true;
        }
    }

    function renderizarControlCielo(cuerpo) {
        const C=window.ControlCielo,E=window.EquilibrioCondor;
        cuerpo.innerHTML=`<p class="tarjeta-texto">Dos equipos, un anillo. Ocúpalo para sumar 1 punto por segundo; cada derribo suma 5. Gana con 120 puntos o al terminar seis minutos. Las zonas rotan y el empate lleva a prórroga.</p><div class="panel formulario"><div class="campo-linea"><label for="cielo-nave">Avión<select id="cielo-nave" class="entrada">${window.FlotaCondor.aviones.map(a=>`<option value="${a.id}">${escapar(a.nombre)} · ${E.roles[E.rol(a.id)]}</option>`).join('')}</select></label><label for="cielo-poder">Poder<select id="cielo-poder" class="entrada"><option value="PODER_EMP">EMP · disipa disparos y resta escudo cercano</option><option value="PODER_ESCUDO">Escudo · reduce daño a la mitad durante 2 s</option><option value="PODER_SALTO">Salto · avanza 140 m por un paso libre</option></select></label></div><p class="ayuda">Los 16 aviones están disponibles con valores base. Sin mejoras de compra, variantes de poder ni cambios de inventario. Partidas locales sin MMR.</p><div id="cielo-mapas" class="grilla">${C.mapas.map(m=>`<button class="tarjeta cielo-mapa ${m.id===1?'activa':''}" data-mapa-cielo="${m.id}" style="--cielo-acento:#${m.color.toString(16).padStart(6,'0')}"><span class="cielo-simbolo" aria-hidden="true">${m.id===1?'◈':m.id===2?'❄':'◎'}</span><strong>${escapar(m.nombre)}</strong><small>${m.id===1?'Torres de piedra y valles abiertos':m.id===2?'Agujas de hielo y rutas verticales':'Bastiones y un planeta en el horizonte'}</small></button>`).join('')}</div><button id="cielo-practicar" class="boton primario bloque">Practicar con IA</button><details><summary>Servidor local</summary><p class="ayuda">Conecta cuatro clientes al servicio de combate del mismo equipo. Sin clasificación pública.</p><label for="cielo-servidor">Dirección local<input id="cielo-servidor" class="entrada" value="ws://127.0.0.1:15160" maxlength="120"></label><button id="cielo-conectar" class="boton secundario" ${window.RedControlCondor?'':'disabled'}>Conectar al servidor</button></details><p id="cielo-error" role="status"></p></div>`;
        let mapa=1;const nave=document.getElementById('cielo-nave');nave.value=estado.aeronaveEquipada;
        cuerpo.querySelectorAll('[data-mapa-cielo]').forEach(b=>b.onclick=()=>{mapa=Number(b.dataset.mapaCielo);cuerpo.querySelectorAll('[data-mapa-cielo]').forEach(x=>x.classList.toggle('activa',x===b));});
        const lanzar=servidor=>{if(salaMultijugador)salirDeSala('Saliste de la sala para Control del cielo.');lanzarPartida('ControlDelCielo',mapa,{modeloId:nave.value,poder:document.getElementById('cielo-poder').value,practicaAvion:true,control:{servidor},multijugador:{nombreLocal:estado.nombrePiloto}});};
        document.getElementById('cielo-practicar').onclick=()=>lanzar('');
        document.getElementById('cielo-conectar').onclick=()=>{const direccion=document.getElementById('cielo-servidor').value.trim();if(!window.RedControlCondor?.direccionLocal(direccion)){document.getElementById('cielo-error').textContent='Usa ws://127.0.0.1:puerto o ws://localhost:puerto.';return;}lanzar(direccion);};
    }

    function renderizarOperaciones(vista = 'entrenamiento') {
        if (ultimaOperacion === 'loadouts') {
            [1, 2, 3].forEach(slot => {
                const entrada = document.getElementById('loadout-nombre-' + slot);
                if (entrada?.isConnected) borradoresLoadout[slot] = entrada.value;
            });
        }
        ultimaOperacion = vista; datosOperaciones();
        crearPestanas(pestanasModal(), [
            { id: 'entrenamiento', texto: 'Probar aviones' }, { id: 'cielo', texto: 'Control del cielo' }, { id: 'loadouts', texto: 'Mis equipos' },
            { id: 'maestria', texto: 'Maestría' }, { id: 'contratos', texto: 'Contratos' }, { id: 'expedicion', texto: 'Expedición' }, { id: 'liga', texto: 'Clasificación' }
        ], vista, renderizarOperaciones);
        const cuerpo = cuerpoModal();
        if (vista === 'liga') return renderizarClasificacion(cuerpo);
        if (vista === 'cielo') return renderizarControlCielo(cuerpo);
        if (vista === 'entrenamiento') {
            cuerpo.innerHTML = `<p class="tarjeta-texto">Prueba cualquier avión antes de comprarlo. No consume monedas ni modifica tu progreso.</p><div class="campo-linea"><label>Vuelo <select id="prueba-motor" class="entrada"><option value="clasico">Campaña y tiro</option><option value="arena">Mundo 3D libre</option></select></label><label>Dificultad <select id="prueba-dificultad" class="entrada"><option value="facil">Fácil</option><option value="normal" selected>Normal</option><option value="dificil">Difícil</option></select></label><label>Objetivos <select id="prueba-objetivos" class="entrada"><option value="estaticos">Dianas estáticas</option><option value="moviles">Dianas móviles</option><option value="enemigos">Enemigos de práctica</option><option value="energia" data-solo-arena disabled>Gestión de energía (3D)</option><option value="persecucion" data-solo-arena disabled>Persecución táctica (3D)</option><option value="evasion" data-solo-arena disabled>Evasión táctica (3D)</option></select></label><label>Cantidad <input id="prueba-cantidad" class="entrada" type="number" min="1" max="8" value="4"></label></div><p id="prueba-ayuda" class="ayuda"></p><div class="grilla">${IDS_AVIONES.map(id => `<article class="tarjeta">${retratoAvionHtml(id)}<h3>${escapar(nombreAvion(id))}</h3>${fichaAvionHtml(id)}<div class="fila"><button class="boton secundario" data-probar="${id}">Probar vuelo</button><button class="boton fantasma" data-previsualizar="${id}">Vista 360°</button></div></article>`).join('')}</div>`;
            const modo = document.getElementById('prueba-motor'), objetivos = document.getElementById('prueba-objetivos');
            const actualizarPractica = () => {
                const arena = modo.value === 'arena';
                objetivos.querySelectorAll('[data-solo-arena]').forEach(o => { o.disabled = !arena; });
                if (!arena && !['estaticos','moviles','enemigos'].includes(objetivos.value)) objetivos.value = 'estaticos';
                const energia = arena && !!window.FormacionCondor.nombre(objetivos.value);
                document.getElementById('prueba-cantidad').disabled = energia;
                document.getElementById('prueba-dificultad').disabled = energia;
                document.getElementById('prueba-ayuda').textContent = energia ? (objetivos.value==='evasion'?'Evita tres ataques anunciados. Sin daño de práctica ni recompensas.':objetivos.value==='persecucion'?'Sigue al instructor verde y conserva distancia, orientación y reserva. Sin recompensas ni enemigos.':'Tres pasos sin enemigos: acelera, recupera energía y ejecuta un tonel. Usa el avión que elijas; no concede recompensas.') : '';
            };
            modo.onchange = objetivos.onchange = actualizarPractica;
            cuerpo.querySelectorAll('[data-previsualizar]').forEach(b => { b.onclick = () => abrirGaleriaFlota(b.dataset.previsualizar, 'entrenamiento'); });
            cuerpo.querySelectorAll('[data-probar]').forEach(b => { b.onclick = () => {
                const arena = document.getElementById('prueba-motor').value === 'arena';
                if (salaMultijugador) salirDeSala('Saliste de la sala para probar un avión.');
                lanzarPartida(arena ? 'Multijugador_Deathmatch' : 'TutorialInteractivo', 1, {
                    modeloId: b.dataset.probar, practicaAvion: true,
                    entrenamiento: { objetivos: document.getElementById('prueba-objetivos').value, dificultad: document.getElementById('prueba-dificultad').value, cantidad: Math.max(1, Math.min(8, Number(document.getElementById('prueba-cantidad').value) || 4)) },
                    multijugador: arena ? { esHost: true, nombreLocal: estado.nombrePiloto, equipoLocal: 1, rivalesIA: [], aliadosIA: [], clasificatoria: false, duracionSeg: 180 } : null
                });
            }; });
        } else if (vista === 'loadouts') {
            cuerpo.innerHTML = `<p class="tarjeta-texto">Guarda el avión, la pintura y el poder que llevas equipados en uno de tus tres equipos.</p><div class="grilla">${[1, 2, 3].map(slot => { const l = estado.loadouts.find(x => x.slot === slot && x.nave); return `<article class="tarjeta"><h3>Equipo ${slot}</h3><input id="loadout-nombre-${slot}" aria-label="Nombre del equipo ${slot}" class="entrada" maxlength="24" value="${escapar(borradoresLoadout[slot] ?? l?.nombre ?? 'Equipo ' + slot)}"><p>${l ? `${escapar(nombreAvion(l.nave))}<br>${escapar(articulo(l.poder)?.nombre || '')}` : 'Aún no has guardado este equipo.'}</p><div class="fila"><button class="boton secundario" data-guardar-equipo="${slot}">Guardar selección actual</button><button class="boton primario" data-equipar-equipo="${slot}" ${l ? '' : 'disabled'}>Equipar</button></div></article>`; }).join('')}</div>`;
            [1, 2, 3].forEach(slot => {
                const entrada = document.getElementById('loadout-nombre-' + slot);
                if (entrada) entrada.oninput = () => { borradoresLoadout[slot] = entrada.value; };
            });
            cuerpo.querySelectorAll('[data-guardar-equipo]').forEach(b => { b.onclick = () => accionProgreso('guardarLoadout', { slot: Number(b.dataset.guardarEquipo), nombre: document.getElementById('loadout-nombre-' + b.dataset.guardarEquipo).value.trim().slice(0, 24) || 'Equipo', nave: estado.aeronaveEquipada, skin: estado.skinEquipada, poder: estado.poderEquipado }); });
            cuerpo.querySelectorAll('[data-equipar-equipo]').forEach(b => { b.onclick = () => accionProgreso('equiparLoadout', { slot: Number(b.dataset.equiparEquipo) }); });
        } else if (vista === 'maestria') {
            cuerpo.innerHTML = `<p class="tarjeta-texto">Cada avión tiene cinco desafíos: vuela un minuto, consigue 35 % de precisión con diez disparos, gana una partida, esquiva un ataque y utiliza un poder. Tres desafíos desbloquean su pintura de maestría. Los vuelos prestados no cuentan.</p><div class="grilla">${IDS_AVIONES.map(id => { const m = estado.maestria[id] || {}; return `<article class="tarjeta"><h3>${escapar(nombreAvion(id))}</h3><strong>${m.nivel || 0} / 5 desafíos</strong><div class="barra"><div class="barra-relleno" style="width:${Math.min(100, (m.nivel || 0) * 20)}%"></div></div><p>${(m.nivel || 0) >= 3 ? 'Pintura de maestría desbloqueada' : `${Math.max(0, 3 - (m.nivel || 0))} desafíos para tu pintura`}</p></article>`; }).join('')}</div>`;
        } else if (vista === 'contratos') {
            cuerpo.innerHTML = `<p class="tarjeta-texto">Elige un objetivo para tus próximas partidas. Sin plazos ni obligación de jugar cada día.</p><div class="grilla">${estado.contratos.map(c => `<article class="tarjeta"><h3>${escapar(c.nombre)}</h3><p>${escapar(c.desc || c.descripcion || '')}</p><strong>${Math.min(c.progreso || 0, c.meta)} / ${c.meta} · +${c.premio} monedas</strong><button class="boton ${c.elegido ? 'secundario' : 'primario'}" data-contrato="${escapar(c.id)}" ${c.completo || c.elegido ? 'disabled' : ''}>${c.completo ? 'Cumplido' : c.elegido ? 'Contrato activo' : 'Elegir contrato'}</button></article>`).join('')}</div>`;
            cuerpo.querySelectorAll('[data-contrato]').forEach(b => { b.onclick = () => accionProgreso('elegirContrato', { id: b.dataset.contrato }); });
        } else {
            const e = estado.expedicion;
            cuerpo.innerHTML = `<div class="panel"><h3>Expedición andina</h3><p>Tres misiones seguidas con una decisión entre etapas. Completa las tres para conseguir la recompensa final; una derrota termina la expedición.</p>${e?.activa ? `<strong>Etapa ${Math.min(3, e.etapa + 1)} de 3</strong><p>${e.niveles.map((n, i) => `${i < e.etapa ? '✓ ' : ''}${escapar(misionesCampana[n - 1]?.mapa || 'Misión ' + n)}`).join(' → ')}</p>${e.pendienteEleccion ? `<h4>Prepara tu siguiente vuelo</h4><div class="grilla">${[['reparar', 'Reparación', '+30 de escudo al despegar.'], ['mejora', 'Ajuste de cañón', '15 % más de cadencia.'], ['riesgo', 'Carga de riesgo', '25 % más de daño, pero recibes 20 % más.']].map(([id, titulo, desc]) => `<button class="tarjeta opcion-expedicion" data-ventaja="${id}"><strong>${titulo}</strong><span>${desc}</span></button>`).join('')}</div>` : '<button id="expedicion-continuar" class="boton primario">Continuar expedición</button>'}<button id="expedicion-abandonar" class="boton fantasma">Cerrar expedición</button>` : '<button id="expedicion-iniciar" class="boton primario">Iniciar tres etapas</button>'}</div>`;
            const iniciar = document.getElementById('expedicion-iniciar'); if (iniciar) iniciar.onclick = () => accionProgreso('iniciarExpedicion');
            const continuar = document.getElementById('expedicion-continuar'); if (continuar) continuar.onclick = continuarExpedicion;
            const cerrar = document.getElementById('expedicion-abandonar'); if (cerrar) cerrar.onclick = () => accionProgreso('abandonarExpedicion');
            cuerpo.querySelectorAll('[data-ventaja]').forEach(b => { b.onclick = () => accionProgreso('elegirVentajaExpedicion', { opcion: b.dataset.ventaja }); });
        }
    }

    let consentimientoRonda = null;
    let publicacionRonda = null;
    let registroRondaEnCurso = false;
    function panelClasificacionSala(cuerpo) {
        if (!conBaseDatos() || !salaMultijugador) return;
        const sala = salaMultijugador;
        const siguiente = estado.red.proximaPartidaId;
        const consentidos = sala.jugadores.filter(j => !j.esBot && (j.esLocal ? !!consentimientoRonda && consentimientoRonda.rondaId === siguiente : j.rondaClasificacion === siguiente && !!j.consentimiento)).length;
        cuerpo.insertAdjacentHTML('beforeend', `<section class="panel clasificacion-sala"><strong>Clasificación compartida · opcional</strong><p>${consentidos} de ${sala.jugadores.filter(j => !j.esBot).length} pilotos autorizaron esta ronda. El vuelo local no requiere una cuenta de clasificación.</p><button id="lobby-liga" class="boton secundario">Revisar mi consentimiento</button>${sala.esHost && clasificacionRemota?.puedePublicar && !estado.invitado ? `<label class="fila-ajuste"><input id="lobby-publicar" type="checkbox" ${sala.publicarClasificacion ? 'checked' : ''}>Publicar esta ronda si todos la autorizan</label>` : ''}</section>`);
        document.getElementById('lobby-liga').onclick = () => abrirModal('operaciones', 'liga');
        const publicar = document.getElementById('lobby-publicar');
        if (publicar) publicar.onchange = () => { sala.publicarClasificacion = publicar.checked; };
    }

    function despegarAnfitrion() {
        sonar('poder');
        enviarComandoNativo('iniciarCombateMultijugador', presenciaLocal());
        lanzarPartidaMultijugador();
    }

    function ofrecerVueloLocal(mensaje) {
        registroRondaEnCurso = false;
        const sala = salaMultijugador;
        if (!sala) return;
        const cuerpo = cuerpoModal();
        renderizarSalaEspera();
        cuerpo.insertAdjacentHTML('afterbegin', `<section class="aviso-caja"><p>${escapar(mensaje)} Puedes esperar a completar la autorización o volar sin publicar.</p><button id="lobby-solo-local" class="boton secundario">Jugar esta ronda solo local</button></section>`);
        document.getElementById('lobby-solo-local').onclick = () => {
            if (salaMultijugador !== sala || !estadoInicioSala().ok) return;
            sala.publicarClasificacion = false; publicacionRonda = null; despegarAnfitrion();
        };
    }

    function firmaPlantillaClasificacion(pilotos) {
        return JSON.stringify(pilotos.map(j => ({ nombre: j.nombre, playerId: j.playerId, equipo: j.equipo, consentimiento: j.consentimiento })).sort((a, b) => String(a.nombre).localeCompare(String(b.nombre))));
    }

    function plantillaClasificacionActual() {
        return salaMultijugador ? salaMultijugador.jugadores.map(j => j.esLocal ? Object.assign({}, j, consentimientoRonda, { rondaClasificacion: consentimientoRonda?.rondaId }) : j) : [];
    }

    function procesarClasificacion(msg) {
        clasificacionRemota = Object.assign({}, clasificacionRemota, msg);
        if (msg.accion === 'clasificacionConsentir' && msg.ok && msg.datos) {
            consentimientoRonda = msg.datos;
            enviarPresencia();
        }
        if (msg.accion === 'clasificacionCerrarSesion' && msg.ok) { consentimientoRonda = null; enviarPresencia(); }
        if (msg.accion === 'clasificacionIniciarRonda') {
            registroRondaEnCurso = false;
            if (msg.ok && publicacionRonda?.sala === salaMultijugador && !partidaRedEnCurso && estadoInicioSala().ok && publicacionRonda.rondaId === estado.red.proximaPartidaId && firmaPlantillaClasificacion(publicacionRonda.pilotos) === firmaPlantillaClasificacion(plantillaClasificacionActual())) {
                publicacionRonda.confirmada = true;
                despegarAnfitrion();
            } else { publicacionRonda = null; ofrecerVueloLocal(msg.ok ? 'La selección de pilotos cambió durante la autorización. Crea una nueva sala para publicar otra ronda.' : (msg.mensaje || 'No se pudo autorizar la clasificación.')); }
        }
        if (msg.accion === 'clasificacionFinalizarRonda') mostrarToast(msg.ok ? 'Resultado publicado en la clasificación compartida.' : 'No se pudo publicar. Tu progreso local se conserva.');
        if (seccionModalActual === 'operaciones' && ultimaOperacion === 'liga') renderizarOperaciones('liga');
    }

    function publicarResultadoRonda(res) {
        const p = publicacionRonda;
        if (!p?.confirmada || p.publicada || !salaMultijugador?.esHost || res.practicaAvion) return;
        p.publicada = true;
        const yo = jugadorLocalSala();
        const tabla = res.tabla || [];
        const resultados = p.pilotos.map(j => {
            const f = tabla.find(x => x.nombre === j.nombre);
            return { playerId: j.playerId, posicion: (res.modalidad === 'Multijugador_Deathmatch' ? f?.posicion : null) || (res.empate ? 1 : (j.equipo === yo.equipo) === !!res.victoria ? 1 : 2), derribos: f?.derribos ?? (j.nombre === estado.nombrePiloto ? res.bajas || 0 : 0), muertes: f?.muertes ?? (j.nombre === estado.nombrePiloto ? res.muertes || 0 : 0) };
        });
        enviarComandoNativo('clasificacionFinalizarRonda', { rondaId: p.rondaId, duracionSeg: Math.max(0, Math.round(res.tiempoMisionSegundos || 0)), resultados });
    }

    let clasificacionRemota = null;
    function renderizarClasificacion(cuerpo) {
        if (!conBaseDatos()) { cuerpo.innerHTML = '<p class="aviso-caja">La clasificación compartida está disponible desde el juego de Windows. Tus partidas de navegador siguen siendo locales.</p>'; return; }
        if (!clasificacionRemota) { cuerpo.innerHTML = '<p>Consultando disponibilidad de la clasificación…</p>'; enviarComandoNativo('clasificacionEstado'); return; }
        if (!clasificacionRemota.configurado) { cuerpo.innerHTML = '<div class="aviso-caja">La clasificación compartida no está habilitada en esta instalación. Puedes seguir jugando y progresar en tu piloto local.</div>'; return; }
        if (estado.invitado) { cuerpo.innerHTML = '<p>Puedes jugar como invitado todo el tiempo que quieras. Para participar voluntariamente en la clasificación, crea una cuenta. Tu progreso de invitado se conservará.</p><button id="liga-guardar" class="boton primario">Crear cuenta</button>'; document.getElementById('liga-guardar').onclick = () => abrirModal('cuenta', 'registro'); return; }
        const c = clasificacionRemota;
        cuerpo.innerHTML = `<p class="tarjeta-texto">Participar es opcional. Tu cuenta de clasificación es independiente del piloto guardado en este equipo. Solo se publican rondas aceptadas por sus participantes y certificadas por un anfitrión habilitado.</p>${c.sesion ? `<p>Conectado como <strong>${escapar(c.sesion.nombre)}</strong></p><div class="fila"><button id="liga-consultar" class="boton secundario">Consultar clasificación</button><button id="liga-cerrar" class="boton fantasma">Cerrar sesión de clasificación</button></div>${estado.red.proximaPartidaId ? `<label class="fila-ajuste"><input id="liga-consentimiento" type="checkbox">Acepto publicar el resultado de esta ronda</label><button id="liga-aceptar" class="boton primario">Autorizar esta ronda</button>` : '<p>El consentimiento se solicita para cada ronda cuando la sala está preparada.</p>'}` : `<div class="panel formulario"><label>Usuario <input id="liga-usuario" class="entrada" autocomplete="username" maxlength="32"></label><label>Contraseña <input id="liga-contrasena" type="password" class="entrada" autocomplete="current-password" maxlength="64"></label><div class="fila"><button id="liga-login" class="boton primario">Conectar</button><button id="liga-registro" class="boton secundario">Crear cuenta de clasificación</button></div></div>`}<p aria-live="polite">${escapar(c.mensaje || '')}</p><div class="ranking-lista">${(c.datos?.pilotos || []).map((j, i) => `<div class="fila"><strong>${i + 1}. ${escapar(j.nombre)}</strong><span>${j.mmr} MMR · ${j.partidas} partidas</span></div>`).join('')}</div>`;
        const enganchar = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
        const credenciales = () => ({ usuario: document.getElementById('liga-usuario').value.trim(), contrasena: document.getElementById('liga-contrasena').value, nombre: estado.nombrePiloto });
        enganchar('liga-login', () => enviarComandoNativo('clasificacionIniciarSesion', credenciales()));
        enganchar('liga-registro', () => enviarComandoNativo('clasificacionRegistrar', credenciales()));
        enganchar('liga-consultar', () => enviarComandoNativo('clasificacionConsultar'));
        enganchar('liga-cerrar', () => enviarComandoNativo('clasificacionCerrarSesion'));
        enganchar('liga-aceptar', () => { if (!document.getElementById('liga-consentimiento').checked) return mostrarToast('Marca tu consentimiento para esta ronda.'); enviarComandoNativo('clasificacionConsentir', { rondaId: estado.red.proximaPartidaId }); });
    }

    function configurarControlesAvanzados(cuerpo, b, accesibilidad = false) {
        const casilla = (id, texto, ayuda) => `<label class="fila-ajuste"><span><strong>${texto}</strong><small>${ayuda}</small></span><input type="checkbox" data-ajuste-bool="${id}" ${b[id] ? 'checked' : ''}></label>`;
        const rango = (id, texto, min, max, paso, valor) => `<label class="fila-ajuste"><span><strong>${texto}</strong><output id="valor-${id}">${valor}</output></span><input class="rango" data-ajuste-rango="${id}" type="range" min="${min}" max="${max}" step="${paso}" value="${valor}"></label>`;
        let html = '<section class="ajustes-grupo ajustes-avanzados">';
        if (accesibilidad) html += casilla('altoContraste', 'Contraste alto', 'Bordes definidos, texto claro y fondos opacos.') + casilla('reducirMovimiento', 'Reducir movimiento', 'Desactiva animaciones decorativas y sacudida de cámara.') + casilla('reducirDestellos', 'Reducir destellos', 'Atenúa avisos de impacto y efectos luminosos.') + rango('escalaHUD', 'Tamaño del HUD (%)', 100, 150, 10, b.escalaHUD || 100);
        else {
            html += rango('sensibilidadRaton', 'Sensibilidad del ratón', 0.25, 2, 0.05, b.sensibilidadRaton ?? 1) + rango('sensibilidadMando', 'Sensibilidad del mando', 0.25, 2, 0.05, b.sensibilidadMando ?? 1) + rango('zonaMuerta', 'Zona muerta del mando', 0, 0.4, 0.01, b.zonaMuerta ?? 0.15);
            const nombres = { arriba: 'Morro / movimiento arriba', abajo: 'Morro / movimiento abajo', izquierda: 'Girar izquierda', derecha: 'Girar derecha', disparar: 'Disparar', tonel: 'Tonel', poder: 'Superpoder', pausa: 'Pausa', turbo: 'Turbo', frenar: 'Frenar', alabeoIzq: 'Alabeo izquierdo', alabeoDer: 'Alabeo derecho', marcador: 'Marcador', objetivo: 'Cambiar objetivo (arena 3D)', misil: 'Misil guiado (vuelo contra la IA)', bengalas: 'Bengalas (vuelo contra la IA)', camara: 'Cambiar cámara (vuelo 3D)', ping: 'Marcar objetivo', ayuda: 'Pedir ayuda', retirada: 'Pedir retirada' };
            html += '<h3>Personaliza tus teclas</h3><p class="tarjeta-texto">Pulsa una acción y después la tecla que quieras usar. Esc cancela. Se aplica a los dos motores; los controles del ratón siguen disponibles.</p><div class="teclas-configurables">' + Object.entries(nombres).map(([id, texto]) => `<button class="boton secundario" data-reasignar="${id}"><span>${texto}</span><kbd>${escapar((b.mapaTeclas?.[id] || window.EntradaJuego?.predeterminados()?.[id] || []).toString().replaceAll('Key', '').replaceAll('Arrow', ''))}</kbd></button>`).join('') + '</div>';
        }
        html += '</section>';
        cuerpo.insertAdjacentHTML('beforeend', html);
        cuerpo.querySelectorAll('[data-ajuste-bool]').forEach(el => { el.onchange = () => { b[el.dataset.ajusteBool] = el.checked; }; });
        cuerpo.querySelectorAll('[data-ajuste-rango]').forEach(el => { el.oninput = () => { b[el.dataset.ajusteRango] = Number(el.value); document.getElementById('valor-' + el.dataset.ajusteRango).textContent = el.value; }; });
        cuerpo.querySelectorAll('[data-reasignar]').forEach(btn => { btn.onclick = () => {
            if (btn._capturando) return;
            if (cancelarCapturaTecla) cancelarCapturaTecla();
            btn._capturando = true; btn.querySelector('kbd').textContent = 'Pulsa una tecla…';
            const capturar = e => {
                e.preventDefault(); e.stopImmediatePropagation();
                window.removeEventListener('keydown', capturar, true); cancelarCapturaTecla = null; btn._capturando = false;
                if (e.code !== 'Escape' && e.code !== 'F11') {
                    const mapa = Object.assign({}, window.EntradaJuego?.predeterminados() || {}, b.mapaTeclas || {});
                    // Intercambiar evita dos acciones incompatibles ligadas a la misma tecla.
                    const anterior = mapa[btn.dataset.reasignar] || [];
                    Object.keys(mapa).forEach(a => { if (a !== btn.dataset.reasignar && [].concat(mapa[a]).includes(e.code)) mapa[a] = anterior; });
                    mapa[btn.dataset.reasignar] = [e.code]; b.mapaTeclas = mapa;
                }
                btn.querySelector('kbd').textContent = [].concat(b.mapaTeclas?.[btn.dataset.reasignar] || window.EntradaJuego?.predeterminados()?.[btn.dataset.reasignar] || []).join(', ').replaceAll('Key', '');
            };
            cancelarCapturaTecla = () => { window.removeEventListener('keydown', capturar, true); btn._capturando = false; cancelarCapturaTecla = null; };
            window.addEventListener('keydown', capturar, true);
        }; });
    }

    function aplicarAccesibilidad() {
        const c = estado.config || {};
        if (window.EntradaJuego) window.EntradaJuego.configurar(c);
        const raiz = document.documentElement;
        if (!raiz) return;
        raiz.classList.toggle('alto-contraste', !!c.altoContraste);
        raiz.classList.toggle('reducir-movimiento', !!c.reducirMovimiento);
        raiz.classList.toggle('reducir-destellos', !!c.reducirDestellos);
        raiz.style.setProperty('--escala-hud', String(Math.max(100, Math.min(150, c.escalaHUD || 100)) / 100));
    }

    function confirmarAbandono(aceptar, cancelar) {
        const overlay = document.getElementById('overlay-resultado');
        overlay.classList.remove('oculta');
        overlay.innerHTML = '<div class="overlay-panel"><h2>¿Abandonar este vuelo?</h2><p>El progreso de esta partida no se completa. Si estás en una expedición, terminará; los demás pilotos seguirán jugando.</p><div class="fila"><button id="abandono-cancelar" class="boton primario">Seguir volando</button><button id="abandono-confirmar" class="boton peligro">Abandonar</button></div></div>';
        document.getElementById('abandono-cancelar').onclick = cancelar;
        document.getElementById('abandono-confirmar').onclick = aceptar;
        document.getElementById('abandono-cancelar').focus();
    }

    function explicarResultado(res) {
        if(res.operacion3d){const motivos={REGRESO_SEGURO:'Intercepciones completadas y regreso seguro.',ENLACE_ESCAPO:'Un enlace Obsidiana salió del sector. Prioriza el enlace sobre sus escoltas.',TIEMPO_AGOTADO:'Se agotaron los siete minutos. Usa el turbo entre sectores y reserva tiempo para regresar.',AVION_DERRIBADO:'Perdiste el avión. Gana altura sobre el relieve y evita las ráfagas de las escoltas.'};return `<h3>Informe de Torre Killa</h3><p>${escapar(motivos[res.operacion3d.motivo]||'Operación finalizada.')}</p><p>${res.operacion3d.interceptados} / 3 enlaces interceptados · ${res.estrellas} / 3 estrellas.</p><p>El mejor resultado se conserva por separado de las diez misiones clásicas.</p>`;}
        const precision = res.disparos > 0 ? Math.round(100 * res.impactos / res.disparos) : 0;
        const tipoCausa = String(res.causa || res.causaMuerte || res.motivoDerrota || '').toLowerCase();
        if(res.controlCielo)return `<h3>Control del cielo</h3><p>${escapar(res.controlCielo.mapa)} · ${escapar(res.marcadorEquipos||'')}</p><p>${res.controlCielo.segundosZona} s dentro del objetivo · ${res.bajas} derribos · ${res.muertes} caídas.</p><p>${escapar(res.controlCielo.autoridad)} · sin cambios de inventario ni MMR.</p>`;
        const causa = res.practicaAvion ? 'Vuelo de prueba: no modifica tu inventario ni otorga monedas o experiencia.' : res.victoria ? 'Objetivo de la misión cumplido.' : /terreno|suelo|terrain|colision/.test(tipoCausa) && !tipoCausa.includes('meteoro') ? 'Tu avión chocó con el terreno. Gana altura antes de un viraje cerrado y reduce la velocidad cerca del relieve.' : res.motivoDerrota === 'COLISION_METEORO' ? 'Tu avión recibió un impacto de meteoro. Un tonel a tiempo permite atravesarlo.' : res.motivoFin === 'ABANDONO_RIVAL' ? 'La partida terminó por desconexión del rival.' : res.empate ? 'Ningún bando logró ventaja al finalizar el tiempo.' : `Tu avión quedó sin casco${res.atacante ? ' por un ataque de ' + res.atacante : ''}. Conserva el escudo y usa el tonel antes del impacto.`;
        const resumenVuelo=res.ejercicioVuelo;
        const consejoVuelo=window.FormacionCondor?.tipos.includes(resumenVuelo?.tipo) ? `${window.FormacionCondor.nombre(resumenVuelo.tipo)}: ${resumenVuelo.recomendacion}` : null;
        const eventos = (res.eventos || []).slice(-5).map(e => `<li>${Math.round(e.segundo || 0)} s · ${escapar(e.tipo || 'combate')} · ${escapar(e.categoria || '')}${e.cantidad ? ' · ' + e.cantidad : ''}</li>`).join('');
        return `<h3>Tu informe de vuelo</h3><p>${escapar(causa)}</p><p>Precisión: ${precision} % · ${res.impactos || 0} impactos de ${res.disparos || 0} disparos.</p><p>${res.practicaAvion ? (consejoVuelo ? escapar(consejoVuelo) : res.ejercicioVuelo?.tipo === 'energia' ? (res.ejercicioVuelo.completado ? 'Práctica de energía completada: combinaste impulso, recuperación y tonel.' : 'Práctica de energía: acelera con turbo, suéltalo hasta recuperar 95 % y termina un tonel.') : 'Puedes probar otra aeronave en el Centro de operaciones.') : 'La recompensa suma resultado, derribos y suministros; tus mejoras de economía se aplican al total. Los contratos, rarezas y medallas se indican aparte.'}</p>${eventos ? '<details><summary>Momentos clave</summary><ol>' + eventos + '</ol></details>' : ''}`;
    }

    return {
        empezarPrologo,
        jugarComoInvitado,
        prepararVuelo3D:()=>{if(estado.expedicion?.activa){abrirModal('operaciones','expedicion');return;}abrirModal('casual');const b=document.getElementById('campana-vuelo-preparar');if(b)b.click();},
        obtenerPersonalizacionAvion,
        continuarVuelo: () => { if(conBaseDatos()&&sesion.pendiente){mostrarToast('Cargando tu perfil…');return;} if(estado.invitado&&!entradaConfirmada){abrirModal('bienvenida');return;} if (estado.expedicion?.activa) abrirModal('operaciones', 'expedicion'); else if (puedeIniciarPrologoAutomatico()) empezarPrologo(); else abrirModal('casual'); },
        abrirOperaciones: (vista) => abrirModal('operaciones', vista),
        inicializarUI: function () {
            cargarEstadoInicial();
            refrescarMenuPrincipal();
        },
        abrirModal,
        cerrarModal,
        abrirGaleriaFlota,
        abrirMiCuenta: () => {
            if (conBaseDatos() && sesion.iniciada && !estado.invitado) { abrirModal('ajustes'); renderizarModalAjustes('cuenta'); }
            else abrirModal('cuenta', 'acceso');
        },
        cerrarGaleriaFlota,
        comprobarPrimerInicio,
        lanzarPartida,
        despegueRapido,
        cambiarNaveRapidoHangar,
        reclamarRecompensaDiaria,
        mostrarOverlayPausa,
        alTerminarPartida,
        mostrarToast,
        alternarPantallaCompleta,
        obtenerPoderEquipado: () => estado.poderEquipado,
        obtenerNombrePiloto: () => (estado && estado.nombrePiloto) ? estado.nombrePiloto : 'PILOTO',
        relanzarMisionActual: function (forzarNivel, opciones) {
            lanzarPartida(ultimaConfigPartida.modalidad, forzarNivel || ultimaConfigPartida.nivel, Object.assign({}, ultimaConfigPartida.extra, opciones));
        },
        enviarEstadoRed: function (x, z, vida, disparo, extra) {
            if (!salaMultijugador || !esPartidaMultijugador() || !partidaRedEnCurso) return;
            const yo = jugadorLocalSala();
            const e = extra || {};
            enviarComandoNativo('estadoCombateRed', { x, z, vida, disparo, nave: yo.nave, color: yo.color, dano: e.rafaga || 0, angulo: e.maniobra || 0 });
        },
        // Mundo 3D: posición, altura, orientación (cuaternión) y velocidad a 20 Hz
        enviarEstadoRed3D: function (d) {
            if (!salaMultijugador || !esPartidaMultijugador() || !partidaRedEnCurso) return;
            const yo = jugadorLocalSala();
            enviarComandoNativo('estadoCombateRed', {
                x: +d.x.toFixed(1), y: +d.y.toFixed(1), z: +d.z.toFixed(1),
                qx: +d.qx.toFixed(3), qy: +d.qy.toFixed(3), qz: +d.qz.toFixed(3), qw: +d.qw.toFixed(3),
                vel: +d.vel.toFixed(1), vida: d.vida, disparo: !!d.disparo, dano: d.rafaga || 0, angulo: d.maniobra || 0,
                nave: yo.nave, color: yo.color, mmr: (estado.competitivo && estado.competitivo.mmr) ?? 1000
            });
        },
        enviarAccionRed: function (accion, datos) {
            if (!salaMultijugador || !esPartidaMultijugador()) return;
            if (!['impactoRed', 'derribadoRed', 'enemigoDerribadoRed', 'espectadorRed', 'marcadorRed', 'estadoCooperativoRed', 'senalTacticaRed'].includes(accion)) return;
            enviarComandoNativo(accion, Object.assign({}, presenciaLocal(), datos || {}));
        },
        obtenerJugadoresSala: () => salaMultijugador ? salaMultijugador.jugadores.map(j => ({ nombre: j.nombre, nave: j.nave, color: j.color, personalizacion: normalizarPersonalizacion(j.personalizacion), equipo: j.equipo, mmr: j.mmr ?? 1000, esBot: !!j.esBot, esLocal: !!j.esLocal })) : [],
        cerrarSesion,
        salirDelJuego: function () {
            salirDeSala();
            guardarEstadoLocal();
            enviarComandoNativo('salirJuego', conBaseDatos() && sesion.iniciada ? { estado: estadoParaGuardar() } : {});
        }
    };
})();
