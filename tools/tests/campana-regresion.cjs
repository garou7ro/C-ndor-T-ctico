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
                    renderer:()=>renderer, dano:danarEnemigo, mundo:enviarMundoCooperativo, suministro:generarSuministro3D, finalizar:finalizarMision, bala:crearProyectilEnemigo3D, objetivo:()=>objetivoMision, actualizarObjetivo:actualizarObjetivoMision, fisica:avanzarFisicaClasica, danoEnemigo:danarEnemigo, espectador:entrarModoEspectador, iniciarRescate:iniciarCanalRescate, jefe:desplegarJefeFinal3D },
                inicializar,`);
            res.setHeader('Content-Type', ({'.js':'application/javascript','.html':'text/html','.css':'text/css','.glb':'model/gltf-binary','.woff2':'font/woff2','.png':'image/png'})[ext] || 'application/octet-stream');
            res.end(body);
        } catch (_) { res.writeHead(404).end(); }
    });
    await new Promise(r => servidor.listen(0, '127.0.0.1', r));
    let browser;
    try {
        browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || chromium.executablePath(), args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
        const page = await browser.newPage({viewport:{width:1024,height:576}});
        await page.addInitScript(() => { window.__CONDOR_DEBUG__ = true; localStorage.setItem('condor_tactico_3d_estado', JSON.stringify({prologoCompletado:true,nombreConfirmado:true})); });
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
        const memoria=await page.evaluate(async()=>{
            Motor3D.iniciarPartida3D({modalidad:'CampanaCasual',nivel:1});
            const a=Motor3D._audit, muestras=[];
            // Medir el ciclo de vida del poder sin que las oleadas creen nuevas
            // geometrías entre muestras cuando el render por software tarda más.
            a.estado().pausado=true;
            for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);
            for(let i=0;i<5;i++){
                a.singular(1);await new Promise(requestAnimationFrame);
                a.actualizarPoderes(5,i*6);await new Promise(requestAnimationFrame);
                muestras.push(a.renderer().info.memory.geometries);
            }
            return muestras;
        });
        assert(Math.max(...memoria)-Math.min(...memoria)<=1,`geometrías estables después de expirar: ${memoria}`);
        const experiencia=await page.evaluate(()=>{
            const a=Motor3D._audit,t=Motor3D._pruebasPoderes;
            const aviones=['NAVE_CONDOR_X','NAVE_F35','NAVE_F22','NAVE_B2','NAVE_HALCON','NAVE_VIBORA','NAVE_TITAN','NAVE_VALKIRIA'];
            const entrenamiento=aviones.map(modeloId=>{
                Motor3D.iniciarPartida3D({modalidad:'BatallaLibre',nivel:1,modeloId,practicaAvion:true,entrenamiento:{objetivos:'estaticos',cantidad:4}});
                const antes=a.enemigos().map(e=>[e.x,e.z]);t.avanzar(.2);
                return {nave:Motor3D.obtenerAvionLocal().nave,cantidad:a.enemigos().length,estaticos:JSON.stringify(antes)===JSON.stringify(a.enemigos().map(e=>[e.x,e.z]))};
            });
            Motor3D.iniciarPartida3D({modalidad:'BatallaLibre',nivel:1,practicaAvion:true,entrenamiento:{objetivos:'moviles',cantidad:2}});
            const x0=a.enemigos()[0].x;t.avanzar(.3);const moviles=a.enemigos()[0].x!==x0;
            const misiones=[];
            for(const nivel of [1,2,3,4,5,7]){
                Motor3D.iniciarPartida3D({modalidad:'CampanaCasual',nivel});
                const m=a.objetivo();
                if(m.tipo==='rescate')m.balizas.forEach(b=>{Object.assign(a.jugador(),{x:b.x,z:b.z,vx:0,vz:0});t.avanzar(.02);});
                else if(m.tipo==='escolta'||m.tipo==='supervivencia'){m.reloj=m.total-.01;t.avanzar(.03);}
                else if(m.tipo==='interceptacion'||m.tipo==='asalto'){a.enemigos().forEach(e=>e.vida=0);t.avanzar(.05);}
                else if(m.tipo==='as'){a.estado().refuerzosPendientes=0;a.enemigos().forEach(e=>e.vida=0);a.jefe();a.enemigos().forEach(e=>e.vida=0);t.avanzar(.05);}
                misiones.push({tipo:m.tipo,completo:m.completo});
            }
            Motor3D.iniciarPartida3D({modalidad:'CampanaCasual',nivel:3});a.objetivo().reloj=30;a.enemigos()[0].tiempoObjetivo=30;t.avanzar(.02);const falloIntercepcion=a.estado().terminado;
            Motor3D.iniciarPartida3D({modalidad:'CampanaCasual',nivel:1});a.objetivo().integridad=0;t.avanzar(.02);const falloEscolta=a.estado().terminado;
            Motor3D.iniciarPartida3D({modalidad:'CampanaCasual',nivel:1,forzarJefe:true});const jefe=a.enemigos()[0];t.invulnerable(60);for(let i=0;i<1200&&jefe.jefe.etapa!=='contraataque';i++)t.avanzar(1/120,1/120);const hp=jefe.vida;const punto=JefesCondor.debilidad(jefe.jefe);a.danoEnemigo(jefe,100,{x:jefe.x+punto.x,z:jefe.z});const debil=hp-jefe.vida;jefe.vida=hp;a.danoEnemigo(jefe,100,{x:jefe.x+5,z:jefe.z});const blindaje=hp-jefe.vida;
            const posiciones=[30,60,144].map(fps=>{Motor3D.iniciarPartida3D({modalidad:'BatallaLibre',nivel:1,practicaAvion:true,entrenamiento:{objetivos:'estaticos',cantidad:1}});a.teclas.KeyD=true;for(let i=0;i<fps/2;i++)a.fisica(1/fps);a.teclas.KeyD=false;return a.jugador().x;});
            const ultimo=InterfazJuego.alTerminarPartida;let resultado;
            InterfazJuego.alTerminarPartida=r=>{resultado=r;};
            Motor3D.iniciarPartida3D({modalidad:'TutorialInteractivo',nivel:1,prologo:true});a.estado().tiempoMision=119.99;t.avanzar(.03);const prologo={cerrado:a.estado().terminado,marcado:resultado.prologo};
            InterfazJuego.alTerminarPartida=ultimo;
            return {entrenamiento,moviles,misiones,falloIntercepcion,falloEscolta,debil,blindaje,posiciones,prologo};
        });
        assert(experiencia.entrenamiento.every(e=>e.cantidad===4&&e.estaticos),'los ocho aviones admiten blancos estáticos reales');
        assert.equal(experiencia.moviles,true);
        assert.equal(new Set(experiencia.misiones.map(m=>m.tipo)).size,6);
        assert(experiencia.misiones.every(m=>m.completo),'seis objetivos tienen recorrido de éxito');
        assert(experiencia.falloIntercepcion&&experiencia.falloEscolta,'escape y destrucción del transporte tienen condición de fracaso');
        assert(experiencia.debil>experiencia.blindaje*2,'la zona débil cambia realmente el daño');
        assert(Math.max(...experiencia.posiciones)-Math.min(...experiencia.posiciones)<1e-6,`vuelo estable a30/60/144Hz: ${experiencia.posiciones}`);
        assert.deepEqual(experiencia.prologo,{cerrado:true,marcado:true});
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
        // Perfiles distintos deben compartir el mismo mundo. El anfitrión usa
        // render directo para no competir con la compilación GPU del invitado
        // cuando CI ejecuta ambas ventanas en un renderizador por software.
        await page.evaluate(()=>Motor3D.configurarPreferencias(0,true,false,{calidadGrafica:'baja',intensidadCinematica:0}));
        const invitado = await browser.newPage({viewport:{width:1024,height:576}});
        invitado.on('pageerror',e=>errores.push(e.message));
        await invitado.addInitScript(()=>{window.__CONDOR_DEBUG__=true;localStorage.setItem('condor_tactico_3d_estado',JSON.stringify({prologoCompletado:true,nombreConfirmado:true}));});
        await invitado.goto(`http://127.0.0.1:${servidor.address().port}`);
        try {
            await invitado.waitForFunction(()=>window.Motor3D && !document.getElementById('capa-menu-principal').classList.contains('oculta'),null,{timeout:90000});
        } catch(error) {
            error.message += '\nDiagnóstico del invitado: ' + JSON.stringify(await invitado.evaluate(()=>({
                carga:document.querySelector('#pantalla-carga')?.className, etapa:document.querySelector('#texto-carga')?.textContent,
                menu:document.querySelector('#capa-menu-principal')?.className, modo:window.Motor3D?.modoEscena(), visual:window.Motor3D?.diagnosticoVisual()
            }))) + '\nErrores de página: ' + JSON.stringify(errores);
            throw error;
        }
        const rescateYTabla=await page.evaluate(()=>{
            const a=Motor3D._audit,t=Motor3D._pruebasPoderes;
            window._sent=[];InterfazJuego.enviarAccionRed=(accion,datos)=>window._sent.push({accion,datos});
            const mp={esHost:true,nombreLocal:'Host',nombreHost:'Host',equipoLocal:1,pilotos:{Guest:{equipo:1}}};
            Motor3D.iniciarPartida3D({modalidad:'Multijugador_Cooperativo',nivel:1,multijugador:mp});
            Motor3D.sincronizarRed([{tipo:'STATE',id:'guest',piloto:'Guest',equipo:1,x:0,z:0,vida:100},{tipo:'DOWN',id:'guest',piloto:'Guest',objetivo:'Rival',equipo:1}]);
            Motor3D.solicitarRescateCompanero();t.avanzar(3.05);
            const rescatado=Motor3D.diagnosticoRed().remotos.length===1&&window._sent.some(m=>m.accion==='recuperarCompaneroRed');
            const numero=window._sent.filter(m=>m.accion==='recuperarCompaneroRed').length;
            Motor3D.sincronizarRed([{tipo:'DOWN',id:'guest',piloto:'Guest',equipo:1}]);Motor3D.solicitarRescateCompanero();t.avanzar(3.05);
            const cargaUnica=numero===1&&window._sent.filter(m=>m.accion==='recuperarCompaneroRed').length===1;
            const original=InterfazJuego.alTerminarPartida;let resultado;
            InterfazJuego.alTerminarPartida=r=>resultado=r;
            const cfg={modalidad:'Multijugador_1v1',nivel:1,modeloId:'NAVE_CONDOR_X',vidaMax:9999,escudoMax:9999,velocidad:999,cadenciaFactor:99,multijugador:{...mp,pilotos:{Guest:{equipo:2}}}};
            Motor3D.iniciarPartida3D(cfg);const normalizado=Motor3D.obtenerVidaJugador();
            Motor3D.sincronizarRed([{tipo:'STATE',id:'guest',piloto:'Guest',equipo:2,x:0,z:0,vida:100},{tipo:'DOWN',id:'guest',piloto:'Guest',objetivo:'Host',equipo:2},{tipo:'DOWN',id:'guest',piloto:'Guest',objetivo:'Host',equipo:2}]);t.avanzar(.02);
            const tablaVictoria=resultado.tabla;
            Motor3D.iniciarPartida3D(cfg);t.invulnerable(0);
            Motor3D.sincronizarRed([{tipo:'HIT',id:'guest',piloto:'Guest',objetivo:InterfazJuego.obtenerNombrePiloto(),dano:100000}]);
            const tablaDerrota=resultado.tabla;
            InterfazJuego.alTerminarPartida=original;
            return {rescatado,cargaUnica,normalizado,tablaVictoria,tablaDerrota};
        });
        assert(rescateYTabla.rescatado&&rescateYTabla.cargaUnica,'rescate canalizado real con una carga por equipo');
        assert.deepEqual(rescateYTabla.normalizado,{vida:264,escudo:100},'las compras no alteran la base competitiva del Cóndor');
        const ganador=rescateYTabla.tablaVictoria.find(p=>p.nombre==='Host');
        const caido=rescateYTabla.tablaVictoria.find(p=>p.nombre==='Guest');
        assert.deepEqual([ganador.derribos,ganador.muertes,caido.derribos,caido.muertes],[1,0,0,1],'DOWN duplicado cuenta una sola vez');
        assert.deepEqual(rescateYTabla.tablaDerrota.map(p=>[p.nombre,p.derribos,p.muertes]).sort(),[['Guest',1,0],['Host',0,1]],'la caída local publica la tabla simétrica');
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
