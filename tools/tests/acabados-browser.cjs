// Render aislado de los GLB reales: detecta marcas fuera de la superficie y fugas de atlas.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const http=require('node:http');
const path=require('node:path');
const {chromium}=require('playwright');
const raiz=path.resolve(__dirname,'../../CondorTactico/wwwroot');
const html=`<!doctype html><html><meta charset="utf-8"><style>body{margin:0;background:#07111d}canvas{display:block}</style><canvas></canvas>
<script src="/lib/three.min.js"></script><script src="/lib/GLTFLoader.js"></script><script src="/js/flota.js"></script><script src="/js/acabados.js"></script><script>
const renderer=new THREE.WebGLRenderer({canvas:document.querySelector('canvas'),antialias:true,preserveDrawingBuffer:true});
renderer.setSize(640,640);renderer.outputEncoding=THREE.sRGBEncoding;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.3;
const scene=new THREE.Scene();scene.background=new THREE.Color(0x07111d);
scene.add(new THREE.HemisphereLight(0xd7eeff,0x283a54,1.5));
for(const [x,y,z,power] of [[-6,9,-5,2.5],[5,8,7,1.7]]){const l=new THREE.DirectionalLight(0xffffff,power);l.position.set(x,y,z);scene.add(l);}
const camera=new THREE.OrthographicCamera(-6.7,6.7,6.7,-6.7,.1,100);camera.position.set(0,20,0);camera.up.set(0,0,-1);camera.lookAt(0,0,0);
const loader=new THREE.GLTFLoader(),modelos=new Map();let actual=null,acabado=null;
window.preparar=async function(id){
 if(acabado){acabado.liberar();acabado=null;}if(actual){scene.remove(actual);actual.traverse(n=>{if(n.isMesh)for(const m of Array.isArray(n.material)?n.material:[n.material])m.dispose();});}
 if(!modelos.has(id)){const ficha=FlotaCondor.obtener(id);modelos.set(id,(await loader.loadAsync('/'+ficha.modelo)).scene);}
 actual=modelos.get(id).clone(true);actual.traverse(n=>{if(!n.isMesh)return;n.material=(Array.isArray(n.material)?n.material:[n.material]).map(o=>{const m=o.clone();if(/^(Casco_|Trim_)/.test(m.name)){m.color.setHex(0x23bbaa);if(m.name.startsWith('Trim_'))m.color.lerp(new THREE.Color(0xffffff),.32);}return m;});if(n.material.length===1)n.material=n.material[0];});
 scene.add(actual);window.modelo=id;
};
function render(){renderer.render(scene,camera);const gl=renderer.getContext(),pix=new Uint8Array(640*640*4);gl.readPixels(0,0,640,640,gl.RGBA,gl.UNSIGNED_BYTE,pix);return pix;}
function diferencia(a,b){let n=0;for(let i=0;i<a.length;i+=4)if(Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))>12)n++;return n;}
window.aplicar=function(datos){if(acabado)acabado.liberar();acabado=AcabadosCondor.aplicar(THREE,actual,modelo,0x23bbaa,datos);return render();};
window.probar=function(){const base=aplicar({}),texturaBase=renderer.info.memory.textures;
 const texto=diferencia(base,aplicar({texto:'KUNTUR 07'}));
 const sticker=diferencia(base,aplicar({sticker:'STICKER_CONDOR'}));
 const patron=diferencia(base,aplicar({esquema:'ESQUEMA_VECTOR'}));
 aplicar({esquema:'ESQUEMA_VECTOR',sticker:'STICKER_CONDOR',texto:'KUNTUR 07'});
 return{texto,sticker,patron,texturaBase,texturas:renderer.info.memory.textures,cache:AcabadosCondor.metricas(THREE),error:renderer.getContext().getError()};};
window.repetirEdicion=function(){const limite=renderer.info.memory.textures;for(let i=0;i<32;i++)aplicar({esquema:'ESQUEMA_CIRCUITO',sticker:'STICKER_RAYO',texto:'PILOTO '+i});const durante=renderer.info.memory.textures;acabado.liberar();acabado=null;render();return{limite,durante,despues:renderer.info.memory.textures,cache:AcabadosCondor.metricas(THREE)};};
window.probarVariantes=function(){const resultados={};for(const categoria of ['Esquema','Sticker']){
 const imagenes=AcabadosCondor.catalogo.filter(a=>a.categoria===categoria).map(a=>aplicar({[categoria==='Esquema'?'esquema':'sticker']:a.id}));let minimo=Infinity;
 for(let i=0;i<imagenes.length;i++)for(let j=i+1;j<imagenes.length;j++)minimo=Math.min(minimo,diferencia(imagenes[i],imagenes[j]));resultados[categoria]=minimo;
}return resultados;};
window.listo=true;
</script></html>`;

