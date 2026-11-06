// Presentación de Control del cielo. La autoridad vive en un trabajador o en el servidor local.
window.ControlCielo3D=(function(){
 'use strict';
 const C=window.ControlCielo,E=window.EquilibrioCondor;
 function crear(config,S){
  const T=S.THREE,grupo=new T.Group(),mapa=C.mapa(config.nivel),aviones=new Map(),balas=new Map(),sonidos=new Map();
  const camAnterior={far:S.camera.far,near:S.camera.near,fov:S.camera.fov,exposicion:S.renderer.toneMappingExposure,sombra:S.luces.sol.castShadow};
  const vec=new T.Vector3(),punto=new T.Vector3(),rumbo=new T.Vector3(),q=new T.Quaternion(),ejeZ=new T.Vector3(0,0,1),camPos=new T.Vector3(),camArriba=new T.Vector3(0,1,0);
  const uniformes={tiempo:{value:0},suave:{value:0},tinte:{value:new T.Color(mapa.color)}};
  let ultimo=null,anterior=null,recibido=0,local=0,pausa=false,terminado=false,destruido=false,tabla=false,secuencia=0,tonel=0,poder=0,acumuladoEntrada=0,reloj=0,estadoRed='Preparando vuelo',transporte=null,temporizadorFin=null,ultimoEvento=0,hudTiempo=0;
  const raiz=document.getElementById('hud-arena');raiz.classList.remove('oculta');
  raiz.innerHTML=`<div id="control-hud"><div class="control-marcador"><b id="control-puntos-a">0</b><div><span id="control-reloj">6:00</span><small>CONTROL DEL CIELO · 120 PT</small></div><b id="control-puntos-b">0</b></div><div class="control-objetivo"><strong id="control-estado">Preparando vuelo</strong><span id="control-ayuda">Ocupa el anillo · 1 pt/s · derribo +5</span><small id="control-red"></small></div><div class="control-reticula" aria-hidden="true">⊕</div><div id="control-baliza" class="control-baliza"></div><canvas id="control-radar" width="180" height="180" aria-label="Radar de equipos y zona"></canvas><div class="control-energia"><span id="control-velocidad"></span><progress id="control-reserva" max="1" value="1" aria-label="Reserva de energía"></progress><small id="control-maniobra"></small></div><div id="control-tabla" class="oculta"></div></div>`;
  const dom={};for(const id of ['puntos-a','puntos-b','reloj','estado','ayuda','red','baliza','radar','velocidad','reserva','maniobra','tabla'])dom[id]=document.getElementById('control-'+id);
  const radar=dom.radar.getContext('2d'),prediccion=window.PrediccionControl.crear(mapa.id);
  function shader(color,orbital=false,montana=false){
   const hielo=mapa.id===2,alta=['alta','ultra'].includes(S.calidadGrafica()),opciones={color,metalness:orbital?.65:hielo?.05:.14,roughness:orbital?.43:hielo?.24:.83,flatShading:!montana};
   const mat=alta?new T.MeshPhysicalMaterial({...opciones,clearcoat:hielo?.7:.12,clearcoatRoughness:.27}):new T.MeshStandardMaterial(opciones);mat.color.convertSRGBToLinear();
   mat.onBeforeCompile=s=>{
    Object.assign(s.uniforms,uniformes,{controlOrbita:{value:orbital?1:0},controlHielo:{value:hielo?1:0},controlDetalle:{value:alta?1:0},controlMontana:{value:montana?1:0}});
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vControlP;varying vec3 vControlN;').replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
      vec4 controlLocal=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      controlLocal=instanceMatrix*controlLocal;
      #endif
      vControlP=(modelMatrix*controlLocal).xyz;vControlN=normalize(mat3(modelMatrix)*objectNormal);`);
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 vControlP;varying vec3 vControlN;uniform float tiempo;uniform float suave;uniform float controlOrbita;uniform float controlHielo;uniform float controlDetalle;uniform float controlMontana;uniform vec3 tinte;
      float controlHash(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
      float controlNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(controlHash(i),controlHash(i+vec3(1,0,0)),f.x),mix(controlHash(i+vec3(0,1,0)),controlHash(i+vec3(1,1,0)),f.x),f.y),mix(mix(controlHash(i+vec3(0,0,1)),controlHash(i+vec3(1,0,1)),f.x),mix(controlHash(i+vec3(0,1,1)),controlHash(i+vec3(1,1,1)),f.x),f.y),f.z);}
      float chakana(vec2 p){p=abs(fract(p)-.5);float d=min(max(p.x-.065,p.y-.19),max(p.x-.19,p.y-.065));d=min(d,max(p.x-.13,p.y-.13));return 1.-smoothstep(-.003,.003,d);}`)
     .replace('#include <color_fragment>',`#include <color_fragment>
      vec3 cp=vControlP;float roca=controlDetalle>.5?controlNoise(cp*.055):.5+.5*sin(cp.x*.013+sin(cp.z*.018)+cp.y*.025);float macro=controlDetalle>.5?controlNoise(cp*.011):roca;float veta=abs(sin(cp.y*.055+macro*7.));float cristal=pow(1.-veta,16.);float junta=smoothstep(.96,1.,sin(cp.y*.16+roca*.7));
      diffuseColor.rgb*=mix(.66,1.16,roca)*mix(1.,.48,junta*(1.-controlHielo));
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.62,.9,1.15)+vec3(.07,.14,.18),controlHielo*cristal);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.68,.73,.78),controlMontana*smoothstep(780.,1250.,cp.y+roca*100.)*(.45+.55*abs(normalize(vControlN).y)));
      float glifo=chakana(cp.xz/420.)*step(.8,abs(normalize(vControlN).y));vec2 rejilla=abs(fract(cp.xz/140.)-.5);float linea=1.-smoothstep(.006,.014,min(rejilla.x,rejilla.y));
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.75,glifo*.5);`)
     .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      totalEmissiveRadiance+=tinte*(cristal*controlHielo*.025+linea*controlOrbita*.035+glifo*.015);`);
   };mat.customProgramCacheKey=()=>`control-pbr-${hielo?1:0}-${orbital?1:0}-${alta?1:0}-${montana?1:0}`;return mat;
  }
  function mesh(geo,mat,pos){const o=new T.Mesh(geo,mat);if(pos)o.position.fromArray(pos);grupo.add(o);return o;}
  // El suelo y las coberturas se construyen desde los mismos datos que usa el servidor.
  mesh(new T.CylinderGeometry(1700,1700,12,128),shader(mapa.suelo,mapa.orbita),[0,-6,0]);
  for(const c of mapa.obstaculos){
   const torre=mesh(new T.CylinderGeometry(c[3]*c[5],c[3],c[4],c[6],12),shader(mapa.roca,mapa.orbita),[c[0],c[4]/2,c[2]]);torre.name='cobertura-'+mapa.id;torre.rotation.y=c[7];
   for(let k=1;k<5;k++){const aro=mesh(new T.TorusGeometry(c[3]*(1+(c[5]-1)*k/5)+.2,.6,4,c[6]),new T.MeshBasicMaterial({color:mapa.color,transparent:true,opacity:.35,toneMapped:false}),[c[0],c[4]*k/5,c[2]]);aro.rotation.x=Math.PI/2;aro.rotation.z=-c[7]+Math.PI/2;}
  }
  const cielo=mesh(new T.SphereGeometry(7000,48,24),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{...uniformes,orbita:{value:mapa.orbita?1:0},fondo:{value:new T.Color(mapa.cielo)}},vertexShader:'varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`precision highp float;uniform float tiempo;uniform float suave;uniform float orbita;uniform vec3 fondo;uniform vec3 tinte;varying vec3 vP;float hash(vec3 p){return fract(sin(dot(p,vec3(43.2,62.1,15.7)))*43758.5);}void main(){vec3 d=normalize(vP);float h=pow(1.-abs(d.y),5.);vec3 c=mix(fondo*.22,fondo,h*.7+.3);float sol=pow(max(0.,dot(d,normalize(vec3(.5,.8,-.3)))),160.);float cortina=pow(max(0.,1.-abs(d.y-.3-sin(d.x*7.+tiempo*.015)*.09)),35.);float estrella=step(.9975,hash(floor(d*1500.)));c+=tinte*cortina*.13+vec3(1.,.82,.55)*sol*(1.-orbita);c+=estrella*orbita*.65;gl_FragColor=vec4(c,1.);}`}));cielo.renderOrder=-10;
  if(mapa.orbita){
   const planeta=mesh(new T.SphereGeometry(1300,48,32),shader(0x16466c,true),[-3200,1600,-4400]);
   const atmosfera=mesh(new T.TorusGeometry(1330,18,8,128),new T.MeshBasicMaterial({color:0x55baff,transparent:true,opacity:.35,toneMapped:false}),planeta.position.toArray());atmosfera.lookAt(S.camera.position);
   const anillo=mesh(new T.TorusGeometry(2800,40,8,192),shader(0x44506e,true),[0,2400,0]);anillo.rotation.x=1.05;
  }else{
   // Cordillera continua de crestas fractales, siempre fuera del volumen jugable.
   const hash=(x,z)=>{let n=Math.imul(x,374761393)^Math.imul(z,668265263)^mapa.id*491;return ((Math.imul(n^(n>>>13),1274126177)>>>0)/4294967295);};
   function ruido(x,z){const i=Math.floor(x),j=Math.floor(z),u=x-i,v=z-j,s=u*u*(3-2*u),t=v*v*(3-2*v);return (hash(i,j)*(1-s)+hash(i+1,j)*s)*(1-t)+(hash(i,j+1)*(1-s)+hash(i+1,j+1)*s)*t;}
   function cresta(x,z){let valor=0,peso=1,norma=0;for(let k=0;k<5;k++){valor+=(1-Math.abs(2*ruido(x,z)-1))*peso;norma+=peso;peso*=.48;x*=2.1;z*=2.1;}return valor/norma;}
   const N=S.calidadGrafica()==='baja'?128:192,R=14,pos=[],uv=[],indices=[];
   for(let j=0;j<=R;j++)for(let i=0;i<=N;i++){const ang=i/N*Math.PI*2,radio=1700+j/R*2900,x=Math.cos(ang)*radio,z=Math.sin(ang)*radio,subida=Math.min(1,j/2),h=(120+Math.pow(cresta(x*.0012,z*.0012),2)*1900)*subida;pos.push(x,h,z);uv.push(i/N,j/R);}
   for(let j=0;j<R;j++)for(let i=0;i<N;i++){const a=j*(N+1)+i,b=a+N+1;indices.push(a,a+1,b,b,a+1,b+1);}
   const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals();mesh(geo,shader(mapa.roca,false,true));
  }
  const zonaGrupo=new T.Group();grupo.add(zonaGrupo);
  const zonaUniformes={...uniformes,color:{value:new T.Color(mapa.color)}};
  const zonaMaterial=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:zonaUniformes,vertexShader:'varying vec3 vP;varying vec3 vN;varying vec3 vV;void main(){vec4 p=modelViewMatrix*vec4(position,1.);vP=position;vN=normalize(normalMatrix*normal);vV=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',fragmentShader:`precision highp float;uniform float tiempo;uniform float suave;uniform vec3 color;varying vec3 vP;varying vec3 vN;varying vec3 vV;void main(){float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),3.);float arco=step(.55,sin(atan(vP.z,vP.x)*12.));float banda=pow(max(0.,cos(vP.y*.04-tiempo*.25)),20.);float a=f*.19+banda*.025*(1.-suave);gl_FragColor=vec4(color*(.8+arco*.35),a);}`});
  const esfera=new T.Mesh(new T.SphereGeometry(E.radioZona,48,24),zonaMaterial);zonaGrupo.add(esfera);
  const anillos=[];for(const y of [-90,0,90]){const aro=new T.Mesh(new T.TorusGeometry(Math.sqrt(E.radioZona**2-y*y),1.1,6,96),new T.MeshBasicMaterial({color:mapa.color,transparent:true,opacity:y===0?.8:.35,toneMapped:false}));aro.rotation.x=Math.PI/2;aro.position.y=y;zonaGrupo.add(aro);anillos.push(aro);}
  const proxima=new T.Mesh(new T.TorusGeometry(E.radioZona,1,4,72),new T.MeshBasicMaterial({color:0xe2ecff,transparent:true,opacity:.2}));proxima.rotation.x=Math.PI/2;grupo.add(proxima);
  S.scene.add(grupo);S.scene.background=new T.Color(mapa.cielo);S.scene.fog=new T.Fog(mapa.cielo,1500,5500);S.camera.near=.5;S.camera.far=9000;S.camera.fov=64;S.camera.up.set(0,1,0);S.camera.updateProjectionMatrix();S.renderer.toneMappingExposure=1;
  S.luces.sol.castShadow=false;S.luces.sol.color.setHex(mapa.orbita?0xc5d8ff:0xffead1);S.luces.sol.intensity=1.3;S.luces.ambiente.color.setHex(mapa.orbita?0x7899ce:0xc4e5ef);S.luces.ambiente.groundColor.setHex(mapa.suelo);S.luces.ambiente.intensity=.8;S.luces.relleno.intensity=.4;S.luces.puntoJugador.intensity=0;
  document.getElementById('hud-badge-mision').textContent='Control del cielo · 2 vs 2';
  document.getElementById('hud-txt-vidas-extra').textContent='Reaparición · 3 s';
  function enviar(d){if(transporte)transporte.enviar(d);}
  function recibirMensaje(d){if(destruido)return;if(d.tipo==='bienvenida'){local=d.local;secuencia=Math.max(secuencia,d.seq||0);estadoRed=d.red||'Práctica con IA';}else if(d.tipo==='estado')estadoRed=d.texto;else if(d.tipo==='foto')aplicarFoto(d.foto);}
  function aplicarFoto(f){
   if(!f||!Array.isArray(f.pilotos)||f.version!==C.VERSION||ultimo&&f.tick<ultimo.tick)return;
   anterior=ultimo;ultimo=f;recibido=performance.now();
   const propio=f.pilotos.find(p=>p.id===local);if(propio)prediccion.recibir(propio,f.tick);
   for(const p of f.pilotos){
    let o=aviones.get(p.id);if(!o){const contenedor=new T.Group(),modelo=S.crearModelo(p.nave,p.color,p.personalizacion);modelo.scale.multiplyScalar(2.6);contenedor.add(modelo);grupo.add(contenedor);const etiqueta=document.createElement('span');etiqueta.className='control-piloto';raiz.append(etiqueta);const escudo=new T.Mesh(new T.SphereGeometry(18,24,16),new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{...uniformes,color:{value:new T.Color(p.color)}},vertexShader:'varying vec3 vN;varying vec3 vV;varying vec3 vP;void main(){vec4 p=modelViewMatrix*vec4(position,1.);vP=position;vN=normalize(normalMatrix*normal);vV=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',fragmentShader:'precision highp float;uniform vec3 color;uniform float tiempo;uniform float suave;varying vec3 vN;varying vec3 vV;varying vec3 vP;void main(){float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.);float linea=smoothstep(.97,1.,sin(vP.y*1.4+tiempo*.8*(1.-suave)));gl_FragColor=vec4(color,clamp(f*.22+linea*.05,0.,.25));}'}));contenedor.add(escudo);o={mesh:contenedor,modelo,etiqueta,escudo,nombre:p.nombre,dato:p,sonido:0};aviones.set(p.id,o);}
    o.dato=p;
   }
   for(const [id,o]of aviones)if(!f.pilotos.some(p=>p.id===id)){S.liberarRecursosTemporales(o.modelo);grupo.remove(o.mesh);o.etiqueta.remove();o.escudo.geometry.dispose();o.escudo.material.dispose();aviones.delete(id);}
   const vivos=new Set(f.proyectiles.map(b=>b.id));for(const [id,o]of balas)if(!vivos.has(id)){S.liberarProyectilFirma(o.mesh);balas.delete(id);}
   for(const bala of f.proyectiles){let o=balas.get(bala.id);if(!o){const dueno=f.pilotos.find(p=>p.id===bala.dueno);if(!dueno)continue;const mesh=S.crearProyectilFirma(dueno.nave,dueno.color,{longitud:14,ancho:1.35,amenaza:dueno.equipo!==f.pilotos.find(p=>p.id===local)?.equipo,reducirDestellos:!!S.preferenciasVisuales().reducirDestellos});grupo.add(mesh);o={mesh,dato:bala};balas.set(bala.id,o);
     if(reloj-(sonidos.get(dueno.id)??-1)>.09){const propio=dueno.id===local;vec.fromArray(dueno.pos).sub(S.camera.position);const distancia=vec.length(),pan=propio?0:Math.max(-.8,Math.min(.8,vec.dot(rumbo.set(1,0,0).applyQuaternion(S.camera.quaternion))/Math.max(120,distancia)));if(propio||distancia<900)S.sonarDisparoFirma(dueno.nave,{volumen:propio?1:.30/(1+distancia/180),pan});sonidos.set(dueno.id,reloj);}}
    o.dato=bala;
   }
   for(const ev of f.eventos||[])if(ev.id>ultimoEvento){ultimoEvento=ev.id;if(ev.tipo==='baja'){const p=f.pilotos.find(p=>p.id===ev.piloto);if(p){for(let k=0;k<12;k++)S.emitirParticula(false,...p.pos,Math.sin(k*2.4)*28,Math.cos(k*1.8)*20,Math.cos(k*2.4)*28,.6,3,.1,p.color);S.sonar('explosion');}}if(ev.tipo==='saltoBloqueado'&&ev.piloto===local)S.avisoCombate('Salto bloqueado por cobertura · conserva tu carga','info',2);if(ev.tipo==='poder'){const p=f.pilotos.find(p=>p.id===ev.piloto);if(p){for(let k=0;k<14;k++)S.emitirParticula(false,...p.pos,Math.sin(k)*40,10,Math.cos(k)*40,.5,2,.1,p.color);S.sonar('poder');}}}
   if(f.fase==='final'&&!terminado){terminado=true;temporizadorFin=setTimeout(()=>mostrarResultado(f),900);}
  }
  function mostrarResultado(f){if(destruido)return;const p=f.pilotos.find(p=>p.id===local);if(!p)return;
   const tabla=f.pilotos.map(o=>({nombre:o.nombre,equipo:o.equipo,derribos:o.bajas,muertes:o.muertes,esLocal:o.id===local,esBot:o.bot,posicion:o.equipo===f.ganador?1:f.ganador?2:1}));
   window.InterfazJuego.alTerminarPartida({modalidad:'ControlDelCielo',nivelCampana:mapa.id,victoria:f.ganador===p.equipo,empate:!f.ganador,practica:true,tabla,marcadorEquipos:f.puntos.map(Math.floor).join(' – '),bajas:p.bajas,muertes:p.muertes,disparos:p.disparos,impactos:p.impactos,puntaje:Math.floor(p.segundosZona)*10+p.bajas*50,comboMax:1,estrellas:0,monedasExtra:0,tiempoMisionSegundos:360-Math.ceil(f.reloj),motivoFin:f.motivo,controlCielo:{mapa:mapa.nombre,segundosZona:Math.round(p.segundosZona),autoridad:config.control?.servidor?'Servidor local':'Trabajador local',puntos:f.puntos.map(Math.floor)}});
  }
  function actualizarHud(dt){
   hudTiempo+=dt;if(hudTiempo<.1||!ultimo)return;hudTiempo=0;const f=ultimo,p=f.pilotos.find(p=>p.id===local);if(!p)return;
   dom['puntos-a'].textContent=Math.floor(f.puntos[0]);dom['puntos-b'].textContent=Math.floor(f.puntos[1]);dom.reloj.textContent=`${Math.floor(Math.ceil(f.reloj)/60)}:${(Math.ceil(f.reloj)%60).toString().padStart(2,'0')}`;
   dom.estado.textContent=f.fase==='espera'?'Esperando cuatro pilotos':f.fase==='salida'?`Despegue en ${Math.ceil(f.reloj)}`:f.fase==='prorroga'?'Prórroga · próximo punto decide':p.muerto?`Reapareces en ${Math.ceil(p.reaparicion)} s`:f.disputada?'Zona disputada':f.propietario===p.equipo?'Tu equipo controla la zona':f.propietario?'Recupera el anillo':'Captura el anillo';
   dom.ayuda.textContent=`${mapa.nombre} · zona ${f.zona+1} · rota en ${Math.ceil(f.cambioZona)} s`;dom.red.textContent=estadoRed;dom.velocidad.textContent=`${Math.round(p.vel*3.6)} km/h`;dom.reserva.value=p.energia;
   const entrada=window.EntradaJuego,etiqueta=a=>[...new Set(entrada.etiqueta(a).split(' / ').map(k=>k.replace(/^(Shift|Control|Alt)(Left|Right)$/,'$1').replace('Space','Espacio')))].join(' / ');dom.maniobra.textContent=`${etiqueta('turbo')} Turbo · ${entrada.etiqueta('tonel')} Tonel ${p.cooldownTonel>0?Math.ceil(p.cooldownTonel)+' s':'listo'}`;
   S.actualizarBarras({...p,cargaPoder:p.cargaPoder});
   const nombrePoder={PODER_EMP:'EMP',PODER_ESCUDO:'Escudo',PODER_SALTO:'Salto'}[p.poderId],textoPoder=document.getElementById('hud-txt-poder'),teclaPoder=document.querySelector('#hud-caja-superpoder kbd');
   if(textoPoder)textoPoder.textContent=`${nombrePoder} ${p.cargaPoder>=100?'listo':Math.floor(p.cargaPoder)+'%'}`;if(teclaPoder)teclaPoder.textContent=entrada.etiqueta('poder');
   const z=C.centros[f.zona];punto.fromArray(z).project(S.camera);const atras=vec.fromArray(z).sub(S.camera.position).dot(rumbo.set(0,0,-1).applyQuaternion(S.camera.quaternion))<0;
   dom.baliza.style.left=`${Math.max(8,Math.min(92,(punto.x*.5+.5)*100))}%`;dom.baliza.style.top=`${atras?80:Math.max(18,Math.min(80,(-punto.y*.5+.5)*100))}%`;dom.baliza.textContent=`${atras?'↶ ':''}◇ ${Math.round(vec.fromArray(z).distanceTo(punto.fromArray(p.pos)))} m`;
   radar.clearRect(0,0,180,180);radar.strokeStyle='#537582';radar.beginPath();radar.arc(90,90,86,0,Math.PI*2);radar.stroke();radar.strokeStyle='#f5db78';radar.beginPath();radar.arc(90+z[0]/16,90+z[2]/16,E.radioZona/16,0,Math.PI*2);radar.stroke();
   for(const o of f.pilotos)if(!o.muerto){const x=90+o.pos[0]/16,y=90+o.pos[2]/16;radar.fillStyle=o.id===local?'#fff':o.equipo===p.equipo?'#67ecff':'#ff9857';radar.beginPath();if(o.equipo===p.equipo){radar.moveTo(x,y-4);radar.lineTo(x-3,y+3);radar.lineTo(x+3,y+3);}else radar.rect(x-3,y-3,6,6);radar.fill();}
   for(const [id,o]of aviones){const d=o.dato;vec.fromArray(d.pos).addScaledVector(rumbo.set(0,1,0),20);const distancia=vec.distanceTo(S.camera.position),delante=vec.clone().sub(S.camera.position).dot(rumbo.set(0,0,-1).applyQuaternion(S.camera.quaternion))>0;vec.project(S.camera);const visible=id!==local&&!d.muerto&&distancia<1300&&delante&&Math.abs(vec.x)<.95&&Math.abs(vec.y)<.9;
    o.etiqueta.classList.toggle('oculta',!visible);if(visible){const aliado=d.equipo===p.equipo;o.etiqueta.textContent=`${aliado?'△':'□'} ${d.nombre}`;o.etiqueta.classList.toggle('rival',!aliado);o.etiqueta.style.left=`${(vec.x*.5+.5)*100}%`;o.etiqueta.style.top=`${(-vec.y*.5+.5)*100}%`;}}
   dom.tabla.classList.toggle('oculta',!tabla);if(tabla){dom.tabla.replaceChildren();for(const o of f.pilotos){const fila=document.createElement('div');fila.textContent=`${o.equipo===p.equipo?'△':'□'} ${o.nombre}${o.bot?' · IA':''} · ${o.bajas}/${o.muertes} · ${Math.floor(o.segundosZona)} s zona`;dom.tabla.append(fila);}}
  }
  function actualizar(dt){
   if(destruido)return;dt=Math.min(.1,Math.max(0,dt));reloj+=dt;const pref=S.preferenciasVisuales();if(!pref.reducirMovimiento)uniformes.tiempo.value+=dt;uniformes.suave.value=pref.reducirDestellos?1:0;
   if(!ultimo)return;
   acumuladoEntrada+=dt;let ultimaEntrada=null;
   while(acumuladoEntrada>=C.PASO){acumuladoEntrada-=C.PASO;
    const ent=pausa?{giro:0,cabeceo:0,alabeo:0,turbo:false,freno:false,disparo:false}:S.leerEntrada();ultimaEntrada={...ent,seq:++secuencia,tonel,poder};
    if(['combate','prorroga'].includes(ultimo.fase)&&performance.now()-recibido<250)prediccion.avanzar(ultimaEntrada);
   }
   if(ultimaEntrada)enviar({tipo:'entrada',entrada:ultimaEntrada});
   const desfase=Math.min(.1,(performance.now()-recibido)/1000),alpha=Math.min(1,desfase/.05);
   for(const [id,o]of aviones){const p=o.dato,prev=anterior?.pilotos.find(p=>p.id===id);o.mesh.visible=!p.muerto;o.escudo.visible=p.escudoActivo>0||p.invulnerable>0;
    punto.fromArray(p.pos);q.fromArray(p.quat);if(prev){o.mesh.position.fromArray(prev.pos).lerp(punto,alpha);o.mesh.quaternion.fromArray(prev.quat).slerp(q,alpha);}else{o.mesh.position.copy(punto);o.mesh.quaternion.copy(q);}
    if(id===local&&['combate','prorroga'].includes(ultimo.fase)){const v=prediccion.visual(dt);if(v){o.mesh.position.copy(v.pos);o.mesh.quaternion.copy(v.quat);}}
    // La pintura permanece intacta. El escudo usa la geometría del fuselaje y partículas limitadas.
    if(p.turboActivo&&!pref.reducirDestellos&&reloj-o.sonido>.04){o.sonido=reloj;vec.set(0,0,9).applyQuaternion(o.mesh.quaternion).add(o.mesh.position);S.emitirParticula(false,vec.x,vec.y,vec.z,0,0,0,.2,1.2,0,p.color,.5);}
   }
   for(const o of balas.values()){o.mesh.position.fromArray(o.dato.pos).addScaledVector(vec.fromArray(o.dato.vel),desfase);o.mesh.lookAt(punto.copy(o.mesh.position).add(vec));}
   const p=ultimo.pilotos.find(p=>p.id===local),o=aviones.get(local);if(o){rumbo.set(0,0,1).applyQuaternion(o.mesh.quaternion);punto.copy(o.mesh.position).addScaledVector(rumbo,33).addScaledVector(vec.set(0,1,0),10);if(camPos.lengthSq()===0)camPos.copy(punto);camPos.lerp(punto,1-Math.exp(-dt*8));S.camera.position.copy(camPos);camArriba.lerp(vec.set(0,1,0).applyQuaternion(o.mesh.quaternion),pref.reducirMovimiento?0:1-Math.exp(-dt*2));S.camera.up.copy(camArriba);S.camera.lookAt(punto.copy(o.mesh.position).addScaledVector(rumbo,-120));const fov=pref.reducirMovimiento?64:64+(p?.turboActivo?7:0);S.camera.fov+=(fov-S.camera.fov)*(1-Math.exp(-dt*3));S.camera.updateProjectionMatrix();}
   zonaGrupo.position.fromArray(C.centros[ultimo.zona]);const color=ultimo.disputada?0xfff0a1:ultimo.propietario===p?.equipo?0x63e7ff:ultimo.propietario?0xff915b:mapa.color;zonaUniformes.color.value.setHex(color);for(const a of anillos)a.material.color.setHex(color);proxima.position.fromArray(C.centros[ultimo.siguienteZona]);proxima.visible=ultimo.cambioZona<12;
   S.motorAudio(!p?.muerto&&!pausa,Math.min(1,(p?.vel||0)/180),p?.tonel>0,p?.nave);S.actualizarParticulas(dt);actualizarHud(dt);if(S.registrarPasoSimulacion)S.registrarPasoSimulacion();
  }
  function accion(a,abajo){if(a==='marcador'){tabla=abajo;return true;}if(!abajo)return false;if(a==='pausa'){alternarMenu();return true;}if(pausa||terminado||!ultimo||!['combate','prorroga'].includes(ultimo.fase)||performance.now()-recibido>1000)return false;if(a==='tonel'){tonel++;return true;}if(a==='poder'){poder++;return true;}return false;}
  function alternarMenu(){if(terminado)return;pausa=!pausa;window.EntradaJuego.limpiar();enviar({tipo:'pausa',valor:pausa});window.InterfazJuego.mostrarOverlayPausa(pausa,false,!!config.control?.servidor);}
  function detener(){if(destruido)return;destruido=true;clearTimeout(temporizadorFin);if(transporte)transporte.cerrar();for(const o of balas.values())S.liberarProyectilFirma(o.mesh);balas.clear();for(const o of aviones.values()){S.liberarRecursosTemporales(o.modelo);grupo.remove(o.mesh);o.escudo.geometry.dispose();o.escudo.material.dispose();}aviones.clear();
   grupo.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){for(const m of Array.isArray(o.material)?o.material:[o.material])m.dispose();}});if(grupo.parent)grupo.parent.remove(grupo);raiz.innerHTML='';raiz.classList.add('oculta');S.luces.sol.castShadow=camAnterior.sombra;S.camera.far=camAnterior.far;S.camera.near=camAnterior.near;S.camera.fov=camAnterior.fov;S.camera.up.set(0,1,0);S.camera.updateProjectionMatrix();S.renderer.toneMappingExposure=camAnterior.exposicion;S.motorAudio(false,0,false);}
  function iniciarTransporte(){
   const piloto={nombre:config.multijugador?.nombreLocal||'Piloto',nave:config.modeloId,color:config.colorSkin,personalizacion:config.personalizacion,poder:config.poder};
   if(config.control?.servidor){if(!window.RedControlCondor){estadoRed='Servidor no disponible';return;}transporte=window.RedControlCondor.conectar(config.control.servidor,{mapa:mapa.id,piloto},recibirMensaje);}
   else{const worker=new Worker(new URL('js/control-worker.js',document.baseURI));worker.onmessage=e=>recibirMensaje(e.data);worker.onerror=()=>{estadoRed='No se pudo iniciar la práctica. Vuelve al menú.';dom.estado.textContent=estadoRed;};transporte={enviar:d=>worker.postMessage(d),cerrar:()=>worker.terminate()};worker.postMessage({tipo:'iniciar',mapa:mapa.id,piloto});}
  }
  iniciarTransporte();
  return {actualizar,detener,accion,alternarMenu,finalizar:()=>enviar({tipo:'abandonar'}),terminado:()=>terminado,menuAbierto:()=>pausa,diagnostico:()=>({activo:!destruido,terminado,modalidad:'ControlDelCielo',mapa:mapa.nombre,estadoRed,autoridad:config.control?.servidor?'servidor':'worker',local,simulacion:ultimo,proyectiles:balas.size,aviones:aviones.size,prediccion:prediccion.diagnostico()})};
 }
 return Object.freeze({crear});
})();
