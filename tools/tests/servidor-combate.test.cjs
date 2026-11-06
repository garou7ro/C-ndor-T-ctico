const test=require('node:test'),assert=require('node:assert/strict'),{WebSocket}=require('ws');
const {crearServidor,origenPermitido}=require('../ServidorCombate/servidor.cjs'),P=require('../../CondorTactico/wwwroot/js/protocolo-control.js'),C=require('../../CondorTactico/wwwroot/js/control-cielo.js');
function cliente(url,extra={}){return new Promise((resolve,reject)=>{
 const s=new WebSocket(url,{origin:'https://condor.local'}),c={s,meta:[],foto:null,bienvenida:null,errores:[]};const timer=setTimeout(()=>{s.terminate();reject(new Error('Falta bienvenida'));},5000);
 c.enviar=d=>s.send(JSON.stringify(d));c.esperar=predicado=>new Promise((res,rej)=>{if(predicado(c.foto))return res(c.foto);const t=setTimeout(()=>{s.off('message',escuchar);rej(new Error('Falta estado autoritativo'));},8000);function escuchar(){if(predicado(c.foto)){clearTimeout(t);s.off('message',escuchar);res(c.foto);}}s.on('message',escuchar);});
 s.on('open',()=>c.enviar({tipo:'saludo',version:C.VERSION,mapa:1,piloto:{nombre:'Piloto',nave:'NAVE_B2',personalizacion:{esquema:'INVÁLIDO',texto:'<script>SI</script>'}},...extra}));
 s.on('error',reject);s.on('message',(dato,bin)=>{try{if(bin){c.foto=P.decodificar(dato,c.meta);return;}const d=JSON.parse(dato);if(d.tipo==='bienvenida'){clearTimeout(timer);c.bienvenida=d;c.meta=d.pilotos;resolve(c);}else if(d.tipo==='plantilla')c.meta=d.pilotos;else if(d.tipo==='error'){c.errores.push(d.texto);clearTimeout(timer);reject(new Error(d.texto));}}catch(e){clearTimeout(timer);reject(e);}});
 });}
function cerrar(s){return new Promise(resolve=>{if(s.readyState===WebSocket.CLOSED)return resolve();s.once('close',resolve);s.close();});}
test('servidor real valida cuatro clientes, decide movimiento, limita entradas y recupera una sesión',{timeout:20000},async()=>{
 const server=await crearServidor({puerto:0});const cs=[];try{
  for(let i=0;i<4;i++)cs.push(await cliente(server.direccion(),{piloto:{nombre:'Piloto '+i,nave:'NAVE_B2'}}));
  await assert.rejects(cliente(server.direccion()),/completa|comenzó/);
  const c=cs[0],f=await c.esperar(f=>f?.fase==='combate'),antes=f.pilotos.find(p=>p.id===c.bienvenida.local);assert.equal(antes.vidaMax,160);
  c.enviar({tipo:'entrada',entrada:{seq:1,giro:0,cabeceo:0,alabeo:0,turbo:true,freno:false,disparo:true,tonel:0,poder:0,pos:[90000,90000,90000],vida:999999,dano:999999}});
  const despues=await c.esperar(f=>f?.pilotos.find(p=>p.id===c.bienvenida.local)?.ack===1),p=despues.pilotos.find(p=>p.id===c.bienvenida.local);assert.equal(p.vida,160);assert(Math.hypot(...p.pos.map((v,i)=>v-antes.pos[i]))<100);assert(p.energia<1);
  c.enviar({tipo:'entrada',entrada:{seq:1,giro:0,cabeceo:0,alabeo:0,turbo:false,freno:false,disparo:false,tonel:0,poder:0}});
  const token=c.bienvenida.token;await cerrar(c.s);const r=await cliente(server.direccion(),{token});cs.push(r);assert.equal(r.bienvenida.local,c.bienvenida.local);assert.equal(r.bienvenida.seq,1);assert.equal(r.bienvenida.partidaId,c.bienvenida.partidaId);
  await assert.rejects(cliente(server.direccion(),{token}),/caducó|en uso/);
  const viva=await r.esperar(f=>f?.pilotos.find(p=>p.id===r.bienvenida.local)?.conectado);assert(viva);assert(server.metricas().bytesEmitidos>0);assert(server.metricas().entradasRechazadas>0);
  r.enviar({tipo:'abandonar'});const final=await r.esperar(f=>f?.fase==='final');assert.equal(final.ganador,2);assert.equal(final.motivo,'abandono');
 }finally{await Promise.all(cs.map(c=>cerrar(c.s)));await server.cerrar();}
});
test('rechaza origen externo y mensajes de autoridad del cliente',{timeout:10000},async()=>{
 assert(origenPermitido('https://condor.local'));assert(!origenPermitido('https://intruso.example'));assert(!origenPermitido('http://localhost.intruso.example'));
 const server=await crearServidor({puerto:0});try{
  await new Promise(resolve=>{const s=new WebSocket(server.direccion(),{origin:'https://intruso.example'});s.on('error',()=>resolve());s.on('open',()=>{s.terminate();assert.fail('Origen externo aceptado');});});
  const c=await cliente(server.direccion());const fin=new Promise(resolve=>c.s.once('close',(code)=>resolve(code)));for(let i=0;i<3;i++)c.enviar({tipo:'HIT',dano:999999});assert.equal(await fin,4002);
 }finally{await server.cerrar();}
});
module.exports={cliente,cerrar};
