// ============================================================================
// CÓNDOR TÁCTICO 3D - INTERFAZ DE USUARIO Y PUENTE NATIVO C#
// Menús, ventanas, pausa, resultados y notificaciones sobre un único sistema
// visual (ver css/estilos.css). La lógica de juego (economía, progreso,
// guardado y multijugador) se mantiene intacta.
// ============================================================================

window.InterfazJuego = (function () {
    // Catálogo (sincronizado con GestorEstadoGlobal.cs)
    const catalogoArticulos = [
        // Aviones
        { id: 'NAVE_CONDOR_X', nombre: 'Cóndor Dorado X', categoria: 'Aeronave', precio: 0, color: 0x00dcff, desc: 'El avión insignia: equilibrado, resistente y con doble cañón.' },
        { id: 'NAVE_F35', nombre: 'Caza F-35 Relámpago', categoria: 'Aeronave', precio: 0, color: 0x00e5ff, desc: 'El más ágil: responde al instante y dispara más rápido.' },
        { id: 'NAVE_F22', nombre: 'Caza F-22 Raptor', categoria: 'Aeronave', precio: 450, color: 0x90caf9, desc: 'El más veloz: máxima velocidad punta y buen blindaje.' },
        { id: 'NAVE_B2', nombre: 'Bombardero B-2 Espíritu', categoria: 'Aeronave', precio: 600, color: 0x00e676, desc: 'Pesado y lento, pero dispara tres láseres y tiene +30 % de escudo.' },

        // Pinturas
        { id: 'SKIN_ESTANDAR', nombre: 'Azul Cielo Eléctrico', categoria: 'Apariencia', precio: 0, color: 0x00dcff, desc: 'Acabado azul metálico con luces cian.' },
        { id: 'SKIN_ORO_IMPERIAL', nombre: 'Sol de Oro Inca', categoria: 'Apariencia', precio: 500, color: 0xffb800, desc: 'Pintura dorada inspirada en el emblema del Cóndor.' },
        { id: 'SKIN_CARMESI', nombre: 'Rojo Fénix', categoria: 'Apariencia', precio: 350, color: 0xff3d57, desc: 'Rojo intenso de escuadrón de alta velocidad.' },
        { id: 'SKIN_ARTICO_ANDINO', nombre: 'Verde Esmeralda', categoria: 'Apariencia', precio: 300, color: 0x00e676, desc: 'Brillo verde esmeralda de alta visibilidad.' },
        { id: 'SKIN_FURTIVO_NOCTURNO', nombre: 'Violeta Galáctico', categoria: 'Apariencia', precio: 400, color: 0xd500f9, desc: 'Estilo nocturno con estelas púrpura.' },

        // Mejoras permanentes (niveles 1 a 5)
        { id: 'MEJORA_BLINDAJE', nombre: 'Blindaje', categoria: 'Mejora', precioBase: 180, nivelMax: 5, desc: '+20 de casco por nivel.' },
        { id: 'MEJORA_ESCUDO', nombre: 'Escudo', categoria: 'Mejora', precioBase: 200, nivelMax: 5, desc: '+15 de escudo por nivel.' },
        { id: 'MEJORA_MOTOR', nombre: 'Motores', categoria: 'Mejora', precioBase: 200, nivelMax: 5, desc: '+10 % de velocidad por nivel.' },
        { id: 'MEJORA_CANON', nombre: 'Cañones', categoria: 'Mejora', precioBase: 220, nivelMax: 5, desc: '+15 % de cadencia de disparo por nivel.' },
        { id: 'MEJORA_ECONOMIA', nombre: 'Imán de monedas', categoria: 'Mejora', precioBase: 200, nivelMax: 5, desc: '+20 % de monedas y experiencia por nivel.' },

        // Superpoderes [Q]
        { id: 'PODER_EMP', nombre: 'Onda Paralizante', categoria: 'Poder', precio: 0, desc: 'Borra los disparos enemigos y congela a los rivales 4 s.' },
        { id: 'PODER_ESCUDO', nombre: 'Escudo Invencible', categoria: 'Poder', precio: 400, desc: 'Inmunidad total durante 5 s y recarga de escudo.' },
        { id: 'PODER_OVERDRIVE', nombre: 'Fuego Triple', categoria: 'Poder', precio: 550, desc: 'Ráfagas triples a máxima cadencia durante 6 s.' },
        { id: 'PODER_TERMOBARICO', nombre: 'Explosión Solar', categoria: 'Poder', precio: 750, desc: 'Una onda gigante que daña a todos los enemigos y jefes.' }
    ];

    // Campaña: cada misión tiene su propio mapa (ver escenarios.js)
    const misionesCampana = [
        { nivel: 1, mapa: 'Valle Sagrado', momento: 'Amanecer', titulo: 'Incursión inicial', jefe: 'Comandante Kuntur-I', recompensa: 350, franja: 'linear-gradient(135deg, #3f7a2a 0%, #8a8a3a 55%, #2f6fa8 100%)', desc: 'Defiende el valle de los andenes de las primeras patrullas invasoras.' },
        { nivel: 2, mapa: 'Lago Titicaca', momento: 'Atardecer', titulo: 'Bastión de los Uros', jefe: 'Crucero Fluvial Titikaka', recompensa: 480, franja: 'linear-gradient(135deg, #c98a5a 0%, #8a4a6a 50%, #24507a 100%)', desc: 'Protege las islas flotantes y hunde el crucero de asalto.' },
        { nivel: 3, mapa: 'Cañón de la Tormenta', momento: 'Lluvia', titulo: 'Vuelo a baja cota', jefe: 'Comandante Tempestad', recompensa: 650, franja: 'linear-gradient(135deg, #7a3820 0%, #c39a6e 50%, #55626f 100%)', desc: 'Atraviesa el cañón bajo la lluvia esquivando relámpagos y cazas furtivos.' },
        { nivel: 4, mapa: 'Ojo del Ciclón', momento: 'Tormenta nocturna', titulo: 'Garganta del rayo', jefe: 'Escuadrón Fantasma B-2', recompensa: 850, franja: 'linear-gradient(135deg, #2a2050 0%, #6a3e8a 50%, #181530 100%)', desc: 'Entra en el centro de la tormenta eléctrica y derriba al bombardero furtivo.' },
        { nivel: 5, mapa: 'Glaciar Austral', momento: 'Mediodía helado', titulo: 'Grietas árticas', jefe: 'Vanguardia Ártica Illimani', recompensa: 1100, franja: 'linear-gradient(135deg, #e8f2fa 0%, #8ab8dc 50%, #2a5a8a 100%)', desc: 'Sobrevuela el campo de hielo y elimina los puestos avanzados.' },
        { nivel: 6, mapa: 'Fiordo de la Aurora', momento: 'Noche polar', titulo: 'Fortaleza helada', jefe: 'Crucero Glaciar Illimani', recompensa: 1400, franja: 'linear-gradient(135deg, #0e2a3e 0%, #2a8a7a 55%, #5a3aa8 100%)', desc: 'Entre témpanos y bajo la aurora, asalta la fortaleza del fiordo.' },
        { nivel: 7, mapa: 'Río de Magma', momento: 'Crepúsculo ígneo', titulo: 'Corriente ardiente', jefe: 'Caza Ígneo Quimera', recompensa: 1750, franja: 'linear-gradient(135deg, #1a1414 0%, #8a2a0e 50%, #ff7a1a 100%)', desc: 'Sigue el río de lava entre volcanes activos y lluvia de brasas.' },
        { nivel: 8, mapa: 'Caldera del Averno', momento: 'Erupción', titulo: 'Corazón del volcán', jefe: 'Valkiria Volcánica X-9', recompensa: 2200, franja: 'linear-gradient(135deg, #200808 0%, #5a1606 45%, #e8500e 100%)', desc: 'Enfrenta a la Valkiria sobre el lago de lava de la caldera.' },
        { nivel: 9, mapa: 'Órbita Baja', momento: 'Lado diurno', titulo: 'Campo de chatarra', jefe: 'Dreadnought Centinela Apu', recompensa: 2800, franja: 'linear-gradient(135deg, #02050c 0%, #15508a 55%, #3a6a2a 100%)', desc: 'Rompe el cerco orbital entre satélites y restos a la deriva.' },
        { nivel: 10, mapa: 'Trinchera Apu-Supay', momento: 'Alerta roja', titulo: 'Batalla final', jefe: 'Acorazado Orbital Apu-Supay', recompensa: 3800, franja: 'linear-gradient(135deg, #08040e 0%, #3a2a5a 50%, #9a3aff 100%)', desc: 'Recorre la trinchera de la estación y destruye el núcleo del acorazado.' }
    ];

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
        { id: 'LOGRO_MULTIJUGADOR', titulo: 'Vuelo con amigos', desc: 'Juega una partida multijugador.', premio: 300 }
    ];

    const RANGOS = ['Piloto Novato', 'Cadete del Aire', 'Teniente Cóndor', 'Capitán de Escuadrón', 'Comandante Dorado', 'Leyenda de los Cielos'];
    const NOMBRES_MODALIDAD = {
        Multijugador_1v1: '1 vs 1 · Duelo',
        Multijugador_2v2: '2 vs 2 · Por equipos',
        Multijugador_Cooperativo: 'Cooperativo'
    };

    let estado = {
        nombrePiloto: 'CÓNDOR-01',
        monedas: 600,
        xp: 0,
        nivelMaxCampana: 1,
        aeronaveEquipada: 'NAVE_CONDOR_X',
        skinEquipada: 'SKIN_ESTANDAR',
        poderEquipado: 'PODER_EMP',
        comprados: ['NAVE_CONDOR_X', 'NAVE_F35', 'SKIN_ESTANDAR', 'PODER_EMP'],
        mejoras: { MEJORA_BLINDAJE: 0, MEJORA_ESCUDO: 0, MEJORA_MOTOR: 0, MEJORA_CANON: 0, MEJORA_ECONOMIA: 0 },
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
            volumenEfectos: 85,
            audioSilenciado: false,
            controlRaton: false,
            pantallaCompleta: false,
            idioma: 'ES',
            dificultad: 'normal',
            calidadGrafica: 'alta',
            intensidadSacudida: 1.0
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
    };

    const CONFIG_POR_DEFECTO = { volumenEfectos: 85, audioSilenciado: false, controlRaton: false, pantallaCompleta: false, idioma: 'ES', dificultad: 'normal', calidadGrafica: 'alta', intensidadSacudida: 1.0 };

    let ultimaConfigPartida = { modalidad: 'CampanaCasual', nivel: 1 };
    let salaMultijugador = null;
    let seccionModalActual = null;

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
        NAVE_B2: { rasgo: 'Pesado', velocidad: 4, agilidad: 3, blindaje: 9, fuego: 9, arma: 'Triple láser' }
    };

    function fichaAvionHtml(id) {
        const f = FICHAS_AVION[id];
        if (!f) return '';
        const fila = (nombre, v) => `<div class="ficha-fila"><span>${nombre}</span><div class="ficha-barra"><i style="width:${v * 10}%"></i></div></div>`;
        return `<div class="ficha-avion">${fila('Velocidad', f.velocidad)}${fila('Agilidad', f.agilidad)}${fila('Blindaje', f.blindaje)}${fila('Potencia', f.fuego)}<small>${f.arma}</small></div>`;
    }

    const esNombreGenerado = (n) => !n || /^CÓNDOR-\d+$/.test(n);
    const limpiarNombre = (n) => String(n || '').replace(/[|\n\r]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);

    // Primer inicio: pedir el nombre del piloto (se usa en el menú y en las salas multijugador)
    function comprobarPrimerInicio() {
        if (estado.nombreConfirmado) return;
        if (!esNombreGenerado(estado.nombrePiloto)) {
            estado.nombreConfirmado = true;
            guardarEstadoLocal();
            return;
        }
        abrirModal('bienvenida');
    }

    function renderizarBienvenida() {
        pestanasModal().innerHTML = '';
        const cuerpo = cuerpoModal();
        cuerpo.innerHTML = `
            <div class="bienvenida">
                <img class="bienvenida-logo" src="assets/logo.png" alt="" />
                <h2>Bienvenido, piloto</h2>
                <p>¿Cómo quieres que te llamen? Tu nombre aparece en el menú y lo verán los demás pilotos en las partidas multijugador.</p>
                <div class="campo">
                    <label for="bienvenida-nombre">Nombre de piloto</label>
                    <input id="bienvenida-nombre" class="entrada" maxlength="16" autocomplete="off" spellcheck="false" placeholder="${escapar(estado.nombrePiloto)}" />
                    <small id="bienvenida-ayuda" class="ayuda">Entre 3 y 16 caracteres. Puedes cambiarlo luego en Ajustes.</small>
                </div>
                <button id="bienvenida-btn" class="boton primario bloque">${ico('check')}<span>Empezar</span></button>
            </div>`;
        const input = document.getElementById('bienvenida-nombre');
        const ayuda = document.getElementById('bienvenida-ayuda');
        const confirmar = () => {
            const nombre = limpiarNombre(input.value);
            if (nombre.length < 3) {
                ayuda.textContent = 'Escribe al menos 3 caracteres.';
                ayuda.classList.add('error');
                input.focus();
                sonar('peligro');
                return;
            }
            estado.nombrePiloto = nombre;
            estado.nombreConfirmado = true;
            guardarEstadoLocal();
            refrescarMenuPrincipal();
            sonar('poder');
            seccionModalActual = null;
            document.getElementById('contenedor-modal').classList.add('oculta');
            mostrarToast(`¡Listo para despegar, ${nombre}!`);
        };
        input.oninput = () => { ayuda.textContent = 'Entre 3 y 16 caracteres. Puedes cambiarlo luego en Ajustes.'; ayuda.classList.remove('error'); };
        input.onkeydown = (e) => { if (e.key === 'Enter') confirmar(); };
        document.getElementById('bienvenida-btn').onclick = confirmar;
        setTimeout(() => input.focus(), 60);
    }

    // Nombre por defecto único: dos pilotos con 'CÓNDOR-01' no podrían distinguirse en una sala
    // Lo equipado siempre debe estar en el inventario (partidas guardadas antiguas o perfiles mezclados)
    function normalizarInventario() {
        if (!Array.isArray(estado.comprados)) estado.comprados = [];
        ['NAVE_CONDOR_X', 'NAVE_F35', 'SKIN_ESTANDAR', 'PODER_EMP'].forEach(id => { if (!estado.comprados.includes(id)) estado.comprados.push(id); });
        if (!estado.comprados.includes(estado.aeronaveEquipada)) estado.aeronaveEquipada = 'NAVE_CONDOR_X';
        if (!estado.comprados.includes(estado.skinEquipada)) estado.skinEquipada = 'SKIN_ESTANDAR';
        if (!estado.comprados.includes(estado.poderEquipado)) estado.poderEquipado = 'PODER_EMP';
    }

    function asegurarNombreUnico() {
        if (estado.nombrePiloto && estado.nombrePiloto !== 'CÓNDOR-01') return false;
        estado.nombrePiloto = 'CÓNDOR-' + String(100 + Math.floor(Math.random() * 900));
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

    function guardarEstadoLocal() {
        try {
            localStorage.setItem('condor_tactico_3d_estado', JSON.stringify(estado));
        } catch (e) { }
        enviarComandoNativo('guardarEstado', { estado });
    }

    function cargarEstadoInicial() {
        try {
            const guardado = localStorage.getItem('condor_tactico_3d_estado');
            if (guardado) {
                const parsed = JSON.parse(guardado);
                estado = Object.assign(estado, parsed);
                estado.config = Object.assign({}, CONFIG_POR_DEFECTO, estado.config || {});
            }
        } catch (e) { }
        normalizarInventario();
        if (asegurarNombreUnico()) guardarEstadoLocal();

        if (window.chrome && window.chrome.webview) {
            window.chrome.webview.addEventListener('message', ev => {
                try {
                    const msg = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data;
                    if (msg.tipo === 'sincronizarPerfil' && msg.datos) {
                        const red = Object.assign({}, estado.red, msg.datos.red || {});
                        estado = Object.assign(estado, msg.datos, { red });
                        normalizarInventario();
                        if (salaMultijugador) estado.nombrePiloto = jugadorLocalSala().nombre;
                        // El perfil guardado ya tenía un nombre propio: no hace falta pedirlo
                        if (!esNombreGenerado(estado.nombrePiloto)) {
                            estado.nombreConfirmado = true;
                            if (seccionModalActual === 'bienvenida') {
                                seccionModalActual = null;
                                document.getElementById('contenedor-modal').classList.add('oculta');
                            }
                        }
                        else if (asegurarNombreUnico()) guardarEstadoLocal();
                        refrescarMenuPrincipal();
                    } else if (msg.tipo === 'estadoRed' && msg.red) {
                        estado.red = Object.assign(estado.red, msg.red);
                        actualizarListaLobbyRed();
                        actualizarIndicadoresRed();
                        if (msg.red.paquetes && msg.red.paquetes.length > 0) {
                            procesarPaquetesLobby(msg.red.paquetes);
                            if (window.Motor3D && window.Motor3D.sincronizarRed) {
                                window.Motor3D.sincronizarRed(msg.red.paquetes, msg.red.modalidad);
                            }
                        }
                    }
                } catch (e) { }
            });
            enviarComandoNativo('solicitarEstadoInicial');
        }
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
        return item ? item.color : 0x00dcff;
    }

    function regaloDisponible() {
        return estado.ultimoDiaRecompensa !== new Date().toISOString().slice(0, 10);
    }

    function estadisticasAvion() {
        const nBlindaje = estado.mejoras.MEJORA_BLINDAJE || 0;
        const nEscudo = estado.mejoras.MEJORA_ESCUDO || 0;
        const nMotor = estado.mejoras.MEJORA_MOTOR || 0;
        const nCanon = estado.mejoras.MEJORA_CANON || 0;
        const nave = estado.aeronaveEquipada;
        return {
            vida: 100 + nBlindaje * 20 + (nave === 'NAVE_CONDOR_X' ? 20 : (nave === 'NAVE_F22' ? 12 : 0)),
            escudo: 50 + nEscudo * 15 + (nave === 'NAVE_B2' ? 25 : (nave === 'NAVE_F22' ? 15 : 0)),
            velocidad: 21 * (1 + nMotor * 0.1),
            cadencia: 1 + nCanon * 0.15,
            nMotor,
            nCanon
        };
    }

    // ========================================================================
    // MENÚ PRINCIPAL Y HANGAR 3D
    // ========================================================================
    function refrescarMenuPrincipal() {
        const { niv, pct } = progresoNivel();
        document.getElementById('ui-nombre-piloto').textContent = estado.nombrePiloto;
        document.getElementById('ui-rango-piloto').textContent = `Nivel ${niv} · ${obtenerRangoAmigable(niv)}`;
        document.getElementById('ui-barra-xp').style.width = Math.max(4, pct) + '%';
        document.getElementById('ui-monedas-top').textContent = formatoNumero(estado.monedas);

        const btnRegalo = document.getElementById('btn-regalo-diario');
        if (btnRegalo) btnRegalo.classList.toggle('disponible', regaloDisponible());

        const siguiente = misionesCampana[Math.min(9, Math.max(0, estado.nivelMaxCampana - 1))];
        const elSiguiente = document.getElementById('menu-siguiente-mision');
        if (elSiguiente) elSiguiente.textContent = `Misión ${siguiente.nivel} · ${siguiente.mapa}`;

        const naveInfo = articulo(estado.aeronaveEquipada) || catalogoArticulos[0];
        const skinInfo = articulo(estado.skinEquipada) || catalogoArticulos[4];
        const poderInfo = articulo(estado.poderEquipado) || catalogoArticulos[14];
        const codigosSerie = { NAVE_CONDOR_X: 'CT-01 · Insignia', NAVE_F35: 'LM-F35 · Multirrol', NAVE_F22: 'LM-F22 · Superioridad', NAVE_B2: 'NG-B2 · Furtivo' };
        document.getElementById('hangar-codigo-serie').textContent = codigosSerie[estado.aeronaveEquipada] || 'CT-01';
        document.getElementById('hangar-nombre-nave').textContent = naveInfo.nombre;
        document.getElementById('hangar-sub-nave').textContent = `${skinInfo.nombre} · ${poderInfo.nombre}`;

        const s = estadisticasAvion();
        document.getElementById('stat-txt-vida').textContent = s.vida;
        document.getElementById('stat-bar-vida').style.width = Math.min(100, (s.vida / 220) * 100) + '%';
        document.getElementById('stat-txt-escudo').textContent = s.escudo;
        document.getElementById('stat-bar-escudo').style.width = Math.min(100, (s.escudo / 145) * 100) + '%';
        document.getElementById('stat-txt-vel').textContent = (100 + s.nMotor * 10) + '%';
        document.getElementById('stat-bar-vel').style.width = (50 + s.nMotor * 10) + '%';
        document.getElementById('stat-txt-fuego').textContent = (100 + s.nCanon * 15) + '%';
        document.getElementById('stat-bar-fuego').style.width = (50 + s.nCanon * 10) + '%';

        if (window.Motor3D) {
            window.Motor3D.actualizarNaveHangar3D(estado.aeronaveEquipada, obtenerColorSkinActual());
            window.Motor3D.configurarPreferencias(
                (estado.config.volumenEfectos || 80) / 100,
                !!estado.config.audioSilenciado,
                !!estado.config.controlRaton,
                {
                    dificultad: estado.config.dificultad || 'normal',
                    calidadGrafica: estado.config.calidadGrafica || 'alta',
                    intensidadSacudida: typeof estado.config.intensidadSacudida === 'number' ? estado.config.intensidadSacudida : 1.0
                }
            );
        }
    }

    function cambiarNaveRapidoHangar() {
        sonar('click');
        const navesDisponibles = ['NAVE_CONDOR_X', 'NAVE_F35', 'NAVE_F22', 'NAVE_B2'].filter(id => estado.comprados.includes(id));
        const idx = navesDisponibles.indexOf(estado.aeronaveEquipada);
        estado.aeronaveEquipada = navesDisponibles[(idx + 1) % navesDisponibles.length];
        guardarEstadoLocal();
        refrescarMenuPrincipal();
    }

    function reclamarRecompensaDiaria() {
        if (!regaloDisponible()) {
            sonar('click');
            mostrarToast('Ya recibiste el regalo de hoy. Vuelve mañana.');
            return;
        }
        sonar('item');
        estado.ultimoDiaRecompensa = new Date().toISOString().slice(0, 10);
        estado.rachaDias = (estado.rachaDias || 0) + 1;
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
        tienda: { ico: 'tienda', titulo: 'Tienda' },
        inventario: { ico: 'hangar', titulo: 'Hangar' },
        progreso: { ico: 'logros', titulo: 'Progreso' },
        ajustes: { ico: 'ajustes', titulo: 'Ajustes' }
    };

    function abrirModal(seccion, subseccion) {
        sonar('click');
        if (seccion === 'logros') { seccion = 'progreso'; subseccion = 'logros'; }
        seccionModalActual = seccion;
        const info = SECCIONES[seccion] || SECCIONES.casual;
        document.getElementById('modal-titulo').innerHTML = `${ico(info.ico)}<span>${info.titulo}</span>`;
        document.getElementById('contenedor-modal').classList.toggle('obligatorio', seccion === 'bienvenida');
        document.getElementById('contenedor-modal').classList.remove('oculta');

        if (seccion === 'casual') renderizarModalCasual(subseccion || 'misiones');
        else if (seccion === 'multijugador') abrirMultijugador(subseccion);
        else if (seccion === 'bienvenida') renderizarBienvenida();
        else if (seccion === 'tienda') renderizarModalTienda(subseccion || 'Aeronave');
        else if (seccion === 'inventario') renderizarModalInventario(subseccion || 'Aeronave');
        else if (seccion === 'progreso') renderizarModalProgreso(subseccion || 'rango');
        else if (seccion === 'ajustes') renderizarModalAjustes(null);
    }

    function cerrarModal() {
        if (!seccionModalActual) return;
        if (seccionModalActual === 'bienvenida') return; // el nombre es obligatorio la primera vez
        sonar('click');
        seccionModalActual = null;
        document.getElementById('contenedor-modal').classList.add('oculta');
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

    // ------------------------------------------------------------------------
    // 2. MULTIJUGADOR
    // Sala real: cada piloto anuncia cada segundo su avión, pintura, equipo y si
    // está listo; solo el anfitrión elige el mapa y empieza la partida. Los pilotos
    // de IA son para practicar sin rivales humanos y se retiran si entra uno.
    // ------------------------------------------------------------------------
    const REQUISITOS_SALA = {
        Multijugador_1v1: { min: 2, max: 2, texto: 'Duelo: un piloto contra otro.' },
        Multijugador_2v2: { min: 4, max: 4, texto: 'Dos equipos de dos pilotos.' },
        Multijugador_Cooperativo: { min: 2, max: 4, texto: 'De 2 a 4 pilotos contra las oleadas enemigas.' }
    };
    const MODALIDAD_POR_CODIGO = { 3: 'Multijugador_1v1', 4: 'Multijugador_2v2', 5: 'Multijugador_Cooperativo' };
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
        const sala = salaMultijugador;
        if (!sala) return '';
        if (sala.esHost) {
            const n = humanosRemotos().length;
            return `<span class="ping anfitrion">${ico('wifi')}</span><span>Sala abierta · ${n === 0 ? 'esperando pilotos' : n === 1 ? '1 piloto conectado' : n + ' pilotos conectados'}</span>`;
        }
        const conectado = humanosRemotos().some(j => j.esHost);
        if (!conectado) return `<span class="ping sin-dato">${ico('wifi')}</span><span>Conectando con el anfitrión…</span>`;
        const ms = estado.red.latencia;
        return `<span class="ping ${clasePing(ms)}">${ico('wifi')}</span><span>Conectado al anfitrión · ${ms >= 0 ? ms + ' ms' : 'midiendo latencia'}</span>`;
    }

    const jugadorLocalSala = () => salaMultijugador && salaMultijugador.jugadores.find(j => j.esLocal);
    const humanosRemotos = () => salaMultijugador ? salaMultijugador.jugadores.filter(j => !j.esLocal && !j.esBot) : [];
    // Partida de red en curso (desde el inicio hasta el informe final)
    const salaEnCombate = () => partidaRedEnCurso;
    const nombreAvion = (id) => (articulo(id) || {}).nombre || 'Avión';
    const colorCss = (c) => '#' + (Number(c) & 0xffffff).toString(16).padStart(6, '0');

    function crearSala(datos) {
        const req = REQUISITOS_SALA[datos.modalidad] || REQUISITOS_SALA.Multijugador_1v1;
        const equipo = datos.modalidad === 'Multijugador_Cooperativo' ? 1 : (datos.esHost ? 1 : 2);
        salaMultijugador = Object.assign({
            mapa: 1,
            creadaEn: Date.now(),
            minJugadores: req.min,
            maxJugadores: req.max,
            jugadores: [{
                id: estado.nombrePiloto, nombre: estado.nombrePiloto, esLocal: true, esBot: false,
                nave: estado.aeronaveEquipada, color: obtenerColorSkinActual(), equipo, listo: false, visto: Date.now()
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
            listo: !!yo.listo,
            equipo: yo.equipo,
            objetivo: salaMultijugador.esHost ? 'MAPA=' + salaMultijugador.mapa : ''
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
            if (j.esLocal || j.esBot || ahora - j.visto < 6000) return true;
            mostrarToast(`${j.nombre} salió de la sala`);
            return false;
        });
        const sinRespuesta = !salaMultijugador.esHost && humanosRemotos().length === 0 && ahora - salaMultijugador.creadaEn > 8000;
        const cambio = antes !== salaMultijugador.jugadores.length || sinRespuesta !== !!salaMultijugador.sinRespuesta;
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

            if (p.tipo === 'DENIED_PASSWORD') {
                sonar('peligro');
                salirDeSala('Contraseña incorrecta: el anfitrión rechazó la conexión');
                if (seccionModalActual === 'multijugador') renderizarModalMultijugador('codigo');
                return;
            }
            if (p.tipo === 'DISCONNECT') {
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
                if (!salaMultijugador.esHost && !salaEnCombate()) {
                    if (p.objetivo && p.objetivo.startsWith('MAPA=')) salaMultijugador.mapa = Math.min(10, Math.max(1, parseInt(p.objetivo.slice(5), 10) || 1));
                    mostrarToast(salaMultijugador.votosRevancha ? '¡Revancha! Despegando…' : 'El anfitrión inició la partida');
                    lanzarPartidaMultijugador();
                    return;
                }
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
            const listoAntes = j.listo, naveAntes = j.nave, colorAntes = j.color, equipoAntes = j.equipo;
            if (p.nave) j.nave = p.nave;
            if (p.color) j.color = p.color;
            if (p.equipo) j.equipo = salaMultijugador.modalidad === 'Multijugador_Cooperativo' ? 1 : p.equipo;
            if (p.tipo === 'READY') j.listo = true;
            else if (p.tipo === 'UNREADY') j.listo = false;
            else if (p.tipo === 'LOBBY' || p.tipo === 'JOIN') j.listo = !!p.listo;
            j.visto = ahora;
            if (p.ping) j.ping = p.ping;
            if (!salaMultijugador.esHost && p.objetivo && p.objetivo.startsWith('MAPA=')) {
                j.esHost = true;
                const mapa = Math.min(10, Math.max(1, parseInt(p.objetivo.slice(5), 10) || 1));
                if (mapa !== salaMultijugador.mapa) { salaMultijugador.mapa = mapa; huboCambio = true; }
            }
            if (j.listo !== listoAntes || j.nave !== naveAntes || j.color !== colorAntes || j.equipo !== equipoAntes) huboCambio = true;
        }
        if (huboCambio && seccionModalActual === 'multijugador' && !salaEnCombate()) renderizarSalaEspera();
        actualizarIndicadoresRed();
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
                const llena = s.jugadores >= s.maxJugadores;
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
                    <div class="tarjeta-pie"><button class="boton ${llena ? '' : 'primario'}" ${llena ? 'disabled' : ''} data-unirse="${escapar(s.codigo)}" data-pass-req="${s.requierePassword ? 1 : 0}" data-modalidad="${escapar(s.modalidad)}">${llena ? 'Sala llena' : `${ico('jugar')}<span>Unirse</span>`}</button></div>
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
                            ${Object.keys(REQUISITOS_SALA).map((m, k) => `<button type="button" class="opcion-modalidad ${k === 0 ? 'activa' : ''}" data-modalidad="${m}"><strong>${NOMBRES_MODALIDAD[m]}</strong><small>${REQUISITOS_SALA[m].texto}</small></button>`).join('')}
                        </div>
                    </div>
                    <div class="fila-ajuste">
                        <div class="fila-ajuste-texto"><strong>Sala privada</strong><small>Solo podrán entrar quienes tengan la contraseña.</small></div>
                        <label class="interruptor"><input id="mp-chk-password" type="checkbox" /><span></span></label>
                    </div>
                    <div id="mp-box-password" class="campo oculta"><label for="mp-crear-password">Contraseña</label><input id="mp-crear-password" type="password" class="entrada" maxlength="24" /></div>
                    <button id="mp-btn-confirmar-crear" class="boton primario bloque">${ico('multijugador')}<span>Crear sala</span></button>
                </div>`;
            let modalidadElegida = 'Multijugador_1v1';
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
        if (n < sala.minJugadores) return { ok: false, motivo: `Faltan ${sala.minJugadores - n} piloto${sala.minJugadores - n > 1 ? 's' : ''}` };
        const sinListo = sala.jugadores.filter(j => !j.listo).length;
        if (sinListo > 0) return { ok: false, motivo: `${sinListo} piloto${sinListo > 1 ? 's' : ''} sin confirmar` };
        if (sala.modalidad === 'Multijugador_2v2') {
            const a = sala.jugadores.filter(j => j.equipo === 1).length;
            if (a !== 2) return { ok: false, motivo: 'Cada equipo necesita 2 pilotos' };
        }
        if (sala.modalidad === 'Multijugador_1v1' && sala.jugadores.filter(j => j.equipo === 1).length !== 1) return { ok: false, motivo: 'Debe haber un piloto en cada bando' };
        return { ok: true, motivo: 'Todo listo' };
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
        const sufijo = { Multijugador_1v1: '-3', Multijugador_2v2: '-4', Multijugador_Cooperativo: '-5' }[sala.modalidad];
        const codigo = sala.esHost
            ? (estado.red.activo && (estado.red.codigoSala || '').endsWith(sufijo) ? estado.red.codigoSala : '')
            : sala.codigo;
        const inicio = estadoInicioSala();
        const esDosContraDos = sala.modalidad === 'Multijugador_2v2';
        const navesPropias = catalogoArticulos.filter(a => a.categoria === 'Aeronave' && estado.comprados.includes(a.id));
        const pinturasPropias = catalogoArticulos.filter(a => a.categoria === 'Apariencia' && estado.comprados.includes(a.id));
        const puedeBots = sala.esHost && humanosRemotos().length === 0 && sala.jugadores.length < sala.maxJugadores;
        const mapa = misionesCampana[sala.mapa - 1] || misionesCampana[0];

        const tarjetaPiloto = (j) => `
            <div class="slot ${j.listo ? 'listo' : ''} ${j.esLocal ? 'propio' : ''}">
                <div class="tarjeta-cabecera">
                    <span class="insignia ${sala.modalidad === 'Multijugador_Cooperativo' ? 'acento' : (j.equipo === 1 ? 'acento' : 'oro')}">${sala.modalidad === 'Multijugador_Cooperativo' ? 'Escuadrón' : (j.equipo === 1 ? 'Equipo A' : 'Equipo B')}</span>
                    <span class="insignia ${j.listo ? 'exito' : 'aviso'}">${j.listo ? 'Listo' : 'Eligiendo'}</span>
                </div>
                <span class="slot-nombre">${ico(j.esBot ? 'objetivo' : 'usuario')}<span class="slot-nombre-texto">${escapar(j.nombre)}</span>${j.esLocal ? '<small>Tú</small>' : ''}${j.esBot ? '<small>IA</small>' : ''}${j.esHost || (j.esLocal && sala.esHost) ? '<small>Anfitrión</small>' : ''}</span>
                <span class="slot-detalle"><span class="muestra-mini" style="background:${colorCss(j.color)}"></span>${escapar(nombreAvion(j.nave))}</span>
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
                                return `<button class="opcion-avion ${yo.nave === a.id ? 'activa' : ''}" data-nave="${a.id}"><strong>${a.nombre}</strong><small>${f ? f.rasgo : ''}</small></button>`;
                            }).join('')}
                        </div>
                        ${fichaAvionHtml(yo.nave)}
                        <span class="etiqueta">Pintura</span>
                        <div class="muestras">
                            ${pinturasPropias.map(a => `<button class="muestra ${yo.color === a.color ? 'activa' : ''}" data-color="${a.color}" title="${escapar(a.nombre)}" style="--muestra:${colorCss(a.color)}"></button>`).join('')}
                        </div>
                        ${esDosContraDos ? `<span class="etiqueta">Equipo</span><div class="segmentado" data-equipo-sel><button data-equipo="1" class="${yo.equipo === 1 ? 'activo' : ''}">Equipo A</button><button data-equipo="2" class="${yo.equipo === 2 ? 'activo' : ''}">Equipo B</button></div>` : ''}
                        <span class="etiqueta">Mapa</span>
                        ${sala.esHost
                            ? `<select id="lobby-mapa" class="selector">${misionesCampana.map(m => `<option value="${m.nivel}" ${m.nivel === sala.mapa ? 'selected' : ''}>${m.mapa} · ${m.momento}</option>`).join('')}</select>`
                            : `<div class="mapa-elegido" style="--franja:${mapa.franja}"><strong>${mapa.mapa}</strong><small>${mapa.momento} · elige el anfitrión</small></div>`}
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
        cuerpo.querySelectorAll('[data-quitar]').forEach(b => {
            b.onclick = () => { sala.jugadores = sala.jugadores.filter(j => j.id !== b.dataset.quitar); sonar('click'); renderizarSalaEspera(); };
        });
        const btnBot = cuerpo.querySelector('[data-bot]');
        if (btnBot) btnBot.onclick = () => {
            const n = sala.jugadores.filter(j => j.esBot).length + 1;
            const naves = ['NAVE_F35', 'NAVE_F22', 'NAVE_B2', 'NAVE_CONDOR_X'];
            const colores = catalogoArticulos.filter(a => a.categoria === 'Apariencia').map(a => a.color);
            const equipoA = sala.jugadores.filter(j => j.equipo === 1).length;
            const equipo = sala.modalidad === 'Multijugador_Cooperativo' ? 1 : (sala.modalidad === 'Multijugador_1v1' ? 2 : (equipoA < 2 ? 1 : 2));
            sala.jugadores.push({ id: 'IA_' + n, nombre: `Piloto IA ${n}`, esBot: true, esLocal: false, nave: naves[(n - 1) % naves.length], color: colores[(n + 1) % colores.length], equipo, listo: true });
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
        sonar('poder');
        enviarComandoNativo('iniciarCombateMultijugador', presenciaLocal());
        lanzarPartidaMultijugador();
    }

    function lanzarPartidaMultijugador() {
        const sala = salaMultijugador;
        sala.votosRevancha = null;
        partidaRedEnCurso = true;
        const yo = jugadorLocalSala();
        const bots = sala.jugadores.filter(j => j.esBot);
        const coop = sala.modalidad === 'Multijugador_Cooperativo';
        const pilotos = {};
        humanosRemotos().forEach(j => { pilotos[j.nombre] = { nave: j.nave, color: j.color, equipo: j.equipo }; });
        const datosBot = (b) => ({ nombre: b.nombre, nave: b.nave, color: b.color });
        lanzarPartida(sala.modalidad, sala.mapa, {
            multijugador: {
                equipoLocal: coop ? 1 : yo.equipo,
                pilotos,
                rivalesIA: coop ? [] : bots.filter(b => b.equipo !== yo.equipo).map(datosBot),
                aliadosIA: (coop ? bots : bots.filter(b => b.equipo === yo.equipo)).map(datosBot)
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
    function renderizarModalTienda(categoria) {
        crearPestanas(pestanasModal(), [
            { id: 'Aeronave', ico: 'avion', texto: 'Aviones' },
            { id: 'Apariencia', ico: 'hangar', texto: 'Pinturas' },
            { id: 'Mejora', ico: 'progreso', texto: 'Mejoras' },
            { id: 'Poder', ico: 'poder', texto: 'Superpoderes' }
        ], categoria, renderizarModalTienda);
        const cuerpo = cuerpoModal();
        cuerpo.innerHTML = '';
        const grid = document.createElement('div');
        grid.className = 'grilla';

        catalogoArticulos.filter(a => a.categoria === categoria).forEach(art => {
            const card = document.createElement('div');
            card.className = 'tarjeta';
            if (art.categoria === 'Mejora') {
                const nivel = estado.mejoras[art.id] || 0;
                const esMax = nivel >= art.nivelMax;
                const costo = art.precioBase * (nivel + 1);
                const alcanza = estado.monedas >= costo;
                card.innerHTML = `
                    <div class="tarjeta-cabecera"><h3 class="tarjeta-titulo">${art.nombre}</h3><span class="insignia ${esMax ? 'exito' : ''}">Nivel ${nivel}/${art.nivelMax}</span></div>
                    <p class="tarjeta-texto">${art.desc}</p>
                    <div class="mejora-niveles">${Array.from({ length: art.nivelMax }, (_, i) => `<span class="${i < nivel ? 'lleno' : ''}"></span>`).join('')}</div>
                    <div class="tarjeta-pie">
                        ${esMax ? `<button class="boton" disabled>${ico('check')}<span>Nivel máximo</span></button>`
                        : `<span class="precio ${alcanza ? '' : 'insuficiente'}">${ico('moneda')}${formatoNumero(costo)}</span><button class="boton ${alcanza ? 'primario' : ''}" ${alcanza ? '' : 'disabled'}>${alcanza ? 'Mejorar' : 'Insuficiente'}</button>`}
                    </div>`;
                if (!esMax && alcanza) card.querySelector('button').onclick = () => comprarMejora(art, costo);
            } else {
                const adquirido = estado.comprados.includes(art.id);
                const equipado = [estado.aeronaveEquipada, estado.skinEquipada, estado.poderEquipado].includes(art.id);
                const alcanza = estado.monedas >= art.precio;
                if (equipado) card.classList.add('equipada');
                const muestra = art.categoria === 'Apariencia' ? `<span class="muestra-mini grande" style="background:#${art.color.toString(16).padStart(6, '0')}"></span>` : '';
                card.innerHTML = `
                    <div class="tarjeta-cabecera">${muestra}<h3 class="tarjeta-titulo">${art.nombre}</h3>${equipado ? '<span class="insignia acento">Equipado</span>' : (adquirido ? '<span class="insignia exito">En tu hangar</span>' : '')}</div>
                    <p class="tarjeta-texto">${art.desc}</p>
                    ${art.categoria === 'Aeronave' ? fichaAvionHtml(art.id) : ''}
                    <div class="tarjeta-pie">
                        ${equipado ? `<button class="boton" disabled>${ico('check')}<span>Equipado</span></button>`
                        : adquirido ? `<button class="boton secundario">${ico('hangar')}<span>Equipar</span></button>`
                        : `<span class="precio ${alcanza ? '' : 'insuficiente'}">${ico('moneda')}${formatoNumero(art.precio)}</span><button class="boton ${alcanza ? 'primario' : ''}" ${alcanza ? '' : 'disabled'}>${alcanza ? 'Comprar' : 'Insuficiente'}</button>`}
                    </div>`;
                const btn = card.querySelector('button:not([disabled])');
                if (btn) btn.onclick = () => (adquirido ? equiparItem(art, false, 'tienda') : comprarItem(art));
            }
            grid.appendChild(card);
        });
        cuerpo.appendChild(grid);
    }

    function comprarMejora(art, costo) {
        if (estado.monedas < costo) return;
        sonar('item');
        estado.monedas -= costo;
        estado.mejoras[art.id] = (estado.mejoras[art.id] || 0) + 1;
        verificarNuevosLogros();
        guardarEstadoLocal();
        refrescarMenuPrincipal();
        renderizarModalTienda('Mejora');
        mostrarToast(`${art.nombre}: nivel ${estado.mejoras[art.id]}`);
    }

    function comprarItem(art) {
        if (estado.monedas < art.precio) return;
        sonar('item');
        estado.monedas -= art.precio;
        if (!estado.comprados.includes(art.id)) estado.comprados.push(art.id);
        equiparItem(art, true, null);
        verificarNuevosLogros();
        guardarEstadoLocal();
        refrescarMenuPrincipal();
        renderizarModalTienda(art.categoria);
        mostrarToast(`Compraste y equipaste ${art.nombre}`);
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
            { id: 'Poder', ico: 'poder', texto: 'Superpoderes', contador: cuenta('Poder') }
        ], categoria, renderizarModalInventario);
        const cuerpo = cuerpoModal();
        const propios = catalogoArticulos.filter(a => a.categoria === categoria && estado.comprados.includes(a.id));
        const bloqueados = catalogoArticulos.filter(a => a.categoria === categoria && !estado.comprados.includes(a.id)).length;
        cuerpo.innerHTML = '';
        const grid = document.createElement('div');
        grid.className = 'grilla';
        propios.forEach(art => {
            const equipado = [estado.aeronaveEquipada, estado.skinEquipada, estado.poderEquipado].includes(art.id);
            const card = document.createElement('div');
            card.className = 'tarjeta' + (equipado ? ' equipada' : '');
            card.innerHTML = `
                <div class="tarjeta-cabecera">${art.categoria === 'Apariencia' ? `<span class="muestra-mini grande" style="background:#${art.color.toString(16).padStart(6, '0')}"></span>` : ''}<h3 class="tarjeta-titulo">${art.nombre}</h3>${equipado ? '<span class="insignia acento">Equipado</span>' : ''}</div>
                <p class="tarjeta-texto">${art.desc}</p>
                ${art.categoria === 'Aeronave' ? fichaAvionHtml(art.id) : ''}
                <div class="tarjeta-pie">${equipado ? `<button class="boton" disabled>${ico('check')}<span>En uso</span></button>` : `<button class="boton secundario">${ico('hangar')}<span>Equipar</span></button>`}</div>`;
            if (!equipado) card.querySelector('button').onclick = () => equiparItem(art);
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
    function renderizarModalProgreso(pestana) {
        const obtenidos = estado.logros.length;
        crearPestanas(pestanasModal(), [
            { id: 'rango', ico: 'progreso', texto: 'Rango' },
            { id: 'logros', ico: 'logros', texto: 'Logros', contador: `${obtenidos}/${listaLogros.length}` },
            { id: 'estadisticas', ico: 'grafico', texto: 'Estadísticas' }
        ], pestana, renderizarModalProgreso);
        const cuerpo = cuerpoModal();

        if (pestana === 'logros') {
            const misionesHechas = Object.keys(estado.estrellasNivel).filter(k => estado.estrellasNivel[k] > 0).length;
            const progreso = {
                LOGRO_PRIMERA_VICTORIA: [estado.victorias, 1],
                LOGRO_CAZADOR_10: [estado.bajas, 10],
                LOGRO_CAZADOR_50: [estado.bajas, 50],
                LOGRO_COMBO_5: [estado.comboMax, 5],
                LOGRO_PRIMER_JEFE: [estado.jefes, 1],
                LOGRO_CAMPANA_COMPLETA: [misionesHechas, 10],
                LOGRO_MEJORA_MAX: [Math.max(0, ...Object.values(estado.mejoras)), 5],
                LOGRO_MILLONARIO: [estado.monedas, 2000]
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

    // ------------------------------------------------------------------------
    // 6. AJUSTES (juego, audio, gráficos y controles; un único guardado)
    // ------------------------------------------------------------------------
    let borradorAjustes = null;

    function renderizarModalAjustes(pestana) {
        if (!pestana) {
            borradorAjustes = Object.assign({}, CONFIG_POR_DEFECTO, estado.config, { nombrePiloto: estado.nombrePiloto });
            pestana = 'juego';
        }
        crearPestanas(pestanasModal(), [
            { id: 'juego', ico: 'usuario', texto: 'Juego' },
            { id: 'audio', ico: 'sonido', texto: 'Audio' },
            { id: 'graficos', ico: 'grafico', texto: 'Gráficos' },
            { id: 'controles', ico: 'mando', texto: 'Controles' }
        ], pestana, renderizarModalAjustes);
        const cuerpo = cuerpoModal();
        const b = borradorAjustes;
        const fila = (titulo, texto, control) => `<div class="fila-ajuste"><div class="fila-ajuste-texto"><strong>${titulo}</strong><small>${texto}</small></div><div class="fila-ajuste-control">${control}</div></div>`;
        const segmentado = (id, opciones, valor) => `<div class="segmentado" data-seg="${id}">${opciones.map(([v, t]) => `<button data-valor="${v}" class="${String(valor) === String(v) ? 'activo' : ''}">${t}</button>`).join('')}</div>`;
        let html = '<div class="ajustes-grupo">';

        if (pestana === 'juego') {
            html += fila('Nombre de piloto', 'Se muestra en el menú y en las salas multijugador.', `<input id="cfg-nombre" class="entrada" maxlength="16" value="${escapar(b.nombrePiloto)}" />`);
            html += fila('Dificultad', 'Fácil: menos daño. Difícil: los enemigos apuntan a donde te mueves y ganas +30 % de puntos.', segmentado('dificultad', [['facil', 'Fácil'], ['normal', 'Normal'], ['dificil', 'Difícil']], b.dificultad));
        } else if (pestana === 'audio') {
            html += fila('Volumen de efectos', 'Disparos, motores, explosiones y alertas.', `<input id="cfg-volumen" class="rango" type="range" min="0" max="100" value="${b.volumenEfectos}" /><span class="valor-rango" data-valor-de="cfg-volumen">${b.volumenEfectos}%</span>`);
            html += fila('Silenciar todo', 'Desactiva todos los sonidos del juego.', `<label class="interruptor"><input id="cfg-silencio" type="checkbox" ${b.audioSilenciado ? 'checked' : ''} /><span></span></label>`);
        } else if (pestana === 'graficos') {
            html += fila('Calidad gráfica', 'Baja quita sombras y efectos de velocidad para equipos modestos.', segmentado('calidadGrafica', [['baja', 'Baja'], ['media', 'Media'], ['alta', 'Alta']], b.calidadGrafica));
            html += fila('Vibración de cámara', 'Temblor en explosiones e impactos. 0 % lo desactiva.', `<input id="cfg-sacudida" class="rango" type="range" min="0" max="100" value="${Math.round(b.intensidadSacudida * 100)}" /><span class="valor-rango" data-valor-de="cfg-sacudida">${Math.round(b.intensidadSacudida * 100)}%</span>`);
            html += fila('Pantalla completa', 'También con la tecla F11.', `<button id="cfg-btn-fullscreen" class="boton secundario pequeno">${ico('pantalla')}<span>Alternar</span></button>`);
        } else {
            html += fila('Pilotaje', 'Con teclado (WASD o flechas) o siguiendo el cursor del ratón.', segmentado('controlRaton', [['false', 'Teclado'], ['true', 'Ratón']], b.controlRaton));
            html += `<h3 class="seccion-titulo">Controles</h3><div class="lista-teclas">
                ${[['Mover', ['W', 'A', 'S', 'D'], 'Stick izq.'], ['Disparar', ['Espacio', 'Clic izq.'], 'A / RT'], ['Tonel evasivo', ['Shift', 'F'], 'X / LB'], ['Superpoder', ['Q', 'E', 'Clic der.'], 'B / RB'], ['Pausa', ['Esc', 'P'], 'Start'], ['Pantalla completa', ['F11'], '']]
                    .map(([accion, teclas, mando]) => `<div class="tecla-fila"><span>${accion}</span><span class="teclas">${teclas.map(t => `<kbd>${t}</kbd>`).join('')}${mando ? `<kbd>${ico('mando')} ${mando}</kbd>` : ''}</span></div>`).join('')}
            </div>`;
        }
        html += `</div><div class="pie-ajustes">
            <button id="cfg-btn-reset" class="boton fantasma">${ico('rotar')}<span>Restaurar valores</span></button>
            <button id="cfg-btn-guardar" class="boton primario">${ico('check')}<span>Guardar</span></button>
        </div>`;
        cuerpo.innerHTML = html;

        const nombre = document.getElementById('cfg-nombre');
        if (nombre) nombre.oninput = () => { b.nombrePiloto = nombre.value; };
        const rangos = { 'cfg-volumen': (v) => { b.volumenEfectos = v; }, 'cfg-sacudida': (v) => { b.intensidadSacudida = v / 100; } };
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
                    b[clave] = clave === 'controlRaton' ? btn.dataset.valor === 'true' : btn.dataset.valor;
                    seg.querySelectorAll('button').forEach(x => x.classList.toggle('activo', x === btn));
                };
            });
        });
        const fs = document.getElementById('cfg-btn-fullscreen');
        if (fs) fs.onclick = alternarPantallaCompleta;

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
            estado.nombrePiloto = nombreNuevo;
            estado.nombreConfirmado = true;
            const { nombrePiloto, ...config } = b;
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

    // ========================================================================
    // PARTIDAS, PAUSA Y RESULTADOS
    // ========================================================================
    function lanzarPartida(modalidad, nivel, extra) {
        if (seccionModalActual) {
            seccionModalActual = null;
            document.getElementById('contenedor-modal').classList.add('oculta');
        }
        ultimaConfigPartida = { modalidad, nivel, extra };

        document.getElementById('capa-menu-principal').classList.add('oculta');
        document.getElementById('overlay-resultado').classList.add('oculta');
        document.getElementById('hud-combate').classList.remove('oculta');

        const s = estadisticasAvion();
        window.Motor3D.iniciarPartida3D({
            modalidad: modalidad,
            nivel: nivel,
            modeloId: estado.aeronaveEquipada,
            colorSkin: obtenerColorSkinActual(),
            vidaMax: s.vida,
            escudoMax: s.escudo,
            velocidad: s.velocidad,
            cadenciaFactor: s.cadencia,
            multijugador: extra && extra.multijugador ? extra.multijugador : null
        });
        mostrarIntroMision(modalidad, nivel);
    }

    function despegueRapido() {
        lanzarPartida('CampanaCasual', Math.min(10, estado.nivelMaxCampana));
    }

    // Cartel breve con el mapa al empezar (identidad de cada nivel)
    function mostrarIntroMision(modalidad, nivel) {
        const el = document.getElementById('hud-intro-mision');
        if (!el) return;
        let etiqueta, titulo, detalle;
        if (modalidad === 'CampanaCasual') {
            const m = misionesCampana[nivel - 1] || misionesCampana[0];
            etiqueta = `Misión ${m.nivel}`; titulo = m.mapa; detalle = m.momento;
        } else if (modalidad === 'TutorialInteractivo') {
            etiqueta = 'Entrenamiento'; titulo = 'Tutorial'; detalle = 'Sigue las indicaciones';
        } else if (modalidad === 'BatallaLibre') {
            etiqueta = 'Batalla libre'; titulo = 'Partida rápida'; detalle = '8 oleadas';
        } else {
            const m = misionesCampana[nivel - 1] || misionesCampana[0];
            etiqueta = NOMBRES_MODALIDAD[modalidad] || 'Multijugador'; titulo = m.mapa; detalle = m.momento;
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
        const hudRed = document.getElementById('hud-red');
        if (hudRed) hudRed.classList.add('oculta');
        window.Motor3D.activarModoHangar();
        document.getElementById('hud-combate').classList.add('oculta');
        document.getElementById('overlay-resultado').classList.add('oculta');
        document.getElementById('capa-menu-principal').classList.remove('oculta');
        refrescarMenuPrincipal();
    }

    function etiquetaPartidaActual() {
        const { modalidad, nivel } = ultimaConfigPartida;
        if (modalidad === 'CampanaCasual') {
            const m = misionesCampana[nivel - 1] || misionesCampana[0];
            return `Misión ${m.nivel} · ${m.mapa}`;
        }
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
        overlay.classList.toggle('translucido', enRed);
        overlay.innerHTML = `
            <div class="overlay-panel">
                <div class="overlay-cabecera">
                    <span class="etiqueta">${etiquetaPartidaActual()}</span>
                    <h2 class="overlay-titulo">${enRed ? 'Menú' : 'Pausa'}</h2>
                    ${enRed ? `<p class="overlay-subtitulo">La partida sigue en curso: los demás pilotos no se detienen.</p>` : ''}
                </div>
                <div class="overlay-acciones">
                    <button id="pausa-btn-reanudar" class="boton primario bloque">${ico('jugar')}<span>Continuar</span></button>
                    ${tieneCheckpoint && !esPartidaMultijugador() ? `<button id="pausa-btn-check" class="boton secundario bloque">${ico('jefe')}<span>Reiniciar desde el jefe</span></button>` : ''}
                    ${esPartidaMultijugador() ? '' : `<button id="pausa-btn-reiniciar" class="boton secundario bloque">${ico('rotar')}<span>Reiniciar misión</span></button>`}
                    <button id="pausa-btn-menu" class="boton fantasma bloque">${ico('salir')}<span>${esPartidaMultijugador() ? 'Abandonar partida' : 'Salir al menú'}</span></button>
                </div>
                <p class="overlay-pista">Pulsa <kbd>Esc</kbd> para continuar</p>
            </div>`;
        document.getElementById('pausa-btn-reanudar').onclick = () => window.Motor3D.alternarPausa();
        const btnCheck = document.getElementById('pausa-btn-check');
        if (btnCheck) btnCheck.onclick = () => window.Motor3D.reintentarMision(true);
        const btnReiniciar = document.getElementById('pausa-btn-reiniciar');
        if (btnReiniciar) btnReiniciar.onclick = () => window.Motor3D.reintentarMision(false);
        document.getElementById('pausa-btn-menu').onclick = () => {
            if (esPartidaMultijugador()) salirDeSala('Abandonaste la partida: cuenta como derrota');
            overlay.classList.remove('translucido');
            volverAlMenuPrincipal();
        };
        document.getElementById('pausa-btn-reanudar').focus();
    }

    function alTerminarPartida(res) {
        estado.partidas++;
        if (res.victoria) estado.victorias++;
        estado.bajas += res.bajas;
        if (res.jefeDerrotado) estado.jefes++;
        if (res.comboMax > estado.comboMax) estado.comboMax = res.comboMax;
        if (res.modalidad && res.modalidad.startsWith('Multijugador') && !estado.logros.includes('LOGRO_MULTIJUGADOR')) estado.jugoMultijugador = true;

        const bonoEco = 1 + (estado.mejoras.MEJORA_ECONOMIA || 0) * 0.2;
        const misionInfo = misionesCampana[res.nivelCampana - 1] || misionesCampana[0];
        const esMulti = !!(res.modalidad && res.modalidad.startsWith('Multijugador'));
        const premioVictoria = esMulti ? 400 : misionInfo.recompensa;
        const baseMonedas = (res.victoria ? premioVictoria : 60) + res.monedasExtra + res.bajas * 15;
        const monedasGanadas = Math.round(baseMonedas * bonoEco);
        const xpGanada = Math.round((res.victoria ? 180 : 50) * bonoEco);
        estado.monedas += monedasGanadas;
        estado.xp += xpGanada;

        if (res.victoria && res.modalidad === 'CampanaCasual') {
            if (res.nivelCampana >= estado.nivelMaxCampana && res.nivelCampana < 10) estado.nivelMaxCampana = res.nivelCampana + 1;
            const prevEst = estado.estrellasNivel[res.nivelCampana] || 0;
            if (res.estrellas > prevEst) estado.estrellasNivel[res.nivelCampana] = res.estrellas;
        }

        const nuevosLogros = verificarNuevosLogros();
        guardarEstadoLocal();
        enviarComandoNativo('registrarResultadoPartida', res);

        const precision = res.disparos > 0 ? Math.round((res.impactos / res.disparos) * 100) : 0;
        const t = Math.max(0, res.tiempoMisionSegundos || 0);
        const tiempo = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
        const porMeteoro = !res.victoria && res.motivoDerrota === 'COLISION_METEORO';
        const haySiguiente = res.victoria && res.modalidad === 'CampanaCasual' && res.nivelCampana < 10;
        const enSala = esMulti && !!salaMultijugador && !salaMultijugador.anfitrionSalio;
        const tituloFin = esMulti
            ? (res.victoria ? (res.modalidad === 'Multijugador_Cooperativo' ? 'Misión cumplida' : 'Victoria') : 'Derrota')
            : (res.victoria ? 'Misión cumplida' : (porMeteoro ? 'Impacto de meteoro' : 'Avión derribado'));
        const rivales = esMulti && salaMultijugador ? salaMultijugador.jugadores.filter(j => !j.esLocal && j.equipo !== (jugadorLocalSala() || {}).equipo).map(j => j.nombre) : [];
        let subtituloMulti = '';
        if (esMulti) {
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
                    ${esMulti ? `<p class="overlay-subtitulo">${escapar(subtituloMulti)}</p>` : res.victoria ? estrellasHtml(res.estrellas, true) : `<p class="overlay-subtitulo">${porMeteoro ? 'Esquiva las rocas con A / D, atraviésalas con un tonel (Shift) o destrúyelas a distancia.' : 'Usa el tonel (Shift) para esquivar ráfagas y vigila el brillo que anuncia cada disparo.'}</p>`}
                </div>
                <div class="datos-grandes">
                    <div class="dato-grande"><span>Puntos</span><strong>${formatoNumero(res.puntaje)}</strong></div>
                    <div class="dato-grande"><span>Derribos</span><strong>${res.bajas}</strong></div>
                    <div class="dato-grande"><span>Precisión</span><strong>${precision}%</strong></div>
                    <div class="dato-grande"><span>Mejor cadena</span><strong>x${res.comboMax}</strong></div>
                    <div class="dato-grande"><span>Tiempo</span><strong>${tiempo}</strong></div>
                </div>
                <div class="recompensas">
                    <span class="recompensa">${ico('moneda')}+${formatoNumero(monedasGanadas)}</span>
                    <span class="recompensa xp">${ico('progreso')}+${xpGanada} XP</span>
                </div>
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

        if (esMulti) {
            partidaRedEnCurso = false;
            const hudRed = document.getElementById('hud-red');
            if (hudRed) hudRed.classList.add('oculta');
            sonar(res.victoria ? 'poder' : 'peligro');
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
        if (btnTienda) btnTienda.onclick = () => { volverAlMenuPrincipal(); abrirModal('tienda', 'Mejora'); };
        document.getElementById('fin-btn-menu').onclick = volverAlMenuPrincipal;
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
        evalLogro('LOGRO_PRIMERA_COMPRA', estado.comprados.length > 5 || Object.values(estado.mejoras).some(v => v > 0));
        evalLogro('LOGRO_MEJORA_MAX', Object.values(estado.mejoras).some(v => v >= 5));
        evalLogro('LOGRO_MILLONARIO', estado.monedas >= 2000);
        evalLogro('LOGRO_MULTIJUGADOR', !!estado.jugoMultijugador);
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

    window.addEventListener('keydown', (e) => {
        if (e.code === 'F11') {
            e.preventDefault();
            alternarPantallaCompleta();
        } else if (e.code === 'Escape' && seccionModalActual) {
            // Esc cierra la ventana abierta en el menú (en combate Esc pausa, lo gestiona el motor)
            e.preventDefault();
            cerrarModal();
        }
    });

    return {
        inicializarUI: function () {
            cargarEstadoInicial();
            refrescarMenuPrincipal();
        },
        abrirModal,
        cerrarModal,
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
        relanzarMisionActual: function (forzarNivel) {
            lanzarPartida(ultimaConfigPartida.modalidad, forzarNivel || ultimaConfigPartida.nivel, ultimaConfigPartida.extra);
        },
        enviarEstadoRed: function (x, z, vida, disparo, extra) {
            if (!salaMultijugador || !esPartidaMultijugador() || !partidaRedEnCurso) return;
            const yo = jugadorLocalSala();
            const e = extra || {};
            enviarComandoNativo('estadoCombateRed', { x, z, vida, disparo, nave: yo.nave, color: yo.color, dano: e.rafaga || 0, angulo: e.maniobra || 0 });
        },
        enviarAccionRed: function (accion, datos) {
            if (!salaMultijugador || !esPartidaMultijugador()) return;
            if (!['impactoRed', 'derribadoRed', 'enemigoDerribadoRed'].includes(accion)) return;
            enviarComandoNativo(accion, Object.assign({}, presenciaLocal(), datos || {}));
        },
        salirDelJuego: function () {
            salirDeSala();
            guardarEstadoLocal();
            enviarComandoNativo('salirJuego');
        }
    };
})();
