// Integración del motor real: los accesos de observación solo existen en este servidor de prueba.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');
const raiz = path.resolve(__dirname, '../../CondorTactico/wwwroot');

test('combate: firmas por avión, pintura, cambios remotos y liberación entre partidas', { timeout: 240000 }, async t => {
    const errores = [];
    const servidor = http.createServer(async (req, res) => {
        try {
            const ruta = path.resolve(raiz, '.' + new URL(req.url, 'http://local').pathname.replace(/\/$/, '/index.html'));
            if (!ruta.startsWith(raiz + path.sep)) { res.writeHead(403).end(); return; }
            let cuerpo = await fs.readFile(ruta);
            if (ruta.endsWith(path.join('js', 'motor3d.js'))) cuerpo = cuerpo.toString().replace('return {\n        inicializar,', `return {
                _combate: { cache:()=>cacheModelosGLTF, jugador:()=>jugador, estado:()=>estadoJuego,
                    disparar:dispararJugador3D, proyectiles:()=>proyectiles, remotos:()=>remotosRed,
                    enemigos:()=>enemigos, dispararIA:dispararEnemigo3D, avanzar:avanzarFisicaClasica,
                    arsenal:()=>arsenalVisual.metricas(), particulas:()=>sistemaParticulas.metricas(),
                    audio:()=>audioFirmas && audioFirmas.metricas(), contexto:()=>audioCtx,
                    render:()=>{renderer.render(scene,camera);return renderer.getContext().getError();} },
                inicializar,`);
            res.setHeader('Content-Type', ({'.js':'application/javascript','.html':'text/html','.css':'text/css','.glb':'model/gltf-binary','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'})[path.extname(ruta)] || 'application/octet-stream');
            res.end(cuerpo);
        } catch (_) { res.writeHead(404).end(); }
    });
    await new Promise(r => servidor.listen(0, '127.0.0.1', r));
    let browser;
    try {
        browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || chromium.executablePath(), args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
        const page = await browser.newPage({viewport:{width:1024,height:576}});
        page.on('pageerror', e => errores.push(e.message));
        page.on('console', e => { if (e.type() === 'error') errores.push(e.text()); });
        await page.addInitScript(() => localStorage.setItem('condor_tactico_3d_estado', JSON.stringify({prologoCompletado:true,nombreConfirmado:true,config:{calidadGrafica:'media',reducirMovimiento:true,reducirDestellos:true,volumenEfectos:0,volumenMusica:0}})));
        await page.goto(`http://127.0.0.1:${servidor.address().port}`);
        await page.waitForFunction(() => window.Motor3D?._combate && document.getElementById('pantalla-carga').classList.contains('oculta') && FlotaCondor.ids.every(id => Motor3D._combate.cache()[id]), null, {timeout:120000});

        await t.test('las dieciséis firmas conservan pintura y cadencia durante la sobrecarga', async () => {
            const datos = await page.evaluate(() => FlotaCondor.ids.map((modeloId, i) => {
                const color = i % 2 ? 0xff244f : 0x23bbaa;
                const personalizacion = {esquema:'ESQUEMA_CIRCUITO',sticker:'STICKER_CONDOR',texto:'Ala ' + i};
                Motor3D.iniciarPartida3D({modalidad:'TutorialInteractivo',nivel:1,modeloId,colorSkin:color,personalizacion,practicaAvion:true,entrenamiento:{objetivos:'estaticos',cantidad:1}});
                const a = Motor3D._combate, j = a.jugador();
                a.estado().tiempoPoderActivo = 0; j.cooldownDisparo = 0; a.disparar();
                const normal = {cantidad:a.proyectiles().length,cadencia:j.cooldownDisparo};
                a.estado().tiempoPoderActivo = 2; j.cooldownDisparo = 0; a.disparar();
                const disparos = a.proyectiles().map(p => ({id:p.mesh.userData.modeloFirma,color:p.mesh.material.uniforms.uColor.value.getHex(),forma:p.mesh.material.uniforms.uForma.value,animacion:p.mesh.material.uniforms.uAnimacion.value,dano:p.dano}));
                a.estado().pausado = true;
                const resultado = {modeloId,color,personalizacion:j.personalizacion,normal,cadenciaOver:j.cooldownDisparo,factor:j.cadenciaFactor,laseres:j.perfil.laseres,disparos,error:a.render()};
                Motor3D.activarModoHangar(); resultado.activas = a.arsenal().activas;
                return resultado;
            }));
            assert.equal(new Set(datos.map(d => d.disparos[0].forma)).size,16);
            for (const d of datos) {
                assert.equal(d.normal.cantidad,d.laseres === 3 ? 3 : 2,d.modeloId);
                assert.equal(d.normal.cadencia,.16 / d.factor);
                assert.equal(d.cadenciaOver,.16 / d.factor * .55);
                assert.equal(d.disparos.length,d.normal.cantidad + 3);
                assert(d.disparos.every(p => p.id === d.modeloId && p.color === d.color && p.animacion === 0 && p.dano > 0),d.modeloId);
                assert.equal(d.personalizacion.esquema,'ESQUEMA_CIRCUITO');
                assert.equal(d.error,0); assert.equal(d.activas,0);
            }
        });

        await t.test('APPEARANCE antes de STATE y durante el vuelo conserva posición, salud y color rival', async () => {
            const r = await page.evaluate(() => {
                const a = Motor3D._combate;
                Motor3D.iniciarPartida3D({modalidad:'Multijugador_1v1',modeloId:'NAVE_F35',nivel:1,multijugador:{equipoLocal:1,pilotos:{Rival:{equipo:2}},rivalesIA:[],aliadosIA:[]}});
                const base = {id:'rival-prueba',piloto:'Rival',nave:'NAVE_B2',color:0xff244f,equipo:2};
                const acabado = {esquema:'ESQUEMA_VECTOR',sticker:'STICKER_INTI',texto:'Eclipse'};
                Motor3D.sincronizarRed([{...base,tipo:'APPEARANCE',contenido:JSON.stringify(acabado)}]);
                const sinFantasma = Object.keys(a.remotos()).length === 0;
                Motor3D.sincronizarRed([{...base,tipo:'STATE',x:4,z:3,vida:65}]);
                const rem = a.remotos()[base.id];
                const primero = {...rem.personalizacion}, estadoAntes = [rem.x,rem.z,rem.xMeta,rem.zMeta,rem.vida,...rem.mesh.position.toArray()];
                const anterior = rem.mesh;
                Motor3D.sincronizarRed([{...base,nave:'NAVE_F22',color:0,tipo:'APPEARANCE',contenido:JSON.stringify({...acabado,texto:'Espectro'})}]);
                const estadoDespues = [rem.x,rem.z,rem.xMeta,rem.zMeta,rem.vida,...rem.mesh.position.toArray()];
                Motor3D.sincronizarRed([{...base,nave:'NAVE_F22',color:0,tipo:'FIRE',x:4,z:3,vida:65,dano:2,disparo:true}]);
                const tiros = a.proyectiles().filter(p => p.esVisual).map(p => ({id:p.mesh.userData.modeloFirma,color:p.mesh.material.uniforms.uColor.value.getHex(),amenaza:p.mesh.material.uniforms.uAmenaza.value,dano:p.dano}));
                const nuevo = {...rem.personalizacion};
                a.estado().pausado = true;
                const error = a.render();
                Motor3D.activarModoHangar();
                return {sinFantasma,primero,nuevo,estadoAntes,estadoDespues,retirado:!anterior.parent,tiros,error,activas:a.arsenal().activas};
            });
            assert(r.sinFantasma); assert(r.retirado);
            assert.equal(r.primero.texto,'Eclipse'); assert.equal(r.nuevo.texto,'Espectro');
            assert.deepEqual(r.estadoDespues,r.estadoAntes);
            assert.equal(r.tiros.length,2);
            assert(r.tiros.every(p => p.id === 'NAVE_F22' && p.color === 0 && p.amenaza === 1 && p.dano === 0));
            assert.equal(r.error,0); assert.equal(r.activas,0);
        });

        await t.test('pilotos IA aliados y rivales usan la firma y pintura de su avión', async () => {
            const r = await page.evaluate(() => {
                const a = Motor3D._combate;
                Motor3D.iniciarPartida3D({modalidad:'Multijugador_2v2',nivel:1,multijugador:{equipoLocal:1,pilotos:{},
                    rivalesIA:[{nombre:'Eclipse IA',nave:'NAVE_B2',color:0x9568f5}],
                    aliadosIA:[{nombre:'Quimera IA',nave:'NAVE_RAFALE',color:0xff764e}]}});
                const rival = a.enemigos()[0];
                rival.z = -20; rival.mesh.position.z = -20;
                a.dispararIA(rival);
                a.remotos().aliado_coop.cooldownDisparo = 0;
                a.avanzar(1/60); a.estado().pausado = true;
                const tiros = a.proyectiles().map(p => ({id:p.mesh.userData.modeloFirma,color:p.mesh.material.uniforms.uColor.value.getHex(),amenaza:p.mesh.material.uniforms.uAmenaza.value,dano:p.dano}));
                const error = a.render();
                a.estado().pausado = false; Motor3D.activarSuperpoderJugador();
                const trasEMP = a.arsenal().activas;
                Motor3D.activarModoHangar();
                return {tiros,error,trasEMP,activas:a.arsenal().activas};
            });
            assert.equal(r.tiros.length,3);
            assert(r.tiros.slice(0,2).every(p => p.id === 'NAVE_B2' && p.color === 0x9568f5 && p.amenaza === 1 && p.dano === 8));
            assert.deepEqual(r.tiros[2],{id:'NAVE_RAFALE',color:0xff764e,amenaza:0,dano:10});
            assert.equal(r.trasEMP,1,'EMP devuelve los dos proyectiles rivales al pool y conserva el aliado');
            assert.equal(r.error,0); assert.equal(r.activas,0);
        });

        await t.test('silencio y pérdida de foco detienen las voces de la firma', async () => {
            await page.click('canvas', {force:true});
            const r = await page.evaluate(async () => {
                const a = Motor3D._combate;
                Motor3D.configurarPreferencias(1,false,false);
                Motor3D.escucharFirmaAvion('NAVE_B2');
                if (a.contexto().state !== 'running') await a.contexto().resume();
                const antes = a.audio().emitidas;
                Motor3D.escucharFirmaAvion('NAVE_B2');
                const emitidas = a.audio().emitidas;
                window.dispatchEvent(new Event('blur'));
                Motor3D.escucharFirmaAvion('NAVE_F35');
                const foco = a.audio();
                window.dispatchEvent(new Event('focus'));
                Motor3D.escucharFirmaAvion('NAVE_F35');
                Motor3D.configurarPreferencias(0,false,false);
                return {antes,emitidas,foco,final:a.audio()};
            });
            assert.equal(r.emitidas,r.antes+1); assert.equal(r.foco.emitidas,r.emitidas);
            assert.equal(r.foco.voces,0); assert.equal(r.final.voces,0);
        });
        assert.deepEqual(errores,[]);
    } finally {
        if (browser) await browser.close();
        await new Promise(r => servidor.close(r));
    }
});
