// ============================================================================
// CÓNDOR TÁCTICO 3D - ESCENARIOS DE COMBATE (UN MAPA PROPIO POR NIVEL)
// Cada nivel tiene relieve, agua, decoración, clima, iluminación y obstáculos
// propios. Las dos fases de cada zona comparten temática, nunca diseño.
// Todo el relieve es periódico en Z (periodo 160) para que los sectores
// encadenen sin costuras, y respeta el corredor de vuelo: en |x| <= 20.5 el
// suelo nunca supera Y = -4.8, de modo que nada atraviesa a las aeronaves.
// ============================================================================

window.EscenariosCombate = (function () {
    const PERIODO = 160;
    const OMEGA = (Math.PI * 2) / PERIODO;
    const CORREDOR = 20.5;
    const TECHO = -4.8;
    const FONDO = -9.6;
    const ANCHO_TERRENO = 200;
    const SECTORES_Z = [0, -160, -320, -480, -640];

    // ------------------------------------------------------------------------
    // UTILIDADES
    // ------------------------------------------------------------------------
    const suave = (a, b, x) => {
        const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
        return t * t * (3 - 2 * t);
    };
    const mezclar = (c1, c2, t) => [c1[0] + (c2[0] - c1[0]) * t, c1[1] + (c2[1] - c1[1]) * t, c1[2] + (c2[2] - c1[2]) * t];
    const hex = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];

    // Ruido suave y periódico en Z (frecuencias en Z múltiplos enteros de OMEGA)
    function ruido(x, z, s = 0) {
        return Math.sin(x * 0.071 + OMEGA * z + s) * 1.0
            + Math.cos(x * 0.13 - 2 * OMEGA * z + s * 1.7) * 0.6
            + Math.sin(x * 0.29 + 5 * OMEGA * z + s * 2.3) * 0.32
            + Math.cos(x * 0.53 - 9 * OMEGA * z + s * 3.1) * 0.16;
    }

    // Meandro central periódico (cauce de ríos, lava y canales)
    const meandro = (z, a1, a2) => Math.sin(OMEGA * z) * a1 + Math.cos(2 * OMEGA * z) * a2;

    // Celda periódica de 8 unidades (160/8 = 20 celdas exactas por sector)
    function hashCelda(x, z, tam = 8) {
        const zz = ((z + 80) % PERIODO + PERIODO) % PERIODO;
        const ix = Math.floor(x / tam), iz = Math.floor(zz / tam) % (PERIODO / tam);
        let h = (ix * 374761393 + iz * 668265263) | 0;
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
    }

    function rng(semilla) {
        let a = semilla >>> 0;
        return function () {
            a = (a + 0x6D2B79F5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    // ------------------------------------------------------------------------
    // TEXTURAS PROCEDURALES DE DETALLE (256 px, sin costuras, deterministas)
    // ------------------------------------------------------------------------
    function lienzo(tam = 256) {
        const c = document.createElement('canvas');
        c.width = c.height = tam;
        return c;
    }

    // Dibuja con envoltura toroidal para que la textura se repita sin cortes
    function conEnvoltura(tam, fn) {
        for (let dx = -tam; dx <= tam; dx += tam) {
            for (let dy = -tam; dy <= tam; dy += tam) fn(dx, dy);
        }
    }

    function texturaDetalle(tipo, semilla = 7) {
        const tam = 256;
        const c = lienzo(tam);
        const ctx = c.getContext('2d');
        const r = rng(semilla);
        ctx.fillStyle = '#c4c4c4';
        ctx.fillRect(0, 0, tam, tam);

        const motas = (n, min, max, claro, oscuro, alfa) => {
            for (let i = 0; i < n; i++) {
                const x = r() * tam, y = r() * tam, s = min + r() * (max - min);
                ctx.fillStyle = r() < 0.5 ? `rgba(255,255,255,${alfa * claro})` : `rgba(0,0,0,${alfa * oscuro})`;
                conEnvoltura(tam, (dx, dy) => { ctx.beginPath(); ctx.arc(x + dx, y + dy, s, 0, Math.PI * 2); ctx.fill(); });
            }
        };
        const grietas = (n, grosor, alfa) => {
            ctx.strokeStyle = `rgba(0,0,0,${alfa})`;
            ctx.lineWidth = grosor;
            for (let i = 0; i < n; i++) {
                let x = r() * tam, y = r() * tam;
                const pasos = 5 + Math.floor(r() * 6);
                const puntos = [[x, y]];
                for (let k = 0; k < pasos; k++) {
                    x += (r() - 0.5) * 34; y += (r() - 0.5) * 34;
                    puntos.push([x, y]);
                }
                conEnvoltura(tam, (dx, dy) => {
                    ctx.beginPath();
                    puntos.forEach(([px, py], k) => k ? ctx.lineTo(px + dx, py + dy) : ctx.moveTo(px + dx, py + dy));
                    ctx.stroke();
                });
            }
        };

        if (tipo === 'pasto') {
            motas(900, 0.6, 1.8, 0.10, 0.18, 1);
            ctx.lineWidth = 1;
            for (let i = 0; i < 1400; i++) {
                const x = r() * tam, y = r() * tam;
                ctx.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.12)';
                ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (r() - 0.5) * 3, y - 2 - r() * 4); ctx.stroke();
            }
        } else if (tipo === 'arena') {
            motas(2200, 0.4, 1.1, 0.12, 0.12, 1);
            ctx.strokeStyle = 'rgba(0,0,0,0.07)';
            ctx.lineWidth = 2;
            for (let y = 0; y < tam; y += 16) {
                ctx.beginPath();
                for (let x = 0; x <= tam; x += 8) {
                    const yy = y + Math.sin((x / tam) * Math.PI * 4 + y * 0.3) * 3;
                    x ? ctx.lineTo(x, yy) : ctx.moveTo(x, yy);
                }
                ctx.stroke();
            }
        } else if (tipo === 'roca') {
            motas(700, 1, 4, 0.10, 0.20, 1);
            grietas(26, 1.2, 0.28);
        } else if (tipo === 'grietas') {
            motas(1200, 0.5, 1.5, 0.06, 0.10, 1);
            grietas(60, 1.6, 0.45);
        } else if (tipo === 'nieve') {
            motas(500, 1.5, 5, 0.18, 0.06, 1);
            motas(260, 0.4, 0.9, 0.9, 0.0, 1);
        } else if (tipo === 'basalto') {
            ctx.fillStyle = '#9a9a9a';
            ctx.fillRect(0, 0, tam, tam);
            motas(900, 0.8, 3, 0.08, 0.25, 1);
            grietas(70, 1.3, 0.5);
        } else if (tipo === 'metal') {
            ctx.fillStyle = '#b4b8c0';
            ctx.fillRect(0, 0, tam, tam);
            for (let i = 0; i < 4; i++) {
                for (let j = 0; j < 4; j++) {
                    const tono = 170 + Math.floor(r() * 30);
                    ctx.fillStyle = `rgb(${tono},${tono + 3},${tono + 10})`;
                    ctx.fillRect(i * 64 + 2, j * 64 + 2, 60, 60);
                }
            }
            ctx.fillStyle = 'rgba(0,0,0,0.35)';
            for (let k = 0; k <= tam; k += 64) { ctx.fillRect(k - 1, 0, 2, tam); ctx.fillRect(0, k - 1, tam, 2); }
            ctx.fillStyle = 'rgba(0,0,0,0.4)';
            for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
                [[8, 8], [56, 8], [8, 56], [56, 56]].forEach(([a, b]) => { ctx.beginPath(); ctx.arc(i * 64 + a, j * 64 + b, 1.6, 0, Math.PI * 2); ctx.fill(); });
            }
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = 4;
        return tex;
    }

    // Franjas luminosas de la trinchera orbital (mapa de emisión)
    function texturaEmisionTrinchera() {
        const tam = 256;
        const c = lienzo(tam);
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, tam, tam);
        ctx.fillStyle = '#fff';
        ctx.fillRect(126, 0, 4, tam);
        for (let y = 20; y < tam; y += 64) ctx.fillRect(0, y, 18, 3);
        for (let y = 52; y < tam; y += 64) ctx.fillRect(238, y, 18, 3);
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        return tex;
    }

    // Superficie del agua / lava / hielo: vetas alargadas que fluyen hacia la cámara
    function texturaFluido(tipo) {
        const tam = 256;
        const c = lienzo(tam);
        const ctx = c.getContext('2d');
        const r = rng(tipo.length * 97);
        if (tipo === 'lava') {
            ctx.fillStyle = '#ff7a1a';
            ctx.fillRect(0, 0, tam, tam);
            for (let i = 0; i < 70; i++) {
                const x = r() * tam, y = r() * tam, w = 10 + r() * 34, h = 6 + r() * 18;
                ctx.fillStyle = `rgba(${16 + r() * 16},${7 + r() * 7},10,${0.9 + r() * 0.1})`;
                const vertices = Array.from({ length: 7 }, (_, k) => { const a=k/7*Math.PI*2; const borde=.7+r()*.3; return [Math.cos(a)*w*borde,Math.sin(a)*h*borde]; });
                conEnvoltura(tam, (dx, dy) => { ctx.beginPath(); vertices.forEach(([px,py],k)=>k?ctx.lineTo(x+dx+px,y+dy+py):ctx.moveTo(x+dx+px,y+dy+py)); ctx.closePath();ctx.fill(); });
            }
            for (let i = 0; i < 90; i++) {
                const x = r() * tam, y = r() * tam;
                ctx.fillStyle = 'rgba(255,230,120,0.55)';
                conEnvoltura(tam, (dx, dy) => { ctx.beginPath(); ctx.arc(x + dx, y + dy, 1 + r() * 2.5, 0, Math.PI * 2); ctx.fill(); });
            }
        } else if (tipo === 'hielo') {
            ctx.fillStyle = '#dceaf2';
            ctx.fillRect(0, 0, tam, tam);
            ctx.strokeStyle = 'rgba(40,90,140,0.35)';
            ctx.lineWidth = 1.2;
            for (let i = 0; i < 40; i++) {
                let x = r() * tam, y = r() * tam;
                ctx.beginPath(); ctx.moveTo(x, y);
                for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 50; y += (r() - 0.5) * 50; ctx.lineTo(x, y); }
                ctx.stroke();
            }
        } else if (tipo === 'olas') {
            ctx.fillStyle = '#9fb4c6';
            ctx.fillRect(0, 0, tam, tam);
            for (let i = 0; i < 140; i++) {
                const x = r() * tam, y = r() * tam, ancho = 10 + r() * 26;
                const claro = r() < 0.45;
                ctx.strokeStyle = claro ? 'rgba(255,255,255,0.75)' : 'rgba(20,40,70,0.35)';
                ctx.lineWidth = claro ? 1.6 : 2.2;
                conEnvoltura(tam, (dx, dy) => {
                    ctx.beginPath(); ctx.moveTo(x + dx - ancho, y + dy);
                    ctx.quadraticCurveTo(x + dx, y + dy - 3.5, x + dx + ancho, y + dy); ctx.stroke();
                });
            }
        } else {
            ctx.fillStyle = '#c2d2de';
            ctx.fillRect(0, 0, tam, tam);
            for (let i = 0; i < 80; i++) {
                const x = r() * tam, y = r() * tam, largo = 14 + r() * 40;
                ctx.strokeStyle = r() < 0.4 ? 'rgba(255,255,255,0.4)' : 'rgba(30,60,90,0.16)';
                ctx.lineWidth = r() < 0.3 ? 2 : 1;
                conEnvoltura(tam, (dx, dy) => {
                    ctx.beginPath(); ctx.moveTo(x + dx, y + dy);
                    ctx.quadraticCurveTo(x + dx + 4, y + dy + largo * 0.5, x + dx, y + dy + largo); ctx.stroke();
                });
            }
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        return tex;
    }

    // Ruido de valor fractal teselable (la textura se repite sin costuras)
    function ruidoFractal(tam, semilla, octavas = 5) {
        const r = rng(semilla);
        const capas = [];
        for (let o = 0; o < octavas; o++) {
            const g = 4 << o;
            const red = new Float32Array(g * g);
            for (let i = 0; i < red.length; i++) red[i] = r();
            capas.push({ g, red });
        }
        const salida = new Float32Array(tam * tam);
        for (let y = 0; y < tam; y++) {
            for (let x = 0; x < tam; x++) {
                let v = 0, amp = 0.5, total = 0;
                for (const { g, red } of capas) {
                    const fx = x / tam * g, fy = y / tam * g;
                    const x0 = Math.floor(fx), y0 = Math.floor(fy);
                    const tx = fx - x0, ty = fy - y0;
                    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
                    const a = red[(y0 % g) * g + (x0 % g)], b = red[(y0 % g) * g + ((x0 + 1) % g)];
                    const c = red[((y0 + 1) % g) * g + (x0 % g)], d = red[((y0 + 1) % g) * g + ((x0 + 1) % g)];
                    v += amp * ((a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy);
                    total += amp;
                    amp *= 0.5;
                }
                salida[y * tam + x] = v / total;
            }
        }
        return salida;
    }

    // Planeta visto desde la órbita: océanos, continentes con relieve y capa de nubes independiente
    function texturaPlaneta(capa) {
        const tam = 512;
        const c = lienzo(tam);
        const ctx = c.getContext('2d');
        const img = ctx.createImageData(tam, tam);
        const px = img.data;
        if (capa === 'nubes') {
            const n = ruidoFractal(tam, 911, 6);
            for (let i = 0; i < tam * tam; i++) {
                const a = suave(0.5, 0.72, n[i]);
                px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = 255;
                px[i * 4 + 3] = Math.round(a * 235);
            }
        } else {
            const alt = ruidoFractal(tam, 313, 6);
            const hum = ruidoFractal(tam, 517, 4);
            for (let i = 0; i < tam * tam; i++) {
                const h = alt[i];
                let col;
                if (h < 0.5) col = mezclar(hex(0x061a3a), hex(0x15508a), suave(0.3, 0.5, h));
                else if (h < 0.52) col = hex(0xc8b88a);
                else {
                    const verde = mezclar(hex(0x3a6a2a), hex(0x8a7a4a), suave(0.35, 0.65, hum[i]));
                    col = mezclar(verde, hex(0xe8ecef), suave(0.7, 0.78, h));
                }
                px[i * 4] = col[0] * 255; px[i * 4 + 1] = col[1] * 255; px[i * 4 + 2] = col[2] * 255; px[i * 4 + 3] = 255;
            }
        }
        ctx.putImageData(img, 0, 0);
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        return tex;
    }

    // ------------------------------------------------------------------------
    // DEFINICIÓN DE LOS 10 ESCENARIOS
    // ------------------------------------------------------------------------
    const ESCENARIOS = {
        // ---------------- ZONA 1: TITICACA ----------------
        1: {
            // Disparos enemigos (magenta: complementario de los verdes del valle)
            amenaza: 0xff2bd6,
            nombre: 'Valle Sagrado',
            momento: 'Amanecer',
            ambiente: { fondo: 0x8fb6d6, niebla: 0x9cbcd6, densidad: 0.0068, sol: 0xfff0d2, intSol: 1.4, cielo: 0xd8ebff, suelo: 0x2e3a22, intHemi: 0.72, exposicion: 0.9, solPos: [26, 42, 16] },
            textura: 'pasto', escalaTextura: 9, rugosidad: 0.92,
            agua: { tipo: 'rio', ancho: 7, amp: [3.2, 1.3], y: -8.55, color: 0x2f8fc4, emisivo: 0x062a40, intEmisiva: 0.25, metal: 0.55, rugosidad: 0.2, flujo: 0.55 },
            clima: { tipo: 'polen', cantidad: 220 },
            nubes: { cantidad: 10, color: 0xffffff, opacidad: 0.16 },
            meteoro: null,
            elevacion(x, z) {
                const ax = Math.abs(x), n = ruido(x, z, 1);
                if (ax <= CORREDOR) {
                    const d = Math.abs(x - meandro(z, 3.2, 1.3));
                    return Math.min(TECHO - 0.2, FONDO + 0.5 + suave(3.6, 11, d) * 2.4 + suave(12, 20, ax) * 1.1 + n * 0.16);
                }
                // Andenes (terrazas incas) que suben hacia cumbres nevadas
                const t = ax - CORREDOR;
                const pendiente = t * 0.4 + n * 0.45;
                const paso = 0.95;
                const escalones = Math.floor(pendiente / paso) * paso + suave(0.78, 0.95, (pendiente % paso) / paso) * paso;
                const cumbre = Math.max(0, t - 24);
                return TECHO + (t < 26 ? escalones : escalones + Math.pow(cumbre, 1.35) * 0.32 + n * 1.4);
            },
            color(x, z, h) {
                const ax = Math.abs(x);
                const d = Math.abs(x - meandro(z, 3.2, 1.3));
                if (ax <= CORREDOR) {
                    if (d < 5.5) return mezclar(hex(0x2f5a2a), hex(0x4a6b2c), d / 5.5);
                    const cultivos = [hex(0x3f6e1e), hex(0x6e8a22), hex(0xa07a2a), hex(0x5a3e26), hex(0x8a3428), hex(0x4a7a3a)];
                    return cultivos[Math.floor(hashCelda(x, z) * cultivos.length)];
                }
                if (h > 7.5) return mezclar(hex(0x8d8a86), hex(0xf2f5f8), suave(7.5, 10, h));
                const franja = Math.floor((h - TECHO) / 0.95) % 2 === 0;
                return mezclar(franja ? hex(0x5d7a34) : hex(0x86803c), hex(0x7a6a58), suave(9, 14, ax - CORREDOR));
            },
            decoracion: [
                { tipo: 'totora', cantidad: 70, zona: 'orilla' },
                { tipo: 'chullpa', cantidad: 6, zona: 'flanco', min: 24, max: 40 },
                { tipo: 'casa', cantidad: 10, zona: 'campo' },
                { tipo: 'arbol', cantidad: 40, zona: 'flanco', min: 22, max: 46 }
            ]
        },
        2: {
            // Disparos enemigos (bermellón: opuesto al azul del lago)
            amenaza: 0xff3b1f,
            nombre: 'Lago Titicaca',
            momento: 'Atardecer',
            ambiente: { fondo: 0xc98a6a, niebla: 0xb68474, densidad: 0.0082, sol: 0xffb070, intSol: 1.7, cielo: 0xffc9a0, suelo: 0x2a1f30, intHemi: 0.72, exposicion: 1.02, solPos: [-46, 20, -26] },
            textura: 'pasto', escalaTextura: 10, rugosidad: 0.9,
            agua: { tipo: 'lago', ancho: 66, y: -8.4, color: 0x3a74a8, emisivo: 0x5a2a3a, intEmisiva: 0.3, metal: 0.5, rugosidad: 0.26, flujo: 0.16, textura: 'olas' },
            clima: null,
            nubes: { cantidad: 8, color: 0xffd2b8, opacidad: 0.18 },
            meteoro: null,
            elevacion(x, z) {
                const ax = Math.abs(x), n = ruido(x, z, 4);
                if (ax <= 28) return FONDO - 1.4 + n * 0.25;
                const orilla = suave(28, 37, ax);
                const colinas = Math.max(0, ax - 36);
                return FONDO - 1.4 + orilla * 6.6 + Math.pow(colinas, 1.2) * 0.3 + n * (0.5 + orilla);
            },
            color(x, z, h) {
                if (h < -8.2) return hex(0x1c2c3a);
                if (h < -7.4) return hex(0xb59a6a);
                return mezclar(hex(0x5f6a33), hex(0x8a6a44), suave(-6, 4, h));
            },
            decoracion: [
                { tipo: 'isla_uros', cantidad: 8, zona: 'corredor' },
                { tipo: 'balsa', cantidad: 9, zona: 'corredor' },
                { tipo: 'totora', cantidad: 90, zona: 'orilla_lago' },
                { tipo: 'casa', cantidad: 8, zona: 'flanco', min: 38, max: 52 }
            ]
        },

        // ---------------- ZONA 2: TORMENTA ----------------
        3: {
            // Disparos enemigos (magenta: no existe en la roca ocre ni en la lluvia gris)
            amenaza: 0xff2bd6,
            nombre: 'Cañón de la Tormenta',
            momento: 'Lluvia',
            ambiente: { fondo: 0x55626f, niebla: 0x5e6c79, densidad: 0.0105, sol: 0xc4d2e2, intSol: 1.05, cielo: 0xb4c4d4, suelo: 0x2a2220, intHemi: 0.8, exposicion: 1.05, solPos: [14, 46, 20] },
            textura: 'roca', escalaTextura: 8, rugosidad: 0.94,
            agua: { tipo: 'rio', ancho: 3.6, amp: [4, 1.2], y: -8.9, color: 0x8fb0b4, emisivo: 0x1a2a2c, intEmisiva: 0.3, metal: 0.4, rugosidad: 0.3, flujo: 1.6 },
            clima: { tipo: 'lluvia', cantidad: 650 },
            relampagos: { intervalo: [6, 12], color: 0xdfe8ff },
            nubes: { cantidad: 12, color: 0x9aa6b2, opacidad: 0.24 },
            meteoro: null,
            elevacion(x, z) {
                const ax = Math.abs(x), n = ruido(x, z, 2);
                if (ax <= CORREDOR) {
                    const d = Math.abs(x - meandro(z, 4, 1.2));
                    return Math.min(TECHO - 0.2, FONDO + 0.4 + suave(1.6, 6, d) * 1.5 + Math.abs(n) * 0.35);
                }
                const pared = suave(CORREDOR, CORREDOR + 5, ax);
                return TECHO + pared * (13 + n * 1.3) + suave(CORREDOR + 6, CORREDOR + 42, ax) * 3;
            },
            color(x, z, h) {
                if (h < -6.6) return hex(0x8a6a4c);
                const banda = 0.5 + 0.5 * Math.sin(h * 1.9 + ruido(x, z, 5) * 0.6);
                return mezclar(hex(0x7a3820), hex(0xc39a6e), banda);
            },
            decoracion: [
                { tipo: 'roca', cantidad: 26, zona: 'corredor', escala: [0.8, 1.6] },
                { tipo: 'roca', cantidad: 20, zona: 'flanco', min: 21, max: 26, escala: [1.6, 3] }
            ]
        },
        4: {
            // Disparos enemigos (amarillo: complementario del violeta de la tormenta)
            amenaza: 0xffe11a,
            nombre: 'Ojo del Ciclón',
            momento: 'Tormenta nocturna',
            ambiente: { fondo: 0x181530, niebla: 0x1e1a38, densidad: 0.011, sol: 0x9c9cff, intSol: 0.8, cielo: 0x6a66b8, suelo: 0x140f1c, intHemi: 0.75, exposicion: 1.12, solPos: [-20, 44, 8] },
            textura: 'grietas', escalaTextura: 11, rugosidad: 0.96,
            agua: null,
            clima: { tipo: 'lluvia_intensa', cantidad: 1000 },
            relampagos: { intervalo: [2.5, 6], color: 0xd8c8ff, rayos: true },
            nubes: { cantidad: 10, color: 0x5a5480, opacidad: 0.22 },
            meteoro: null,
            elevacion(x, z) {
                const ax = Math.abs(x), n = ruido(x, z, 6);
                if (ax <= CORREDOR) {
                    const canal = Math.abs(x - meandro(z, 5, 2));
                    return Math.min(TECHO - 0.2, FONDO + 0.9 - (1 - suave(0, 3, canal)) * 0.5 + n * 0.1);
                }
                const v = 0.5 + 0.5 * Math.sin(x * 0.09 + 2 * OMEGA * z) * Math.cos(x * 0.05 - OMEGA * z + 1.3);
                const mesa = suave(0.55, 0.62, v) * suave(CORREDOR + 4, CORREDOR + 9, ax);
                return TECHO + suave(CORREDOR, CORREDOR + 6, ax) * 1.2 + mesa * 10 + n * 0.3;
            },
            color(x, z, h) {
                const canal = Math.abs(x - meandro(z, 5, 2));
                if (Math.abs(x) <= CORREDOR) return canal < 3 ? hex(0x2c2434) : hex(0x4a4050);
                return h > 4 ? hex(0x6a3e36) : mezclar(hex(0x4a4050), hex(0x5a3630), suave(-3, 4, h));
            },
            decoracion: [
                { tipo: 'chimenea', cantidad: 16, zona: 'flanco', min: 23, max: 44 },
                { tipo: 'roca', cantidad: 18, zona: 'corredor', escala: [0.6, 1.2] }
            ]
        },

        // ---------------- ZONA 3: GLACIAR ----------------
        5: {
            // Disparos enemigos (bermellón saturado: oscuro y cálido sobre la nieve)
            amenaza: 0xff3b1f,
            nombre: 'Glaciar Austral',
            momento: 'Mediodía helado',
            ambiente: { fondo: 0xc8dcec, niebla: 0xcfe2f0, densidad: 0.0088, sol: 0xf2f8ff, intSol: 1.35, cielo: 0xeaf4ff, suelo: 0x6a86a8, intHemi: 0.7, exposicion: 0.76, solPos: [30, 40, 12] },
            textura: 'nieve', escalaTextura: 9, rugosidad: 0.7,
            agua: { tipo: 'rio', ancho: 5.5, amp: [3, 1], y: -8.7, color: 0xa8d4ec, emisivo: 0x1a4a6a, intEmisiva: 0.25, metal: 0.8, rugosidad: 0.08, flujo: 0.04, textura: 'hielo' },
            clima: { tipo: 'nieve', cantidad: 500 },
            nubes: { cantidad: 10, color: 0xffffff, opacidad: 0.2 },
            meteoro: { color: 0xc4e6ff, emisivo: 0x2a7fd0 },
            elevacion(x, z) {
                const ax = Math.abs(x), n = ruido(x, z, 3);
                if (ax <= CORREDOR) {
                    const grieta = Math.abs(Math.sin(x * 0.34 + 3 * OMEGA * z + Math.sin(x * 0.11 + OMEGA * z) * 1.6));
                    return Math.min(TECHO - 0.2, FONDO + 1.6 + n * 0.25 - (1 - suave(0.02, 0.08, grieta)) * 1.1);
                }
                const t = ax - CORREDOR;
                return TECHO + suave(0, 10, t) * 6 + Math.max(0, n) * 3.4 + Math.pow(t, 1.2) * 0.14;
            },
            color(x, z, h) {
                if (Math.abs(x) <= CORREDOR && h < -8.6) return hex(0x2a5a8a);
                if (h > 6) return mezclar(hex(0xe8f0f8), hex(0x9ab4d0), suave(6, 12, h) * 0.5);
                return mezclar(hex(0xf0f6fb), hex(0xc8dcee), 0.5 + 0.5 * Math.sin(x * 0.2 + ruido(x, z, 8)));
            },
            decoracion: [
                { tipo: 'aguja_hielo', cantidad: 26, zona: 'flanco', min: 22, max: 40 },
                { tipo: 'bloque_hielo', cantidad: 16, zona: 'corredor' },
                { tipo: 'bandera', cantidad: 5, zona: 'flanco', min: 22, max: 30 }
            ]
        },
        6: {
            // Disparos enemigos (naranja rojizo: opuesto al verde azulado del fiordo)
            amenaza: 0xff5a1f,
            nombre: 'Fiordo de la Aurora',
            momento: 'Noche polar',
            ambiente: { fondo: 0x081a26, niebla: 0x0e2a34, densidad: 0.0098, sol: 0xa8c4ff, intSol: 0.85, cielo: 0x3a8a7a, suelo: 0x0a1018, intHemi: 0.85, exposicion: 1.15, solPos: [-24, 42, -6] },
            textura: 'roca', escalaTextura: 8, rugosidad: 0.9,
            agua: { tipo: 'lago', ancho: 56, y: -8.4, color: 0x0e2a3e, emisivo: 0x0a2a2a, intEmisiva: 0.5, metal: 0.8, rugosidad: 0.1, flujo: 0.08 },
            clima: { tipo: 'nieve_intensa', cantidad: 800 },
            aurora: true,
            nubes: { cantidad: 8, color: 0x6aa8a0, opacidad: 0.16 },
            meteoro: { color: 0xc4e6ff, emisivo: 0x2a7fd0 },
            elevacion(x, z) {
                const ax = Math.abs(x), n = ruido(x, z, 9);
                if (ax <= 25) return FONDO - 1.6 + n * 0.2;
                return FONDO - 1.6 + suave(25, 30, ax) * (19 + n * 2) + Math.max(0, ax - 34) * 0.12;
            },
            color(x, z, h) {
                if (h < -8) return hex(0x0c1a24);
                return h > 5 ? mezclar(hex(0x7a8a98), hex(0xe4ecf4), suave(5, 9, h)) : hex(0x2a3038);
            },
            decoracion: [
                { tipo: 'temparo', cantidad: 34, zona: 'corredor_amplio' },
                { tipo: 'iceberg', cantidad: 8, zona: 'banda', min: 16, max: 24 },
                { tipo: 'torre_hielo', cantidad: 6, zona: 'flanco', min: 30, max: 38 }
            ]
        },

        // ---------------- ZONA 4: VOLCÁN ----------------
        7: {
            // Disparos enemigos (verde: opuesto al naranja de la lava)
            amenaza: 0x5cff3d,
            nombre: 'Río de Magma',
            momento: 'Crepúsculo ígneo',
            ambiente: { fondo: 0x3a1410, niebla: 0x3a140e, densidad: 0.0105, sol: 0xff9a5a, intSol: 1.1, cielo: 0xa0502a, suelo: 0x1a0604, intHemi: 0.7, exposicion: 1.05, solPos: [22, 38, -14] },
            textura: 'basalto', escalaTextura: 8, rugosidad: 0.88,
            agua: { tipo: 'rio', ancho: 7, amp: [4.5, 1.6], y: -8.7, color: 0xff6a1a, emisivo: 0xff4a00, intEmisiva: 1.2, metal: 0.1, rugosidad: 0.55, flujo: 0.35, textura: 'lava', pulso: true },
            clima: { tipo: 'brasas', cantidad: 300 },
            volcanes: [[38, -40], [-44, 32], [52, 52]],
            nubes: { cantidad: 10, color: 0x4a3a36, opacidad: 0.3 },
            meteoro: { color: 0x5a3020, emisivo: 0xff4a00, brillo: 0.25 },
            elevacion(x, z) {
                const ax = Math.abs(x), n = ruido(x, z, 7);
                if (ax <= CORREDOR) {
                    const d = Math.abs(x - meandro(z, 4.5, 1.6));
                    return Math.min(TECHO - 0.2, d < 4.2 ? FONDO : FONDO + 0.6 + suave(4.2, 9, d) * 1.2 + Math.abs(n) * 0.5);
                }
                let h = TECHO + suave(CORREDOR, CORREDOR + 8, ax) * 2 + Math.abs(n) * 1.1;
                this.volcanes.forEach(([vx, vz]) => {
                    const dz = ((z - vz + 80) % PERIODO + PERIODO) % PERIODO - 80;
                    const dist = Math.hypot(x - vx, dz);
                    const cono = Math.pow(Math.max(0, 1 - dist / 22), 1.4) * 21;
                    h = Math.max(h, TECHO + cono - (dist < 4 ? (4 - dist) * 1.6 : 0));
                });
                return h;
            },
            color(x, z, h) {
                const d = Math.abs(x - meandro(z, 4.5, 1.6));
                if (Math.abs(x) <= CORREDOR && d < 8) return mezclar(hex(0x5a1a08), hex(0x1a1414), suave(4.5, 8, d));
                if (h > 10) return mezclar(hex(0x2a1e1c), hex(0x6a2a14), suave(10, 16, h));
                return hex(0x161212);
            },
            decoracion: [
                { tipo: 'crater', cantidad: 0, zona: 'volcanes' },
                { tipo: 'obsidiana', cantidad: 30, zona: 'flanco', min: 21, max: 36 },
                { tipo: 'roca_lava', cantidad: 22, zona: 'corredor' }
            ]
        },
        8: {
            // Disparos enemigos (verde: opuesto al rojo de la caldera)
            amenaza: 0x5cff3d,
            nombre: 'Caldera del Averno',
            momento: 'Erupción',
            ambiente: { fondo: 0x1a0606, niebla: 0x200808, densidad: 0.0115, sol: 0xff7040, intSol: 0.75, cielo: 0x6a1a10, suelo: 0x100202, intHemi: 0.6, exposicion: 1.12, solPos: [-18, 40, 10] },
            textura: 'basalto', escalaTextura: 7, rugosidad: 0.9,
            agua: { tipo: 'lago', ancho: 90, y: -8.65, color: 0xe8500e, emisivo: 0xff3a00, intEmisiva: 1.0, metal: 0.1, rugosidad: 0.6, flujo: 0.08, textura: 'lava', pulso: true },
            clima: { tipo: 'ceniza', cantidad: 650 },
            erupciones: { intervalo: [7, 13] },
            nubes: { cantidad: 12, color: 0x3a2a28, opacidad: 0.32 },
            meteoro: { color: 0x5a3020, emisivo: 0xff4a00, brillo: 0.3 },
            elevacion(x, z) {
                const ax = Math.abs(x), n = ruido(x * 1.25, z, 11) + ruido(x * 0.6, z, 13) * 0.5;
                const piso = -8.2 + n * 0.8;
                if (ax <= CORREDOR) return Math.min(TECHO - 0.2, piso);
                return piso + suave(24, 33, ax) * 17 + Math.max(0, ax - 40) * 0.1;
            },
            color(x, z, h) {
                if (h < -8.2) return hex(0x5a1606);
                if (h > 3) return mezclar(hex(0x2a1a18), hex(0x4a2018), suave(3, 10, h));
                return hex(0x1a1414);
            },
            decoracion: [
                { tipo: 'obsidiana', cantidad: 26, zona: 'islas' },
                { tipo: 'fuente_lava', cantidad: 5, zona: 'corredor' },
                { tipo: 'humo', cantidad: 6, zona: 'flanco', min: 26, max: 40 }
            ]
        },

        // ---------------- ZONA 5: ESPACIO ----------------
        9: {
            // Disparos enemigos (magenta: contrasta con el azul del océano y el verde de los continentes)
            amenaza: 0xff2bd6,
            nombre: 'Órbita Baja',
            momento: 'Lado diurno',
            ambiente: { fondo: 0x02050c, niebla: 0x02050c, densidad: 0.0035, sol: 0xffffff, intSol: 1.6, cielo: 0x6a8ac0, suelo: 0x02040a, intHemi: 0.55, exposicion: 1.0, solPos: [44, 34, 10] },
            espacio: 'planeta',
            clima: { tipo: 'polvo_orbital', cantidad: 260 },
            nubes: null,
            meteoro: { color: 0x8a9099, metal: 0.6 },
            decoracion: [
                { tipo: 'satelite', cantidad: 6, zona: 'corredor_bajo' },
                { tipo: 'chatarra', cantidad: 26, zona: 'corredor_bajo' },
                { tipo: 'chatarra', cantidad: 20, zona: 'flanco', min: 22, max: 40, y: [-10, -2] }
            ]
        },
        10: {
            // Disparos enemigos (amarillo: complementario del violeta de la estación)
            amenaza: 0xffe11a,
            nombre: 'Trinchera Apu-Supay',
            momento: 'Alerta roja',
            ambiente: { fondo: 0x08040e, niebla: 0x0e0618, densidad: 0.0095, sol: 0xd8e0ff, intSol: 1.2, cielo: 0x8a5aa8, suelo: 0x180408, intHemi: 0.7, exposicion: 1.05, solPos: [10, 46, 14] },
            textura: 'metal', escalaTextura: 16, rugosidad: 0.45, metal: 0.55, emisionTrinchera: { color: 0x9a3aff, intensidad: 1.2 },
            agua: null,
            clima: { tipo: 'chispas', cantidad: 110 },
            alerta: true,
            nubes: null,
            meteoro: { color: 0x8a9099, metal: 0.6 },
            elevacion(x, z) {
                const ax = Math.abs(x);
                if (ax <= 21) return -7.6;
                if (ax <= 30) return -7.6 + suave(21, 22.4, ax) * 10.4;
                return 2.8 + (hashCelda(ax, z, 16) > 0.55 ? 6 : 0) + suave(30, 31.5, ax) * 0.6;
            },
            color(x, z, h) {
                if (h < -7) return hex(0x5a5e6a);
                if (h < 2.5) return hex(0x3a3d48);
                return h > 5 ? hex(0x6a6e7c) : hex(0x4e5260);
            },
            decoracion: [
                { tipo: 'viga', cantidad: 4, zona: 'travesano' },
                { tipo: 'conducto', cantidad: 2, zona: 'paredes' },
                { tipo: 'baliza', cantidad: 14, zona: 'flanco', min: 32, max: 46 }
            ]
        }
    };

    // ------------------------------------------------------------------------
    // CONSTRUCCIÓN DE DECORACIÓN INSTANCIADA (UNA LLAMADA DE DIBUJO POR TIPO Y SECTOR)
    // ------------------------------------------------------------------------
    function crearInstancias(geom, mat, transformaciones, sombras = true) {
        const malla = new THREE.InstancedMesh(geom, mat, Math.max(1, transformaciones.length));
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
        transformaciones.forEach((t, i) => {
            e.set(t.rx || 0, t.ry || 0, t.rz || 0);
            q.setFromEuler(e);
            p.set(t.x, t.y, t.z);
            s.set(t.sx || t.s || 1, t.sy || t.s || 1, t.sz || t.s || 1);
            m.compose(p, q, s);
            malla.setMatrixAt(i, m);
        });
        malla.count = transformaciones.length;
        malla.castShadow = sombras;
        malla.receiveShadow = true;
        return malla;
    }

    function posicionesZona(cfg, d, r) {
        const lista = [];
        const intentos = d.cantidad * 12;
        for (let k = 0; k < intentos && lista.length < d.cantidad; k++) {
            const z = -78 + r() * 156;
            let x;
            const lado = r() < 0.5 ? -1 : 1;
            if (d.zona === 'flanco' || d.zona === 'banda') x = lado * (d.min + r() * (d.max - d.min));
            else if (d.zona === 'corredor' || d.zona === 'corredor_bajo') x = (r() - 0.5) * 34;
            else if (d.zona === 'corredor_amplio') x = (r() - 0.5) * 46;
            else if (d.zona === 'campo') x = lado * (8 + r() * 11);
            else if (d.zona === 'orilla') {
                const c = cfg.agua ? meandro(z, cfg.agua.amp[0], cfg.agua.amp[1]) : 0;
                x = c + lado * (cfg.agua.ancho * 0.5 + 0.6 + r() * 2.2);
            } else if (d.zona === 'orilla_lago') x = lado * (29 + r() * 4);
            else if (d.zona === 'islas') x = (r() - 0.5) * 60;
            else x = (r() - 0.5) * 40;

            const suelo = cfg.elevacion ? cfg.elevacion(x, z) : -9;
            if (d.zona === 'campo' && cfg.agua && Math.abs(x - meandro(z, cfg.agua.amp[0], cfg.agua.amp[1])) < 6) continue;
            if (d.zona === 'islas' && suelo < -8.35) continue;
            lista.push({ x, z, suelo });
        }
        return lista;
    }

    function construirDecoracion(cfg, recursos) {
        const grupo = new THREE.Group();
        const r = rng(cfg.semilla || 1234);
        const material = (props) => {
            const m = new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.8, metalness: 0.05 }, props));
            recursos.materiales.push(m);
            return m;
        };
        const geometria = (g) => { recursos.geometrias.push(g); return g; };
        const agregar = (malla) => { grupo.add(malla); return malla; };

        (cfg.decoracion || []).forEach(d => {
            const lugares = posicionesZona(cfg, d, r);
            const variar = (min, max) => min + r() * (max - min);
            switch (d.tipo) {
                case 'totora': {
                    const g = geometria(new THREE.ConeGeometry(0.16, 2.2, 5));
                    g.translate(0, 1.1, 0);
                    const tr = [];
                    lugares.forEach(l => { for (let k = 0; k < 5; k++) tr.push({ x: l.x + (r() - 0.5) * 1.6, y: l.suelo - 0.2, z: l.z + (r() - 0.5) * 1.6, s: variar(0.6, 1.2), rx: (r() - 0.5) * 0.35, rz: (r() - 0.5) * 0.35 }); });
                    agregar(crearInstancias(g, material({ color: 0x9aa64a, roughness: 0.9 }), tr, false));
                    break;
                }
                case 'chullpa': {
                    const g = geometria(new THREE.CylinderGeometry(1.1, 1.5, 4.2, 9));
                    g.translate(0, 2.1, 0);
                    agregar(crearInstancias(g, material({ color: 0xb8a07a, roughness: 0.95 }), lugares.map(l => ({ x: l.x, y: l.suelo - 0.3, z: l.z, s: variar(0.8, 1.3) }))));
                    const gt = geometria(new THREE.ConeGeometry(1.25, 1.2, 9));
                    gt.translate(0, 4.8, 0);
                    agregar(crearInstancias(gt, material({ color: 0x8a6a4a }), lugares.map(l => ({ x: l.x, y: l.suelo - 0.3, z: l.z, s: 1 }))));
                    break;
                }
                case 'casa': {
                    const gc = geometria(new THREE.BoxGeometry(1.8, 1.2, 1.4));
                    gc.translate(0, 0.6, 0);
                    const gr = geometria(new THREE.ConeGeometry(1.45, 0.9, 4));
                    gr.rotateY(Math.PI / 4);
                    gr.translate(0, 1.65, 0);
                    const tr = lugares.map(l => ({ x: l.x, y: l.suelo, z: l.z, ry: r() * Math.PI, s: variar(0.8, 1.15) }));
                    agregar(crearInstancias(gc, material({ color: 0xc8a882, roughness: 0.95 }), tr));
                    agregar(crearInstancias(gr, material({ color: 0x9a3a26, roughness: 0.85 }), tr));
                    break;
                }
                case 'arbol': {
                    const g = geometria(new THREE.ConeGeometry(0.9, 3, 6));
                    g.translate(0, 1.6, 0);
                    agregar(crearInstancias(g, material({ color: 0x2f4a28, roughness: 0.9 }), lugares.map(l => ({ x: l.x, y: l.suelo, z: l.z, s: variar(0.7, 1.4) }))));
                    break;
                }
                case 'isla_uros': {
                    const gi = geometria(new THREE.CylinderGeometry(3, 3.4, 0.5, 14));
                    const tr = lugares.map(l => ({ x: l.x, y: -8.3, z: l.z, sx: variar(0.8, 1.3), sz: variar(0.8, 1.3), sy: 1, ry: r() * 6 }));
                    agregar(crearInstancias(gi, material({ color: 0xc8b46a, roughness: 1 }), tr));
                    const gh = geometria(new THREE.ConeGeometry(0.75, 1.5, 6));
                    gh.translate(0, 0.9, 0);
                    const chozas = [];
                    tr.forEach(t => { for (let k = 0; k < 3; k++) chozas.push({ x: t.x + (r() - 0.5) * 3, y: -8.1, z: t.z + (r() - 0.5) * 3, s: variar(0.8, 1.1) }); });
                    agregar(crearInstancias(gh, material({ color: 0xd8c27a, roughness: 1 }), chozas));
                    break;
                }
                case 'balsa': {
                    const g = geometria(new THREE.SphereGeometry(1, 10, 6));
                    agregar(crearInstancias(g, material({ color: 0xbfa65a, roughness: 1 }), lugares.map(l => ({ x: l.x, y: -8.3, z: l.z, sx: 0.55, sy: 0.3, sz: 2.2, ry: r() * 0.8 - 0.4 }))));
                    break;
                }
                case 'roca': {
                    const g = geometria(new THREE.DodecahedronGeometry(1, 0));
                    const [a, b] = d.escala || [1, 2];
                    agregar(crearInstancias(g, material({ color: 0x6a5446, roughness: 0.95, flatShading: true }), lugares.map(l => ({ x: l.x, y: l.suelo + 0.1, z: l.z, s: variar(a, b), rx: r() * 3, ry: r() * 3 }))));
                    break;
                }
                case 'chimenea': {
                    // Chimeneas de hadas: columna erosionada con sombrero de roca dura
                    const gc = geometria(new THREE.CylinderGeometry(0.9, 1.6, 1, 8));
                    gc.translate(0, 0.5, 0);
                    const gs = geometria(new THREE.CylinderGeometry(1.6, 1.3, 0.8, 8));
                    const columnas = [], sombreros = [];
                    lugares.forEach(l => {
                        const alto = variar(6, 14);
                        columnas.push({ x: l.x, y: l.suelo - 0.3, z: l.z, sx: 1, sz: 1, sy: alto });
                        sombreros.push({ x: l.x, y: l.suelo - 0.3 + alto + 0.3, z: l.z, s: variar(0.9, 1.2) });
                    });
                    agregar(crearInstancias(gc, material({ color: 0x8a5a48, roughness: 0.95 }), columnas));
                    agregar(crearInstancias(gs, material({ color: 0x4a2e2a, roughness: 0.95 }), sombreros));
                    break;
                }
                case 'aguja_hielo': {
                    const g = geometria(new THREE.ConeGeometry(1.4, 6, 5));
                    g.translate(0, 3, 0);
                    agregar(crearInstancias(g, material({ color: 0xbfe2f6, emissive: 0x1a5a8a, emissiveIntensity: 0.25, roughness: 0.25, metalness: 0.1, flatShading: true }), lugares.map(l => ({ x: l.x, y: l.suelo - 0.4, z: l.z, s: variar(0.6, 1.5), rz: (r() - 0.5) * 0.3 }))));
                    break;
                }
                case 'bloque_hielo': {
                    const g = geometria(new THREE.BoxGeometry(1.6, 1, 1.6));
                    agregar(crearInstancias(g, material({ color: 0xd6eef8, roughness: 0.3, flatShading: true }), lugares.map(l => ({ x: l.x, y: l.suelo + 0.2, z: l.z, s: variar(0.6, 1.4), ry: r() * 3, rx: (r() - 0.5) * 0.4 }))));
                    break;
                }
                case 'bandera': {
                    const gp = geometria(new THREE.CylinderGeometry(0.06, 0.06, 3, 5));
                    gp.translate(0, 1.5, 0);
                    const gb = geometria(new THREE.PlaneGeometry(1.2, 0.7));
                    gb.translate(0.6, 2.6, 0);
                    const tr = lugares.map(l => ({ x: l.x, y: l.suelo, z: l.z }));
                    agregar(crearInstancias(gp, material({ color: 0x333333 }), tr, false));
                    agregar(crearInstancias(gb, material({ color: 0xff5a1a, emissive: 0x6a1a00, side: THREE.DoubleSide }), tr, false));
                    break;
                }
                case 'temparo': {
                    const g = geometria(new THREE.IcosahedronGeometry(1, 0));
                    agregar(crearInstancias(g, material({ color: 0xe6f2fa, roughness: 0.35, flatShading: true }), lugares.map(l => ({ x: l.x, y: -8.45, z: l.z, sx: variar(1.2, 3.4), sy: 0.25, sz: variar(1.2, 3), ry: r() * 6 }))));
                    break;
                }
                case 'iceberg': {
                    const g = geometria(new THREE.IcosahedronGeometry(1, 1));
                    agregar(crearInstancias(g, material({ color: 0xd8ecf8, emissive: 0x0a3a5a, emissiveIntensity: 0.3, roughness: 0.3, flatShading: true }), lugares.map(l => ({ x: l.x, y: -8.6, z: l.z, sx: variar(2.5, 4.5), sy: variar(1.4, 2.6), sz: variar(2.5, 5), ry: r() * 6 }))));
                    break;
                }
                case 'torre_hielo': {
                    const g = geometria(new THREE.CylinderGeometry(0.8, 1.4, 7, 6));
                    g.translate(0, 3.5, 0);
                    const tr = lugares.map(l => ({ x: l.x, y: l.suelo - 0.4, z: l.z, s: variar(0.9, 1.3) }));
                    agregar(crearInstancias(g, material({ color: 0x9ab8cc, roughness: 0.4 }), tr));
                    const gl = geometria(new THREE.SphereGeometry(0.45, 10, 8));
                    const matFaro = new THREE.MeshBasicMaterial({ color: 0x5ff2ff });
                    recursos.materiales.push(matFaro);
                    agregar(crearInstancias(gl, matFaro, tr.map(t => ({ x: t.x, y: t.y + 7.5 * t.s, z: t.z })), false));
                    break;
                }
                case 'crater': {
                    // Resplandor de los cráteres y columnas de humo sobre cada volcán
                    const gd = geometria(new THREE.CircleGeometry(3.6, 18));
                    gd.rotateX(-Math.PI / 2);
                    const tr = (cfg.volcanes || []).map(([vx, vz]) => ({ x: vx, y: cfg.elevacion(vx, vz) + 0.2, z: vz }));
                    const matLava = new THREE.MeshBasicMaterial({ color: 0xff7a20 });
                    recursos.materiales.push(matLava);
                    agregar(crearInstancias(gd, matLava, tr, false));
                    tr.forEach(t => recursos.humos.push({ x: t.x, y: t.y + 2, z: t.z, escala: 9 }));
                    break;
                }
                case 'obsidiana': {
                    const g = geometria(new THREE.ConeGeometry(0.6, 2.6, 4));
                    g.translate(0, 1.2, 0);
                    agregar(crearInstancias(g, material({ color: 0x14101a, roughness: 0.15, metalness: 0.4, flatShading: true }), lugares.map(l => ({ x: l.x, y: l.suelo - 0.2, z: l.z, s: variar(0.6, 1.6), rz: (r() - 0.5) * 0.5, rx: (r() - 0.5) * 0.5 }))));
                    break;
                }
                case 'roca_lava': {
                    const g = geometria(new THREE.DodecahedronGeometry(1, 0));
                    agregar(crearInstancias(g, material({ color: 0x2a1a16, emissive: 0x5a1400, emissiveIntensity: 0.6, roughness: 0.9, flatShading: true }), lugares.map(l => ({ x: l.x, y: l.suelo, z: l.z, s: variar(0.5, 1.2), rx: r() * 3, ry: r() * 3 }))));
                    break;
                }
                case 'fuente_lava': {
                    const g = geometria(new THREE.ConeGeometry(0.9, 3.4, 8, 1, true));
                    g.translate(0, 1.7, 0);
                    const matFuente = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
                    recursos.materiales.push(matFuente);
                    const malla = agregar(crearInstancias(g, matFuente, lugares.map(l => ({ x: l.x, y: -8.7, z: l.z, s: variar(0.8, 1.2) })), false));
                    recursos.fuentes.push(malla);
                    break;
                }
                case 'humo':
                    lugares.forEach(l => recursos.humos.push({ x: l.x, y: l.suelo + 3, z: l.z, escala: 7 }));
                    break;
                case 'satelite': {
                    const gc = geometria(new THREE.BoxGeometry(1.2, 1.2, 1.8));
                    const gp = geometria(new THREE.BoxGeometry(5, 0.06, 1.4));
                    const tr = lugares.map(l => ({ x: l.x, y: variar(-9, -5.5), z: l.z, ry: r() * 6, rx: (r() - 0.5) * 0.8 }));
                    agregar(crearInstancias(gc, material({ color: 0xb8a060, metalness: 0.7, roughness: 0.35 }), tr));
                    agregar(crearInstancias(gp, material({ color: 0x1a3a7a, emissive: 0x0a1a4a, emissiveIntensity: 0.4, metalness: 0.5, roughness: 0.25 }), tr));
                    break;
                }
                case 'chatarra': {
                    const g = geometria(new THREE.TetrahedronGeometry(1, 0));
                    const [y0, y1] = d.y || [-9.5, -5.5];
                    agregar(crearInstancias(g, material({ color: 0x8a8e96, metalness: 0.6, roughness: 0.4, flatShading: true }), lugares.map(l => ({ x: l.x, y: variar(y0, y1), z: l.z, s: variar(0.3, 1.1), rx: r() * 6, ry: r() * 6 }))));
                    break;
                }
                case 'viga': {
                    const g = geometria(new THREE.BoxGeometry(46, 0.8, 1.6));
                    const tr = [-60, -20, 20, 60].map(z => ({ x: 0, y: -5.6, z }));
                    agregar(crearInstancias(g, material({ color: 0x4a4e5c, metalness: 0.6, roughness: 0.4 }), tr));
                    const gl = geometria(new THREE.BoxGeometry(44, 0.12, 0.25));
                    const matLuz = new THREE.MeshBasicMaterial({ color: 0xff2a4a });
                    recursos.materiales.push(matLuz);
                    recursos.alertas.push(matLuz);
                    agregar(crearInstancias(gl, matLuz, tr.map(t => ({ x: 0, y: -5.15, z: t.z + 0.6 })), false));
                    break;
                }
                case 'conducto': {
                    const g = geometria(new THREE.CylinderGeometry(0.45, 0.45, 160, 10));
                    g.rotateX(Math.PI / 2);
                    const matConducto = new THREE.MeshStandardMaterial({ color: 0x3a2a5a, emissive: 0x9a3aff, emissiveIntensity: 0.9, roughness: 0.3, metalness: 0.5 });
                    recursos.materiales.push(matConducto);
                    recursos.conductos.push(matConducto);
                    agregar(crearInstancias(g, matConducto, [{ x: -22.8, y: -1.2, z: 0 }, { x: 22.8, y: -1.2, z: 0 }], false));
                    break;
                }
                case 'baliza': {
                    const gt = geometria(new THREE.BoxGeometry(1.6, 4, 1.6));
                    gt.translate(0, 2, 0);
                    const tr = lugares.map(l => ({ x: l.x, y: l.suelo, z: l.z, sy: variar(0.8, 1.8) }));
                    agregar(crearInstancias(gt, material({ color: 0x3a3e4a, metalness: 0.6, roughness: 0.4 }), tr));
                    const gb = geometria(new THREE.SphereGeometry(0.4, 10, 8));
                    const matBaliza = new THREE.MeshBasicMaterial({ color: 0xff2a3a });
                    recursos.materiales.push(matBaliza);
                    recursos.alertas.push(matBaliza);
                    agregar(crearInstancias(gb, matBaliza, tr.map(t => ({ x: t.x, y: t.y + 4 * t.sy + 0.4, z: t.z })), false));
                    break;
                }
                default:
                    break;
            }
        });
        return grupo;
    }

    // ------------------------------------------------------------------------
    // CLIMA: UN ÚNICO OBJETO DE PARTÍCULAS SOBRE LA ZONA DE JUEGO
    // ------------------------------------------------------------------------
    const PERFILES_CLIMA = {
        polen: { puntos: true, color: 0xfff2b0, tam: 0.22, opacidad: 0.55, vel: [0.6, -0.25, 0], aditivo: false },
        lluvia: { lineas: true, color: 0xaecbe8, largo: 1.4, opacidad: 0.32, vel: [4, -36, 0] },
        lluvia_intensa: { lineas: true, color: 0xb8b0ff, largo: 1.9, opacidad: 0.42, vel: [11, -44, 0] },
        nieve: { puntos: true, color: 0xffffff, tam: 0.26, opacidad: 0.85, vel: [0.8, -2.6, 0], vaiven: 1.2 },
        nieve_intensa: { puntos: true, color: 0xe8f6ff, tam: 0.3, opacidad: 0.9, vel: [2.2, -3.6, 0], vaiven: 1.6 },
        brasas: { puntos: true, color: 0xff8a2a, tam: 0.3, opacidad: 0.9, vel: [0.4, 3.2, 0], aditivo: true, vaiven: 0.8 },
        ceniza: { puntos: true, color: 0x8a807a, tam: 0.24, opacidad: 0.7, vel: [0.6, -1.6, 0], vaiven: 0.7 },
        chispas: { puntos: true, color: 0x9ae8ff, tam: 0.2, opacidad: 1, vel: [0, -9, 0], aditivo: true },
        polvo_orbital: { puntos: true, color: 0xcfe0ff, tam: 0.16, opacidad: 0.7, vel: [0, 0, 0], aditivo: true }
    };
    const CAJA_CLIMA = { x: 60, y0: -9, y1: 12, z0: -75, z1: 26 };

    function crearClima(cfgClima, recursos, factorCantidad) {
        if (!cfgClima) return null;
        const perfil = PERFILES_CLIMA[cfgClima.tipo];
        if (!perfil) return null;
        const n = Math.max(20, Math.round(cfgClima.cantidad * factorCantidad));
        const datos = new Float32Array(n * 3);
        const r = rng(n * 31);
        for (let i = 0; i < n; i++) {
            datos[i * 3] = (r() - 0.5) * CAJA_CLIMA.x;
            datos[i * 3 + 1] = CAJA_CLIMA.y0 + r() * (CAJA_CLIMA.y1 - CAJA_CLIMA.y0);
            datos[i * 3 + 2] = CAJA_CLIMA.z0 + r() * (CAJA_CLIMA.z1 - CAJA_CLIMA.z0);
        }
        const geom = new THREE.BufferGeometry();
        recursos.geometrias.push(geom);
        let objeto;
        if (perfil.lineas) {
            const pos = new Float32Array(n * 6);
            geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
            const mat = new THREE.LineBasicMaterial({ color: perfil.color, transparent: true, opacity: perfil.opacidad, depthWrite: false });
            recursos.materiales.push(mat);
            objeto = new THREE.LineSegments(geom, mat);
        } else {
            geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(datos), 3));
            const mat = new THREE.PointsMaterial({
                color: perfil.color, size: perfil.tam, map: recursos.texturaPunto, transparent: true, opacity: perfil.opacidad,
                depthWrite: false, blending: perfil.aditivo ? THREE.AdditiveBlending : THREE.NormalBlending, sizeAttenuation: true
            });
            recursos.materiales.push(mat);
            objeto = new THREE.Points(geom, mat);
        }
        objeto.frustumCulled = false;
        objeto.renderOrder = 7;
        return { objeto, perfil, datos, n };
    }

    function actualizarClima(clima, dt, desplazamiento, t) {
        if (!clima) return;
        const { perfil, datos, n } = clima;
        const pos = clima.objeto.geometry.attributes.position.array;
        const [vx, vy] = perfil.vel;
        for (let i = 0; i < n; i++) {
            const k = i * 3;
            const vaiven = perfil.vaiven ? Math.sin(t * 1.3 + i) * perfil.vaiven : 0;
            datos[k] += (vx + vaiven) * dt;
            datos[k + 1] += vy * dt;
            datos[k + 2] += desplazamiento * (perfil.lineas ? 1.15 : 0.9);
            if (datos[k + 1] < CAJA_CLIMA.y0) datos[k + 1] = CAJA_CLIMA.y1;
            if (datos[k + 1] > CAJA_CLIMA.y1) datos[k + 1] = CAJA_CLIMA.y0;
            if (datos[k + 2] > CAJA_CLIMA.z1) datos[k + 2] -= (CAJA_CLIMA.z1 - CAJA_CLIMA.z0);
            if (datos[k] > CAJA_CLIMA.x / 2) datos[k] -= CAJA_CLIMA.x;
            if (datos[k] < -CAJA_CLIMA.x / 2) datos[k] += CAJA_CLIMA.x;
            if (perfil.lineas) {
                const j = i * 6;
                const l = perfil.largo;
                pos[j] = datos[k]; pos[j + 1] = datos[k + 1]; pos[j + 2] = datos[k + 2];
                pos[j + 3] = datos[k] - vx * l / 40; pos[j + 4] = datos[k + 1] - vy * l / 40; pos[j + 5] = datos[k + 2] - desplazamiento * 2;
            } else {
                pos[k] = datos[k]; pos[k + 1] = datos[k + 1]; pos[k + 2] = datos[k + 2];
            }
        }
        clima.objeto.geometry.attributes.position.needsUpdate = true;
    }

    // Dirección artística propia: una paleta por territorio, horizonte en planos
    // y detalles de cercanía. No se añaden luces ni texturas externas.
    const PALETAS_CIELO = [
        [0x102e54, 0x638fac, 0xffd09a], [0x271b43, 0xc16c62, 0xffd49c],
        [0x162334, 0x526779, 0xa0acb2], [0x070c25, 0x353463, 0x8d729d],
        [0x1e497b, 0x94c6e3, 0xf0e4cc], [0x020d21, 0x174b60, 0x72b8a4],
        [0x190e22, 0x5c2c37, 0xe49060], [0x080a13, 0x442127, 0xac5036],
        [0x010207, 0x02050e, 0x17395b], [0x03040e, 0x211c40, 0x765c99]
    ];
    function crearDireccionArtistica(nivel, cfg, ctx, recursos) {
        const grupo = new THREE.Group(); grupo.name = 'atmosfera_original_' + nivel;
        const paleta = PALETAS_CIELO[nivel - 1] || PALETAS_CIELO[0];
        const detalle = Math.max(0.4, Math.min(1, ctx.factorClima || 1));
        const guardarG = g => { recursos.geometrias.push(g); return g; };
        const guardarM = m => { recursos.materiales.push(m); return m; };
        const cielo = new THREE.ShaderMaterial({
            side: THREE.BackSide, depthWrite: false, fog: false,
            uniforms: { cenit: { value: new THREE.Color(paleta[0]) }, horizonte: { value: new THREE.Color(paleta[1]) }, bruma: { value: new THREE.Color(paleta[2]) }, tiempo: { value: 0 }, nuboso: { value: [3, 4, 7, 8].includes(nivel) ? 1 : 0.28 } },
            vertexShader: 'varying vec3 direccion; void main(){ direccion=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
            fragmentShader: `uniform vec3 cenit,horizonte,bruma; uniform float tiempo,nuboso; varying vec3 direccion;
                void main(){ vec3 d=normalize(direccion); float h=clamp(d.y*.85+.12,0.,1.);
                    vec3 c=mix(horizonte,cenit,smoothstep(.02,.75,h));
                    c=mix(c,bruma,exp(-abs(d.y+.025)*15.)*${nivel>=9?'.07':'.5'});
                    float nube=sin(d.x*18.+d.z*9.+tiempo*.025)*sin(d.z*24.-d.x*8.);
                    float bandas=smoothstep(.25,.8,nube)*exp(-abs(d.y-.18)*7.);
                    c=mix(c,bruma,bandas*nuboso*.16); gl_FragColor=vec4(c,1.);
                    #include <tonemapping_fragment>
                    #include <encodings_fragment>
                }`
        });
        guardarM(cielo);
        const boveda = new THREE.Mesh(guardarG(new THREE.SphereGeometry(245, 24, 12)), cielo);
        boveda.position.set(0, 0, -8); boveda.renderOrder = -20; boveda.frustumCulled = false;
        grupo.add(boveda);
        // Tres cordilleras en profundidad. La parte central queda al fondo del
        // campo jugable (z<-155); no cambia ninguna altura ni colisión del corredor.
        if (nivel !== 9) {
            const capas = detalle < 0.6 ? 2 : 3;
            for (let capa = 0; capa < capas; capa++) {
                const r = rng(nivel * 553 + capa * 79), vertices = [], colores = [];
                const z = -225 + capa * 25, fondo = new THREE.Color(paleta[1]), roca = new THREE.Color(cfg.ambiente.suelo);
                const color = roca.clone().lerp(fondo, 0.75 - capa * 0.2);
                for (let i = 0; i < 38; i++) {
                    const x = -190 + i * 10, siguiente = x + 10;
                    const altura = (xx) => nivel === 10 ? -5 + ((Math.floor((xx + 200) / 22) % 3) + 1) * 7 : -4 + 15 * Math.abs(Math.sin(xx * .047 + capa * 1.7)) + 12 * Math.abs(Math.sin(xx * .093 + nivel));
                    const y0 = altura(x), y1 = altura(siguiente);
                    vertices.push(x,-65,z, siguiente,-65,z, x,y0,z, x,y0,z, siguiente,-65,z, siguiente,y1,z);
                    for (let k = 0; k < 6; k++) colores.push(color.r,color.g,color.b);
                }
                const g = guardarG(new THREE.BufferGeometry());
                g.setAttribute('position', new THREE.Float32BufferAttribute(vertices,3));
                g.setAttribute('color', new THREE.Float32BufferAttribute(colores,3));
                const mat = guardarM(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }));
                const m = new THREE.Mesh(g, mat); m.name = 'horizonte_' + capa; grupo.add(m);
            }
        }
        // Disco solar/lunar suavizado por un halo de densidad, no un fogonazo.
        const c = lienzo(128), dibujo = c.getContext('2d');
        const radial = dibujo.createRadialGradient(64,64,0,64,64,64);
        radial.addColorStop(0,'rgba(255,250,220,1)'); radial.addColorStop(.13,'rgba(255,235,190,.95)');
        radial.addColorStop(.2,'rgba(255,215,160,.22)'); radial.addColorStop(1,'rgba(255,200,130,0)');
        dibujo.fillStyle=radial; dibujo.fillRect(0,0,128,128);
        const tex = new THREE.CanvasTexture(c); recursos.texturas.push(tex);
        if (![3,4,7,8,10].includes(nivel)) {
            const m = guardarM(new THREE.SpriteMaterial({ map: tex, color: nivel === 6 ? 0xaad5ff : 0xffe0b0, transparent: true, opacity: .75, depthWrite: false, fog: false }));
            const disco = new THREE.Sprite(m); disco.position.set(nivel === 2 ? -70 : 65, nivel === 2 ? 6 : 34, -180); disco.scale.set(48,48,1); grupo.add(disco);
        }
        if ([4,6,9,10].includes(nivel)) {
            const r = rng(7741 + nivel), n = Math.floor((nivel >= 9 ? 240 : 100) * detalle), puntos=[];
            for(let i=0;i<n;i++) puntos.push((r()-.5)*350, -100+r()*180, -170-r()*70);
            const g=guardarG(new THREE.BufferGeometry()); g.setAttribute('position',new THREE.Float32BufferAttribute(puntos,3));
            const mat=guardarM(new THREE.PointsMaterial({color:0xb9d6f5,size:nivel>=9?.8:.5,sizeAttenuation:true,transparent:true,opacity:.75,depthWrite:false,fog:false}));
            const estrellas=new THREE.Points(g,mat); estrellas.name='estrellas_lejanas'; estrellas.userData.cantidadOriginal=n; grupo.add(estrellas);
        }
        // Atmósfera rasante sobre el planeta esférico: solo el borde dispersa luz.
        if (nivel === 9) {
            const g=guardarG(new THREE.SphereGeometry(172,48,32));
            const m=guardarM(new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.FrontSide,
                uniforms:{colorAtmosfera:{value:new THREE.Color(0x64bbef)}},
                vertexShader:'varying vec3 n,v; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
                fragmentShader:'uniform vec3 colorAtmosfera;varying vec3 n,v;void main(){float borde=pow(1.-abs(dot(normalize(n),normalize(v))),3.);gl_FragColor=vec4(colorAtmosfera,borde*.36);}'
            }));
            const limbo=new THREE.Mesh(g,m);limbo.position.set(0,-195,-100);grupo.add(limbo);
        }
        return {grupo, cielo, detalle};
    }

    function agregarHitosOriginales(nivel, cfg, recursos, detalle) {
        const grupo = new THREE.Group(); grupo.name='hitos_identidad_'+nivel;
        const geom = g => {recursos.geometrias.push(g);return g;};
        const mat = props => {const m=new THREE.MeshStandardMaterial(Object.assign({roughness:.78,metalness:.12},props));recursos.materiales.push(m);return m;};
        const cajas = [], coronas = [], luces = [];
        // La envolvente de los hitos permanece fuera de |x|<=20.5; el menor
        // x es 27 y la semianchura máxima 4.8, incluso en sus bases.
        const posiciones=[[-31,-44],[34,26],[-39,64],[43,-72]].slice(0,detalle<.6?2:4);
        posiciones.forEach(([x,z],i)=>{
            const y=cfg.elevacion?cfg.elevacion(x,z):-13;
            if(nivel<=2){
                // Andenes de piedra y silueta escalonada de una chakana, tallada
                // con proporciones propias en lugar de pegar un icono plano.
                for(let k=0;k<3;k++)cajas.push({x,y:y+k*.8,z,sx:8-k*1.6,sy:.8,sz:5-k*.9});
                cajas.push({x,y:y+3.2,z,sx:3.2,sy:.8,sz:.7},{x,y:y+4,z,sx:1.5,sy:2.5,sz:.7});
                coronas.push({x:x+3.8,y:y+2.2,z,sx:.16,sy:4,sz:.16});
                luces.push({x:x+3.8,y:y+4,z,sx:1.4,sy:.65,sz:.08});
            }else if(nivel<=4){
                cajas.push({x,y:y+3,z,sx:2,sy:6,sz:2},{x,y:y+6.3,z,sx:4.6,sy:.65,sz:3});
                coronas.push({x,y:y+8,z,sx:.3,sy:3,sz:.3});
                luces.push({x,y:y+9.5,z,sx:1.6,sy:.25,sz:1.6});
            }else if(nivel<=6){
                coronas.push({x,y:y+5,z,sx:2,sy:10,sz:2},{x:x+2.2,y:y+2,z:z+2,sx:1.2,sy:4,sz:1.2});
                luces.push({x,y:y+3,z:z+.8,sx:.16,sy:4.5,sz:.16});
            }else if(nivel<=8){
                coronas.push({x,y:y+3.5,z,sx:2.8,sy:7,sz:2.8},{x:x+3,y:y+1.8,z:z+2,sx:1.5,sy:3.6,sz:1.5});
                luces.push({x,y:y+3.5,z:z+1.4,sx:.15,sy:4.5,sz:.15});
            }else{
                cajas.push({x,y:y+1,z,sx:2.5,sy:2,sz:5},{x,y:y+5,z,sx:.7,sy:8,sz:.7});
                coronas.push({x,y:y+8,z,sx:6,sy:.3,sz:3});
                luces.push({x:x-2.5,y:y+8,z,sx:.25,sy:.25,sz:3},{x:x+2.5,y:y+8,z,sx:.25,sy:.25,sz:3});
            }
        });
        if(cajas.length)grupo.add(crearInstancias(geom(new THREE.BoxGeometry(1,1,1)),mat({color:nivel<=2?0xbca27d:(nivel>=9?0x728397:0x514b59)}),cajas,false));
        if(coronas.length)grupo.add(crearInstancias(geom(nivel>=5&&nivel<=8?new THREE.ConeGeometry(.8,1,6):new THREE.BoxGeometry(1,1,1)),mat({color:nivel<=2?0x706653:(nivel<=6?0xa9d8e8:0x282b39),metalness:nivel>=9?.7:.15,roughness:nivel<=6?.3:.7}),coronas,false));
        if(luces.length)grupo.add(crearInstancias(geom(new THREE.BoxGeometry(1,1,1)),mat({color:nivel<=2?0xac3b30:(nivel<=6?0x8fe5df:0xff9850),emissive:nivel<=2?0x39100b:(nivel<=6?0x23637a:0x91330b),emissiveIntensity:.55}),luces,false));
        return grupo;
    }

    function mejorarMaterialFluido(material, agua, nivel) {
        const lava=agua.textura==='lava', hielo=agua.textura==='hielo';
        const tiempo={value:0}, intensidad={value:1};
        material.onBeforeCompile=shader=>{
            shader.uniforms.tiempoFluido=tiempo;shader.uniforms.intensidadFluido=intensidad;
            const cabecera='uniform float tiempoFluido; uniform float intensidadFluido; varying vec3 posicionFluido;\n';
            shader.vertexShader=cabecera+shader.vertexShader;
            const olas=`float ondaX=position.x*.65+tiempoFluido*.8; float ondaZ=position.z*${(OMEGA*8).toFixed(9)}+tiempoFluido*1.1;`;
            shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\n'+olas+`objectNormal=normalize(objectNormal+vec3(-cos(ondaX)*.09,0.,-sin(ondaZ)*.08)*intensidadFluido);`);
            shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nposicionFluido=position;'+(hielo?'':`transformed.y+=(sin(ondaX)*.035+cos(ondaZ)*.045)*intensidadFluido;`));
            shader.fragmentShader=cabecera+shader.fragmentShader;
            shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
                float banda=sin(posicionFluido.x*.9+sin(posicionFluido.z*${(OMEGA*4).toFixed(9)}+tiempoFluido*.25));
                float veta=smoothstep(.86,.995,banda*sin(posicionFluido.z*.43-posicionFluido.x*.19+tiempoFluido*.5));
                ${lava?`diffuseColor.rgb*=.72+.28*veta; totalEmissiveRadiance*=.8+.3*veta;`:`diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.56,.76,.82),veta*.08);`}`);
        };
        material.customProgramCacheKey=()=> 'condor_fluido_'+(lava?'lava':(hielo?'hielo':'agua'));
        return {tiempo,intensidad};
    }

    // ------------------------------------------------------------------------
    // CONSTRUCCIÓN DE UNA INSTANCIA DE ESCENARIO
    // ------------------------------------------------------------------------
    function construir(nivel, ctx) {
        const cfg = ESCENARIOS[nivel] || ESCENARIOS[1];
        cfg.semilla = cfg.semilla || nivel * 7919;
        const recursos = { geometrias: [], materiales: [], texturas: [], humos: [], fuentes: [], alertas: [], conductos: [], texturaPunto: ctx.texturas.particulaHumo };
        const grupo = new THREE.Group();
        grupo.name = 'escenario_' + nivel;
        const sectores = [];
        const direccionArtistica = crearDireccionArtistica(nivel, cfg, ctx, recursos);
        grupo.add(direccionArtistica.grupo);

        // 1. Terreno periódico compartido por los 5 sectores
        let geomTerreno = null, matTerreno = null;
        if (cfg.elevacion) {
            geomTerreno = new THREE.PlaneGeometry(ANCHO_TERRENO, PERIODO, 100, 96);
            geomTerreno.rotateX(-Math.PI / 2);
            const pos = geomTerreno.attributes.position;
            const uv = geomTerreno.attributes.uv;
            const colores = new Float32Array(pos.count * 3);
            const normales = geomTerreno.attributes.normal;
            const eps = 0.3;
            const elev = (x, z) => cfg.elevacion(x, z);
            for (let i = 0; i < pos.count; i++) {
                const x = pos.getX(i), z = pos.getZ(i);
                const h = elev(x, z);
                pos.setY(i, h);
                const nx = elev(x - eps, z) - elev(x + eps, z);
                const nz = elev(x, z - eps) - elev(x, z + eps);
                const inv = 1 / Math.hypot(nx, 2 * eps, nz);
                normales.setXYZ(i, nx * inv, 2 * eps * inv, nz * inv);
                const c = cfg.color(x, z, h);
                // Variación de tono a gran escala (rompe la uniformidad sin costuras)
                const v = 1 + ruido(x * 0.6, z, 21) * 0.035;
                colores[i * 3] = Math.min(1, c[0] * v); colores[i * 3 + 1] = Math.min(1, c[1] * v); colores[i * 3 + 2] = Math.min(1, c[2] * v);
                uv.setXY(i, x / cfg.escalaTextura, z / cfg.escalaTextura);
            }
            geomTerreno.setAttribute('color', new THREE.BufferAttribute(colores, 3));
            pos.needsUpdate = true;
            normales.needsUpdate = true;
            recursos.geometrias.push(geomTerreno);

            const texDetalle = texturaDetalle(cfg.textura, nivel * 13);
            recursos.texturas.push(texDetalle);
            const props = { map: texDetalle, vertexColors: true, roughness: cfg.rugosidad || 0.9, metalness: cfg.metal || 0.03, envMapIntensity: 0.25 };
            if (cfg.emisionTrinchera) {
                const texEm = texturaEmisionTrinchera();
                recursos.texturas.push(texEm);
                Object.assign(props, { emissive: cfg.emisionTrinchera.color, emissiveMap: texEm, emissiveIntensity: cfg.emisionTrinchera.intensidad });
            }
            matTerreno = new THREE.MeshStandardMaterial(props);
            recursos.materiales.push(matTerreno);
            if (cfg.emisionTrinchera) recursos.conductos.push(matTerreno);
        }

        // 2. Agua / lava / hielo
        let geomAgua = null, matAgua = null, texAgua = null, fluidoArtistico = null;
        if (cfg.agua) {
            const a = cfg.agua;
            geomAgua = new THREE.PlaneGeometry(a.ancho, PERIODO, a.tipo === 'rio' ? 24 : 8, 96);
            geomAgua.rotateX(-Math.PI / 2);
            if (a.tipo === 'rio') {
                const p = geomAgua.attributes.position;
                for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + meandro(p.getZ(i), a.amp[0], a.amp[1]));
                geomAgua.computeVertexNormals();
            }
            recursos.geometrias.push(geomAgua);
            texAgua = texturaFluido(a.textura || 'agua');
            texAgua.repeat.set(a.tipo === 'rio' ? 2 : a.ancho / 8, PERIODO / 9);
            recursos.texturas.push(texAgua);
            const props = { map: texAgua, color: a.color, emissive: a.emisivo, emissiveIntensity: a.intEmisiva, metalness: a.metal, roughness: a.rugosidad, envMapIntensity: 0.6 };
            if (a.textura === 'lava') props.emissiveMap = texAgua;
            matAgua = new THREE.MeshStandardMaterial(props);
            fluidoArtistico = mejorarMaterialFluido(matAgua, a, nivel);
            recursos.materiales.push(matAgua);
        }

        // 3. Espacio: planeta lejano con dos capas de nubes (paralaje)
        let planeta = null, nubesPlaneta = null;
        if (cfg.espacio === 'planeta') {
            const texP = texturaPlaneta('superficie');
            texP.repeat.set(1, 1);
            const texN = texturaPlaneta('nubes');
            texN.repeat.set(1, 1);
            recursos.texturas.push(texP, texN);
            const geomP = new THREE.SphereGeometry(170, 48, 32);
            recursos.geometrias.push(geomP);
            const matP = new THREE.MeshStandardMaterial({ map: texP, color: 0x7e9ba3, roughness: 0.85, metalness: 0, emissive: 0x0a1a3a, emissiveIntensity: 0.12 });
            const matN = new THREE.MeshBasicMaterial({ map: texN, transparent: true, opacity: 0.58, depthWrite: false });
            recursos.materiales.push(matP, matN);
            planeta = new THREE.Mesh(geomP, matP);
            planeta.position.set(0, -195, -100);
            planeta.rotation.set(0.85, 0.4, 0.25);
            nubesPlaneta = new THREE.Mesh(geomP, matN);
            nubesPlaneta.position.set(0, -195, -100);
            nubesPlaneta.scale.setScalar(1.006);
            nubesPlaneta.rotation.copy(planeta.rotation);
            grupo.add(planeta, nubesPlaneta);
        }

        // 4. Decoración (misma en cada sector: el escenario es periódico)
        const decoracion = construirDecoracion(cfg, recursos);
        decoracion.add(agregarHitosOriginales(nivel, cfg, recursos, direccionArtistica.detalle));

        SECTORES_Z.forEach((z, idx) => {
            const sector = new THREE.Group();
            sector.position.set(0, 0, z);
            if (geomTerreno) {
                const t = new THREE.Mesh(geomTerreno, matTerreno);
                t.receiveShadow = true;
                sector.add(t);
            }
            if (geomAgua) {
                const w = new THREE.Mesh(geomAgua, matAgua);
                w.position.y = cfg.agua.y;
                w.receiveShadow = true;
                sector.add(w);
            }
            sector.add(idx === 0 ? decoracion : decoracion.clone());
            grupo.add(sector);
            sectores.push(sector);
        });

        // 5. Humo de volcanes y chimeneas (sprites que se desplazan con su sector)
        recursos.humos.forEach(h => {
            sectores.forEach(sector => {
                const mat = new THREE.SpriteMaterial({ map: ctx.texturas.particulaHumo, color: 0x3a302c, transparent: true, opacity: 0.5, depthWrite: false });
                recursos.materiales.push(mat);
                const s = new THREE.Sprite(mat);
                s.position.set(h.x, h.y + h.escala * 0.4, h.z);
                s.scale.set(h.escala, h.escala * 1.6, 1);
                s.userData.base = h.y + h.escala * 0.4;
                sector.add(s);
            });
        });

        // 6. Nubes / bruma
        const nubes = [];
        if (cfg.nubes) {
            const r = rng(nivel * 101);
            for (let i = 0; i < cfg.nubes.cantidad; i++) {
                const mat = new THREE.SpriteMaterial({ map: ctx.texturas.particulaHumo, color: cfg.nubes.color, transparent: true, opacity: cfg.nubes.opacidad, depthWrite: false });
                recursos.materiales.push(mat);
                const s = new THREE.Sprite(mat);
                const escala = 16 + r() * 16;
                s.scale.set(escala, escala * 0.42, 1);
                const baja = cfg.nubes.bajas || i % 2 === 0;
                s.position.set(baja ? (r() - 0.5) * 34 : (r() < 0.5 ? -1 : 1) * (32 + r() * 24), baja ? -7 + r() * 1.8 : 1.5 + r() * 4, -200 + i * (220 / cfg.nubes.cantidad));
                s.renderOrder = 1;
                grupo.add(s);
                nubes.push(s);
            }
        }

        // 7. Aurora polar: cortinas aditivas ondulantes en los flancos
        const auroras = [];
        if (cfg.aurora) {
            const c = lienzo(128);
            const g2 = c.getContext('2d');
            const grad = g2.createLinearGradient(0, 0, 0, 128);
            grad.addColorStop(0, 'rgba(120,80,255,0)');
            grad.addColorStop(0.35, 'rgba(120,90,255,0.6)');
            grad.addColorStop(0.7, 'rgba(60,255,170,0.9)');
            grad.addColorStop(1, 'rgba(60,255,170,0)');
            g2.fillStyle = grad;
            g2.fillRect(0, 0, 128, 128);
            const filamentos = rng(nivel * 183);
            for (let i = 0; i < 90; i++) { const x=filamentos()*128; g2.fillStyle='rgba(160,255,215,'+(0.04+filamentos()*.11)+')'; g2.fillRect(x,10+filamentos()*40,.4+filamentos()*.8,60+filamentos()*60); }
            const texA = new THREE.CanvasTexture(c);
            recursos.texturas.push(texA);
            const geomA = new THREE.PlaneGeometry(70, 16, 24, 1);
            recursos.geometrias.push(geomA);
            [-1, 1].forEach(lado => {
                const mat = new THREE.MeshBasicMaterial({ map: texA, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
                recursos.materiales.push(mat);
                const m = new THREE.Mesh(geomA.clone(), mat);
                recursos.geometrias.push(m.geometry);
                m.position.set(lado * 46, 6, -40);
                m.rotation.y = lado * Math.PI / 2.4;
                m.userData.base = m.geometry.attributes.position.array.slice();
                grupo.add(m);
                auroras.push(m);
            });
        }

        // 8. Clima y relámpagos
        const clima = crearClima(cfg.clima, recursos, ctx.factorClima);
        if (clima) grupo.add(clima.objeto);

        let rayo = null;
        if (cfg.relampagos && cfg.relampagos.rayos) {
            const geomR = new THREE.BufferGeometry();
            geomR.setAttribute('position', new THREE.BufferAttribute(new Float32Array(16 * 3), 3));
            const matR = new THREE.LineBasicMaterial({ color: cfg.relampagos.color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
            recursos.geometrias.push(geomR);
            recursos.materiales.push(matR);
            rayo = new THREE.Line(geomR, matR);
            rayo.frustumCulled = false;
            grupo.add(rayo);
        }

        const r = rng(nivel * 977);
        const intervalo = (iv) => iv[0] + r() * (iv[1] - iv[0]);
        const estado = {
            proximoRelampago: cfg.relampagos ? intervalo(cfg.relampagos.intervalo) : Infinity,
            proximaErupcion: cfg.erupciones ? intervalo(cfg.erupciones.intervalo) : Infinity,
            destello: 0,
            pulsoErupcion: 0
        };

        function aplicarAmbiente() {
            const a = cfg.ambiente;
            ctx.escena.background = new THREE.Color(a.fondo);
            ctx.escena.fog = new THREE.FogExp2(a.niebla, a.densidad);
            ctx.luces.sol.color.setHex(a.sol);
            ctx.luces.sol.intensity = a.intSol;
            ctx.luces.sol.position.set(a.solPos[0], a.solPos[1], a.solPos[2]);
            ctx.luces.ambiente.color.setHex(a.cielo);
            ctx.luces.ambiente.groundColor.setHex(a.suelo);
            ctx.luces.ambiente.intensity = a.intHemi;
            ctx.renderizador.toneMappingExposure = a.exposicion;
        }

        let ultimaCalidadArtistica = null, climaVisualPreparado = false;
        function actualizar(dt, t, desplazamiento) {
            const opciones = window.EntradaJuego && window.EntradaJuego.configuracion ? window.EntradaJuego.configuracion() : {};
            const reducirMovimiento = ctx.reducirMovimiento ? !!ctx.reducirMovimiento() : !!opciones.reducirMovimiento;
            const reducirDestellos = ctx.reducirDestellos ? !!ctx.reducirDestellos() : !!opciones.reducirDestellos;
            const tiempoVisual = reducirMovimiento ? 0 : t;
            const calidad = ctx.calidadGrafica ? ctx.calidadGrafica() : 'alta';
            if (calidad !== ultimaCalidadArtistica) {
                ultimaCalidadArtistica = calidad;
                const bajo = calidad === 'baja';
                direccionArtistica.grupo.children.forEach(obj => {
                    if (obj.name === 'horizonte_2') obj.visible = !bajo;
                    if (obj.name === 'estrellas_lejanas') obj.geometry.setDrawRange(0, Math.floor(obj.userData.cantidadOriginal * (bajo ? .5 : 1)));
                });
            }
            direccionArtistica.cielo.uniforms.tiempo.value = tiempoVisual;
            if (fluidoArtistico) { fluidoArtistico.tiempo.value=tiempoVisual; fluidoArtistico.intensidad.value=reducirMovimiento?.15:1; }
            // Corriente de agua / lava
            if (texAgua && !reducirMovimiento) texAgua.offset.y = (texAgua.offset.y + dt * cfg.agua.flujo) % 1;
            if (matAgua && cfg.agua.pulso && !reducirDestellos) matAgua.emissiveIntensity = cfg.agua.intEmisiva * (0.85 + 0.2 * Math.sin(t * 2.4) + estado.pulsoErupcion * 0.6);

            // Planeta con paralaje (las nubes viajan más rápido que la superficie)
            if (planeta && !reducirMovimiento) {
                planeta.material.map.offset.y -= desplazamiento / 900 * 0.35;
                nubesPlaneta.material.map.offset.y -= desplazamiento / 900 * 0.6;
                nubesPlaneta.material.map.offset.x += dt * 0.0015;
            }

            nubes.forEach(n => {
                if (!reducirMovimiento) n.position.z += desplazamiento * 1.25;
                if (n.position.z > 40) n.position.z -= 240;
            });

            recursos.fuentes.forEach(m => { m.material.opacity = reducirDestellos ? .65 : 0.65 + 0.18 * Math.sin(tiempoVisual * .8); });
            recursos.alertas.forEach(m => { m.color.setHex(reducirDestellos ? 0x9a2838 : (Math.sin(t * 2) > 0 ? 0xb82a3a : 0x4a0810)); });
            recursos.conductos.forEach(m => { m.emissiveIntensity = (cfg.emisionTrinchera ? cfg.emisionTrinchera.intensidad : 0.9) * (0.75 + 0.25 * Math.sin(tiempoVisual * .8)); });

            auroras.forEach((m, k) => {
                const p = m.geometry.attributes.position.array, base = m.userData.base;
                for (let i = 0; i < p.length; i += 3) p[i + 2] = base[i + 2] + Math.sin(base[i] * 0.12 + tiempoVisual * 0.25 + k) * 3.5;
                m.geometry.attributes.position.needsUpdate = true;
                m.material.opacity = 0.36 + (reducirDestellos ? 0 : .08 * Math.sin(tiempoVisual * .25 + k * 2));
            });

            if (!reducirMovimiento || !climaVisualPreparado) {
                actualizarClima(clima, reducirMovimiento ? 0 : dt, reducirMovimiento ? 0 : desplazamiento, tiempoVisual);
                climaVisualPreparado = true;
            }

            // Relámpagos: destello de toda la escena, rayo visible en los flancos y trueno con retardo
            estado.proximoRelampago -= dt;
            if (estado.proximoRelampago <= 0) {
                estado.proximoRelampago = intervalo(cfg.relampagos.intervalo);
                estado.destello = 1;
                if (rayo) {
                    const p = rayo.geometry.attributes.position.array;
                    let x = (r() < 0.5 ? -1 : 1) * (24 + r() * 18), z = -60 + r() * 40, y = 26;
                    for (let i = 0; i < 16; i++) {
                        p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z;
                        x += (r() - 0.5) * 4; z += (r() - 0.5) * 3; y -= 2.2;
                    }
                    rayo.geometry.attributes.position.needsUpdate = true;
                }
                if (ctx.sonar) setTimeout(() => ctx.sonar('trueno'), 250 + r() * 900);
            }
            estado.proximaErupcion -= dt;
            if (estado.proximaErupcion <= 0) {
                estado.proximaErupcion = intervalo(cfg.erupciones.intervalo);
                estado.pulsoErupcion = 1;
                if (ctx.sonar) ctx.sonar('explosion_grande');
                if (ctx.sacudir) ctx.sacudir(0.25);
            }
            estado.destello = Math.max(0, estado.destello - dt * 3.2);
            estado.pulsoErupcion = Math.max(0, estado.pulsoErupcion - dt * 0.6);
            if (ctx.reducirDestellos && ctx.reducirDestellos()) { estado.destello = 0; estado.pulsoErupcion = 0; }
            const a = cfg.ambiente;
            ctx.luces.ambiente.intensity = a.intHemi * (1 + estado.destello * 2.2 + estado.pulsoErupcion * 0.8);
            ctx.luces.sol.intensity = a.intSol * (1 + estado.destello * 1.4);
            if (rayo) rayo.material.opacity = estado.destello > 0.55 ? 1 : 0;
            if (cfg.alerta) ctx.luces.ambiente.groundColor.setHex(reducirDestellos ? a.suelo : (Math.sin(t * 1.1) > 0.6 ? 0x3b0b16 : a.suelo));
        }

        return {
            nivel,
            cfg,
            grupo,
            sectores,
            aplicarAmbiente,
            actualizar,
            corriente: (tiempo) => {
                const fuerte = [3, 4, 7, 8, 9, 10].includes(nivel);
                const ciclo = tiempo % 16;
                const sentido = Math.sin(tiempo / 16 * Math.PI) >= 0 ? 1 : -1;
                return { direccion: sentido, fuerza: fuerte && ciclo > 8 ? sentido * Math.sin((ciclo - 8) / 8 * Math.PI) * (nivel === 4 ? 18 : 10) : 0, aviso: fuerte && ciclo >= 7 && ciclo <= 10 };
            },
            tinteMeteoro: cfg.meteoro,
            colorAmenaza: cfg.amenaza,
            nombre: cfg.nombre,
            momento: cfg.momento
        };
    }

    return {
        construir,
        obtenerInfo: (nivel) => {
            const c = ESCENARIOS[nivel] || ESCENARIOS[1];
            return { nombre: c.nombre, momento: c.momento };
        },
        totalEscenarios: Object.keys(ESCENARIOS).length
    };
})();
