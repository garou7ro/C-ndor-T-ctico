// Efectos del vuelo libre: motores, estelas, humo, fuego, agua y restos.
// La CPU solo escribe una partícula al nacer; su movimiento, tamaño, color y luz se evalúan en la GPU.
// Ningún efecto altera posiciones de juego ni consume azar de la simulación.
window.EfectosVueloCondor = (function () {
    'use strict';
    const HUMO = 0, FUEGO = 1, CHISPA = 2, BRILLO = 3, VAPOR = 4;
    const CAPACIDAD = { baja: 500, media: 1200, alta: 2600, ultra: 3600 };
    const mezcla = (a, b, t) => a + (b - a) * t, limitar = (v, a, b) => Math.max(a, Math.min(b, v)), azar = (a, b) => a + Math.random() * (b - a);

    // Atlas 2x2 de volutas: RG normal, B densidad, A umbral de erosión.
    let atlasCache = null;
    function atlas() {
        if (atlasCache) return atlasCache;
        const N = 256, M = 128, h = new Float32Array(N * N), d = new Uint8Array(N * N * 4);
        const az = (x, y, s) => { let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1442695041); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
        const rui = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return (az(i, j, s) * (1 - u) + az(i + 1, j, s) * u) * (1 - v) + (az(i, j + 1, s) * (1 - u) + az(i + 1, j + 1, s) * u) * v; };
        const fbm = (x, y, s) => { let v = 0, a = .5; for (let o = 0; o < 5; o++) { v += a * (1 - Math.abs(2 * rui(x, y, s + o) - 1)); x *= 2.03; y *= 2.03; a *= .52; } return v; };
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
            const q = (x >> 7) + (y >> 7) * 2, u = ((x & 127) + .5) / M * 2 - 1, v = ((y & 127) + .5) / M * 2 - 1, r = Math.hypot(u, v), n = fbm(u * 2.1 + q * 7, v * 2.1 + 3, q * 31 + 5);
            const cuerpo = limitar(1.22 - r * 1.25 - (1 - n) * .72, 0, 1); h[y * N + x] = cuerpo; const i = (y * N + x) * 4;
            d[i + 2] = Math.round(255 * Math.min(1, cuerpo * 1.7)); d[i + 3] = Math.round(255 * limitar(n * .95, 0, 1));
        }
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
            const u = ((x & 127) + .5) / M * 2 - 1, v = ((y & 127) + .5) / M * 2 - 1, p = (a, b) => h[Math.min(N - 1, Math.max(0, b)) * N + Math.min(N - 1, Math.max(0, a))], i = (y * N + x) * 4;
            d[i] = Math.round(255 * limitar(.5 + u * .34 - (p(x + 2, y) - p(x - 2, y)) * .9, 0, 1)); d[i + 1] = Math.round(255 * limitar(.5 + v * .34 - (p(x, y + 2) - p(x, y - 2)) * .9, 0, 1));
        }
        return atlasCache = { datos: d, lado: N };
    }

    const VERTEX = `attribute vec4 aNace,aVel,aForma,aColor;attribute vec2 aTipo;uniform float uTiempo;uniform vec3 uSolVista;
        varying vec2 vUv;varying vec4 vColor;varying vec3 vDatos;varying vec2 vGiro;varying float vLejos;
        void main(){float ed=uTiempo-aNace.w,u=ed/aVel.w;vUv=uv;
            if(u<0.||u>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
            float k=max(aForma.z,.001),f=(1.-exp(-k*ed))/k;vec3 p=aNace.xyz+aVel.xyz*f;p.y-=aForma.w*(ed-f)/k;
            float tipo=aTipo.x,s=aTipo.y;float t=tipo<1.5||tipo>3.5?1.-exp(-3.4*u):u;float tam=mix(aForma.x,aForma.y,t);
            vec4 v=viewMatrix*vec4(p,1.);vec2 q=position.xy;
            if(tipo>1.5&&tipo<2.5){vec3 vv=(viewMatrix*vec4(aVel.xyz*exp(-k*ed)-vec3(0.,aForma.w*f,0.),0.)).xyz;float l=length(vv.xy);vec2 e=l>.01?vv.xy/l:vec2(0.,1.);v.xy+=(e*q.y*(1.+min(9.,l*.075))+vec2(-e.y,e.x)*q.x)*tam;vGiro=vec2(1.,0.);}
            else{float a=s*6.283+(fract(s*7.13)-.5)*2.2*ed;vGiro=vec2(cos(a),sin(a));v.xy+=vec2(q.x*vGiro.x-q.y*vGiro.y,q.x*vGiro.y+q.y*vGiro.x)*tam;}
            vColor=aColor;vDatos=vec3(tipo,u,s);vLejos=1.-exp(v.z*.00011);
            // Se desvanece antes de cortar el plano cercano: atravesar humo no parpadea.
            vColor.a*=smoothstep(1.5,9.+tam*.35,-v.z);gl_Position=projectionMatrix*v;}`;
    const FRAGMENT = `uniform sampler2D uAtlas;uniform vec3 uSolVista,uLuz,uAmbienteFx,uAire;varying vec2 vUv;varying vec4 vColor;varying vec3 vDatos;varying vec2 vGiro;varying float vLejos;
        void main(){float tipo=vDatos.x,u=vDatos.y,s=vDatos.z;vec2 p=vUv*2.-1.;float r=dot(p,p);vec4 o;
            if(tipo>2.5&&tipo<3.5){float g=exp(-r*5.5)-.004;o=vec4(vColor.rgb*max(g,0.)*vColor.a*(1.-u)*(1.-u),0.);}
            else if(tipo>1.5&&tipo<2.5){float g=exp(-p.x*p.x*7.)*smoothstep(1.,.2,abs(p.y))*(1.-u*u);o=vec4(vColor.rgb*g*vColor.a,0.);}
            else{vec4 t=texture2D(uAtlas,(vUv*.968+.016+vec2(step(.5,fract(s*3.7)),step(.5,fract(s*9.1))))*.5);
                float vida=tipo<.5?smoothstep(0.,.07,u)*(1.-smoothstep(.25,1.,u)):smoothstep(0.,.03,u);
                float d=smoothstep(u*.62,u*.62+.42,t.b*(.55+.6*t.a));vec2 n2=(t.rg-.5)*2.;n2=vec2(n2.x*vGiro.x-n2.y*vGiro.y,n2.x*vGiro.y+n2.y*vGiro.x);vec3 n=normalize(vec3(n2,.75));
                float luz=clamp(dot(n,uSolVista)*.5+.5,0.,1.);luz=luz*luz*1.25+pow(max(0.,-uSolVista.z),3.)*(1.-t.b)*.9;
                if(tipo<.5||tipo>3.5){float a=d*vida*vColor.a;vec3 c=vColor.rgb*(uLuz*luz+uAmbienteFx*(.55+.35*n.y));
                    // Humo recién nacido: guarda la brasa del incendio que lo generó.
                    if(tipo<.5&&s>.35)c+=vec3(2.6,.55,.07)*pow(max(0.,1.-u*4.2),2.)*t.a*step(.001,vColor.a-.62);
                    o=vec4(mix(c,uAire,vLejos)*a,a);}
                else{float calor=d*(1.-u)*(.45+.9*t.a);vec3 c=vec3(1.9,.34,.045)*smoothstep(.02,.35,calor)+vec3(5.2,2.0,.36)*smoothstep(.28,.68,calor)+vec3(8.,6.2,3.6)*smoothstep(.62,1.05,calor);
                    float a=d*vColor.a*(1.-smoothstep(.62,1.,u));vec3 hol=vec3(.035,.030,.028)*(uLuz*luz+uAmbienteFx)*smoothstep(.30,.75,u);o=vec4((c*vColor.rgb+hol)*a,a*mix(.30,.95,smoothstep(.15,.7,u)));}}
            if(o.a<.002&&max(o.r,max(o.g,o.b))<.002)discard;gl_FragColor=o;
            #include <tonemapping_fragment>
            #include <encodings_fragment>
        }`;

    // Penacho: núcleo azul blanco, diamantes de choque y funda cálida.
    const PLUMA_V = `varying vec2 vUv;varying float vBorde;uniform float uEmpuje;void main(){vUv=uv;vec3 p=position;float e=uEmpuje;p.z*=mix(.35,1.,smoothstep(0.,1.,e))*(.55+.75*e);p.xy*=mix(.82,1.08,e);
        vec4 q=modelViewMatrix*vec4(p,1.);vec3 n=normalize(normalMatrix*normal);vBorde=abs(dot(n,normalize(-q.xyz)));gl_Position=projectionMatrix*q;}`;
    const PLUMA_F = `uniform float uEmpuje,uTiempo,uCapa;varying vec2 vUv;varying float vBorde;
        float h(float x){return fract(sin(x*127.1)*43758.5);}float ru(float x){float i=floor(x),f=fract(x);return mix(h(i),h(i+1.),f*f*(3.-2.*f));}
        void main(){float x=vUv.y,e=uEmpuje;float turb=ru(x*9.-uTiempo*34.)*.35+ru(x*23.-uTiempo*71.)*.2+.55;
            float cuerpo=pow(vBorde,mix(1.6,2.6,uCapa))*pow(1.-x,mix(1.5,2.3,uCapa));
            float dia=pow(.5+.5*cos(x*31.-.6),5.)*exp(-x*3.1)*smoothstep(.45,1.,e)*1.7;
            vec3 azul=vec3(.30,.62,1.9),oro=vec3(2.3,.80,.20),bl=vec3(3.4,3.1,2.8);
            vec3 c=mix(mix(oro*.75,azul,smoothstep(.35,.95,e)*(1.-uCapa*.2)),oro,smoothstep(.22,.85,x)*.75);c=mix(c,bl,(1.-smoothstep(0.,.20,x))*.7*(1.-uCapa)+dia*(1.-uCapa));
            float a=cuerpo*turb*mix(.10,1.25,e*e)+dia*cuerpo*2.;gl_FragColor=vec4(c*a*mix(1.6,.55,uCapa),0.);
            #include <tonemapping_fragment>
            #include <encodings_fragment>
        }`;
    const ESTELA_V = `attribute float aAlfa;varying float vA,vL;varying vec2 vUv;void main(){vA=aAlfa;vUv=uv;vec4 q=viewMatrix*vec4(position,1.);vL=1.-exp(q.z*.00016);vA*=smoothstep(2.,14.,-q.z);gl_Position=projectionMatrix*q;}`;
    const ESTELA_F = `uniform vec3 uColorEstela;varying float vA,vL;varying vec2 vUv;void main(){float x=vUv.x*2.-1.;float a=vA*pow(max(0.,1.-x*x),1.5)*(1.-vL*.7);if(a<.003)discard;gl_FragColor=vec4(uColorEstela*a,a);
            #include <tonemapping_fragment>
            #include <encodings_fragment>
        }`;
    const ONDA_F = `uniform float uAvance;uniform vec3 uColorOnda;varying vec2 vUv;void main(){float r=length(vUv*2.-1.),f=1.-uAvance;float a=smoothstep(1.,.93,r)*smoothstep(.55,.95,r)*f*f;gl_FragColor=vec4(uColorOnda*a*1.6,0.);
            #include <tonemapping_fragment>
            #include <encodings_fragment>
        }`;
    const PLANA_V = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';

    function crear(T, o) {
        const premult = { transparent: true, depthWrite: false, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor };
        const luz = o.luz || { sol: [.4, .8, .4], color: [2.6, 2.4, 2.1], ambiente: [.35, .45, .6], aire: [.5, .6, .7] };
        const grupo = new T.Group(); grupo.name = 'efectos_vuelo'; o.padre.add(grupo);
        let tiempo = 0, liberado = false;
        // ---- Partículas -------------------------------------------------------------------------
        const N = CAPACIDAD[o.calidad()] || CAPACIDAD.alta, geo = new T.InstancedBufferGeometry();
        geo.setIndex([0, 1, 2, 0, 2, 3]); geo.setAttribute('position', new T.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); geo.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
        const at = {}; for (const [n, c] of [['aNace', 4], ['aVel', 4], ['aForma', 4], ['aColor', 4], ['aTipo', 2]]) { const b = new T.InstancedBufferAttribute(new Float32Array(N * c), c); b.setUsage(T.DynamicDrawUsage); geo.setAttribute(n, b); at[n] = b; }
        for (let i = 0; i < N; i++) { at.aNace.array[i * 4 + 3] = -1e6; at.aVel.array[i * 4 + 3] = .001; }
        geo.instanceCount = 0;
        const A = atlas(), tex = new T.DataTexture(A.datos, A.lado, A.lado, T.RGBAFormat); tex.magFilter = T.LinearFilter; tex.minFilter = T.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true;
        const uni = { uTiempo: { value: 0 }, uAtlas: { value: tex }, uSolVista: { value: new T.Vector3() }, uLuz: { value: new T.Vector3(...luz.color) }, uAmbienteFx: { value: new T.Vector3(...luz.ambiente) }, uAire: { value: new T.Vector3(...luz.aire) } };
        const mat = new T.ShaderMaterial({ uniforms: uni, vertexShader: VERTEX, fragmentShader: FRAGMENT, ...premult });
        const nube = new T.Mesh(geo, mat); nube.frustumCulled = false; nube.renderOrder = 20; grupo.add(nube);
        let cursor = 0, sucioA = Infinity, sucioB = -1, vueltas = 0;
        function emitir(tipo, x, y, z, vx, vy, vz, vida, t0, t1, r, g, b, alfa, arrastre = 1, gravedad = 0) {
            const i = cursor, j = i * 4; cursor = (cursor + 1) % N; if (!cursor) vueltas = 1;
            const a = at.aNace.array, v = at.aVel.array, f = at.aForma.array, c = at.aColor.array;
            a[j] = x; a[j + 1] = y; a[j + 2] = z; a[j + 3] = tiempo; v[j] = vx; v[j + 1] = vy; v[j + 2] = vz; v[j + 3] = vida; f[j] = t0; f[j + 1] = t1; f[j + 2] = arrastre; f[j + 3] = gravedad; c[j] = r; c[j + 1] = g; c[j + 2] = b; c[j + 3] = alfa;
            at.aTipo.array[i * 2] = tipo; at.aTipo.array[i * 2 + 1] = Math.random(); if (i < sucioA) sucioA = i; if (i > sucioB) sucioB = i;
        }
        function subir() {
            if (sucioB < 0) return;
            for (const n in at) { const b = at[n]; b.updateRange.offset = sucioA * b.itemSize; b.updateRange.count = (sucioB - sucioA + 1) * b.itemSize; b.needsUpdate = true; }
            geo.instanceCount = vueltas ? N : cursor; sucioA = Infinity; sucioB = -1;
        }
        const calma = () => !!o.preferencias().reducirDestellos;
        const rgb = hex => [(hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255].map(v => v * v);

        // ---- Aviones ----------------------------------------------------------------------------
        const geoPluma = new T.CylinderGeometry(.16, 1, 1, 20, 14, true); geoPluma.rotateX(Math.PI / 2); geoPluma.translate(0, 0, .5);
        const geoOnda = new T.PlaneGeometry(2, 2), geoDisco = new T.CircleGeometry(1, 20);
        const matDisco = new T.MeshBasicMaterial({ color: new T.Color(4.2, 1.7, .55), transparent: true, opacity: .9, blending: T.AdditiveBlending, depthWrite: false, toneMapped: true, fog: false });
        const vestidos = new Set(), caja = new T.Box3(), v1 = new T.Vector3(), v2 = new T.Vector3(), v3 = new T.Vector3(), v4 = new T.Vector3();
        const PUNTOS = 46;
        // Mide toberas y puntas de ala sobre la propia malla: sirve para toda la flota sin tablas por avión.
        function vestir(mesh, modelo) {
            const inv = new T.Matrix4(); mesh.updateMatrixWorld(true); inv.copy(mesh.matrixWorld).invert();
            const toberas = []; let env = 5.2, cola = 5.6;
            const medir = obj => { caja.makeEmpty(); obj.updateMatrixWorld(true); obj.traverse(n => { if (!n.isMesh || !n.geometry || ['burbujaEscudo', 'anilloEscudoActivo', 'anilloReparacion', 'haloEMP'].includes(n.name) || n.parent?.name === 'grupoOverdriveArmas') return; if (!n.geometry.boundingBox) n.geometry.computeBoundingBox(); const b = n.geometry.boundingBox.clone().applyMatrix4(n.matrixWorld).applyMatrix4(inv); caja.union(b); }); return caja; };
            if (modelo) {
                const c = medir(modelo); if (!c.isEmpty()) { env = c.max.x; cola = c.max.z; }
                modelo.traverse(n => { if (n.name !== 'propulsor' || !n.isMesh) return; const b = medir(n).clone(), an = b.max.x - b.min.x, al = Math.max(.24, b.max.y - b.min.y), y = (b.min.y + b.max.y) / 2, r = Math.max(.24, al * .62); if (an > al * 2.2) toberas.push([b.min.x + al * .55, y, b.max.z, r], [b.max.x - al * .55, y, b.max.z, r]); else toberas.push([(b.min.x + b.max.x) / 2, y, b.max.z, Math.max(r, an * .5)]); });
            }
            if (!toberas.length) toberas.push([0, 0, cola, .4]);
            const mats = [0, 1].map(capa => new T.ShaderMaterial({ uniforms: { uEmpuje: { value: .3 }, uTiempo: uni.uTiempo, uCapa: { value: capa } }, vertexShader: PLUMA_V, fragmentShader: PLUMA_F, ...premult, side: T.DoubleSide }));
            const motores = new T.Group(); motores.name = 'posquemador';
            toberas.slice(0, 4).forEach(([x, y, z, r]) => {
                mats.forEach((m, i) => { const p = new T.Mesh(geoPluma, m); p.position.set(x, y, z - .15); p.scale.set(r * (i ? 1.35 : .82), r * (i ? 1.35 : .82), i ? 9.5 : 6.4); p.renderOrder = 21 + i; motores.add(p); });
                const d = new T.Mesh(geoDisco, matDisco); d.position.set(x, y, z - .02); d.scale.setScalar(r * .74); motores.add(d);
            });
            mesh.add(motores);
            const g = new T.BufferGeometry(), nV = PUNTOS * 4; g.setAttribute('position', new T.BufferAttribute(new Float32Array(nV * 3), 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('aAlfa', new T.BufferAttribute(new Float32Array(nV), 1).setUsage(T.DynamicDrawUsage));
            const uvs = new Float32Array(nV * 2), idx = []; for (let l = 0; l < 2; l++) for (let i = 0; i < PUNTOS; i++) { const k = (l * PUNTOS + i) * 2; uvs[k * 2] = 0; uvs[k * 2 + 2] = 1; if (i < PUNTOS - 1) idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
            g.setAttribute('uv', new T.BufferAttribute(uvs, 2)); g.setIndex(idx);
            const blanco = luz.color.map((c, i) => c * .34 + luz.ambiente[i] * .55), estela = new T.Mesh(g, new T.ShaderMaterial({ uniforms: { uColorEstela: { value: new T.Vector3(...blanco) } }, vertexShader: ESTELA_V, fragmentShader: ESTELA_F, ...premult, side: T.DoubleSide })); estela.frustumCulled = false; estela.renderOrder = 19; grupo.add(estela);
            const fx = { mesh, motores, mats, estela, env: env * .97, cola, toberas, historia: [[], []], empuje: .3, vapor: 0, humo: 0, rocio: 0 };
            vestidos.add(fx); return fx;
        }
        function desvestir(fx) { if (!fx || !vestidos.delete(fx)) return; fx.mats.forEach(m => m.dispose()); if (fx.motores.parent) fx.motores.parent.remove(fx.motores); grupo.remove(fx.estela); fx.estela.geometry.dispose(); fx.estela.material.dispose(); }
        function reiniciar(fx) { if (fx) fx.historia = [[], []]; }
        // e: { pos, quat, vel, crucero, turbo, freno, g, casco (0..1), visible, altura (sobre superficie), sobreAgua }
        function avion(fx, e, dt, camara) {
            if (!fx) return;
            fx.motores.visible = e.visible;
            const objetivo = e.freno ? .08 : limitar(.30 + (e.vel / e.crucero - .9) * .55 + (e.turbo ? .62 : 0), .08, 1.15);
            fx.empuje += (objetivo - fx.empuje) * (1 - Math.exp(-(e.turbo ? 9 : 4) * dt)); fx.mats.forEach(m => { m.uniforms.uEmpuje.value = fx.empuje; });
            const der = v1.set(1, 0, 0).applyQuaternion(e.quat), arr = v2.set(0, 1, 0).applyQuaternion(e.quat), atr = v3.set(0, 0, 1).applyQuaternion(e.quat);
            // Vórtices de punta de ala: aparecen al tirar de G o al romper a gran velocidad.
            const humedo = e.sobreAgua ? 1.15 : 1, ob = e.visible ? limitar(((e.g || 1) - 2.3) * .30 * humedo, 0, .72) + limitar((e.vel / e.crucero - 1.18) * .75, 0, .32) : 0;
            fx.vapor += (ob - fx.vapor) * (1 - Math.exp(-(ob > fx.vapor ? 7 : 2.6) * dt));
            const pos = fx.estela.geometry.attributes.position, alf = fx.estela.geometry.attributes.aAlfa; let viva = false;
            for (let l = 0; l < 2; l++) {
                const h = fx.historia[l], s = l ? 1 : -1, x = e.pos.x + der.x * s * fx.env + atr.x * 1.3, y = e.pos.y + der.y * s * fx.env + atr.y * 1.3, z = e.pos.z + der.z * s * fx.env + atr.z * 1.3, u = h[0];
                if (!u || (u.x - x) ** 2 + (u.y - y) ** 2 + (u.z - z) ** 2 > 400) { if (u && (u.x - x) ** 2 + (u.y - y) ** 2 + (u.z - z) ** 2 > 40000) h.length = 0; }
                if (!h[0] || h[0].t > .032) h.unshift({ x, y, z, a: fx.vapor, t: 0 }); else { h[0].x = x; h[0].y = y; h[0].z = z; h[0].a = fx.vapor; }
                if (h.length > PUNTOS) h.length = PUNTOS;
                for (let i = 0; i < PUNTOS; i++) {
                    const p = h[Math.min(i, h.length - 1)]; if (i < h.length) p.t += dt; const q = h[Math.min(i + 1, h.length - 1)], r = h[Math.max(0, Math.min(i, h.length) - 1)] || p;
                    let tx = r.x - q.x, ty = r.y - q.y, tz = r.z - q.z, cx = camara.position.x - p.x, cy = camara.position.y - p.y, cz = camara.position.z - p.z, nx = ty * cz - tz * cy, ny = tz * cx - tx * cz, nz = tx * cy - ty * cx; const m = Math.hypot(nx, ny, nz) || 1, an = .16 + Math.min(1.6, p.t * 1.15) * .62; nx *= an / m; ny *= an / m; nz *= an / m;
                    const k = (l * PUNTOS + i) * 2, a = i < h.length - 1 ? p.a * Math.max(0, 1 - i / (PUNTOS - 2)) ** 1.3 * Math.min(1, i * .5) : 0; if (a > .004) viva = true;
                    pos.setXYZ(k, p.x - nx, p.y - ny, p.z - nz); pos.setXYZ(k + 1, p.x + nx, p.y + ny, p.z + nz); alf.array[k] = alf.array[k + 1] = a;
                }
            }
            fx.estela.visible = viva; if (viva) pos.needsUpdate = alf.needsUpdate = true;
            if (!e.visible) return;
            const cerca = camara.position.distanceToSquared(e.pos) < 640000;
            // Cono de vapor sobre el dorso en maniobras fuertes.
            if (cerca && (e.g || 1) > 4.2 && Math.random() < dt * 60 * .55) { const s = azar(-1, 1), w = fx.env * .62; emitir(VAPOR, e.pos.x + der.x * s * w + arr.x * .7 + atr.x * .4, e.pos.y + der.y * s * w + arr.y * .7 + atr.y * .4, e.pos.z + der.z * s * w + arr.z * .7 + atr.z * .4, -atr.x * e.vel * .84, -atr.y * e.vel * .84, -atr.z * e.vel * .84, azar(.10, .22), 1.6, 3.4, .9, .92, .95, limitar(((e.g || 1) - 4) * .12, .05, .34), 2.4, 0); }
            // Casco dañado: humo y luego fuego.
            if (e.casco < .5) { fx.humo += dt * mezcla(26, 10, e.casco * 2); while (fx.humo > 1) { fx.humo--; const x = e.pos.x + atr.x * 3, y = e.pos.y + atr.y * 3, z = e.pos.z + atr.z * 3, o2 = e.casco < .25; emitir(HUMO, x, y, z, -atr.x * e.vel * .25 + azar(-2, 2), -atr.y * e.vel * .25 + azar(0, 3), -atr.z * e.vel * .25 + azar(-2, 2), azar(.9, 1.7), .9, azar(4, 7), .05, .048, .047, o2 ? .66 : .42, 1.6, -1.2); if (o2 && Math.random() < .55) emitir(FUEGO, x, y, z, -atr.x * e.vel * .55, -atr.y * e.vel * .55, -atr.z * e.vel * .55, azar(.22, .42), 1.1, 2.6, 1, 1, 1, .8, 2.2, -2); } }
            // Vuelo rasante: el avión levanta el lago (o el polvo).
            if (cerca && e.altura < 26 && e.vel > e.crucero * .7) {
                fx.rocio += dt * 60 * (1 - e.altura / 26); while (fx.rocio > 1) { fx.rocio--; const s = azar(-1, 1), c = e.sobreAgua ? [.85, .92, .96] : [.42, .33, .22], y = e.pos.y - e.altura + .6; emitir(VAPOR, e.pos.x + atr.x * azar(4, 12) + der.x * s * 5, y, e.pos.z + atr.z * azar(4, 12) + der.z * s * 5, der.x * s * 9 - atr.x * e.vel * .12, azar(4, 11), der.z * s * 9 - atr.z * e.vel * .12, azar(.7, 1.3), 1.4, azar(6, 11), ...c, .30, 1.3, 9); }
            }
        }
        // ---- Explosiones y restos ---------------------------------------------------------------
        const TROZOS = 48, geoTrozo = new T.TetrahedronGeometry(1, 0); geoTrozo.scale(1, .28, 1.6);
        const matTrozo = new T.MeshStandardMaterial({ color: 0x15171a, roughness: .7, metalness: .5, emissive: 0xff5a14, emissiveIntensity: .8 });
        const restos = new T.InstancedMesh(geoTrozo, matTrozo, TROZOS), trozos = [], M = new T.Matrix4(), Q = new T.Quaternion(), E3 = new T.Euler(), S1 = new T.Vector3(); restos.count = 0; restos.frustumCulled = false; grupo.add(restos);
        const ondas = [0, 1, 2, 3].map(() => { const m = new T.Mesh(geoOnda, new T.ShaderMaterial({ uniforms: { uAvance: { value: 1 }, uColorOnda: { value: new T.Vector3(1.6, 1.3, 1) } }, vertexShader: PLANA_V, fragmentShader: ONDA_F, ...premult, side: T.DoubleSide })); m.visible = false; m.renderOrder = 22; m.userData = { t: 1, dur: 1, radio: 1 }; grupo.add(m); return m; });
        let destello = 0;
        function onda(p, radio, dur, color) { const m = ondas.reduce((a, b) => a.userData.t / a.userData.dur > b.userData.t / b.userData.dur ? a : b); m.userData = { t: 0, dur, radio }; m.position.copy(p); m.material.uniforms.uColorOnda.value.set(...color); m.visible = true; }
        function explosion(p, { escala = 1, vel = null, tinte = null, agua = false } = {}) {
            const e = escala, vx = vel ? vel.x * .45 : 0, vy = vel ? vel.y * .45 : 0, vz = vel ? vel.z * .45 : 0, dir = () => { const a = azar(0, 6.283), y = azar(-1, 1), r = Math.sqrt(1 - y * y); return [Math.cos(a) * r, y, Math.sin(a) * r]; }, suave = calma();
            if (!suave) { emitir(BRILLO, p.x, p.y, p.z, vx, vy, vz, .16, 40 * e, 58 * e, 9, 6.2, 3.6, 1); emitir(BRILLO, p.x, p.y, p.z, vx, vy, vz, .85, 46 * e, 30 * e, 1.7, .62, .16, 1); }
            for (let i = 0; i < 16; i++) { const d = dir(), v = azar(5, 24) * e; emitir(FUEGO, p.x + d[0] * 2 * e, p.y + d[1] * 2 * e, p.z + d[2] * 2 * e, vx + d[0] * v, vy + d[1] * v + 3, vz + d[2] * v, azar(.45, 1.15), azar(3, 5) * e, azar(9, 17) * e, 1, 1, 1, .95, 2.4, -2); }
            for (let i = 0; i < 20; i++) { const d = dir(), v = azar(3, 16) * e, g = azar(.035, .085); emitir(HUMO, p.x + d[0] * 3 * e, p.y + d[1] * 3 * e, p.z + d[2] * 3 * e, vx * .8 + d[0] * v, vy * .8 + d[1] * v + 3, vz * .8 + d[2] * v, azar(1.8, 4.2), azar(4, 6) * e, azar(16, 30) * e, g, g * .96, g * .92, .80, 1.7, -2.2); }
            const c = tinte ? rgb(tinte).map(v => v * 5 + .8) : [5.5, 2.6, .8];
            for (let i = 0; i < 44; i++) { const d = dir(), v = azar(30, 115) * e, z = i % 3 ? [6, 3, .9] : c; emitir(CHISPA, p.x, p.y, p.z, vx + d[0] * v, vy + d[1] * v, vz + d[2] * v, azar(.4, 1.3), azar(.5, .95) * e, .06, ...z, 1, 1.5, 22); }
            for (let i = 0; i < 9; i++) { const d = dir(), v = azar(18, 62) * e; if (trozos.length >= TROZOS) trozos.shift(); trozos.push({ x: p.x, y: p.y, z: p.z, vx: vx * 1.5 + d[0] * v, vy: vy * 1.5 + d[1] * v + 10, vz: vz * 1.5 + d[2] * v, rx: azar(0, 6), ry: azar(0, 6), gx: azar(-9, 9), gy: azar(-9, 9), s: azar(.45, 1.35) * e, t: 0, dur: azar(1.5, 3.4), humo: 0 }); }
            onda(p, 62 * e, .5, suave ? [.5, .45, .4] : [2.2, 1.6, 1.1]); destello = Math.max(destello, e); if (luzFx) luzFx.position.copy(p);
            if (agua) salpicar(p, 1.7 * e);
        }
        function salpicar(p, e = 1) { const y = o.nivelAgua; for (let i = 0; i < 34; i++) { const a = azar(0, 6.283), r = azar(0, 9) * e, v = azar(10, 44) * e; emitir(VAPOR, p.x + Math.cos(a) * r * .5, y + .5, p.z + Math.sin(a) * r * .5, Math.cos(a) * r * 1.4, v, Math.sin(a) * r * 1.4, azar(1, 2.3), 2.4 * e, azar(7, 14) * e, .88, .93, .97, .55, .9, 26); } onda(v4.set(p.x, y + 2, p.z), 34 * e, .7, [.7, .8, .9]); }
        // Impacto de cañón: chispa de metal, destello de escudo o surtidor según lo alcanzado.
        function impacto(p, { color = 0xffd08a, escudo = false, agua = false, tierra = false, escala = 1 } = {}) {
            const c = escudo ? rgb(color).map(v => v * 5 + .3) : [6, 3.2, 1.1], suave = calma();
            if (agua) { for (let i = 0; i < 5; i++) emitir(VAPOR, p.x + azar(-1, 1), o.nivelAgua + .4, p.z + azar(-1, 1), azar(-2, 2), azar(12, 24), azar(-2, 2), azar(.5, .9), .8, azar(2.4, 4), .9, .95, .98, .5, 1, 26); return; }
            if (!suave) emitir(BRILLO, p.x, p.y, p.z, 0, 0, 0, .13, 9 * escala, 13 * escala, ...c, .8);
            const n = suave ? 3 : 11; for (let i = 0; i < n; i++) emitir(CHISPA, p.x, p.y, p.z, azar(-46, 46) * escala, azar(-34, 50) * escala, azar(-46, 46) * escala, azar(.16, .5), .5 * escala, .05, ...c, 1, 2, 26);
            if (tierra) for (let i = 0; i < 4; i++) emitir(VAPOR, p.x, p.y + .5, p.z, azar(-5, 5), azar(6, 15), azar(-5, 5), azar(.6, 1.2), 1, azar(4, 7), .34, .27, .19, .55, 1.6, 7);
            else if (!escudo) for (let i = 0; i < 2; i++) emitir(HUMO, p.x, p.y, p.z, azar(-4, 4), azar(-1, 5), azar(-4, 4), azar(.4, .9), 1, 4, .10, .10, .10, .4, 1.4, -1);
        }
        function fogonazo(p, color, e = 1) { if (calma()) return; const c = rgb(color).map(v => v * 5 + 1.1); emitir(BRILLO, p.x, p.y, p.z, 0, 0, 0, .06, 3.4 * e, 1.2, ...c, .9); }
        function estelaMisil(p, v, hostil) { const k = -.12, g = hostil ? [.30, .24, .23] : [.52, .53, .55]; emitir(HUMO, p.x + azar(-.3, .3), p.y + azar(-.3, .3), p.z + azar(-.3, .3), v.x * k, v.y * k, v.z * k, azar(1.3, 2.1), .9, azar(3.4, 5.2), ...g, .55, 1.8, -.5); emitir(FUEGO, p.x, p.y, p.z, v.x * .3, v.y * .3, v.z * .3, .13, 1.2, .5, 1, 1, 1, .9, 1, 0); if (!calma()) emitir(BRILLO, p.x, p.y, p.z, v.x * .9, v.y * .9, v.z * .9, .06, hostil ? 9 : 6, 4, hostil ? 5 : 3.4, hostil ? 1.1 : 2.2, hostil ? .5 : 1.2, .8); }
        function bengala(p, v) { emitir(BRILLO, p.x, p.y, p.z, v.x, v.y, v.z, .12, 11, 6, calma() ? .25 : .62, calma() ? .18 : .40, calma() ? .12 : .20, .9, 1, 9); emitir(HUMO, p.x, p.y, p.z, v.x * .3, v.y * .3, v.z * .3, azar(1, 1.8), .8, azar(3.5, 6), .62, .60, .58, .5, 1.6, -.6); if (Math.random() < .5) emitir(CHISPA, p.x, p.y, p.z, v.x + azar(-14, 14), v.y + azar(-14, 14), v.z + azar(-14, 14), azar(.2, .5), .4, .05, 6, 4, 2, 1, 1.4, 16); }

        const luzFx = o.luces && o.luces.puntoJugador; if (luzFx) { luzFx.color.setRGB(1, .55, .22); luzFx.distance = 320; luzFx.decay = 1.6; }
        function actualizar(dt, camara) {
            if (liberado) return;
            tiempo += dt; uni.uTiempo.value = tiempo; uni.uSolVista.value.set(...luz.sol).transformDirection(camara.matrixWorldInverse);
            for (let i = trozos.length - 1; i >= 0; i--) {
                const f = trozos[i]; f.t += dt; f.vy -= 24 * dt; const k = Math.exp(-.35 * dt); f.vx *= k; f.vz *= k; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; f.rx += f.gx * dt; f.ry += f.gy * dt;
                const suelo = o.altura(f.x, f.z); if (f.t > f.dur || f.y < suelo) { if (f.y < suelo + 1 && o.nivelAgua > -1e4 && suelo <= o.nivelAgua + .5) impacto({ x: f.x, y: suelo, z: f.z }, { agua: true }); trozos.splice(i, 1); continue; }
                f.humo += dt; if (f.humo > .035) { f.humo = 0; const v = 1 - f.t / f.dur; if (v > .35) emitir(FUEGO, f.x, f.y, f.z, f.vx * .2, f.vy * .2, f.vz * .2, .3, .9 * f.s, 1.9 * f.s, 1, 1, 1, .8, 1, -1); emitir(HUMO, f.x, f.y, f.z, f.vx * .1, f.vy * .1 + 1, f.vz * .1, azar(.8, 1.6), .7 * f.s, azar(2.4, 4) * f.s, .06, .056, .052, .60 * v + .1, 1.4, -.8); }
            }
            restos.count = trozos.length; for (let i = 0; i < trozos.length; i++) { const f = trozos[i]; M.compose(v4.set(f.x, f.y, f.z), Q.setFromEuler(E3.set(f.rx, f.ry, 0)), S1.setScalar(f.s)); restos.setMatrixAt(i, M); } if (trozos.length) restos.instanceMatrix.needsUpdate = true;
            for (const m of ondas) { if (!m.visible) continue; const d = m.userData; d.t += dt; const u = d.t / d.dur; if (u >= 1) { m.visible = false; continue; } m.material.uniforms.uAvance.value = u; m.scale.setScalar(d.radio * (1 - (1 - u) ** 3)); m.quaternion.copy(camara.quaternion); }
            destello = Math.max(0, destello - dt * 2.4); if (luzFx) luzFx.intensity = calma() ? 0 : destello * destello * 26;
            subir();
        }
        function liberar() {
            if (liberado) return; liberado = true; [...vestidos].forEach(desvestir); if (grupo.parent) grupo.parent.remove(grupo); if (luzFx) luzFx.intensity = 0;
            [geo, geoPluma, geoOnda, geoDisco, geoTrozo].forEach(g => g.dispose()); [mat, matDisco, matTrozo].forEach(m => m.dispose()); ondas.forEach(m => m.material.dispose()); tex.dispose(); restos.dispose(); grupo.clear();
        }
        return { grupo, emitir, onda, vestir, desvestir, reiniciar, avion, explosion, salpicar, impacto, fogonazo, estelaMisil, bengala, actualizar, liberar, HUMO, FUEGO, CHISPA, BRILLO, VAPOR, destello: () => destello, diagnostico: () => ({ capacidad: N, trozos: trozos.length, aviones: vestidos.size, liberado }) };
    }
    return { crear };
})();
