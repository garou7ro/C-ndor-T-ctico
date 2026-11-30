const test=require('node:test');
const assert=require('node:assert/strict');
const T=require('../../CondorTactico/wwwroot/lib/three.min.js');
const A=require('../../CondorTactico/wwwroot/js/acabados.js');
function lienzoFalso(t){
    const anterior=global.document, dibujos=[];
    const ctx=new Proxy({measureText:txt=>({width:Array.from(txt).length*66}),fillText:(...args)=>dibujos.push(args)}, {get:(o,k)=>k in o ? o[k] : ()=>{}});
    global.document={createElement:()=>({width:0,height:0,getContext:()=>ctx})};
    t.after(()=>{global.document=anterior;});return dibujos;
}
function avion(){
    const raiz=new T.Group();
    for(const name of ['Casco_Pintura','Trim_Pintura','Panel_Grafito','Canopy_Optico','Metal_Titanio','Panel_Cavidad']){
        const mat=new T.MeshStandardMaterial();mat.name=name;
        const m=new T.Mesh(new T.BoxGeometry(1,1,1),mat);raiz.add(m);
    }
    return raiz;
}
function shader(mat){
    const s={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};mat.onBeforeCompile(s,{});return s;
}

test('catálogo cosmético: precios finitos, identidades únicas y opciones gratuitas',()=>{
    assert.equal(A.catalogo.length,22);assert.equal(new Set(A.catalogo.map(a=>a.id)).size,22);
    assert(Object.isFrozen(A.catalogo));assert(A.catalogo.every(a=>Object.isFrozen(a)&&Number.isInteger(a.precio)&&a.precio>=0));
    assert.equal(A.catalogo.filter(a=>a.categoria==='Apariencia').length,11);
    assert.equal(A.catalogo.find(a=>a.id==='ESQUEMA_LISO').precio,0);
    assert.equal(A.catalogo.find(a=>a.id==='STICKER_NINGUNO').precio,0);
    assert.deepEqual(A.normalizar({esquema:'<desconocido>',sticker:{id:'STICKER_RAYO'},texto:null}),A.porDefecto);
});

