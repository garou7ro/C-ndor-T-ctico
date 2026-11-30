// Banco visual local para REA. Antes/después conserva cámara, semilla y resolución;
// no altera el ejecutable ni perfiles reales. Ctrl+C cierra el servidor.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const raiz=path.resolve(__dirname,'../CondorTactico/wwwroot'),base=new Map();
const menu=process.argv.includes('--menu');
function inventariar(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(e.isDirectory())inventariar(p);else base.set(path.relative(raiz,p).replaceAll('\\','/'),fs.readFileSync(p));}}
inventariar(raiz);
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const fixture=`<script>
window.__CONDOR_DEBUG__=true;window.__auditoriaVisualCongelada=false;
Math.random=(()=>{let n=5322;return()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);})();
localStorage.setItem('condor_tactico_3d_estado',JSON.stringify({prologoCompletado:true,nombreConfirmado:true,config:{calidadGrafica:'media',perfilVisual:'cinematico',volumenEfectos:0,volumenMusica:0,reducirMovimiento:true,reducirDestellos:true,mostrarRendimiento:false}}));
window.addEventListener('load',()=>{const b=document.createElement('button');b.id='auditar-escena';b.textContent='Preparar escena comparable';b.disabled=true;b.style='position:fixed;z-index:99999;top:8px;left:40%;padding:12px';document.body.append(b);
 const t=setInterval(()=>{if(window.Motor3D?._auditoriaVisual&&document.getElementById('pantalla-carga').classList.contains('oculta')){b.disabled=false;clearInterval(t);}},50);
 b.onclick=()=>{${menu?"b.remove();document.body.dataset.visualReady='true';":"window.__rarezasForzadas={fenomeno:null,condor:false};InterfazJuego.lanzarPartida('CampanaIntercepcion',2,{modeloId:'NAVE_F35',colorSkin:0x7c8690});window.__auditoriaVisualCongelada=true;Arena3D._auditoriaVisual();Motor3D._auditoriaVisual();document.getElementById('hud-intro-mision').classList.add('oculta');b.remove();document.body.dataset.visualReady='true';"}};
});</script>`;
function transformar(nombre,bytes){let s=bytes.toString().replaceAll('\r\n','\n');
 if(nombre==='index.html')s=s.replace('<head>','<head>'+fixture);
 if(nombre==='js/motor3d.js')s=s.replace('requestAnimationFrame(bucleRenderizado);','requestAnimationFrame(bucleRenderizado);if(window.__auditoriaVisualCongelada)return;').replace('    return {\n        inicializar,',`    return {
        _auditoriaVisual:()=>{renderer.setPixelRatio(1);renderer.setSize(1280,720);camera.position.set(0,708.5,680);camera.up.set(0,1,0);camera.fov=64;camera.lookAt(0,704,590);camera.updateProjectionMatrix();camera.updateMatrixWorld();Arena3D.actualizar(0,0,0);if(cinematica)cinematica.renderizar(scene,camera,{modo:'ARENA',nivel:2});else renderer.render(scene,camera);},
        inicializar,`);
 if(nombre==='js/arena3d.js')s=s.replace('    return {\n        iniciar,',`    return {
        _auditoriaVisual:()=>{yo.pos.set(0,700,650);yo.quat.identity();yo.mesh.position.copy(yo.pos);yo.mesh.quaternion.copy(yo.quat);V.camPos.set(0,708.5,680);V.camUp.set(0,1,0);tiempoPartida=0;tiempoRestante=420;mundo.visual.tiempo.value=0;},
        iniciar,`);
 return Buffer.from(s);
}
const servidor=http.createServer((req,res)=>{try{
 const url=new URL(req.url,'http://local');if(url.pathname==='/identidad'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({base:[...base].map(([p,b])=>({ruta:p,sha256:sha(b)})),escena:{camara:[0,708.5,680],avion:[0,700,650],resolucion:[1280,720],calidad:'media',semilla:5322}}));return;}
 const partes=url.pathname.split('/').filter(Boolean),version=partes.shift();if(!['antes','despues'].includes(version)){res.writeHead(404).end();return;}
 const nombre=partes.join('/')||'index.html',p=path.resolve(raiz,nombre);if(!p.startsWith(raiz+path.sep)){res.writeHead(403).end();return;}
 const bytes=version==='antes'&&base.has(nombre)?base.get(nombre):fs.readFileSync(p);
 res.setHeader('Content-Type',({'.js':'application/javascript','.css':'text/css','.html':'text/html','.glb':'model/gltf-binary','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'})[path.extname(nombre)]||'application/octet-stream');
 res.end(/\.(js|html)$/.test(nombre)?transformar(nombre,bytes):bytes);
 }catch(e){res.writeHead(404).end();}});
servidor.listen(9430,'127.0.0.1',()=>console.log('REA: http://127.0.0.1:9430/antes/ y /despues/ · comparación fija, no benchmark de FPS'));
