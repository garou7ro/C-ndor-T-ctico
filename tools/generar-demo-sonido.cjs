// Render offline del bus real de efectos y turbinas. No reproduce sonido en el equipo.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {chromium}=require('playwright');
const salida=path.resolve(process.argv.find(a=>a.startsWith('--salida='))?.slice(9)||path.join(os.tmpdir(),'condor-sonido-cinematico.wav'));
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
 try{
  const page=await browser.newPage();await page.setContent('<html><body>Render offline</body></html>');
  await page.addScriptTag({path:path.resolve(__dirname,'../CondorTactico/wwwroot/js/sonido.js')});
  const resultado=await page.evaluate(async()=>{
   const sr=48000,duracion=33.5,ctx=new OfflineAudioContext(2,sr*duracion,sr),a=SonidoCondor.crear({contexto:ctx});a.configurar(.9);a.activar();
   const eventos=[
    [.03,'click'],[.30,'compra'],[.9,'error'],[1.5,'item_vida'],[2.2,'impacto'],[2.8,'explosion_grande'],[5.0,'misil'],[5.9,'lanza'],[7.1,'poder_emp'],[8.0,'salto'],[9.0,'rareza_captura'],
    ...Object.keys(SonidoCondor.perfiles).map((id,i)=>[10.5+i*.57,'disparo',{modeloId:id,volumen:.82}]),
    [20.5,'motor',{potencia:.35,boost:false,modelo:'NAVE_B2'}],[22.5,'motor',{potencia:1,boost:false,modelo:'NAVE_B2'}],[24.5,'motor',{potencia:1.3,boost:true,modelo:'NAVE_F22'}],[28,'parar'],[29,'victoria'],[31,'derrota']
   ];
   const pendientes=eventos.map(([t,tipo,p={}])=>ctx.suspend(t).then(async()=>{if(tipo==='motor')a.motor(true,p.potencia,p.boost,p.modelo);else if(tipo==='parar')a.motor(false);else a.efecto(tipo,p);await ctx.resume();}));
   const audio=await ctx.startRendering();await Promise.all(pendientes);
   let pico=0,rms=0;for(let canal=0;canal<2;canal++)for(const v of audio.getChannelData(canal)){pico=Math.max(pico,Math.abs(v));rms+=v*v;}
   const bytes=new Uint8Array(44+audio.length*4),v=new DataView(bytes.buffer),texto=(p,s)=>{for(let i=0;i<s.length;i++)v.setUint8(p+i,s.charCodeAt(i));};
   texto(0,'RIFF');v.setUint32(4,bytes.length-8,true);texto(8,'WAVE');texto(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,2,true);v.setUint32(24,sr,true);v.setUint32(28,sr*4,true);v.setUint16(32,4,true);v.setUint16(34,16,true);texto(36,'data');v.setUint32(40,bytes.length-44,true);
   for(let i=0;i<audio.length;i++)for(let canal=0;canal<2;canal++)v.setInt16(44+(i*2+canal)*2,Math.round(Math.max(-1,Math.min(1,audio.getChannelData(canal)[i]))*32767),true);
   let binario='';for(let i=0;i<bytes.length;i+=8192)binario+=String.fromCharCode(...bytes.subarray(i,i+8192));a.destruir();
   return{base64:btoa(binario),duracion,pico,rms:Math.sqrt(rms/(audio.length*2)),guion:eventos.map(([segundo,tipo,p])=>({segundo,tipo,modelo:p?.modeloId||p?.modelo||null}))};
  });
  fs.writeFileSync(salida,Buffer.from(resultado.base64,'base64'));delete resultado.base64;console.log(JSON.stringify({salida,...resultado},null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
