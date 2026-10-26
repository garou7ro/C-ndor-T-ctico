// Interfaz y SQLite reales unidos por un adaptador loopback del puente WebView2.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');
const raiz = path.resolve(__dirname, '../..');

test('experiencia nativa: invitado, registro con progreso y configuraciones persistentes', { timeout: 240000 }, async () => {
    const temporal = await fs.mkdtemp(path.join(os.tmpdir(), 'condor-experiencia-'));
    let servidor, browser;
    try {
        const proyecto = path.join(raiz, 'tools/PruebasExperiencia/PruebasExperiencia.csproj');
        const dotnet = process.env.DOTNET_ROOT ? path.join(process.env.DOTNET_ROOT, process.platform === 'win32' ? 'dotnet.exe' : 'dotnet') : 'dotnet';
        await promisify(execFile)(dotnet, ['build', proyecto, '--nologo'], { cwd: raiz, maxBuffer: 1024 * 1024 });
        servidor = spawn(dotnet, [path.join(raiz, 'tools/PruebasExperiencia/bin/Debug/net8.0/PruebasExperiencia.dll')], {
            cwd: raiz, env: { ...process.env, CONDOR_TEST_WEB: path.join(raiz, 'CondorTactico/wwwroot'), CONDOR_TEST_DATA: temporal },
            stdio: ['ignore', 'pipe', 'pipe']
        });
        const url = await new Promise((resolve, reject) => {
            let output = '';
            const timer = setTimeout(() => reject(new Error('El puente de pruebas no arrancó: ' + output)), 60000);
            servidor.on('error', e => { clearTimeout(timer); reject(e); });
            servidor.on('exit', code => { clearTimeout(timer); reject(new Error('El puente terminó: ' + code + ' ' + output)); });
            servidor.stdout.on('data', data => {
                output += data;
                const match = output.match(/CONDOR_BRIDGE_URL=(http:\/\/127\.0\.0\.1:\d+)/);
                if (match) { clearTimeout(timer); resolve(match[1]); }
            });
            servidor.stderr.on('data', data => { output += data; });
        });
        browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || chromium.executablePath(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
        const page = await browser.newPage();
        await page.route('**/accion', async route => {
            const body = route.request().postDataJSON();
            // La UI debe conservar lo escrito y encolar guardar aunque llegue tarde el guardado del prólogo.
            if (body?.accion === 'omitirPrologo') await new Promise(resolve => setTimeout(resolve, 500));
            await route.continue();
        });
        const errores = [];
        page.on('pageerror', e => errores.push(e.message));
        page.on('console', e => { if (e.type() === 'error') errores.push(e.text()); });
        page.on('response', r => { if (r.status() >= 400) errores.push(`${new URL(r.url()).pathname}: ${r.status()}`); });
        await page.addInitScript(() => {
            const receptores = [];
            window.chrome = window.chrome || {};
            window.__puentePendiente = Promise.resolve();
            window.chrome.webview = {
                addEventListener(tipo, callback) { if (tipo === 'message') receptores.push(callback); },
                postMessage(body) {
                    window.__puentePendiente = window.__puentePendiente.then(async () => {
                        const response = await fetch('/accion', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
                        if (!response.ok) throw new Error('Puente HTTP: ' + response.status);
                        for (const data of await response.json()) receptores.forEach(callback => callback({ data }));
                    });
                }
            };
        });
        await page.goto(url);
        await page.waitForFunction(() => window.InterfazJuego && document.querySelector('#pantalla-carga')?.classList.contains('oculta'), null, { timeout: 90000 });
        const perfil = () => page.evaluate(async () => {
            await window.__puentePendiente;
            return fetch('/perfil').then(r => r.json());
        });
        assert.equal((await perfil()).invitado, true, 'jugar no exige crear una cuenta');
        await page.waitForFunction(() => !document.getElementById('hud-combate').classList.contains('oculta'));
        await page.keyboard.press('Escape');
        await page.locator('#pausa-btn-omitir').click();
        await page.waitForFunction(() => !document.getElementById('capa-menu-principal').classList.contains('oculta'));
        await page.evaluate(() => InterfazJuego.abrirOperaciones('loadouts'));
        await page.locator('#loadout-nombre-1').fill('Escuadrón Titicaca');
        await page.locator('[data-guardar-equipo="1"]').click();
        await page.evaluate(() => window.__puentePendiente);
        assert.equal((await perfil()).loadouts[0].nombre, 'Escuadrón Titicaca');
        await page.evaluate(() => InterfazJuego.abrirOperaciones('contratos'));
        await page.locator('[data-contrato="CONTRATO_EXPLORADOR"]').click();
        await page.evaluate(() => window.__puentePendiente);
        assert((await perfil()).contratos.some(c => c.id === 'CONTRATO_EXPLORADOR' && c.elegido));
        const antes = await perfil();
        await page.evaluate(() => { InterfazJuego.cerrarModal(); InterfazJuego.abrirModal('cuenta'); });
        await page.locator('#cta-usuario').fill('piloto_prueba');
        await page.locator('#cta-piloto').fill('Cóndor Prueba');
        await page.locator('#cta-contrasena').fill('ClaveDePrueba-2026');
        await page.locator('#cta-repetir').fill('ClaveDePrueba-2026');
        await page.locator('#cta-enviar').click();
        await page.evaluate(() => window.__puentePendiente);
        const despues = await perfil();
        assert.equal(despues.invitado, false);
        assert.equal(despues.monedas, antes.monedas);
        assert.equal(despues.loadouts[0].nombre, 'Escuadrón Titicaca');
        assert(despues.contratos.some(c => c.id === 'CONTRATO_EXPLORADOR' && c.elegido));
        assert.deepEqual(errores, []);
        if (process.env.CONDOR_TEST_SCREENSHOT) {
            await page.evaluate(() => InterfazJuego.abrirOperaciones('entrenamiento'));
            await page.screenshot({ path: process.env.CONDOR_TEST_SCREENSHOT, animations: 'disabled' });
        }
    } finally {
        await browser?.close();
        if (servidor && servidor.exitCode === null) {
            servidor.kill();
            await new Promise(resolve => { servidor.once('exit', resolve); setTimeout(() => { servidor.kill('SIGKILL'); resolve(); }, 5000).unref(); });
        }
        await fs.rm(temporal, { recursive: true, force: true });
    }
});
