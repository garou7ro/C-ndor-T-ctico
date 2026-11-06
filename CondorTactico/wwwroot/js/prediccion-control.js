// Predicción de movimiento y reconciliación; salud, impactos y puntuación siguen en la autoridad.
(function(r,f){if(typeof module==='object'&&module.exports)module.exports=f(require('../lib/three.min.js'),require('./pilotaje.js'),require('./vuelo3d.js'),require('./equilibrio.js'),require('./control-cielo.js'));else r.PrediccionControl=f(r.THREE,r.PilotajeCondor,r.VueloCondor,r.EquilibrioCondor,r.ControlCielo);})(typeof window!=='undefined'?window:globalThis,function(T,P,V,E,C){
 'use strict';
 function crear(mapa){
  const fisica=V.crear(T,P),correccion=new T.Vector3(),antes=new T.Vector3(),destino=new T.Vector3(),rumbo=new T.Vector3();
  let estado=null,pendientes=[],tick=-1;
  function simular(e){
   if(!estado||estado.muerto)return;const p=estado;
   p.cargaPoder=Math.min(100,p.cargaPoder+C.PASO*5*p.perfil.factorCarga);
   if(e.tonel>p.ultimoTonel){p.ultimoTonel=e.tonel;fisica.tonel(p,Math.sign(e.alabeo)||Math.sign(e.giro)||1);}
   if(e.poder>p.ultimoPoder){p.ultimoPoder=e.poder;if(p.cargaPoder>=100){if(p.poderId==='PODER_SALTO'){destino.copy(p.pos).addScaledVector(rumbo.set(0,0,-1).applyQuaternion(p.quat),140);if(!C.choque(p.pos,destino,C.mapa(mapa))){p.pos.copy(destino);p.cargaPoder=0;}}else p.cargaPoder=0;}}
   antes.copy(p.pos);fisica.simular(p,C.asistir(p,e),C.PASO);if(C.choque(antes,p.pos,C.mapa(mapa)))p.pos.copy(antes);
  }
  function recibir(p,t){
   if(t<=tick)return;tick=t;const vieja=estado?estado.pos.clone().add(correccion):null,cambio=estado&&(estado.muerto!==p.muerto||estado.pos.distanceTo(new T.Vector3().fromArray(p.pos))>180);
   pendientes=cambio?[]:pendientes.filter(e=>e.seq>p.ack);
   estado={...E.nave(p.nave),...p,pos:new T.Vector3().fromArray(p.pos),quat:new T.Quaternion().fromArray(p.quat),turbo:p.energia,factorVel:1};
   for(const e of pendientes)simular(e);
   if(vieja&&!cambio){correccion.copy(vieja).sub(estado.pos);if(correccion.length()>100)correccion.set(0,0,0);}else correccion.set(0,0,0);
  }
  function avanzar(e){if(!estado||pendientes.length>=120)return false;pendientes.push({...e});simular(e);return true;}
  function visual(dt){correccion.multiplyScalar(Math.exp(-dt*14));return estado?{pos:destino.copy(estado.pos).add(correccion),quat:estado.quat}:null;}
  return Object.freeze({recibir,avanzar,visual,diagnostico:()=>({pendientes:pendientes.length,ack:estado?.ack||0,correccion:correccion.length()})});
 }
 return Object.freeze({crear});
});
