// Motor y modelos reales. Los accesos de observación solo existen en la respuesta
// HTTP de esta prueba; no se distribuyen con el juego.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');
const raiz = path.resolve(__dirname, '../../CondorTactico/wwwroot');

test('jefes: diez encuentros físicos, tres modelos, contraataques, EMP y réplica autoritativa', {timeout:300000}, async () => {
    const errores = [];
    const servidor = http.createServer(async (req,res) => {
        try {
            const ruta = path.resolve(raiz,'.'+new URL(req.url,'http://local').pathname.replace(/\/$/,'/index.html'));
            if (!ruta.startsWith(raiz+path.sep)) {res.writeHead(403).end();return;}
            let body=await fs.readFile(ruta);
            if(ruta.endsWith(path.join('js','motor3d.js')))body=body.toString().replace('return {\n        inicializar,', `return {
                _jefes: {enemigos:()=>enemigos,proyectiles:()=>proyectiles,estado:()=>estadoJuego,jugador:()=>jugador,
                    dano:danarEnemigo,visual:actualizarVisualJefe,mundo:enviarMundoCooperativo,renderer:()=>renderer,
                    escena:()=>scene,camara:()=>camera},
                inicializar,`);
            res.setHeader('Content-Type',({'.js':'application/javascript','.html':'text/html','.css':'text/css','.glb':'model/gltf-binary','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'})[path.extname(ruta)]||'application/octet-stream');
            res.end(body);
        } catch(_){res.writeHead(404).end();}
    });
    await new Promise(r=>servidor.listen(0,'127.0.0.1',r));
    let navegador;
    try {
        navegador=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||chromium.executablePath(),args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
        async function pagina(){
            const p=await navegador.newPage({viewport:{width:1024,height:576}});
            p.on('pageerror',e=>errores.push(e.stack || e.message));p.on('console',m=>{if(m.type()==='error')errores.push(m.text());});
            p.on('response',r=>{if(r.status()>=400)errores.push(`${new URL(r.url()).pathname}:${r.status()}`);});
            await p.addInitScript(()=>{window.__CONDOR_DEBUG__=true;localStorage.setItem('condor_tactico_3d_estado',JSON.stringify({prologoCompletado:true,nombreConfirmado:true}));});
            await p.goto(`http://127.0.0.1:${servidor.address().port}`);
            await p.waitForFunction(()=>window.Motor3D&&document.getElementById('pantalla-carga').classList.contains('oculta'),null,{timeout:120000});
            await p.evaluate(()=>{InterfazJuego.cerrarModal();Motor3D.configurarPreferencias(0,true,false,{calidadGrafica:'baja',reducirMovimiento:true,reducirDestellos:true});});
            return p;
        }
        const host=await pagina();
        const encuentros=await host.evaluate(()=>{
            const a=Motor3D._jefes,t=Motor3D._pruebasPoderes,datos=[];
            for(let nivel=1;nivel<=10;nivel++){
                Motor3D.iniciarPartida3D({modalidad:'CampanaCasual',nivel,forzarJefe:true});t.invulnerable(300);
                const b=a.enemigos()[0],f=JefesCondor.familias[JefesCondor.encuentro(nivel).familia];
                for(let i=0;i<2400&&b.jefe.etapa!=='anticipacion';i++)t.avanzar(1/120,1/120);
                const aviso={etapa:b.jefe.etapa,restante:b.jefe.restante,balas:a.proyectiles().filter(p=>p.idJefe===b.id).length,marcas:b.visualesJefe?.mallas.length||0};
                const plan=JSON.stringify(b.jefe.plan);a.jugador().x=10;t.avanzar(.05,1/120);const fijada=plan===JSON.stringify(b.jefe.plan);
                for(let i=0;i<1200&&b.jefe.etapa!=='amenaza';i++)t.avanzar(1/120,1/120);
                const amenaza=b.jefe.etapa;
                const hp=b.vida;a.dano(b,100,{x:b.x+JefesCondor.debilidad(b.jefe).x});const blindaje=hp-b.vida;b.vida=hp;
                for(let i=0;i<1200&&b.jefe.etapa!=='contraataque';i++)t.avanzar(1/120,1/120);
                a.dano(b,100,{x:b.x+JefesCondor.debilidad(b.jefe).x});const critico=hp-b.vida;
                const modelos=[];let hostil=false;b.mesh.traverse(o=>{if(o.isMesh&&o.geometry){modelos.push(o.geometry.attributes.position.count);hostil ||= !!o.material?.name?.startsWith('Hostil_');}});
                datos.push({nivel,modelo:b.modeloId,nombre:b.nombre,aviso,fijada,amenaza,blindaje,critico,vertices:Math.max(...modelos),hostil,ancho:f.radioX});
                a.estado().pausado=true;
            }
            return datos;
        });
        assert.equal(new Set(encuentros.map(e=>e.modelo)).size,3);
        assert.equal(new Set(encuentros.map(e=>e.nombre)).size,10);
        for(const e of encuentros){
            assert.equal(e.aviso.etapa,'anticipacion');assert(e.aviso.restante>=1.2);assert.equal(e.aviso.balas,0);assert(e.aviso.marcas>0);
            assert(e.fijada);assert.equal(e.amenaza,'amenaza');assert.equal(e.blindaje,65);assert.equal(e.critico,190);assert(e.vertices>100&&e.hostil,'se usa el GLB hostil, no el sustituto procedural');
        }
        const limpieza=await host.evaluate(()=>{
            const a=Motor3D._jefes,t=Motor3D._pruebasPoderes;
            Motor3D.iniciarPartida3D({modalidad:'CampanaCasual',nivel:6,forzarJefe:true});t.invulnerable(60);
            const b=a.enemigos()[0];for(let i=0;i<2400&&b.jefe.etapa!=='amenaza';i++)t.avanzar(1/120,1/120);
            const antes=b.visualesJefe.mallas.length;
            const posicion=b.jefe.plan.minas[0];Object.assign(a.jugador(),{x:posicion.x,z:posicion.z,vx:0,vz:0});t.invulnerable(0);
            const vidaAntes=Motor3D.obtenerVidaJugador();t.avanzar(.02,1/120);const vidaDespues=Motor3D.obtenerVidaJugador();
            a.estado().tiempoEnemigosParalizados=4;t.avanzar(.02,1/120);
            const emp={etapa:b.jefe.etapa,marcas:b.visualesJefe?.mallas.length||0,balas:a.proyectiles().filter(p=>p.idJefe===b.id).length};
            Motor3D.activarModoHangar();return{antes,vidaAntes,vidaDespues,emp,limpio:b.visualesJefe===null};
        });
        assert(limpieza.antes>0);assert(limpieza.vidaDespues.vida+limpieza.vidaDespues.escudo<limpieza.vidaAntes.vida+limpieza.vidaAntes.escudo,'las minas activas tienen colisión real');
        assert.deepEqual(limpieza.emp,{etapa:'contraataque',marcas:0,balas:0});assert(limpieza.limpio);
        // La pérdida del contexto no deja ataques invisibles ejecutándose.
        const contexto=await host.evaluate(async()=>{
            const a=Motor3D._jefes,t=Motor3D._pruebasPoderes;
            Motor3D.iniciarPartida3D({modalidad:'CampanaCasual',nivel:4,forzarJefe:true});t.invulnerable(60);
            const b=a.enemigos()[0];for(let i=0;i<2400&&b.jefe.etapa!=='amenaza';i++)t.avanzar(1/120,1/120);
            a.estado().pausado=true;const gl=a.renderer().getContext(),ext=gl.getExtension('WEBGL_lose_context'),canvas=gl.canvas;
            if(!ext) return {soportado:false};
            await new Promise(r=>{canvas.addEventListener('webglcontextlost',r,{once:true});ext.loseContext();});
            const perdido={etapa:b.jefe.etapa,marcas:b.visualesJefe?.mallas.length||0};
            await new Promise(r=>setTimeout(r,80));
            await new Promise(r=>{canvas.addEventListener('webglcontextrestored',r,{once:true});ext.restoreContext();});
            return{soportado:true,perdido};
        });
        if(contexto.soportado)assert.deepEqual(contexto.perdido,{etapa:'transicion',marcas:0});
        const guest=await pagina();
        const prepararHost=await host.evaluate(()=>{
            const a=Motor3D._jefes,t=Motor3D._pruebasPoderes;window.enviados=[];InterfazJuego.enviarAccionRed=(accion,datos)=>enviados.push({accion,datos});
            Motor3D.iniciarPartida3D({modalidad:'Multijugador_Cooperativo',nivel:6,forzarJefe:true,multijugador:{esHost:true,nombreLocal:'Host',nombreHost:'Host',equipoLocal:1,pilotos:{Guest:{equipo:1}}}});t.invulnerable(60);
            Motor3D.sincronizarRed([{tipo:'STATE',id:'guest',piloto:'Guest',equipo:1,x:0,z:2,vida:100}]);
            const b=a.enemigos()[0],hp=b.vida;
            Motor3D.sincronizarRed([{tipo:'HIT',id:'guest',piloto:'Guest',objetivo:'E'+b.id,dano:100}]);
            const legado=hp-b.vida;b.vida=hp;
            for(let i=0;i<2400&&b.jefe.etapa!=='contraataque';i++)t.avanzar(1/120,1/120);
            a.estado().pausado=true;a.mundo(1);
            const mensajes=enviados.filter(p=>p.accion==='estadoCooperativoRed'&&JSON.parse(p.datos.contenido).kind==='mundo');
            const seq=Math.max(...mensajes.map(p=>JSON.parse(p.datos.contenido).seq));
            return {legado,paquetes:mensajes.filter(p=>JSON.parse(p.datos.contenido).seq===seq).map(p=>p.datos.contenido)};
        });
        assert.equal(prepararHost.legado,65,'el HIT heredado también respeta el blindaje');
        await guest.evaluate(()=>{
            window.enviados=[];InterfazJuego.enviarAccionRed=(accion,datos)=>enviados.push({accion,datos});
            Motor3D.iniciarPartida3D({modalidad:'Multijugador_Cooperativo',nivel:6,forzarJefe:true,multijugador:{esHost:false,nombreLocal:'Guest',nombreHost:'Host',equipoLocal:1,pilotos:{Host:{equipo:1}}}});
            Motor3D._jefes.estado().pausado=true;
        });
        assert.equal(await guest.evaluate(()=>Motor3D._jefes.enemigos().length),0);
        await guest.evaluate(paquetes=>paquetes.reverse().forEach(contenido=>Motor3D.sincronizarRed([{tipo:'COOP',id:'host',piloto:'Host',esHost:true,contenido}])),prepararHost.paquetes);
        const solicitud=await guest.evaluate(()=>{
            const a=Motor3D._jefes,b=a.enemigos()[0],hp=b.vida;a.dano(b,100,{x:b.x+JefesCondor.debilidad(b.jefe).x});
            return {jefe:b.esJefe,fase:a.estado().enFaseJefe,modelo:b.modeloId,ventana:b.jefe.etapa,hpSinCambiar:b.vida===hp,solicitud:enviados.find(m=>m.accion==='solicitudCooperativaRed')};
        });
        assert(solicitud.jefe&&solicitud.fase&&solicitud.hpSinCambiar);assert.equal(solicitud.ventana,'contraataque');assert.equal(solicitud.modelo,'NAVE_JEFE_ORBITAL');assert(solicitud.solicitud);
        const respuesta=await host.evaluate(solicitud=>{
            const b=Motor3D._jefes.enemigos()[0],hp=b.vida;
            Motor3D.sincronizarRed([{tipo:'COOPREQ',id:'guest',piloto:'Guest',contenido:solicitud.datos.contenido}]);
            return hp-b.vida;
        },solicitud.solicitud);
        assert.equal(respuesta,190,'el host aplica el multiplicador de su ventana actual');
        await guest.close();await host.close();assert.deepEqual(errores,[]);
    } finally {await navegador?.close();await new Promise(r=>servidor.close(r));}
});
