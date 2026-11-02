// Render real y recorridos de compra/prueba. La observación solo se inyecta al servir esta prueba.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');
const raiz = path.resolve(__dirname, '../../CondorTactico/wwwroot');

test('flota original: render de dieciséis naves, galería y vuelos de prueba sin modificar progreso', { timeout: 600000 }, async t => {
    const errores = [];
    const servidor = http.createServer(async (req, res) => {
        try {
            const ruta = path.resolve(raiz, '.' + new URL(req.url, 'http://local').pathname.replace(/\/$/, '/index.html'));
            if (!ruta.startsWith(raiz + path.sep)) { res.writeHead(403).end(); return; }
            let body = await fs.readFile(ruta);
            if (ruta.endsWith(path.join('js', 'motor3d.js'))) body = body.toString().replace('return {\n        inicializar,', `return {
                _flotaPrueba: { cache:()=>cacheModelosGLTF, renderer:()=>renderer, hangar:()=>naveHangarMesh, camera:()=>camera,
                    jugador:()=>jugador, opciones:()=>opcionesPartida, vista:()=>({...vistaHangar}), estado:()=>estadoJuego,
                    pintura:()=>{renderer.setRenderTarget(null);renderer.render(scene,camera);
                        const gl=renderer.getContext(),size=renderer.getDrawingBufferSize(new THREE.Vector2()),pixels=new Uint8Array(size.x*size.y*4);
                        gl.readPixels(0,0,size.x,size.y,gl.RGBA,gl.UNSIGNED_BYTE,pixels);let rojo=0,cian=0;
                        for(let i=0;i<pixels.length;i+=4){const r=pixels[i],g=pixels[i+1],b=pixels[i+2];
                            if(r>60&&r>g*1.4&&r>b*1.15)rojo++;
                            if(g>60&&b>60&&g>r*1.3&&b>r*1.3)cian++;}
                        return{rojo,cian};}  },
                inicializar,`);
            if (ruta.endsWith(path.join('js', 'arena3d.js'))) body = body.toString().replace('return {\n        iniciar,', 'return { _flotaPrueba: { yo:()=>yo, cfg:()=>cfg },\n        iniciar,');
            if (ruta.endsWith(path.join('js', 'interfaz.js'))) body = body.toString().replace('return {\n        empezarPrologo,', 'return { _flotaEstado:()=>JSON.parse(JSON.stringify(estado)),\n        empezarPrologo,');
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
        page.on('console', e=>{if(e.type()==='error') errores.push(e.text());});
        page.on('response', r=>{if(r.status()>=400) errores.push(`${new URL(r.url()).pathname}: ${r.status()}`);});
        await page.addInitScript(()=>localStorage.setItem('condor_tactico_3d_estado',JSON.stringify({prologoCompletado:true,nombreConfirmado:true,nombrePiloto:'Prueba Flota',config:{calidadGrafica:'media',intensidadCinematica:40,reducirMovimiento:true,reducirDestellos:true,volumenEfectos:0,volumenMusica:0,escalaHUD:120,mapaTeclas:{disparar:['KeyJ']},sensibilidadMando:1.6}})));
        await page.goto(`http://127.0.0.1:${servidor.address().port}`);
        await page.waitForFunction(()=>window.Motor3D?._flotaPrueba && document.getElementById('pantalla-carga').classList.contains('oculta') && window.FlotaCondor.aviones.every(a=>Motor3D._flotaPrueba.cache()[a.id]),null,{timeout:120000});
        const cuadros = n=>page.evaluate(async n=>{for(let i=0;i<n;i++) await new Promise(requestAnimationFrame);},n);
        const progreso = ()=>page.evaluate(()=>{
            const e=InterfazJuego._flotaEstado();
            return {monedas:e.monedas,xp:e.xp,nave:e.aeronaveEquipada,comprados:e.comprados,partidas:e.partidas,victorias:e.victorias,bajas:e.bajas,logros:e.logros,estrellas:e.estrellasNivel,mejorasNave:e.mejorasNave};
        });
        const base=await progreso();
        const ids=await page.evaluate(()=>FlotaCondor.ids);
        const nuevos=ids.slice(8);
        assert.equal(ids.length,16);assert.equal(nuevos.length,8);
        await t.test('dieciséis modelos propios conservan PBR y muestran pinturas distinguibles en píxeles reales',async()=>{
            for(const id of ids){
                await page.evaluate(id=>Motor3D.previsualizarAvionHangar(id,0x00dcff),id);await cuadros(2);
                const d=await page.evaluate(()=>{
                    let mallas=0,triangulos=0,casco=null,escudoVisible=null;
                    Motor3D._flotaPrueba.hangar().traverse(n=>{
                        if(n.name==='burbujaEscudo')escudoVisible=n.visible;
                        if(!n.isMesh)return;mallas++;triangulos+=(n.geometry.index?n.geometry.index.count:n.geometry.attributes.position.count)/3;
                        for(const m of Array.isArray(n.material)?n.material:[n.material])if((m.name||'').startsWith('Casco_'))casco={nombre:m.name,color:!!m.map,normal:!!m.normalMap,orm:!!m.roughnessMap&&!!m.metalnessMap,rugosidad:m.roughness};
                    });return{mallas,triangulos,casco,escudoVisible,error:Motor3D._flotaPrueba.renderer().getContext().getError()};
                });
                assert(d.mallas>0&&d.triangulos>1000,id+' tiene geometría real visible');assert.equal(d.escudoVisible,false);
                assert(d.casco,id+' no usa malla provisional');assert(d.casco.color&&d.casco.normal&&d.casco.orm,id+' conserva sus texturas PBR');
                const cian=await page.evaluate(()=>Motor3D._flotaPrueba.pintura());
                await page.evaluate(id=>Motor3D.previsualizarAvionHangar(id,0xff244f),id);await cuadros(1);
                const rojo=await page.evaluate(()=>Motor3D._flotaPrueba.pintura());
                assert(rojo.rojo>cian.rojo+200,`${id}: pintura roja visible (${rojo.rojo} frente a ${cian.rojo} píxeles)`);
                assert(cian.cian>rojo.cian+200,`${id}: pintura cian visible (${cian.cian} frente a ${rojo.cian} píxeles)`);
                assert.equal(d.error,0,id+' render sin error WebGL');
            }
            await page.evaluate(()=>Motor3D.restaurarAvionHangar());assert.deepEqual(await progreso(),base);
        });
        await t.test('inspección sin controles sobre las alas y zoom real en dos resoluciones',async()=>{
            for(const viewport of [{width:1024,height:576},{width:1920,height:1080}]){
                await page.setViewportSize(viewport);
                for(const id of ['NAVE_B2','NAVE_F22','NAVE_F35','NAVE_J20']){
                    await page.evaluate(id=>{InterfazJuego.abrirGaleriaFlota(id);Motor3D.reiniciarVistaHangar();},id);
                    await cuadros(2);
                    const proyeccion=await page.evaluate(()=>{
                        const camera=Motor3D._flotaPrueba.camera(),root=Motor3D._flotaPrueba.hangar(),puntos=[];
                        root.updateMatrixWorld(true);camera.updateMatrixWorld(true);
                        root.traverse(n=>{
                            const materiales=Array.isArray(n.material)?n.material:[n.material];
                            if(!n.isMesh||!materiales.some(m=>/^(Casco_|Panel_|Metal_|Canopy_|Trim_|Emision_|Luz_)/.test(m?.name||'')))return;
                            for(let ancestro=n;ancestro;ancestro=ancestro.parent)if(!ancestro.visible)return;
                            n.geometry.computeBoundingBox();const b=n.geometry.boundingBox;
                            for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const z of [b.min.z,b.max.z]){
                                const p=new THREE.Vector3(x,y,z).applyMatrix4(n.matrixWorld).project(camera);puntos.push([p.x,p.y,p.z]);
                            }
                        });
                        const xs=puntos.map(p=>(p[0]+1)*innerWidth/2),ys=puntos.map(p=>(1-p[1])*innerHeight/2);
                        const avion={left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...ys),bottom:Math.max(...ys)};
                        const solapados=[...document.querySelectorAll('.galeria-selector button')].filter(b=>{
                            const r=b.getBoundingClientRect();return r.left<avion.right&&r.right>avion.left&&r.top<avion.bottom&&r.bottom>avion.top;
                        }).map(b=>b.id);
                        return{puntos,solapados,distancia:camera.position.distanceTo(new THREE.Vector3(.05,.5,0))};
                    });
                    assert(proyeccion.puntos.length>0,id+': geometría real proyectada');
                    assert(proyeccion.puntos.every(p=>p.every(Number.isFinite)&&Math.abs(p[0])<1&&Math.abs(p[1])<1&&p[2]>-1&&p[2]<1),`${id} completo a ${viewport.width} × ${viewport.height}`);
                    assert.deepEqual(proyeccion.solapados,[],`${id}: navegación fuera del avión`);
                    await page.evaluate(()=>Motor3D.zoomHangar(-1));await cuadros(2);
                    const cerca=await page.evaluate(()=>Motor3D._flotaPrueba.camera().position.distanceTo(new THREE.Vector3(.05,.5,0)));
                    assert(cerca<proyeccion.distancia-.5,'acercar reduce la distancia real de la cámara');
                    await page.evaluate(()=>Motor3D.zoomHangar(1));await cuadros(2);
                    const vuelta=await page.evaluate(()=>Motor3D._flotaPrueba.camera().position.distanceTo(new THREE.Vector3(.05,.5,0)));
                    assert(Math.abs(vuelta-proyeccion.distancia)<.05,'alejar restaura la distancia de inspección');
                    await page.locator('#galeria-volver').click();
                }
            }
            await page.setViewportSize({width:1024,height:576});
            await page.evaluate(()=>Motor3D.restaurarAvionHangar());assert.deepEqual(await progreso(),base);
        });
        await t.test('galería antes de comprar, orbit y zoom no equipan la selección',async()=>{
            await page.evaluate(()=>InterfazJuego.abrirModal('tienda','Aeronave'));
            for(const id of ids){
                await page.evaluate(id=>InterfazJuego.abrirGaleriaFlota(id,'tienda'),id);await cuadros(1);
                assert.equal(await page.locator('#galeria-flota').isVisible(),true);
                assert.equal(await page.locator('#galeria-indice').textContent(),`${ids.indexOf(id)+1} / 16`);
                const ficha=await page.evaluate(id=>FlotaCondor.obtener(id),id);
                assert.equal(await page.locator('#galeria-ficha').textContent(),ficha.inspiracion ? `Reinterpretación futurista del ${ficha.inspiracion}` : ficha.rol);
                assert.equal(await page.evaluate(()=>Motor3D.obtenerAvionLocal().nave),base.nave);
                assert.deepEqual(await progreso(),base);
            }
            await page.locator('.galeria-camara > summary').click();
            await page.locator('[data-galeria-rotar]').first().click();await page.locator('[data-galeria-zoom]').first().click();await cuadros(1);
            const v=await page.evaluate(()=>Motor3D._flotaPrueba.vista());assert(v.manual);assert(v.yaw!==0||v.pitch!==0);assert(v.zoom!==0);
            await page.locator('#galeria-restablecer').click();assert.equal((await page.evaluate(()=>Motor3D._flotaPrueba.vista())).manual,false);
            await page.locator('#galeria-volver').click();assert.equal(await page.locator('#galeria-flota').isVisible(),false);
            assert.equal(await page.evaluate(()=>Motor3D.obtenerAvionLocal().nave),base.nave);assert.deepEqual(await progreso(),base);
            await page.evaluate(()=>InterfazJuego.cerrarModal());
        });
        for(const modo of ['clasico','arena']) await t.test(`entrenamiento ${modo}: dieciséis naves originales con perfil propio y sin recompensas`,async()=>{
            for(const id of ids){
                await page.evaluate(()=>InterfazJuego.abrirOperaciones('entrenamiento'));
                await page.locator('#prueba-motor').selectOption(modo);await page.locator('#prueba-cantidad').fill('1');
                await page.locator(`[data-probar="${id}"]`).click();await cuadros(2);
                const d=await page.evaluate(modo=>modo==='arena'?{modelo:Arena3D._flotaPrueba.yo().nave,cadencia:Arena3D._flotaPrueba.yo().perfil.cadencia,practica:Arena3D._flotaPrueba.cfg().entrenamiento}:{modelo:Motor3D._flotaPrueba.jugador().modeloId,cadencia:Motor3D._flotaPrueba.jugador().perfil.factorCadencia,practica:Motor3D._flotaPrueba.opciones().practicaAvion},modo);
                const esperado=await page.evaluate(({id,modo})=>modo==='arena'?FlotaCondor.perfilesArena[id].cadencia:FlotaCondor.perfilesClasicos[id].factorCadencia,{id,modo});
                assert.equal(d.modelo,id);assert.equal(d.cadencia,esperado);assert(d.practica);assert.deepEqual(await progreso(),base);
                await page.evaluate(()=>Motor3D.finalizarEntrenamiento());
                await page.waitForSelector('#fin-btn-menu',{state:'visible',timeout:15000});await page.locator('#fin-btn-menu').click();await cuadros(1);
                assert.equal(await page.evaluate(()=>Motor3D.modoEscena()),'HANGAR');assert.deepEqual(await progreso(),base);
            }
        });
        const preferencias=await page.evaluate(()=>EntradaJuego.configuracion());assert.equal(preferencias.reducirMovimiento,true);assert.deepEqual(preferencias.mapaTeclas.disparar,['KeyJ']);assert.equal(preferencias.escalaHUD,120);
        assert.deepEqual(errores,[]);
    }finally{
        if(browser)await browser.close();await new Promise(resolve=>servidor.close(resolve));
    }
});
