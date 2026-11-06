// Transporte local con reconexión acotada. La credencial solo existe en memoria durante el vuelo.
window.RedControlCondor=(function(){
 'use strict';
 function direccionLocal(texto){try{const u=new URL(texto);return u.protocol==='ws:'&&['127.0.0.1','localhost','[::1]'].includes(u.hostname)&&u.pathname==='/'&&!u.username&&!u.password&&!u.search&&!u.hash;}catch{return false;}}
 function conectar(direccion,saludo,recibir){
  if(!direccionLocal(direccion))throw new Error('El servidor de combate debe ser local.');
  let socket=null,cerrado=false,token='',plantilla=[],eventos=[],temporizador=null,latido=null,limite=null,desconexion=0,intentos=0,permanente=false,rotulo='Servidor local',ping=0;
  function estado(texto){recibir({tipo:'estado',texto});}
  function abrir(){
   if(cerrado||permanente)return;socket=new WebSocket(direccion);socket.binaryType='arraybuffer';
   limite=setTimeout(()=>socket.close(4000,'Sin respuesta'),7000);
   socket.onopen=()=>socket.send(JSON.stringify({tipo:'saludo',version:window.ControlCielo.VERSION,...saludo,token}));
   socket.onmessage=({data})=>{
    try{
     if(typeof data!=='string'){const foto=window.ProtocoloControl.decodificar(data,plantilla);foto.eventos=eventos;recibir({tipo:'foto',foto});return;}
     const d=JSON.parse(data);
     if(d.tipo==='bienvenida'){
      clearTimeout(limite);token=d.token;plantilla=d.pilotos;rotulo=d.red;desconexion=0;intentos=0;recibir(d);estado(rotulo);
      clearInterval(latido);latido=setInterval(()=>{if(socket.readyState===WebSocket.OPEN)socket.send(JSON.stringify({tipo:'ping',hora:performance.now()}));},2000);
     }else if(d.tipo==='plantilla')plantilla=d.pilotos;
     else if(d.tipo==='eventos')eventos=eventos.concat(d.eventos).slice(-32);
     else if(d.tipo==='pong'){ping=Math.max(0,Math.round(performance.now()-d.hora));estado(`${rotulo} · ${ping} ms`);}
     else if(d.tipo==='error'){permanente=true;estado(d.texto+' · vuelve al menú.');}
    }catch{permanente=true;estado('Estado incompatible. Vuelve al menú y actualiza el servidor.');socket.close(4002,'Protocolo inválido');}
   };
   socket.onerror=()=>estado(token?'Conexión interrumpida · recuperando…':'No se pudo conectar. Inicia el servidor local y vuelve a intentarlo.');
   socket.onclose=ev=>{
    clearInterval(latido);clearTimeout(limite);if(cerrado||permanente)return;
    if(!token||[4002,4003,4004].includes(ev.code)){estado('Servidor no disponible · vuelve al menú para conectar.');return;}
    if(!desconexion)desconexion=performance.now();if(performance.now()-desconexion>=30000){permanente=true;estado('La reconexión caducó · vuelve al menú.');return;}
    estado('Reconectando · el servidor conserva tu puesto durante 30 s');temporizador=setTimeout(abrir,Math.min(3000,250*2**Math.min(4,intentos++)));
   };
  }
  abrir();
  return {enviar:d=>{if(d.tipo==='pausa')return;if(socket?.readyState===WebSocket.OPEN&&socket.bufferedAmount<16384)socket.send(JSON.stringify(d));},cerrar:()=>{cerrado=true;clearTimeout(temporizador);clearTimeout(limite);clearInterval(latido);token='';if(socket)socket.close(1000,'Volver al menú');},latencia:()=>ping};
 }
 return Object.freeze({conectar,direccionLocal});
})();
