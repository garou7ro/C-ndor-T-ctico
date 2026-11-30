const {test}=require('node:test');
const assert=require('node:assert/strict');
const B=require('../../CondorTactico/wwwroot/js/blancos.js');
const rival=(id,angulo=.1,distancia=500)=>({id,angulo,distancia,rival:true,muerto:false});
test('selección persistente, ciclo completo y exclusión de aliados, muertos y fuera de alcance',()=>{
    const s=B.crear(),a=rival('A'),b=rival('B',.15),c=rival('C',2);
    assert.equal(s.elegir([b,a,c]).id,'A');
    a.angulo=2.5;assert.equal(s.elegir([a,b,c]).id,'A','otro rival en la mira no roba el blanco');
    assert.equal(s.elegir([a,b,c],true).id,'B');
    assert.equal(s.elegir([a,b,c],true).id,'C');
    assert.equal(s.elegir([a,b,c],true).id,'A');
    a.muerto=true;b.rival=false;c.distancia=2401;
    assert.equal(s.elegir([a,b,c]),null);assert.equal(s.actual(),null);
    assert.equal(s.elegir([],true),null);
    assert.equal(s.elegir([rival('D',2)],true).id,'D','cambio manual permite seguir rivales detrás');
    s.restablecer();assert.equal(s.actual(),null);
});
test('recuperación automática limitada a la mira y selección sin dependencia del orden de lista',()=>{
    const s=B.crear();assert.equal(s.elegir([rival('atrás',3)]),null);
    const a=rival('A'),b=rival('B');assert.equal(s.elegir([b,a]).id,'A');
    a.distancia=2500;assert.equal(s.elegir([a,b]).id,'B');
});
test('interceptación resuelve encuentro real, incluyendo blanco lateral, aproximación y ecuación lineal',()=>{
    for(const [r,v,rapidez] of [
        [{x:0,y:0,z:-400},{x:0,y:0,z:0},600],
        [{x:0,y:0,z:-400},{x:180,y:60,z:0},600],
        [{x:0,y:0,z:-400},{x:0,y:0,z:200},600],
        [{x:0,y:0,z:-400},{x:0,y:0,z:600},600]
    ]){
        const t=B.interceptar(r,v,rapidez,1.45);assert(t>0&&t<=1.45);
        assert(Math.abs(Math.hypot(r.x+v.x*t,r.y+v.y*t,r.z+v.z*t)-rapidez*t)<1e-7);
    }
});
test('sin solución no inventa una mira: fuga rápida, proyectil caducado y entradas no finitas',()=>{
    const r={x:0,y:0,z:-400};
    assert.equal(B.interceptar(r,{x:0,y:0,z:-800},600,1.45),null);
    assert.equal(B.interceptar(r,{x:0,y:0,z:0},600,.1),null);
    assert.equal(B.interceptar({...r,x:NaN},{x:0,y:0,z:0},600,1.45),null);
    assert.equal(B.interceptar({x:0,y:0,z:0},{x:0,y:0,z:0},600,1.45),null);
});
