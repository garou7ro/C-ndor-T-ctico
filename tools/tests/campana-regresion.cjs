// Regresiones del motor real en Chromium. La observación se inyecta solo al servir
// el JavaScript de esta prueba; no añade comandos de depuración a la distribución.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');
const raiz = path.resolve(__dirname, '../../CondorTactico/wwwroot');

test('campaña: tutorial, checkpoint, meteoros, memoria y autoridad cooperativa', {timeout:180000}, async () => {
    const servidor = http.createServer(async (req, res) => {
        try {
            const ruta = path.resolve(raiz, '.' + new URL(req.url, 'http://local').pathname.replace(/\/$/, '/index.html'));
            if (!ruta.startsWith(raiz + path.sep)) { res.writeHead(403).end(); return; }
            let body = await fs.readFile(ruta);
            const ext = path.extname(ruta);
            if (ruta.endsWith(path.join('js', 'motor3d.js'))) body = body.toString().replace('return {\n        inicializar,', `return {
                _audit: { estado:()=>estadoJuego, enemigos:()=>enemigos, meteoros:()=>meteoros3D,
                    jugador:()=>jugador, teclas, disparar:dispararJugador3D, lanza:lanzaPlasmaClasica,
                    singular:singularidadClasica, actualizarPoderes:actualizarPoderesClasicos,
                    renderer:()=>renderer, dano:danarEnemigo, mundo:enviarMundoCooperativo, suministro:generarSuministro3D, finalizar:finalizarMision, bala:crearProyectilEnemigo3D },
                inicializar,`);
            res.setHeader('Content-Type', ({'.js':'application/javascript','.html':'text/html','.css':'text/css','.glb':'model/gltf-binary','.woff2':'font/woff2','.png':'image/png'})[ext] || 'application/octet-stream');
            res.end(body);
        } catch (_) { res.writeHead(404).end(); }
    });
    await new Promise(r => servidor.listen(0, '127.0.0.1', r));
    let browser;
    try {
        browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || chromium.executablePath(), args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
        const page = await browser.newPage();
        await page.addInitScript(() => { window.__CONDOR_DEBUG__ = true; });
        const errores=[];page.on('pageerror',e=>errores.push(e.message));
        await page.goto(`http://127.0.0.1:${servidor.address().port}`);
        await page.waitForFunction(() => window.Motor3D && !document.getElementById('capa-menu-principal').classList.contains('oculta'), null, {timeout:90000});
        const tutorial = await page.evaluate(() => {
            InterfazJuego.cerrarModal();
            Motor3D.iniciarPartida3D({modalidad:'TutorialInteractivo',nivel:1});
            const a=Motor3D._audit, t=Motor3D._pruebasPoderes;
            const inicial=t.estado().suministros;
            a.teclas.KeyD=true; t.avanzar(1.7); a.teclas.KeyD=false;
            for(let i=0;i<5;i++){t.avanzar(.2);a.disparar();}
            const paso3={paso:a.estado().pasoTutorial,suministros:t.estado().suministros};
            Object.assign(a.jugador(),{x:6,z:-3,vx:0,vz:0}); t.avanzar(.02);
            const paso4=a.estado().pasoTutorial;
            Motor3D.activarSuperpoderJugador();
            const paso5=a.estado().pasoTutorial;
            return {inicial,paso3,paso4,paso5};
        });
        assert.deepEqual(tutorial,{inicial:[],paso3:{paso:3,suministros:['energia']},paso4:4,paso5:5});
        const jefe=await page.evaluate(()=>{InterfazJuego.despegueRapido();Motor3D._audit.estado().checkpointJefe=true;Motor3D.reintentarMision(true);return Motor3D._audit.estado().enFaseJefe;});
        assert.equal(jefe,true,'el checkpoint despliega el jefe, sin oleadas previas');
        const meteoro=await page.evaluate(()=>{Motor3D.iniciarPartida3D({modalidad:'CampanaCasual',nivel:1});const a=Motor3D._audit;Motor3D.desplegarMeteoro3D(0,-15);const m=a.meteoros().at(-1);m.vida=1;a.lanza(1);return {presente:a.meteoros().includes(m),enEscena:!!m.mesh.parent};});
        assert.deepEqual(meteoro,{presente:false,enEscena:false});
        const memoria=await page.evaluate(async()=>{Motor3D.iniciarPartida3D({modalidad:'CampanaCasual',nivel:1});const a=Motor3D._audit, muestras=[];for(let i=0;i<5;i++){a.singular(1);await new Promise(r=>requestAnimationFrame(r));a.actualizarPoderes(5,i*6);await new Promise(r=>requestAnimationFrame(r));muestras.push(a.renderer().info.memory.geometries);}return muestras;});
        assert(Math.max(...memoria)-Math.min(...memoria)<=1,`geometrías estables después de expirar: ${memoria}`);
        const coop=await page.evaluate(()=>{
            const mensajes=[];InterfazJuego.enviarAccionRed=(accion,datos)=>mensajes.push({accion,datos});
            const cfg={modalidad:'Multijugador_Cooperativo',nivel:1,multijugador:{esHost:true,nombreLocal:'Host',nombreHost:'Host',equipoLocal:1,pilotos:{Guest:{equipo:1}}}};
            Motor3D.iniciarPartida3D(cfg);const a=Motor3D._audit;
            Motor3D.sincronizarRed([{tipo:'STATE',id:'guest-id',piloto:'Guest',equipo:1,x:0,z:0,vida:100}]);
            a.estado().temporizadorRefuerzos=0;Motor3D._pruebasPoderes.avanzar(.02);
            const ids=a.enemigos().map(e=>e.id);
            const primero=a.enemigos()[0];const vida=primero.vida;
            Motor3D.sincronizarRed([{tipo:'HIT',id:'guest-id',piloto:'Guest',objetivo:'E'+primero.id,dano:10}]);
            const danoHost=vida-primero.vida;
            Motor3D.sincronizarRed([{tipo:'COOPREQ',id:'guest-id',piloto:'Guest',contenido:JSON.stringify({accion:'poder',id:'PODER_EMP'})}]);
            const empHost=a.estado().tiempoEnemigosParalizados;
            a.mundo(1);const snapshots=mensajes.filter(m=>m.accion==='estadoCooperativoRed'&&JSON.parse(m.datos.contenido).kind==='mundo');
            const seq=Math.max(...snapshots.map(m=>JSON.parse(m.datos.contenido).seq));
            const ultima=snapshots.filter(m=>JSON.parse(m.datos.contenido).seq===seq).reverse();
            cfg.multijugador.esHost=false;cfg.multijugador.nombreLocal='Guest';
            Motor3D.iniciarPartida3D(cfg);const antes=a.enemigos().length;
            ultima.forEach(m=>Motor3D.sincronizarRed([{tipo:'COOP',id:'host-id',piloto:'Host',esHost:true,contenido:m.datos.contenido}]));
            const empCliente=a.estado().tiempoEnemigosParalizados;
            const replica=a.enemigos().map(e=>({id:e.id,x:e.x,z:e.z,vida:e.vida}));
            const hp=a.enemigos()[0].vida;a.dano(a.enemigos()[0],10);
            const soloSolicitud=a.enemigos()[0].vida===hp&&mensajes.some(m=>m.accion==='impactoRed');
            Motor3D._pruebasPoderes.avanzar(.4);
            const despues=a.enemigos().map(e=>({id:e.id,x:e.x,z:e.z,vida:e.vida}));
            return {ids,danoHost,empHost,empCliente,antes,replica,despues,soloSolicitud};
        });
        assert.deepEqual(coop.ids,[1,2,3,4,5]);
        assert.equal(coop.danoHost,10);
        assert.equal(coop.empHost,4);
        assert.equal(coop.empCliente,4);
        assert.equal(coop.antes,0,'el invitado espera el mundo autoritativo');
        assert.deepEqual(coop.replica,coop.despues,'el invitado no vuelve a simular la IA');
        assert.equal(coop.soloSolicitud,true,'el invitado no modifica salud autoritativa');
        // Dos contextos del motor real, unidos por el contrato del puente nativo.
        const invitado = await browser.newPage();
        invitado.on('pageerror',e=>errores.push(e.message));
        await invitado.addInitScript(()=>{window.__CONDOR_DEBUG__=true;});
        await invitado.goto(`http://127.0.0.1:${servidor.address().port}`);
        await invitado.waitForFunction(()=>window.Motor3D && !document.getElementById('capa-menu-principal').classList.contains('oculta'),null,{timeout:90000});
        const paquetes=await page.evaluate(()=>{
            window._sent=[];InterfazJuego.enviarAccionRed=(accion,datos)=>window._sent.push({accion,datos});
            Motor3D.iniciarPartida3D({modalidad:'Multijugador_Cooperativo',nivel:1,multijugador:{rondaId:'ronda-test',esHost:true,nombreLocal:'Host',nombreHost:'Host',equipoLocal:1,pilotos:{Guest:{equipo:1}}}});
            const a=Motor3D._audit;a.estado().pausado=true;
            Motor3D.sincronizarRed([{tipo:'STATE',id:'guest',piloto:'Guest',equipo:1,x:0,z:0,vida:100}]);
            a.suministro(0,0,'monedas',0,0);
            for(let i=0;i<80;i++) a.bala(24,-40,0,1,1,'laser');
            a.mundo(1);
            const todos=window._sent.filter(m=>m.accion==='estadoCooperativoRed'&&JSON.parse(m.datos.contenido).kind==='mundo');
            const seq=Math.max(...todos.map(m=>JSON.parse(m.datos.contenido).seq));
            return todos.filter(m=>JSON.parse(m.datos.contenido).seq===seq).map(m=>m.datos.contenido).reverse();
        });
        assert(paquetes.length>1,'la prueba ejercita fragmentación real');
        await invitado.evaluate(()=>{
            InterfazJuego.cerrarModal();window._sent=[];InterfazJuego.enviarAccionRed=(accion,datos)=>window._sent.push({accion,datos});
            Motor3D.iniciarPartida3D({modalidad:'Multijugador_Cooperativo',nivel:1,multijugador:{rondaId:'ronda-test',esHost:false,nombreLocal:'Guest',nombreHost:'Host',equipoLocal:1,pilotos:{Host:{equipo:1}}}});
            Motor3D._audit.estado().pausado=true;
        });
        const aplicar=(pagina,contenidos)=>pagina.evaluate(datos=>datos.forEach(contenido=>Motor3D.sincronizarRed([{tipo:'COOP',esHost:true,id:'host',piloto:'Host',contenido}])),contenidos);
        await aplicar(invitado,paquetes.slice(0,-1));
        assert.equal(await invitado.evaluate(()=>Motor3D._audit.enemigos().length),0,'un fragmento parcial no cambia el mundo');
        await aplicar(invitado,paquetes.slice(-1));
        const request=await invitado.evaluate(()=>{
            const a=Motor3D._audit;a.dano(a.enemigos()[0],10);
            Object.assign(a.jugador(),{x:0,z:0,vx:0,vz:0});a.estado().pausado=false;Motor3D._pruebasPoderes.avanzar(.02);a.estado().pausado=true;
            return window._sent;
        });
        const hit=request.find(m=>m.accion==='impactoRed');
        const recoger=request.find(m=>m.accion==='solicitudCooperativaRed'&&JSON.parse(m.datos.contenido).accion==='recoger');
        assert(hit&&recoger,'el invitado solicita daño y recogida al anfitrión');
        const finales=await page.evaluate(({hit,recoger})=>{
            const a=Motor3D._audit;const vida=a.enemigos()[0].vida;
            Motor3D.sincronizarRed([{tipo:'HIT',id:'guest',piloto:'Guest',objetivo:hit.datos.objetivo,dano:hit.datos.dano},{tipo:'COOPREQ',id:'guest',piloto:'Guest',contenido:recoger.datos.contenido}]);
            const diferencia=vida-a.enemigos()[0].vida;
            a.finalizar(true);
            return {diferencia,eventos:window._sent.filter(m=>m.accion==='estadoCooperativoRed'&&JSON.parse(m.datos.contenido).kind!=='mundo').map(m=>m.datos)};
        },{hit,recoger});
        assert.equal(finales.diferencia,10);
        const fin=finales.eventos.find(m=>JSON.parse(m.contenido).kind==='fin');
        const premio=finales.eventos.find(m=>JSON.parse(m.contenido).kind==='suministro');
        assert(fin&&premio&&fin.fiable&&premio.fiable,'final y premios son controles fiables');
        await aplicar(invitado,[fin.contenido,premio.contenido]);
        assert.deepEqual(await invitado.evaluate(()=>({monedas:Motor3D._audit.estado().monedasPartida,terminado:Motor3D._audit.estado().terminado})),{monedas:50,terminado:true},'fin antes del premio conserva una sola recompensa');
        await invitado.close();
        assert.deepEqual(errores,[],'sin errores JavaScript durante las regresiones');
    } finally {
        await browser?.close();
        await new Promise(r=>servidor.close(r));
    }
});
