const test=require('node:test'),assert=require('node:assert/strict'),C=require('../../CondorTactico/wwwroot/js/control-cielo.js'),P=require('../../CondorTactico/wwwroot/js/protocolo-control.js');
function foto(){const c=C.crear();for(let i=0;i<4;i++)c.unir({nombre:'Piloto '+i,nave:i===0?'NAVE_B2':'NAVE_F35',bot:i>0});for(let i=0;i<600;i++)c.paso();return c.foto();}
test('estado binario conserva pilotos, recursos y proyectiles con presupuesto limitado',()=>{
 const f=foto(),bin=P.codificar(f),d=P.decodificar(bin,P.plantilla(f));assert(bin.byteLength<=8672);assert.equal(d.tick,f.tick);assert.equal(d.fase,f.fase);assert.equal(d.pilotos.length,4);
 for(let i=0;i<4;i++){const p=f.pilotos[i],q=d.pilotos[i];assert.equal(q.nave,p.nave);assert.equal(q.nombre,p.nombre);assert.equal(q.ack,p.ack);for(const k of ['vida','escudo','energia','vel','reaparicion','cooldownTonel'])assert(Math.abs(p[k]-q[k])<.0001);for(let j=0;j<3;j++)assert(Math.abs(p.pos[j]-q.pos[j])<.0002);}
 assert.equal(d.proyectiles.length,f.proyectiles.length);
});
test('rechaza estados truncados, pilotos repetidos, números no finitos y versiones incompatibles',()=>{
 const f=foto(),bin=P.codificar(f),meta=P.plantilla(f);assert.throws(()=>P.decodificar(bin.slice(0,-1),meta));
 for(const [offset,tipo,valor]of [[4,'setUint8',99],[5,'setUint8',5],[64+104,'setUint8',0],[64+8,'setFloat32',NaN]]){const copia=bin.slice(0);new DataView(copia)[tipo](offset,valor,true);assert.throws(()=>P.decodificar(copia,meta));}
 assert.throws(()=>P.decodificar(bin,[]));
});
test('cada estado es inmutable para la emisión asíncrona de WebSocket',()=>{const f=foto(),a=P.codificar(f),copia=new Uint8Array(a).slice();f.pilotos[0].vida=0;P.codificar(f);assert.deepEqual(new Uint8Array(a),copia);});
