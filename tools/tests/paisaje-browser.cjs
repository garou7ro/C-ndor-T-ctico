const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),os=require('node:os');
const {chromium}=require('playwright');
test('paisaje real: shader de terreno y agua, cuatro calidades y liberación', {timeout:90000},async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:960,height:540}}),errores=[];page.on('pageerror',e=>errores.push(e.message));page.on('console',e=>{if(e.type()==='error')errores.push(e.text());});
  await page.setContent('<html><body style="margin:0"></body></html>');
  await page.addScriptTag({path:path.resolve(__dirname,'../../CondorTactico/wwwroot/lib/three.min.js')});await page.addScriptTag({path:path.resolve(__dirname,'../../CondorTactico/wwwroot/js/luz-cielo.js')});await page.addScriptTag({path:path.resolve(__dirname,'../../CondorTactico/wwwroot/js/paisaje-realista.js')});
  const resultado=await page.evaluate(()=>{
   const T=THREE,r=new T.WebGLRenderer({antialias:true});r.setSize(960,540);r.outputEncoding=T.sRGBEncoding;r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1;document.body.append(r.domElement);
   const s=new T.Scene(),c=new T.PerspectiveCamera(58,960/540,.5,40000);s.background=new T.Color(0xa4bfd0);c.position.set(-250,850,950);c.lookAt(180,450,-1800);
   const a=PaisajeCondor.crear(T,{bioma:{nombre:'Lago Titicaca',alturaMax:180,agua:{y:120}},idBioma:1,semilla:1074,titicaca:true});s.add(a.grupo);
   const medidas=[];for(const calidad of ['baja','media','alta','ultra']){a.actualizar(.1,c,{},calidad);r.render(s,c);medidas.push({calidad,llamadas:r.info.render.calls,triangulos:r.info.render.triangles});}
   window.__paisaje={a,r,s,c};return {medidas,d:a.diagnostico()};
  });
  await page.screenshot({path:path.join(os.tmpdir(),'condor-paisaje-realista.png')});
  assert.deepEqual(errores,[]);for(const m of resultado.medidas){assert.equal(m.llamadas,3);assert(m.triangulos<140000);}
  const fin=await page.evaluate(()=>{const{a,r,s,c}=window.__paisaje;a.liberar();r.render(s,c);const fin={...r.info.memory};r.dispose();return fin;});assert.equal(fin.geometries,0);assert.equal(fin.textures,0);
 }finally{await browser.close();}
});
