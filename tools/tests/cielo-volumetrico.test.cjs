const {test}=require('node:test'),assert=require('node:assert/strict');
const T=require('../../CondorTactico/wwwroot/lib/three.min.js');
const C=require('../../CondorTactico/wwwroot/js/cielo-volumetrico.js');
test('ruido volumétrico determinista, atlas acotado y semillas independientes',()=>{
    const a=C.ruido(7),b=C.ruido(7),c=C.ruido(8);
    assert.deepEqual(a.datos,b.datos);assert.notDeepEqual(a.datos,c.datos);
    assert.equal(a.datos.length,272*136*4);assert(a.datos.some(v=>v<30));assert(a.datos.some(v=>v>230));
});
test('cielo conserva buffers entre calidades, congela el ruido y se libera una sola vez',()=>{
    const cielo=C.crear(T,{semilla:5,titicaca:true,bioma:{nubes:.65}}),camara=new T.PerspectiveCamera();
    camara.position.set(10,700,25);const mesh=cielo.grupo.children[0],geo=mesh.geometry,mat=mesh.material,tex=mat.uniforms.uRuido.value;
    let geos=0,mats=0,texturas=0;geo.addEventListener('dispose',()=>geos++);mat.addEventListener('dispose',()=>mats++);tex.addEventListener('dispose',()=>texturas++);
    for(const [calidad,pasos]of Object.entries(C.PASOS)){cielo.actualizar(.1,camara,{},calidad);assert.equal(cielo.diagnostico().pasos,pasos);assert.equal(mesh.geometry,geo);}
    assert.deepEqual(cielo.grupo.position.toArray(),camara.position.toArray());
    const t=cielo.diagnostico().tiempo;cielo.actualizar(.1,camara,{reducirMovimiento:true},'media');assert.equal(cielo.diagnostico().tiempo,t);
    cielo.liberar();cielo.liberar();assert.equal(geos,1);assert.equal(mats,1);assert.equal(texturas,1);assert(cielo.diagnostico().liberado);
    assert.equal(C.crear(T,{bioma:{espacio:true}}),null);
});
