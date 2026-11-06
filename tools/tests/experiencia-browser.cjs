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

test('experiencia nativa: invitado, taller por avión y registro con progreso persistente', { timeout: 300000 }, async () => {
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
            if (['omitirPrologo','registrarCuenta'].includes(body?.accion)) await new Promise(resolve => setTimeout(resolve, 500));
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
        await page.waitForSelector('#inicio-invitado',{state:'visible'});
        assert.equal(await page.locator('#inicio-nombre').textContent(),(await perfil()).nombrePiloto);
        assert.equal(await page.locator('#menu-cuenta').textContent(),'Iniciar sesión');
        await page.locator('#inicio-invitado').click();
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

        await page.evaluate(() => { InterfazJuego.cerrarModal(); InterfazJuego.abrirModal('ajustes'); });
        await page.getByRole('button',{name:'Gráficos',exact:true}).click();
        await page.locator('[data-seg="perfilVisual"] [data-valor="competitivo"]').click();
        await page.locator('#cfg-rendimiento').check();
        await page.locator('#cfg-btn-guardar').click();
        await page.evaluate(() => window.__puentePendiente);
        assert.equal((await perfil()).config.perfilVisual,'competitivo');

        const saldoInicial = (await perfil()).monedas;
        const acabado = { esquema:'ESQUEMA_VECTOR', sticker:'STICKER_CONDOR', texto:'KUNTUR 07' };
        const otroAcabado = { esquema:'ESQUEMA_LISO', sticker:'STICKER_NINGUNO', texto:'PRISMA 02' };
        await page.evaluate(() => { InterfazJuego.cerrarModal(); InterfazJuego.abrirGaleriaFlota('NAVE_CONDOR_X'); });
        await page.locator('#tab-taller-esquema').click();
        await page.locator('[data-esquema="ESQUEMA_VECTOR"]').click();
        assert.equal(await page.locator('#galeria-aplicar-personalizacion').isDisabled(),true);
        await page.locator('#galeria-comprar-esquema').click();
        await page.evaluate(() => window.__puentePendiente);
        let comprado = await perfil();
        assert(comprado.comprados.includes('ESQUEMA_VECTOR'));
        assert.equal(comprado.monedas,saldoInicial-220+150,'primera compra nativa cobra el catálogo y concede su logro una vez');
        assert.equal(comprado.personalizaciones.NAVE_CONDOR_X.esquema,'ESQUEMA_LISO','comprar no aplica el borrador');
        await page.locator('#tab-taller-sticker').click();
        await page.locator('[data-sticker="STICKER_CONDOR"]').click();
        await page.locator('#galeria-comprar-sticker').click();
        await page.evaluate(() => window.__puentePendiente);
        comprado = await perfil();
        assert(comprado.comprados.includes('STICKER_CONDOR'));
        assert.equal(comprado.monedas,saldoInicial-400+150,'segunda compra no repite el premio');
        await page.locator('#tab-taller-texto').click();
        await page.locator('#galeria-texto-fuselaje').fill(acabado.texto);
        await page.locator('#galeria-aplicar-personalizacion').click();
        await page.evaluate(() => window.__puentePendiente);
        assert.deepEqual((await perfil()).personalizaciones.NAVE_CONDOR_X,acabado,'el controlador real guarda los tres campos');
        assert.deepEqual(await page.evaluate(() => InterfazJuego.obtenerPersonalizacionAvion()),acabado,'la UI recibe el perfil confirmado');
        assert.equal((await perfil()).monedas,comprado.monedas,'aplicar un acabado propio es gratuito');
        await page.evaluate(() => InterfazJuego.abrirGaleriaFlota('NAVE_F35'));
        assert.equal(await page.locator('#galeria-texto-fuselaje').inputValue(),'','el otro avión no hereda la inscripción');
        await page.locator('#galeria-texto-fuselaje').fill(otroAcabado.texto);
        await page.locator('#galeria-aplicar-personalizacion').click();
        await page.evaluate(() => window.__puentePendiente);
        const personalizados = await perfil();
        assert.deepEqual(personalizados.personalizaciones.NAVE_CONDOR_X,acabado);
        assert.deepEqual(personalizados.personalizaciones.NAVE_F35,otroAcabado);
        assert.equal(personalizados.aeronaveEquipada,comprado.aeronaveEquipada,'personalizar no cambia el avión equipado');
        await page.locator('#galeria-volver').click();
        await page.reload();
        await page.waitForFunction(() => window.InterfazJuego && document.querySelector('#pantalla-carga')?.classList.contains('oculta'),null,{timeout:90000});
        await page.evaluate(() => window.__puentePendiente);
        const restaurado = await perfil();
        assert.deepEqual(restaurado.personalizaciones,personalizados.personalizaciones,'SQLite conserva ambos aviones tras recargar');
        assert.deepEqual(await page.evaluate(() => InterfazJuego.obtenerPersonalizacionAvion('NAVE_F35')),otroAcabado);
        assert.equal(restaurado.monedas,comprado.monedas);
        assert.equal(restaurado.invitado,true);
        assert.equal(restaurado.config.perfilVisual,'competitivo');
        assert.equal(restaurado.config.mostrarRendimiento,true);
        const antes = await perfil();
        await page.waitForSelector('#inicio-invitado',{state:'visible'});await page.locator('#inicio-invitado').click();
        await page.evaluate(() => { InterfazJuego.cerrarModal(); InterfazJuego.abrirMiCuenta(); });
        assert(await page.getByRole('heading',{name:'Iniciar sesión',exact:true}).isVisible());
        await page.locator('[data-ir="registro"]').click();
        await page.locator('#cta-usuario').fill('piloto_prueba');
        await page.locator('#cta-piloto').fill('Cóndor Prueba');
        await page.locator('#cta-contrasena').fill('ClaveDePrueba-2026');
        await page.locator('#cta-repetir').fill('ClaveDePrueba-2026');
        const respuestaRegistro = page.waitForResponse(r => r.url().endsWith('/accion') && r.request().postDataJSON()?.accion === 'registrarCuenta');
        await page.locator('#cta-enviar').click();
        const registro = await (await respuestaRegistro).json();
        const confirmacion = registro.find(m => m.tipo === 'resultadoCuenta');
        assert.equal(confirmacion?.ok, true, confirmacion?.mensaje || 'Falta confirmación del registro');
        assert(registro.some(m => m.tipo === 'estadoSesion' && m.perfil?.invitado === false), 'el registro devuelve el perfil de cuenta confirmado');
        await page.evaluate(() => window.__puentePendiente);
        const despues = await perfil();
        assert.equal(despues.invitado, false);
        assert.equal(despues.monedas, antes.monedas);
        assert.deepEqual(despues.comprados,antes.comprados,'registrar conserva las compras del taller');
        assert.deepEqual(despues.personalizaciones,antes.personalizaciones,'registrar conserva los acabados de cada avión');
        assert.equal(despues.loadouts[0].nombre, 'Escuadrón Titicaca');
        assert(despues.contratos.some(c => c.id === 'CONTRATO_EXPLORADOR' && c.elegido));
        await page.reload();
        await page.waitForFunction(() => window.InterfazJuego && document.querySelector('#pantalla-carga')?.classList.contains('oculta'),null,{timeout:90000});
        await page.evaluate(() => window.__puentePendiente);
        const registradoRestaurado = await perfil();
        assert.equal(registradoRestaurado.invitado,false);
        assert.equal(registradoRestaurado.config.perfilVisual,'competitivo');
        assert.equal(registradoRestaurado.config.mostrarRendimiento,true);
        assert.deepEqual(registradoRestaurado.personalizaciones,antes.personalizaciones,'la cuenta restaurada conserva el taller');
        assert.deepEqual(await page.evaluate(() => InterfazJuego.obtenerPersonalizacionAvion('NAVE_CONDOR_X')),acabado);
        assert.equal(await page.locator('#hud-combate').isVisible(),false,'la cuenta restaurada no reinicia el tutorial');
        const antesPractica=await perfil();
        await page.evaluate(()=>InterfazJuego.abrirOperaciones('entrenamiento'));
        await page.locator('#prueba-motor').selectOption('arena');
        await page.locator('#prueba-objetivos').selectOption('energia');
        await page.locator('[data-probar="NAVE_B2"]').click();
        await page.waitForFunction(()=>Arena3D.diagnostico().ejercicioVuelo?.tipo==='energia');
        await page.evaluate(()=>Motor3D.finalizarEntrenamiento());
        await page.waitForSelector('#fin-btn-menu',{state:'visible'});
        await page.locator('#fin-btn-menu').click();
        await page.evaluate(()=>window.__puentePendiente);
        const despuesPractica=await perfil();
        for(const campo of ['monedas','xp','comprados','aeronaveEquipada','maestria','contratos','competitivo','partidas'])
            assert.deepEqual(despuesPractica[campo],antesPractica[campo],`la práctica no modifica ${campo} en SQLite`);
        await page.evaluate(()=>InterfazJuego.cerrarSesion());await page.evaluate(()=>window.__puentePendiente);
        assert((await perfil()).invitado);await page.waitForSelector('#inicio-acceso',{state:'visible'});await page.locator('#inicio-acceso').click();
        await page.locator('#cta-usuario').fill('piloto_prueba');await page.locator('#cta-contrasena').fill('ClaveDePrueba-2026');
        const respuestaAcceso=page.waitForResponse(r=>r.url().endsWith('/accion')&&r.request().postDataJSON()?.accion==='iniciarSesion');
        await page.locator('#cta-enviar').click();assert((await (await respuestaAcceso).json()).some(m=>m.tipo==='resultadoCuenta'&&m.ok));await page.evaluate(()=>window.__puentePendiente);
        const recuperado=await perfil();assert.equal(recuperado.invitado,false);assert.equal(recuperado.monedas,despuesPractica.monedas);assert.deepEqual(recuperado.personalizaciones,despuesPractica.personalizaciones);assert.equal(await page.locator('#hud-combate').isVisible(),false);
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
