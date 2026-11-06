// Estados binarios, little endian. Un único búfer inmutable se transmite a todos los clientes.
(function(r,f){if(typeof module==='object'&&module.exports)module.exports=f();else r.ProtocoloControl=f();})(typeof window!=='undefined'?window:globalThis,function(){
 'use strict';
 const MAGIC=0x31435443,CAB=64,PIL=104,BALA=32,FASES=['espera','salida','combate','prorroga','final'],MOTIVOS=['','objetivo','prorroga','tiempo','abandono'];
 const CAMPOS=['vel','vida','escudo','energia','recuperacionEnergia','tonel','cooldownTonel','invulnerable','escudoActivo','cargaPoder','reaparicion','segundosZona'];
 function codificar(f){
  if(f.pilotos.length>4||f.proyectiles.length>256)throw new Error('Estado fuera de presupuesto.');
  const buffer=new ArrayBuffer(CAB+PIL*f.pilotos.length+BALA*f.proyectiles.length),v=new DataView(buffer);
  v.setUint32(0,MAGIC,true);v.setUint8(4,1);v.setUint8(5,f.pilotos.length);v.setUint16(6,f.proyectiles.length,true);v.setUint32(8,f.tick,true);v.setUint8(12,FASES.indexOf(f.fase));v.setUint8(13,f.mapa);v.setUint8(14,f.zona);v.setUint8(15,f.propietario);v.setUint8(16,f.disputada?1:0);v.setUint8(17,f.ganador);v.setUint8(18,MOTIVOS.indexOf(f.motivo));v.setFloat32(20,f.reloj,true);v.setFloat32(24,f.cambioZona,true);v.setFloat32(28,f.puntos[0],true);v.setFloat32(32,f.puntos[1],true);
  let o=CAB;
  for(const p of f.pilotos){v.setUint8(o,p.id);v.setUint8(o+1,(p.muerto?1:0)|(p.conectado?2:0)|(p.turboActivo?4:0)|(p.turboSolicitado?8:0)|(p.bloqueoTurbo?16:0));v.setInt8(o+2,p.dirTonel||1);v.setUint32(o+4,p.ack,true);
   p.pos.forEach((n,i)=>v.setFloat32(o+8+i*4,n,true));p.quat.forEach((n,i)=>v.setFloat32(o+20+i*4,n,true));CAMPOS.forEach((k,i)=>v.setFloat32(o+36+i*4,p[k]||0,true));v.setUint16(o+84,p.bajas,true);v.setUint16(o+86,p.muertes,true);v.setUint32(o+88,p.disparos,true);v.setUint32(o+92,p.impactos,true);v.setUint32(o+96,p.ultimoTonel,true);v.setUint32(o+100,p.ultimoPoder,true);o+=PIL;}
  for(const b of f.proyectiles){v.setUint32(o,b.id,true);v.setUint8(o+4,b.dueno);b.pos.forEach((n,i)=>v.setFloat32(o+8+i*4,n,true));b.vel.forEach((n,i)=>v.setFloat32(o+20+i*4,n,true));o+=BALA;}
  return buffer;
 }
 function decodificar(buffer,plantilla){
  const v=ArrayBuffer.isView(buffer)?new DataView(buffer.buffer,buffer.byteOffset,buffer.byteLength):new DataView(buffer);
  if(v.byteLength<CAB||v.getUint32(0,true)!==MAGIC||v.getUint8(4)!==1)throw new Error('Protocolo de combate incompatible.');
  const np=v.getUint8(5),nb=v.getUint16(6,true),fase=v.getUint8(12),mapa=v.getUint8(13),zona=v.getUint8(14),propietario=v.getUint8(15),ganador=v.getUint8(17),motivo=v.getUint8(18);
  if(np>4||nb>256||v.byteLength!==CAB+np*PIL+nb*BALA||fase>=FASES.length||mapa<1||mapa>3||zona>2||propietario>2||ganador>2||motivo>=MOTIVOS.length)throw new Error('Estado de combate inválido.');
  const numero=o=>{const n=v.getFloat32(o,true);if(!Number.isFinite(n))throw new Error('Estado no finito.');return n;},ids=new Set(),balas=new Set();
  const f={version:1,tick:v.getUint32(8,true),fase:FASES[fase],mapa,zona,siguienteZona:(zona+1)%3,propietario,disputada:!!v.getUint8(16),ganador,motivo:MOTIVOS[motivo],reloj:numero(20),cambioZona:numero(24),puntos:[numero(28),numero(32)],pilotos:[],proyectiles:[],eventos:[]};
  let o=CAB;for(let k=0;k<np;k++){
   const id=v.getUint8(o),flags=v.getUint8(o+1),meta=plantilla.find(p=>p.id===id);if(id>3||ids.has(id)||!meta)throw new Error('Piloto desconocido.');ids.add(id);
   const p={...meta,id,ack:v.getUint32(o+4,true),muerto:!!(flags&1),conectado:!!(flags&2),turboActivo:!!(flags&4),turboSolicitado:!!(flags&8),bloqueoTurbo:!!(flags&16),dirTonel:v.getInt8(o+2),pos:[numero(o+8),numero(o+12),numero(o+16)],quat:[numero(o+20),numero(o+24),numero(o+28),numero(o+32)]};
   CAMPOS.forEach((key,i)=>p[key]=numero(o+36+i*4));p.bajas=v.getUint16(o+84,true);p.muertes=v.getUint16(o+86,true);p.disparos=v.getUint32(o+88,true);p.impactos=v.getUint32(o+92,true);p.ultimoTonel=v.getUint32(o+96,true);p.ultimoPoder=v.getUint32(o+100,true);f.pilotos.push(p);o+=PIL;
  }
  for(let k=0;k<nb;k++){const id=v.getUint32(o,true),dueno=v.getUint8(o+4);if(balas.has(id)||!ids.has(dueno))throw new Error('Proyectil inválido.');balas.add(id);f.proyectiles.push({id,dueno,pos:[numero(o+8),numero(o+12),numero(o+16)],vel:[numero(o+20),numero(o+24),numero(o+28)]});o+=BALA;}
  return f;
 }
 const plantilla=f=>f.pilotos.map(p=>{const {id,nave,nombre,equipo,bot,color,personalizacion,poderId,vidaMax,escudoMax}=p;return {id,nave,nombre,equipo,bot,color,personalizacion,poderId,vidaMax,escudoMax};});
 return Object.freeze({codificar,decodificar,plantilla});
});
