// Banco local del motor real. Los informes se escriben únicamente si se indica --salida.
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');
const raiz = path.resolve(__dirname, '../CondorTactico/wwwroot');

async function abrirBanco({ ancho=1920, alto=1080, perfil='competitivo', calidad='media', gpu='software', transformar=null, estadoInicial=null }={}) {
    const errores=[];
    const servidor=http.createServer(async(req,res)=>{
        try {
            const ruta=path.resolve(raiz,'.'+new URL(req.url,'http://local').pathname.replace(/\/$/,'/index.html'));
            if(!ruta.startsWith(raiz+path.sep)){res.writeHead(403).end();return;}
            let body=await fs.readFile(ruta);
            if(transformar) body=transformar(ruta,body);
            res.setHeader('Content-Type',({'.js':'application/javascript','.css':'text/css','.html':'text/html','.glb':'model/gltf-binary','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'})[path.extname(ruta)]||'application/octet-stream');
            res.end(body);
        }catch{res.writeHead(404).end();}
    });
    await new Promise(r=>servidor.listen(0,'127.0.0.1',r));
    let browser;
    const cerrar=async()=>{await browser?.close();await new Promise(r=>servidor.close(r));};
    try {
        browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||chromium.executablePath(),args:gpu==='auto'?['--no-sandbox']:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
        const page=await browser.newPage({viewport:{width:ancho,height:alto}});
        page.on('pageerror',e=>errores.push(e.message));
        page.on('console',e=>{if(e.type()==='error')errores.push(e.text());});
        page.on('response',r=>{if(r.status()>=400)errores.push(`${new URL(r.url()).pathname}: ${r.status()}`);});
        await page.addInitScript(({perfil,calidad,estadoInicial})=>{
            let semilla=5311;
            Math.random=()=>{semilla=(Math.imul(1664525,semilla)+1013904223)>>>0;return semilla/4294967296;};
            if(!localStorage.getItem('condor_tactico_3d_estado')) localStorage.setItem('condor_tactico_3d_estado',JSON.stringify(estadoInicial||{prologoCompletado:true,nombreConfirmado:true,
                config:{calidadGrafica:calidad,perfilVisual:perfil,mostrarRendimiento:true,volumenEfectos:0,volumenMusica:0,mapaTeclas:{disparar:['KeyJ']},sensibilidadMando:1.6}}));
        },{perfil,calidad,estadoInicial});
        await page.goto(`http://127.0.0.1:${servidor.address().port}`);
        await page.waitForFunction(()=>window.Motor3D?.diagnosticoRendimiento&&document.getElementById('pantalla-carga').classList.contains('oculta'),null,{timeout:120000});
        return {page,errores,cerrar};
    }catch(e){await cerrar();throw e;}
}

async function medir(opciones={}) {
    const segundos=opciones.segundos??15;
    const banco=await abrirBanco(opciones), informes=[];
    try {
        for(const escenario of [{id:'campana',modalidad:'TutorialInteractivo',nivel:1},{id:'arena-valle',modalidad:'Multijugador_Deathmatch',nivel:1},{id:'arena-orbita',modalidad:'Multijugador_Deathmatch',nivel:5}]){
            await banco.page.evaluate(escenario=>{
                InterfazJuego.lanzarPartida(escenario.modalidad,escenario.nivel,{modeloId:'NAVE_B2',colorSkin:0x23bbaa,
                    practicaAvion:true,entrenamiento:{objetivos:'estaticos',cantidad:3},
                    multijugador:{nombreLocal:'Banco local',pilotos:{},duracionSeg:600,rivalesIA:[],aliadosIA:[]}});
            },escenario);
            await banco.page.waitForTimeout(2000);
            await banco.page.evaluate(()=>Motor3D.reiniciarMedicionRendimiento());
            await banco.page.keyboard.down('KeyJ');
            await banco.page.waitForTimeout(segundos*1000);
            await banco.page.keyboard.up('KeyJ');
            await banco.page.evaluate(()=>new Promise(requestAnimationFrame));
            informes.push({escenario:escenario.id,...await banco.page.evaluate(()=>Motor3D.diagnosticoRendimiento())});
            await banco.page.evaluate(()=>Motor3D.activarModoHangar());
        }
        if(banco.errores.length)throw new Error(banco.errores.join('\n'));
        const entorno=await banco.page.evaluate(()=>{
            const gl=document.getElementById('lienzo-3d').getContext('webgl2'),ext=gl&&gl.getExtension('WEBGL_debug_renderer_info');
            return {navegador:navigator.userAgent,gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):null};
        });
        return {banco:'Chromium headless; verificar el renderizador indicado en entorno. No mide la ventana nativa WinForms/WebView2.',gpuSolicitada:opciones.gpu||'software',semilla:5311,segundosPorEscenario:segundos,entorno,informes};
    }finally{await banco.cerrar();}
}

if(require.main===module){
    (async()=>{
        const argumentos=Object.fromEntries(process.argv.slice(2).map(a=>a.replace(/^--/,'').split(/=(.*)/s).slice(0,2)));
        const segundos=Number(argumentos.segundos??15);
        if(!Number.isFinite(segundos)||segundos<3||segundos>120)throw new Error('--segundos debe estar entre 3 y 120.');
        const perfil=argumentos.perfil??'competitivo',calidad=argumentos.calidad??'media';
        const gpu=argumentos.gpu??'software';
        if(!['software','auto'].includes(gpu))throw new Error('--gpu admite software o auto.');
        if(!['cinematico','competitivo'].includes(perfil)||!['baja','media','alta','ultra'].includes(calidad))throw new Error('Perfil o calidad no válidos.');
        const informe=await medir({segundos,perfil,calidad,gpu});
        if(argumentos.salida)await fs.writeFile(path.resolve(argumentos.salida),JSON.stringify(informe,null,2)+'\n',{flag:'wx'});
        for(const d of informe.informes)console.log(`${d.escenario}: ${d.medicion.fps} FPS; P95 ${d.medicion.fotograma.p95Ms} ms; ${d.medicion.llamadas} llamadas; ${d.medicion.fotograma.muestras} muestras`);
        console.log(informe.banco);
    })().catch(e=>{console.error(e.message);process.exitCode=1;});
}
module.exports={abrirBanco,medir};
