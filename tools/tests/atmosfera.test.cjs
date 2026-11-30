const test=require('node:test');
const assert=require('node:assert/strict');
const A=require('../../CondorTactico/wwwroot/js/atmosfera.js');
const T=require('../../CondorTactico/wwwroot/lib/three.min.js');

test('bancos deterministas y densidad continua, acotada y nula fuera de su volumen',()=>{
    const lista=A.bancos(37);assert.deepEqual(lista,A.bancos(37));assert.notDeepEqual(lista,A.bancos(38));
    const b={x:0,y:0,z:0,rx:100,ry:50,rz:80};
    assert.equal(A.densidad({x:0,y:0,z:0},[b]),1);
    assert.equal(A.densidad({x:101,y:0,z:0},[b]),0);
    assert.equal(A.densidad({x:0,y:51,z:0},[b]),0);
    let anterior=1;
    for(let x=0;x<=101;x+=.1){const d=A.densidad({x,y:0,z:0},[b]);assert(d>=0&&d<=1);assert(d<=anterior+1e-9);assert(Math.abs(d-anterior)<.003);anterior=d;}
    assert(A.densidad({x:100-.001,y:0,z:0},[b])<1e-8,'sin salto al cruzar la frontera');
});
test('mezcla temporal equivalente a 30, 60 y 144 Hz sin sobrepasar el objetivo',()=>{
    const resultados=[];for(const hz of [30,60,144]){let d=0;for(let i=0;i<hz;i++)d=A.mezclar(d,1,1/hz);resultados.push(d);assert(d>0&&d<1);}
    assert(Math.max(...resultados)-Math.min(...resultados)<1e-12);
});
function ambiente(){const grupo=new T.Group(),bioma={nubes:.65,niebla:[0xaed2ec,500,3400]},fog=new T.Fog(...bioma.niebla),camara=new T.PerspectiveCamera();return {grupo,bioma,fog,camara};}
test('calidad comparte densidad y conserva un solo draw call; pausa de ruido y liberación idempotente',()=>{
    const e=ambiente(),a=A.crear(T,{...e,semilla:1}),b=A.bancos(1)[0];e.camara.position.set(b.x,b.y,b.z);
    const mesh=e.grupo.children[0];let materialesLiberados=0,geometriasLiberadas=0;
    mesh.material.addEventListener('dispose',()=>materialesLiberados++);mesh.geometry.addEventListener('dispose',()=>geometriasLiberadas++);
    const intensidades=[];
    for(const calidad of ['baja','media','alta','ultra']){
        a.restaurar();a.actualizar(.2,e.camara,e.fog,calidad,{reducirMovimiento:true,reducirDestellos:true});
        assert.equal(mesh.count,A.CAPAS[calidad]*9);assert.equal(e.grupo.children.length,1);intensidades.push(a.diagnostico().intensidad);
        assert(e.fog.near<500&&e.fog.far<3400&&e.fog.far>1000);
    }
    assert.equal(new Set(intensidades).size,1);assert.equal(a.diagnostico().tiempo,0);
    a.actualizar(.1,e.camara,e.fog,'alta',{});assert.equal(a.diagnostico().tiempo,.1);
    e.camara.position.set(10000,10000,10000);for(let i=0;i<200;i++)a.actualizar(.1,e.camara,e.fog);
    assert(Math.abs(e.fog.far-3400)<1e-6,'la visibilidad vuelve gradualmente al salir');
    a.liberar();a.liberar();assert.equal(e.grupo.children.length,0);assert.equal(e.fog.near,500);assert.equal(e.fog.far,3400);
    assert.equal(materialesLiberados,1);assert.equal(geometriasLiberadas,1);assert(a.diagnostico().liberada);
});
test('órbita no crea nubes ni toca la niebla',()=>{const e=ambiente();assert.equal(A.crear(T,{...e,bioma:{...e.bioma,espacio:true}}),null);assert.equal(e.grupo.children.length,0);assert.equal(e.fog.far,3400);});
