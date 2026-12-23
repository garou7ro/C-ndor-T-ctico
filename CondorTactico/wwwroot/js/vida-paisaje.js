// Vida del altiplano: caseríos de adobe, queñuales, balsas de totora y bandadas de parihuanas.
// Todo son instancias deterministas en cuatro llamadas de dibujo. Es decorado: no participa en las colisiones.
(function (r, f) { const api = f(typeof require === 'function' && typeof module === 'object' ? require('./luz-cielo.js') : r.LuzCieloCondor); if (typeof module === 'object' && module.exports) module.exports = api; else r.VidaPaisajeCondor = api; })(typeof window !== 'undefined' ? window : globalThis, function (Luz) {
    'use strict';
    const CANTIDADES = Object.freeze({ baja: .25, media: .6, alta: 1, ultra: 1 });
    function azar(semilla) { let s = semilla >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

    const VERTEX = `attribute vec3 tono;uniform float uTiempo;varying vec3 vP,vN,vC;varying float vA;
        void main(){vec3 p=position;vec4 o=modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.);float fase=fract(sin(dot(o.xz,vec2(12.9,78.2)))*43758.5)*6.283;
            #ifdef VIENTO
                float s=sin(uTiempo*1.3+fase+o.x*.02)*.05*p.y*p.y;p.x+=s;p.z+=s*.6;
            #endif
            #ifdef BALSA
                float b=sin(uTiempo*.9+fase),b2=cos(uTiempo*.7+fase*1.7);p.y+=b*.08+p.x*b2*.05+p.z*b*.03;
            #endif
            #ifdef AVE
                float al=sin(uTiempo*7.5+fase*3.)*(.45+.55*step(.0,sin(uTiempo*.35+fase)));p.y+=abs(p.x)*al*.85;p.x*=1.-abs(al)*.18;
            #endif
            vec4 q=modelMatrix*instanceMatrix*vec4(p,1.);vP=q.xyz;vN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);vC=tono;
            #ifdef USE_INSTANCING_COLOR
                vC*=instanceColor;
            #endif
            gl_Position=projectionMatrix*viewMatrix*q;}`;
    const FRAGMENT = Luz.GLSL + `uniform float uAgua;varying vec3 vP,vN,vC;
        void main(){vec3 n=normalize(vN);
            #ifdef AVE
                n=gl_FrontFacing?n:-n;
            #endif
            float d=max(dot(n,uSol),0.);
            #ifdef VIENTO
                d=d*.7+.3*max(0.,dot(n,uSol)*.5+.5);
            #endif
            vec3 c=vC*(uLuzSol*d*.95+uAmbiente*(.32+.34*n.y)+uSuelo*uLuzSol*.18*(1.-n.y));
            vec4 a=perspectivaAerea(cameraPosition,vP,uAgua);gl_FragColor=vec4(mix(c,a.rgb,a.a),1.);
            #include <tonemapping_fragment>
            #include <encodings_fragment>
        }`;

    // Constructor mínimo de mallas con color por vértice y normales planas.
    function malla() {
        const p = [], n = [], c = [];
        const tri = (a, b, d, col) => {
            const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
            let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
            for (const q of [a, b, d]) { p.push(...q); n.push(x, y, z); c.push(...col); }
        };
        const cuad = (a, b, d, e, col) => { tri(a, b, d, col); tri(a, d, e, col); };
        return { tri, cuad, geometria(T) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('tono', new T.Float32BufferAttribute(c, 3)); return g; } };
    }
    function arbol(T) {
        const m = malla(), r = azar(5), copa = (y0, y1, rad, col) => {
            const N = 6, anillo = [], medio = [];
            for (let i = 0; i < N; i++) { const a = i / N * 6.283, k = rad * (.8 + r() * .4); anillo.push([Math.cos(a) * k, y0 + r() * .12, Math.sin(a) * k]); medio.push([Math.cos(a + .4) * k * .78, y0 + (y1 - y0) * .55, Math.sin(a + .4) * k * .78]); }
            for (let i = 0; i < N; i++) { const j = (i + 1) % N, s = .8 + r() * .4, k = col.map(v => v * s); m.cuad(anillo[i], medio[i], medio[j], anillo[j], k); m.tri(medio[i], [0, y1, 0], medio[j], k); m.tri([0, y0 + .1, 0], anillo[i], anillo[j], col.map(v => v * .5)); }
        };
        for (let i = 0; i < 4; i++) { const a = i * 1.5708, b = a + 1.5708; m.cuad([Math.cos(a) * .09, 0, Math.sin(a) * .09], [Math.cos(a) * .05, .45, Math.sin(a) * .05], [Math.cos(b) * .05, .45, Math.sin(b) * .05], [Math.cos(b) * .09, 0, Math.sin(b) * .09], [.16, .09, .055]); }
        copa(.30, .78, .44, [.075, .115, .040]); copa(.60, 1.08, .31, [.095, .140, .048]);
        return m.geometria(T);
    }
    function casa(T) {
        const m = malla(), w = .5, l = .8, h = .55, ad = [.38, .235, .135], te = [.30, .115, .060], som = [.05, .035, .025];
        const e = [[-w, 0, -l], [w, 0, -l], [w, 0, l], [-w, 0, l]], t = e.map(v => [v[0], h, v[2]]);
        for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; m.cuad(e[i], t[i], t[j], e[j], ad); }
        const c0 = [0, h + .38, -l], c1 = [0, h + .38, l], a = .14;
        m.tri(t[0], c0, t[1], ad); m.tri(t[2], c1, t[3], ad);
        m.cuad([-w - a, h - .08, -l - a], [-w - a, h - .08, l + a], [0, h + .42, l + a], [0, h + .42, -l - a], te); m.cuad([w + a, h - .08, l + a], [w + a, h - .08, -l - a], [0, h + .42, -l - a], [0, h + .42, l + a], te);
        m.cuad([w + .01, 0, -.12], [w + .01, .36, -.12], [w + .01, .36, .12], [w + .01, 0, .12], som);
        for (const z of [-.48, .48]) m.cuad([w + .01, .24, z - .08], [w + .01, .40, z - .08], [w + .01, .40, z + .08], [w + .01, .24, z + .08], som);
        return m.geometria(T);
    }
    // Balsa de totora: casco de junco con proa y popa enroscadas y vela de estera.
    function balsa(T) {
        const m = malla(), N = 12, S = 6, pajiza = [.52, .38, .16], anillos = [];
        for (let i = 0; i <= N; i++) { const u = i / N * 2 - 1, z = u * 2.6, y = Math.pow(Math.abs(u), 3.2) * 1.35, r = .42 * Math.pow(1 - Math.pow(Math.abs(u), 2.6), .5) + .05, a = []; for (let k = 0; k < S; k++) { const t = k / S * 6.283; a.push([Math.cos(t) * r * 1.35, y + Math.sin(t) * r * .7 + .12, z]); } anillos.push(a); }
        for (let i = 0; i < N; i++) for (let k = 0; k < S; k++) { const q = (k + 1) % S, s = .8 + ((i * 7 + k * 3) % 5) * .09; m.cuad(anillos[i][k], anillos[i][q], anillos[i + 1][q], anillos[i + 1][k], pajiza.map(v => v * s)); }
        const vela = [.72, .60, .38]; for (const s of [0, 1]) { const x = .03 * (s * 2 - 1), q = [[x, .5, -.75], [x, 2.7, -.55], [x, 2.5, .75], [x, .55, .95]]; if (s) m.cuad(q[0], q[1], q[2], q[3], vela); else m.cuad(q[3], q[2], q[1], q[0], vela); }
        return m.geometria(T);
    }
    function ave(T) {
        const m = malla(), ro = [.95, .52, .46], ne = [.05, .04, .045], bl = [.92, .82, .80];
        m.tri([0, 0, -.9], [.10, 0, .1], [-.10, 0, .1], bl); m.tri([-.10, 0, .1], [.10, 0, .1], [0, 0, .75], ro);
        for (const s of [-1, 1]) { const a = [s * .06, 0, -.22], b = [s * .06, 0, .16], c = [s * .72, 0, -.10], d = [s * .66, 0, .16], e = [s * 1.28, 0, .14]; if (s > 0) { m.tri(a, b, c, ro); m.tri(b, d, c, ro); m.tri(c, d, e, ne); } else { m.tri(a, c, b, ro); m.tri(b, c, d, ro); m.tri(c, e, d, ne); } }
        return m.geometria(T);
    }

    function crear(T, mundo, altura) {
        // Solo hay vida donde el relato la admite: ni en el volcán ni en órbita.
        if (mundo.bioma?.espacio || mundo.idBioma === 4) return null;
        const grupo = new T.Group(); grupo.name = 'vida_paisaje';
        const agua = mundo.bioma.agua?.y || 0, r = azar((mundo.semilla || 1) * 77), titicaca = !!mundo.titicaca, hielo = mundo.idBioma === 3, desierto = mundo.idBioma === 2;
        const comunes = { ...Luz.uniformes(T, mundo), uTiempo: { value: 0 }, uAgua: { value: agua } }, lotes = [];
        const M = new T.Matrix4(), Q = new T.Quaternion(), P = new T.Vector3(), E = new T.Vector3(), eje = new T.Vector3(0, 1, 0), C = new T.Color();
        const lote = (nombre, geo, define, max, dosCaras) => {
            const mat = new T.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: comunes, defines: { [define]: 1 }, side: dosCaras ? T.DoubleSide : T.FrontSide });
            const mesh = new T.InstancedMesh(geo, mat, max); mesh.name = nombre; mesh.frustumCulled = false;
            // El tamaño se reserva antes de contar desde cero: r128 dimensiona los colores según `count`.
            mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(max * 3), 3); mesh.count = 0; grupo.add(mesh); lotes.push(mesh); return mesh;
        };
        const poner = (mesh, x, y, z, giro, sx, sy, sz, tono) => {
            const i = mesh.count; if (i >= mesh.instanceMatrix.count) return;
            M.compose(P.set(x, y, z), Q.setFromAxisAngle(eje, giro), E.set(sx, sy, sz)); mesh.setMatrixAt(i, M); mesh.setColorAt(i, C.setRGB(tono, tono, tono)); mesh.count++;
        };
        const llano = (x, z, d) => Math.max(Math.abs(altura(x + d, z) - altura(x - d, z)), Math.abs(altura(x, z + d) - altura(x, z - d))) / (2 * d);
        const arboles = lote('quenuales', arbol(T), 'VIENTO', 1500), casas = lote('caserios', casa(T), 'FIJO', 190);
        // Caseríos: pequeñas manzanas junto a la orilla o en rellanos, con su arboleda.
        for (let v = 0, hechos = 0; v < 260 && hechos < (hielo ? 4 : 12); v++) {
            const a = r() * 6.283, d = 420 + r() * 1150, cx = Math.cos(a) * d, cz = Math.sin(a) * d, h = altura(cx, cz) - agua;
            if (h < 9 || h > 130 || llano(cx, cz, 35) > .26) continue; hechos++;
            const giro = r() * 3.14, n = 7 + (r() * 9 | 0);
            for (let i = 0; i < n; i++) { const u = (r() - .5) * 130, w = (r() - .5) * 95, x = cx + Math.cos(giro) * u - Math.sin(giro) * w, z = cz + Math.sin(giro) * u + Math.cos(giro) * w, y = altura(x, z); if (y < agua + 6 || llano(x, z, 9) > .34) continue; const s = 8 + r() * 4; poner(casas, x, y - 1, z, -giro + (r() < .3 ? 1.57 : 0), s, s * .95, s * (.9 + r() * .5), .8 + r() * .45); }
            if (!hielo && !desierto) for (let i = 0; i < 26; i++) { const x = cx + (r() - .5) * 230, z = cz + (r() - .5) * 230, y = altura(x, z); if (y > agua + 4) { const s = 9 + r() * 9; poner(arboles, x, y - .5, z, r() * 6.28, s * .8, s, s * .8, .75 + r() * .5); } }
        }
        // Queñuales en quebradas y laderas bajas.
        if (!hielo) for (let v = 0; v < 900; v++) {
            const a = r() * 6.283, d = 300 + r() * 1500, cx = Math.cos(a) * d, cz = Math.sin(a) * d, h = altura(cx, cz) - agua, p = llano(cx, cz, 30);
            if (h < 6 || h > 210 || p > .62 || r() > (desierto ? .10 : .34)) continue;
            for (let i = 0; i < 9; i++) { const x = cx + (r() + r() - 1) * 70, z = cz + (r() + r() - 1) * 70, y = altura(x, z); if (y < agua + 4) continue; const s = 6 + r() * 8; poner(arboles, x, y - .5, z, r() * 6.28, s, s * (.8 + r() * .3), s, .65 + r() * .5); }
        }
        if (titicaca) {
            const balsas = lote('balsas_totora', balsa(T), 'BALSA', 34);
            for (let v = 0; v < 500 && balsas.count < 34; v++) { const a = r() * 6.283, d = 120 + r() * 1100, x = Math.cos(a) * d, z = Math.sin(a) * d; if (altura(x, z) > agua - 5) continue; const s = 3.6 + r() * 1.4; poner(balsas, x, agua, z, r() * 6.28, s, s, s, .8 + r() * .4); }
        }
        const bandadas = [], aves = hielo ? null : lote('parihuanas', ave(T), 'AVE', 54, true);
        if (aves) for (let b = 0; b < 3; b++) {
            const f = { radio: 260 + r() * 520, alto: agua + 45 + r() * 90, fase: r() * 6.28, sentido: r() < .5 ? -1 : 1, puestos: [] };
            for (let i = 0; i < 18; i++) { const k = Math.ceil(i / 2), lado = i % 2 ? 1 : -1; f.puestos.push([lado * k * 5.2 + (r() - .5) * 3, (r() - .5) * 5, k * 4.6 + (r() - .5) * 3]); poner(aves, 0, 0, 0, 0, 1, 1, 1, .85 + r() * .3); }
            bandadas.push(f);
        }
        if (aves) aves.instanceMatrix.setUsage(T.DynamicDrawUsage);
        const totales = lotes.map(l => l.count); let tiempo = 0, liberado = false;
        function volar() {
            let i = 0;
            for (const f of bandadas) {
                const a = f.fase + tiempo * .055 * f.sentido * (420 / f.radio), rumbo = -a + (f.sentido > 0 ? Math.PI : 0), c = Math.cos(rumbo), s = Math.sin(rumbo), cx = Math.cos(a) * f.radio, cz = Math.sin(a) * f.radio, y = f.alto + Math.sin(tiempo * .11 + f.fase) * 14;
                for (const q of f.puestos) { M.compose(P.set(cx + q[0] * c + q[2] * s, y + q[1] + Math.sin(tiempo * .6 + q[0]) * 1.2, cz - q[0] * s + q[2] * c), Q.setFromAxisAngle(eje, rumbo), E.set(3.1, 3.1, 3.1)); aves.setMatrixAt(i++, M); }
            }
            if (aves) aves.instanceMatrix.needsUpdate = true;
        }
        volar();
        function actualizar(dt, camara, prefs = {}, calidad = 'alta') {
            if (liberado) return;
            const k = CANTIDADES[calidad] ?? 1; lotes.forEach((l, i) => { l.count = Math.round(totales[i] * k); });
            if (prefs.reducirMovimiento) return;
            tiempo += Math.max(0, Math.min(.1, Number(dt) || 0)); comunes.uTiempo.value = tiempo; volar();
        }
        function liberar() { if (liberado) return; liberado = true; if (grupo.parent) grupo.parent.remove(grupo); lotes.forEach(l => { l.geometry.dispose(); l.material.dispose(); l.dispose(); }); grupo.clear(); }
        return Object.freeze({ grupo, actualizar, liberar, diagnostico: () => ({ lotes: lotes.length, instancias: lotes.reduce((s, l) => s + l.count, 0), tiempo, liberado }) });
    }
    return Object.freeze({ crear });
});
