// Planes de prueba: copias de estadísticas, sin compras, niveles persistentes ni equipamiento.
(function(r,f){if(typeof module==='object'&&module.exports)module.exports=f();else r.TiendaCondor=f();})(typeof window!=='undefined'?window:globalThis,function(){
 'use strict';
 const poderes=Object.freeze(['PODER_EMP','PODER_ESCUDO','PODER_OVERDRIVE','PODER_TERMOBARICO','PODER_LANZA','PODER_SALTO','PODER_ENJAMBRE','PODER_SINGULARIDAD']);
 const mejoras=Object.freeze(['MEJORA_BLINDAJE','MEJORA_ESCUDO','MEJORA_MOTOR','MEJORA_CANON','MEJORA_ECONOMIA']);
 function plan(art,estadisticas,nivel=0){
  if(!art||![...poderes,...mejoras].includes(art.id))return null;
  const stats={...estadisticas},actual=Math.max(0,Math.min(5,Math.floor(nivel)||0)),siguiente=Math.min(5,actual+1),delta=siguiente-actual;
  let comparacion=null;
  if(art.id==='MEJORA_BLINDAJE'){stats.vida+=delta*20;comparacion={nombre:'Casco',antes:estadisticas.vida,despues:stats.vida,unidad:''};}
  if(art.id==='MEJORA_ESCUDO'){stats.escudo+=delta*15;comparacion={nombre:'Escudo',antes:estadisticas.escudo,despues:stats.escudo,unidad:''};}
  if(art.id==='MEJORA_MOTOR'){stats.velocidad+=delta*2.1;comparacion={nombre:'Velocidad',antes:100+actual*10,despues:100+siguiente*10,unidad:'%'};}
  if(art.id==='MEJORA_CANON'){stats.cadencia+=delta*.15;comparacion={nombre:'Cadencia',antes:100+actual*15,despues:100+siguiente*15,unidad:'%'};}
  if(art.id==='MEJORA_ECONOMIA')comparacion={nombre:'Monedas y XP',antes:100+actual*20,despues:100+siguiente*20,unidad:'%'};
  return Object.freeze({id:art.id,stats:Object.freeze(stats),nivelActual:actual,nivelPrueba:siguiente,comparacion:comparacion&&Object.freeze(comparacion),maximo:actual===5,poder:poderes.includes(art.id)?art.id:null});
 }
 return Object.freeze({poderes,mejoras,plan});
});
