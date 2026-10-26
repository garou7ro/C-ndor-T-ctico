// Auditoría del render real: shaders de cada territorio, accesibilidad, recursos y contexto GPU.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');
const raiz = path.resolve(__dirname, '../../CondorTactico/wwwroot');

test('visual: diez mapas, composición, accesibilidad, resolución y recuperación WebGL', { timeout: 300000 }, async () => {
    const errores = [];
    const servidor = http.createServer(async (req, res) => {
        try {
            const ruta = path.resolve(raiz, '.' + new URL(req.url, 'http://local').pathname.replace(/\/$/, '/index.html'));
            if (!ruta.startsWith(raiz + path.sep)) { res.writeHead(403).end(); return; }
            let body = await fs.readFile(ruta);
            if (ruta.endsWith(path.join('js', 'motor3d.js'))) body = body.toString().replace('return {\n        inicializar,', `return {
                _vista: { renderer:()=>renderer, escena:()=>scene, camara:()=>camera, hangar:()=>naveHangarMesh,
                    mundo:()=>escenarioActivo, estado:()=>estadoJuego, camEstado:()=>camEstado },
                inicializar,`);
            res.setHeader('Content-Type', ({ '.js': 'application/javascript', '.html': 'text/html', '.css': 'text/css', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.png': 'image/png' })[path.extname(ruta)] || 'application/octet-stream');
            res.end(body);
        } catch (_) { res.writeHead(404).end(); }
    });
    await new Promise(resolve => servidor.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
        browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || chromium.executablePath(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
        const page = await browser.newPage({ viewport: { width: 1024, height: 576 } });
        page.on('pageerror', e => errores.push(e.message));
        page.on('console', e => { if (e.type() === 'error') errores.push(e.text()); });
        page.on('response', r => { if (r.status() >= 400) errores.push(`${new URL(r.url()).pathname}: ${r.status()}`); });
        await page.addInitScript(() => localStorage.setItem('condor_tactico_3d_estado', JSON.stringify({ prologoCompletado: true, nombreConfirmado: true,
            config: { escalaHUD: 130, mapaTeclas: { disparar: ['KeyJ'] }, sensibilidadMando: 1.7 } })));
        await page.goto(`http://127.0.0.1:${servidor.address().port}`);
        await page.waitForFunction(() => window.Motor3D && document.querySelector('#pantalla-carga').classList.contains('oculta'), null, { timeout: 90000 });
        const cuadros = n => page.evaluate(async n => { for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame); }, n);
        const preferencias = cfg => page.evaluate(cfg => Motor3D.configurarPreferencias(0, true, false, cfg), cfg);
        await cuadros(3);
        assert.equal((await page.evaluate(() => Motor3D.diagnosticoVisual())).bloom, true);
        const entrada = await page.evaluate(() => EntradaJuego.configuracion());
        assert.equal(entrada.escalaHUD, 130, 'el refresco visual conserva el tamaño elegido para el HUD');
        assert.deepEqual(entrada.mapaTeclas.disparar, ['KeyJ']); assert.equal(entrada.sensibilidadMando, 1.7);
        // Verificar el camino real desde la UI y su persistencia local, incluido cero.
        await page.evaluate(() => { InterfazJuego.abrirModal('ajustes'); document.querySelector('[data-pestana="graficos"]')?.click(); });
        // Las pestañas comparten un componente: seleccionar por texto conserva el contrato accesible.
        await page.getByRole('button', { name: 'Gráficos', exact: true }).click();
        await page.locator('[data-seg="calidadGrafica"] button[data-valor="ultra"]').click();
        await page.locator('#cfg-cinematica').fill('0');
        await page.locator('#cfg-btn-guardar').click(); await cuadros(2);
        assert.equal((await page.evaluate(() => Motor3D.diagnosticoVisual())).buffers, 0);
        const guardado = await page.evaluate(() => JSON.parse(localStorage.getItem('condor_tactico_3d_estado')).config);
        assert.equal(guardado.intensidadCinematica, 0); assert.equal(guardado.calidadGrafica, 'ultra');
        await page.evaluate(() => InterfazJuego.cerrarModal());
        for (const [calidad, cfg, buffers, bloom] of [
            ['baja', {}, 0, false], ['media', {}, 1, false], ['alta', {}, 3, true],
            ['ultra', { reducirDestellos: true }, 1, false], ['ultra', { altoContraste: true }, 0, false],
            ['ultra', {}, 3, true]
        ]) {
            await preferencias({ calidadGrafica: calidad, intensidadCinematica: 80, reducirDestellos: false, reducirMovimiento: true, altoContraste: false, ...cfg });
            await cuadros(2);
            const d = await page.evaluate(() => Motor3D.diagnosticoVisual());
            assert.equal(d.buffers, buffers, JSON.stringify(d)); assert.equal(d.bloom, bloom);
        }
        // Encadre estable del hangar con la preferencia de reducir movimiento.
        const transformacion = () => page.evaluate(() => ({ nave: Motor3D._vista.hangar().matrixWorld.elements, camara: Motor3D._vista.camara().matrixWorld.elements }));
        const antes = await transformacion(); await cuadros(4); assert.deepEqual(await transformacion(), antes);
        for (const [width, height] of [[1280, 720], [1920, 1080], [1024, 576]]) {
            await page.setViewportSize({ width, height }); await cuadros(2);
            const d = await page.evaluate(() => Motor3D.diagnosticoVisual());
            assert.equal(d.ancho, width); assert.equal(d.alto, height);
            const fuera = await page.locator('.menu-nav button, .panel-avion button, .menu-cabecera button').evaluateAll(els => els.filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.x < -1 || r.y < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1); }).map(e => e.textContent));
            assert.deepEqual(fuera, []);
        }
        // Compilar y dibujar los diez mapas; nunca alterar la altura del corredor.
        for (let nivel = 1; nivel <= 10; nivel++) {
            await page.evaluate(nivel => { Motor3D.iniciarPartida3D({ modalidad: 'BatallaLibre', nivel, practicaAvion: true, entrenamiento: { objetivos: 'estaticos', cantidad: 1 } }); Motor3D._vista.estado().pausado = true; }, nivel);
            await cuadros(2);
            const mundo = await page.evaluate(() => {
                const m = Motor3D._vista.mundo();
                const techo = m.cfg.elevacion ? Math.max(...[-20, 0, 20].flatMap(x => [-80, 0, 80].map(z => m.cfg.elevacion(x, z)))) : -5;
                return { nombre: m.grupo.getObjectByName('atmosfera_original_' + m.nivel)?.name, techo };
            });
            assert(mundo.nombre); assert(mundo.techo <= -4.8 + .001, `corredor ${nivel}: ${mundo.techo}`);
        }
        // Materiales PBR instanciados de arena: tierra, lava y planeta.
        for (const nivel of [1, 7, 9]) {
            await page.evaluate(nivel => Motor3D.iniciarPartida3D({ modalidad: 'Multijugador_Deathmatch', nivel, practicaAvion: true, entrenamiento: { objetivos: 'estaticos', cantidad: 1 } }), nivel);
            await cuadros(3);
            assert.equal(await page.evaluate(() => Motor3D.modoEscena()), 'ARENA');
        }
        await page.evaluate(() => Motor3D.activarModoHangar()); await cuadros(2);
        // Los cambios reiterados de perfil deben liberar los render targets anteriores.
        const muestras = [];
        for (let i = 0; i < 4; i++) {
            await preferencias({ calidadGrafica: 'baja' }); await cuadros(1);
            await preferencias({ calidadGrafica: 'alta' }); await cuadros(2);
            muestras.push(await page.evaluate(() => Motor3D._vista.renderer().info.memory.textures));
        }
        assert(Math.max(...muestras) - Math.min(...muestras) <= 1, `texturas sin crecimiento al alternar calidad: ${muestras}`);
        // El navegador puede perder el contexto por cambio de GPU o suspensión.
        const restaurado = await page.evaluate(async () => {
            const canvas = document.getElementById('lienzo-3d');
            const ext = Motor3D._vista.renderer().getContext().getExtension('WEBGL_lose_context');
            if (!ext) return false;
            await new Promise(resolve => { canvas.addEventListener('webglcontextlost', resolve, { once: true }); ext.loseContext(); });
            await new Promise(resolve => { canvas.addEventListener('webglcontextrestored', resolve, { once: true }); setTimeout(() => ext.restoreContext(), 60); });
            return true;
        });
        assert(restaurado); await cuadros(4);
        const glError = await page.evaluate(() => Motor3D._vista.renderer().getContext().getError());
        assert.equal(glError, 0, 'el contexto restaurado sigue dibujando sin errores WebGL');
        assert.deepEqual(errores, []);
        if (process.env.CONDOR_VISUAL_SCREENSHOT) await page.screenshot({ path: process.env.CONDOR_VISUAL_SCREENSHOT });
    } finally {
        if (browser) await browser.close();
        await new Promise(resolve => servidor.close(resolve));
    }
});
