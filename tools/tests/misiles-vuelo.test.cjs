const test=require('node:test'),assert=require('node:assert/strict');
const M=require('../../CondorTactico/wwwroot/js/misiles-vuelo.js');
const recto={x:0,y:0,z:0,w:1},piloto=(x,y,z,extra={})=>({pos:{x,y,z},quat:{...recto},vel:90,muerto:false,...extra});
function banco(extra={}){const sucesos=[];const s=M.crear({dificultad:'normal',azar:()=>.1,evento:(tipo,d)=>sucesos.push(tipo),...extra});return{s,sucesos};}

test('el bloqueo exige mantener al rival centrado y se pierde al salir del cono',()=>{
    const {s,sucesos}=banco(),yo=piloto(0,200,0),rival=piloto(0,200,-500);
    for(let i=0;i<30;i++)s.apuntar(1/60,yo,rival);assert(!sucesos.includes('bloqueo'));assert.equal(s.lanzar(yo),false);assert(sucesos.includes('sin_bloqueo'));
    for(let i=0;i<50;i++)s.apuntar(1/60,yo,rival);assert(sucesos.includes('bloqueo'));
    rival.pos.z=500;for(let i=0;i<60;i++)s.apuntar(1/60,yo,rival);assert(sucesos.includes('bloqueo_perdido'));
});
test('la munición es limitada, tiene cadencia y se agota con aviso',()=>{
    const {s,sucesos}=banco(),yo=piloto(0,200,0),rival=piloto(0,200,-600);
    for(let i=0;i<80;i++)s.apuntar(1/60,yo,rival);
    assert.equal(s.lanzar(yo),true);assert.equal(s.lanzar(yo),false,'cadencia mínima entre misiles');
    assert.equal(sucesos.filter(e=>e==='lanzado').length,1);
});
test('las bengalas son finitas y avisan al agotarse',()=>{
    const {s,sucesos}=banco(),yo=piloto(0,200,0);
    for(let i=0;i<M.reglas.bengalas;i++)assert.equal(s.soltarBengalas(yo),true);
    assert.equal(s.soltarBengalas(yo),false);assert(sucesos.includes('sin_bengalas'));
});
test('un piloto derribado no puede bloquear, lanzar ni soltar bengalas',()=>{
    const {s}=banco(),yo=piloto(0,200,0,{muerto:true}),rival=piloto(0,200,-500);
    for(let i=0;i<120;i++)s.apuntar(1/60,yo,rival);assert.equal(s.lanzar(yo),false);assert.equal(s.soltarBengalas(yo),false);
});
