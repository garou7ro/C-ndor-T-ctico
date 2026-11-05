// Chispas y humo en dos batches instanciados. Los atlas pertenecen al motor.
(function (raiz, fabrica) {
    'use strict';
    const api = fabrica();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (raiz) raiz.ParticulasCondor = api;
})(typeof window !== 'undefined' ? window : null, function () {
    'use strict';

    const VERTEX = `
        attribute vec3 aCentro;
        attribute vec3 aForma;
        attribute vec3 aColor;
        varying vec2 vUvParticula;
        varying vec3 vColorParticula;
        varying float vOpacidadParticula;
        #include <fog_pars_vertex>
        void main() {
            vUvParticula = uv;
            vColorParticula = aColor;
            vOpacidadParticula = aForma.z;
            float c = cos(aForma.y), s = sin(aForma.y);
            vec2 esquina = vec2(position.x * c - position.y * s,
                                position.x * s + position.y * c) * aForma.x;
            vec4 mvPosition = modelViewMatrix * vec4(aCentro, 1.0);
            mvPosition.xy += esquina;
            gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
        }`;

    const FRAGMENT = `
        uniform sampler2D uMapa;
        uniform bool uTieneMapa;
        uniform float uHumo;
        varying vec2 vUvParticula;
        varying vec3 vColorParticula;
        varying float vOpacidadParticula;
        #include <fog_pars_fragment>
        void main() {
            vec2 p = vUvParticula * 2.0 - 1.0;
            float radio = dot(p, p);
            float borde = 1.0 - smoothstep(0.68, 1.0, radio);
            vec4 texel = vec4(1.0);
            if (uTieneMapa) {
                texel = texture2D(uMapa, vUvParticula);
            } else {
                float halo = exp(-radio * mix(5.5, 2.1, uHumo));
                float nucleo = exp(-radio * 32.0);
                texel.a = mix(max(halo * 0.65, nucleo), halo, uHumo);
            }
            float alpha = texel.a * borde * vOpacidadParticula;
            if (alpha < 0.003) discard;
            gl_FragColor = vec4(texel.rgb * vColorParticula, alpha);
            #include <tonemapping_fragment>
            #include <encodings_fragment>
            #include <fog_fragment>
        }`;

    const PASO = 15;
    const limite = (v, minimo, maximo) => Math.max(minimo, Math.min(maximo, v));
    const capacidad = (v, defecto) => Number.isFinite(v) ? limite(Math.trunc(v), 0, 4096) : defecto;

    function crear(T, opciones = {}) {
        const grupo = new T.Group();
        grupo.name = 'poolParticulas';
        let destruido = false;
        let camara = opciones.camara || null;
        const colorTemporal = new T.Color();
        const vistaLocal = new T.Matrix4();

        function crearBatch(esHumo, cantidad, textura) {
            const geo = new T.InstancedBufferGeometry();
            geo.setIndex([0, 1, 2, 0, 2, 3]);
            geo.setAttribute('position', new T.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3));
            geo.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
            const centros = new T.InstancedBufferAttribute(new Float32Array(cantidad * 3), 3);
            const formas = new T.InstancedBufferAttribute(new Float32Array(cantidad * 3), 3);
            const colores = new T.InstancedBufferAttribute(new Float32Array(cantidad * 3), 3);
            centros.setUsage(T.DynamicDrawUsage); formas.setUsage(T.DynamicDrawUsage); colores.setUsage(T.DynamicDrawUsage);
            geo.setAttribute('aCentro', centros); geo.setAttribute('aForma', formas); geo.setAttribute('aColor', colores);
            geo.instanceCount = 0;
            const mat = new T.ShaderMaterial({
                uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, {
                    uMapa: { value: null }, uTieneMapa: { value: !!textura }, uHumo: { value: esHumo ? 1 : 0 }
                }]),
                vertexShader: VERTEX, fragmentShader: FRAGMENT,
                transparent: true, depthWrite: false, depthTest: true, fog: true,
                blending: esHumo ? T.NormalBlending : T.AdditiveBlending
            });
            // UniformsUtils clonaría la textura; conservar explícitamente el atlas del motor.
            mat.uniforms.uMapa.value = textura || null;
            const mesh = new T.Mesh(geo, mat);
            mesh.name = esHumo ? 'humoInstanciado' : 'chispasInstanciadas';
            mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = esHumo ? 4 : 5;
            mesh.onBeforeRender = function (_renderer, _scene, actual) { if (!camara) camara = actual; };
            grupo.add(mesh);
            const posicionesBuffer = new Int32Array(cantidad); posicionesBuffer.fill(-1);
            return {
                esHumo, cantidad, geo, mat, mesh, centros, formas, colores,
                datos: new Float32Array(cantidad * PASO), tintes: new Float32Array(cantidad * 3),
                activos: new Uint8Array(cantidad), orden: new Uint16Array(cantidad),
                profundidad: new Float32Array(cantidad), posicionesBuffer,
                cursor: 0, cuenta: 0, emitidas: 0, reemplazadas: 0
            };
        }

        const chispas = crearBatch(false, capacidad(opciones.cantidadChispas, 420), opciones.texturaChispa);
        const humo = crearBatch(true, capacidad(opciones.cantidadHumo, 180), opciones.texturaHumo);

        function escribir(p, slot, destino) {
            const a = p.datos, k = slot * PASO, j = destino * 3;
            const t = limite(1 - a[k + 6] / a[k + 7], 0, 1);
            p.centros.array[j] = a[k]; p.centros.array[j + 1] = a[k + 1]; p.centros.array[j + 2] = a[k + 2];
            p.formas.array[j] = a[k + 8] + (a[k + 9] - a[k + 8]) * t;
            p.formas.array[j + 1] = a[k + 13];
            p.formas.array[j + 2] = a[k + 10] * (p.esHumo ? Math.min(1, t * 6) * (1 - t) : 1 - t * t);
            p.colores.array[j] = p.tintes[slot * 3]; p.colores.array[j + 1] = p.tintes[slot * 3 + 1]; p.colores.array[j + 2] = p.tintes[slot * 3 + 2];
            p.posicionesBuffer[slot] = destino;
        }

        function notificar(p) {
            p.geo.instanceCount = p.cuenta;
            p.mesh.visible = p.cuenta > 0;
            if (!p.cuenta) return;
            p.centros.updateRange.count = p.formas.updateRange.count = p.colores.updateRange.count = p.cuenta * 3;
            p.centros.needsUpdate = p.formas.needsUpdate = p.colores.needsUpdate = true;
        }

        function emitir(esHumo, x, y, z, vx, vy, vz, vida, tamIni, tamFin, colorHex, opacidad = .95, arrastre = 1.5, gravedad = 0) {
            if (destruido || !Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) ||
                !Number.isFinite(vx) || !Number.isFinite(vy) || !Number.isFinite(vz) ||
                !Number.isFinite(vida) || vida <= 0 || !Number.isFinite(tamIni) || !Number.isFinite(tamFin) ||
                !Number.isFinite(opacidad) || !Number.isFinite(arrastre) || !Number.isFinite(gravedad)) return false;
            const p = esHumo ? humo : chispas;
            if (!p.cantidad) return false;
            const slot = p.cursor; p.cursor = (slot + 1) % p.cantidad;
            let destino = p.posicionesBuffer[slot];
            if (!p.activos[slot]) { destino = p.cuenta++; p.activos[slot] = 1; }
            else p.reemplazadas++;
            const a = p.datos, k = slot * PASO;
            a[k] = limite(x, -1e7, 1e7); a[k + 1] = limite(y, -1e7, 1e7); a[k + 2] = limite(z, -1e7, 1e7);
            a[k + 3] = limite(vx, -1e5, 1e5); a[k + 4] = limite(vy, -1e5, 1e5); a[k + 5] = limite(vz, -1e5, 1e5);
            a[k + 6] = a[k + 7] = Math.min(60, vida);
            a[k + 8] = limite(tamIni, 0, 1000); a[k + 9] = limite(tamFin, 0, 1000);
            a[k + 10] = limite(opacidad, 0, 1); a[k + 11] = limite(arrastre, 0, 1000); a[k + 12] = limite(gravedad, -1e5, 1e5);
            a[k + 13] = Math.random() * Math.PI * 2; a[k + 14] = (Math.random() - .5) * 2;
            colorTemporal.setHex(Number.isFinite(colorHex) ? colorHex & 0xffffff : 0xffffff);
            p.tintes[slot * 3] = colorTemporal.r; p.tintes[slot * 3 + 1] = colorTemporal.g; p.tintes[slot * 3 + 2] = colorTemporal.b;
            escribir(p, slot, destino); notificar(p); p.emitidas++;
            return true;
        }

        function avanzar(p, dt, desplazamiento) {
            if (!p.cuenta) return;
            const a = p.datos;
            let total = 0;
            if (p.esHumo && camara) {
                camara.updateMatrixWorld(); p.mesh.updateWorldMatrix(true, false);
                vistaLocal.multiplyMatrices(camara.matrixWorldInverse, p.mesh.matrixWorld);
            }
            const e = vistaLocal.elements;
            for (let i = 0; i < p.cantidad; i++) {
                p.posicionesBuffer[i] = -1;
                if (!p.activos[i]) continue;
                const k = i * PASO;
                a[k + 6] -= dt;
                if (a[k + 6] <= 0) { p.activos[i] = 0; continue; }
                const amort = Math.exp(-a[k + 11] * dt);
                a[k + 3] *= amort; a[k + 4] = a[k + 4] * amort - a[k + 12] * dt; a[k + 5] *= amort;
                a[k] += a[k + 3] * dt; a[k + 1] += a[k + 4] * dt;
                a[k + 2] += a[k + 5] * dt + (p.esHumo ? desplazamiento * .55 : 0);
                a[k + 13] += a[k + 14] * dt;
                p.orden[total++] = i;
                if (p.esHumo) p.profundidad[i] = camara ? e[2] * a[k] + e[6] * a[k + 1] + e[10] * a[k + 2] + e[14] : a[k + 2];
            }
            p.cuenta = total;
            if (p.esHumo) {
                // Hasta 180 elementos normalmente: orden estable, sin arrays ni comparadores nuevos.
                for (let i = 1; i < total; i++) {
                    const slot = p.orden[i], profundidad = p.profundidad[slot];
                    let j = i - 1;
                    while (j >= 0 && p.profundidad[p.orden[j]] > profundidad) { p.orden[j + 1] = p.orden[j]; j--; }
                    p.orden[j + 1] = slot;
                }
            }
            for (let i = 0; i < total; i++) escribir(p, p.orden[i], i);
            notificar(p);
        }

        function actualizar(dt, desplazamientoMundoZ = 0) {
            if (destruido || !Number.isFinite(dt) || dt < 0) return;
            const paso = Math.min(60, dt);
            const desplazamiento = Number.isFinite(desplazamientoMundoZ) ? limite(desplazamientoMundoZ, -1e6, 1e6) : 0;
            avanzar(chispas, paso, desplazamiento); avanzar(humo, paso, desplazamiento);
        }

        function vaciarBatch(p) {
            p.activos.fill(0); p.posicionesBuffer.fill(-1); p.cursor = p.cuenta = 0;
            p.geo.instanceCount = 0; p.mesh.visible = false;
        }

        function vaciar() { vaciarBatch(chispas); vaciarBatch(humo); }

        function destruir() {
            if (destruido) return;
            destruido = true; vaciar();
            if (grupo.parent) grupo.parent.remove(grupo);
            chispas.geo.dispose(); chispas.mat.dispose(); humo.geo.dispose(); humo.mat.dispose();
            grupo.clear(); camara = null;
        }

        function metricas() {
            return { chispas: chispas.cuenta, humo: humo.cuenta,
                capacidadChispas: chispas.cantidad, capacidadHumo: humo.cantidad,
                lotesActivos: (chispas.cuenta ? 1 : 0) + (humo.cuenta ? 1 : 0),
                emitidas: chispas.emitidas + humo.emitidas, reemplazadas: chispas.reemplazadas + humo.reemplazadas, destruido };
        }

        return { grupo, emitir, actualizar, vaciar, destruir, metricas };
    }

    return Object.freeze({ crear });
});
