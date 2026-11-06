const {test}=require('node:test'),assert=require('node:assert/strict');
const F=require('../../CondorTactico/wwwroot/js/formacion.js');
test('persecución exige orientación, distancia y reserva de manera sostenida',()=>{
 const c=F.crear('persecucion');F.persecucion(c,2,300,0,0,1);assert.equal(c.fase,0);
 for(let i=0;i<120;i++)F.persecucion(c,1/60,300,1,0,1);assert.equal(c.fase,1);
 F.persecucion(c,3,300,1,0,.1);assert.equal(c.progreso,0);
 F.persecucion(c,3,300,1,0,1);F.persecucion(c,.1,600,1,0,1);assert.equal(c.progreso,0);assert.equal(c.perdidas,1);
 for(let i=0;i<240;i++)F.persecucion(c,1/60,300,1,0,1);assert(c.completada);assert.equal(F.resumen(c).completado,true);
});
test('persecución conserva la progresión a distintas frecuencias y rechaza valores inválidos',()=>{
 for(const fps of [20,30,60,144,240]){const c=F.crear('persecucion');for(let i=0;i<fps*7;i++)F.persecucion(c,1/fps,240,1,0,.7);assert(c.completada);}
 const c=F.crear('persecucion');F.persecucion(c,NaN,240,1,0,1);F.persecucion(c,1,NaN,1,0,1);assert.equal(c.fase,0);
 assert.throws(()=>F.crear('constructor'));assert.equal(F.nombre('constructor'),'');
});
test('evasión cuenta solo ataques resueltos y exige tres aciertos sin castigar con daño',()=>{
 const c=F.crear('evasion');assert.equal(F.resolverEvasion(c,true),false);
 F.avanzarEvasion(c,1);assert.equal(c.etapa,'aviso');assert.equal(F.resolverEvasion(c,true),false);
 F.avanzarEvasion(c,.85);assert.equal(c.etapa,'disparo');F.resolverEvasion(c,false);assert.equal(c.evitados,0);assert.equal(c.intentos,1);
 for(let i=0;i<3;i++){F.avanzarEvasion(c,1.5);F.avanzarEvasion(c,.85);assert(F.resolverEvasion(c,true));assert.equal(F.resolverEvasion(c,true),false);}
 assert(c.completada);assert.equal(F.resumen(c).evitados,3);
});
