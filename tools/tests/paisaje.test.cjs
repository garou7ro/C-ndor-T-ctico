const {test}=require('node:test'),assert=require('node:assert/strict');
const P=require('../../CondorTactico/wwwroot/js/paisaje-realista.js'),T=require('../../CondorTactico/wwwroot/lib/three.min.js');
const mundo=()=>({bioma:{nombre:'Lago Titicaca',alturaMax:180,agua:{y:120}},semilla:1074,idBioma:1,titicaca:true});
test('costa de Titicaca deja un lago central y orillas distintas; altura es continua y determinista',()=>{
 const m=mundo();assert(P.altura(m,0,0)<120);assert(P.altura(m,1300,0)>120);assert(P.altura(m,1300,0)!==P.altura(m,-1300,0));
 for(let x=-1300;x<=1300;x+=137)for(let z=-1300;z<=1300;z+=173){const h=P.altura(m,x,z);assert(Number.isFinite(h));assert.equal(h,P.altura(m,x,z));assert(Math.abs(P.altura(m,x+.001,z)-h)<.05);}
});
test('malla y colisión interpolan los mismos triángulos, con presupuesto acotado',()=>{
 const m=mundo(),a=P.crear(T,m),g=a.terreno.geometry,vs=g.attributes.position,ids=g.index.array;
 for(let i=0;i<ids.length;i+=601*3){const ia=ids[i],ib=ids[i+1],ic=ids[i+2],x=(vs.getX(ia)+vs.getX(ib)+vs.getX(ic))/3,z=(vs.getZ(ia)+vs.getZ(ib)+vs.getZ(ic))/3,y=(vs.getY(ia)+vs.getY(ib)+vs.getY(ic))/3;assert(Math.abs(P.altura(m,x,z)-y)<.02);}
 const d=a.diagnostico();assert(d.triangulosTerreno<100000);assert(d.triangulosHorizonte<40000);assert(d.llamadas<=6);
 a.actualizar(.1,null,{reducirMovimiento:true},'baja');assert.equal(a.diagnostico().tiempo,0);a.actualizar(.1,null,{},'ultra');assert.equal(a.diagnostico().tiempo,.1);
 a.liberar();a.liberar();assert.equal(a.grupo.children.length,0);assert.equal(a.diagnostico().liberado,true);
});
test('espacio conserva ruta sin paisaje terrestre',()=>{const m={bioma:{espacio:true}};assert.equal(P.crear(T,m),null);assert.equal(P.altura(m,0,0),-100000);});
