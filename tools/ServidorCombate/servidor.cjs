// Servicio local autoritativo. Node/V8 ejecuta el mismo núcleo de vuelo que el cliente.
'use strict';
const http=require('node:http'),{randomBytes,randomUUID}=require('node:crypto'),{performance}=require('node:perf_hooks'),{WebSocketServer,WebSocket}=require('ws');
const C=require('../../CondorTactico/wwwroot/js/control-cielo.js'),P=require('../../CondorTactico/wwwroot/js/protocolo-control.js'),A=require('../../CondorTactico/wwwroot/js/acabados.js');
const esLoopback=ip=>ip==='127.0.0.1'||ip==='::1'||ip==='::ffff:127.0.0.1';
function origenPermitido(origen){if(!origen)return true;if(origen==='https://condor.local')return true;try{const u=new URL(origen);return ['http:','https:'].includes(u.protocol)&&['localhost','127.0.0.1','[::1]'].includes(u.hostname)&&!u.username&&!u.password;}catch{return false;}}
async function crearServidor({puerto=15160,mapa=1,practica=false}={}){
 if(!Number.isInteger(puerto)||puerto<0||puerto>65535||![1,2,3].includes(mapa))throw new Error('Puerto o mapa inválido.');
 let sim=C.crear({mapa}),partidaId=randomUUID(),ultimo=performance.now(),acumulado=0,contador=0,ultimaPlantilla='',ultimoEvento=0,cerrando=false;
 const sesiones=new Map(),clientes=new Set(),metricas={pasos:0,microsegundosMax:0,bytesEmitidos:0,estados:0,entradasRechazadas:0,retrasos:0};
 const servidor=http.createServer((req,res)=>{res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});const f=sim.foto();res.end(JSON.stringify({servicio:'Cóndor · combate local',version:C.VERSION,partidaId,mapa,fase:f.fase,pilotos:f.pilotos.length,metricas}));});
 const ws=new WebSocketServer({noServer:true,maxPayload:1024,perMessageDeflate:false,clientTracking:false});
 servidor.on('upgrade',(req,socket,head)=>{if(cerrando||!esLoopback(socket.remoteAddress)||!origenPermitido(req.headers.origin)||clientes.size>=16){socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');socket.destroy();return;}ws.handleUpgrade(req,socket,head,s=>ws.emit('connection',s,req));});
 function json(s,d){if(s.readyState===WebSocket.OPEN)s.send(JSON.stringify(d));}
 function error(s,texto,codigo=4002){json(s,{tipo:'error',texto});s.close(codigo,texto.slice(0,100));}
 function nueva(){sim=C.crear({mapa});partidaId=randomUUID();sesiones.clear();ultimaPlantilla='';ultimoEvento=0;acumulado=0;}
 function difundirPlantilla(f){const plantilla=P.plantilla(f),texto=JSON.stringify(plantilla);if(texto===ultimaPlantilla)return;ultimaPlantilla=texto;for(const s of clientes)if(s.sesion)json(s,{tipo:'plantilla',pilotos:plantilla});}
 ws.on('connection',s=>{
  clientes.add(s);s.sesion=null;s.contador=0;s.ventana=performance.now();s.ultimoPong=performance.now();s.incorrectos=0;
  const limite=setTimeout(()=>{if(!s.sesion)s.close(4002,'Falta saludo');},5000);limite.unref();
  s.on('error',()=>{});s.on('pong',()=>{s.ultimoPong=performance.now();});
  s.on('message',(contenido,binario)=>{
   const ahora=performance.now();if(ahora-s.ventana>=1000){s.ventana=ahora;s.contador=0;}if(++s.contador>120){error(s,'Demasiadas entradas.');return;}
   let d;try{if(binario)throw new Error();d=JSON.parse(contenido.toString());if(!d||typeof d!=='object'||Array.isArray(d))throw new Error();}catch{error(s,'Mensaje inválido.');return;}
   if(!s.sesion){
    if(d.tipo!=='saludo'||d.version!==C.VERSION||d.mapa!==mapa){error(s,`Selecciona ${C.mapa(mapa).nombre} y usa la misma versión.`,4004);return;}
    const f=sim.foto();if((f.fase==='final'||f.fase==='espera'||f.fase==='salida')&&![...clientes].some(o=>o!==s&&o.sesion)&&!d.token)nueva();
    if(typeof d.token==='string'&&d.token){
     const sesion=sesiones.get(d.token);if(!sesion||sesion.socket&&sesion.socket.readyState===WebSocket.OPEN||ahora-sesion.desconexion>30000){error(s,'La sesión de reconexión caducó o está en uso.',4003);return;}
     sesion.socket=s;sesion.desconexion=0;s.sesion=sesion;sim.conectar(sesion.id,true);
    }else{
     const piloto=d.piloto||{},id=sim.unir({nombre:piloto.nombre,nave:piloto.nave,color:piloto.color,poder:piloto.poder,personalizacion:A.normalizar(piloto.personalizacion)});
     if(id===null){error(s,'La partida está completa o ya comenzó.',4004);return;}
     const token=randomBytes(24).toString('base64url'),sesion={id,token,socket:s,desconexion:0};sesiones.set(token,sesion);s.sesion=sesion;
     if(practica&&sim.foto().pilotos.length===1)for(const [nombre,nave]of [['Bastión IA','NAVE_TITAN'],['Saeta IA','NAVE_HALCON'],['Eclipse IA','NAVE_B2']])sim.unir({nombre,nave,bot:true,color:0xffa050,poder:'PODER_ESCUDO'});
    }
    clearTimeout(limite);const foto=sim.foto();json(s,{tipo:'bienvenida',local:s.sesion.id,token:s.sesion.token,partidaId,red:practica?'Servidor local · IA':'Servidor local · 4 pilotos',pilotos:P.plantilla(foto),seq:foto.pilotos.find(p=>p.id===s.sesion.id).ack});difundirPlantilla(foto);return;
   }
   if(d.tipo==='entrada'){if(!sim.recibir(s.sesion.id,d.entrada))metricas.entradasRechazadas++;}
   else if(d.tipo==='ping')json(s,{tipo:'pong',hora:Number.isFinite(d.hora)?d.hora:0});
   else if(d.tipo==='abandonar')sim.abandonar(s.sesion.id);
   else if(++s.incorrectos>=3)error(s,'Solo se aceptan controles de vuelo.');
  });
  s.on('close',()=>{clearTimeout(limite);clientes.delete(s);const sesion=s.sesion;if(sesion&&sesion.socket===s){sesion.socket=null;sesion.desconexion=performance.now();sim.conectar(sesion.id,false);}});
 });
 const intervalo=setInterval(()=>{
  const ahora=performance.now(),delta=(ahora-ultimo)/1000;ultimo=ahora;if(delta>.25)metricas.retrasos++;acumulado+=Math.min(.25,delta);
  while(acumulado>=C.PASO){const inicio=performance.now();sim.paso();metricas.microsegundosMax=Math.max(metricas.microsegundosMax,(performance.now()-inicio)*1000);metricas.pasos++;acumulado-=C.PASO;contador++;}
  if(contador<3)return;contador=0;const f=sim.foto();difundirPlantilla(f);
  const nuevos=f.eventos.filter(e=>e.id>ultimoEvento);if(nuevos.length){ultimoEvento=nuevos[nuevos.length-1].id;for(const s of clientes)if(s.sesion)json(s,{tipo:'eventos',eventos:nuevos});}
  const buffer=P.codificar(f);metricas.estados++;
  for(const s of clientes){if(!s.sesion||s.readyState!==WebSocket.OPEN)continue;if(s.bufferedAmount>128*1024){s.close(4005,'Conexión atrasada');continue;}s.send(buffer,{binary:true});metricas.bytesEmitidos+=buffer.byteLength;}
  for(const [token,sesion]of sesiones)if(!sesion.socket&&ahora-sesion.desconexion>30000&&sim.retirar(sesion.id))sesiones.delete(token);
 },8);intervalo.unref();
 const latido=setInterval(()=>{const ahora=performance.now();for(const s of clientes){if(ahora-s.ultimoPong>15000)s.terminate();else if(s.readyState===WebSocket.OPEN)s.ping();}},5000);latido.unref();
 await new Promise((resolve,reject)=>{servidor.once('error',reject);servidor.listen(puerto,'127.0.0.1',resolve);});
 let cerrada=false;return {puerto:servidor.address().port,direccion:()=>`ws://127.0.0.1:${servidor.address().port}`,metricas:()=>({...metricas}),foto:()=>sim.foto(),cerrar:async()=>{if(cerrada)return;cerrada=cerrando=true;clearInterval(intervalo);clearInterval(latido);for(const s of clientes)s.terminate();ws.close();await new Promise(resolve=>servidor.close(resolve));}};
}
if(require.main===module){const args=process.argv.slice(2);const valor=(clave,def)=>{const i=args.indexOf(clave);return i<0?def:Number(args[i+1]);};crearServidor({puerto:valor('--puerto',15160),mapa:valor('--mapa',1),practica:args.includes('--practica')}).then(s=>{console.log(`Cóndor · servidor autoritativo local: ${s.direccion()} · ${C.mapa(valor('--mapa',1)).nombre}`);process.once('SIGINT',()=>s.cerrar());process.once('SIGTERM',()=>s.cerrar());}).catch(e=>{console.error(e.message);process.exitCode=1;});}
module.exports={crearServidor,origenPermitido};
