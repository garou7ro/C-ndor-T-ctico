const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const S=require('../../CondorTactico/wwwroot/js/sonido.js');
test('35 efectos originales finitos, deterministas y con entrada/salida sin continua ni clipping',()=>{
 for(const tipo of S.tipos){
  const p=S.generarPCM(tipo,{},48000);assert(p.length>=2000&&p.length<=48000*4,tipo);assert.equal(p[0],0);assert.equal(p[p.length-1],0);
  let pico=0,suma=0,energia=0;for(const v of p){assert(Number.isFinite(v),tipo);pico=Math.max(pico,Math.abs(v));suma+=v;energia+=v*v;}
  assert(pico>.2&&pico<=.701,tipo+': margen dinámico');assert(Math.sqrt(energia/p.length)>.025,tipo+': audible');assert(Math.abs(suma/p.length)<.015,tipo+': continua acotada');
  assert.deepEqual(p,S.generarPCM(tipo,{},48000),tipo+': reproducible');
 }
 assert.equal(S.generarPCM('desconocido').length,0);assert(S.generarPCM('click',null,NaN).every(Number.isFinite));
});
test('dieciséis perfiles conservan ataques físicos propios y duración corta de cañón',()=>{
 const huellas=new Set();for(const id of Object.keys(S.perfiles)){
  const p=S.generarPCM('disparo',{modeloId:id});assert(p.length<48000*.3);
  const huella=crypto.createHash('sha256').update(Buffer.from(p.buffer)).digest('hex');assert(!huellas.has(huella),id);huellas.add(huella);
 }
 assert.equal(huellas.size,16);assert.equal(S.perfil('ajeno').id,'NAVE_CONDOR_X');
});
test('los impactos y explosiones tienen cuerpo grave; el click ya no es un oscilador tonal agudo',()=>{
 function banda(p,tasa,f){let a=0,b=0;for(let i=0;i<p.length;i++){const ang=2*Math.PI*f*i/tasa;a+=p[i]*Math.cos(ang);b+=p[i]*Math.sin(ang);}return(a*a+b*b)/(p.length*p.length);}
 const explosion=S.generarPCM('explosion_grande');let graves=0,agudos=0;
 for(const f of [40,60,90,130,180,260,360])graves+=banda(explosion,48000,f);
 for(const f of [2500,3300,4300,5200,6400,8000,10000])agudos+=banda(explosion,48000,f);
 assert(graves>agudos*15,'la explosión no queda reducida a siseo agudo');
 const click=S.generarPCM('click');let max=0,total=0;for(let f=200;f<5000;f+=100){const e=banda(click,48000,f);total+=e;max=Math.max(max,e);}assert(max/total<.35,'no hay un pitido único dominante');
});
test('volumen cero no crea contexto, voces, buffers ni motor; destruir es idempotente',()=>{
 const a=S.crear();a.configurar(0);for(let i=0;i<100;i++){assert.equal(a.efecto('explosion'),false);assert.equal(a.motor(true,1,true),false);}assert.equal(a.contexto(),null);assert.equal(a.bus(),null);assert.equal(a.diagnostico().buffers,0);a.pausar();a.continuar();a.destruir();a.destruir();assert.equal(a.efecto('click'),false);
});
