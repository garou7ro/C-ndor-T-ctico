const test=require('node:test'),assert=require('node:assert/strict'),C=require('../../CondorTactico/wwwroot/js/control-cielo.js'),P=require('../../CondorTactico/wwwroot/js/prediccion-control.js');
const entrada=seq=>({seq,giro:.4,cabeceo:.1,alabeo:0,turbo:true,freno:false,disparo:false,tonel:seq>=4?1:0,poder:0});
test('predicción reproduce física de autoridad y reconcilia una instantánea atrasada con entradas pendientes',()=>{
 const c=C.crear();for(let i=0;i<4;i++)c.unir({nave:'NAVE_F35'});for(let i=0;i<182;i++)c.paso();const pred=P.crear(1);let foto=c.foto(),tardia;pred.recibir(foto.pilotos[0],foto.tick);
 for(let i=1;i<=10;i++){const e=entrada(i);c.recibir(0,e);pred.avanzar(e);c.paso();foto=c.foto();if(i===5)tardia=foto;const visual=pred.visual(0);for(let j=0;j<3;j++)assert(Math.abs(visual.pos.toArray()[j]-foto.pilotos[0].pos[j])<1e-8);}
 pred.recibir(tardia.pilotos[0],tardia.tick);assert.equal(pred.diagnostico().pendientes,5);for(let j=0;j<3;j++)assert(Math.abs(pred.visual(1).pos.toArray()[j]-foto.pilotos[0].pos[j])<1e-8);
 pred.recibir(foto.pilotos[0],foto.tick);assert.equal(pred.diagnostico().pendientes,0);
});
test('predicción limita la cola de entradas durante una conexión perdida',()=>{const c=C.crear();c.unir({});const f=c.foto(),p=P.crear(1);p.recibir(f.pilotos[0],f.tick);for(let i=1;i<=400;i++)p.avanzar(entrada(i));assert.equal(p.diagnostico().pendientes,120);});
test('colisiones ordenadas distinguen un blanco antes de cobertura y el objetivo más cercano',()=>{
 const m=C.mapa(1),c=m.obstaculos[0],a={x:c[0]-200,y:200,z:c[2]},b={x:c[0]+200,y:200,z:c[2]},p={x:c[0]-130,y:200,z:c[2]};const pared=C.tiempoChoque(a,b,m,1),blanco=C.impactoEsfera(a,b,p,9);assert(blanco<pared);assert(C.impactoEsfera(a,b,{...p,x:p.x-20},9)<blanco);assert.equal(C.impactoEsfera(a,b,{...p,y:300},9),null);
});
