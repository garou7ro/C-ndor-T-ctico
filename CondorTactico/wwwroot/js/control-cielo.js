// Simulación autoritativa sin DOM: 60 Hz, cuatro pilotos y un pool fijo de proyectiles.
(function(r,f){if(typeof module==='object'&&module.exports)module.exports=f(require('../lib/three.min.js'),require('./equilibrio.js'),require('./pilotaje.js'),require('./vuelo3d.js'));else r.ControlCielo=f(r.THREE,r.EquilibrioCondor,r.PilotajeCondor,r.VueloCondor);})(typeof window!=='undefined'?window:globalThis,function(T,E,P,V){
 'use strict';
 const PASO=1/60,MAX_BALAS=256,VERSION=2,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const centros=[[0,350,0],[-450,410,-250],[450,410,250]];
 const mapas=Object.freeze([
  {id:1,nombre:'Kuntur · Santuario del viento',color:0x45efcf,cielo:0x7ea4c4,suelo:0x284a43,roca:0x657c66,orbita:false,obstaculos:[[-330,0,380,95,540],[330,0,-380,95,540],[-650,0,-200,70,290],[650,0,200,70,290]]},
  {id:2,nombre:'Inti · Agujas del glaciar',color:0x8ce8ff,cielo:0xb4d9e9,suelo:0x688ca1,roca:0xa3d8e7,orbita:false,obstaculos:[[-290,0,300,65,600],[290,0,-300,65,600],[-650,0,-450,100,380],[650,0,450,100,380],[-850,0,160,45,460],[850,0,-160,45,460]]},
  {id:3,nombre:'Supay · Anillo orbital',color:0xf9b75a,cielo:0x030719,suelo:0x101c35,roca:0x445779,orbita:true,obstaculos:[[-350,0,350,80,640],[350,0,-350,80,640],[-700,0,-300,105,360],[700,0,300,105,360]]}
 ].map(m=>Object.freeze({...m,obstaculos:Object.freeze(m.obstaculos.map((c,i)=>Object.freeze([...c,m.id===2?.08:m.id===1?.78:.72,m.id===2?6:m.id===1?12:8,i*Math.PI/12])))})));
 const mapa=id=>mapas.find(m=>m.id===id)||mapas[0];
 const entradaVacia=()=>({giro:0,cabeceo:0,alabeo:0,turbo:false,freno:false,disparo:false,tonel:0,poder:0,seq:0});
 function sanearEntrada(x){
  if(!x||typeof x!=='object'||!Number.isSafeInteger(x.seq)||x.seq<1||x.seq>2147483647)return null;
  const e=entradaVacia();e.seq=x.seq;
  for(const k of ['giro','cabeceo','alabeo']){if(!Number.isFinite(x[k]))return null;e[k]=clamp(x[k],-1,1);}
  for(const k of ['turbo','freno','disparo']){if(typeof x[k]!=='boolean')return null;e[k]=x[k];}
  for(const k of ['tonel','poder']){if(!Number.isSafeInteger(x[k])||x[k]<0||x[k]>2147483647)return null;e[k]=x[k];}
  return e;
 }
 function distanciaSegmento(a,b,p){const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z,d=x*x+y*y+z*z,t=d?clamp(((p.x-a.x)*x+(p.y-a.y)*y+(p.z-a.z)*z)/d,0,1):0;return Math.hypot(a.x+x*t-p.x,a.y+y*t-p.y,a.z+z*t-p.z);}
 function intervaloCirculo(x,z,dx,dz,r){const a=dx*dx+dz*dz,c=x*x+z*z-r*r;if(a<1e-12)return c<=0?[-Infinity,Infinity]:null;const b=x*dx+z*dz,d=b*b-a*c;if(d<0)return null;const raiz=Math.sqrt(d);return [(-b-raiz)/a,(-b+raiz)/a];}
 function impactoEsfera(a,b,p,r){const x=a.x-p.x,y=a.y-p.y,z=a.z-p.z,dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,c=x*x+y*y+z*z-r*r;if(c<=0)return 0;const aa=dx*dx+dy*dy+dz*dz;if(aa<1e-12)return null;const bb=x*dx+y*dy+z*dz,d=bb*bb-aa*c;if(d<0)return null;const t=(-bb-Math.sqrt(d))/aa;return t>=0&&t<=1?t:null;}
 function tiempoChoque(a,b,m,radio=9){
  let primero=Infinity;const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
  if(a.y<radio||a.y>1100||Math.hypot(a.x,a.z)>1600)return 0;
  if(b.y<radio)primero=Math.min(primero,(radio-a.y)/dy);if(b.y>1100)primero=Math.min(primero,(1100-a.y)/dy);
  if(Math.hypot(b.x,b.z)>1600){const t=intervaloCirculo(a.x,a.z,dx,dz,1600);if(t)primero=Math.min(primero,t[1]);}
  for(const c of m.obstaculos){
   // Recorte por las caras del mismo tronco de prisma que se dibuja en Three.js.
   let lo=0,hi=1,fuera=false;const n=c[6]||32,ratio=c[5]??1,apotema=c[3]*Math.cos(Math.PI/n),pendiente=apotema*(ratio-1)/c[4],inflado=radio*Math.sqrt(1+pendiente*pendiente);
   function plano(nx,ny,nz,limite){const origen=nx*(a.x-c[0])+ny*a.y+nz*(a.z-c[2]),d=nx*dx+ny*dy+nz*dz,t=limite-origen;if(Math.abs(d)<1e-10){if(t<0)fuera=true;return;}if(d>0)hi=Math.min(hi,t/d);else lo=Math.max(lo,t/d);if(lo>hi)fuera=true;}
   plano(0,-1,0,radio);plano(0,1,0,c[4]+radio);
   for(let k=0;k<n&&!fuera;k++){const ang=(k+.5)*Math.PI*2/n+(c[7]||0);plano(Math.sin(ang),-pendiente,Math.cos(ang),apotema+inflado);}
   if(!fuera&&lo<=hi)primero=Math.min(primero,lo);
  }
  return primero===Infinity?null:primero;
 }
 const choque=(a,b,m,radio=9)=>tiempoChoque(a,b,m,radio)!==null;
 function asistir(p,e){
  const ajustada={...e},radio=Math.hypot(p.pos.x,p.pos.z);
  if(radio>1250){const fwd=new T.Vector3(0,0,-1).applyQuaternion(p.quat);let ang=Math.atan2(-p.pos.x,-p.pos.z)-Math.atan2(fwd.x,fwd.z);ang=Math.atan2(Math.sin(ang),Math.cos(ang));ajustada.giro=clamp(-ang*2,-1,1);}
  if(p.pos.y>930)ajustada.cabeceo=-.5;if(p.pos.y<120)ajustada.cabeceo=.5;return ajustada;
 }
 function crear(opciones={}){
  const m=mapa(Number(opciones.mapa)),fisica=V.crear(T,P),pilotos=Array(4).fill(null),puntos=[0,0];
  const balas={activo:new Uint8Array(MAX_BALAS),dueno:new Uint8Array(MAX_BALAS),id:new Uint32Array(MAX_BALAS),vida:new Float32Array(MAX_BALAS),dano:new Float32Array(MAX_BALAS),pos:new Float64Array(MAX_BALAS*3),prev:new Float64Array(MAX_BALAS*3),vel:new Float64Array(MAX_BALAS*3)};
  const fwd=new T.Vector3(),der=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3(),rel=new T.Vector3(),cero=new T.Vector3();
  let tick=0,fase='espera',reloj=0,zona=0,propietario=0,disputada=false,idBala=0,ganador=0,motivo='',eventos=[],contadorEvento=0,tiempoCombate=0;
  function evento(tipo,datos={}){eventos.push({id:++contadorEvento,tick,tipo,...datos});if(eventos.length>32)eventos.shift();}
  function aparecer(p){const lado=p.equipo===1?-1:1;p.pos.set(lado*1000,350,(Math.floor(p.id/2)?1:-1)*90);p.prev.copy(p.pos);p.quat.setFromUnitVectors(new T.Vector3(0,0,-1),new T.Vector3(-lado,0,0));p.vel=p.perfil.crucero;p.vida=p.vidaMax;p.escudo=p.escudoMax;p.muerto=false;p.reaparicion=0;p.invulnerable=3;p.tonel=p.cooldownTonel=p.cooldownDisparo=p.escudoActivo=0;p.entrada=entradaVacia();p.ultimaEntrada=tick;p.recibido=tick;P.restablecer(p);}
  function unir(datos={}){
   if(!['espera','salida'].includes(fase))return null;
   const id=pilotos.indexOf(null);if(id<0)return null;const n=E.nave(datos.nave),p={...n,nave:n.id,id,equipo:1+id%2,nombre:String(datos.nombre||'Piloto').replace(/[\u0000-\u001f<>]/g,'').slice(0,24),bot:!!datos.bot,color:Number.isInteger(datos.color)?datos.color&0xffffff:0x00dcff,personalizacion:datos.personalizacion||{},poderId:E.poder(datos.poder),pos:new T.Vector3(),prev:new T.Vector3(),quat:new T.Quaternion(),bajas:0,muertes:0,segundosZona:0,disparos:0,impactos:0,cargaPoder:100,conectado:true,desconexion:0,seq:0,ack:0,ultimoTonel:0,ultimoPoder:0};
   pilotos[id]=p;aparecer(p);evento('alta',{piloto:id});return id;
  }
  function retirar(id){if(!['espera','salida'].includes(fase)||!pilotos[id])return false;pilotos[id]=null;fase='espera';reloj=0;evento('salidaPiloto',{piloto:id});return true;}
  function conectar(id,valor){const p=pilotos[id];if(!p||p.bot||fase==='final')return false;p.conectado=!!valor;p.desconexion=tick;p.entrada=entradaVacia();p.ultimaEntrada=tick;return true;}
  function recibir(id,x){const p=pilotos[id],e=sanearEntrada(x);if(!p||p.bot||!p.conectado||!e||e.seq<=p.seq)return false;p.entrada=e;p.seq=e.seq;p.ultimaEntrada=tick;return true;}
  function terminar(razon,forzado){if(fase==='final')return;fase='final';motivo=razon;ganador=forzado??(puntos[0]===puntos[1]?0:puntos[0]>puntos[1]?1:2);evento('final',{ganador,motivo});}
  function morir(p,dueno,causa){if(p.muerto)return;p.muerto=true;p.vida=0;p.muertes++;p.reaparicion=3;p.entrada=entradaVacia();if(dueno&&dueno.equipo!==p.equipo){dueno.bajas++;puntos[dueno.equipo-1]+=5;}evento('baja',{piloto:p.id,atacante:dueno?dueno.id:-1,causa});}
  function dano(p,cantidad,dueno){if(p.muerto||p.invulnerable>0||p.tonel>0)return false;cantidad*=p.escudoActivo>0?.5:1;const esc=Math.min(p.escudo,cantidad);p.escudo-=esc;p.vida-=cantidad-esc;p.recibido=tick;if(p.vida<=0)morir(p,dueno,'laser');return true;}
  function disparar(p){if(p.cooldownDisparo>0)return;p.cooldownDisparo=p.perfil.cadencia;fwd.set(0,0,-1).applyQuaternion(p.quat);der.set(1,0,0).applyQuaternion(p.quat);let emitidos=0;
   for(let k=0;k<p.perfil.laseres;k++){const i=balas.activo.indexOf(0);if(i<0)break;const j=i*3;balas.activo[i]=1;balas.id[i]=++idBala;balas.dueno[i]=p.id;balas.vida[i]=1.3;balas.dano[i]=p.dano;const offset=(k-(p.perfil.laseres-1)/2)*3;
    for(let q=0;q<3;q++){const eje=['x','y','z'][q];balas.pos[j+q]=p.pos[eje]+fwd[eje]*12+der[eje]*offset;balas.prev[j+q]=balas.pos[j+q];balas.vel[j+q]=fwd[eje]*(650+p.vel);}emitidos++;}
   p.disparos+=emitidos;
  }
  function poder(p){if(p.cargaPoder<100)return;
   if(p.poderId==='PODER_ESCUDO')p.escudoActivo=2;
   else if(p.poderId==='PODER_EMP'){
    for(const o of pilotos)if(o&&!o.muerto&&o.equipo!==p.equipo&&o.pos.distanceTo(p.pos)<180&&o.invulnerable<=0)o.escudo=Math.max(0,o.escudo-40);
    for(let i=0;i<MAX_BALAS;i++)if(balas.activo[i]&&pilotos[balas.dueno[i]].equipo!==p.equipo){a.fromArray(balas.pos,i*3);if(a.distanceTo(p.pos)<180)balas.activo[i]=0;}
   }else{fwd.set(0,0,-1).applyQuaternion(p.quat);b.copy(p.pos).addScaledVector(fwd,140);if(choque(p.pos,b,m)){evento('saltoBloqueado',{piloto:p.id});return;}p.pos.copy(b);}
   p.cargaPoder=0;evento('poder',{piloto:p.id,poder:p.poderId});
  }
  function entradaBot(p){
   const z=centros[zona],objetivo=a.set(z[0]+Math.cos(tick/90+p.id*1.57)*90,z[1]+Math.sin(tick/120+p.id)*40,z[2]+Math.sin(tick/90+p.id*1.57)*90);
   let enemigo=null,dist=700;for(const o of pilotos)if(o&&!o.muerto&&o.equipo!==p.equipo){const d=p.pos.distanceTo(o.pos);if(d<dist){dist=d;enemigo=o;}}
   if(enemigo&&p.pos.distanceTo(objetivo)<500&&((p.id>=2&&dist<450)||enemigo.pos.distanceTo(b.fromArray(z))<180))objetivo.copy(enemigo.pos);
   fwd.set(0,0,-1).applyQuaternion(p.quat);const dir=b.copy(objetivo).sub(p.pos).normalize();let ang=Math.atan2(dir.x,dir.z)-Math.atan2(fwd.x,fwd.z);while(ang>Math.PI)ang-=2*Math.PI;while(ang<-Math.PI)ang+=2*Math.PI;
   const e=entradaVacia();e.giro=clamp(-ang*2,-1,1);e.cabeceo=clamp((dir.y-fwd.y)*3,-1,1);e.freno=p.pos.distanceTo(objetivo)<220;e.turbo=p.pos.distanceTo(objetivo)>600&&p.turbo>.3;
   e.disparo=!!enemigo&&fwd.dot(b.copy(enemigo.pos).sub(p.pos).normalize())>.992;e.poder=dist<180?Math.floor(tick/1200)+1:0;return e;
  }
  function paso(){
   if(fase==='final')return;tick++;
   if(fase==='espera'){if(pilotos.every(Boolean)&&pilotos.every(p=>p.conectado)){fase='salida';reloj=3;evento('salida');}return;}
   if(fase==='salida'){if(pilotos.some(p=>!p||!p.conectado)){fase='espera';reloj=0;return;}reloj-=PASO;if(reloj<=0){fase='combate';reloj=E.duracion;evento('combate');}return;}
   tiempoCombate+=PASO;reloj=Math.max(0,reloj-PASO);zona=Math.floor(tiempoCombate/70)%3;
   const ausentes=pilotos.filter(p=>p&&!p.bot&&!p.conectado&&tick-p.desconexion>1800);
   if(ausentes.length){const equipos=new Set(ausentes.map(p=>p.equipo));terminar('abandono',equipos.size===2?0:3-ausentes[0].equipo);return;}
   for(const p of pilotos){if(!p)continue;
    if(p.muerto){p.reaparicion-=PASO;if(p.reaparicion<=0)aparecer(p);continue;}
    p.prev.copy(p.pos);p.invulnerable=Math.max(0,p.invulnerable-PASO);p.cooldownDisparo=Math.max(0,p.cooldownDisparo-PASO);p.escudoActivo=Math.max(0,p.escudoActivo-PASO);p.cargaPoder=Math.min(100,p.cargaPoder+PASO*5*p.perfil.factorCarga);
    if(p.perfil.regenEscudo&&tick-p.recibido>300)p.escudo=Math.min(p.escudoMax,p.escudo+PASO*p.perfil.regenEscudo);
    const e=p.bot?entradaBot(p):tick-p.ultimaEntrada<=15&&p.conectado?p.entrada:entradaVacia(),ajustada=asistir(p,e);
    p.ack=p.seq;
    if(e.tonel>p.ultimoTonel){p.ultimoTonel=e.tonel;fisica.tonel(p,Math.sign(e.alabeo)||Math.sign(e.giro)||1);}
    if(e.poder>p.ultimoPoder){p.ultimoPoder=e.poder;poder(p);}
    fisica.simular(p,ajustada,PASO);
    if(choque(p.prev,p.pos,m)){morir(p,null,'colision');continue;}if(e.disparo)disparar(p);
   }
   for(let i=0;i<MAX_BALAS;i++)if(balas.activo[i]){
    const j=i*3,dueno=pilotos[balas.dueno[i]];a.fromArray(balas.pos,j);balas.prev.set(balas.pos.subarray(j,j+3),j);
    for(let q=0;q<3;q++)balas.pos[j+q]+=balas.vel[j+q]*PASO;b.fromArray(balas.pos,j);balas.vida[i]-=PASO;
    if(balas.vida[i]<=0){balas.activo[i]=0;continue;}
    const pared=tiempoChoque(a,b,m,1);let primero=pared??Infinity,victima=null;
    for(const p of pilotos)if(p&&!p.muerto&&p.equipo!==dueno.equipo){
     rel.copy(a).sub(p.prev);fwd.copy(b).sub(p.pos);const t=impactoEsfera(rel,fwd,cero,9);
     if(t!==null&&t<primero){primero=t;victima=p;}
    }
    if(victima){if(dano(victima,balas.dano[i],dueno))dueno.impactos++;balas.activo[i]=0;}
    else if(pared!==null)balas.activo[i]=0;
   }
   const z=centros[zona],en=[0,0];a.fromArray(z);for(const p of pilotos)if(p&&!p.muerto&&p.invulnerable<=0&&p.conectado&&p.pos.distanceTo(a)<=E.radioZona)en[p.equipo-1]++;
   disputada=en[0]>0&&en[1]>0;propietario=disputada||(!en[0]&&!en[1])?0:en[0]?1:2;
   if(propietario)puntos[propietario-1]+=PASO;for(const p of pilotos)if(p&&!p.muerto&&p.invulnerable<=0&&p.conectado&&p.pos.distanceTo(a)<=E.radioZona)p.segundosZona+=PASO;
   if(Math.max(...puntos)>=E.meta)terminar('objetivo');
   else if(fase==='prorroga'&&Math.abs(puntos[0]-puntos[1])>.001)terminar('prorroga');
   else if(reloj<=0){if(fase==='combate'&&Math.abs(puntos[0]-puntos[1])<.001){fase='prorroga';reloj=30;evento('prorroga');}else terminar('tiempo');}
  }
  function foto(){
   const proyectiles=[];for(let i=0;i<MAX_BALAS;i++)if(balas.activo[i])proyectiles.push({id:balas.id[i],dueno:balas.dueno[i],pos:Array.from(balas.pos.subarray(i*3,i*3+3)),vel:Array.from(balas.vel.subarray(i*3,i*3+3))});
   return {version:VERSION,tick,fase,reloj,mapa:m.id,zona,siguienteZona:(zona+1)%3,cambioZona:70-tiempoCombate%70,propietario,disputada,puntos:puntos.slice(),ganador,motivo,eventos:eventos.slice(),pilotos:pilotos.filter(Boolean).map(p=>({id:p.id,nave:p.nave,nombre:p.nombre,equipo:p.equipo,bot:p.bot,color:p.color,personalizacion:p.personalizacion,poderId:p.poderId,conectado:p.conectado,pos:p.pos.toArray(),quat:p.quat.toArray(),vel:p.vel,vida:p.vida,vidaMax:p.vidaMax,escudo:p.escudo,escudoMax:p.escudoMax,energia:p.turbo,turboActivo:p.turboActivo,turboSolicitado:p.turboSolicitado,bloqueoTurbo:p.bloqueoTurbo,recuperacionEnergia:p.recuperacionEnergia,tonel:p.tonel,dirTonel:p.dirTonel,cooldownTonel:p.cooldownTonel,invulnerable:p.invulnerable,escudoActivo:p.escudoActivo,cargaPoder:p.cargaPoder,muerto:p.muerto,reaparicion:p.reaparicion,bajas:p.bajas,muertes:p.muertes,segundosZona:p.segundosZona,disparos:p.disparos,impactos:p.impactos,ack:p.ack,ultimoTonel:p.ultimoTonel,ultimoPoder:p.ultimoPoder})),proyectiles};
  }
  function abandonar(id){const p=pilotos[id];if(p)terminar('abandono',3-p.equipo);}
  return Object.freeze({unir,retirar,conectar,recibir,paso,foto,abandonar});
 }
 return Object.freeze({crear,mapas,mapa,centros:Object.freeze(centros.map(Object.freeze)),PASO,MAX_BALAS,VERSION,impactoEsfera,tiempoChoque,asistir,sanearEntrada,distanciaSegmento,choque});
});
