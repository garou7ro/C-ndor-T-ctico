// ============================================================================
// CÓNDOR TÁCTICO 3D - MUNDO 3D ABIERTO (DEATHMATCH Y 2 VS 2)
//
// A diferencia de la campaña (vista cenital con avance continuo), aquí se vuela
// libremente en cualquier dirección: subir, bajar, girar, hacer loopings...
//
//   · Vuelo arcade: W/S cabeceo, A/D giro con inclinación automática, Q/E
//     alabeo fino, Shift turbo, Ctrl freno, F tonel evasivo, R superpoder.
//   · Mundo: relieve procedural de 3,6 km con agua o lava, columnas de roca,
//     nubes y anillo de montañas; 5 ambientaciones (valle, cañón, glaciar,
//     volcán y órbita con asteroides). Chocar contra el suelo derriba.
//   · Red: cada piloto envía posición, altura, orientación (cuaternión) y
//     velocidad a 20 Hz; los demás interpolan y extrapolan. Quien dispara
//     informa del impacto (HIT) y el avión solo cae cuando su dueño lo confirma
//     (DOWN), igual que en el modo clásico. El ANFITRIÓN lleva el marcador
//     oficial (SCORE cada segundo) y decide el final (END).
//   · Reaparición a los 3 s. Mientras está caído, el piloto envía un latido
//     (SPEC) para que el anfitrión no lo dé por desconectado.
//   · Pilotos IA solo para practicar sin humanos (no cuentan para el MMR).
// ============================================================================

