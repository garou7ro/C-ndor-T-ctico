/* global importScripts, ControlCielo */
'use strict';
importScripts('../lib/three.min.js','flota.js','pilotaje.js','equilibrio.js','vuelo3d.js','control-cielo.js');
let simulacion=null,local=-1,pausado=false,ultimo=performance.now(),acumulado=0,envio=0;
self.onmessage=({data:d})=>{
 if(d.tipo==='iniciar'&&!simulacion){
  simulacion=ControlCielo.crear({mapa:d.mapa});local=simulacion.unir(d.piloto);
  for(const [nombre,nave,color] of [['Guardián · IA','NAVE_TITAN',0xff8a50],['Cóndor · IA','NAVE_RAFALE',0x55e6ff],['Espectro · IA','NAVE_F22',0xff4b7d]])simulacion.unir({nombre,nave,color,bot:true,poder:'PODER_ESCUDO'});
  self.postMessage({tipo:'bienvenida',local});ultimo=performance.now();
 }else if(d.tipo==='entrada'&&simulacion)simulacion.recibir(local,d.entrada);
 else if(d.tipo==='pausa'){pausado=!!d.valor;ultimo=performance.now();acumulado=0;}
 else if(d.tipo==='abandonar'&&simulacion){simulacion.abandonar(local);self.postMessage({tipo:'foto',foto:simulacion.foto()});}
};
setInterval(()=>{
 const ahora=performance.now(),dt=Math.min(.25,(ahora-ultimo)/1000);ultimo=ahora;
 if(!simulacion||pausado)return;acumulado+=dt;
 while(acumulado>=ControlCielo.PASO){simulacion.paso();acumulado-=ControlCielo.PASO;envio++;}
 if(envio>=3){envio=0;self.postMessage({tipo:'foto',foto:simulacion.foto()});}
},8);
