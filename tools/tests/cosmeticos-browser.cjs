// Recorre el taller real y compila sus acabados con WebGL; los accesores solo existen en esta prueba.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { chromium } = require('playwright');
const raiz = path.resolve(__dirname, '../../CondorTactico/wwwroot');

test('taller: compra, borrador, aplicación por avión, texto y persistencia con render real', { timeout: 300000 }, async t => {
    const errores = [];
    const servidor = http.createServer(async (req, res) => {
        try {
            const ruta = path.resolve(raiz, '.' + new URL(req.url, 'http://local').pathname.replace(/\/$/, '/index.html'));
            if (!ruta.startsWith(raiz + path.sep)) return res.writeHead(403).end();
            let body = await fs.readFile(ruta);
            if (ruta.endsWith(path.join('js', 'motor3d.js'))) body = body.toString().replace('return {\n        inicializar,', `return {
                _tallerPrueba: { cache:()=>cacheModelosGLTF, hangar:()=>naveHangarMesh, jugador:()=>jugador, vista:()=>({...vistaHangar}),
                    captura:()=>{
                        const mundo=new THREE.Scene(), copia=naveHangarMesh.clone(true);
                        copia.position.set(0,0,0);copia.rotation.set(0,0,0);copia.updateMatrixWorld(true);
                        mundo.add(copia,new THREE.HemisphereLight(0xffffff,0x526079,2));
                        const luz=new THREE.DirectionalLight(0xffffff,2);luz.position.set(3,12,-4);mundo.add(luz);
                        const caja=new THREE.Box3();
                        copia.traverse(n=>{
                            if(!n.isMesh)return;
                            const materiales=Array.isArray(n.material)?n.material:[n.material];
                            if(!materiales.some(m=>/^(Casco_|Trim_|Panel_|Metal_|Canopy_|Emision_|Luz_)/.test(m?.name||''))){n.visible=false;return;}
                            n.geometry.computeBoundingBox();caja.union(n.geometry.boundingBox.clone().applyMatrix4(n.matrixWorld));
                        });
                        const centro=caja.getCenter(new THREE.Vector3());
                        const tam=caja.getSize(new THREE.Vector3()), radio=Math.max(tam.x,tam.z)*.57;
                        const cam=new THREE.OrthographicCamera(-radio,radio,radio,-radio,.1,100);
                        cam.position.set(centro.x,30,centro.z);cam.up.set(0,0,-1);cam.lookAt(centro);
                        const target=new THREE.WebGLRenderTarget(384,384), previo=renderer.getRenderTarget();
                        const pixeles=new Uint8Array(384*384*4);
                        try{renderer.setRenderTarget(target);renderer.render(mundo,cam);renderer.readRenderTargetPixels(target,0,0,384,384,pixeles);}
                        finally{renderer.setRenderTarget(previo);target.dispose();}
                        return pixeles;
                    } },
                inicializar,`);
            if (ruta.endsWith(path.join('js', 'interfaz.js'))) body = body.toString().replace('return {\n        empezarPrologo,', 'return { _tallerEstado:()=>JSON.parse(JSON.stringify(estado)),\n        empezarPrologo,');
            res.setHeader('Content-Type', ({ '.js':'application/javascript', '.html':'text/html', '.css':'text/css', '.glb':'model/gltf-binary', '.woff2':'font/woff2', '.png':'image/png', '.webp':'image/webp' })[path.extname(ruta)] || 'application/octet-stream');
            res.end(body);
        } catch (_) { res.writeHead(404).end(); }
    });
    await new Promise(resolve => servidor.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
        browser = await chromium.launch({ executablePath:process.env.CHROMIUM_PATH || chromium.executablePath(), args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
        const page = await browser.newPage({ viewport:{width:1024,height:576} });
        page.on('pageerror', e=>errores.push(e.message));
        page.on('console', e=>{if(e.type()==='error')errores.push(e.text());});
        page.on('response', r=>{if(r.status()>=400)errores.push(`${new URL(r.url()).pathname}: ${r.status()}`);});
        await page.addInitScript(()=>{
            if (!localStorage.getItem('condor_tactico_3d_estado')) localStorage.setItem('condor_tactico_3d_estado',JSON.stringify({
                prologoCompletado:true,nombreConfirmado:true,nombrePiloto:'Prueba Taller',logros:['LOGRO_PRIMERA_COMPRA'],
                config:{calidadGrafica:'media',reducirMovimiento:true,reducirDestellos:true,volumenEfectos:0,volumenMusica:0}
            }));
        });
        const esperar = ()=>page.waitForFunction(()=>window.Motor3D?._tallerPrueba && document.getElementById('pantalla-carga').classList.contains('oculta') && FlotaCondor.aviones.every(a=>Motor3D._tallerPrueba.cache()[a.id]),null,{timeout:120000});
        const estado = ()=>page.evaluate(()=>InterfazJuego._tallerEstado());
        await page.goto(`http://127.0.0.1:${servidor.address().port}`);await esperar();
        const inicial=await estado();
        const defecto={esquema:'ESQUEMA_LISO',sticker:'STICKER_NINGUNO',texto:''};
        await t.test('borrador de artículos bloqueados se descarta sin cargo ni cambios en el equipo',async()=>{
            await page.evaluate(()=>InterfazJuego.abrirGaleriaFlota());
            await page.locator('#tab-taller-esquema').click();
            await page.locator('[data-esquema="ESQUEMA_VECTOR"]').click();
            assert.equal(await page.locator('#galeria-aplicar-personalizacion').isDisabled(),true);
            assert.deepEqual(await page.evaluate(()=>InterfazJuego.obtenerPersonalizacionAvion()),defecto);
            await page.locator('#galeria-volver').click();
            assert.equal((await estado()).monedas,inicial.monedas);
            assert.deepEqual(await page.evaluate(()=>InterfazJuego.obtenerPersonalizacionAvion()),defecto);
        });
        await t.test('compra separada de aplicar, texto sin atajos de cámara y sin invasión del pie',async()=>{
            await page.evaluate(()=>InterfazJuego.abrirGaleriaFlota());
            await page.locator('#tab-taller-esquema').click();
            await page.locator('[data-esquema="ESQUEMA_VECTOR"]').click();
            await page.locator('#galeria-comprar-esquema').click();
            assert.equal((await estado()).monedas,inicial.monedas-220);
            assert.deepEqual(await page.evaluate(()=>InterfazJuego.obtenerPersonalizacionAvion()),defecto);
            await page.locator('#tab-taller-sticker').click();
            await page.locator('[data-sticker="STICKER_CONDOR"]').click();
            await page.locator('#galeria-comprar-sticker').click();
            assert.equal((await estado()).monedas,inicial.monedas-400);
            await page.locator('#tab-taller-texto').click();
            const input=page.locator('#galeria-texto-fuselaje');await input.fill('KUNTUR 07');
            await page.waitForFunction(()=>document.getElementById('galeria-aplicar-personalizacion').disabled===false);
            const antes=await page.evaluate(()=>Motor3D._tallerPrueba.vista());
            await input.press('ArrowLeft');await input.press('Home');await input.press('End');
            assert.deepEqual(await page.evaluate(()=>Motor3D._tallerPrueba.vista()),antes,'editar no mueve el avión');
            await page.locator('#galeria-aplicar-personalizacion').click();
            const aplicado={esquema:'ESQUEMA_VECTOR',sticker:'STICKER_CONDOR',texto:'KUNTUR 07'};
            assert.deepEqual(await page.evaluate(()=>InterfazJuego.obtenerPersonalizacionAvion()),aplicado);
            assert.deepEqual(await page.evaluate(()=>InterfazJuego.obtenerPersonalizacionAvion('NAVE_F35')),defecto);
            for(const panel of ['pintura','esquema','sticker','texto']){
                await page.locator('#tab-taller-'+panel).click();
                const layout=await page.evaluate(()=>{
                    const taller=document.querySelector('.galeria-personalizar').getBoundingClientRect(),pie=document.querySelector('.galeria-pie').getBoundingClientRect();
                    return {derecha:taller.right,fondo:taller.bottom,pie:pie.top,ancho:innerWidth,alto:innerHeight};
                });
                assert(layout.derecha<=layout.ancho&&layout.fondo<=layout.alto,`${panel}: panel visible`);
                assert(layout.fondo<layout.pie,`${panel}: taller no cubre los botones de vuelo (${JSON.stringify(layout)})`);
            }
            await page.locator('#tab-taller-texto').click();
            await page.locator('#tab-taller-texto').press('ArrowLeft');
            assert.equal(await page.locator('#tab-taller-sticker').getAttribute('aria-selected'),'true');
            await page.screenshot({path:path.join(os.tmpdir(),'condor-5310-taller.png')});
            await page.locator('#galeria-volver').click();
            await page.reload();await esperar();
            assert.deepEqual(await page.evaluate(()=>InterfazJuego.obtenerPersonalizacionAvion()),aplicado,'acabado restaurado tras recargar');
            assert.equal((await estado()).monedas,inicial.monedas-400);
        });
        await t.test('los dieciséis GLB muestran esquema, emblema y letras en píxeles reales',async()=>{
            const resultados=await page.evaluate(()=>{
                const p=Motor3D._tallerPrueba,resultados=[];
                const comparar=(a,b)=>{let diferencias=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>20)diferencias++;return diferencias;};
                for(const id of FlotaCondor.ids){
                    Motor3D.previsualizarAvionHangar(id,0x23bbaa);const base=p.captura();
                    Motor3D.previsualizarAvionHangar(id,0x23bbaa,{esquema:'ESQUEMA_VECTOR'});const esquema=comparar(base,p.captura());
                    Motor3D.previsualizarAvionHangar(id,0x23bbaa,{sticker:'STICKER_CONDOR'});const sticker=comparar(base,p.captura());
                    Motor3D.previsualizarAvionHangar(id,0x23bbaa,{texto:'KUNTUR 07'});const texto=comparar(base,p.captura());
                    resultados.push({id,esquema,sticker,texto});
                }
                Motor3D.restaurarAvionHangar();return resultados;
            });
            t.diagnostic(JSON.stringify(resultados));
            for(const r of resultados){
                assert(r.esquema>100,`${r.id}: patrón visible (${r.esquema} píxeles)`);
                assert(r.sticker>12,`${r.id}: emblema visible (${r.sticker} píxeles)`);
                assert(r.texto>8,`${r.id}: inscripción visible (${r.texto} píxeles)`);
            }
        });
        await t.test('vuelo de prueba usa borrador sin reemplazar equipo, monedas ni acabado guardado',async()=>{
            const antes=await estado();
            await page.evaluate(()=>InterfazJuego.abrirGaleriaFlota('NAVE_B2'));
            await page.locator('#tab-taller-esquema').click();await page.locator('[data-esquema="ESQUEMA_AURORA"]').click();
            await page.locator('#tab-taller-texto').click();await page.locator('#galeria-texto-fuselaje').fill('ECLIPSE');
            await page.locator('#galeria-probar').click();
            assert.equal(await page.evaluate(()=>Motor3D._tallerPrueba.jugador().personalizacion.texto),'ECLIPSE');
            assert.equal(await page.evaluate(()=>Motor3D._tallerPrueba.jugador().personalizacion.esquema),'ESQUEMA_AURORA');
            await page.evaluate(()=>Motor3D.finalizarEntrenamiento());
            await page.locator('#fin-btn-menu').click();
            const despues=await estado();
            for(const campo of ['monedas','aeronaveEquipada','skinEquipada','personalizaciones','comprados','xp','partidas'])assert.deepEqual(despues[campo],antes[campo],campo);
        });
        assert.deepEqual(errores,[]);
    } finally {
        if(browser)await browser.close();await new Promise(resolve=>servidor.close(resolve));
    }
});
