const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),{createRequire}=require('node:module');
const archivo=path.resolve(__dirname,'../../CondorTactico/wwwroot/js/control-cielo.js'),C=require(archivo);
function banco(){const m={exports:{}};vm.runInNewContext(fs.readFileSync(archivo,'utf8').replace('return Object.freeze({unir,','return Object.freeze({_pilotos:pilotos,_balas:balas,_reloj:t=>{reloj=t;},unir,'),{module:m,require:createRequire(archivo)});const c=m.exports.crear();for(let i=0;i<4;i++)c.unir({nombre:'Piloto '+i,nave:'NAVE_CONDOR_X'});for(let i=0;i<182;i++)c.paso();return c;}
const entrada=seq=>({seq,giro:0,cabeceo:0,alabeo:0,turbo:false,freno:false,disparo:false,tonel:0,poder:0});
test('tres mapas simétricos conservan colisiones y pasos de altura',()=>{
 assert.equal(C.mapas.length,3);for(const m of C.mapas){assert(Object.isFrozen(m.obstaculos));for(const c of m.obstaculos){assert(m.obstaculos.some(o=>o[0]===-c[0]&&o[2]===-c[2]));assert(C.choque({x:c[0]-c[3]-30,y:100,z:c[2]},{x:c[0]+c[3]+30,y:100,z:c[2]},m));assert(!C.choque({x:c[0]-c[3]-30,y:c[4]+30,z:c[2]},{x:c[0]+c[3]+30,y:c[4]+30,z:c[2]},m));}}
});
test('autoridad acepta entradas acotadas y rechaza repeticiones, teletransporte y daño declarados',()=>{
 const c=banco(),antes=c.foto().pilotos[0];assert.equal(c.unir({}),null);
 const e={...entrada(1),giro:999,x:999999,vida:999999,dano:99999};assert(c.recibir(0,e));assert(!c.recibir(0,e));assert(!c.recibir(0,{...entrada(2),giro:NaN}));c.paso();
 const p=c.foto().pilotos[0];assert.equal(p.vida,antes.vida);assert(Math.hypot(...p.pos.map((v,i)=>v-antes.pos[i]))<4);assert.equal(p.ack,1);
 for(let i=0;i<60;i++)c.paso();assert.equal(c.foto().pilotos[0].energia,1);
});
test('zona puntúa una vez por equipo, se disputa y excluye protección de aparición',()=>{
 const c=banco(),p=c._pilotos;p.forEach((o,i)=>{o.pos.set(i===0?0:1000,350,i*40);o.prev.copy(o.pos);o.invulnerable=0;});
 for(let i=0;i<60;i++)c.paso();const solo=c.foto().puntos[0];assert(solo>.95&&solo<1.05);
 p[2].pos.set(20,350,0);for(let i=0;i<30;i++)c.paso();assert(Math.abs(c.foto().puntos[0]-solo-.5)<1e-6);
 p[1].pos.set(0,350,0);p[1].invulnerable=3;c.paso();assert.equal(c.foto().disputada,false);p[1].invulnerable=0;const antes=c.foto().puntos[0];for(let i=0;i<30;i++)c.paso();assert.equal(c.foto().disputada,true);assert.equal(c.foto().puntos[0],antes);
});
test('tonel y poderes consumen reservas y no admiten repetir el mismo comando',()=>{
 const c=banco(),p=c._pilotos[0];p.invulnerable=0;assert(c.recibir(0,{...entrada(1),tonel:1,poder:1}));c.paso();assert(p.tonel>0);assert(p.turbo<.77);assert(p.cargaPoder<1);
 p.cargaPoder=100;p.cooldownTonel=0;p.tonel=0;assert(c.recibir(0,{...entrada(2),tonel:1,poder:1}));c.paso();assert.equal(p.tonel,0);assert.equal(p.cargaPoder,100);
});
test('barrido continuo resuelve impactos, derribo único y cinco puntos del atacante',()=>{
 const c=banco(),p=c._pilotos,b=c._balas;p[0].invulnerable=p[1].invulnerable=0;p[1].pos.set(0,350,0);p[1].prev.copy(p[1].pos);p[1].vida=1;p[1].escudo=0;
 b.activo[0]=1;b.dueno[0]=0;b.vida[0]=1;b.dano[0]=10;b.pos.set([0,350,30]);b.vel.set([0,0,-3600]);c.paso();assert(p[1].muerto);assert.equal(p[0].bajas,1);assert.equal(c.foto().puntos[0],5);c.paso();assert.equal(p[0].bajas,1);
});
test('partida sin ventaja acaba con prórroga limitada y el abandono se decide en la autoridad',()=>{
 const c=banco();c._reloj(.001);for(const p of c._pilotos){p.muerto=true;p.reaparicion=100;}c.paso();assert.equal(c.foto().fase,'prorroga');for(let i=0;i<1801;i++)c.paso();const f=c.foto();assert.equal(f.fase,'final');assert.equal(f.ganador,0);assert(f.tick<=60*394);assert(f.proyectiles.length<=C.MAX_BALAS);
 const d=banco();d.conectar(0,false);d.conectar(2,false);for(let i=0;i<1810;i++)d.paso();assert.equal(d.foto().ganador,2);assert.equal(d.foto().motivo,'abandono');
});
test('aguja de hielo deja libre el espacio exterior a su punta y conserva el núcleo sólido',()=>{
 const m=C.mapa(2),c=m.obstaculos[0],libre={x:c[0]+35,y:c[4]-50,z:c[2]},nucleo={x:c[0],y:c[4]-50,z:c[2]};assert.equal(C.choque(libre,libre,m,1),false);assert.equal(C.choque(nucleo,nucleo,m,1),true);
});
test('salto bloqueado conserva la carga y una desconexión individual no deja una partida desigual',()=>{
 const T=require('../../CondorTactico/wwwroot/lib/three.min.js'),c=banco(),p=c._pilotos[0],roca=C.mapa(1).obstaculos[0];p.pos.set(roca[0]-roca[3]-50,200,roca[2]);p.quat.setFromUnitVectors(new T.Vector3(0,0,-1),new T.Vector3(1,0,0));p.poderId='PODER_SALTO';p.cargaPoder=100;c.recibir(0,{...entrada(1),poder:1});c.paso();assert.equal(p.cargaPoder,100);assert(c.foto().eventos.some(e=>e.tipo==='saltoBloqueado'));
 c.conectar(0,false);for(let i=0;i<1810;i++)c.paso();assert.equal(c.foto().fase,'final');assert.equal(c.foto().ganador,2);
});