test('acabados PBR reales: texto y stickers sobre dieciséis GLB, sin errores de shader ni atlas retenidos',{timeout:240000},async()=>{
 const errores=[],resultados=[];
 const servidor=http.createServer(async(req,res)=>{try{
  const url=new URL(req.url,'http://local');if(url.pathname==='/'){res.setHeader('Content-Type','text/html');res.end(html);return;}
  if(url.pathname==='/favicon.ico'){res.writeHead(204).end();return;}
  const archivo=path.resolve(raiz,'.'+url.pathname);if(!archivo.startsWith(raiz+path.sep)){res.writeHead(403).end();return;}
  res.setHeader('Content-Type',path.extname(archivo)==='.js'?'application/javascript':'application/octet-stream');res.end(await fs.readFile(archivo));
 }catch(_){res.writeHead(404).end();}});
 await new Promise(r=>servidor.listen(0,'127.0.0.1',r));let navegador;
 try{
  navegador=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||chromium.executablePath(),args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const pagina=await navegador.newPage({viewport:{width:640,height:640}});
  pagina.on('pageerror',e=>errores.push(e.message));pagina.on('console',e=>{if(e.type()==='error')errores.push(e.text());});
  await pagina.goto('http://127.0.0.1:'+servidor.address().port);await pagina.waitForFunction(()=>window.listo);
  for(const id of await pagina.evaluate(()=>FlotaCondor.ids)){
   await pagina.evaluate(id=>preparar(id),id);const r=await pagina.evaluate(()=>probar());resultados.push({id,...r});
   assert(r.texto>35,id+': texto visible sobre el fuselaje ('+r.texto+' píxeles)');
   assert(r.sticker>80,id+': emblemas visibles sobre las alas ('+r.sticker+' píxeles)');
   assert(r.patron>800,id+': esquema cubre la pintura sin reemplazar los mapas PBR');
   assert.equal(r.texturas,r.texturaBase+1,id+': un solo atlas adicional');assert.equal(r.cache.texturas,1);assert.equal(r.error,0);
   if(process.env.CONDOR_CAPTURE_DIR&&['NAVE_B2','NAVE_F35','NAVE_CONDOR_X','NAVE_HALCON','NAVE_TITAN'].includes(id)){
    await fs.mkdir(process.env.CONDOR_CAPTURE_DIR,{recursive:true});await pagina.screenshot({path:path.join(process.env.CONDOR_CAPTURE_DIR,id+'-acabado.png')});
   }
  }
  const memoria=await pagina.evaluate(()=>repetirEdicion());assert.equal(memoria.durante,memoria.limite);assert.equal(memoria.despues,memoria.limite-1);assert.equal(memoria.cache.texturas,0);assert.equal(memoria.cache.referencias,0);
  await pagina.evaluate(()=>preparar('NAVE_B2'));const variantes=await pagina.evaluate(()=>probarVariantes());
  assert(variantes.Esquema>800,'los cinco esquemas producen superficies diferentes');assert(variantes.Sticker>80,'los seis estados de sticker producen marcas diferentes');
  assert.deepEqual(errores,[]);console.log('Píxeles de acabados por avión:',JSON.stringify(resultados.map(r=>({id:r.id,texto:r.texto,sticker:r.sticker,patron:r.patron}))));
 }finally{if(navegador)await navegador.close();await new Promise(r=>servidor.close(r));}
});
