const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
test('audio renderizado real: mezcla sin clipping, motor cacheado, silencio y limpieza de voces', {timeout:90000},async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
 try{
  const page=await browser.newPage(),errores=[];page.on('pageerror',e=>errores.push(e.message));await page.setContent('<html><body>Audio offline</body></html>');await page.addScriptTag({path:path.resolve(__dirname,'../../CondorTactico/wwwroot/js/sonido.js')});
  const r=await page.evaluate(async()=>{
   const sr=48000,c=new OfflineAudioContext(2,sr*3,48000);let fuentes=0;const original=c.createBufferSource.bind(c);c.createBufferSource=()=>{fuentes++;return original();};
   const a=SonidoCondor.crear({contexto:c});a.configurar(0);a.activar();for(let i=0;i<100;i++){a.efecto('impacto');a.motor(true,1,true);}const silencioInicial={fuentes,...a.diagnostico()};
   a.configurar(.8);a.activar();a.efecto('explosion');a.efecto('impacto',{retraso:.15,pan:-.6});a.motor(true,.85,false,'NAVE_B2');const nodosIniciales=fuentes;
   for(let i=0;i<200;i++)a.motor(true,.85,false,'NAVE_B2');const cacheado={fuentes,buffers:a.diagnostico().buffers};
   const pausa=c.suspend(1.6).then(async()=>{a.pausar();await c.resume();});const audio=await c.startRendering();await pausa;await new Promise(r=>setTimeout(r,0));
   let pico=0,energia=0,cola=0;for(const p of [audio.getChannelData(0),audio.getChannelData(1)])for(let i=0;i<p.length;i++){pico=Math.max(pico,Math.abs(p[i]));energia+=p[i]*p[i];if(i>sr*2.5)cola=Math.max(cola,Math.abs(p[i]));}
   const fin=a.diagnostico();a.destruir();a.destruir();
   const mix=new OfflineAudioContext(2,sr*4,sr),b=SonidoCondor.crear({contexto:mix});b.configurar(1);b.activar();for(const t of SonidoCondor.tipos.slice(0,24))b.efecto(t);const lleno=b.diagnostico();b.efecto('implosion');const limitado=b.diagnostico();const mezclado=await mix.startRendering();await new Promise(r=>setTimeout(r,0));let maxMezcla=0;for(const p of [mezclado.getChannelData(0),mezclado.getChannelData(1)])for(const v of p)maxMezcla=Math.max(maxMezcla,Math.abs(v));const libre=b.diagnostico();b.destruir();
   return{silencioInicial,nodosIniciales,cacheado,pico,rms:Math.sqrt(energia/(audio.length*2)),cola,fin,destruido:a.diagnostico(),lleno,limitado,maxMezcla,libre};
  });
  assert.equal(r.silencioInicial.fuentes,0);assert.equal(r.silencioInicial.buffers,0);assert.equal(r.cacheado.fuentes,r.nodosIniciales);assert.equal(r.cacheado.buffers,8);
  assert(r.pico>.03&&r.pico<.85);assert(r.rms>.008);assert(r.cola<.00001);assert.equal(r.fin.voces,0);assert.equal(r.fin.motor,false);assert.equal(r.destruido.buffers,0);
  assert.equal(r.lleno.voces,24);assert.equal(r.limitado.voces,24);assert(r.limitado.picoVoces<=24);assert(r.maxMezcla<.85);assert.equal(r.libre.voces,0);assert.deepEqual(errores,[]);
 }finally{await browser.close();}
});
