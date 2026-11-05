// GPU y Web Audio reales; independiente del motor y sin observadores de prueba en producción.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');
const raiz = path.resolve(__dirname, '../../CondorTactico/wwwroot');

test('arsenal técnico: dieciséis firmas, partículas instanciadas y síntesis con Web Audio real', { timeout: 90000 }, async t => {
    const errores = [];
    const servidor = http.createServer(async (req, res) => {
        try {
            const ruta = new URL(req.url, 'http://local').pathname;
            if (ruta === '/') {
                res.setHeader('Content-Type', 'text/html');
                res.end('<!doctype html><meta charset="utf-8"><canvas id="render"></canvas><script src="/lib/three.min.js"></script><script src="/js/arsenal.js"></script><script src="/js/particulas.js"></script>');
                return;
            }
            if (ruta === '/favicon.ico') { res.writeHead(204).end(); return; }
            if (!['/lib/three.min.js', '/js/arsenal.js', '/js/particulas.js'].includes(ruta)) { res.writeHead(404).end(); return; }
            res.setHeader('Content-Type', 'application/javascript');
            res.end(await fs.readFile(path.join(raiz, ruta)));
        } catch (_) { res.writeHead(404).end(); }
    });
    await new Promise(resolve => servidor.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
        browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || chromium.executablePath(),
            args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
        const page = await browser.newPage();
        page.on('pageerror', e => errores.push(e.message));
        page.on('console', e => { if (e.type() === 'error') errores.push(e.text()); });
        await page.goto(`http://127.0.0.1:${servidor.address().port}`);
        await t.test('cada firma genera una silueta diferente y conserva la pintura bajo sobrecarga', async () => {
            const datos = await page.evaluate(() => {
                const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector('canvas'), antialias: true });
                renderer.setSize(128, 128); renderer.outputEncoding = THREE.sRGBEncoding;
                const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 100);
                camera.position.set(0, 20, 0); camera.up.set(0, 0, 1); camera.lookAt(0, 0, 0);
                const arsenal = ArsenalCondor.crear(THREE), gl = renderer.getContext(), pixels = new Uint8Array(128 * 128 * 4);
                const muestras = [];
                for (const id of Object.keys(ArsenalCondor.perfiles)) {
                    const muestrasColor = [];
                    for (const color of [0x00dcff, 0xff244f]) {
                        const mesh = arsenal.obtener(id, color, { longitud: 1.7, ancho: 1.5, sobrecarga: true, reducirDestellos: true });
                        scene.add(mesh); renderer.render(scene, camera); gl.readPixels(0, 0, 128, 128, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
                        let hash = 2166136261, r = 0, g = 0, b = 0, visibles = 0;
                        for (let i = 0; i < pixels.length; i += 4) {
                            const v = pixels[i] + pixels[i + 1] + pixels[i + 2] > 60 ? 1 : 0;
                            hash = Math.imul(hash ^ v, 16777619) >>> 0;
                            if (v) { visibles++; r += pixels[i]; g += pixels[i + 1]; b += pixels[i + 2]; }
                        }
                        muestrasColor.push({ hash, r, g, b, visibles, calls: renderer.info.render.calls }); arsenal.liberar(mesh);
                    }
                    muestras.push({ id, colores: muestrasColor });
                }
                // Los dieciséis materiales comparten el programa y la geometría, también juntos.
                for (const id of Object.keys(ArsenalCondor.perfiles)) scene.add(arsenal.obtener(id, 0x23bbaa));
                renderer.render(scene, camera);
                const juntos = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, programs: renderer.info.programs.length };
                const error = gl.getError(); arsenal.destruir();
                const geometriaLiberada = renderer.info.memory.geometries === 0;
                renderer.dispose(); return { muestras, juntos, error, geometriaLiberada };
            });
            assert.equal(datos.muestras.length, 16);
            assert.equal(new Set(datos.muestras.map(m => m.colores[0].hash)).size, 16, 'las siluetas renderizadas difieren, no solo el identificador');
            for (const { id, colores: [cian, rojo] } of datos.muestras) {
                assert(cian.visibles > 250 && rojo.visibles > 250, id + ': proyectil visible');
                assert(cian.g > cian.r * 1.25 && cian.b > cian.r * 1.25, id + ': núcleo conserva la pintura cian');
                assert(rojo.r > rojo.g * 1.25 && rojo.r > rojo.b * 1.1, id + ': cambia a la pintura roja');
                assert.equal(cian.calls, 1); assert.equal(rojo.calls, 1);
            }
            assert.deepEqual(datos.juntos, { calls: 16, triangles: 96, programs: 1 });
            assert.equal(datos.error, 0); assert.equal(datos.geometriaLiberada, true);
        });
        await t.test('600 partículas con textura y niebla necesitan solo dos llamadas de dibujo', async () => {
            const datos = await page.evaluate(() => {
                const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector('canvas'), antialias: true }); renderer.setSize(256, 256);
                renderer.outputEncoding = THREE.sRGBEncoding; renderer.toneMapping = THREE.ACESFilmicToneMapping;
                const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, .1, 100);
                scene.fog = new THREE.FogExp2(0x123442, .025);
                const textura = new THREE.DataTexture(new Uint8Array([255, 255, 255, 200]), 1, 1, THREE.RGBAFormat); textura.needsUpdate = true;
                let disposicionesTextura = 0; textura.addEventListener('dispose', () => disposicionesTextura++);
                const pool = ParticulasCondor.crear(THREE, { camara: camera, texturaChispa: textura, texturaHumo: textura }); scene.add(pool.grupo);
                for (let i = 0; i < 420; i++) pool.emitir(false, (i % 20 - 10) * .25, (Math.floor(i / 20) - 10) * .25, -9, 0, 0, 0, 2, .25, .5, 0x28ccff);
                for (let i = 0; i < 180; i++) pool.emitir(true, (i % 15 - 7) * .3, (Math.floor(i / 15) - 6) * .3, -10 - i * .01, 0, 0, 0, 2, .6, .9, 0x8899aa);
                pool.actualizar(.2); renderer.render(scene, camera);
                const gl = renderer.getContext(), pixels = new Uint8Array(256 * 256 * 4); gl.readPixels(0, 0, 256, 256, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
                let visibles = 0; for (let i = 0; i < pixels.length; i += 4) if (pixels[i] + pixels[i + 1] + pixels[i + 2] > 30) visibles++;
                const resultado = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, error: gl.getError(), visibles, metricas: pool.metricas() };
                pool.vaciar(); renderer.render(scene, camera); resultado.callsVacio = renderer.info.render.calls;
                pool.destruir(); resultado.disposicionesTextura = disposicionesTextura;
                textura.dispose(); renderer.dispose(); return resultado;
            });
            assert.equal(datos.calls, 2); assert.equal(datos.triangles, 1200); assert.equal(datos.error, 0);
            assert(datos.visibles > 1000, 'las instancias generan píxeles visibles');
            assert.equal(datos.metricas.chispas, 420); assert.equal(datos.metricas.humo, 180);
            assert.equal(datos.callsVacio, 0); assert.equal(datos.disposicionesTextura, 0, 'el atlas permanece en propiedad del motor');
        });
        await t.test('Web Audio recicla 32 buffers, limita voces y no acumula disparos suspendidos', async () => {
            const datos = await page.evaluate(async () => {
                const ctx = new AudioContext(), bus = ctx.createGain(); bus.gain.value = 0; bus.connect(ctx.destination);
                const audio = ArsenalCondor.crearAudio(ctx, bus), ids = Object.keys(ArsenalCondor.perfiles);
                await ctx.resume();
                for (let i = 0; i < 24; i++) audio.disparar(ids[i % 16]);
                const limite = { ...audio.metricas(), aceptoExtra: audio.disparar(ids[0]) };
                await new Promise(resolve => setTimeout(resolve, 500));
                const terminadas = audio.metricas().voces;
                for (const id of ids) audio.disparar(id, { sobrecarga: true, pan: .5 });
                await new Promise(resolve => setTimeout(resolve, 500));
                const cache = audio.metricas();
                await ctx.suspend(); const suspendido = audio.disparar(ids[0]); const vocesSuspendidas = audio.metricas().voces;
                await ctx.resume(); const vocesAlVolver = audio.metricas().voces;
                audio.disparar(ids[0]); audio.detener(); const detenidas = audio.metricas().voces;
                audio.destruir(); const destruidas = audio.metricas(); bus.disconnect(); await ctx.close();
                return { limite, terminadas, cache, suspendido, vocesSuspendidas, vocesAlVolver, detenidas, destruidas };
            });
            assert.equal(datos.limite.voces, 24); assert.equal(datos.limite.aceptoExtra, false);
            assert.equal(datos.terminadas, 0); assert.equal(datos.cache.buffers, 32); assert.equal(datos.cache.voces, 0);
            assert.equal(datos.suspendido, false); assert.equal(datos.vocesSuspendidas, 0); assert.equal(datos.vocesAlVolver, 0);
            assert.equal(datos.detenidas, 0); assert.equal(datos.destruidas.buffers, 0); assert.equal(datos.destruidas.voces, 0);
        });
        assert.deepEqual(errores, []);
    } finally {
        if (browser) await browser.close();
        await new Promise(resolve => servidor.close(resolve));
    }
});