window.Arena3D = (function () {
    'use strict';

    let S = null;          // servicios del motor (THREE, escena, cámara, modelos, partículas, audio...)
    let activo = false;
    let sesion = 0;
    const temporizadores = new Set();

    function programarSesion(callback, ms) {
        const actual = sesion;
        const timer = setTimeout(() => {
            temporizadores.delete(timer);
            if (activo && actual === sesion) callback();
        }, ms);
        temporizadores.add(timer);
        return timer;
    }

    function cancelarTemporizadores() {
        sesion++;
        temporizadores.forEach(clearTimeout);
        temporizadores.clear();
    }

    // Solo para geometrías/materiales propiedad de este efecto, nunca los GLB compartidos.
    function liberarObjetoPropio(objeto, liberarGeometria = true, liberarTexturas = false) {
        if (!objeto) return;
        if (objeto.parent) objeto.parent.remove(objeto);
        const geometrias = new Set(), materiales = new Set();
        objeto.traverse(o => {
            if (liberarGeometria && o.geometry) geometrias.add(o.geometry);
            if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => materiales.add(m));
        });
        geometrias.forEach(g => g.dispose());
        const texturas = new Set();
        if (liberarTexturas) materiales.forEach(m => Object.values(m).forEach(v => { if (v && v.isTexture) texturas.add(v); }));
        texturas.forEach(t => t.dispose());
        materiales.forEach(m => m.dispose());
    }

    function liberarEfecto(e) {
        if (e.tipo === 'rayo' || e.tipo === 'singularidad') liberarObjetoPropio(e.g);
        else if (e.tipo === 'senuelo') {
            if (S.liberarRecursosTemporales) S.liberarRecursosTemporales(e.ref.mesh);
            liberarObjetoPropio(e.ref.mesh, false);
        }
        else if (e.mesh) {
            if (e.mesh.parent) e.mesh.parent.remove(e.mesh);
            if (S.liberarRecursosTemporales) S.liberarRecursosTemporales(e.mesh);
        }
    }

    function danoPorLimites(p, dt) {
        p.danoLimites = (p.danoLimites || 0) + Math.max(0, dt) * 30;
        const entero = Math.floor(p.danoLimites + 1e-9);
        p.danoLimites -= entero;
        return entero;
    }

    // ------------------------------------------------------------------ Constantes
    const E = window.EntradaJuego;
    const PIL = window.PilotajeCondor;
    const FOR = window.FormacionCondor;
    let instructorVuelo = null;
    let amenazaVuelo = null;
    let fx = null;                     // EfectosVueloCondor de la partida en curso
    let leccionVuelo = null, ultimoAvisoEnergia = -10;
    let opcionesArena = {};
    const preferencias = () => opcionesArena;
    let acumulado = 0, tiempoSimulacion = 0;
    const PASO = 1 / 60;
    function pasosFijos(segundos, simular) {
        acumulado += Math.min(0.5, Math.max(0, Number(segundos) || 0));
        let pasos = 0;
        while (acumulado + 1e-9 >= PASO && pasos < 30) {
            tiempoSimulacion += PASO;
            simular(PASO, tiempoSimulacion);
            if (S && S.registrarPasoSimulacion) S.registrarPasoSimulacion();
            acumulado -= PASO; pasos++;
        }
        return pasos;
    }
    let eventosCombate = [], metricas = {}, ultimoFeedback = 0, ultimoPing = -10;
    let historialDanio = new Map(), asistencias = new Map(), senales = [];
    let canalesRecuperacion = new Map(), equiposRecuperados = new Set(), esperaSolicitud = 0;
    function evento(tipo, categoria, cantidad = 1, extra = {}) {
        eventosCombate.push({ tipo, categoria, cantidad, segundo: Math.round(tiempoPartida * 10) / 10, ...extra });
        if (eventosCombate.length > 64) eventosCombate.shift();
    }
    function feedback(texto) {
        if (tiempoPartida - ultimoFeedback < 0.12) return;
        ultimoFeedback = tiempoPartida;
        avisar(texto, 'info', 0.65);
    }

    const RADIO_ARENA = 1300;          // a partir de aquí el avión vuelve solo (antes del anillo de montañas)
    const TECHO = 950;
    const ESCALA_AVION = 2.0;          // los aviones se ven a más distancia en un mundo grande
    const RADIO_IMPACTO = 7.5;
    const VEL_LASER = 560;
    const VIDA_LASER = 1.45;
    const DANO_LASER = 9;
    const SEG_REAPARICION = 3;
    const SEG_INVULNERABLE = 3;
    const SEG_SIN_SENAL = 32;
    const DURACION_TONEL = 0.55;
    const DIST_FIJAR = 1100;

    // Manejo de cada avión en el mundo 3D (velocidades en m/s; giros en rad/s)
    const PERFILES = {
        NAVE_CONDOR_X: { crucero: 95, max: 150, min: 52, giro: 1.15, cabeceo: 1.35, alabeo: 2.7, cadencia: 0.15, laseres: 2, cdTonel: 2.0 },
        NAVE_F35: { crucero: 100, max: 155, min: 52, giro: 1.40, cabeceo: 1.60, alabeo: 3.3, cadencia: 0.13, laseres: 2, cdTonel: 1.6 },
        NAVE_F22: { crucero: 112, max: 178, min: 58, giro: 1.25, cabeceo: 1.45, alabeo: 2.9, cadencia: 0.15, laseres: 2, cdTonel: 1.8 },
        NAVE_B2: { crucero: 86, max: 132, min: 48, giro: 0.85, cabeceo: 1.00, alabeo: 1.9, cadencia: 0.17, laseres: 3, cdTonel: 2.6 },
        // v5.3 (factorDano: daño por láser · factorCarga: llenado del superpoder · regenEscudo: por segundo)
        NAVE_HALCON: { crucero: 118, max: 192, min: 60, giro: 1.48, cabeceo: 1.68, alabeo: 3.7, cadencia: 0.13, laseres: 2, cdTonel: 0.9 },
        NAVE_VIBORA: { crucero: 104, max: 165, min: 54, giro: 1.32, cabeceo: 1.50, alabeo: 3.1, cadencia: 0.14, laseres: 2, cdTonel: 1.5, factorCarga: 1.4 },
        NAVE_TITAN: { crucero: 82, max: 125, min: 46, giro: 0.80, cabeceo: 0.95, alabeo: 1.7, cadencia: 0.19, laseres: 3, cdTonel: 2.8, factorDano: 1.25 },
        NAVE_VALKIRIA: { crucero: 108, max: 170, min: 55, giro: 1.30, cabeceo: 1.50, alabeo: 3.0, cadencia: 0.14, laseres: 3, cdTonel: 1.6, regenEscudo: 4 }
    };

    Object.assign(PERFILES, window.FlotaCondor ? window.FlotaCondor.perfilesArena : {});

    function baseCompetitiva(nave) {
        let base = {
            NAVE_CONDOR_X: [120, 50], NAVE_F35: [100, 50], NAVE_F22: [112, 65], NAVE_B2: [100, 75],
            NAVE_HALCON: [75, 40], NAVE_VIBORA: [100, 60], NAVE_TITAN: [160, 80], NAVE_VALKIRIA: [125, 75]
        }[nave] || [120, 50];
        const bonos = window.FlotaCondor && window.FlotaCondor.bonos[nave];
        if (bonos) base = [100 + bonos[0], 50 + bonos[1]];
        return { vidaMax: Math.round(base[0] * 1.6), escudoMax: Math.round(base[1] * 1.6), perfil: { ...(PERFILES[nave] || PERFILES.NAVE_CONDOR_X) } };
    }

    // Ambientaciones (el mapa de la sala elige una: niveles 1-2 valle, 3-4 cañón...)
    const BIOMAS = {
        1: { nombre: 'Valle Sagrado', cielo: [0x2f6fc4, 0xbfe3ff], niebla: [0xaed2ec, 500, 3400], sol: [0xfff2dc, 1.35], amb: [0xd8ecff, 0x3a4a2a, 0.75], terreno: [0x3f6a2a, 0x5f8a3a, 0x8a7a5a, 0xeef3f6], alturaMax: 380, agua: { y: 38, color: 0x2a6aa0, lava: false }, rocas: 0x6e6252, nubes: 0.65 },
        2: { nombre: 'Cañón de la Tormenta', cielo: [0x4f6f94, 0xf0c49a], niebla: [0xd8a982, 450, 3200], sol: [0xffe0b8, 1.3], amb: [0xffe8d0, 0x5a3420, 0.7], terreno: [0x8a4a2a, 0xb06a38, 0xc99a6e, 0x7a3820], alturaMax: 430, agua: { y: 22, color: 0x3a6870, lava: false }, rocas: 0x9a5a34, nubes: 0.45 },
        3: { nombre: 'Glaciar Austral', cielo: [0x5684bc, 0xeaf5ff], niebla: [0xd6e8f6, 450, 3200], sol: [0xffffff, 1.4], amb: [0xe8f4ff, 0x6a8aa8, 0.85], terreno: [0x7fa8cc, 0xcfe2f2, 0xf6fbff, 0xffffff], alturaMax: 420, agua: { y: 30, color: 0x16324c, lava: false }, rocas: 0xa8c4dc, nubes: 0.7 },
        4: { nombre: 'Volcán en Erupción', cielo: [0x140a0c, 0x7a2e14], niebla: [0x3c1a12, 380, 2800], sol: [0xffa060, 1.15], amb: [0xff9a70, 0x1a0c08, 0.6], terreno: [0x221c1a, 0x34292a, 0x4a3a32, 0x2a1a14], alturaMax: 460, agua: { y: 26, color: 0xff5a12, lava: true }, rocas: 0x3a2e2a, nubes: 0.35 },
        5: { nombre: 'Órbita Baja', cielo: [0x01030a, 0x0c1a38], niebla: [0x050b1c, 900, 5200], sol: [0xf4f8ff, 1.5], amb: [0xaac8ff, 0x0a0a14, 0.55], espacio: true, rocas: 0x6a6a72, nubes: 0 }
    };

    // ------------------------------------------------------------------ Estado
    let control = null;
    let misionVuelo = null;
    let THREE = null;
    let mundo = null;                 // escena construida para el bioma actual
    const cacheMundos = {};
    let cfg = null;                   // configuración de la partida (desde interfaz.js)
    let yo = null;                    // avión local
    let remotos = Object.create(null);                 // pilotos humanos remotos por id
    let bots = [];                    // pilotos IA (solo práctica)
    let proyectiles = [];
    let marcador = {};                // nombre -> { derribos, muertes, equipo, mmr, esBot, salio }
    let bajasVistas = new Set();      // "victima#secuencia" (evita contar dos veces el mismo derribo)
    let feed = [];
    let tiempoRestante = 300;
    let tiempoPartida = 0;
    let tiempoEnvioRed = 0;
    let tiempoEnvioMarcador = 0;
    let ultimoMarcadorRecibido = 0;
    let terminado = false;
    let menuAbierto = false;
    let mostrarTabla = false;
    let disparoPendiente = 0;
    let rafagaPendiente = 0;
    let secuenciaMuerte = 0;
    let estadisticas = { disparos: 0, impactos: 0 };
    const estadIA = { disparos: 0, impactos: 0, recorrido: 0 };
    let trauma = 0;
    let objetivoFijado = null;
    let selectorBlancos = null, botonObjetivoPrevio = false;
    let huboRivales = false;
    let tiempoSinRivales = 0;
    let bonusMonedas = 0;             // monedas extra de la partida (Cóndor Dorado)
    const dom = {};

    // Vectores temporales (sin crear objetos por fotograma)
    let V = null;

    // ========================================================================
    // RUIDO DETERMINISTA PARA EL RELIEVE (mismo mundo en todos los equipos)
    // ========================================================================
    function hash2(ix, iz, semilla) {
        let h = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(semilla, 1442695041)) | 0;
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        h = h ^ (h >>> 16);
        return (h >>> 0) / 4294967295;
    }

    function ruidoValor(x, z, semilla) {
        const ix = Math.floor(x), iz = Math.floor(z);
        const fx = x - ix, fz = z - iz;
        const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
        const a = hash2(ix, iz, semilla), b = hash2(ix + 1, iz, semilla);
        const c = hash2(ix, iz + 1, semilla), d = hash2(ix + 1, iz + 1, semilla);
        return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    }

    function fbm(x, z, semilla, octavas = 5) {
        let suma = 0, amp = 1, frec = 1, norma = 0;
        for (let i = 0; i < octavas; i++) {
            suma += amp * ruidoValor(x * frec, z * frec, semilla + i * 101);
            norma += amp;
            amp *= 0.5;
            frec *= 2.03;
        }
        return suma / norma;
    }

    const suave = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const limitar = (v, a, b) => Math.max(a, Math.min(b, v));

    // Altura del suelo en (x, z). Valles en el centro, crestas y un anillo de montañas que cierra la arena.
    function alturaTerreno(x, z) {
        if (!mundo || mundo.bioma.espacio) return -100000;
        if(mundo.realista&&window.PaisajeCondor)return window.PaisajeCondor.altura(mundo,x,z);
        const b = mundo.bioma, s = mundo.semilla;
        const n = fbm(x / 540, z / 540, s);
        const cresta = 1 - Math.abs(2 * fbm(x / 310 + 7.3, z / 310 - 2.1, s + 7, 4) - 1);
        let h = Math.pow(n, 1.7) * b.alturaMax * 0.95 + Math.pow(cresta, 3) * b.alturaMax * 0.42 - 40;
        const r = Math.hypot(x, z);
        h += suave(1250, 1850, r) * 640;
        // Centro algo más despejado para los primeros segundos de combate
        h -= (1 - suave(0, 520, r)) * 60;
        return h;
    }

    function alturaSuelo(x, z) {
        if (!mundo || mundo.bioma.espacio) return -100000;
        const h = alturaTerreno(x, z);
        return mundo.bioma.agua ? Math.max(h, mundo.bioma.agua.y) : h;
    }

    // ========================================================================
    // CONSTRUCCIÓN DEL MUNDO (una vez por mapa; se reutiliza al repetir)
    // ========================================================================
    function texturaSuave(colorCentro, colorBorde) {
        const c = document.createElement('canvas');
        c.width = c.height = 128;
        const g = c.getContext('2d');
        const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
        grad.addColorStop(0, colorCentro);
        grad.addColorStop(1, colorBorde);
        g.fillStyle = grad;
        g.fillRect(0, 0, 128, 128);
        const tex = new THREE.CanvasTexture(c);
        return tex;
    }

    // Microdetalle procedural en GPU: ninguna textura descargada ni malla extra por fotograma.
    const RUIDO_VISUAL = `
        float arenaHash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float arenaNoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f);
            return mix(mix(arenaHash(i),arenaHash(i+vec2(1.0,0.0)),f.x),mix(arenaHash(i+vec2(0.0,1.0)),arenaHash(i+vec2(1.0)),f.x),f.y); }
    `;

    function materialPaisaje(m, tipo, parametros) {
        const material = new THREE.MeshStandardMaterial(parametros);
        material.customProgramCacheKey = () => 'condor-arena-paisaje-3-' + tipo;
        material.onBeforeCompile = shader => {
            shader.uniforms.arenaTiempo = m.visual.tiempo;
            shader.uniforms.arenaDetalle = m.visual.detalle;
            shader.uniforms.arenaSuave = m.visual.suave;
            shader.uniforms.arenaMagma = { value: m.idBioma === 4 ? 1 : 0 };
            shader.vertexShader = 'varying vec3 vArenaMundo; varying float vArenaPendiente;\n' + shader.vertexShader;
            shader.vertexShader = shader.vertexShader.replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
                vec4 arenaPos=vec4(transformed,1.0);
                #ifdef USE_INSTANCING
                    arenaPos=instanceMatrix*arenaPos;
                #endif
                vArenaMundo=(modelMatrix*arenaPos).xyz;
                vArenaPendiente=abs(normal.y);`);
            shader.fragmentShader = 'uniform float arenaTiempo; uniform float arenaDetalle; uniform float arenaSuave; uniform float arenaMagma; varying vec3 vArenaMundo; varying float vArenaPendiente;\n' + RUIDO_VISUAL + shader.fragmentShader;
            let color;
            if (tipo === 'tierra') {
                color = `float grano=arenaNoise(vArenaMundo.xz*0.16);
                    float veta=0.5+0.5*sin(vArenaMundo.y*0.11+arenaNoise(vArenaMundo.xz*0.014)*5.0);
                    float roca=1.0-smoothstep(0.38,0.82,vArenaPendiente);
                    diffuseColor.rgb*=mix(0.79,1.13,grano*0.6+veta*0.4);
                    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(0.79,0.77,0.74),roca*0.48);
                    if(arenaDetalle>0.5) diffuseColor.rgb*=0.94+0.12*arenaNoise(vArenaMundo.xz*0.7);`;
            } else if (tipo === 'agua') {
                color = `vec2 p=vArenaMundo.xz;
                    float ola=sin(p.x*0.014+arenaTiempo*0.42)*sin(p.y*0.021-arenaTiempo*0.31);
                    float filamento=pow(max(0.0,sin(p.x*0.05+p.y*0.037+ola*1.6)),14.0);
                    diffuseColor.rgb=mix(diffuseColor.rgb*0.73,diffuseColor.rgb*vec3(1.1,1.5,1.5),ola*0.25+0.45);
                    diffuseColor.rgb+=vec3(0.12,0.21,0.24)*filamento*arenaDetalle;`;
            } else if (tipo === 'lava') {
                color = `vec2 p=vArenaMundo.xz*0.025;
                    float flujo=arenaNoise(p+vec2(arenaTiempo*0.035,-arenaTiempo*0.018));
                    float grieta=1.0-smoothstep(0.025,0.16,abs(flujo-0.49));
                    diffuseColor.rgb=mix(vec3(0.065,0.018,0.012),diffuseColor.rgb,grieta);
                    diffuseColor.rgb*=0.8+0.2*arenaNoise(p*3.0);`;
            } else {
                color = `vec3 p=normalize(vArenaMundo-vec3(0.0,-6400.0,-1500.0));
                    vec2 uv=vec2(atan(p.z,p.x),asin(clamp(p.y,-1.0,1.0)))*vec2(3.0,5.0);
                    float costas=arenaNoise(uv*1.3)+0.32*arenaNoise(uv*3.7);
                    float continente=smoothstep(0.64,0.71,costas);
                    vec3 tierra=mix(vec3(0.09,0.19,0.12),vec3(0.38,0.31,0.18),arenaNoise(uv*7.0));
                    diffuseColor.rgb=mix(diffuseColor.rgb,tierra,continente);
                    float hielo=smoothstep(0.73,0.92,abs(p.y));
                    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.76,0.88,0.92),hielo);
                    float nubes=smoothstep(0.58,0.78,arenaNoise(uv*3.0+arenaTiempo*0.003));
                    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.72,0.81,0.88),nubes*0.65);`;
            }
            shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + color);
            if (tipo === 'tierra') shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
                if(arenaMagma>0.5){
                    float cauce=sin(vArenaMundo.x*0.009+vArenaMundo.z*0.006+arenaNoise(vArenaMundo.xz*0.006)*4.0);
                    float brasa=pow(max(0.0,1.0-abs(cauce)),14.0)*(1.0-smoothstep(90.0,300.0,vArenaMundo.y));
                    totalEmissiveRadiance+=vec3(1.45,0.19,0.012)*brasa;
                }`);
            if (tipo === 'agua') shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
                normal=normalize(normal+vec3(sin(vArenaMundo.x*0.045+arenaTiempo*0.55),cos(vArenaMundo.z*0.039-arenaTiempo*0.4),0.0)*0.12*arenaDetalle);`);
            if (tipo === 'lava') shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
                float calor=1.0-smoothstep(0.035,0.16,abs(arenaNoise(vArenaMundo.xz*0.025+vec2(arenaTiempo*0.035,-arenaTiempo*0.018))-0.49));
                totalEmissiveRadiance*=calor*0.9+0.08;`);
        };
        return material;
    }

    function actualizarAtmósferaVisual(dt) {
        if (!mundo || !mundo.visual) return;
        const a = S.preferenciasVisuales ? S.preferenciasVisuales() : preferencias();
        if (!a.reducirMovimiento) mundo.visual.tiempo.value += Math.min(0.1, Math.max(0, dt));
        mundo.visual.suave.value = a.reducirDestellos ? 1 : 0;
        mundo.visual.detalle.value = S.calidadGrafica && S.calidadGrafica() === 'baja' ? 0.35 : 1;
    }

    function crearRocaArena(bioma) {
        // Toda la silueta permanece dentro del cilindro de colisión existente.
        // Las capas y las caras rotas dan escala sin aumentar el número de instancias.
        const lados = bioma === 3 ? 8 : bioma === 4 ? 7 : 13;
        const geo = new THREE.CylinderGeometry(0.9, 0.94, 1, lados, 8);
        geo.translate(0, 0.5, 0);
        const a = geo.attributes.position;
        for (let i = 0; i < a.count; i++) {
            const x = a.getX(i), z = a.getZ(i), y = a.getY(i), r = Math.hypot(x, z);
            if (r < 1e-6) continue;
            const ang = Math.atan2(z, x);
            const faceta = 0.5 + 0.5 * Math.sin(ang * 3 + bioma * 1.7 + Math.floor(y * 7) * 0.41);
            let perfil;
            if (bioma === 3) perfil = (1 - Math.pow(y, 2.4) * 0.61) * (0.9 + faceta * 0.1); // Agujas de hielo.
            else if (bioma === 4) perfil = (0.96 - y * 0.08) * (0.92 + faceta * 0.08); // Basalto fracturado.
            else if (bioma === 2) perfil = (1 - Math.pow(y, 3) * 0.42) * (0.81 + faceta * 0.19); // Agujas erosionadas.
            else perfil = (1 - Math.pow(y, 4) * 0.37) * (0.86 + faceta * 0.14); // Tors andinos.
            const radio = Math.min(0.935, r * perfil);
            const cima = y > 0.99 ? 0.92 + 0.08 * (0.5 + 0.5 * Math.sin(ang * 2 + bioma)) : y;
            a.setXYZ(i, x / r * radio, Math.max(0, Math.min(1, cima)), z / r * radio);
        }
        geo.computeVertexNormals();
        return geo;
    }

    // Raycast analítico contra las envolventes: acotado a 46 columnas/70 asteroides,
    // sin recorrer los triángulos del terreno ni producir basura cada fotograma.
    function distanciaCamaraSegura(origen, destino, columnas, asteroides) {
        const dx = destino.x - origen.x, dy = destino.y - origen.y, dz = destino.z - origen.z;
        const longitud = Math.hypot(dx, dy, dz);
        if (longitud < 0.001) return longitud;
        let limite = 1;
        for (const c of columnas) {
            const ox = origen.x - c.x, oz = origen.z - c.z, radio = c.r + 2;
            const a = dx * dx + dz * dz, b = 2 * (ox * dx + oz * dz), cc = ox * ox + oz * oz - radio * radio;
            let entrada = 0, salida = 1;
            if (a < 1e-9) { if (cc > 0) continue; }
            else {
                const discriminante = b * b - 4 * a * cc;
                if (discriminante < 0) continue;
                const raiz = Math.sqrt(discriminante);
                entrada = Math.max(entrada, (-b - raiz) / (2 * a));
                salida = Math.min(salida, (-b + raiz) / (2 * a));
            }
            const base = c.base === undefined ? -10000 : c.base;
            if (Math.abs(dy) < 1e-9) { if (origen.y < base || origen.y > c.tope + 2) continue; }
            else {
                const t0 = (base - origen.y) / dy, t1 = (c.tope + 2 - origen.y) / dy;
                entrada = Math.max(entrada, Math.min(t0, t1)); salida = Math.min(salida, Math.max(t0, t1));
            }
            if (entrada <= salida && salida >= 0 && entrada < limite) limite = Math.max(0, entrada);
        }
        for (const c of asteroides) {
            const ox = origen.x - c.x, oy = origen.y - c.y, oz = origen.z - c.z;
            const a = longitud * longitud, b = 2 * (ox * dx + oy * dy + oz * dz), radio = (c.radioVisual || c.r) + 2;
            const discriminante = b * b - 4 * a * (ox * ox + oy * oy + oz * oz - radio * radio);
            if (discriminante < 0) continue;
            const entrada = (-b - Math.sqrt(discriminante)) / (2 * a), salida = (-b + Math.sqrt(discriminante)) / (2 * a);
            if (salida >= 0 && entrada < limite) limite = Math.max(0, entrada);
        }
        return limite < 1 ? Math.max(0.35, longitud * limite - 1) : longitud;
    }

    function construirMundo(mapa, titicaca = false) {
        const idBioma = limitar(Math.ceil(mapa / 2), 1, 5);
        const clave = titicaca ? 'titicaca-vuelo' : 'm' + mapa;
        if (cacheMundos[clave]) return cacheMundos[clave];

        const bioma = titicaca ? {...BIOMAS[1],nombre:'Lago Titicaca',alturaMax:180,agua:{y:120,color:0x266f91,lava:false},cielo:[0x395f9a,0xf5c9a1],sol:[0xffd2a0,1.35]} : BIOMAS[idBioma];
        const grupo = new THREE.Group();
        grupo.name = 'mundoArena';
        const m = { grupo, bioma, idBioma, semilla: 1000 + mapa * 37, columnas: [], asteroides: [], nubes: [], visual: { tiempo: { value: 0 }, detalle: { value: 1 }, suave: { value: 0 } } };
        m.titicaca=titicaca;
        mundo = m; // alturaTerreno lo necesita durante la construcción
        if(!bioma.espacio&&window.PaisajeCondor&&window.CieloVolumetricoCondor){
            m.realista=true;m.direccionSol=window.CieloVolumetricoCondor.sol(m);
            m.paisaje=window.PaisajeCondor.crear(THREE,m);m.grupo.add(m.paisaje.grupo);m.agua=m.paisaje.agua;
            m.cieloVolumetrico=window.CieloVolumetricoCondor.crear(THREE,m);m.grupo.add(m.cieloVolumetrico.grupo);
            m.vida=window.VidaPaisajeCondor?window.VidaPaisajeCondor.crear(THREE,m,(x,z)=>window.PaisajeCondor.altura(m,x,z)):null;if(m.vida)m.grupo.add(m.vida.grupo);
            // El relieve continuo sustituye las columnas de la arena antigua.
            // El suelo y los proyectiles usan su misma superficie triangulada.
            cacheMundos[clave]=m;return m;
        }

        // Cielo: degradado vertical
        const cieloGeo = new THREE.SphereGeometry(7000, 32, 16);
        const cieloMat = new THREE.ShaderMaterial({
            side: THREE.BackSide, depthWrite: false, fog: false,
            uniforms: { cArriba: { value: new THREE.Color(bioma.cielo[0]) }, cHorizonte: { value: new THREE.Color(bioma.cielo[1]) }, arenaTiempo: m.visual.tiempo, arenaDetalle: m.visual.detalle, esOrbita: { value: bioma.espacio ? 1 : 0 } },
            vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
            fragmentShader: RUIDO_VISUAL + `uniform vec3 cArriba; uniform vec3 cHorizonte; uniform float arenaTiempo; uniform float arenaDetalle; uniform float esOrbita; varying vec3 vP;
                void main(){ vec3 d=normalize(vP); float t=smoothstep(-0.12,0.66,d.y);
                    vec3 c=mix(cHorizonte,cArriba,t);
                    vec3 sol=normalize(vec3(600.0,1100.0,450.0)); float ang=dot(d,sol);
                    float disco=smoothstep(0.9992,0.99965,ang); float halo=pow(max(0.0,ang),26.0);
                    c+=vec3(1.0,0.79,0.47)*(disco*1.35+halo*0.18);
                    if(esOrbita<0.5){
                        float horizonte=pow(1.0-abs(d.y),9.0); c=mix(c,cHorizonte*1.08,horizonte*0.28);
                        vec2 p=d.xz/max(0.18,d.y+0.23)*2.1;
                        float cirro=arenaNoise(p*2.0+vec2(arenaTiempo*0.006,0.0));
                        if(arenaDetalle>0.5) cirro=cirro*0.7+arenaNoise(p*5.0)*0.3;
                        float nube=smoothstep(0.58,0.82,cirro)*smoothstep(0.04,0.35,d.y)*0.28;
                        c=mix(c,vec3(0.86,0.9,0.94),nube);
                    } else { float galaxia=pow(max(0.0,1.0-abs(d.y*0.65+d.x*0.42-0.35)),12.0);
                        c+=vec3(0.035,0.018,0.075)*galaxia*arenaNoise(d.xz*8.0); }
                    gl_FragColor=vec4(c,1.0);
                }`
        });
        const cielo = new THREE.Mesh(cieloGeo, cieloMat);
        cielo.renderOrder = -10;
        m.cielo = cielo;
        grupo.add(cielo);

        if (!bioma.espacio) {
            // Relieve con colores por altura y pendiente
            const tam = 3600, seg = 180;
            const geo = new THREE.PlaneGeometry(tam, tam, seg, seg);
            geo.rotateX(-Math.PI / 2);
            const pos = geo.attributes.position;
            const colores = new Float32Array(pos.count * 3);
            const c0 = new THREE.Color(bioma.terreno[0]), c1 = new THREE.Color(bioma.terreno[1]);
            const c2 = new THREE.Color(bioma.terreno[2]), c3 = new THREE.Color(bioma.terreno[3]);
            const col = new THREE.Color();
            for (let i = 0; i < pos.count; i++) {
                const x = pos.getX(i), z = pos.getZ(i);
                const h = alturaTerreno(x, z);
                pos.setY(i, h);
                const t = (h + 40) / (bioma.alturaMax + 420);
                const ruido = (hash2(Math.floor(x / 7), Math.floor(z / 7), 3) - 0.5) * 0.08;
                if (t < 0.25) col.copy(c0).lerp(c1, t / 0.25);
                else if (t < 0.6) col.copy(c1).lerp(c2, (t - 0.25) / 0.35);
                else col.copy(c2).lerp(c3, Math.min(1, (t - 0.6) / 0.4));
                col.offsetHSL(0, 0, ruido);
                colores[i * 3] = col.r; colores[i * 3 + 1] = col.g; colores[i * 3 + 2] = col.b;
            }
            geo.setAttribute('color', new THREE.BufferAttribute(colores, 3));
            geo.computeVertexNormals();
            const terreno = new THREE.Mesh(geo, materialPaisaje(m, 'tierra', { vertexColors: true, roughness: 0.93, metalness: 0.02 }));
            terreno.receiveShadow = false;
            grupo.add(terreno);

            // Agua o lava
            const ag = bioma.agua;
            const matAgua = ag.lava
                ? materialPaisaje(m, 'lava', { color: ag.color, emissive: 0xff4a06, emissiveIntensity: 0.9, roughness: 0.62 })
                : materialPaisaje(m, 'agua', { color: ag.color, roughness: 0.22, metalness: 0.42, transparent: true, opacity: 0.94 });
            const agua = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), matAgua);
            agua.rotation.x = -Math.PI / 2;
            agua.position.y = ag.y;
            m.agua = agua;
            grupo.add(agua);

            // Columnas de roca: referencias de orientación y obstáculos para volar entre ellas
            const geoCol = crearRocaArena(idBioma);
            const cantidad = titicaca ? 6 : 46;
            const inst = new THREE.InstancedMesh(geoCol, materialPaisaje(m, 'tierra', { color: bioma.rocas, roughness: idBioma === 3 ? 0.36 : 0.91, metalness: idBioma === 3 ? 0.12 : 0.02, flatShading: true }), cantidad);
            const mat4 = new THREE.Matrix4(), q = new THREE.Quaternion(), esc = new THREE.Vector3(), p = new THREE.Vector3();
            for (let i = 0; i < cantidad; i++) {
                let x, z, intentos = 0;
                do {
                    const ang = hash2(i, 1, m.semilla) * Math.PI * 2;
                    const r = 260 + hash2(i, 2, m.semilla + intentos) * 860;
                    x = Math.cos(ang) * r; z = Math.sin(ang) * r;
                    intentos++;
                } while (intentos < 4 && m.columnas.some(c => Math.hypot(c.x - x, c.z - z) < 120));
                const radio = 14 + hash2(i, 3, m.semilla) * 26;
                const base = alturaTerreno(x, z) - 30;
                const alto = Math.max(160, (alturaSuelo(x, z) - base) + 140 + hash2(i, 4, m.semilla) * 300);
                p.set(x, base, z);
                q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), hash2(i, 5, m.semilla) * 6.28);
                esc.set(radio, alto, radio * (0.86 + hash2(i, 17, m.semilla) * 0.13));
                inst.setColorAt(i, new THREE.Color().setScalar(0.82 + hash2(i, 18, m.semilla) * 0.3));
                mat4.compose(p, q, esc);
                inst.setMatrixAt(i, mat4);
                m.columnas.push({ x, z, r: radio * 0.95, base, tope: base + alto });
            }
            inst.instanceMatrix.needsUpdate = true;
            if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
            grupo.add(inst);
        } else {
            // Órbita: aquí se colocan los asteroides (obstáculos); orbita.js dibuja el resto.
            const cantidad = 70;
            const rocas = [];
            const eje = new THREE.Vector3();
            for (let i = 0; i < cantidad; i++) {
                const ang = hash2(i, 1, m.semilla) * Math.PI * 2;
                const r = 200 + hash2(i, 2, m.semilla) * 1150;
                const y = 80 + hash2(i, 3, m.semilla) * 760;
                const radio = 12 + Math.pow(hash2(i, 4, m.semilla), 2) * 70;
                const p = new THREE.Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r), q = new THREE.Quaternion(), esc = new THREE.Vector3();
                eje.set(hash2(i, 5, 1) - 0.5, hash2(i, 6, 1) - 0.5, hash2(i, 7, 1) - 0.5).normalize();
                q.setFromAxisAngle(eje, hash2(i, 8, 1) * 6.28);
                esc.set(radio, radio * (0.7 + hash2(i, 9, 1) * 0.5), radio);
                rocas.push({ posicion: p, giro: q, escala: esc });
                m.asteroides.push({ x: p.x, y: p.y, z: p.z, r: radio * 0.9, radioVisual: Math.max(esc.x, esc.y, esc.z) });
            }
            if (window.OrbitaCondor) { m.orbita = window.OrbitaCondor.crear(THREE, rocas); grupo.add(m.orbita.grupo); grupo.remove(cielo); cieloGeo.dispose(); cieloMat.dispose(); }
        }

        // Los bancos atravesables se crean por sesión; no quedan buffers en el mundo cacheado.

        cacheMundos[clave] = m;
        return m;
    }

    function aplicarAmbiente() {
        const b = mundo.bioma;
        S.scene.background = new THREE.Color(b.cielo[1]);
        S.scene.fog = new THREE.Fog(b.niebla[0], b.niebla[1], b.niebla[2]);
        const L = S.luces;
        if (L.sol) {
            L.sol.color.setHex(b.sol[0]);
            L.sol.intensity = b.sol[1];
            L.sol.position.set(600, 1100, 450);
            L.sol.target.position.set(0, 0, 0);
            if (!L.sol.target.parent) S.scene.add(L.sol.target);
            mundo._sombraAntes = L.sol.castShadow;
            L.sol.castShadow = false; // el mapa de sombras cubre ~70 m: en un mundo de 3,6 km no aporta
        }
        if (L.ambiente) {
            L.ambiente.color.setHex(b.amb[0]);
            L.ambiente.groundColor.setHex(b.amb[1]);
            L.ambiente.intensity = b.amb[2];
        }
        if (L.relleno) L.relleno.intensity = 0.35;
        if (L.puntoJugador) L.puntoJugador.intensity = 0;
        S.renderer.toneMappingExposure = 1.0;
        if (window.AmbienteVueloCondor) window.AmbienteVueloCondor.entrar(S, mundo);
    }

    // ========================================================================
    // AVIONES (LOCAL, REMOTOS E IA)
    // ========================================================================
    function crearMeshAvion(nave, color, personalizacion) {
        const raiz = new THREE.Group();
        const modelo = S.crearModelo(PERFILES[nave] ? nave : 'NAVE_CONDOR_X', Number.isInteger(color) ? color : 0x00dcff, personalizacion);
        modelo.scale.multiplyScalar(ESCALA_AVION);
        raiz.add(modelo);
        raiz.userData.modelo = modelo;
        // El escudo solo se dibuja cuando absorbe un impacto o está activo el poder.
        modelo.traverse(n => { if (n.name === 'burbujaEscudo') { n.visible = false; raiz.userData.escudo = n; } });
        return raiz;
    }

    function puntoAparicion(equipo, indice) {
        let ang;
        if (cfg.modalidad === 'Multijugador_2v2_Arena') ang = (equipo === 1 ? 0 : Math.PI) + (indice % 2 === 0 ? -0.22 : 0.22) + (Math.random() - 0.5) * 0.25;
        else ang = Math.random() * Math.PI * 2;
        const r = 880 + Math.random() * 120;
        const x = Math.cos(ang) * r, z = Math.sin(ang) * r;
        let y = mundo.bioma.espacio ? 380 + Math.random() * 160 : Math.max(300, alturaSuelo(x, z) + 260);
        // Nunca dentro de una columna de roca ni de un asteroide
        mundo.columnas.forEach(c => { if (Math.hypot(c.x - x, c.z - z) < c.r + 30) y = Math.max(y, c.tope + 50); });
        mundo.asteroides.forEach(s => { if (Math.hypot(s.x - x, s.y - y, s.z - z) < s.r + 30) y = s.y + s.r + 50; });
        const pos = new THREE.Vector3(x, y, z);
        // Mirando al centro de la arena
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), new THREE.Vector3(-x, 0, -z).normalize());
        return { pos, quat: q };
    }

    function crearPiloto(datos) {
        const perfil = PERFILES[datos.nave] || PERFILES.NAVE_CONDOR_X;
        const ap = puntoAparicion(datos.equipo, datos.indice || 0);
        const p = {
            nombre: datos.nombre,
            nave: PERFILES[datos.nave] ? datos.nave : 'NAVE_CONDOR_X',
            color: Number.isInteger(datos.color) ? datos.color : 0x00dcff,
            personalizacion: normalizarAcabado(datos.personalizacion),
            equipo: datos.equipo || 1,
            perfil,
            factorVel: datos.factorVel || 1,
            factorCadencia: datos.factorCadencia || 1,
            pos: ap.pos, quat: ap.quat,
            vel: perfil.crucero * (datos.factorVel || 1),
            vidaMax: datos.vidaMax || 220, escudoMax: datos.escudoMax || 100,
            vida: 0, escudo: 0,
            turbo: 1, cooldownDisparo: 0, cooldownTonel: 0, tonel: 0, dirTonel: 1,
            muerto: false, tiempoMuerto: 0, invulnerable: SEG_INVULNERABLE,
            ultimoAtacante: '', tiempoAtacante: 0,
            mesh: crearMeshAvion(datos.nave, datos.color, normalizarAcabado(datos.personalizacion))
        };
        p.vida = p.vidaMax;
        PIL.restablecer(p);
        p.escudo = p.escudoMax;
        p.mesh.position.copy(p.pos);
        p.mesh.quaternion.copy(p.quat);
        mundo.grupo.add(p.mesh);
        vestirPiloto(p);
        return p;
    }

    // Motores, estelas y poses de dibujo de un piloto. La simulación usa pos/quat; la pantalla, vista*.
    function vestirPiloto(p) {
        if (fx) p.fx = fx.vestir(p.mesh, p.mesh.userData.modelo);
        if (p.antesPos) return;
        p.antesPos = p.pos.clone(); p.antesQuat = p.quat.clone(); p.vistaPos = p.pos.clone(); p.vistaQuat = p.quat.clone();
        p.fuerzaG = 1; p.ladeo = 0; p.cabezal = 0;
    }

    const normalizarAcabado = p => window.AcabadosCondor ? window.AcabadosCondor.normalizar(p) : { esquema: 'ESQUEMA_LISO', sticker: 'STICKER_NINGUNO', texto: '' };

    function actualizarAcabadoRemoto(r, nave, color, personalizacion) {
        const acabado = normalizarAcabado(personalizacion);
        const firma = JSON.stringify([nave, color, acabado]);
        if (r.firmaAcabado === firma) return;
        r.nave = PERFILES[nave] ? nave : r.nave; r.color = Number.isInteger(color) ? color & 0xffffff : r.color;
        r.personalizacion = acabado; r.firmaAcabado = firma; r.perfil = PERFILES[r.nave];
        const anterior = r.mesh;
        if (fx) fx.desvestir(r.fx);
        r.mesh = crearMeshAvion(r.nave, r.color, acabado);
        r.mesh.position.copy(r.pos); r.mesh.quaternion.copy(r.quat); r.mesh.visible = !r.muerto;
        mundo.grupo.add(r.mesh);
        if (anterior) {
            if (anterior.parent) anterior.parent.remove(anterior);
            if (S.liberarRecursosTemporales) S.liberarRecursosTemporales(anterior);
            anterior.children.filter(c => c !== anterior.userData.modelo).forEach(c => liberarObjetoPropio(c));
        }
        vestirPiloto(r);
    }

    function eliminarPiloto(p) {
        if (!p) return;
        if (fx) fx.desvestir(p.fx);
        if (p.mesh) {
            if (p.mesh.parent) p.mesh.parent.remove(p.mesh);
            if (S.liberarRecursosTemporales) S.liberarRecursosTemporales(p.mesh);
            p.mesh.children.filter(c => c !== p.mesh.userData.modelo).forEach(c => liberarObjetoPropio(c));
        }
        if (p.marcadorDom) p.marcadorDom.remove();
    }

    // ========================================================================
    // FÍSICA DE VUELO ARCADE (JUGADOR E IA)
    // entrada: cabeceo (+ morro arriba), giro (+ derecha), alabeo (+ derecha), turbo, freno
    // ========================================================================
    let fisicaCompartida = null;
    function simularVuelo(e,ent,dt) {
        if(!fisicaCompartida)fisicaCompartida=window.VueloCondor.crear(THREE,PIL);
        fisicaCompartida.simular(e,ent,dt);
    }

    // Asistencia de límites: fuera de la zona o por encima del techo, el avión vuelve solo
    function asistenciaLimites(e, ent) {
        const r = Math.hypot(e.pos.x, e.pos.z);
        let fuera = false;
        if (r > RADIO_ARENA) {
            fuera = true;
            const fwd = V.fwd.set(0, 0, -1).applyQuaternion(e.quat);
            const haciaCentro = Math.atan2(-e.pos.x, -e.pos.z);
            const rumbo = Math.atan2(fwd.x, fwd.z);
            let dif = haciaCentro - rumbo;
            while (dif > Math.PI) dif -= Math.PI * 2;
            while (dif < -Math.PI) dif += Math.PI * 2;
            const fuerza = suave(RADIO_ARENA, RADIO_ARENA + 250, r);
            ent.giro = limitar(ent.giro * (1 - fuerza) + (dif > 0 ? -1 : 1) * fuerza, -1, 1);
        }
        const techo = mundo.bioma.espacio ? TECHO + 200 : TECHO;
        if (e.pos.y > techo) {
            fuera = true;
            ent.cabeceo = Math.min(ent.cabeceo, -suave(techo, techo + 150, e.pos.y));
        }
        if (mundo.bioma.espacio && e.pos.y < -150) {
            fuera = true;
            ent.cabeceo = Math.max(ent.cabeceo, suave(-150, -300, e.pos.y));
        }
        return fuera;
    }

    // Choque contra el suelo, el agua/lava, una columna o un asteroide
    function detectarChoque(e) {
        const radio = 3.2;
        if (!mundo.bioma.espacio) {
            if (e.pos.y - radio < alturaSuelo(e.pos.x, e.pos.z)) return mundo.bioma.agua && e.pos.y < mundo.bioma.agua.y + 4 ? (mundo.bioma.agua.lava ? 'la lava' : 'el agua') : 'el suelo';
            for (let i = 0; i < mundo.columnas.length; i++) {
                const c = mundo.columnas[i];
                if (e.pos.y < c.tope && Math.hypot(e.pos.x - c.x, e.pos.z - c.z) < c.r + radio) return 'una columna de roca';
            }
        } else {
            for (let i = 0; i < mundo.asteroides.length; i++) {
                const a = mundo.asteroides[i];
                const dx = e.pos.x - a.x, dy = e.pos.y - a.y, dz = e.pos.z - a.z;
                if (dx * dx + dy * dy + dz * dz < (a.r + radio) * (a.r + radio)) return 'un asteroide';
            }
        }
        return null;
    }

    // Contra la IA, tocar el agua o una ladera de refilón cuesta casco, pero no la partida.
    function rozarSuperficie(p) {
        if (!cfg.practica || leccionVuelo || mundo.bioma.espacio || (mundo.bioma.agua && mundo.bioma.agua.lava)) return false;
        const suelo = alturaSuelo(p.pos.x, p.pos.z), hundido = suelo + 3.2 - p.pos.y;
        if (hundido <= 0 || hundido > 5) return false;
        const f = V.fwd.set(0, 0, -1).applyQuaternion(p.quat), d = 14;
        const n = V.obj.set(alturaSuelo(p.pos.x - d, p.pos.z) - alturaSuelo(p.pos.x + d, p.pos.z), d * 2, alturaSuelo(p.pos.x, p.pos.z - d) - alturaSuelo(p.pos.x, p.pos.z + d)).normalize();
        const entrada = -f.dot(n);
        if (entrada > .34 || p.vida <= p.vidaMax * .2) return false;
        // Rebote: el morro sale paralelo a la superficie y algo hacia fuera.
        p.pos.y = suelo + 3.6;
        const nuevo = V.tmp.copy(f).addScaledVector(n, Math.max(0, entrada) + .10).normalize();
        p.quat.premultiply(V.q.setFromUnitVectors(f, nuevo)); p.vel *= .9;
        if (tiempoPartida - (p.ultimoRoce || -9) > .5) {
            p.ultimoRoce = tiempoPartida; const agua = sobreAgua(p.pos), antes = p.invulnerable; p.invulnerable = 0;
            recibirDano(Math.round(p.vidaMax * .16), '', 'roce'); p.invulnerable = Math.max(antes, .4);
            if (fx) { if (agua) fx.salpicar(p.pos, .8); else fx.impacto(p.pos, { tierra: true, escala: 1.6 }); }
            trauma = Math.min(1, trauma + .5); S.sonar(agua ? 'chapuzon' : 'impacto');
        }
        return true;
    }

    // ========================================================================
    // DISPAROS
    // ========================================================================
    let poolLaser = [];
    let geoLaser = null;
    const matsLaser = {};

    function materialLaser(color) {
        if (!matsLaser[color]) matsLaser[color] = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
        return matsLaser[color];
    }

    function obtenerMallaLaser(color) {
        if (!geoLaser) { geoLaser = new THREE.CylinderGeometry(0.42, 0.42, 12, 6, 1, true); geoLaser.rotateX(Math.PI / 2); }
        let m = poolLaser.pop();
        if (!m) m = new THREE.Mesh(geoLaser, materialLaser(color));
        m.material = materialLaser(color);
        m.visible = true;
        mundo.grupo.add(m);
        return m;
    }

    function liberarProyectil(pr) {
        if (pr.mesh && pr.mesh.userData.firmaProyectil && S.liberarProyectilFirma) { S.liberarProyectilFirma(pr.mesh); return; }
        if (pr.mesh) { pr.mesh.visible = false; if (pr.mesh.parent) pr.mesh.parent.remove(pr.mesh); if (poolLaser.length < 128) poolLaser.push(pr.mesh); }
    }

    // Origen, dirección y ráfaga (2 láseres, 3 de Eclipse o abanico del fuego triple)
    const COLOR_AMENAZA = 0xff2b6a;
    let siguienteSonidoFirmaRemota = 0;

    function lanzarRafaga(piloto, cantidad, abanico, dueno, propio, esVisual, objetivoAsistido) {
        const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(piloto.quat);
        const der = new THREE.Vector3(1, 0, 0).applyQuaternion(piloto.quat);
        // La pintura identifica al piloto; el contorno del shader distingue la amenaza.
        const esAmenaza = !propio && (piloto.esBot ? esRivalDe(piloto.equipo, yo ? yo.equipo : 1) : piloto.esRival);
        const color = Number.isInteger(piloto.color) ? piloto.color & 0xffffff : 0x00dcff;
        const visuales = preferencias();
        const offsets = cantidad === 3 ? [-2.6, 0, 2.6] : [-2.0, 2.0];
        let dirBase = fwd.clone();
        if (objetivoAsistido) dirBase = objetivoAsistido.clone().sub(piloto.pos).normalize();
        offsets.forEach((ox, i) => {
            const dir = dirBase.clone();
            if (abanico && cantidad === 3) dir.applyAxisAngle(new THREE.Vector3(0, 1, 0).applyQuaternion(piloto.quat), (i - 1) * 0.05);
            const origen = piloto.pos.clone().addScaledVector(fwd, 7).addScaledVector(der, ox);
            const vel = dir.multiplyScalar(VEL_LASER + piloto.vel);
            const mesh = S.crearProyectilFirma ? S.crearProyectilFirma(piloto.nave, color, { longitud: 12, ancho: 1.25, amenaza: esAmenaza, sobrecarga: !!abanico, reducirDestellos: !!visuales.reducirDestellos }) : obtenerMallaLaser(esAmenaza ? COLOR_AMENAZA : color);
            if (!mesh.parent) mundo.grupo.add(mesh);
            mesh.position.copy(origen);
            mesh.lookAt(V.tmp.copy(origen).add(vel));
            const danoBase = cantidad === 3 ? DANO_LASER * 0.8 : DANO_LASER;
            proyectiles.push({ mesh, color, pos: origen, prev: origen.clone(), vel, vida: VIDA_LASER, dueno, propio, visual: esVisual, dano: Math.round(danoBase * factorDano(piloto)), equipo: piloto.equipo });
            if (fx && (propio || (yo && origen.distanceToSquared(yo.pos) < 250000))) fx.fogonazo(origen, color, propio ? 1 : .8);
        });
        // Una voz por ráfaga, limitada y atenuada por distancia para otros pilotos.
        const distancia = yo ? piloto.pos.distanceTo(yo.pos) : 0;
        if (S.sonarDisparoFirma && (propio || (distancia < 900 && relojRed >= siguienteSonidoFirmaRemota))) {
            if (!propio) siguienteSonidoFirmaRemota = relojRed + .06;
            S.sonarDisparoFirma(piloto.nave, { volumen: propio ? 1 : .30 / (1 + distancia / 180),
                pan: propio || !yo ? 0 : limitar((piloto.pos.x - yo.pos.x) / 300, -.8, .8), sobrecarga: !!abanico });
        } else if (propio && !S.sonarDisparoFirma) S.sonar(abanico ? 'disparo_overdrive' : 'disparo');
    }

    function poderActivo(nombre) { return yo && yo.poder && yo.poder.id === nombre && yo.poder.tiempo > 0; }

    function dispararLocal() {
        if (!yo || yo.muerto || yo.cooldownDisparo > 0 || menuAbierto || terminado) return;
        const triple = poderActivo('PODER_OVERDRIVE');
        yo.cooldownDisparo = yo.perfil.cadencia / yo.factorCadencia * (triple ? 0.6 : 1);
        const cantidad = triple ? 3 : yo.perfil.laseres;
        // Ayuda de puntería: si hay un rival casi en la mira, los láseres van al punto de interceptación
        const asistido = objetivoFijado && objetivoFijado.angulo < 0.07 ? objetivoFijado.punto : null;
        lanzarRafaga(yo, cantidad, triple, cfg.nombreLocal, true, false, asistido);
        estadisticas.disparos += cantidad;
        disparoPendiente = 1;
        rafagaPendiente = cantidad + (triple ? 10 : 0);
    }

    function actualizarProyectiles(dt) {
        for (let i = proyectiles.length - 1; i >= 0; i--) {
            const pr = proyectiles[i];
            pr.prev.copy(pr.pos);
            pr.pos.addScaledVector(pr.vel, dt);
            pr.mesh.position.copy(pr.pos);
            pr.vida -= dt;
            let fin = pr.vida <= 0;
            if (!fin && !mundo.bioma.espacio && pr.pos.y < alturaSuelo(pr.pos.x, pr.pos.z)) {
                fin = true;
                const agua = mundo.bioma.agua && !mundo.bioma.agua.lava && alturaTerreno(pr.pos.x, pr.pos.z) < mundo.bioma.agua.y;
                if (fx) fx.impacto(pr.pos, { agua, tierra: !agua });
            }
            if (!fin && !pr.visual) fin = comprobarImpacto(pr);
            if (fin) { liberarProyectil(pr); proyectiles.splice(i, 1); }
        }
    }

    // Distancia mínima entre el segmento recorrido en el fotograma y el centro del avión
    function distSegmento(a, b, c) {
        const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
        const acx = c.x - a.x, acy = c.y - a.y, acz = c.z - a.z;
        const len = abx * abx + aby * aby + abz * abz;
        const t = len > 0 ? limitar((acx * abx + acy * aby + acz * abz) / len, 0, 1) : 0;
        const dx = a.x + abx * t - c.x, dy = a.y + aby * t - c.y, dz = a.z + abz * t - c.z;
        return Math.sqrt(dx * dx + dy * dy + dz * dz);
    }

    function comprobarImpacto(pr) {
        if (pr.propio) {
            // Mis disparos contra rivales humanos (informo; el dueño aplica el daño) y contra la IA
            for (const id in remotos) {
                const r = remotos[id];
                if (r.muerto || !r.esRival || r.tonel > 0) continue;
                if (distSegmento(pr.prev, pr.pos, r.pos) < RADIO_IMPACTO) {
                    enviarRed('impactoRed', { objetivo: r.nombre, dano: pr.dano });
                    marcarImpacto(r, pr.dano, pr.color);
                    return true;
                }
            }
            for (const b of bots) {
                if (b.muerto || !esRivalDe(b.equipo, yo.equipo, b.nombre) || b.tonel > 0) continue;
                if (distSegmento(pr.prev, pr.pos, b.pos) < RADIO_IMPACTO) {
                    marcarImpacto(b, pr.dano, pr.color);
                    danarPiloto(b, pr.dano, cfg.nombreLocal);
                    return true;
                }
            }
            return false;
        }
        // Disparos de la IA: contra mí y contra otras IA
        if (yo && !yo.muerto && pr.dueno !== cfg.nombreLocal && esRivalDe(pr.equipo, yo.equipo, pr.dueno) && distSegmento(pr.prev, pr.pos, yo.pos) < RADIO_IMPACTO) {
            estadIA.impactos++;
            recibirDano(pr.dano, pr.dueno);
            return true;
        }
        for (const b of bots) {
            if (b.muerto || b.nombre === pr.dueno || !esRivalDe(pr.equipo, b.equipo, pr.dueno)) continue;
            if (distSegmento(pr.prev, pr.pos, b.pos) < RADIO_IMPACTO) { estadIA.impactos++; danarPiloto(b, pr.dano, pr.dueno); return true; }
        }
        return false;
    }

    // En deathmatch todos son rivales; en 2 vs 2, los del otro equipo
    function esRivalDe(equipoA, equipoB, nombreA) {
        if (cfg.modalidad === 'Multijugador_Deathmatch') return nombreA !== undefined ? true : true;
        return equipoA !== equipoB;
    }

    function marcarImpacto(objetivo, dano, color = yo ? yo.color : 0x9be8ff) {
        estadisticas.impactos++;
        registrarContribucion(objetivo.nombre, cfg.nombreLocal);
        yo.cargaPoder = Math.min(100, (yo.cargaPoder || 0) + 4 * (yo.perfil.factorCarga || 1));
        objetivo.destello = 0.16;
        S.sonar(objetivo.escudo > 0 ? 'impacto_escudo' : 'impacto');
        if (fx) fx.impacto(V.tmp.copy(objetivo.pos).add(V.obj.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(5)), { color, escudo: objetivo.escudo > 0, escala: 1.15 });
        mostrarMarcaImpacto(dano);
    }

    // ========================================================================
    // DAÑO, DERRIBOS Y REAPARICIÓN
    // ========================================================================
    function registrarContribucion(victima, atacante) {
        if (!atacante || atacante === victima) return;
        if (!historialDanio.has(victima)) historialDanio.set(victima, new Map());
        historialDanio.get(victima).set(atacante, tiempoPartida);
    }

    function invulnerable(p) { return p.invulnerable > 0 || p.tonel > 0 || (p === yo && poderActivo('PODER_ESCUDO')); }

    function aplicarDanoA(p, dano) {
        p.tiempoSinDano = 0;
        if (p.escudo > 0) {
            const abs = Math.min(p.escudo, Math.ceil(dano * 0.7));
            p.escudo -= abs;
            p.vida -= dano - abs;
        } else p.vida -= dano;
    }

    // Impacto recibido por el avión local (de un humano vía HIT o de una IA)
    function recibirDano(dano, atacante, categoria = 'laser') {
        if (!yo || yo.muerto || terminado || !Number.isFinite(dano) || dano <= 0) return;
        if (invulnerable(yo)) {
            if (yo.tonel > 0 && !yo.evasionRegistrada) { metricas.evasionesExitosas++; yo.evasionRegistrada = true; evento('evasion', categoria); }
            return;
        }
        const escudoAntes = yo.escudo, vidaAntes = yo.vida;
        aplicarDanoA(yo, Math.max(1, dano | 0));
        const real = Math.min(vidaAntes, vidaAntes - yo.vida) + escudoAntes - yo.escudo;
        metricas.danioPorCategoria[categoria] = (metricas.danioPorCategoria[categoria] || 0) + Math.max(0, real);
        registrarContribucion(cfg.nombreLocal, atacante);
        evento('danioRecibido', categoria, Math.round(real));
        yo.ultimaCausa = atacante ? `Fuego de ${atacante}` : categoria;
        feedback(escudoAntes > 0 && yo.escudo <= 0 ? 'Escudo roto · casco expuesto' : escudoAntes > 0 ? 'Impacto en escudo' : 'Impacto en casco');
        yo.ultimoAtacante = atacante || '';
        yo.tiempoAtacante = 6;
        yo.destello = .2;
        racha.derribos = escudoAntes > 0 ? racha.derribos : 0;
        if (fx) fx.impacto(V.tmp.copy(yo.pos).add(V.obj.set(Math.random() - .5, .2, Math.random() - .5).multiplyScalar(6)), { color: yo.color, escudo: escudoAntes > 0 });
        trauma = Math.min(1, trauma + (categoria === 'misil' ? .75 : .28));
        S.sonar(escudoAntes > 0 ? 'impacto_escudo' : 'dano_jugador');
        if (S.flashDano && !preferencias().reducirDestellos) S.flashDano(0.6);
        if (yo.vida <= 0) morirLocal(atacante || '', null);
    }

    function danarPiloto(b, dano, atacante) {
        if (b.muerto || invulnerable(b)) return;
        aplicarDanoA(b, dano);
        b.ultimoAtacante = atacante;
        b.tiempoAtacante = 6;
        if (b.vida <= 0) morirBot(b, atacante, null);
    }

    function sobreAgua(pos) { return !!mundo.bioma.agua && !mundo.bioma.agua.lava && pos.y - mundo.bioma.agua.y < 40 && alturaTerreno(pos.x, pos.z) < mundo.bioma.agua.y; }

    function explosion(pos, color, vel = null, escala = 1) {
        const d = yo ? pos.distanceTo(yo.pos) : 0;
        if (S.sonarExplosion) S.sonarExplosion(d, yo ? panorama(pos) : 0, escala); else S.sonar('explosion_grande');
        if (fx) fx.explosion(pos, { escala, vel, tinte: color, agua: sobreAgua(pos) });
        if (yo && !yo.muerto && d < 320) { trauma = Math.min(1, trauma + (1 - d / 320) * .55); if (d < 160) destelloVuelo = Math.max(destelloVuelo, .35 * (1 - d / 160)); }
    }

    // Posición estéreo de un suceso respecto a la cámara (-1 izquierda, 1 derecha).
    function panorama(pos) {
        const d = V.cruz.copy(pos).sub(S.camera.position), l = d.length() || 1;
        return limitar(d.dot(V.der.set(1, 0, 0).applyQuaternion(S.camera.quaternion)) / l, -1, 1);
    }

    function chispas(pos, color, n, tam) { if (fx) fx.impacto(pos, { color, escala: limitar(tam / 2.4, .6, 2) }); }

    function nombreCausa(motivo) { return motivo || ''; }

    function morirLocal(asesino, choqueCon) {
        if (yo.muerto) return;
        yo.muerto = true;
        yo.vida = 0;
        yo.tiempoMuerto = 0;
        yo.mesh.visible = false;
        explosion(yo.pos, 0xff7a1a, V.obj.set(0, 0, -1).applyQuaternion(yo.quat).multiplyScalar(choqueCon ? 0 : yo.vel), 1.25);
        trauma = 1;
        secuenciaMuerte++;
        const killer = choqueCon && yo.tiempoAtacante > 0 ? yo.ultimoAtacante : (choqueCon ? '' : asesino);
        // El aviso de derribo se repite (UDP puede perder un paquete); el anfitrión lo cuenta una sola vez
        yo.ultimoKiller = killer || '';
        yo.causaMuerte = choqueCon ? `Colisión: ${choqueCon}` : yo.ultimaCausa || 'Daño de combate';
        evento('derribado', choqueCon ? 'colision' : 'combate', 1, { detalle: yo.causaMuerte });
        const datos = { objetivo: killer || '', dano: secuenciaMuerte };
        enviarRed('derribadoRed', datos);
        programarSesion(() => enviarRed('derribadoRed', datos), 180);
        programarSesion(() => enviarRed('derribadoRed', datos), 520);
        registrarBaja(cfg.nombreLocal, killer || '', secuenciaMuerte, choqueCon);
        avisar(choqueCon ? `Te estrellaste contra ${choqueCon}` : (killer ? `Te derribó ${killer}` : 'Te derribaron'), 'peligro', 2.8);
    }

    function morirBot(b, asesino, choqueCon) {
        if (b.muerto) return;
        b.muerto = true;
        b.vida = 0;
        b.tiempoMuerto = 0;
        b.mesh.visible = false;
        b.seq = (b.seq || 0) + 1;
        explosion(b.pos, 0xff5a3a, V.obj.set(0, 0, -1).applyQuaternion(b.quat).multiplyScalar(choqueCon ? 0 : b.vel), b.as ? 1.7 : 1.15);
        const killer = choqueCon ? (b.tiempoAtacante > 0 ? b.ultimoAtacante : '') : asesino;
        registrarBaja(b.nombre, killer || '', b.seq, choqueCon);
        if (killer === cfg.nombreLocal) celebrarDerribo(b);
    }

    function reaparecer(p, esLocal) {
        const ap = puntoAparicion(p.equipo, Math.floor(Math.random() * 2));
        p.pos.copy(ap.pos);
        p.quat.copy(ap.quat);
        p.vel = p.perfil.crucero * p.factorVel;
        p.vida = p.vidaMax;
        p.escudo = p.escudoMax;
        PIL.restablecer(p);
        p.cooldownTonel = 0;
        if(esLocal&&leccionVuelo) reiniciarLeccion(p,leccionVuelo.tipo||'energia');
        p.danoLimites = 0;
        p.muerto = false;
        p.invulnerable = SEG_INVULNERABLE;
        p.tonel = 0;
        p.ultimoAtacante = '';
        p.tiempoAtacante = 0;
        p.mesh.visible = true;
        if (p.posicionPractica) { p.pos.copy(p.posicionPractica); if (p.objetivoPractica === 'estaticos') p.vel = 0; }
        p.mesh.position.copy(p.pos);
        p.mesh.quaternion.copy(p.quat);
        fijarPose(p);
        if (esLocal) {
            V.camPos.copy(p.pos).addScaledVector(V.tmp.set(0, 0, 1).applyQuaternion(p.quat), 22).y += 6;
            avisar('¡De vuelta al combate!', 'exito', 1.6);
        }
    }

    // ========================================================================
    // MARCADOR (oficial en el anfitrión; los demás lo reciben cada segundo)
    // ========================================================================
    function entradaMarcador(nombre) {
        if (!marcador[nombre]) marcador[nombre] = { derribos: 0, muertes: 0, equipo: 1, mmr: 1000, esBot: false, salio: false };
        return marcador[nombre];
    }

    function registrarBaja(victima, asesino, secuencia, choque) {
        const clave = victima + '#' + secuencia;
        if (bajasVistas.has(clave)) return;
        bajasVistas.add(clave);
        entradaMarcador(victima).muertes++;
        const contribuciones = historialDanio.get(victima);
        if (cfg.esHost && contribuciones) contribuciones.forEach((segundo, piloto) => {
            if (piloto !== asesino && tiempoPartida - segundo <= 8) {
                const fila = entradaMarcador(piloto), victim = entradaMarcador(victima);
                if (cfg.modalidad === 'Multijugador_Deathmatch' || fila.equipo !== victim.equipo) {
                    fila.asistencias = (fila.asistencias || 0) + 1;
                    if (piloto === cfg.nombreLocal) evento('asistencia', 'combate');
                }
            }
        });
        historialDanio.delete(victima);
        if (asesino && asesino !== victima) {
            const ev = entradaMarcador(victima), ea = entradaMarcador(asesino);
            // En 2 vs 2 no hay fuego amigo; por si acaso, no se premia derribar a un compañero
            if (cfg.modalidad === 'Multijugador_Deathmatch' || ev.equipo !== ea.equipo) ea.derribos++;
        }
        anadirFeed(choque ? `${victima} se estrelló` : (asesino ? `${asesino} derribó a ${victima}` : `${victima} cayó`), victima === cfg.nombreLocal || asesino === cfg.nombreLocal);
        if (cfg.esHost) { tiempoEnvioMarcador = 0; comprobarFinAnfitrion(); }
    }

    const cod = (t) => encodeURIComponent(t);

    function textoMarcador(final) {
        const partes = ['T=' + Math.max(0, Math.round(tiempoRestante))];
        if (final) partes.push('F=1');
        Object.keys(marcador).forEach(n => { const e = marcador[n]; partes.push(`${cod(n)}:${e.derribos}:${e.muertes}:${e.asistencias || 0}`); });
        return partes.join(';');
    }

    function leerMarcador(texto) {
        const res = { tiempo: null, final: false, filas: {} };
        String(texto || '').split(';').forEach(p => {
            if (p.startsWith('T=')) res.tiempo = parseInt(p.slice(2), 10);
            else if (p === 'F=1') res.final = true;
            else {
                const [n, k, d, a] = p.split(':');
                if (n !== undefined && k !== undefined) {
                    try { res.filas[decodeURIComponent(n)] = { derribos: parseInt(k, 10) || 0, muertes: parseInt(d, 10) || 0, asistencias: parseInt(a, 10) || 0 }; } catch (e) { }
                }
            }
        });
        return res;
    }

    function puntosEquipo(eq) {
        return Object.keys(marcador).reduce((s, n) => s + (marcador[n].equipo === eq ? marcador[n].derribos : 0), 0);
    }

    function comprobarFinAnfitrion() {
        if (!cfg.esHost || terminado || misionVuelo) return;
        let fin = tiempoRestante <= 0;
        if (cfg.modalidad === 'Multijugador_Deathmatch') fin = fin || Object.keys(marcador).some(n => marcador[n].derribos >= cfg.limiteDerribos);
        else fin = fin || puntosEquipo(1) >= cfg.limiteDerribos || puntosEquipo(2) >= cfg.limiteDerribos;
        if (fin) terminarPartida('LIMITE');
    }

    function enviarMarcador(final) {
        enviarRed('marcadorRed', { objetivo: textoMarcador(final), final: !!final });
    }

    // ========================================================================
    // RED
    // ========================================================================
    function enviarRed(accion, datos) {
        if (cfg && cfg.practica) return; // partida solo contra IA
        if (window.InterfazJuego && window.InterfazJuego.enviarAccionRed) window.InterfazJuego.enviarAccionRed(accion, datos);
    }

    function enviarEstado() {
        if (!yo || cfg.practica) return;
        const vidaPct = Math.round((Math.max(0, yo.vida) + Math.max(0, yo.escudo)) / Math.max(1, yo.vidaMax + yo.escudoMax) * 100);
        if (window.InterfazJuego && window.InterfazJuego.enviarEstadoRed3D) {
            window.InterfazJuego.enviarEstadoRed3D({
                x: yo.pos.x, y: yo.pos.y, z: yo.pos.z,
                qx: yo.quat.x, qy: yo.quat.y, qz: yo.quat.z, qw: yo.quat.w,
                vel: yo.vel, vida: vidaPct, disparo: !!(disparoPendiente || eventoPendiente), rafaga: eventoPendiente || rafagaPendiente,
                maniobra: yo.tonel > 0 ? yo.dirTonel : 0
            });
        }
        disparoPendiente = 0;
        rafagaPendiente = 0;
        eventoPendiente = 0;
    }

    function sincronizarRed(paquetes) {
        if(control||misionVuelo)return;
        if (!activo || !paquetes) return;
        const ahora = performance.now();
        for (let i = 0; i < paquetes.length; i++) {
            const p = paquetes[i];
            if (!p || !p.piloto || p.piloto === cfg.nombreLocal) continue;
            const datosSala = Object.prototype.hasOwnProperty.call(cfg.pilotos, p.piloto) ? cfg.pilotos[p.piloto] : {};
            if (p.tipo === 'APPEARANCE') {
                if (!PERFILES[p.nave] || typeof p.contenido !== 'string' || p.contenido.length > 512) continue;
                try {
                    const acabado = normalizarAcabado(JSON.parse(p.contenido));
                    Object.defineProperty(cfg.pilotos, p.piloto, { value: { ...datosSala, nave: p.nave, color: p.color, personalizacion: acabado }, configurable: true, writable: true, enumerable: true });
                    const remoto = remotos[p.id];
                    if (remoto) actualizarAcabadoRemoto(remoto, p.nave, p.color, acabado);
                } catch (_) { }
                continue;
            }

            if (['TACTICAL', 'REVIVEREQ', 'REVIVE', 'RESUMED', 'SNAPSHOT'].includes(p.tipo)) {
                procesarTactica(p); continue;
            }
            if (p.tipo === 'HIT') {
                registrarContribucion(p.objetivo, p.piloto);
                if (p.objetivo === cfg.nombreLocal) recibirDano(p.dano, p.piloto);
                continue;
            }
            if (p.tipo === 'SCORE' || p.tipo === 'END') {
                if (cfg.esHost || p.esHost !== true) continue;
                const m = leerMarcador(p.objetivo);
                ultimoMarcadorRecibido = relojRed;
                Object.keys(m.filas).forEach(n => { const e = entradaMarcador(n); e.derribos = m.filas[n].derribos; e.muertes = m.filas[n].muertes; e.asistencias = m.filas[n].asistencias || 0; });
                if (m.tiempo != null) tiempoRestante = m.tiempo;
                if (p.tipo === 'END' || m.final) terminarPartida('LIMITE');
                continue;
            }
            if (['LOBBY', 'READY', 'UNREADY', 'JOIN', 'START', 'REMATCH', 'NOREMATCH', 'KILL'].includes(p.tipo)) continue;

            let r = remotos[p.id];
            // Latido nativo (ventana minimizada): sigue conectado
            if (p.tipo === 'ALIVE') { if (r) r.ultimoPaquete = relojRed; continue; }
            if (p.tipo === 'DISCONNECT') {
                if (r) { anadirFeed(`${r.nombre} abandonó la partida`, false); eliminarPiloto(r); delete remotos[p.id]; }
                entradaMarcador(p.piloto).salio = true;
                continue;
            }
            if (p.tipo === 'DOWN' || p.tipo === 'SPEC') {
                // SPEC: latido del piloto caído; si aún lo veíamos en el aire, su DOWN se perdió
                registrarBaja(p.piloto, p.objetivo || '', p.dano || 0, false);
                if (r && !r.muerto) {
                    r.muerto = true;
                    r.secuenciaMuerte = p.dano || 0;
                    r.tiempoMuerto = ahora;
                    r.mesh.visible = false;
                    explosion(r.pos, 0xff5a3a);
                    if (p.objetivo === cfg.nombreLocal) { avisar(`¡Derribaste a ${r.nombre}!`, 'exito', 2); S.sonar('explosion'); }
                }
                if (r) r.ultimoPaquete = relojRed;
                continue;
            }
            if (p.tipo !== 'STATE' && p.tipo !== 'FIRE') continue;

            if (!r) {
                const equipo = p.equipo || datosSala.equipo || 2;
                r = remotos[p.id] = {
                    id: p.id, nombre: p.piloto, nave: p.nave || datosSala.nave || 'NAVE_CONDOR_X', color: Number.isInteger(p.color) ? p.color : (datosSala.color ?? 0x00dcff),
                    personalizacion: normalizarAcabado(datosSala.personalizacion),
                    equipo, esRival: cfg.modalidad === 'Multijugador_Deathmatch' || equipo !== yo.equipo,
                    perfil: PERFILES[p.nave] || PERFILES.NAVE_CONDOR_X,
                    pos: new THREE.Vector3(p.x, p.y, p.z), quat: new THREE.Quaternion(p.qx || 0, p.qy || 0, p.qz || 0, p.qw || 1).normalize(),
                    objPos: new THREE.Vector3(p.x, p.y, p.z), objQuat: new THREE.Quaternion(p.qx || 0, p.qy || 0, p.qz || 0, p.qw || 1).normalize(),
                    vel: p.vel || 90, vida: p.vida || 100, muerto: false, tonel: 0, destello: 0,
                    mmr: p.mmr || datosSala.mmr || 1000, ultimoPaquete: relojRed, tiempoPaquete: ahora
                };
                r.mesh = crearMeshAvion(r.nave, r.color, r.personalizacion);
                r.firmaAcabado = JSON.stringify([r.nave, r.color, r.personalizacion]);
                r.mesh.position.copy(r.pos);
                r.mesh.quaternion.copy(r.quat);
                mundo.grupo.add(r.mesh);
                r.vidaMax = 100;
                vestirPiloto(r);
                const e = entradaMarcador(r.nombre);
                e.equipo = equipo; e.mmr = r.mmr; e.salio = false;
                if (r.esRival) huboRivales = true;
            }
            // Reaparición tras un derribo (se ignoran paquetes atrasados del avión ya caído)
            if (r.muerto) {
                if (ahora - r.tiempoMuerto < 900) continue;
                r.muerto = false;
                r.mesh.visible = true;
                r.pos.set(p.x, p.y, p.z);
                r.quat.set(p.qx || 0, p.qy || 0, p.qz || 0, p.qw || 1).normalize();
                fijarPose(r);
            }
            r.objPos.set(p.x, p.y, p.z);
            r.objQuat.set(p.qx || 0, p.qy || 0, p.qz || 0, p.qw || 1).normalize();
            r.vel = p.vel || r.vel;
            if (typeof p.vida === 'number') r.vida = limitar(p.vida, 1, 100);
            r.ultimoPaquete = relojRed;
            r.tiempoPaquete = ahora;
            r.ping = p.ping || 0;
            if (p.mmr) r.mmr = p.mmr;
            const man = Math.round(p.angulo || 0);
            if (man !== 0 && !(r.tonel > 0) && !r.tonelEnviado) { r.tonel = DURACION_TONEL; r.dirTonel = man; }
            r.tonelEnviado = man !== 0;
            if (p.disparo || p.tipo === 'FIRE') {
                const rafaga = p.dano | 0;
                const ev = PC ? PC.decodificarEvento(rafaga) : null;
                if (ev) { mostrarPoderRemoto(r, ev); continue; }
                lanzarRafaga(r, (rafaga % 10) || r.perfil.laseres, rafaga >= 10, r.nombre, false, true, null);
            }
        }
    }

    function actualizarRemotos(dt) {
        const ahora = performance.now();
        for (const id in remotos) {
            const r = remotos[id];
            if (relojRed - r.ultimoPaquete > SEG_SIN_SENAL) {
                anadirFeed(`Se perdió la conexión con ${r.nombre}`, false);
                entradaMarcador(r.nombre).salio = true;
                eliminarPiloto(r);
                delete remotos[id];
                continue;
            }
            if (r.muerto) continue;
            // Extrapolación con su velocidad desde el último paquete + acercamiento suave
            const fwd = V.fwd.set(0, 0, -1).applyQuaternion(r.objQuat);
            const tPred = Math.min(0.25, (ahora - r.tiempoPaquete) / 1000);
            V.obj.copy(r.objPos).addScaledVector(fwd, r.vel * tPred);
            r.pos.lerp(V.obj, 1 - Math.exp(-12 * dt));
            r.quat.slerp(r.objQuat, 1 - Math.exp(-14 * dt));
            r.mesh.position.copy(r.pos);
            r.mesh.quaternion.copy(r.quat);
            // El cuaternión recibido ya incluye el giro del tonel; aquí solo cuenta la intangibilidad
            if (r.tonel > 0) r.tonel = Math.max(0, r.tonel - dt);
            efectosAvion(r, dt);
        }
    }

    // ========================================================================
    // PILOTOS IA (PRÁCTICA)
    // ========================================================================
    function crearBot(datos, indice) {
        const b = crearPiloto(Object.assign({ indice, vidaMax: 180, escudoMax: 70 }, datos));
        b.esBot = true;
        b.pensar = Math.random() * 0.3;
        b.ent = { cabeceo: 0, giro: 0, alabeo: 0, turbo: false, freno: false };
        b.error = new THREE.Vector3();
        b.punteria = cfg.dificultadIA === 'facil' ? 0.4 : cfg.dificultadIA === 'dificil' ? 0.9 : 0.65;
        b.objetivoPractica = cfg.objetivosPractica;
        const e = entradaMarcador(b.nombre);
        e.equipo = b.equipo; e.esBot = true; e.mmr = 0;
        huboRivales = true;
        return b;
    }

    function objetivosPara(b) {
        const lista = [];
        if (yo && !yo.muerto && esRivalDe(b.equipo, yo.equipo)) lista.push(yo);
        bots.forEach(o => { if (o !== b && !o.muerto && esRivalDe(b.equipo, o.equipo)) lista.push(o); });
        return lista;
    }

    function actualizarBot(b, dt) {
        if (b.muerto) {
            if(misionVuelo)return;
            b.tiempoMuerto += dt;
            if (b.tiempoMuerto >= (cfg.modalidad === 'Multijugador_2v2_Arena' ? 8 : SEG_REAPARICION) && !terminado) reaparecer(b, false);
            return;
        }
        if (b.invulnerable > 0) b.invulnerable -= dt;
        if (b.tiempoAtacante > 0) b.tiempoAtacante -= dt;
        if (b.cooldownDisparo > 0) b.cooldownDisparo -= dt;
        if(b.rolMision==='enlace'&&misionVuelo){
            const r=window.CampanaVueloCondor.rutaBlanco(misionVuelo.estado.oleada,misionVuelo.estado.tiempoBlanco);
            b.pos.set(r.x,r.y,r.z);b.vel=Math.hypot(r.vx,r.vy,r.vz);
            b.quat.setFromUnitVectors(V.tmp.set(0,0,-1),V.obj.set(r.vx,r.vy,r.vz).normalize());
            b.mesh.position.copy(b.pos);b.mesh.quaternion.copy(b.quat);efectosAvion(b,dt);return;
        }
        if (b.objetivoPractica === 'estaticos') { efectosAvion(b, dt); return; }
        const ent = b.ent;
        const fwd = V.fwd.set(0, 0, -1).applyQuaternion(b.quat);

        b.pensar -= dt;
        if (b.pensar <= 0) {
            b.pensar = 0.18 + Math.random() * 0.15;
            const objetivos = objetivosPara(b);
            let mejor = null, dMejor = Infinity;
            objetivos.forEach(o => { const d = o.pos.distanceTo(b.pos); if (d < dMejor) { dMejor = d; mejor = o; } });
            // El holograma del Salto Cuántico engaña a la IA casi siempre
            if (mejor === yo && senueloArena && esRivalDe(b.equipo, senueloArena.equipo) && Math.random() < 0.85) mejor = senueloArena;
            b.objetivo = mejor;
            b.error.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(16 * (1 - b.punteria));
        }

        // Dirección deseada: hacia el objetivo (con anticipación) o patrulla al centro
        const deseo = V.obj;
        if (b.objetivo && !b.objetivo.muerto) {
            const d = b.objetivo.pos.distanceTo(b.pos);
            const t = d / (VEL_LASER + b.vel);
            const fwdObj = V.tmp.set(0, 0, -1).applyQuaternion(b.objetivo.quat);
            deseo.copy(b.objetivo.pos).addScaledVector(fwdObj, b.objetivo.vel * t * b.punteria).add(b.error).sub(b.pos).normalize();
            ent.turbo = d > 700;
            ent.freno = d < 120 && fwd.dot(deseo) > 0.8;
            tacticaBot(b, d, fwd, deseo, ent, dt);
        } else {
            deseo.set(-b.pos.x, 420 - b.pos.y, -b.pos.z).normalize();
            ent.turbo = false; ent.freno = false;
        }
        // Esquivar columnas y asteroides que tiene delante (mira a 80, 160 y 240 m)
        const esquiva = obstaculoDelante(b.pos, fwd);
        if (esquiva) deseo.addScaledVector(esquiva, 2.2).normalize();
        // Evitar el suelo mirando hacia delante
        if (!mundo.bioma.espacio) {
            const adelante = V.tmp.copy(b.pos).addScaledVector(fwd, 260);
            const margen = Math.min(b.pos.y - alturaSuelo(b.pos.x, b.pos.z), adelante.y - alturaSuelo(adelante.x, adelante.z));
            if (margen < 150) deseo.y = Math.max(deseo.y, 0.7 + (150 - margen) / 150);
            if (b.pos.y > TECHO - 80) deseo.y = Math.min(deseo.y, -0.3);
            deseo.normalize();
        }
        // Convertir en mandos: giro (horizontal) y cabeceo (vertical)
        const rumboAct = Math.atan2(fwd.x, fwd.z), rumboDes = Math.atan2(deseo.x, deseo.z);
        let dif = rumboDes - rumboAct;
        while (dif > Math.PI) dif -= Math.PI * 2;
        while (dif < -Math.PI) dif += Math.PI * 2;
        ent.giro = limitar(-dif * 2.2, -1, 1);
        const cabAct = Math.asin(limitar(fwd.y, -1, 1)), cabDes = Math.asin(limitar(deseo.y, -1, 1));
        ent.cabeceo = limitar((cabDes - cabAct) * 2.6, -1, 1);
        ent.alabeo = 0;
        asistenciaLimites(b, ent);
        simularVuelo(b, ent, dt);

        const choque = detectarChoque(b);
        if (choque) { morirBot(b, '', choque); return; }

        // Disparar si el punto de interceptación del objetivo está cerca de la mira (misma ayuda de puntería que el jugador)
        if (b.objetivo && !b.objetivo.muerto && b.cooldownDisparo <= 0 && !['vuelo', 'estaticos', 'moviles'].includes(cfg.objetivosPractica)) {
            const d = b.objetivo.pos.distanceTo(b.pos);
            if (misiles && b.objetivo === yo && misiles.rivalPuede(b, yo)) b.cooldownDisparo = .9;
            if (d < 760) {
                const t = d / (VEL_LASER + b.vel);
                const punto = V.obj.set(0, 0, -1).applyQuaternion(b.objetivo.quat).multiplyScalar(b.objetivo.vel * t).add(b.objetivo.pos);
                const hacia = V.tmp.copy(punto).sub(b.pos).normalize();
                fwd.set(0, 0, -1).applyQuaternion(b.quat);
                if (fwd.dot(hacia) > 0.975) {
                    b.cooldownDisparo = b.perfil.cadencia * 1.8 + Math.random() * 0.15;
                    lanzarRafaga(b, b.perfil.laseres, false, b.nombre, false, false, punto.clone().add(b.error));
                    estadIA.disparos += b.perfil.laseres;
                }
            }
        }
        // Tonel evasivo al recibir daño
        if (b.tiempoAtacante > 5.6 && b.cooldownTonel <= 0 && Math.random() < 0.3) intentarTonel(b, Math.random() < .5 ? -1 : 1);
        b.mesh.position.copy(b.pos);
        b.mesh.quaternion.copy(b.quat);
        efectosAvion(b, dt);
    }

    // Decisiones de dogfight: romper tras un pase, sacudirse a quien dispara por detrás y volver.
    function tacticaBot(b, d, fwd, deseo, ent, dt) {
        b.relojTactica = (b.relojTactica || 0) - dt;
        const o = b.objetivo, haciaMi = V.cruz.copy(b.pos).sub(o.pos).normalize().dot(V.der.set(0, 0, -1).applyQuaternion(o.quat));
        if (b.relojTactica <= 0) {
            b.tactica = null;
            if (b.tiempoAtacante > 4.6 && haciaMi > .75 && d < 700) { b.tactica = 'zafar'; b.relojTactica = 1.3 + b.punteria * 1.2; b.ladoTactica = Math.random() < .5 ? -1 : 1; }
            else if (d < 95 && fwd.dot(deseo) > .5) { b.tactica = 'extender'; b.relojTactica = 1.7; b.ladoTactica = Math.random() < .5 ? -1 : 1; }
        }
        if (!b.tactica) return;
        const lado = V.cruz.set(-fwd.z, 0, fwd.x).normalize();
        if (b.tactica === 'zafar') { deseo.copy(fwd).addScaledVector(lado, b.ladoTactica * 1.5); deseo.y += Math.sin(b.relojTactica * 4) * .7; ent.turbo = b.turbo > .3; ent.freno = false; }
        else { deseo.copy(fwd).addScaledVector(lado, b.ladoTactica * .45); deseo.y += .32; ent.turbo = b.turbo > .2; ent.freno = false; }
        deseo.normalize();
    }

    // Vector para apartarse del primer obstáculo en la trayectoria (o null si está despejada)
    function obstaculoDelante(pos, fwd) {
        const p = V.der;
        for (const dist of [80, 160, 240]) {
            p.copy(pos).addScaledVector(fwd, dist);
            for (let i = 0; i < mundo.columnas.length; i++) {
                const c = mundo.columnas[i];
                const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz);
                if (d < c.r + 45 && p.y < c.tope + 40) {
                    // Rodear por el lado más cercano y, si queda poco para la cima, pasar por encima
                    const lado = d > 0.01 ? { x: dx / d, z: dz / d } : { x: 1, z: 0 };
                    return new THREE.Vector3(lado.x, c.tope - p.y < 90 ? 0.8 : 0.15, lado.z).normalize();
                }
            }
            for (let i = 0; i < mundo.asteroides.length; i++) {
                const s = mundo.asteroides[i];
                const dx = p.x - s.x, dy = p.y - s.y, dz = p.z - s.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
                if (d < s.r + 45) return new THREE.Vector3(dx, dy + 0.1, dz).normalize();
            }
        }
        return null;
    }

    // Estado visual que depende de la simulación: destello, invulnerabilidad y fuerza G.
    function efectosAvion(p, dt) {
        if (p.destello > 0) p.destello = Math.max(0, p.destello - dt);
        if (p.invulnerable > 0) p.mesh.visible = preferencias().reducirDestellos || Math.floor(p.invulnerable * 10) % 2 === 0;
        else if (!p.muerto) p.mesh.visible = true;
        if (!p.antesQuat) return;
        // Ángulo que ha girado el morro en este paso: velocidad angular x velocidad = aceleración.
        const a = V.tmp.set(0, 0, -1).applyQuaternion(p.antesQuat), b = V.obj.set(0, 0, -1).applyQuaternion(p.quat);
        const g = 1 + Math.min(12, Math.acos(limitar(a.dot(b), -1, 1)) / Math.max(dt, 1e-3) * p.vel / 21);
        p.fuerzaG += (g - p.fuerzaG) * (1 - Math.exp(-5 * dt));
    }

    function fijarPose(p) {
        if (!p.antesPos) return;
        p.antesPos.copy(p.pos); p.antesQuat.copy(p.quat); p.vistaPos.copy(p.pos); p.vistaQuat.copy(p.quat); p.fuerzaG = 1; p.ladeo = p.cabezal = 0;
        if (fx) fx.reiniciar(p.fx);
    }

    // La física avanza a 60 pasos fijos; el dibujo interpola entre los dos últimos para que
    // el vuelo sea continuo a cualquier frecuencia de pantalla.
    function dibujarPilotos(dt) {
        const alfa = limitar(acumulado / PASO, 0, 1), cam = S.camera;
        const lista = todosLosPilotosVisibles(); if (yo) lista.push(yo);
        for (const p of lista) {
            if (!p.antesPos) continue;
            if (p.antesPos.distanceToSquared(p.pos) > 3600) fijarPose(p);
            p.vistaPos.lerpVectors(p.antesPos, p.pos, alfa); p.vistaQuat.copy(p.antesQuat).slerp(p.quat, alfa);
            // Alabeo y cabeceo adicionales, solo visuales: el avión anticipa la maniobra.
            const e = p.mandos || p.ent, calma = preferencias().reducirMovimiento, k = 1 - Math.exp(-7 * dt);
            p.ladeo += ((e && !calma && !(p.tonel > 0) ? -e.giro * .34 : 0) - p.ladeo) * k; p.cabezal += ((e && !calma ? e.cabeceo * .11 : 0) - p.cabezal) * k;
            p.mesh.position.copy(p.vistaPos);
            p.mesh.quaternion.copy(p.vistaQuat).multiply(V.q.setFromAxisAngle(V.EJE_X, p.cabezal)).multiply(V.q2.setFromAxisAngle(V.EJE_Z, p.ladeo));
            const escudo = p.mesh.userData.escudo;
            if (escudo) {
                const fuerza = p === yo && poderActivo('PODER_ESCUDO') ? .34 : p.destello > 0 && p.escudo > 0 ? p.destello * 2.4 : 0;
                escudo.visible = fuerza > .01 && !(p === yo && vistaCamara === 2);
                if (escudo.material.uniforms && escudo.material.uniforms.uIntensity) escudo.material.uniforms.uIntensity.value = fuerza;
            }
            if (!fx || !p.fx) continue;
            const suelo = mundo.bioma.espacio ? -1e5 : alturaSuelo(p.vistaPos.x, p.vistaPos.z);
            fx.avion(p.fx, { pos: p.vistaPos, quat: p.mesh.quaternion, vel: p.vel, crucero: p.perfil.crucero * p.factorVel, turbo: !!p.turboActivo, freno: !!(e && e.freno), g: mundo.bioma.espacio ? 1 : p.fuerzaG,
                casco: p.vida / p.vidaMax, visible: !p.muerto && p.mesh.visible, altura: p.vistaPos.y - suelo, sobreAgua: !!mundo.bioma.agua && !mundo.bioma.agua.lava && suelo <= mundo.bioma.agua.y + .5 }, dt, cam);
        }
        for (const pr of proyectiles) pr.mesh.position.copy(pr.pos).addScaledVector(pr.vel, (alfa - 1) * PASO);
        dibujarMisiles(alfa);
    }

    // ========================================================================
    // MISILES GUIADOS, BENGALAS Y PILOTAJE AUDAZ (SOLO CONTRA LA IA)
    // ========================================================================
    const conMisiles = () => !!misiles;
    const racha = { derribos: 0, ultimo: -99, rasante: 0, avisoRasante: 0, roce: 0 };
    let misiles = null, mallasMisil = new Map(), camaraLenta = 0, enfasis = 0, relojTono = 0, vistaCamara = 0;

    function prepararMisiles() {
        racha.derribos = racha.rasante = racha.roce = camaraLenta = enfasis = 0; racha.ultimo = racha.avisoRasante = -99;
        misiles = null; mallasMisil.forEach(quitarMallaMisil); mallasMisil = new Map();
        if (!window.MisilesVueloCondor || !cfg.practica || leccionVuelo || cfg.objetivosPractica === 'vuelo') return;
        misiles = window.MisilesVueloCondor.crear({
            dificultad: cfg.dificultadIA, suelo: mundo.bioma.espacio ? () => -1e5 : alturaSuelo, evento: sucesoMisil,
            obstaculo: p => mundo.asteroides.some(a => (p.x - a.x) ** 2 + (p.y - a.y) ** 2 + (p.z - a.z) ** 2 < a.r * a.r) || mundo.columnas.some(c => p.y < c.tope && Math.hypot(p.x - c.x, p.z - c.z) < c.r)
        });
    }
    function quitarMallaMisil(m) { if (m.parent) m.parent.remove(m); if (S.liberarRecursosTemporales) S.liberarRecursosTemporales(m); }

    function sucesoMisil(tipo, d = {}) {
        if (tipo === 'bloqueo') S.sonar('bloqueo');
        else if (tipo === 'sin_bloqueo') { if (tiempoPartida - racha.avisoRasante > .8) { avisar('Sin bloqueo: mantén al rival dentro del círculo', 'info', 1.4); racha.avisoRasante = tiempoPartida; S.sonar('bloqueado'); } }
        else if (tipo === 'sin_municion') avisar(`Sin misiles · recarga en ${d.espera} s`, 'info', 1.4);
        else if (tipo === 'sin_bengalas') avisar('Sin bengalas: rompe con un tonel', 'aviso', 1.4);
        else if (tipo === 'bengalas') S.sonar('bengalas');
        else if (tipo === 'lanzado') {
            const m = S.crearMallaMisil(d.hostil ? 0xff5030 : 0xffb060); m.scale.setScalar(d.hostil ? 4 : 3.4); mundo.grupo.add(m); mallasMisil.set(d.misil, m);
            if (d.hostil) { avisar(`¡Misil! ${etiquetaVuelo('bengalas')}: bengalas · ${etiquetaVuelo('tonel')}: tonel al tenerlo cerca`, 'peligro', 2.6); S.sonar('misil_lejano'); }
            else { S.sonar('misil_lanzar'); trauma = Math.min(1, trauma + .16); evento('misil', 'lanzado'); }
        } else if (tipo === 'evadido') {
            metricas.evasionesExitosas++; evento('evasion', 'misil'); S.sonar('evasion');
            avisar(d.modo === 'bengalas' ? 'Misil engañado' : d.modo === 'relieve' ? '¡Usaste el relieve! Misil destruido' : '¡Misil evadido!', 'exito', 1.6); sumarAudacia(12);
        } else if (tipo === 'fin') {
            const malla = mallasMisil.get(d.misil); if (malla) quitarMallaMisil(malla); mallasMisil.delete(d.misil);
            const p = V.cruz.copy(d.misil.pos).clone();
            explosion(p, 0xff8a3a, null, d.motivo === 'impacto' ? .62 : .38);
            if (d.motivo !== 'impacto') return;
            if (d.misil.hostil) recibirDano(d.dano, d.misil.dueno.nombre, 'misil');
            else { const o = d.misil.objetivo; marcarImpacto(o, d.dano); danarPiloto(o, Math.round(d.dano * factorDano(yo)), cfg.nombreLocal); }
        }
    }

    function dibujarMisiles(alfa) {
        if (!misiles) return;
        for (const m of misiles.misiles) {
            const malla = mallasMisil.get(m); if (!malla) continue;
            malla.position.set(m.prev.x + (m.pos.x - m.prev.x) * alfa, m.prev.y + (m.pos.y - m.prev.y) * alfa, m.prev.z + (m.pos.z - m.prev.z) * alfa);
            malla.lookAt(V.tmp.copy(malla.position).sub(m.vel));
        }
    }

    function actualizarMisiles(dt, ent) {
        if (!misiles) return;
        misiles.apuntar(dt, yo, objetivoFijado ? objetivoFijado.p : null);
        if (!yo.muerto && ent.misil && !ent.misilAntes) misiles.lanzar(yo);
        if (!yo.muerto && ent.bengalas && !ent.bengalasAntes) misiles.soltarBengalas(yo);
        misiles.actualizar(dt, yo);
        if (fx) {
            for (const m of misiles.misiles) if (m.t > .2) { fx.estelaMisil(m.pos, m.vel, m.hostil); fx.estelaMisil(V.tmp.set((m.pos.x + m.prev.x) / 2, (m.pos.y + m.prev.y) / 2, (m.pos.z + m.prev.z) / 2), m.vel, m.hostil); }
            for (const s of misiles.senuelos) if (s.t >= 0) fx.bengala(s, { x: s.vx, y: s.vy, z: s.vz });
        }
        // Tono de alerta que se acelera con la cercanía; tono de búsqueda mientras se completa el bloqueo.
        const t = misiles.telemetria(yo); relojTono -= dt;
        if (relojTono <= 0 && !yo.muerto) {
            if (t.amenaza) { S.sonar('alerta_misil'); relojTono = limitar(t.distancia / 900, .11, .5); }
            else if (t.bloqueo > 0 && !t.bloqueado) { S.sonar('buscando'); relojTono = .24; }
        }
    }

    function sumarAudacia(n) { yo.cargaPoder = Math.min(100, (yo.cargaPoder || 0) + n * (yo.perfil.factorCarga || 1)); }

    // Volar bajo, rozar disparos y encadenar derribos cargan el superpoder.
    function actualizarAudacia(dt) {
        if (!cfg.practica || !yo || yo.muerto || leccionVuelo) return;
        racha.roce = Math.max(0, racha.roce - dt);
        if (!mundo.bioma.espacio) {
            const altura = yo.pos.y - alturaSuelo(yo.pos.x, yo.pos.z);
            if (altura < 32 && yo.vel > yo.perfil.crucero * yo.factorVel * .9) {
                racha.rasante += dt; sumarAudacia(dt * 6);
                if (racha.rasante > 1.5 && tiempoPartida - racha.avisoRasante > 9) { racha.avisoRasante = tiempoPartida; avisar('Vuelo rasante · el poder carga más rápido', 'exito', 1.6); S.sonar('evasion'); }
            } else racha.rasante = 0;
        }
        if (racha.roce > 0) return;
        for (const pr of proyectiles) {
            if (pr.propio || pr.visual || !esRivalDe(pr.equipo, yo.equipo, pr.dueno)) continue;
            const d = distSegmento(pr.prev, pr.pos, yo.pos);
            if (d > RADIO_IMPACTO && d < 17) { racha.roce = .8; sumarAudacia(3); S.sonar('roce'); break; }
        }
    }

    const NOMBRES_RACHA = ['', '', 'Doble derribo', 'Triple derribo', 'Racha imparable', 'As del altiplano'];
    function celebrarDerribo(b) {
        racha.derribos = tiempoPartida - racha.ultimo < 25 ? racha.derribos + 1 : 1; racha.ultimo = tiempoPartida;
        const titulo = NOMBRES_RACHA[Math.min(racha.derribos, NOMBRES_RACHA.length - 1)];
        S.sonar('derribo'); avisar(titulo ? `${titulo} · ${b.nombre}` : `¡Derribaste a ${b.nombre}!`, 'exito', 2);
        const el = dom['arena-reticula']; if (el) { el.classList.remove('derribo'); void el.offsetWidth; el.classList.add('derribo'); }
        if (!cfg.practica) return;
        sumarAudacia(10 + racha.derribos * 4);
        // Énfasis breve al derribar cerca o al último rival: la partida sigue respondiendo a los mandos.
        const cerca = b.pos.distanceTo(yo.pos) < 420, ultimo = !bots.some(o => o !== b && !o.muerto);
        if (!preferencias().reducirMovimiento && (cerca || ultimo)) camaraLenta = ultimo ? .75 : .42;
        enfasis = 1;
    }

    // Suaviza el teclado como una palanca: respuesta inmediata, sin saltos entre -1 y 1.
    const palanca = { cabeceo: 0, giro: 0, alabeo: 0, misil: false, bengalas: false };
    function suavizarEntrada(ent, dt) {
        for (const eje of ['cabeceo', 'giro']) {
            const v = palanca[eje], o = ent[eje], ritmo = (o === 0 ? 10 : Math.sign(o) !== Math.sign(v) && v !== 0 ? 15 : 7.5) * dt;
            palanca[eje] = Math.abs(o - v) <= ritmo ? o : v + Math.sign(o - v) * ritmo; ent[eje] = palanca[eje];
        }
        ent.misilAntes = palanca.misil; ent.bengalasAntes = palanca.bengalas; palanca.misil = !!ent.misil; palanca.bengalas = !!ent.bengalas;
        return ent;
    }

    // ========================================================================
    // ENTRADA DEL JUGADOR
    // ========================================================================
    function leerEntrada(ignorarEstado=false) {
        const ent = { cabeceo: 0, giro: 0, alabeo: 0, turbo: false, freno: false, disparo: false };
        if (!ignorarEstado && (menuAbierto || terminado || !yo || yo.muerto)) return ent;
        const inv = preferencias().invertirCabeceo ? -1 : 1;
        if (E) {
            ent.cabeceo = ((E.accion('abajo') ? 1 : 0) - (E.accion('arriba') ? 1 : 0)) * inv;
            ent.giro = (E.accion('derecha') ? 1 : 0) - (E.accion('izquierda') ? 1 : 0);
            ent.alabeo = (E.accion('alabeoDer') ? 1 : 0) - (E.accion('alabeoIzq') ? 1 : 0);
            ent.turbo = E.accion('turbo'); ent.freno = E.accion('frenar');
            ent.disparo = E.accion('disparar') || S.raton().disparando;
            ent.misil = E.accion('misil'); ent.bengalas = E.accion('bengalas');
            const x = E.eje('horizontal'), y = E.eje('vertical');
            if (x) ent.giro = x;
            if (y) ent.cabeceo = y * inv;
            if (S.usarRaton()) {
                // El servicio del motor ya entrega el ratón normalizado por EntradaJuego.
                const r = S.raton();
                ent.giro = r.x; ent.cabeceo = r.y * inv;
            }
        } else {
            const t = S.teclas;
            ent.cabeceo = ((t.KeyS ? 1 : 0) - (t.KeyW ? 1 : 0)) * inv;
            ent.giro = (t.KeyD ? 1 : 0) - (t.KeyA ? 1 : 0);
            ent.disparo = !!t.Space || S.raton().disparando;
        }
        return ent;
    }

    function leerGamepadCrudo() {
        if (!navigator.getGamepads) return null;
        const lista = navigator.getGamepads();
        for (let i = 0; i < lista.length; i++) {
            const gp = lista[i];
            if (!gp || !gp.connected) continue;
            const b = (k) => !!(gp.buttons[k] && (gp.buttons[k].pressed || gp.buttons[k].value > 0.4));
            return { turbo: b(3), freno: b(6), tabla: b(8) };
        }
        return null;
    }

    function intentarTonel(p,direccion) {
        if(!fisicaCompartida)fisicaCompartida=window.VueloCondor.crear(THREE,PIL);
        return fisicaCompartida.tonel(p,direccion);
    }

    function tonelLocal() {
        if(control){control.accion('tonel',true);return;}
        if (!yo || yo.muerto || menuAbierto || terminado || yo.tonel > 0 || yo.cooldownTonel > 0) return;
        const ent=leerEntrada();
        if(!intentarTonel(yo,Math.sign(ent.alabeo)||Math.sign(ent.giro)||1)) {
            if(tiempoPartida-ultimoAvisoEnergia>1.5){avisar('Tonel: necesitas 24 % de energía', 'info',1.5);ultimoAvisoEnergia=tiempoPartida;}
            return;
        }
        S.sonar('maniobra');
    }

    // Superpoderes adaptados al combate entre pilotos
    function activarSuperpoder() {
        if(control){control.accion('poder',true);return;}
        if (!yo || yo.muerto || menuAbierto || terminado || (yo.cargaPoder || 0) < 100) return;
        const id = cfg.poder || 'PODER_EMP';
        if (PC && PC.esCargable(id)) { iniciarCargaArena(id); return; }
        yo.cargaPoder = 0;
        metricas.poderesUsados++; evento('poder', id);
        trauma = Math.min(1, trauma + 0.4);
        if (id === 'PODER_ESCUDO') {
            yo.poder = { id, tiempo: 5 };
            S.sonar('poder_escudo');
            avisar('Escudo invencible · 5 s', 'exito', 1.8);
        } else if (id === 'PODER_OVERDRIVE') {
            yo.poder = { id, tiempo: 6 };
            S.sonar('poder_overdrive');
            avisar('Fuego triple · 6 s', 'exito', 1.8);
        } else {
            // Onda (EMP) o Explosión Solar: daño en área a los rivales cercanos
            const solar = id === 'PODER_TERMOBARICO';
            const radio = solar ? 320 : 240, dano = solar ? 60 : 28;
            S.sonar(solar ? 'poder_solar' : 'poder_emp');
            onda(yo.pos, solar ? 0xffb800 : 0x00e5ff, radio);
            for (const idR in remotos) {
                const r = remotos[idR];
                if (!r.muerto && r.esRival && r.pos.distanceTo(yo.pos) < radio) { enviarRed('impactoRed', { objetivo: r.nombre, dano }); marcarImpacto(r, dano); }
            }
            bots.forEach(b => { if (!b.muerto && esRivalDe(b.equipo, yo.equipo) && b.pos.distanceTo(yo.pos) < radio) { marcarImpacto(b, dano); danarPiloto(b, dano, cfg.nombreLocal); } });
            // La onda también desintegra los disparos de la IA cercanos
            for (let i = proyectiles.length - 1; i >= 0; i--) {
                const pr = proyectiles[i];
                if (!pr.propio && pr.pos.distanceTo(yo.pos) < radio) { liberarProyectil(pr); proyectiles.splice(i, 1); }
            }
            avisar(solar ? '¡Explosión Solar!' : '¡Onda Paralizante!', 'exito', 1.6);
        }
    }

    function onda(pos, color, radio) {
        if (!fx) return;
        const c = new THREE.Color(color), t = [c.r * c.r * 3 + .15, c.g * c.g * 3 + .15, c.b * c.b * 3 + .15];
        fx.onda(pos, radio, .65, t); if (!preferencias().reducirDestellos) fx.emitir(fx.BRILLO, pos.x, pos.y, pos.z, 0, 0, 0, .35, radio * .3, radio * .55, ...t, .7);
        for (let i = 0; i < 70; i++) { const a = i / 70 * Math.PI * 2, v = radio * 1.5; fx.emitir(fx.CHISPA, pos.x, pos.y, pos.z, Math.cos(a) * v, (Math.random() - .5) * 60, Math.sin(a) * v, .7, 1.3, .1, ...t.map(x => x * 1.6), 1, 1.1, 0); }
        trauma = Math.min(1, trauma + .3);
    }

    // ========================================================================
    // v5.3 · PODERES CARGABLES EN EL MUNDO 3D
    // Mantén R (o clic derecho) con el medidor lleno para cargar; suelta para lanzar.
    // Daño: lo calcula quien lanza (HIT), igual que los láseres. Los efectos que mueven
    // (atracción de la Singularidad) los aplica cada equipo a su propio avión.
    // ========================================================================
    const PC = window.PoderesCargables;
    let cargaArena = null;
    let efectosArena = [];
    let senueloArena = null;
    let eventoPendiente = 0;          // código de poder para el próximo paquete de red
    let auraDorada = 0;               // segundos con daño +30 % (Cóndor Dorado)
    let cargasMaximas = 0;
    let poderesRemotosVistos = [];
    let impactosPoder = [];    // diagnóstico: poderes de otros pilotos recibidos por red

    const factorDano = (p) => ((p && p.perfil && p.perfil.factorDano) || 1) * (p === yo && auraDorada > 0 ? 1.3 : 1);

    function rivalesDe(dueno) {
        // Pilotos a los que puede dañar el poder lanzado por "dueno" (yo o un bot)
        const lista = [];
        if (dueno === yo) {
            for (const id in remotos) { const r = remotos[id]; if (!r.muerto && r.esRival) lista.push(r); }
            bots.forEach(b => { if (!b.muerto && esRivalDe(b.equipo, yo.equipo)) lista.push(b); });
        }
        return lista;
    }

    function factoresVariante() {
        return cfg.variantePoder === 'rapido' ? { carga: 0.65, dano: 0.75 } : cfg.variantePoder === 'potente' ? { carga: 1.3, dano: 1.35 } : { carga: 1, dano: 1 };
    }

    function danarConPoder(objetivo, dano) {
        dano = Math.max(1, Math.round(dano * factoresVariante().dano));
        if (impactosPoder.length < 200) impactosPoder.push(objetivo.nombre + ':' + dano);
        if (objetivo.esBot) { marcarImpacto(objetivo, dano); danarPiloto(objetivo, dano, cfg.nombreLocal); }
        else { enviarRed('impactoRed', { objetivo: objetivo.nombre, dano }); marcarImpacto(objetivo, dano); }
    }

    function materialBrillo(color, opacidad) {
        return new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opacidad, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    }

    function iniciarCargaArena(id) {
        if (cargaArena || !yo || yo.muerto || menuAbierto || terminado || (yo.cargaPoder || 0) < 100) return;
        cargaArena = PC.crearCarga(id);
        // La definición del catálogo es compartida por ambos motores: solo cambia esta carga.
        cargaArena.def = { ...cargaArena.def, segCarga: cargaArena.def.segCarga * factoresVariante().carga };
    }

    function soltarCargaArena() {
        if (!cargaArena) return;
        const c = cargaArena;
        cargaArena = null;
        PC.ocultarCarga();
        if (!yo || yo.muerto || terminado || (yo.cargaPoder || 0) < 100) return;
        if (c.nivel >= 1) cargasMaximas++;
        lanzarPoderArena(c.id, PC.nivelFinal(c));
    }

    function lanzarPoderArena(id, nivel) {
        metricas.poderesUsados++; evento('poder', id);
        yo.cargaPoder = 0;
        trauma = Math.min(1, trauma + 0.3 + nivel * 0.3);
        const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(yo.quat);
        if (id === 'PODER_LANZA') lanzaArena(yo, nivel, fwd, true);
        else if (id === 'PODER_SINGULARIDAD') singularidadArena(yo, nivel, fwd, true);
        else if (id === 'PODER_ENJAMBRE') enjambreArena(yo, nivel, true);
        else if (id === 'PODER_SALTO') saltoArena(nivel, fwd);
        eventoPendiente = PC.codificarEvento(id, nivel);
    }

    // --- Lanza de Plasma -------------------------------------------------------------------
    function lanzaArena(dueno, nivel, fwd, propio) {
        const color = PC.definicion('PODER_LANZA').color;
        let dir = fwd.clone();
        if (propio && objetivoFijado && objetivoFijado.angulo < 0.15) dir = objetivoFijado.punto.clone().sub(dueno.pos).normalize();
        const origen = dueno.pos.clone().addScaledVector(dir, 9);
        // El rayo se corta al tocar el relieve
        let largo = 1800;
        if (!mundo.bioma.espacio) {
            for (let d = 40; d <= 1800; d += 40) {
                V.tmp.copy(origen).addScaledVector(dir, d);
                if (V.tmp.y < alturaSuelo(V.tmp.x, V.tmp.z)) { largo = d; break; }
            }
        }
        const fin = origen.clone().addScaledVector(dir, largo);
        const grosor = 4 + 10 * nivel;
        const g = new THREE.Group();
        const nucleo = new THREE.Mesh(new THREE.CylinderGeometry(grosor * 0.3, grosor * 0.3, largo, 10, 1, true), materialBrillo(0xffffff, 0.95));
        const halo = new THREE.Mesh(new THREE.CylinderGeometry(grosor, grosor * 0.7, largo, 14, 1, true), materialBrillo(color, 0.5));
        g.add(nucleo); g.add(halo);
        g.position.copy(origen).add(fin).multiplyScalar(0.5);
        g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        mundo.grupo.add(g);
        efectosArena.push({ tipo: 'rayo', t: 0, dur: 0.45 + nivel * 0.4, g, nucleo, halo });
        S.sonarEspecial('lanza', nivel);
        chispas(fin, color, 14, 6);
        for (let i = 0; i < 24; i++) {
            const p = V.tmp.copy(origen).addScaledVector(dir, Math.random() * largo);
            S.emitirParticula(false, p.x, p.y, p.z, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30, 0.5, 3 + nivel * 4, 0.3, color, 0.9, 1.5, 0);
        }
        if (!propio) return;
        const radio = RADIO_IMPACTO + grosor;
        const dano = (35 + 95 * nivel) * factorDano(dueno);
        let alcanzados = 0;
        rivalesDe(dueno).forEach(o => {
            if (o.tonel > 0) return;
            if (distSegmento(origen, fin, o.pos) < radio) { danarConPoder(o, dano); chispas(o.pos, color, 10, 4); alcanzados++; }
        });
        if (alcanzados >= 2) avisar(`¡Lanza de Plasma! ${alcanzados} pilotos atravesados`, 'exito', 2);
    }

    // --- Singularidad --------------------------------------------------------------------------
    function singularidadArena(dueno, nivel, fwd, propio) {
        const color = PC.definicion('PODER_SINGULARIDAD').color;
        const centro = dueno.pos.clone().addScaledVector(fwd, 180 + 220 * nivel);
        if (!mundo.bioma.espacio) centro.y = Math.max(centro.y, alturaSuelo(centro.x, centro.z) + 60);
        const radio = 150 + 130 * nivel;
        const g = new THREE.Group();
        const nucleo = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: 0x000000, fog: false }));
        const disco = new THREE.Mesh(new THREE.RingGeometry(1.3, 3.2, 64), materialBrillo(color, 0.8));
        const disco2 = new THREE.Mesh(new THREE.RingGeometry(3.0, 4.4, 64), materialBrillo(0xff80ab, 0.35));
        disco.material.side = THREE.DoubleSide; disco2.material.side = THREE.DoubleSide;
        const brillo = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), materialBrillo(color, 0.18));
        g.add(nucleo); g.add(disco); g.add(disco2); g.add(brillo);
        g.position.copy(centro);
        mundo.grupo.add(g);
        efectosArena.push({ tipo: 'singularidad', t: 0, dur: 3.5 + nivel, g, nucleo, disco, disco2, brillo, centro, radio, nivel, propio, dueno, tick: 0.2 });
        S.sonarEspecial('singularidad', nivel);
        if (propio) avisar('Singularidad abierta', 'exito', 1.6);
        else if (dueno && dueno.esRival) avisar(`¡${dueno.nombre} abrió una singularidad! Aléjate`, 'peligro', 2.2);
    }

    // --- Enjambre Cóndor -----------------------------------------------------------------------
    function enjambreArena(dueno, nivel, propio) {
        const n = PC.misilesPorCarga(nivel);
        const color = PC.definicion('PODER_ENJAMBRE').color;
        const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(dueno.quat);
        const der = new THREE.Vector3(1, 0, 0).applyQuaternion(dueno.quat);
        const arr = new THREE.Vector3(0, 1, 0).applyQuaternion(dueno.quat);
        // Objetivos: rivales delante primero, luego por distancia
        let candidatos;
        if (propio) candidatos = rivalesDe(dueno);
        else candidatos = (yo && !yo.muerto && dueno.esRival) ? [yo] : [];
        candidatos = candidatos.filter(o => o.pos.distanceTo(dueno.pos) < 1800)
            .sort((a, b) => (a.pos.distanceTo(dueno.pos) * (1.5 - fwd.dot(V.tmp.copy(a.pos).sub(dueno.pos).normalize()))) -
                (b.pos.distanceTo(dueno.pos) * (1.5 - fwd.dot(V.tmp.copy(b.pos).sub(dueno.pos).normalize()))));
        for (let i = 0; i < n; i++) {
            const lado = i % 2 === 0 ? -1 : 1;
            const mesh = S.crearMallaMisil(color);
            mesh.scale.setScalar(5);
            mundo.grupo.add(mesh);
            const pos = dueno.pos.clone().addScaledVector(der, lado * 6).addScaledVector(arr, -2);
            const vel = fwd.clone().multiplyScalar(dueno.vel + 20).addScaledVector(der, lado * (40 + Math.floor(i / 2) * 18)).addScaledVector(arr, (Math.random() - 0.3) * 30);
            efectosArena.push({
                tipo: 'misil', t: -i * 0.07, dur: 5, mesh, pos, vel, propio, dueno,
                objetivo: candidatos.length ? candidatos[i % candidatos.length] : null,
                dano: 22 * factorDano(dueno)
            });
        }
        S.sonarEspecial('misil', nivel);
        if (propio) avisar(`Enjambre: ${n} misiles en vuelo`, 'exito', 1.5);
        else if (dueno.esRival && candidatos.length) avisar('¡Misiles en camino! Haz un tonel (F)', 'peligro', 2.4);
    }

    // --- Salto Cuántico ------------------------------------------------------------------------
    function crearHolograma(piloto, color) {
        const holo = S.crearModelo(piloto.nave, color, piloto.personalizacion);
        const anteriores = new Set();
        holo.traverse(o => {
            if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
                if (m.userData && m.userData.temporalCondor) anteriores.add(m);
            });
        });
        anteriores.forEach(m => m.dispose());
        holo.traverse(o => { if (o.isMesh) o.material = materialBrillo(color, 0.3); if (o.name === 'burbujaEscudo') o.visible = false; });
        holo.scale.setScalar(ESCALA_AVION);
        holo.position.copy(piloto.pos);
        holo.quaternion.copy(piloto.quat);
        mundo.grupo.add(holo);
        return holo;
    }

    function saltoArena(nivel, fwd) {
        const color = PC.definicion('PODER_SALTO').color;
        const origen = yo.pos.clone();
        let dist = 150 + 370 * nivel;
        // No atravesar el relieve ni las columnas: se queda antes del obstáculo
        for (let d = 30; d <= dist; d += 30) {
            V.tmp.copy(origen).addScaledVector(fwd, d);
            const choca = (!mundo.bioma.espacio && V.tmp.y < alturaSuelo(V.tmp.x, V.tmp.z) + 30) ||
                mundo.columnas.some(c => V.tmp.y < c.tope && Math.hypot(V.tmp.x - c.x, V.tmp.z - c.z) < c.r + 25) ||
                mundo.asteroides.some(a => V.tmp.distanceTo(V.der.set(a.x, a.y, a.z)) < a.r + 30);
            if (choca) { dist = Math.max(0, d - 60); break; }
        }
        const destino = origen.clone().addScaledVector(fwd, dist);
        destino.y = Math.min(destino.y, TECHO);
        // Holograma que sigue volando recto: la IA lo persigue y los rivales lo ven
        const holo = crearHolograma(yo, color);
        senueloArena = { pos: origen.clone(), quat: yo.quat.clone(), vel: yo.vel, muerto: false, esSenuelo: true, nombre: cfg.nombreLocal, mesh: holo, t: 0, dur: 3 + 3 * nivel, equipo: yo.equipo };
        efectosArena.push({ tipo: 'senuelo', ref: senueloArena });
        for (let i = 0; i < 40; i++) {
            const v = V.tmp.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(40 + Math.random() * 40);
            S.emitirParticula(false, origen.x, origen.y, origen.z, v.x, v.y, v.z, 0.5, 4, 0.4, color, 0.9, 1.2, 0);
            S.emitirParticula(false, destino.x, destino.y, destino.z, -v.x, -v.y, -v.z, 0.5, 4, 0.4, 0xffffff, 0.9, 1.2, 0);
        }
        for (let k = 1; k <= 8; k++) {
            const p = V.tmp.copy(origen).lerp(destino, k / 9);
            S.emitirParticula(false, p.x, p.y, p.z, 0, 0, 0, 0.45, 9, 2, color, 0.6, 0, 0);
        }
        const delta = destino.clone().sub(origen);
        yo.pos.copy(destino);
        V.camPos.add(delta); // la cámara salta con el avión (sin barrido mareante)
        yo.invulnerable = Math.max(yo.invulnerable, 1.0);
        fijarPose(yo);
        S.sonarEspecial('salto', nivel);
    }

    // --- Efectos que lanza un piloto remoto (llegan por red como código en la ráfaga) ----------
    function mostrarPoderRemoto(r, ev) {
        poderesRemotosVistos.push(r.nombre + ':' + ev.id);
        const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(r.quat);
        if (ev.id === 'PODER_LANZA') lanzaArena(r, ev.nivel, fwd, false);
        else if (ev.id === 'PODER_SINGULARIDAD') singularidadArena(r, ev.nivel, fwd, false);
        else if (ev.id === 'PODER_ENJAMBRE') enjambreArena(r, ev.nivel, false);
        else if (ev.id === 'PODER_SALTO') {
            const holo = crearHolograma(r, PC.definicion('PODER_SALTO').color);
            efectosArena.push({ tipo: 'senuelo', ref: { pos: r.pos.clone(), quat: r.quat.clone(), vel: r.vel, mesh: holo, t: 0, dur: 3 + 3 * ev.nivel, remoto: true } });
            S.sonarEspecial('salto', ev.nivel);
        } else if (ev.id === 'RAREZA_CAPTURA') {
            if (condor && !condor.capturado) {
                condor.capturado = true;
                if (condor.mesh) explosionDorada(condor.mesh.position);
                anadirFeed(`${r.nombre} atrapó el Cóndor Dorado`, false);
                avisar(`${r.nombre} atrapó el Cóndor Dorado`, 'info', 2.4);
            }
        }
    }

    function actualizarPoderesArena(dt, elapsed) {
        if (auraDorada > 0) {
            auraDorada = Math.max(0, auraDorada - dt);
            if (yo && !yo.muerto && Math.random() < 0.6) S.emitirParticula(false, yo.pos.x, yo.pos.y, yo.pos.z, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, 0.6, 2.2, 0.2, 0xffd54f, 0.9, 1, 0);
        }
        // Carga en curso
        if (cargaArena) {
            if (!yo || yo.muerto || menuAbierto || terminado) { cargaArena = null; PC.ocultarCarga(); }
            else {
                const sobre = PC.avanzarCarga(cargaArena, dt, S.sonarEspecial);
                PC.mostrarCarga(cargaArena);
                const fwd = V.fwd.set(0, 0, -1).applyQuaternion(yo.quat);
                const morro = V.obj.copy(yo.pos).addScaledVector(fwd, 10);
                const c = cargaArena.def.color;
                for (let k = 0; k < 2; k++) {
                    const v = V.tmp.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(14 - cargaArena.nivel * 6);
                    S.emitirParticula(false, morro.x + v.x, morro.y + v.y, morro.z + v.z, -v.x * 3 + fwd.x * yo.vel, -v.y * 3 + fwd.y * yo.vel, -v.z * 3 + fwd.z * yo.vel, 0.25, 1 + cargaArena.nivel * 1.6, 0.2, c, 0.9, 0, 0);
                }
                if (sobre) soltarCargaArena();
            }
        }
        // Rasgo de la Valkiria (y de los bots que la usen): escudo regenerativo
        [yo].concat(bots).forEach(p => {
            if (!p || p.muerto) return;
            p.tiempoSinDano = (p.tiempoSinDano || 0) + dt;
            const regen = p.perfil.regenEscudo;
            if (regen && p.tiempoSinDano > 3 && p.escudo < p.escudoMax) p.escudo = Math.min(p.escudoMax, p.escudo + regen * 1.6 * dt);
        });

        for (let i = efectosArena.length - 1; i >= 0; i--) {
            const e = efectosArena[i];
            let fin = false;
            if (e.tipo === 'rayo') {
                e.t += dt;
                const k = Math.max(0, 1 - e.t / e.dur);
                e.halo.material.opacity = 0.5 * k;
                e.nucleo.material.opacity = 0.95 * k;
                const s = 0.5 + 0.5 * k + (preferencias().reducirDestellos ? 0 : Math.sin(elapsed * 70) * 0.05);
                e.g.scale.set(s, 1, s);
                fin = e.t >= e.dur;
            } else if (e.tipo === 'singularidad') {
                e.t += dt;
                const ap = Math.min(1, e.t / 0.4);
                const tam = (22 + 18 * e.nivel) * ap;
                e.nucleo.scale.setScalar(tam);
                e.brillo.scale.setScalar(tam * (2.4 + Math.sin(elapsed * 7) * 0.15));
                e.disco.scale.setScalar(tam * 1.15);
                e.disco2.scale.setScalar(tam * 1.2);
                // El disco de acreción mira a la cámara con una inclinación fija (siempre se ve "de canto")
                e.disco.lookAt(S.camera.position); e.disco.rotateX(1.1); e.disco.rotateZ(elapsed * 2.2);
                e.disco2.lookAt(S.camera.position); e.disco2.rotateX(1.1); e.disco2.rotateZ(-elapsed * 1.4);
                if (Math.random() < 0.95) {
                    const v = V.tmp.set(Math.random() - 0.5, (Math.random() - 0.5) * 0.4, Math.random() - 0.5).normalize();
                    const r = e.radio * (0.6 + Math.random() * 0.5);
                    const p = V.obj.copy(e.centro).addScaledVector(v, r);
                    const tang = V.der.set(-v.z, 0, v.x).multiplyScalar(r * 0.9);
                    S.emitirParticula(false, p.x, p.y, p.z, -v.x * r * 1.4 + tang.x, -v.y * r * 1.4, -v.z * r * 1.4 + tang.z, 0.6, 3.5, 0.3, Math.random() < 0.5 ? 0xb388ff : 0xff80ab, 0.85, 0, 0);
                }
                // Atracción: los rivales del dueño son arrastrados hacia el centro
                const alcance = e.radio * 1.6;
                const tirar = (p, fuerzaMax) => {
                    if (!p || p.muerto) return;
                    const d = V.tmp.copy(e.centro).sub(p.pos);
                    const dist = d.length();
                    if (dist > alcance || dist < 5) return;
                    const f = fuerzaMax * (1 - dist / alcance) + 12;
                    p.pos.addScaledVector(d.divideScalar(dist), f * dt);
                };
                if (e.propio) bots.forEach(b => { if (esRivalDe(b.equipo, yo.equipo)) tirar(b, 95); });
                else if (e.dueno && e.dueno.esRival && yo && !yo.muerto && !(yo.tonel > 0)) tirar(yo, 85);
                // Daño periódico (cada 0,5 s) y desintegración de disparos
                for (let j = proyectiles.length - 1; j >= 0; j--) {
                    const pr = proyectiles[j];
                    if (pr.pos.distanceTo(e.centro) < e.radio * 0.5) { liberarProyectil(pr); proyectiles.splice(j, 1); }
                }
                e.tick -= dt;
                if (e.propio && e.tick <= 0) {
                    e.tick = 0.5;
                    const danoTick = (8 + 6 * e.nivel) * factorDano(yo);
                    rivalesDe(yo).forEach(o => { if (o.pos.distanceTo(e.centro) < e.radio) danarConPoder(o, danoTick); });
                }
                if (e.t >= e.dur) {
                    fin = true;
                    S.sonarEspecial('implosion', e.nivel);
                    onda(e.centro, 0xb388ff, e.radio);
                    explosion(e.centro, 0xb388ff);
                    if (e.propio) {
                        const danoFinal = (40 + 50 * e.nivel) * factorDano(yo);
                        rivalesDe(yo).forEach(o => { if (o.pos.distanceTo(e.centro) < e.radio * 1.1) danarConPoder(o, danoFinal); });
                    }
                    if (yo && yo.pos.distanceTo(e.centro) < e.radio * 2) trauma = Math.min(1, trauma + 0.5);
                }
            } else if (e.tipo === 'misil') {
                e.t += dt;
                if (e.t < 0) { e.mesh.visible = false; e.pos.copy(e.dueno.pos); continue; }
                e.mesh.visible = true;
                if (e.propio && (!e.objetivo || e.objetivo.muerto)) {
                    let mejor = null, md = 1600;
                    rivalesDe(yo).forEach(o => { const d = o.pos.distanceTo(e.pos); if (d < md) { md = d; mejor = o; } });
                    e.objetivo = mejor;
                }
                const vmax = 330;
                const vel = e.vel.length();
                if (e.objetivo && !e.objetivo.muerto && e.t > 0.25) {
                    const deseado = V.tmp.copy(e.objetivo.pos).sub(e.pos).normalize();
                    const actual = V.obj.copy(e.vel).normalize();
                    const ang = Math.acos(limitar(actual.dot(deseado), -1, 1));
                    const giro = Math.min(1, (2.8 * dt) / Math.max(0.001, ang));
                    actual.lerp(deseado, giro).normalize();
                    e.vel.copy(actual).multiplyScalar(Math.min(vmax, vel + 260 * dt));
                } else e.vel.multiplyScalar(Math.min(vmax, vel + 200 * dt) / Math.max(1, vel));
                if (!e.prev) e.prev = new THREE.Vector3();
                e.prev.copy(e.pos);
                e.pos.addScaledVector(e.vel, dt);
                e.mesh.position.copy(e.pos);
                e.mesh.lookAt(V.tmp.copy(e.pos).sub(e.vel)); // el morro del modelo apunta a -Z
                if (Math.random() < 0.9) S.emitirParticula(true, e.pos.x, e.pos.y, e.pos.z, 0, 2, 0, 0.8, 2, 6, 0xc8ccd4, 0.4, 1, 0);
                const obj = e.objetivo;
                // Segmento recorrido en el fotograma (a 330 m/s no se "salta" el objetivo con pocos FPS)
                if (obj && !obj.muerto && distSegmento(e.prev, e.pos, obj.pos) < RADIO_IMPACTO + 5) {
                    if (e.propio) { if (!(obj.tonel > 0)) danarConPoder(obj, e.dano); }
                    chispas(e.pos, 0xffab40, 12, 4);
                    S.sonar('impacto');
                    fin = true;
                }
                if (!mundo.bioma.espacio && e.pos.y < alturaSuelo(e.pos.x, e.pos.z)) { chispas(e.pos, 0xffab40, 8, 3); fin = true; }
                if (e.t > e.dur) fin = true;
            } else if (e.tipo === 'senuelo') {
                const s = e.ref;
                s.t += dt;
                s.pos.addScaledVector(V.fwd.set(0, 0, -1).applyQuaternion(s.quat), s.vel * dt);
                s.mesh.position.copy(s.pos);
                s.mesh.visible = Math.floor(s.t * 12) % 6 !== 0;
                const k = Math.max(0.15, 1 - s.t / s.dur);
                // Se desvanece si queda pegado a la cámara (no tapa la vista)
                const cerca = limitar((s.pos.distanceTo(S.camera.position) - 15) / 60, 0, 1);
                s.mesh.traverse(o => { if (o.isMesh && o.material) o.material.opacity = 0.3 * k * cerca; });
                if (s.t >= s.dur) {
                    fin = true;
                    chispas(s.pos, 0x69f0ae, 12, 4);
                    if (senueloArena === s) senueloArena = null;
                }
            }
            if (fin) { liberarEfecto(e); efectosArena.splice(i, 1); }
        }
    }

    function limpiarPoderesArena() {
        efectosArena.forEach(liberarEfecto);
        efectosArena = [];
        senueloArena = null;
        cargaArena = null;
        eventoPendiente = 0;
        auraDorada = 0;
        if (PC) PC.ocultarCarga();
    }

    // ========================================================================
    // v5.3 · RAREZAS DEL MUNDO 3D: Cóndor Dorado y fenómenos del cielo
    // Todos los equipos de la sala sacan la misma tirada (semilla común), así que
    // todos ven el mismo fenómeno y el cóndor pasa por el mismo sitio.
    // ========================================================================
    let rareza = null;                // { grupo, fenomeno, ... }
    let condor = null;
    let rarezasVistas = [];

    function semillaPartida() {
        if (cfg.practica) return 'practica-' + Date.now() + '-' + Math.random();
        const nombres = [cfg.nombreLocal].concat(Object.keys(cfg.pilotos)).sort();
        return [cfg.modalidad, cfg.mapa, cfg.duracion, cfg.limiteDerribos].concat(nombres).join('|');
    }

    function anotarRareza(id) {
        if (!rarezasVistas.includes(id)) rarezasVistas.push(id);
    }

    function prepararRarezas(forzar) {
        limpiarRarezas();
        rareza = { grupo: new THREE.Group(), fenomeno: null, t: 0, meteoros: [], proxMeteoro: 1, proxRayo: 4, flash: 0, lucesAntes: null };
        rareza.grupo.name = 'rarezasArena';
        S.scene.add(rareza.grupo);
        const rng = PC.azarDesde(semillaPartida());
        const tiraFen = rng(), tipoFen = rng(), tiraCondor = rng(), tCondor = rng(), angCondor = rng();
        let fen = null;
        if (forzar && 'fenomeno' in forzar) fen = forzar.fenomeno;
        else if (tiraFen < 0.35) {
            const opciones = mundo.bioma.espacio ? ['RAREZA_METEOROS'] : PC.FENOMENOS;
            fen = opciones[Math.floor(tipoFen * opciones.length)];
        }
        if (fen) iniciarFenomeno(fen);
        const conCondor = forzar && forzar.condor !== undefined ? forzar.condor : tiraCondor < 0.3;
        if (conCondor) {
            condor = {
                aparece: forzar && forzar.tCondor !== undefined ? forzar.tCondor : 35 + tCondor * Math.max(30, cfg.duracion - 120),
                ang0: angCondor * Math.PI * 2, visto: false, capturado: false, mesh: null, fin: 70
            };
        }
    }

    function iniciarFenomeno(id) {
        rareza.fenomeno = id;
        const sol = V.tmp.set(600, 1100, 450).normalize();
        const dirSol = sol.clone();
        if (id === 'RAREZA_AURORA') {
            const mat = new THREE.ShaderMaterial({
                transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
                uniforms: { uT: { value: 0 } },
                vertexShader: 'uniform float uT; varying vec2 vUv; void main(){ vUv = uv; vec3 p = position; p.z += sin(p.x*0.004 + uT*0.6)*180.0 + sin(p.x*0.011 - uT*0.9)*60.0; p.y += sin(p.x*0.006 + uT*0.4)*40.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0); }',
                fragmentShader: 'uniform float uT; varying vec2 vUv; void main(){ float franja = 0.55 + 0.45*sin(vUv.x*60.0 + uT*1.5); float a = smoothstep(0.0,0.25,vUv.y) * (1.0 - smoothstep(0.55,1.0,vUv.y)) * franja; vec3 c = mix(vec3(0.15,1.0,0.55), vec3(0.65,0.3,1.0), smoothstep(0.35,1.0,vUv.y)); gl_FragColor = vec4(c, a*0.55); }'
            });
            for (let i = 0; i < 3; i++) {
                const cinta = new THREE.Mesh(new THREE.PlaneGeometry(4200, 520, 120, 1), mat);
                cinta.position.set(-400 + i * 500, 1500 + i * 120, -1600 + i * 900);
                cinta.rotation.y = 0.3 - i * 0.25;
                rareza.grupo.add(cinta);
            }
            rareza.matAurora = mat;
            // Noche: el cielo se oscurece para que la aurora luzca
            atenuarLuces(0.45, 0x06101c);
        } else if (id === 'RAREZA_ECLIPSE') {
            const disco = new THREE.Mesh(new THREE.SphereGeometry(230, 32, 16), new THREE.MeshBasicMaterial({ color: 0x000000, fog: false }));
            disco.position.copy(dirSol).multiplyScalar(5600);
            const corona = new THREE.Sprite(new THREE.SpriteMaterial({ map: texturaSuave('rgba(255,236,190,1)', 'rgba(255,190,90,0)'), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true, opacity: 0.95 }));
            corona.scale.set(1500, 1500, 1);
            corona.position.copy(disco.position).addScaledVector(dirSol, 60);
            rareza.grupo.add(corona); rareza.grupo.add(disco);
            rareza.corona = corona;
            atenuarLuces(0.1, 0x0a0a14, 0.3);
        } else if (id === 'RAREZA_HALO_SOLAR') {
            const centro = dirSol.clone().multiplyScalar(5600);
            const solSp = new THREE.Sprite(new THREE.SpriteMaterial({ map: texturaSuave('rgba(255,255,240,1)', 'rgba(255,240,200,0)'), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
            solSp.scale.set(700, 700, 1); solSp.position.copy(centro);
            const radio = Math.tan(22 * Math.PI / 180) * 5600;
            const anillo = new THREE.Mesh(new THREE.RingGeometry(radio - 70, radio + 70, 96), new THREE.ShaderMaterial({
                transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
                uniforms: { rIn: { value: radio - 70 }, rOut: { value: radio + 70 } },
                vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
                fragmentShader: 'uniform float rIn; uniform float rOut; varying vec2 vP; void main(){ float t = (length(vP)-rIn)/(rOut-rIn); vec3 c = mix(vec3(1.0,0.45,0.3), vec3(0.55,0.75,1.0), t); float a = sin(t*3.14159)*0.32; gl_FragColor = vec4(c, a); }'
            }));
            anillo.position.copy(centro);
            anillo.lookAt(0, 0, 0);
            rareza.grupo.add(solSp); rareza.grupo.add(anillo);
            // Parhelios ("perros del sol") a ambos lados
            const lado = new THREE.Vector3().crossVectors(dirSol, new THREE.Vector3(0, 1, 0)).normalize();
            [-1, 1].forEach(s => {
                const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: texturaSuave('rgba(255,250,235,1)', 'rgba(255,200,150,0)'), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true, opacity: 0.8 }));
                p.scale.set(420, 420, 1);
                p.position.copy(centro).addScaledVector(lado, s * radio);
                rareza.grupo.add(p);
            });
        } else if (id === 'RAREZA_TORMENTA') {
            atenuarLuces(0.55, 0x1a1f2a);
        }
        // METEOROS no necesita preparación (se generan sobre la marcha)
        anotarRareza(id);
        const info = PC.rareza(id);
        programarSesion(() => { if (activo && !terminado) { S.sonarEspecial('rareza'); avisar(`Fenómeno raro: ${info ? info.nombre : id}`, 'exito', 3.2); anadirFeed(`Fenómeno raro: ${info ? info.nombre : ''}`, true); } }, 3500);
    }

    function atenuarLuces(factor, colorFondo, factorAmbiente) {
        const L = S.luces;
        rareza.lucesAntes = {
            sol: L.sol ? L.sol.intensity : null, amb: L.ambiente ? L.ambiente.intensity : null,
            fondo: S.scene.background ? S.scene.background.clone() : null, niebla: S.scene.fog ? S.scene.fog.color.clone() : null
        };
        if (L.sol) L.sol.intensity *= factor;
        if (L.ambiente) L.ambiente.intensity *= factorAmbiente || Math.max(0.35, factor * 1.4);
        if (S.scene.background) S.scene.background.lerp(new THREE.Color(colorFondo), 0.75);
        if (S.scene.fog) S.scene.fog.color.lerp(new THREE.Color(colorFondo), 0.7);
        if (mundo.cielo && mundo.cielo.material.uniforms) {
            rareza.cieloAntes = [mundo.cielo.material.uniforms.cArriba.value.clone(), mundo.cielo.material.uniforms.cHorizonte.value.clone()];
            mundo.cielo.material.uniforms.cArriba.value.lerp(new THREE.Color(colorFondo), 0.85);
            mundo.cielo.material.uniforms.cHorizonte.value.lerp(new THREE.Color(colorFondo), 0.6);
        }
    }

    function limpiarRarezas() {
        if (condor && condor.mesh) {
            if (condor.mesh.parent) condor.mesh.parent.remove(condor.mesh);
            if (S.liberarRecursosTemporales) S.liberarRecursosTemporales(condor.mesh);
        }
        if (rareza) {
            liberarObjetoPropio(rareza.grupo, true, true);
            if (rareza.grupo.parent) rareza.grupo.parent.remove(rareza.grupo);
            const a = rareza.lucesAntes, L = S && S.luces;
            if (a && L) {
                if (L.sol && a.sol !== null) L.sol.intensity = a.sol;
                if (L.ambiente && a.amb !== null) L.ambiente.intensity = a.amb;
                if (a.fondo && S.scene.background) S.scene.background.copy(a.fondo);
                if (a.niebla && S.scene.fog) S.scene.fog.color.copy(a.niebla);
            }
            // El mundo está en caché: el cielo se deja como estaba
            if (rareza.cieloAntes && mundo && mundo.cielo) {
                mundo.cielo.material.uniforms.cArriba.value.copy(rareza.cieloAntes[0]);
                mundo.cielo.material.uniforms.cHorizonte.value.copy(rareza.cieloAntes[1]);
            }
        }
        if (condor && condor.mesh && condor.mesh.parent) condor.mesh.parent.remove(condor.mesh);
        if (dom['arena-condor']) dom['arena-condor'].classList.add('oculta');
        rareza = null;
        condor = null;
    }

    function explosionDorada(pos) {
        for (let i = 0; i < 60; i++) {
            const v = V.tmp.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(30 + Math.random() * 70);
            S.emitirParticula(false, pos.x, pos.y, pos.z, v.x, v.y, v.z, 1.0, 5, 0.3, Math.random() < 0.7 ? 0xffd54f : 0xffffff, 0.95, 1, -4);
        }
        if (condor && condor.mesh) {
            if (condor.mesh.parent) condor.mesh.parent.remove(condor.mesh);
            if (S.liberarRecursosTemporales) S.liberarRecursosTemporales(condor.mesh);
            condor.mesh = null;
        }
    }

    function posicionCondor(t, salida) {
        // Vuela en círculos amplios sobre el centro de la arena y luego se marcha hacia arriba
        const ang = condor.ang0 + t * 0.16;
        const r = 520 + Math.sin(t * 0.21) * 140;
        const x = Math.cos(ang) * r, z = Math.sin(ang) * r;
        const suelo = mundo.bioma.espacio ? 0 : alturaSuelo(x, z);
        let y = Math.max(suelo + 220, 430) + Math.sin(t * 0.35) * 70;
        if (t > condor.fin - 8) y += (t - (condor.fin - 8)) * 60;
        salida.set(x, y, z);
        return { ang, r };
    }

    function actualizarRarezas(dt, elapsed) {
        if (!rareza) return;
        rareza.t += dt;
        const f = rareza.fenomeno;
        if (f === 'RAREZA_AURORA' && rareza.matAurora) rareza.matAurora.uniforms.uT.value = elapsed;
        if (f === 'RAREZA_ECLIPSE' && rareza.corona) rareza.corona.material.opacity = 0.85 + Math.sin(elapsed * 0.7) * 0.1;
        if (f === 'RAREZA_METEOROS') {
            rareza.proxMeteoro -= dt;
            if (rareza.proxMeteoro <= 0) {
                rareza.proxMeteoro = 0.35 + Math.random() * 1.1;
                const m = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 3.2, 260, 6, 1, true), materialBrillo(Math.random() < 0.3 ? 0xffd0a0 : 0xd8ecff, 0.9));
                const base = yo ? yo.pos : V.tmp.set(0, 0, 0);
                const pos = new THREE.Vector3(base.x + (Math.random() - 0.5) * 4000, 1900 + Math.random() * 900, base.z + (Math.random() - 0.5) * 4000);
                const vel = new THREE.Vector3(Math.random() - 0.5, -0.45 - Math.random() * 0.3, Math.random() - 0.5).normalize().multiplyScalar(1100);
                m.position.copy(pos);
                m.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), vel.clone().normalize());
                rareza.grupo.add(m);
                rareza.meteoros.push({ m, vel, t: 0, dur: 1.1 + Math.random() * 0.6 });
            }
            for (let i = rareza.meteoros.length - 1; i >= 0; i--) {
                const me = rareza.meteoros[i];
                me.t += dt;
                me.m.position.addScaledVector(me.vel, dt);
                me.m.material.opacity = 0.9 * Math.max(0, 1 - me.t / me.dur);
                if (me.t >= me.dur) { rareza.grupo.remove(me.m); me.m.geometry.dispose(); me.m.material.dispose(); rareza.meteoros.splice(i, 1); }
            }
        }
        if (f === 'RAREZA_TORMENTA') {
            rareza.proxRayo -= dt;
            if (rareza.flash > 0) {
                rareza.flash = Math.max(0, rareza.flash - dt * 3);
                if (S.luces.ambiente) S.luces.ambiente.intensity = (rareza.lucesAntes ? rareza.lucesAntes.amb * 0.77 : 0.5) + rareza.flash * (preferencias().reducirDestellos ? 0 : 2.2);
            }
            if (rareza.proxRayo <= 0 && yo) {
                rareza.proxRayo = 2.5 + Math.random() * 5;
                caerRayo();
            }
            for (let i = rareza.grupo.children.length - 1; i >= 0; i--) {
                const c = rareza.grupo.children[i];
                if (c.userData.rayo !== undefined) {
                    c.userData.rayo -= dt;
                    c.visible = c.userData.rayo > 0 && Math.random() > 0.2;
                    if (c.userData.rayo <= 0) liberarObjetoPropio(c);
                }
            }
        }
        // Cóndor Dorado
        if (condor && !condor.capturado) {
            const t = tiempoPartida - condor.aparece;
            if (t >= 0 && t < condor.fin) {
                if (!condor.mesh) {
                    condor.mesh = S.crearCondorDorado(16);
                    rareza.grupo.add(condor.mesh);
                    condor.visto = true;
                    anotarRareza('RAREZA_CONDOR_DORADO');
                    S.sonarEspecial('rareza');
                    avisar('¡Un Cóndor Dorado sobrevuela la arena! Vuela a través de él', 'exito', 3.4);
                    anadirFeed('Apareció el Cóndor Dorado', true);
                }
                const p = condor.mesh.position;
                const { ang } = posicionCondor(t, p);
                // Mira hacia donde vuela (tangente del círculo) e inclina el ala hacia dentro
                const tang = V.tmp.set(-Math.sin(ang), 0, Math.cos(ang));
                condor.mesh.lookAt(V.obj.copy(p).sub(tang)); // el modelo mira a -Z
                condor.mesh.rotateZ(-0.35);
                S.aletearCondor(condor.mesh, t, 1);
                if (Math.random() < 0.8) S.emitirParticula(false, p.x, p.y, p.z, tang.x * -20, -4, tang.z * -20, 1.6, 6, 0.5, 0xffd54f, 0.85, 0.3, -2);
                // Captura: atravesarlo en vuelo
                if (yo && !yo.muerto && yo.pos.distanceTo(p) < 55) capturarCondor();
            } else if (t >= condor.fin && condor.mesh) {
                rareza.grupo.remove(condor.mesh);
                if (S.liberarRecursosTemporales) S.liberarRecursosTemporales(condor.mesh);
                condor.mesh = null;
                condor.capturado = true;
                anadirFeed('El Cóndor Dorado se marchó', false);
            }
        }
        actualizarMarcaCondor();
    }

    function caerRayo() {
        // Cae cerca del jugador (sin apuntarle): si pasa a menos de 45 m, el rayo hace daño
        const ang = Math.random() * Math.PI * 2, d = 60 + Math.random() * 420;
        const x = yo.pos.x + Math.cos(ang) * d, z = yo.pos.z + Math.sin(ang) * d;
        const suelo = mundo.bioma.espacio ? yo.pos.y - 400 : alturaSuelo(x, z);
        const g = new THREE.Group();
        let px = x, pz = z, py = 1800;
        const pasos = 12;
        for (let i = 0; i < pasos; i++) {
            const ny = py - (1800 - suelo) / pasos;
            const nx = px + (Math.random() - 0.5) * 120, nz = pz + (Math.random() - 0.5) * 120;
            const a = new THREE.Vector3(px, py, pz), b = new THREE.Vector3(nx, ny, nz);
            const largo = a.distanceTo(b);
            const seg = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, largo, 5, 1, true), materialBrillo(0xdbe8ff, 0.95));
            seg.position.copy(a).add(b).multiplyScalar(0.5);
            seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
            g.add(seg);
            // Distancia del avión a este tramo del rayo
            if (yo && !yo.muerto && distSegmento(a, b, yo.pos) < 45) g.userData.alcanza = true;
            px = nx; py = ny; pz = nz;
        }
        g.userData.rayo = 0.28;
        rareza.grupo.add(g);
        rareza.flash = preferencias().reducirDestellos ? 0 : 1;
        S.sonar('trueno');
        if (g.userData.alcanza) { recibirDano(18, '', 'rayo'); avisar('¡Te alcanzó un rayo!', 'peligro', 1.8); }
        bots.forEach(b => { if (!b.muerto && Math.hypot(b.pos.x - px, b.pos.z - pz) < 45) danarPiloto(b, 18, ''); });
    }

    function capturarCondor() {
        if (!condor || condor.capturado) return;
        condor.capturado = true;
        explosionDorada(condor.mesh.position);
        condor.mesh = null;
        anotarRareza('RAREZA_CONDOR_DORADO_CAPTURADO');
        yo.cargaPoder = 100;
        yo.escudo = yo.escudoMax;
        auraDorada = 15;
        bonusMonedas += 150;
        S.sonarEspecial('rareza_captura');
        trauma = Math.min(1, trauma + 0.4);
        avisar('¡Atrapaste al Cóndor Dorado! Superpoder lleno, +30 % de daño 15 s y +150 monedas', 'exito', 3.6);
        anadirFeed(`${cfg.nombreLocal} atrapó el Cóndor Dorado`, true);
        eventoPendiente = PC.codificarEvento('RAREZA_CAPTURA', 0);
    }

    function actualizarMarcaCondor() {
        const el = dom['arena-condor'];
        if (!el) return;
        if (!condor || !condor.mesh || condor.capturado) { el.classList.add('oculta'); return; }
        const p = proyectar(condor.mesh.position, salidaProy);
        el.classList.remove('oculta');
        const d = yo ? Math.round(yo.pos.distanceTo(condor.mesh.position)) : 0;
        let x = p.x, y = p.y;
        if (!p.dentro) {
            // Fuera de la pantalla: flecha en el borde hacia donde está
            const cx = window.innerWidth / 2, cy = window.innerHeight / 2;
            let dx = x - cx, dy = y - cy;
            if (p.detras) { dx = -dx; dy = -dy; }
            const k = Math.min((cx - 40) / Math.max(1, Math.abs(dx)), (cy - 40) / Math.max(1, Math.abs(dy)));
            x = cx + dx * k; y = cy + dy * k;
        }
        el.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px)`;
        el.classList.toggle('borde', !p.dentro);
        el.lastChild.textContent = d + ' m';
    }

    // ========================================================================
    // CÁMARA DE PERSECUCIÓN 3D
    // ========================================================================
    const VISTAS = [{ nombre: 'Persecución', dist: 21, alto: 5.6, fov: 63 }, { nombre: 'Táctica', dist: 36, alto: 11, fov: 58 }, { nombre: 'Morro', dist: -9, alto: .6, fov: 72 }];
    const estadoCamara = { empuje: 0, lateral: 0, vertical: 0, velAntes: 0 };
    function cambiarVista() {
        vistaCamara = (vistaCamara + 1) % VISTAS.length; avisar(`Cámara: ${VISTAS[vistaCamara].nombre}`, 'info', 1.1); S.sonar('navegar');
    }

    function actualizarCamara(dt, elapsed) {
        const cam = S.camera, objetivo = yo;
        if (!objetivo) return;
        // La cámara sigue la pose dibujada, no la del último paso físico.
        const pos = objetivo.vistaPos || objetivo.pos, quat = objetivo.vistaQuat || objetivo.quat, calma = preferencias().reducirMovimiento;
        const fwd = V.fwd.set(0, 0, -1).applyQuaternion(quat), arrAvion = V.up.set(0, 1, 0).applyQuaternion(quat);
        const vista = VISTAS[vistaCamara], morro = vista.dist < 0;
        // Arriba de la cámara: el del mundo, salvo en vuelo vertical o invertido (sigue al avión)
        const w = morro ? 1 : calma ? 0 : Math.max(suave(.55, .92, Math.abs(fwd.y)), arrAvion.y < 0 ? .85 : 0) * .84 + .16;
        V.camUp.lerp(V.tmp.copy(V.EJE_Y).lerp(arrAvion, w).normalize(), 1 - Math.exp(-(morro ? 16 : 6) * dt)).normalize();

        if (terminado || objetivo.muerto) {
            // Vista orbital lenta sobre el lugar del derribo o del final
            const a = calma ? 0 : elapsed * .25;
            V.tmp.copy(objetivo.pos);
            // El lugar del impacto puede estar dentro de la roca: partir de un
            // ancla exterior permite conservar una órbita visible tras el choque.
            mundo.columnas.forEach(c => { if (Math.hypot(c.x - V.tmp.x, c.z - V.tmp.z) < c.r + 3 && V.tmp.y < c.tope + 3) V.tmp.y = c.tope + 4; });
            mundo.asteroides.forEach(c => {
                const r = (c.radioVisual || c.r) + 3;
                if (Math.hypot(c.x - V.tmp.x, c.y - V.tmp.y, c.z - V.tmp.z) < r) V.tmp.y = c.y + r + 1;
            });
            const radio = objetivo.muerto ? 95 : 52;
            V.obj.set(V.tmp.x + Math.cos(a) * radio, V.tmp.y + radio * .36, V.tmp.z + Math.sin(a) * radio);
            if (!mundo.bioma.espacio) V.obj.y = Math.max(V.obj.y, alturaSuelo(V.obj.x, V.obj.z) + 12);
            V.camPos.lerp(V.obj, 1 - Math.exp(-2 * dt));
            const distancia = V.camPos.distanceTo(V.tmp), libre = distanciaCamaraSegura(V.tmp, V.camPos, mundo.columnas, mundo.asteroides);
            if (distancia > libre && distancia > 0) V.camPos.sub(V.tmp).multiplyScalar(libre / distancia).add(V.tmp);
            cam.position.copy(V.camPos); cam.up.set(0, 1, 0); cam.lookAt(objetivo.pos);
            return;
        }
        // Inercia de cámara: acelerar la aleja, frenar la acerca y girar abre el encuadre hacia dentro.
        const E1 = estadoCamara, k = 1 - Math.exp(-3.2 * dt), m = objetivo.mandos || { giro: 0, cabeceo: 0 }, crucero = objetivo.perfil.crucero * objetivo.factorVel;
        const acel = dt > 0 ? limitar((objetivo.vel - E1.velAntes) / dt / 60, -1, 1) : 0; E1.velAntes = objetivo.vel;
        E1.empuje += ((calma ? 0 : acel * 6.5) - E1.empuje) * k; E1.lateral += ((calma ? 0 : m.giro) - E1.lateral) * k; E1.vertical += ((calma ? 0 : m.cabeceo) - E1.vertical) * k;
        const der = V.der.set(1, 0, 0).applyQuaternion(quat);
        let distanciaLibre = Infinity, distanciaDeseada = 0;
        if (morro) V.camPos.copy(pos).addScaledVector(fwd, 9).addScaledVector(arrAvion, vista.alto);
        else {
            const dist = vista.dist + E1.empuje + (objetivo.tonel > 0 ? 4 : 0) - enfasis * 2.5;
            V.obj.copy(pos).addScaledVector(fwd, -dist).addScaledVector(V.camUp, vista.alto - E1.vertical * 1.6).addScaledVector(der, -E1.lateral * 3.4);
            distanciaDeseada = V.obj.distanceTo(pos);
            distanciaLibre = distanciaCamaraSegura(pos, V.obj, mundo.columnas, mundo.asteroides);
            if (distanciaLibre < distanciaDeseada) V.obj.sub(pos).multiplyScalar(distanciaLibre / distanciaDeseada).add(pos);
            // Compensa el avance del avión: el seguimiento no se queda atrás al acelerar.
            V.camPos.addScaledVector(fwd, objetivo.vel * dt * (camaraLenta > 0 ? .3 : 1)).lerp(V.obj, 1 - Math.exp(-7.5 * dt));
            // La recuperación de distancia es suave; la entrada en una roca se evita inmediatamente.
            const distanciaActual = V.camPos.distanceTo(pos), limiteActual = distanciaCamaraSegura(pos, V.camPos, mundo.columnas, mundo.asteroides);
            if (distanciaActual > limiteActual && distanciaActual > 0) V.camPos.sub(pos).multiplyScalar(limiteActual / distanciaActual).add(pos);
            if (!mundo.bioma.espacio) V.camPos.y = Math.max(V.camPos.y, alturaSuelo(V.camPos.x, V.camPos.z) + 2.4);
        }
        // Sacudida por trauma (impactos, explosiones) y vibración del turbo, suprimidas junto a obstáculos.
        const permitida = (calma || distanciaLibre < distanciaDeseada ? 0 : 1) * (S.intensidadSacudida ? S.intensidadSacudida() : 1);
        const sac = trauma * trauma * permitida, vib = (objetivo.turboActivo ? .05 : 0) * permitida * limitar((objetivo.vel / crucero - 1) * 3, 0, 1) + limitar(objetivo.fuerzaG - 5, 0, 4) * .012 * permitida;
        trauma = Math.max(0, trauma - dt * 1.3);
        cam.position.set(
            V.camPos.x + Math.sin(elapsed * 41) * sac * 1.2 + Math.sin(elapsed * 83) * vib,
            V.camPos.y + Math.sin(elapsed * 37 + 1) * sac * 1.2 + Math.sin(elapsed * 97 + 2) * vib,
            V.camPos.z + Math.sin(elapsed * 33 + 2) * sac * 1.2 + Math.sin(elapsed * 89 + 4) * vib);
        cam.up.copy(V.camUp);
        V.tmp.copy(pos).addScaledVector(fwd, 70).addScaledVector(V.camUp, morro ? 0 : 3.4).addScaledVector(der, morro ? 0 : E1.lateral * 7);
        cam.lookAt(V.tmp);
        if (!calma) cam.rotateZ(Math.sin(elapsed * 29) * sac * .035);
        const fovObj = vista.fov + (calma ? 0 : limitar((objetivo.vel - crucero) / 60, -.3, 1) * 13 - enfasis * 5);
        if (Math.abs(cam.fov - fovObj) > .05) { cam.fov += (fovObj - cam.fov) * (1 - Math.exp(-4 * dt)); cam.updateProjectionMatrix(); }
    }

    // ========================================================================
    // HUD
    // ========================================================================
    function etiquetaVuelo(accion) {
        const texto=E?E.etiqueta(accion):accion==='turbo'?'Shift':'F';
        return [...new Set(texto.replace(/Shift(?:Left|Right)/g,'Shift').split(' / '))].join(' / ');
    }
    function reiniciarLeccion(p,tipo){
        limpiarAmenazaVuelo();
        leccionVuelo=tipo==='energia'?PIL.crearPractica():FOR.crear(tipo);
        p.pos.y=Math.max(p.pos.y,700);
        if(instructorVuelo){
            instructorVuelo.tiempo=0;
            p.pos.set(Math.cos(-.55)*420,700,Math.sin(-.55)*420);
            p.quat.setFromUnitVectors(V.tmp.set(0,0,-1),V.obj.set(-Math.sin(-.55),0,Math.cos(-.55)));
            actualizarInstructor(0);
        }
    }
    function crearInstructor(){
        const mesh=crearMeshAvion('NAVE_GRIPEN_E',0x5cf4d7);
        const geo=new THREE.TorusGeometry(18,.5,6,64);
        const mat=new THREE.ShaderMaterial({uniforms:{uTiempo:{value:0}},transparent:true,depthWrite:false,toneMapped:false,
            vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
            fragmentShader:'varying vec2 vUv;uniform float uTiempo;void main(){float f=step(.2,fract(vUv.x*12.-uTiempo*.08));gl_FragColor=vec4(mix(vec3(.1,.6,.6),vec3(.6,1.,.8),f),.8);}' });
        const aro=new THREE.Mesh(geo,mat);mesh.add(aro);mundo.grupo.add(mesh);
        instructorVuelo={mesh,pos:new THREE.Vector3(),quat:new THREE.Quaternion(),tiempo:0,vel:yo.perfil.crucero*.9,material:mat};
    }
    function actualizarInstructor(dt){
        if(!instructorVuelo)return;
        const i=instructorVuelo;i.tiempo+=dt;
        const a=i.tiempo*i.vel/420;
        i.pos.set(Math.cos(a)*420,700+Math.sin(a*2)*15,Math.sin(a)*420);
        i.quat.setFromUnitVectors(V.tmp.set(0,0,-1),V.obj.set(-Math.sin(a),Math.cos(a*2)*30/420,Math.cos(a)).normalize());
        i.mesh.position.copy(i.pos);i.mesh.quaternion.copy(i.quat);
        i.material.uniforms.uTiempo.value=preferencias().reducirMovimiento?0:i.tiempo;
    }
    function informeLeccion(){return !leccionVuelo?null:leccionVuelo.tipo?FOR.resumen(leccionVuelo):{tipo:'energia',completado:leccionVuelo.completada,fase:leccionVuelo.fase};}
    function limpiarAmenazaVuelo(){
        if(!amenazaVuelo)return;
        if(amenazaVuelo.laser)S.liberarProyectilFirma(amenazaVuelo.laser);
        liberarObjetoPropio(amenazaVuelo.grupo);amenazaVuelo=null;
    }
    function crearAmenazaVuelo(){
        limpiarAmenazaVuelo();
        const f=V.tmp.set(0,0,-1).applyQuaternion(yo.quat);
        const origen=yo.pos.clone().addScaledVector(f,-180),destino=yo.pos.clone().addScaledVector(f,yo.vel*1.45);
        const grupo=new THREE.Group();mundo.grupo.add(grupo);
        const linea=new THREE.Line(new THREE.BufferGeometry().setFromPoints([origen,destino]),new THREE.LineDashedMaterial({color:0xffc96b,dashSize:9,gapSize:6,transparent:true,opacity:.7}));linea.computeLineDistances();grupo.add(linea);
        const aro=new THREE.Mesh(new THREE.TorusGeometry(11,.5,6,48),new THREE.MeshBasicMaterial({color:0xffc96b,transparent:true,opacity:.8,depthWrite:false}));aro.position.copy(destino);aro.lookAt(origen);grupo.add(aro);
        amenazaVuelo={origen,destino,grupo,prev:origen.clone(),pos:origen.clone(),prevYo:yo.pos.clone(),laser:null};
    }
    function actualizarEvasionVuelo(dt){
        const anterior=leccionVuelo.etapa;FOR.avanzarEvasion(leccionVuelo,dt);
        if(leccionVuelo.etapa==='aviso'&&anterior!=='aviso')crearAmenazaVuelo();
        if(leccionVuelo.etapa==='disparo'&&amenazaVuelo){
            const a=amenazaVuelo;
            if(!a.laser){a.laser=S.crearProyectilFirma('NAVE_TITAN',0xff6c75,{amenaza:true,longitud:14,ancho:1.8});a.laser.position.copy(a.origen);a.laser.lookAt(a.destino);mundo.grupo.add(a.laser);a.prevYo.copy(yo.pos);}
            a.prev.copy(a.pos);a.pos.lerpVectors(a.origen,a.destino,1-leccionVuelo.reloj/.6);a.laser.position.copy(a.pos);
            const relativoA=V.obj.copy(a.prev).sub(a.prevYo),relativoB=V.der.copy(a.pos).sub(yo.pos);
            const contacto=distSegmento(relativoA,relativoB,V.cruz.set(0,0,0))<RADIO_IMPACTO;
            a.prevYo.copy(yo.pos);
            if(contacto||leccionVuelo.reloj<1e-8){FOR.resolverEvasion(leccionVuelo,contacto?yo.tonel>0:true);limpiarAmenazaVuelo();}
        }
    }
    function construirHud() {
        const raiz = document.getElementById('hud-arena');
        if (!raiz) return;
        raiz.setAttribute('aria-label', 'Combate aéreo 3D');
        raiz.innerHTML = `
            <div id="arena-marcadores" class="arena-marcadores"></div>
            <div id="arena-reticula" class="arena-reticula"><span></span></div>
            <div id="arena-pip" class="arena-pip oculta"></div>
            <div id="arena-bloqueo" class="arena-bloqueo oculta" aria-hidden="true"></div>
            <div id="arena-amenaza" class="arena-amenaza oculta" role="alert" aria-label="Misil en camino"><b></b></div>
            <div id="arena-armas" class="arena-armas oculta"></div>
            <canvas id="arena-rumbo" class="arena-rumbo" width="400" height="42" aria-label="Rumbo de vuelo"></canvas>
            <section id="arena-blanco" class="arena-blanco" aria-label="Seguimiento de objetivo">
                <span class="blanco-titulo">SEGUIMIENTO <kbd id="arena-blanco-tecla"></kbd></span>
                <strong id="arena-blanco-nombre" aria-live="polite">Sin objetivo</strong>
                <span id="arena-blanco-datos">Busca un rival con la mira</span>
                <small id="arena-blanco-solucion">Cambia de objetivo para buscar a tu alrededor</small>
            </section>
            <div class="arena-superior">
                <div id="arena-tiempo" class="arena-tiempo">5:00</div>
                <div id="arena-puntuacion" class="arena-puntuacion"></div>
            </div>
            <div id="arena-feed" class="arena-feed"></div>
            <div class="arena-vuelo">
                <div class="arena-dato"><span>Velocidad</span><strong id="arena-vel">0</strong><small>km/h</small></div>
                <div class="arena-dato"><span>Altitud</span><strong id="arena-alt">0</strong><small>m</small></div>
                <div id="arena-reserva" class="arena-turbo" role="progressbar" aria-label="Energía de vuelo" aria-valuemin="0" aria-valuemax="100"><span>Energía <b id="arena-energia-valor">100 %</b></span><div class="barra"><div id="arena-turbo" class="barra-relleno"></div></div><small id="arena-energia-estado">Turbo / tonel</small></div>
            </div>
            <canvas id="arena-radar" class="arena-radar" width="200" height="200"></canvas>
            <div id="arena-alerta" class="arena-alerta oculta"></div>
            <div id="arena-reaparicion" class="arena-reaparicion oculta"></div>
            <div id="arena-impacto" class="arena-impacto"></div>
            <div id="arena-tabla" class="arena-tabla oculta"></div>
            <div id="arena-condor" class="arena-condor oculta"><i></i><span>0 m</span></div>
            <div id="arena-leccion" class="arena-leccion oculta" role="status" aria-live="polite"></div>
            <section id="arena-mision" class="arena-mision oculta" aria-label="Objetivo de la operación"><strong id="arena-mision-fase" role="status"></strong><span id="arena-mision-detalle"></span></section>
            <div id="arena-baliza" class="arena-baliza oculta" aria-hidden="true"></div>
            <div class="arena-ayuda">${E ? escapar(E.etiqueta('arriba')) : 'W'} / ${E ? escapar(E.etiqueta('abajo')) : 'S'} morro · ${E ? escapar(E.etiqueta('tonel')) : 'F'} tonel · ${E ? escapar(E.etiqueta('poder')) : 'R'} poder · ${misiles ? `${escapar(etiquetaVuelo('misil'))} misil · ${escapar(etiquetaVuelo('bengalas'))} bengalas · ${escapar(etiquetaVuelo('camara'))} cámara` : `${E ? escapar(E.etiqueta('ping')) : 'G'} señalar · ${E ? escapar(E.etiqueta('rescatar')) : 'V'} rescatar`}</div>`;
        ['arena-marcadores', 'arena-reticula', 'arena-pip', 'arena-blanco', 'arena-blanco-tecla', 'arena-blanco-nombre', 'arena-blanco-datos', 'arena-blanco-solucion', 'arena-tiempo', 'arena-puntuacion', 'arena-feed', 'arena-vel', 'arena-alt', 'arena-turbo', 'arena-radar', 'arena-alerta', 'arena-reaparicion', 'arena-impacto', 'arena-tabla', 'arena-condor', 'arena-reserva', 'arena-energia-valor', 'arena-energia-estado', 'arena-leccion']
            .forEach(id => { dom[id] = document.getElementById(id); });
        dom['arena-energia-estado'].dataset.turbo=etiquetaVuelo('turbo');
        dom['arena-rumbo']=document.getElementById('arena-rumbo');
        for(const id of ['arena-armas','arena-bloqueo','arena-amenaza','arena-mision','arena-mision-fase','arena-mision-detalle','arena-baliza'])dom[id]=document.getElementById(id);
        raiz.classList.remove('oculta');
    }

    const formatoReloj = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
    const escapar = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    function avisar(texto, tipo, seg) { if (S.avisoCombate) S.avisoCombate(texto, tipo || 'info', seg || 2.4); }

    function anadirFeed(texto, propio) {
        feed.unshift({ texto, propio, t: 6 });
        if (feed.length > 6) feed.length = 6;
        if (dom['arena-feed']) dom['arena-feed'].innerHTML = feed.map(f => `<div class="${f.propio ? 'propio' : ''}">${escapar(f.texto)}</div>`).join('');
    }

    function mostrarMarcaImpacto(dano) {
        const el = dom['arena-impacto'];
        if (!el) return;
        el.textContent = '-' + dano;
        el.classList.remove('visible');
        void el.offsetWidth;
        el.classList.add('visible');
    }

    function proyectar(pos, salida) {
        V.proy.copy(pos).project(S.camera);
        const detras = V.proy.z > 1;
        salida.x = (V.proy.x * 0.5 + 0.5) * window.innerWidth;
        salida.y = (-V.proy.y * 0.5 + 0.5) * window.innerHeight;
        salida.detras = detras;
        salida.dentro = !detras && V.proy.x > -1 && V.proy.x < 1 && V.proy.y > -1 && V.proy.y < 1;
        return salida;
    }

    const salidaProy = { x: 0, y: 0, detras: false, dentro: false };

    function todosLosPilotosVisibles() {
        const lista = [];
        for (const id in remotos) lista.push(remotos[id]);
        bots.forEach(b => lista.push(b));
        return lista;
    }

    function actualizarHud(dt) {
        if (!dom['arena-tiempo']) return;
        feed.forEach(f => { f.t -= dt; });
        if (feed.length && feed[feed.length - 1].t <= 0) {
            feed = feed.filter(f => f.t > 0);
            dom['arena-feed'].innerHTML = feed.map(f => `<div class="${f.propio ? 'propio' : ''}">${escapar(f.texto)}</div>`).join('');
        }
        dom['arena-tiempo'].textContent = formatoReloj(tiempoRestante);
        dom['arena-tiempo'].classList.toggle('urgente', tiempoRestante <= 30);
        actualizarHudMision();
        dibujarRumbo();

        // Puntuación: tus derribos y el líder (todos contra todos) o el marcador de equipos
        const yoM = entradaMarcador(cfg.nombreLocal);
        dom['arena-puntuacion'].classList.toggle('oculta',!!leccionVuelo||!!misionVuelo);
        if (cfg.modalidad === 'Multijugador_2v2_Arena') {
            const a = puntosEquipo(1), b = puntosEquipo(2);
            dom['arena-puntuacion'].innerHTML = `<span class="eq-a ${yo.equipo === 1 ? 'propio' : ''}">Equipo A <strong>${a}</strong></span><small>meta ${cfg.limiteDerribos}</small><span class="eq-b ${yo.equipo === 2 ? 'propio' : ''}"><strong>${b}</strong> Equipo B</span>`;
        } else {
            const tabla = tablaOrdenada();
            const lider = tabla[0];
            dom['arena-puntuacion'].innerHTML = `<span>Tú <strong>${yoM.derribos}</strong>/${cfg.limiteDerribos}</span>${lider && lider.nombre !== cfg.nombreLocal ? `<small>Líder: ${escapar(lider.nombre)} (${lider.derribos})</small>` : (lider && tabla.length > 1 ? '<small>¡Vas primero!</small>' : '')}`;
        }

        if (yo) {
            dom['arena-vel'].textContent = Math.round(yo.vel * 3.6);
            dom['arena-alt'].textContent = Math.round(mundo.bioma.espacio ? yo.pos.y : yo.pos.y - Math.min(yo.pos.y, alturaSuelo(yo.pos.x, yo.pos.z)));
            dom['arena-turbo'].style.width = Math.round(yo.turbo * 100) + '%';
            const reserva=Math.round(yo.turbo*100);
            dom['arena-reserva'].setAttribute('aria-valuenow',reserva);
            dom['arena-energia-valor'].textContent=reserva+' %';
            dom['arena-reserva'].classList.toggle('agotada',yo.turbo<PIL.reglas.costeTonel||yo.bloqueoTurbo);
            const estado=yo.bloqueoTurbo?(yo.turboSolicitado?'Suelta el turbo':'Recuperando energía'):yo.turbo<PIL.reglas.costeTonel?'Tonel: falta energía':yo.cooldownTonel>0?`Tonel: ${yo.cooldownTonel.toFixed(1)} s`:`Turbo: ${dom['arena-energia-estado'].dataset.turbo}`;
            if(dom['arena-energia-estado'].textContent!==estado)dom['arena-energia-estado'].textContent=estado;
            dom['arena-reserva'].setAttribute('aria-valuetext',`${reserva} %. ${estado}`);
            S.actualizarBarras(yo);
        }

        const leccion=dom['arena-leccion'];
        leccion.classList.toggle('oculta',!leccionVuelo);
        if(leccionVuelo&&leccion.dataset.fase!==`${leccionVuelo.fase}:${leccionVuelo.etapa||''}`){
            leccion.dataset.fase=`${leccionVuelo.fase}:${leccionVuelo.etapa||''}`;
            leccion.textContent=leccionVuelo.tipo==='evasion'?(leccionVuelo.completada?'Evasión completada · evitaste tres ataques. Finaliza desde la pausa.':`${leccionVuelo.evitados} / 3 evitados · ${leccionVuelo.etapa==='aviso'?'Aviso: rompe la trayectoria marcada o espera al disparo para el tonel.':leccionVuelo.etapa==='disparo'?`¡Ataque! Tonel (${etiquetaVuelo('tonel')}) o sal de la línea.`:'Recupera energía y prepara la siguiente evasión.'}`):leccionVuelo.tipo==='persecucion'?['1 / 2 · Sigue al instructor verde: mira alineada y distancia de 100–550 m durante 2 s.','2 / 2 · Mantén 150–350 m y al menos 25 % de energía durante 4 s.','Persecución completada · conservaste posición y reserva. Finaliza desde la pausa.'][leccionVuelo.fase]:[`1 / 3 · Mantén turbo (${etiquetaVuelo('turbo')}) y acelera durante un segundo.`,`2 / 3 · Suelta el turbo y recupera al menos 95 % de energía.`,`3 / 3 · Pulsa tonel (${etiquetaVuelo('tonel')}). Consume 24 % de la misma reserva.`,`Práctica completada · ya puedes combinar impulso y evasión. Finaliza desde la pausa.`][leccionVuelo.fase];
        }

        const a11y = preferencias();
        dom['arena-reticula'].style.filter = a11y.altoContraste ? 'drop-shadow(0 0 2px #000) drop-shadow(0 0 1px #fff)' : '';
        dom['arena-reticula'].setAttribute('aria-label', objetivoFijado?.solucion ? 'Solución de tiro' : 'Mira libre');
        actualizarPanelBlanco();
        // Retícula: punto al que apunta el morro
        if (yo && !yo.muerto) {
            const fwd = V.fwd.set(0, 0, -1).applyQuaternion(yo.vistaQuat);
            proyectar(V.tmp.copy(yo.vistaPos).addScaledVector(fwd, 520), salidaProy);
            dom['arena-reticula'].style.transform = `translate(${salidaProy.x.toFixed(0)}px, ${salidaProy.y.toFixed(0)}px)`;
            dom['arena-reticula'].classList.toggle('fijado', !!(objetivoFijado && objetivoFijado.angulo < 0.07));
            dom['arena-reticula'].classList.remove('oculta');
        } else dom['arena-reticula'].classList.add('oculta');

        // Punto de interceptación del objetivo fijado
        if (objetivoFijado?.solucion && yo && !yo.muerto) {
            proyectar(objetivoFijado.punto, salidaProy);
            if (salidaProy.dentro) {
                dom['arena-pip'].classList.remove('oculta');
                dom['arena-pip'].style.transform = `translate(${salidaProy.x.toFixed(0)}px, ${salidaProy.y.toFixed(0)}px)`;
            } else dom['arena-pip'].classList.add('oculta');
        } else dom['arena-pip'].classList.add('oculta');

        // Marcadores de cada piloto (nombre, distancia y salud) o flecha en el borde si está fuera de pantalla
        const cont = dom['arena-marcadores'];
        const ancho = window.innerWidth, alto = window.innerHeight, enBorde = [];
        todosLosPilotosVisibles().forEach(p => {
            if (!p.marcadorDom) {
                const el = document.createElement('div');
                el.className = 'marcador-arena';
                el.innerHTML = `<span class="m-forma"></span><span class="m-nombre"></span><span class="m-dist"></span><div class="m-barra"><i></i></div><span class="m-flecha"></span>`;
                cont.appendChild(el);
                p.marcadorDom = el;
            }
            const el = p.marcadorDom;
            const rival = p.esBot ? esRivalDe(p.equipo, yo.equipo) : p.esRival;
            if (p.muerto && (rival || cfg.modalidad !== 'Multijugador_2v2_Arena')) { el.style.display = 'none'; return; }
            el.style.display = '';
            el.className = 'marcador-arena ' + (rival ? 'rival' : 'aliado') + (objetivoFijado && objetivoFijado.p === p ? ' fijado' : '');
            const senal = senales.find(s => s.nombre === p.nombre);
            if (senal) V.tmp.set(senal.x, senal.y, senal.z); else V.tmp.copy(p.vistaPos || p.pos);
            V.tmp.y += 9;
            proyectar(V.tmp, salidaProy);
            const dist = yo ? Math.round(p.pos.distanceTo(yo.pos)) : 0;
            const nombreVisible = `${rival ? '◆ Rival' : '○ Aliado'} · ${p.nombre}${senal ? ` · ${{marcar:'⊕ Objetivo',ayuda:'! Ayuda',retirada:'↶ Retirada'}[senal.tipo]}` : ''}`;
            if (el._nombre !== nombreVisible) { el.querySelector('.m-nombre').textContent = nombreVisible; el._nombre = nombreVisible; }
            el.querySelector('.m-dist').textContent = p.muerto ? `Derribado · ${E ? E.etiqueta('rescatar') : 'V'} para rescatar · ${dist} m` : dist >= 1000 ? (dist / 1000).toFixed(1) + ' km' : dist + ' m';
            const vidaPct = p.esBot ? Math.round((Math.max(0, p.vida) + Math.max(0, p.escudo)) / (p.vidaMax + p.escudoMax) * 100) : p.vida;
            el.querySelector('.m-barra i').style.width = Math.max(0, vidaPct) + '%';
            el.classList.toggle('golpeado', !a11y.reducirDestellos && p.destello > 0);
            if (salidaProy.dentro) {
                el.classList.remove('fuera');
                el.style.transform = `translate(${salidaProy.x.toFixed(0)}px, ${salidaProy.y.toFixed(0)}px)`;
            } else {
                // Fuera de pantalla: en el borde, en la dirección del piloto
                let dx = salidaProy.x - ancho / 2, dy = salidaProy.y - alto / 2;
                if (salidaProy.detras) { dx = -dx; dy = -dy; }
                const ang = Math.atan2(dy, dx);
                const mx = ancho / 2 - 60, my = alto / 2 - 60;
                const k = Math.min(Math.abs(mx / (Math.cos(ang) || 1e-6)), Math.abs(my / (Math.sin(ang) || 1e-6)));
                el.classList.add('fuera');
                // Varios pilotos en la misma dirección se apilan hacia el centro para poder leerlos.
                const bx = ancho / 2 + Math.cos(ang) * k, sentido = Math.sin(ang) > 0 ? -1 : 1; let by = alto / 2 + Math.sin(ang) * k;
                for (let n = 0; n < 8 && enBorde.some(o => Math.abs(o.x - bx) < 130 && Math.abs(o.y - by) < 46); n++) by += sentido * 23;
                enBorde.push({ x: bx, y: by });
                el.style.transform = `translate(${bx.toFixed(0)}px, ${by.toFixed(0)}px)`;
                el.querySelector('.m-flecha').style.transform = `rotate(${ang}rad)`;
            }
        });

        dibujarRadar();
        actualizarHudArmas();

        // Reaparición
        const elR = dom['arena-reaparicion'];
        if (yo && yo.muerto && !terminado) {
            elR.classList.remove('oculta');
            elR.innerHTML = `<span>Reapareces en</span><strong>${Math.max(1, Math.ceil((cfg.modalidad === 'Multijugador_2v2_Arena' ? 8 : SEG_REAPARICION) - yo.tiempoMuerto))}</strong>`;
        } else elR.classList.add('oculta');

        if (mostrarTabla || terminado) { dom['arena-tabla'].classList.toggle('oculta', terminado); if (mostrarTabla && !terminado) dom['arena-tabla'].innerHTML = htmlTabla(); }
        else dom['arena-tabla'].classList.add('oculta');
    }

    // Carga de misiles, círculo de bloqueo y flecha hacia el misil que se acerca.
    function actualizarHudArmas() {
        const panel = dom['arena-armas'], cierre = dom['arena-bloqueo'], flecha = dom['arena-amenaza'];
        if (!panel) return;
        const t = misiles && yo ? misiles.telemetria(yo) : null, vivo = !!t && !yo.muerto && !terminado;
        panel.classList.toggle('oculta', !t || terminado); cierre.classList.toggle('oculta', !vivo || !(t.bloqueo > 0)); flecha.classList.toggle('oculta', !vivo || !t.amenaza);
        if (!t) return;
        const firma = `${t.municion}|${t.bengalas}|${Math.round(t.recarga * 20)}`;
        if (panel.dataset.firma !== firma) {
            panel.dataset.firma = firma;
            const fila = (n, max, clase) => Array.from({ length: max }, (_, i) => `<i class="${clase}${i < n ? ' listo' : ''}"${i === n && clase === 'misil' ? ` style="--carga:${Math.round(t.recarga * 100)}%"` : ''}></i>`).join('');
            panel.innerHTML = `<div aria-label="${t.municion} misiles"><kbd>${escapar(etiquetaVuelo('misil'))}</kbd>${fila(t.municion, t.maximo, 'misil')}</div><div aria-label="${t.bengalas} bengalas"><kbd>${escapar(etiquetaVuelo('bengalas'))}</kbd>${fila(t.bengalas, t.maximoBengalas, 'bengala')}</div>`;
        }
        if (vivo && t.bloqueo > 0 && t.objetivo) {
            proyectar(t.objetivo.vistaPos, salidaProy); const visible = salidaProy.dentro; cierre.classList.toggle('oculta', !visible);
            if (visible) { cierre.style.transform = `translate(${salidaProy.x.toFixed(1)}px,${salidaProy.y.toFixed(1)}px) scale(${(2.3 - t.bloqueo * 1.3).toFixed(3)}) rotate(${((1 - t.bloqueo) * 90).toFixed(1)}deg)`; cierre.classList.toggle('fijo', t.bloqueado); }
        }
        if (vivo && t.amenaza) {
            // En coordenadas de cámara: arriba = delante, abajo = detrás.
            const d = V.tmp.set(t.amenaza.pos.x, t.amenaza.pos.y, t.amenaza.pos.z).sub(yo.vistaPos).applyQuaternion(V.q.copy(yo.vistaQuat).invert());
            flecha.style.transform = `rotate(${Math.atan2(d.x, -d.z)}rad)`; flecha.style.setProperty('--prisa', limitar(1 - t.distancia / 900, 0, 1).toFixed(2));
            const texto = `${Math.round(t.distancia)} m`; if (flecha.firstElementChild.dataset.d !== texto) { flecha.firstElementChild.dataset.d = texto; flecha.firstElementChild.textContent = texto; }
            flecha.firstElementChild.style.transform = `translateX(-50%) rotate(${-Math.atan2(d.x, -d.z)}rad)`;
        }
    }

    function dibujarRumbo(){
        const cv=dom['arena-rumbo'];if(!cv||!yo)return;
        const f=V.fwd.set(0,0,-1).applyQuaternion(yo.quat),rumbo=(Math.atan2(f.x,-f.z)*180/Math.PI+360)%360;
        const g=cv.getContext('2d');g.clearRect(0,0,400,42);g.strokeStyle='#f1f7f4';g.fillStyle='#f1f7f4';g.lineWidth=1.4;g.shadowColor='#04101a';g.shadowBlur=3;
        g.font='600 14px Rajdhani, sans-serif';g.textAlign='center';
        const base=Math.floor(rumbo/10)*10;
        for(let v=base-40;v<=base+40;v+=10){const x=200+(v-rumbo)*4;if(x<8||x>392)continue;g.beginPath();g.moveTo(x,23);g.lineTo(x,v%30===0?14:19);g.stroke();const n=(v+720)%360;if(v%30===0)g.fillText(n===0?'N':n===90?'E':n===180?'S':n===270?'O':String(n).padStart(3,'0'),x,11);}
        g.beginPath();g.moveTo(194,30);g.lineTo(200,24);g.lineTo(206,30);g.stroke();
        const etiqueta=`Rumbo ${Math.round(rumbo)} grados`;if(cv.getAttribute('aria-label')!==etiqueta)cv.setAttribute('aria-label',etiqueta);
    }

    function dibujarRadar() {
        const cv = dom['arena-radar'];
        if (!cv || !yo) return;
        const g = cv.getContext('2d');
        const W = cv.width, c = W / 2, R = c - 8, alcance = 1600;
        g.clearRect(0, 0, W, W);
        g.fillStyle = 'rgba(7,20,28,0.55)';
        g.beginPath(); g.arc(c, c, R, 0, Math.PI * 2); g.fill();
        g.strokeStyle = 'rgba(241,247,244,0.28)'; g.lineWidth = 1.5;
        [1, 0.5].forEach(f => { g.beginPath(); g.arc(c, c, R * f, 0, Math.PI * 2); g.stroke(); });
        const fwd = V.fwd.set(0, 0, -1).applyQuaternion(yo.quat);
        const rumbo = Math.atan2(fwd.x, -fwd.z); // 0 = norte (-Z)
        const aRadar = (x, z) => {
            const dx = x - yo.pos.x, dz = z - yo.pos.z;
            const cs = Math.cos(-rumbo), sn = Math.sin(-rumbo);
            const rx = dx * cs - dz * sn, rz = dx * sn + dz * cs;
            let px = rx / alcance * R, py = rz / alcance * R;
            const l = Math.hypot(px, py);
            if (l > R - 4) { px *= (R - 4) / l; py *= (R - 4) / l; }
            return [c + px, c + py];
        };
        // Límite de la arena
        g.strokeStyle = 'rgba(255,196,107,0.55)';
        g.beginPath();
        for (let i = 0; i <= 48; i++) { const a = i / 48 * Math.PI * 2; const [x, y] = aRadar(Math.cos(a) * RADIO_ARENA, Math.sin(a) * RADIO_ARENA); i ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.stroke();
        todosLosPilotosVisibles().forEach(p => {
            if (p.muerto) return;
            const rival = p.esBot ? esRivalDe(p.equipo, yo.equipo) : p.esRival;
            const [x, y] = aRadar(p.pos.x, p.pos.z);
            g.fillStyle = rival ? '#ff5f55' : '#74e4dc';
            const arriba = p.pos.y > yo.pos.y + 60, abajo = p.pos.y < yo.pos.y - 60;
            g.beginPath();
            if (arriba) { g.moveTo(x, y - 5); g.lineTo(x + 4.5, y + 3.5); g.lineTo(x - 4.5, y + 3.5); }
            else if (abajo) { g.moveTo(x, y + 5); g.lineTo(x + 4.5, y - 3.5); g.lineTo(x - 4.5, y - 3.5); }
            else g.arc(x, y, 4, 0, Math.PI * 2);
            g.fill();
        });
        if (condor && condor.mesh && !condor.capturado) {
            const [x, y] = aRadar(condor.mesh.position.x, condor.mesh.position.z);
            g.fillStyle = '#ffd54f';
            g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x + 6, y); g.lineTo(x, y + 6); g.lineTo(x - 6, y); g.closePath(); g.fill();
        }
        g.fillStyle = '#eaf2fb';
        g.beginPath(); g.moveTo(c, c - 7); g.lineTo(c + 5, c + 5); g.lineTo(c, c + 2); g.lineTo(c - 5, c + 5); g.closePath(); g.fill();
    }

    function tablaOrdenada() {
        const filas = Object.keys(marcador).map(n => Object.assign({ nombre: n, esLocal: n === cfg.nombreLocal }, marcador[n]));
        filas.sort((a, b) => b.derribos - a.derribos || a.muertes - b.muertes || a.nombre.localeCompare(b.nombre));
        let pos = 0, previo = null;
        filas.forEach((f, i) => {
            if (!previo || f.derribos !== previo.derribos || f.muertes !== previo.muertes) pos = i + 1;
            f.posicion = pos;
            previo = f;
        });
        return filas;
    }

    function htmlTabla() {
        const equipos = cfg.modalidad === 'Multijugador_2v2_Arena';
        return `<h3>${equipos ? `Equipo A ${puntosEquipo(1)} – ${puntosEquipo(2)} Equipo B` : 'Marcador'}</h3>` + tablaOrdenada().map(f => `
            <div class="fila ${f.esLocal ? 'propia' : ''} ${equipos ? (f.equipo === 1 ? 'equipo-a' : 'equipo-b') : ''} ${f.salio ? 'salio' : ''}">
                <span>${f.posicion}º</span><span class="n">${escapar(f.nombre)}${f.esBot ? ' <small>IA</small>' : ''}${f.salio ? ' <small>salió</small>' : ''}</span>
                <span><strong>${f.derribos}</strong> ${f.derribos === 1 ? 'derribo' : 'derribos'}</span><span>${f.muertes} ${f.muertes === 1 ? 'caída' : 'caídas'}</span>
            </div>`).join('');
    }

    function alertas(fuera) {
        const el = dom['arena-alerta'];
        if (!el || !yo) return;
        let texto = '';
        if (!yo.muerto && !terminado) {
            const fwd = V.fwd.set(0, 0, -1).applyQuaternion(yo.quat);
            const altura = yo.pos.y - alturaSuelo(yo.pos.x, yo.pos.z);
            if (!mundo.bioma.espacio && altura < 70 && fwd.y < 0.05) texto = '¡Altitud baja! Sube el morro (S)';
            else if (fuera) texto = 'Fuera de la zona de combate: volviendo';
        }
        el.textContent = texto;
        el.classList.toggle('oculta', !texto);
        if (texto && texto.startsWith('¡Altitud')) {
            yo._alarma = (yo._alarma || 0) - (1 / 60);
            if (yo._alarma <= 0) { yo._alarma = 0.6; S.sonar('alarma'); }
        }
    }

    function contenidoPaquete(p) {
        try { const x = JSON.parse(p.contenido || '{}'); return x && typeof x === 'object' ? x : {}; } catch (_) { return {}; }
    }
    function pilotoPorNombre(nombre) {
        if (yo && nombre === cfg.nombreLocal) return yo;
        return Object.values(remotos).find(r => r.nombre === nombre) || bots.find(b => b.nombre === nombre);
    }
    function emitirSenal(tipo) {
        if (!yo || yo.muerto || terminado || menuAbierto || tiempoPartida - ultimoPing < 1 || !['marcar', 'ayuda', 'retirada'].includes(tipo)) return;
        ultimoPing = tiempoPartida;
        const punto = tipo === 'marcar' && objetivoFijado ? objetivoFijado.p.pos : yo.pos;
        const contenido = { tipo, x: punto.x, y: punto.y, z: punto.z };
        mostrarSenal(cfg.nombreLocal, contenido);
        enviarRed('senalTacticaRed', { contenido: JSON.stringify(contenido) });
    }
    function mostrarSenal(nombre, contenido) {
        const etiquetas = { marcar: '⊕ Objetivo señalado', ayuda: '! Solicita ayuda', retirada: '↶ Retirada' };
        if (!etiquetas[contenido.tipo] || ![contenido.x, contenido.y, contenido.z].every(Number.isFinite)) return;
        senales = senales.filter(s => s.nombre !== nombre);
        senales.push({ nombre, ...contenido, hasta: tiempoPartida + 6 });
        avisar(`${nombre}: ${etiquetas[contenido.tipo]}`, 'info', 2.4);
        evento('senal', contenido.tipo);
    }
    function actualizarSenales() { senales = senales.filter(s => s.hasta >= tiempoPartida); }
    function procesarTactica(p) {
        const contenido = contenidoPaquete(p);
        if (p.tipo === 'RESUMED') {
            if (cfg.esHost) enviarRed('instantaneaPartidaRed', { contenido: JSON.stringify({
                destino: p.piloto, modo: cfg.modalidad, tiempoRestante, marcador: textoMarcador(false),
                equiposRecuperados: [...equiposRecuperados]
            }) });
            avisar('Conexión recuperada · sincronizando partida', 'info', 2);
        } else if (p.tipo === 'SNAPSHOT' && p.esHost === true && contenido.destino === cfg.nombreLocal && contenido.modo === cfg.modalidad) {
            const m = leerMarcador(contenido.marcador);
            Object.entries(m.filas).forEach(([nombre, fila]) => Object.assign(entradaMarcador(nombre), fila));
            if (Number.isFinite(contenido.tiempoRestante)) tiempoRestante = contenido.tiempoRestante;
            equiposRecuperados = new Set(contenido.equiposRecuperados || []);
            ultimoMarcadorRecibido = relojRed;
        } else if (p.tipo === 'TACTICAL') {
            const aliado = pilotoPorNombre(p.piloto);
            if (aliado && aliado.equipo === yo.equipo && cfg.modalidad !== 'Multijugador_Deathmatch') mostrarSenal(p.piloto, contenido);
        } else if (p.tipo === 'REVIVEREQ' && cfg.esHost) autorizarRecuperacion(p.piloto, contenido.objetivo);
        else if (p.tipo === 'REVIVE' && p.esHost === true) aplicarRecuperacion(contenido);
    }
    function autorizarRecuperacion(actor, nombreObjetivo) {
        if (terminado || cfg.modalidad !== 'Multijugador_2v2_Arena') return false;
        const a = pilotoPorNombre(actor), b = pilotoPorNombre(nombreObjetivo);
        if (!a || !b || a === b || a.muerto || !b.muerto || a.equipo !== b.equipo || equiposRecuperados.has(a.equipo) || a.pos.distanceTo(b.pos) > 90) {
            canalesRecuperacion.delete(actor); return false;
        }
        let canal = canalesRecuperacion.get(actor);
        if (!canal || canal.objetivo !== nombreObjetivo || tiempoPartida - canal.ultimo > 0.5) canal = { objetivo: nombreObjetivo, inicio: tiempoPartida, ultimo: tiempoPartida };
        canal.ultimo = tiempoPartida; canalesRecuperacion.set(actor, canal);
        if (tiempoPartida - canal.inicio < 3) return false;
        equiposRecuperados.add(a.equipo); canalesRecuperacion.delete(actor);
        const contenido = { objetivo: nombreObjetivo, actor, equipo: a.equipo };
        aplicarRecuperacion(contenido);
        enviarRed('recuperarCompaneroRed', { contenido: JSON.stringify(contenido) });
        return true;
    }
    function aplicarRecuperacion(contenido) {
        const p = pilotoPorNombre(contenido.objetivo);
        if (!p || !p.muerto || p.equipo !== contenido.equipo) return;
        equiposRecuperados.add(p.equipo);
        if (p === yo || p.esBot) {
            const pos = p.pos.clone();
            reaparecer(p, p === yo);
            p.pos.copy(pos);
            if (!mundo.bioma.espacio) p.pos.y = Math.max(p.pos.y, alturaSuelo(p.pos.x, p.pos.z) + 50);
            p.vida = Math.max(1, Math.round(p.vidaMax * 0.35)); p.escudo = 0; p.invulnerable = 2;
            p.mesh.position.copy(p.pos);
        } else { p.muerto = false; p.mesh.visible = true; }
        evento('rescate', 'equipo', 1, { detalle: `${contenido.actor} → ${contenido.objetivo}` });
        avisar(`${contenido.objetivo} vuelve al combate · rescate del equipo utilizado`, 'exito', 3);
    }
    function actualizarRecuperacion(dt) {
        esperaSolicitud -= dt;
        if (!E || !E.accion('rescatar') || esperaSolicitud > 0 || !yo || yo.muerto || menuAbierto || terminado || cfg.modalidad !== 'Multijugador_2v2_Arena' || equiposRecuperados.has(yo.equipo)) return;
        const aliado = [...Object.values(remotos), ...bots].filter(p => p.muerto && p.equipo === yo.equipo && p.pos.distanceTo(yo.pos) <= 90).sort((a, b) => a.pos.distanceTo(yo.pos) - b.pos.distanceTo(yo.pos))[0];
        if (!aliado) return;
        esperaSolicitud = 0.2;
        if (cfg.esHost) autorizarRecuperacion(cfg.nombreLocal, aliado.nombre);
        else enviarRed('solicitudRecuperacionRed', { contenido: JSON.stringify({ objetivo: aliado.nombre }) });
        feedback(`Recuperando a ${aliado.nombre} · mantén ${E.etiqueta('rescatar')} durante 3 s`);
    }

    // ========================================================================
    // CICLO DE LA PARTIDA
    // ========================================================================
    function iniciar(config, servicios) {
        if(config.modalidad==='ControlDelCielo') {
            detener();S=servicios;if(E)E.modo('arena');
            opcionesArena=E?(E.lectura?E.lectura():E.configuracion()):{};
            control=window.ControlCielo3D.crear(config,{...servicios,leerEntrada:()=>leerEntrada(true)});return;
        }
        S = servicios;
        THREE = S.THREE;
        if (!V) {
            V = {
                fwd: new THREE.Vector3(), up: new THREE.Vector3(), der: new THREE.Vector3(), obj: new THREE.Vector3(), cruz: new THREE.Vector3(),
                tmp: new THREE.Vector3(), proy: new THREE.Vector3(), camPos: new THREE.Vector3(), camUp: new THREE.Vector3(0, 1, 0),
                q: new THREE.Quaternion(), q2: new THREE.Quaternion(), EJE_X: new THREE.Vector3(1, 0, 0), EJE_Y: new THREE.Vector3(0, 1, 0), EJE_Z: new THREE.Vector3(0, 0, 1)
            };
        }
        detener();
        activo = true;
        if (E) E.modo('arena');
        opcionesArena = E ? (E.lectura ? E.lectura() : E.configuracion()) : {};
        acumulado = 0; tiempoSimulacion = 0;
        eventosCombate = []; metricas = { evasionesExitosas: 0, poderesUsados: 0, suministrosRecogidos: 0, danioPorCategoria: {} };
        historialDanio = new Map(); asistencias = new Map(); senales = []; ultimoPing = -10;
        canalesRecuperacion = new Map(); equiposRecuperados = new Set(); esperaSolicitud = 0;
        ultimoReloj = 0;
        terminado = false;
        menuAbierto = false;
        mostrarTabla = false;
        const mp = config.multijugador || {};
        const entrenamiento = config.entrenamiento || {};
        cfg = {
            modalidad: config.modalidad,
            mapa: config.nivel || 1,
            nombreLocal: mp.nombreLocal || 'Piloto',
            esHost: mp.esHost !== false,
            pilotos: mp.pilotos || {},
            limiteDerribos: mp.limiteDerribos || 10,
            duracion: mp.duracionSeg || 300,
            invertirCabeceo: !!mp.invertirCabeceo,
            poder: config.poder || 'PODER_EMP',
            variantePoder: !mp.clasificatoria && ['rapido', 'potente'].includes(config.variantePoder) ? config.variantePoder : 'equilibrado',
            practica: Object.keys(mp.pilotos || {}).length === 0,
            entrenamiento: !!mp.entrenamiento || Object.keys(mp.pilotos || {}).length === 0,
            dificultadIA: mp.dificultadIA || 'normal',
            objetivosPractica: mp.objetivosPractica || 'combate',
            clasificatoria: !!mp.clasificatoria
        };
        if(config.modalidad==='CampanaIntercepcion'){
            misionVuelo={estado:window.CampanaVueloCondor.crear(),blanco:null,oleada:0,aro:null};
            cfg.mapa=2;cfg.duracion=window.CampanaVueloCondor.definicion.duracion;cfg.entrenamiento=false;cfg.practica=true;cfg.clasificatoria=false;cfg.esHost=true;cfg.pilotos={};
        }
        tiempoRestante = cfg.duracion;
        tiempoPartida = 0;
        tiempoEnvioRed = 0;
        tiempoEnvioMarcador = 0;
        relojRed = 0;
        siguienteSonidoFirmaRemota = 0;
        ultimoMarcadorRecibido = 0;
        marcador = {};
        bajasVistas = new Set();
        feed = [];
        estadisticas = { disparos: 0, impactos: 0 };
        secuenciaMuerte = 0;
        trauma = 0;
        objetivoFijado = null;
        selectorBlancos = window.BlancosCondor.crear();
        botonObjetivoPrevio = false;
        huboRivales = false;
        tiempoSinRivales = 0;
        bonusMonedas = 0;
        cargasMaximas = 0;
        rarezasVistas = [];
        limpiarPoderesArena();

        mundo = construirMundo(cfg.mapa,!!misionVuelo);
        S.scene.add(mundo.grupo);
        aplicarAmbiente();
        // Si la carga ya resolvió este mundo no hace nada; si no, termina antes del primer fotograma.
        if (window.AmbienteVueloCondor) window.AmbienteVueloCondor.preparar(S, mundo);
        if(!mundo.realista&&window.AtmosferaCondor)mundo.atmosfera=window.AtmosferaCondor.crear(THREE,mundo);
        S.camera.far = mundo.realista?30000:9000;
        S.camera.near = 0.5;
        S.camera.fov = 64;
        S.camera.updateProjectionMatrix();

        if (window.EfectosVueloCondor) {
            const l = mundo.realista && window.LuzCieloCondor ? window.LuzCieloCondor.paleta(mundo) : null;
            fx = window.EfectosVueloCondor.crear(THREE, { padre: S.scene, calidad: () => S.calidadGrafica ? S.calidadGrafica() : 'alta', preferencias, luces: S.luces,
                luz: l ? { sol: mundo.direccionSol, color: l.luz, ambiente: l.ambiente, aire: l.horizonte } : undefined,
                altura: alturaSuelo, nivelAgua: mundo.bioma.agua && !mundo.bioma.agua.lava ? mundo.bioma.agua.y : -1e5 });
        }

        // Equipo de cada piloto según la sala
        const equipoLocal = mp.equipoLocal || 1;
        const em = entradaMarcador(cfg.nombreLocal);
        em.equipo = equipoLocal;
        em.mmr = mp.mmrLocal || 1000;
        Object.keys(cfg.pilotos).forEach(n => { const e = entradaMarcador(n); e.equipo = cfg.modalidad === 'Multijugador_Deathmatch' ? 1 : (cfg.pilotos[n].equipo || 2); e.mmr = cfg.pilotos[n].mmr || 1000; });

        const competitivo = cfg.clasificatoria && !cfg.practica;
        const baseRank = baseCompetitiva(config.modeloId);
        yo = crearPiloto({
            nombre: cfg.nombreLocal, nave: config.modeloId, color: config.colorSkin, personalizacion: config.personalizacion, equipo: equipoLocal, indice: 0,
            vidaMax: competitivo ? baseRank.vidaMax : Math.round((config.vidaMax || 120) * 1.6), escudoMax: competitivo ? baseRank.escudoMax : Math.round((config.escudoMax || 50) * 1.6),
            factorVel: competitivo ? 1 : (config.velocidad || 21) / 21, factorCadencia: competitivo ? 1 : config.cadenciaFactor || 1
        });
        if (competitivo) {
            yo.perfil = baseRank.perfil;
        }
        yo.cargaPoder = 60;
        if(misionVuelo){yo.pos.fromArray(window.CampanaVueloCondor.definicion.salida);yo.quat.identity();yo.mesh.position.copy(yo.pos);yo.mesh.quaternion.copy(yo.quat);}
        const tipoLeccion=entrenamiento.objetivos;
        leccionVuelo=cfg.practica&&config.practicaAvion&&['energia',...FOR.tipos].includes(tipoLeccion)?(tipoLeccion==='energia'?PIL.crearPractica():FOR.crear(tipoLeccion)):null;
        ultimoAvisoEnergia=-10;
        if(leccionVuelo) {yo.pos.y=Math.max(yo.pos.y,700);yo.mesh.position.copy(yo.pos);}
        if(leccionVuelo?.tipo==='persecucion'){crearInstructor();reiniciarLeccion(yo,'persecucion');yo.mesh.position.copy(yo.pos);yo.mesh.quaternion.copy(yo.quat);}
        V.camPos.copy(yo.pos).addScaledVector(V.tmp.set(0, 0, 1).applyQuaternion(yo.quat), 22).y += 6;
        V.camUp.set(0, 1, 0);

        // Pilotos IA de práctica (todos rivales en deathmatch; aliados/rivales en 2 vs 2)
        let ia = misionVuelo?[]:(mp.rivalesIA || []).concat(mp.aliadosIA || []);
        if (cfg.practica && config.practicaAvion) {
            cfg.entrenamiento = true;
            cfg.dificultadIA = entrenamiento.dificultad || cfg.dificultadIA;
            cfg.objetivosPractica = entrenamiento.objetivos || cfg.objetivosPractica;
            if(leccionVuelo) cfg.objetivosPractica='vuelo';
            if (cfg.objetivosPractica === 'vuelo') ia = [];
            else if (!ia.length) ia = Array.from({ length: Math.max(1, Math.min(8, Number(entrenamiento.cantidad) || 2)) }, (_, i) => ({ nombre: `Entrenador ${i + 1}`, nave: 'NAVE_CONDOR_X', color: 0xff7540, equipo: 2 }));
        }
        ia.forEach((b, i) => {
            const equipo = cfg.modalidad === 'Multijugador_Deathmatch' ? 1 : (b.equipo || ((mp.aliadosIA || []).includes(b) ? equipoLocal : (equipoLocal === 1 ? 2 : 1)));
            const bot = crearBot({ nombre: b.nombre, nave: b.nave, color: b.color, equipo }, i + 1);
            if (cfg.practica && config.practicaAvion) {
                bot.pos.copy(yo.pos).addScaledVector(V.fwd.set(0, 0, -1).applyQuaternion(yo.quat), 250 + i * 45)
                    .addScaledVector(V.der.set(1, 0, 0).applyQuaternion(yo.quat), (i - (ia.length - 1) / 2) * 45);
                if (!mundo.bioma.espacio) bot.pos.y = Math.max(bot.pos.y, alturaSuelo(bot.pos.x, bot.pos.z) + 60);
                bot.mesh.position.copy(bot.pos); bot.posicionPractica = bot.pos.clone();
                if (cfg.objetivosPractica === 'estaticos') bot.vel = 0;
            }
            bots.push(bot);
        });

        if (cfg.entrenamiento) yo.cargaPoder = 100;
        bots.concat(yo).forEach(fijarPose);
        prepararMisiles();
        construirHud();
        if(misionVuelo){
            const aro=new THREE.Mesh(new THREE.TorusGeometry(55,.8,6,64),new THREE.MeshBasicMaterial({color:0xffc46b,transparent:true,opacity:.7,depthWrite:false,fog:false}));
            mundo.grupo.add(aro);misionVuelo.aro=aro;
        }
        if(!leccionVuelo&&!misionVuelo) prepararRarezas(window.__rarezasForzadas || null);
        // Las reglas se muestran en el cartel de inicio (interfaz.js → mostrarIntroMision)
    }

    let ultimoReloj = 0;
    // Reloj de red: avanza como mucho 0,25 s por fotograma, así un atasco de NUESTRO equipo (un
    // fotograma de varios segundos) no hace creer que los demás dejaron de responder
    let relojRed = 0;

    // dtReloj: tiempo real transcurrido. El reloj de la partida, el marcador y los latidos de red van en
    // tiempo real; la física, en pasos de como máximo 50 ms. Antes todo iba en tiempo de simulación y, en
    // un equipo lento (pocos FPS), el anfitrión enviaba el marcador tan de tarde en tarde que los demás
    // creían que se había ido.
    function actualizar(dt, elapsed, dtReloj) {
        if(control){opcionesArena=E?(E.lectura?E.lectura():E.configuracion()):{};control.actualizar(dt);return;}
        if (!activo) return;
        opcionesArena = E ? (E.lectura ? E.lectura() : E.configuracion()) : {};
        const ahoraReloj = performance.now();
        if((leccionVuelo||misionVuelo)&&menuAbierto) {ultimoReloj=ahoraReloj;S.motorAudio(false,0,false,yo&&yo.nave);return;}
        if (dtReloj === undefined) dtReloj = ultimoReloj ? Math.min(1, (ahoraReloj - ultimoReloj) / 1000) : dt;
        ultimoReloj = ahoraReloj;
        relojRed += Math.min(dtReloj, 0.25);
        dt = Math.min(Math.max(dtReloj, 0), 0.5);
        if(!misionVuelo)tiempoPartida += dtReloj;
        if (!terminado && !misionVuelo) {
            tiempoRestante -= dtReloj;
            if (cfg.esHost) {
                comprobarFinAnfitrion();
                tiempoEnvioMarcador -= dtReloj;
                if (tiempoEnvioMarcador <= 0 && !terminado) { tiempoEnvioMarcador = 1; enviarMarcador(false); }
            } else {
                // Sin noticias del anfitrión: la partida termina con el marcador conocido
                const sinAnfitrion = relojRed - ultimoMarcadorRecibido > 32;
                if (tiempoRestante < -32 || sinAnfitrion) terminarPartida(sinAnfitrion ? 'SIN_ANFITRION' : 'LIMITE');
            }
            // Todos los rivales se fueron
            const quedanRivales = Object.keys(remotos).some(k => remotos[k].esRival) || bots.some(b => esRivalDe(b.equipo, yo.equipo));
            if (huboRivales && !quedanRivales) {
                tiempoSinRivales += dtReloj;
                if (tiempoSinRivales > 3) terminarPartida('ABANDONO_RIVAL');
            } else tiempoSinRivales = 0;
        }

        const botonObjetivo = !!(E && E.boton('objetivo'));
        if(botonObjetivo&&!botonObjetivoPrevio&&!menuAbierto&&!terminado)buscarObjetivo(true);
        botonObjetivoPrevio=botonObjetivo;
        // Cámara lenta breve: solo contra la IA y solo escala la simulación, nunca el reloj de red.
        camaraLenta = Math.max(0, camaraLenta - dtReloj); enfasis = Math.max(0, enfasis - dtReloj * 1.4);
        const ritmo = camaraLenta > 0 ? .3 : 1;
        if (!terminado) pasosFijos(dtReloj * ritmo, simularPaso);
        dibujarPilotos(dt * ritmo);
        actualizarSenales(dt);
        actualizarAtmósferaVisual(dt);
        if (!terminado && yo && !yo.muerto && window.MusicaCondor) actualizarMusica(dt);
        actualizarCamara(dt, elapsed);
        if(mundo.paisaje)mundo.paisaje.actualizar(dt,S.camera,S.preferenciasVisuales?S.preferenciasVisuales():preferencias(),S.calidadGrafica?S.calidadGrafica():'alta');
        if(mundo.cieloVolumetrico)mundo.cieloVolumetrico.actualizar(dt,S.camera,S.preferenciasVisuales?S.preferenciasVisuales():preferencias(),S.calidadGrafica?S.calidadGrafica():'alta',S.renderer);
        if(mundo.vida)mundo.vida.actualizar(dt,S.camera,S.preferenciasVisuales?S.preferenciasVisuales():preferencias(),S.calidadGrafica?S.calidadGrafica():'alta');
        if (fx) fx.actualizar(dt * ritmo, S.camera);
        actualizarOptica(dt);
        if(mundo.atmosfera)mundo.atmosfera.actualizar(dt,S.camera,S.scene.fog,S.calidadGrafica?S.calidadGrafica():'alta',S.preferenciasVisuales?S.preferenciasVisuales():preferencias());
        actualizarHud(dt);
        if (!mundo.realista && mundo.agua && mundo.bioma.agua && mundo.bioma.agua.lava) mundo.agua.material.emissiveIntensity = 0.8 + (preferencias().reducirDestellos ? 0 : Math.sin(elapsed * 0.6) * 0.035);
        if (mundo.cielo) mundo.cielo.position.copy(S.camera.position);
        S.motorAudio(!terminado && yo && !yo.muerto, yo ? Math.min(1.4, yo.vel / (yo.perfil.crucero * yo.factorVel)) : 0, yo && (yo.turboActivo || yo.tonel > 0), yo && yo.nave,
            yo ? { g: yo.fuerzaG, interior: VISTAS[vistaCamara].dist < 0, rasante: mundo.bioma.espacio ? 0 : 1 - limitar((yo.pos.y - alturaSuelo(yo.pos.x, yo.pos.z)) / 90, 0, 1) } : undefined);
        const quema = !!(yo && !yo.muerto && yo.turboActivo);
        if (quema && !turboAntes) S.sonar('poscombustion'); turboAntes = quema;
    }

    // La música sigue la pelea: patrulla, combate, vida crítica o duelo con un as. Con inercia, para no saltar.
    let tensionMusical = 0, turboAntes = false;
    function actualizarMusica(dt) {
        let cerca = 0, as = false;
        for (const p of todosLosPilotosVisibles()) {
            if (p === yo || p.muerto || (p.equipo && p.equipo === yo.equipo)) continue;
            const d = p.pos.distanceTo(yo.pos); cerca = Math.max(cerca, 1 - limitar((d - 250) / 1400, 0, 1)); if (p.as && d < 1500) as = true;
        }
        const blanco = limitar(cerca * .7 + (sacudidaReciente() ? .35 : 0), 0, 1), k = blanco > tensionMusical ? .9 : .14;
        tensionMusical += (blanco - tensionMusical) * (1 - Math.exp(-k * dt));
        window.MusicaCondor.intensidad?.(tensionMusical);
        const critica = yo.vida < yo.vidaMax * .25;
        window.MusicaCondor.escena(critica ? 'peligro' : as ? 'as' : tensionMusical < .12 && !cfgCompetitiva() ? 'vuelo' : 'combate');
    }
    const cfgCompetitiva = () => !(cfg && cfg.practica);
    const sacudidaReciente = () => trauma > .12 || (yo && (yo.invulnerable > 0 ? false : yo.vida < yo.vidaMax * .5));

    // Lo que la cámara "siente" del vuelo: velocidad, golpes y fuerza G. Solo afecta a la imagen.
    let destelloVuelo = 0;
    function actualizarOptica(dt) {
        const A = window.AmbienteVueloCondor;
        if (!A) return;
        destelloVuelo = Math.max(0, destelloVuelo - dt * 2.6);
        const vivo = yo && !yo.muerto && !terminado, crucero = yo ? yo.perfil.crucero * yo.factorVel : 1;
        A.seguir(S, mundo, dt, {
            yo: vivo ? yo : null, pilotos: todosLosPilotosVisibles().concat(vivo ? [yo] : []),
            velocidad: vivo ? limitar((yo.vel / crucero - 1.02) * 1.7, 0, 1) : 0,
            dano: vivo ? limitar(1 - yo.vida / yo.vidaMax * 2.6, 0, .85) : 0,
            desmayo: vivo ? limitar(((yo.fuerzaG || 1) - 6.6) / 5, 0, .7) : 0,
            destello: destelloVuelo, altura: alturaSuelo
        });
    }

    function simularPaso(dt, elapsed) {
        if (terminado || !activo) return;
        const ent = suavizarEntrada(leerEntrada(), dt);
        if (yo) {
            yo.antesPos.copy(yo.pos); yo.antesQuat.copy(yo.quat); yo.mandos = ent;
            if (yo.muerto) {
                yo.tiempoMuerto += dt;
                // Latido mientras está caído: el anfitrión no lo da por desconectado
                yo._latido = (yo._latido || 0) - dt;
                if (yo._latido <= 0) { yo._latido = 0.5; enviarRed('espectadorRed', { objetivo: yo.ultimoKiller || '', dano: secuenciaMuerte }); }
                if (!misionVuelo && yo.tiempoMuerto >= (cfg.modalidad === 'Multijugador_2v2_Arena' ? 8 : SEG_REAPARICION) && !terminado) reaparecer(yo, true);
            } else {
                if (yo.invulnerable > 0) yo.invulnerable -= dt;
                if (yo.tiempoAtacante > 0) yo.tiempoAtacante -= dt;
                if (yo.cooldownDisparo > 0) yo.cooldownDisparo -= dt;
                if (yo.poder && yo.poder.tiempo > 0) { yo.poder.tiempo -= dt; if (yo.poder.tiempo <= 0) S.sonar('fin_poder'); }
                yo.cargaPoder = Math.min(100, (yo.cargaPoder || 0) + dt * 2.2 * (yo.perfil.factorCarga || 1));
                const fuera = asistenciaLimites(yo, ent);
                if(instructorVuelo)actualizarInstructor(dt);
                simularVuelo(yo, ent, dt);
                if(leccionVuelo&&!menuAbierto){
                    if(leccionVuelo.tipo==='persecucion'){
                        const distancia=yo.pos.distanceTo(instructorVuelo.pos);
                        const alineacion=V.fwd.set(0,0,-1).applyQuaternion(yo.quat).dot(V.tmp.copy(instructorVuelo.pos).sub(yo.pos).normalize());
                        FOR.persecucion(leccionVuelo,dt,distancia,alineacion,yo.vel-instructorVuelo.vel,yo.turbo);
                    }else if(leccionVuelo.tipo==='evasion')actualizarEvasionVuelo(dt);
                    else PIL.avanzarPractica(leccionVuelo,yo,dt);
                }
                const choque = rozarSuperficie(yo) ? null : detectarChoque(yo);
                if (choque && !(yo.invulnerable > 0 && mundo.bioma.espacio)) morirLocal('', choque);
                else {
                    yo.mesh.position.copy(yo.pos);
                    yo.mesh.quaternion.copy(yo.quat);
                    if (ent.disparo) dispararLocal();
                    // Daño por salir demasiado de la arena
                    if (Math.hypot(yo.pos.x, yo.pos.z) > RADIO_ARENA + 380) {
                        const dano = danoPorLimites(yo, dt);
                        if (dano > 0) recibirDano(dano, '', 'limites');
                    } else yo.danoLimites = 0;
                }
                alertas(fuera);
                efectosAvion(yo, dt);
            }
            tiempoEnvioRed -= dt;
            if (tiempoEnvioRed <= 0) { tiempoEnvioRed = 0.05; if (!yo.muerto) enviarEstado(); }
        }

        buscarObjetivo();
        for (const id in remotos) { const q = remotos[id]; q.antesPos.copy(q.pos); q.antesQuat.copy(q.quat); }
        actualizarRemotos(dt);
        bots.forEach(b => {
            b.antesPos.copy(b.pos); b.antesQuat.copy(b.quat);
            const x = b.pos.x, y = b.pos.y, z = b.pos.z;
            actualizarBot(b, dt);
            // La reaparición teletransporta al piloto: solo cuenta el vuelo real
            const tramo = Math.hypot(b.pos.x - x, b.pos.y - y, b.pos.z - z);
            if (tramo < 60) estadIA.recorrido += tramo;
        });
        actualizarProyectiles(dt);
        if (yo) { actualizarMisiles(dt, ent); actualizarAudacia(dt); }
        actualizarPoderesArena(dt, elapsed);
        actualizarRarezas(dt, elapsed);
        S.actualizarParticulas(dt);
        actualizarRecuperacion(dt);
        if(misionVuelo)actualizarMisionVuelo(dt);
    }

    function actualizarMisionVuelo(dt){
        const M=window.CampanaVueloCondor,e=misionVuelo.estado,baliza=M.baliza(e);
        M.avanzar(e,dt,{muerto:yo.muerto,objetivoMuerto:!!misionVuelo.blanco?.muerto,distanciaBaliza:baliza?yo.pos.distanceTo(V.tmp.fromArray(baliza)):Infinity});
        tiempoPartida=e.segundos;tiempoRestante=e.restante;
        if(e.oleada!==misionVuelo.oleada){
            bots.forEach(eliminarPiloto);bots=[];
            misionVuelo.oleada=e.oleada;
            const ruta=M.rutaBlanco(e.oleada,0);
            // Cada oleada sube el listón: escoltas ligeras, cazas furtivos y, al final, los ases.
            const O=[{enlace:'NAVE_F22',escolta:['NAVE_F35','NAVE_F35'],vida:110,escudo:30},{enlace:'NAVE_B2',escolta:['NAVE_SU57','NAVE_J20'],vida:120,escudo:40},{enlace:'NAVE_VALKIRIA',escolta:['NAVE_HALCON','NAVE_SU57'],vida:150,escudo:60,as:true}][Math.min(2,Math.max(0,e.oleada-1))];
            const blanco=crearBot({nombre:`Enlace Obsidiana ${e.oleada}`,nave:O.enlace,color:0xff7540,equipo:2,vidaMax:110,escudoMax:30},1);
            blanco.rolMision='enlace';blanco.pos.set(ruta.x,ruta.y,ruta.z);fijarPose(blanco);misionVuelo.blanco=blanco;bots.push(blanco);
            selectorBlancos.restablecer();selectorBlancos.elegir([{id:blanco.nombre,rival:true,distancia:blanco.pos.distanceTo(yo.pos),angulo:0}]);
            for(let i=0;i<2;i++){
                const escolta=crearBot({nombre:O.as?['As Supay','As Anchancho'][i]:`Escolta ${e.oleada}-${i+1}`,nave:O.escolta[i],color:O.as?0xff2f55:0xb86cff,equipo:2,vidaMax:O.vida,escudoMax:O.escudo},i+2);
                if(O.as){escolta.as=true;escolta.punteria=Math.min(.95,escolta.punteria+.12);}
                escolta.pos.set(ruta.x+(i?80:-80),ruta.y+60,ruta.z+100);fijarPose(escolta);bots.push(escolta);
            }
            avisar(O.as?'Torre Killa: último enlace con dos ases de escolta. Usa el relieve y las bengalas.':`Torre Killa: enlace ${e.oleada} localizado. Intercepta antes de ${M.definicion.ventana} s.`,O.as?'aviso':'info',4);
            S.sonar(O.as?'oleada_as':'oleada');
        }
        if(e.final)terminarPartida(e.motivo);
    }

    function actualizarHudMision(){
        const panel=dom['arena-mision'];if(!panel)return;
        panel.classList.toggle('oculta',!misionVuelo||terminado);
        const etiqueta=dom['arena-baliza'];etiqueta.classList.add('oculta');
        if(!misionVuelo)return;
        const M=window.CampanaVueloCondor,e=misionVuelo.estado;
        const textos={salida:'Torre Killa · cruza el punto de salida',rumbo:'Ala Inti · alcanza el siguiente sector',intercepcion:`Intercepta al enlace ${e.oleada} de 3`,regreso:'Torre Killa · regresa a la zona segura'};
        const fase=textos[e.fase]||'Operación finalizada';if(dom['arena-mision-fase'].textContent!==fase)dom['arena-mision-fase'].textContent=fase;
        dom['arena-mision-detalle'].textContent=e.fase==='intercepcion'?`${e.interceptados} / 3 interceptados · ${Math.ceil(e.ventana)} s antes de que escape · ${etiquetaVuelo('objetivo')} cambia objetivo`:`${e.interceptados} / 3 interceptados · acércate a menos de 180 m de la baliza`;
        const destino=M.baliza(e),aro=misionVuelo.aro;
        aro.visible=!!destino&&!terminado;
        if(destino){aro.position.fromArray(destino);aro.quaternion.copy(S.camera.quaternion);proyectar(aro.position,salidaProy);
            etiqueta.classList.remove('oculta');etiqueta.style.left=limitar(salidaProy.x,60,window.innerWidth-60)+'px';etiqueta.style.top=(salidaProy.detras?window.innerHeight*.7:limitar(salidaProy.y,170,window.innerHeight-130))+'px';
            etiqueta.textContent=`${salidaProy.detras?'↶ ':''}${e.fase==='regreso'?'REGRESO':'RUMBO'} · ${Math.round(yo.pos.distanceTo(aro.position))} m`;
        }
    }

    // El blanco persiste al maniobrar. La asistencia sigue limitada al cono de tiro.
    function buscarObjetivo(cambiar = false) {
        objetivoFijado = null;
        if (!yo || yo.muerto) { if(selectorBlancos)selectorBlancos.restablecer(); return; }
        if (!selectorBlancos) selectorBlancos = window.BlancosCondor.crear();
        const fwd = V.fwd.set(0, 0, -1).applyQuaternion(yo.quat);
        const candidatos = todosLosPilotosVisibles().map(p => {
            const rival = p.esBot ? esRivalDe(p.equipo, yo.equipo) : p.esRival;
            V.tmp.copy(p.pos).sub(yo.pos);
            const d = V.tmp.length();
            return { id:p.nombre, p, distancia:d, angulo:d>0?Math.acos(limitar(fwd.dot(V.tmp.divideScalar(d)),-1,1)):Math.PI, rival, muerto:p.muerto };
        });
        const mejor = selectorBlancos.elegir(candidatos,cambiar);
        if (!mejor) return;
        const p = mejor.p;
        const velocidad = V.obj.set(0, 0, -1).applyQuaternion(p.quat).multiplyScalar(p.vel);
        const relativa = V.tmp.copy(p.pos).sub(yo.pos);
        const cierre = V.der.copy(fwd).multiplyScalar(yo.vel).sub(velocidad).dot(relativa)/mejor.distancia;
        const t = window.BlancosCondor.interceptar(relativa,velocidad,VEL_LASER+yo.vel,VIDA_LASER);
        const punto = p.pos.clone().addScaledVector(velocidad,t||0);
        V.tmp.copy(punto).sub(yo.pos).normalize();
        const solucion=t!==null&&mejor.distancia<=DIST_FIJAR;
        objetivoFijado = { p, punto, distancia:mejor.distancia, cierre, tiempo:t, solucion, angulo:solucion?Math.acos(limitar(fwd.dot(V.tmp), -1, 1)):Math.PI };
    }

    function actualizarPanelBlanco() {
        const o=objetivoFijado, panel=dom['arena-blanco'];
        panel.classList.toggle('oculta',!yo||yo.muerto||terminado||!!leccionVuelo);
        const texto=(id,valor)=>{if(dom[id].textContent!==valor)dom[id].textContent=valor;};
        texto('arena-blanco-tecla',E?E.etiqueta('objetivo'):'T');
        texto('arena-blanco-nombre',o?o.p.nombre:'Sin objetivo');
        texto('arena-blanco-datos',o?`${Math.round(o.distancia)} m · ${o.cierre>=0?'Cierre':'Separación'} ${Math.round(Math.abs(o.cierre))} m/s`:'Busca un rival con la mira');
        texto('arena-blanco-solucion',o?(o.solucion?`Intercepción ${o.tiempo.toFixed(2)} s · alinea el círculo de tiro`:'Fuera de solución de cañón · acércate al blanco'):'Cambia de objetivo para buscar a tu alrededor');
        panel.classList.toggle('solucion',!!o?.solucion);
    }

    function terminarPartida(motivo) {
        if (terminado) return;
        // El anfitrión anuncia el resultado oficial varias veces (por si se pierde algún paquete)
        if (cfg.esHost) {
            const texto = textoMarcador(true);
            [0, 150, 320, 520, 800].forEach(ms => programarSesion(() => enviarRed('marcadorRed', { objetivo: texto, final: true }), ms));
        }
        terminado = true;
        mostrarTabla = false;
        const tabla = tablaOrdenada();
        const yoF = tabla.find(f => f.esLocal) || { derribos: 0, muertes: 0, posicion: tabla.length };
        let victoria, empate = false, marcadorEquipos = '';
        if (cfg.modalidad === 'Multijugador_2v2_Arena') {
            const mio = puntosEquipo(yo.equipo), suyo = puntosEquipo(yo.equipo === 1 ? 2 : 1);
            empate = mio === suyo;
            victoria = mio > suyo;
            marcadorEquipos = `${mio} – ${suyo}`;
        } else {
            const primeros = tabla.filter(f => f.posicion === 1);
            victoria = yoF.posicion === 1 && primeros.length === 1;
            empate = yoF.posicion === 1 && primeros.length > 1;
        }
        if (motivo === 'ABANDONO_RIVAL' && !empate) victoria = true;
        if(misionVuelo){victoria=misionVuelo.estado.victoria;empate=false;}
        if (dom['arena-reticula']) dom['arena-reticula'].classList.add('oculta');
        S.sonar(victoria ? 'poder' : 'peligro');
        avisar(victoria ? '¡Victoria!' : (empate ? 'Empate' : 'Fin de la partida'), victoria ? 'exito' : 'info', 2.5);

        const res = {
            modalidad: cfg.modalidad,
            nivelCampana: cfg.mapa,
            victoria, empate,
            posicion: yoF.posicion,
            tabla: tabla.map(f => ({ nombre: f.nombre, derribos: f.derribos, muertes: f.muertes, equipo: f.equipo, mmr: f.mmr, esLocal: f.esLocal, esBot: f.esBot, posicion: f.posicion })),
            marcadorEquipos,
            bajas: yoF.derribos,
            muertes: yoF.muertes,
            jefeDerrotado: false,
            disparos: estadisticas.disparos,
            impactos: estadisticas.impactos,
            comboMax: 1,
            puntaje: yoF.derribos * 450 + estadisticas.impactos * 25 + (victoria ? 1000 : 0),
            estrellas: misionVuelo?window.CampanaVueloCondor.informe(misionVuelo.estado,yo.vida/yo.vidaMax).estrellas:0,
            monedasExtra: cfg.entrenamiento || cfg.practica ? 0 : yoF.derribos * 30 + bonusMonedas,
            rarezas: rarezasVistas.slice(),
            cargasMaximas,
            tiempoMisionSegundos: Math.round(tiempoPartida),
            motivoFin: motivo === 'LIMITE' ? null : motivo,
            atacante: yo.ultimoKiller || '',
            fueEspectador: false,
            practica: !misionVuelo&&(cfg.entrenamiento || cfg.practica),
            operacion3d:misionVuelo?window.CampanaVueloCondor.informe(misionVuelo.estado,yo.vida/yo.vidaMax):null,
            asistencias: yoF.asistencias || 0,
            causaMuerte: yo.causaMuerte || '',
            ejercicioVuelo: informeLeccion(),
            metricas: JSON.parse(JSON.stringify(metricas)),
            eventos: eventosCombate.slice()
        };
        // Breve pausa para ver el final antes del informe
        programarSesion(() => {
            if (window.InterfazJuego && window.InterfazJuego.alTerminarPartida) window.InterfazJuego.alTerminarPartida(res);
        }, 1400);
    }

    function detener() {
        if(misionVuelo?.aro)liberarObjetoPropio(misionVuelo.aro);
        misionVuelo=null;
        objetivoFijado=null;selectorBlancos=null;botonObjetivoPrevio=false;
        if(control){control.detener();control=null;if(E){E.limpiar();E.modo('clasico');}}
        limpiarAmenazaVuelo();
        if(instructorVuelo){eliminarPiloto(instructorVuelo);instructorVuelo=null;}
        leccionVuelo = null;
        cancelarTemporizadores();
        if (!activo && !mundo) return;
        activo = false;
        if (E) { E.limpiar(); E.modo('clasico'); }
        acumulado = 0;
        limpiarPoderesArena();
        if(mundo&&mundo.atmosfera){mundo.atmosfera.liberar();mundo.atmosfera=null;}
        limpiarRarezas();
        proyectiles.forEach(liberarProyectil);
        proyectiles = [];
        Object.keys(remotos).forEach(k => eliminarPiloto(remotos[k]));
        remotos = Object.create(null);
        bots.forEach(eliminarPiloto);
        bots = [];
        if (yo) { eliminarPiloto(yo); yo = null; }
        misiles = null; mallasMisil.forEach(quitarMallaMisil); mallasMisil.clear();
        if (fx) { fx.liberar(); fx = null; }
        palanca.cabeceo = palanca.giro = 0; palanca.misil = palanca.bengalas = false;
        if (mundo && mundo.grupo.parent) mundo.grupo.parent.remove(mundo.grupo);
        if (S && window.AmbienteVueloCondor) window.AmbienteVueloCondor.salir(S);
        if (S && S.luces && S.luces.sol && mundo && mundo._sombraAntes !== undefined) S.luces.sol.castShadow = mundo._sombraAntes;
        if (S && S.camera) { S.camera.far = 280; S.camera.near = 0.1; S.camera.fov = 50; S.camera.up.set(0, 1, 0); S.camera.updateProjectionMatrix(); }
        const raiz = document.getElementById('hud-arena');
        if (raiz) { raiz.classList.add('oculta'); raiz.innerHTML = ''; }
        Object.keys(dom).forEach(k => { delete dom[k]; });
    }

    function alPulsarAccion(accion, abajo) {
        if(control)return control.accion(accion,abajo);
        if (!activo) return false;
        if (accion === 'marcador') { mostrarTabla = abajo; return true; }
        if (!abajo) { if (accion === 'poder') { soltarCargaArena(); return true; } return false; }
        if (accion === 'objetivo') { if(!menuAbierto&&!terminado) buscarObjetivo(true); return true; }
        if (accion === 'tonel') { tonelLocal(); return true; }
        if (accion === 'camara') { if (!menuAbierto && !terminado) cambiarVista(); return true; }
        if ((accion === 'misil' || accion === 'bengalas') && conMisiles()) return true; // se leen por flanco en la simulación
        if (accion === 'poder') { activarSuperpoder(); return true; }
        if (accion === 'pausa') { alternarMenu(); return true; }
        if (['ping', 'ayuda', 'retirada'].includes(accion)) { if (cfg.practica) return true; emitirSenal(accion === 'ping' ? 'marcar' : accion); return true; }
        return false;
    }

    function alPulsarTecla(codigo, abajo) {
        const acciones = E ? E.acciones().filter(a => E.codigos(a).includes(codigo)) : [];
        return acciones.some(a => alPulsarAccion(a, abajo));
    }

    function alternarMenu() {
        if(control){control.alternarMenu();return;}
        if (!activo || terminado) return;
        menuAbierto = !menuAbierto;
        if (E) E.limpiar(); else Object.keys(S.teclas).forEach(k => { S.teclas[k] = false; });
        if (window.InterfazJuego && window.InterfazJuego.mostrarOverlayPausa) window.InterfazJuego.mostrarOverlayPausa(menuAbierto, false, !leccionVuelo&&!misionVuelo);
    }

    // Construye y resuelve un mundo por adelantado, durante la pantalla de carga.
    async function precalentar(servicios, { mapa = 2, titicaca = true } = {}, ceder, alProgresar) {
        if (activo || control) return false;
        S = servicios; THREE = S.THREE;
        const anterior = mundo, m = construirMundo(mapa, titicaca);
        mundo = anterior;
        if (window.AmbienteVueloCondor) await window.AmbienteVueloCondor.preparar(S, m, ceder, alProgresar);
        return m;
    }

    return {
        iniciar,
        actualizar,
        precalentar,
        detener,
        sincronizarRed,
        alPulsarTecla,
        alPulsarAccion,
        alternarMenu,
        finalizarEntrenamiento: () => { if(control){control.finalizar();return;} if (activo && (cfg.practica || cfg.entrenamiento)) terminarPartida('ENTRENAMIENTO'); },
        activarSuperpoder,
        tonel: tonelLocal,
        activo: () => control ? true : activo,
        terminado: () => control ? control.terminado() : terminado,
        menuAbierto: () => control ? control.menuAbierto() : menuAbierto,
        telemetria: () => {
            if (control || !activo || terminado || !yo) return null;
            V.tmp.set(0, 0, -1).applyQuaternion(yo.quat);
            return { modo: 'arena', vel: Math.round(yo.vel), rumbo: Math.round((Math.atan2(V.tmp.x, -V.tmp.z) * 180 / Math.PI + 360) % 360), disparos: estadisticas.disparos, bots: bots.length, recorridoIA: Math.round(estadIA.recorrido), disparosIA: estadIA.disparos };
        },
        // Para pruebas automáticas y diagnóstico
        diagnostico: () => control ? control.diagnostico() : ({
            ejercicioVuelo:informeLeccion(),
            operacion3d:misionVuelo?{...misionVuelo.estado,baliza:window.CampanaVueloCondor.baliza(misionVuelo.estado)}:null,
            atmosfera:mundo?.atmosfera?.diagnostico()||null,
            paisaje:mundo?.paisaje?.diagnostico()||null,
            cielo:mundo?.cieloVolumetrico?.diagnostico()||null,
            blanco:objetivoFijado?{nombre:objetivoFijado.p.nombre,distancia:objetivoFijado.distancia,cierre:objetivoFijado.cierre,solucion:objetivoFijado.solucion,tiempo:objetivoFijado.tiempo}:null,
            activo, terminado, tiempoRestante: Math.round(tiempoRestante), modalidad: cfg && cfg.modalidad,
            yo: yo ? { x: Math.round(yo.pos.x), y: Math.round(yo.pos.y), z: Math.round(yo.pos.z), vel: Math.round(yo.vel), vida: Math.round(yo.vida), escudo: Math.round(yo.escudo), muerto: yo.muerto, equipo: yo.equipo } : null,
            remotos: Object.keys(remotos).map(k => ({ nombre: remotos[k].nombre, rival: remotos[k].esRival, muerto: remotos[k].muerto, x: Math.round(remotos[k].pos.x), y: Math.round(remotos[k].pos.y), z: Math.round(remotos[k].pos.z) })),
            bots: bots.map(b => ({ nombre: b.nombre, muerto: b.muerto, x: Math.round(b.pos.x), y: Math.round(b.pos.y), z: Math.round(b.pos.z), vida: Math.round(b.vida), objetivo: b.objetivo ? b.objetivo.nombre : '', dist: b.objetivo ? Math.round(b.objetivo.pos.distanceTo(b.pos)) : -1 })),
            ia: Object.assign({}, estadIA),
            marcador: tablaOrdenada(),
            proyectiles: proyectiles.length,
            misiles: misiles ? (({ municion, bengalas, bloqueado, amenazas }) => ({ municion, bengalas, bloqueado, amenazas, enVuelo: misiles.misiles.length }))(misiles.telemetria(yo)) : null,
            efectos: fx ? fx.diagnostico() : null,
            alturaSuelo: yo ? Math.round(alturaSuelo(yo.pos.x, yo.pos.z)) : null
        }),
        // Pruebas: forzar una situación concreta
        _pruebas: window.__CONDOR_DEBUG__ === true ? {
            dano: (d, a) => recibirDano(d, a),
            colocar: (x, y, z) => { if (yo) { yo.pos.set(x, y, z); } },
            alturaSuelo: (x, z) => alturaSuelo(x, z),
            terminar: (m) => terminarPartida(m || 'LIMITE'),
            fijarTiempo: (t) => { tiempoRestante = t; },
            quitarInvulnerable: () => { if (yo) { yo.invulnerable = 0; yo.tonel = 0; } },
            cargarPoder: () => { if (yo) yo.cargaPoder = 100; },
            lanzarPoder: (id, nivel) => { if (yo) { yo.cargaPoder = 100; lanzarPoderArena(id, nivel); } },
            rarezas: () => ({ fenomeno: rareza && rareza.fenomeno, condor: condor ? { aparece: Math.round(condor.aparece), visto: condor.visto, capturado: condor.capturado, pos: condor.mesh ? condor.mesh.position.toArray().map(Math.round) : null } : null, vistas: rarezasVistas.slice(), aura: auraDorada, bonus: bonusMonedas }),
            efectos: () => efectosArena.map(e => e.tipo),
            misiles: () => efectosArena.filter(e => e.tipo === 'misil').map(e => ({ t: +e.t.toFixed(2), pos: e.pos.toArray().map(Math.round), vel: Math.round(e.vel.length()), obj: e.objetivo ? e.objetivo.nombre : null, dist: e.objetivo ? Math.round(e.objetivo.pos.distanceTo(e.pos)) : null })),
            fijarTiempoPartida: (t) => { tiempoPartida = t; },
            poderesRemotos: () => poderesRemotosVistos.slice(),
            impactosPoder: () => impactosPoder.slice(),
            cuaternion: () => (yo ? yo.quat.toArray() : null),
            orientar: (q) => { if (yo) yo.quat.fromArray(q); },
            frente: (d) => { if (!yo) return null; const f = new THREE.Vector3(0, 0, -1).applyQuaternion(yo.quat); return yo.pos.clone().addScaledVector(f, d).toArray(); },
            irAlCondor: () => { if (yo && condor && condor.mesh) yo.pos.copy(condor.mesh.position); },
            // Avanza la simulación en pasos fijos sin esperar fotogramas (pruebas en equipos sin GPU)
            avanzar: (segundos, paso = 1 / 60) => {
                let t = performance.now() / 1000;
                for (let s = 0; s < segundos && activo; s += paso) { t += paso; actualizar(paso, t, paso); }
            }
        } : undefined
    };
})();