test('texto normalizado por puntos Unicode, sin controles ni markup',()=>{
    assert.equal(A.limpiarTexto('  Cóndor\t\nＡ-１  '),'Cóndor A-1');
    assert.equal(A.limpiarTexto('Pilot\u202e\u0000o🚀'),'Piloto');
    assert.equal(A.limpiarTexto('Cóndor 🚀 <script>'),'Cóndor script');
    assert.equal(A.limpiarTexto('Ⅳ ½ ²'),'IV 12 2');
    assert.equal(A.limpiarTexto('abcdefghijklmnopqrstu'),'abcdefghijklmnopqr');
    assert.equal(Array.from(A.limpiarTexto('𐐀'.repeat(25))).length,18,'no corta pares sustitutos');
    const ataque=A.limpiarTexto('<svg onload="alert(1)">');
    assert(!/[<>"()=]/.test(ataque));assert(ataque.length<=18);
    assert.equal(A.limpiarTexto(123),'');assert.deepEqual(A.normalizar(null),A.porDefecto);
});

test('el acabado limpio no crea texturas ni añade un shader al modelo',()=>{
    const a=avion(),mat=a.children[0].material,original=mat.onBeforeCompile;
    const h=A.aplicar(T,a,'NAVE_B2',0x00dcff,A.porDefecto);
    assert.equal(mat.onBeforeCompile,original);assert.equal(A.metricas(T).texturas,0);
    assert.deepEqual(a.userData.acabadoAplicado,A.porDefecto);h.liberar();assert.equal(a.userData.acabadoAplicado,undefined);
});

test('marcas compartidas sobre pintura y grafito; cabina, cavidades y mapas PBR intactos',t=>{
    const dibujos=lienzoFalso(t),a=avion(),b=avion(),mat=a.children[0].material;
    mat.map=new T.Texture();mat.normalMap=new T.Texture();mat.roughnessMap=new T.Texture();mat.metalnessMap=new T.Texture();
    const mapas=[mat.map,mat.normalMap,mat.roughnessMap,mat.metalnessMap];let originalLlamado=0;
    const previo=mat.onBeforeCompile=function(s){originalLlamado++;s.uniforms.basePrevia={value:1};};
    const cristal=a.children[3].material,ganchoCristal=cristal.onBeforeCompile;
    let disposedMaterial=0;a.children.forEach(m=>m.material.addEventListener('dispose',()=>disposedMaterial++));
    const datos={esquema:'ESQUEMA_VECTOR',sticker:'STICKER_CONDOR',texto:'KUNTUR 07'};
    const h=A.aplicar(T,a,'NAVE_CONDOR_X',0xff4500,datos),j=A.aplicar(T,b,'NAVE_B2',0x00ffdd,datos);
    const s=shader(mat),s2=shader(b.children[0].material),g=shader(a.children[2].material);
    assert.equal(originalLlamado,1);assert(s.uniforms.basePrevia);
    assert.equal(s.uniforms.uAcabadoMarcas.value,s2.uniforms.uAcabadoMarcas.value,'atlas compartido independientemente de pintura o avión');
    assert.equal(A.metricas(T).texturas,1);assert.equal(A.metricas(T).referencias,2);
    assert.equal(dibujos.length,1);assert.equal(dibujos[0][0],'KUNTUR 07');
    assert.equal(s.uniforms.uAcabadoPintable.value,1);assert.equal(g.uniforms.uAcabadoPintable.value,0,'el grafito recibe texto sin pintura');
    assert.equal(cristal.onBeforeCompile,ganchoCristal);
    assert.deepEqual([mat.map,mat.normalMap,mat.roughnessMap,mat.metalnessMap],mapas);
    assert(s.vertexShader.includes('vAcabadoPosicion=position'));assert(s.fragmentShader.includes('diffuseColor.rgb=acabadoColor'));
    let disposed=0;s.uniforms.uAcabadoMarcas.value.addEventListener('dispose',()=>disposed++);
    h.liberar();assert.equal(disposed,0,'el otro avión mantiene su atlas');assert.equal(mat.onBeforeCompile,previo);
    assert.equal(s.uniforms.uAcabadoMarcas.value,null,'el programa liberado no retiene el canvas');
    j.liberar();j.liberar();assert.equal(disposed,1);assert.equal(disposedMaterial,0,'los materiales pertenecen al motor');
    assert.equal(A.metricas(T).texturas,0);
});

test('editar muchas veces libera la textura anterior y no anida inyecciones de shader',t=>{
    lienzoFalso(t);const a=avion();let ultima,uniformesPrevios;
    for(let i=0;i<160;i++){
        ultima=A.aplicar(T,a,'NAVE_F35',0x3399ff,{esquema:'ESQUEMA_CIRCUITO',sticker:'STICKER_RAYO',texto:'PILOTO '+i});
        assert.equal(A.metricas(T).texturas,1);assert.equal(A.metricas(T).referencias,1);
        const s=shader(a.children[0].material);
        if(uniformesPrevios)assert.equal(s.uniforms.uAcabadoMarcas,uniformesPrevios.uAcabadoMarcas,'el programa cacheado recibe el atlas nuevo');
        uniformesPrevios=s.uniforms;
        assert.equal(s.fragmentShader.split('vec3 acabadoColor(').length,2);
    }
    ultima.liberar();assert.equal(A.metricas(T).texturas,0);
});

test('patrones cambian por uniforme con un mismo programa y caché acotada',t=>{
    lienzoFalso(t);const recursos=[],keys=[];
    for(const articulo of A.catalogo.filter(a=>a.categoria==='Esquema')){
        const a=avion();recursos.push(A.aplicar(T,a,'NAVE_F22',0xff4500,{esquema:articulo.id,sticker:'STICKER_INTI',texto:'VUELO'}));
        keys.push(a.children[0].material.customProgramCacheKey());
    }
    assert.equal(new Set(keys).size,1);
    for(let i=0;i<70;i++){const a=avion();recursos.push(A.aplicar(T,a,'NAVE_J20',0xff00cc,{sticker:'STICKER_GARRA',texto:'ID '+i}));}
    assert.equal(A.metricas(T).texturas,A.metricas(T).limiteCache);
    recursos.forEach(r=>r.liberar());assert.equal(A.metricas(T).texturas,0);
});
