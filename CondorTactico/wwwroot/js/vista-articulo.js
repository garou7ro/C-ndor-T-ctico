// Demostraciones de taller sobre el modelo equipado. Recursos propios acotados y disparos del arsenal real.
(function(r,f){if(typeof module==='object'&&module.exports)module.exports=f();else r.VistaArticuloCondor=f();})(typeof window!=='undefined'?window:globalThis,function(){
 'use strict';
 function crear(T,S){
  let actual=null;
  function detener(){if(!actual)return;for(const b of actual.balas)S.liberarProyectil(b.mesh);for(const m of actual.misiles)S.liberarTemporal(m);for(const r of actual.recursos)r.dispose();if(actual.grupo.parent)actual.grupo.parent.remove(actual.grupo);actual=null;}
  function iniciar(config){
   detener();const modelo=S.modelo();if(!modelo||!config||!config.id)return false;
   const grupo=new T.Group();grupo.name='Vista de artículo';const recursos=new Set(),r=Math.max(1.8,Math.min(4.5,S.radio()*.78)),color=config.color??0x00dcff;
   const a=actual={...config,grupo,recursos,r,tiempo:0,balas:[],misiles:[],ondas:[],nodos:[],timerDisparo:0,rafagas:0,finalizada:false,duracion:config.id==='PODER_OVERDRIVE'?6:5.2};
   const propio=x=>{recursos.add(x);return x;},basico=(c,op=.65)=>propio(new T.MeshBasicMaterial({color:c,transparent:true,opacity:op,depthWrite:false,toneMapped:false}));
   const esfera=(c,op)=>{const mat=propio(S.escudo(c,op));if(mat.uniforms?.uTime)mat.uniforms.uTime={value:0};const m=new T.Mesh(propio(new T.SphereGeometry(r,24,16)),mat);grupo.add(m);return m;};
   const aro=(c,radio=r)=>{const m=new T.Mesh(propio(new T.TorusGeometry(radio,.025,6,72)),basico(c));m.rotation.x=Math.PI/2;grupo.add(m);a.ondas.push(m);return m;};
   const id=config.id;
   if(['PODER_EMP','PODER_TERMOBARICO'].includes(id)){for(let k=0;k<3;k++){const m=aro(id==='PODER_EMP'?0x00e5ff:k===1?0xffb800:0xff3d57);m.userData.desfase=k*.16;}S.sonar(id==='PODER_EMP'?'poder_emp':'poder_solar');}
   if(['PODER_ESCUDO','MEJORA_ESCUDO'].includes(id)){a.burbuja=esfera(id==='PODER_ESCUDO'?0x00e676:color,.16);aro(color,r*.95);if(id==='PODER_ESCUDO')S.sonar('poder_escudo');}
   if(id==='MEJORA_BLINDAJE'){a.burbuja=esfera(0xffd28a,.09);a.burbuja.scale.set(1,.48,1);for(let k=0;k<3;k++){const m=aro(0xffd28a,r*(.45+k*.22));m.rotation.x=0;}}
   if(id==='MEJORA_MOTOR'){for(const x of [-.28,.28]){const m=new T.Mesh(propio(new T.ConeGeometry(.22,1.9,16)),basico(color,.7));m.rotation.x=-Math.PI/2;m.position.set(x,0,r*.65);grupo.add(m);a.nodos.push(m);}S.sonar('maniobra');}
   if(id==='MEJORA_ECONOMIA'){const g=propio(new T.CylinderGeometry(.14,.14,.045,12)),mat=basico(0xffc457,.9);for(let k=0;k<10;k++){const m=new T.Mesh(g,mat);grupo.add(m);a.nodos.push(m);}}
   if(id==='PODER_LANZA'){const m=new T.Mesh(propio(new T.CylinderGeometry(.09,.09,r*3.6,12)),basico(0x7cf7ff,.85));m.rotation.x=Math.PI/2;m.position.z=-r*1.9;grupo.add(m);a.rayo=m;a.burbuja=esfera(0x7cf7ff,.055);S.especial('lanza',1);}
   if(id==='PODER_ENJAMBRE'){for(let k=0;k<8;k++){const m=S.misil(0xffab40);m.scale.setScalar(.32);m.rotation.y=Math.PI;grupo.add(m);a.misiles.push(m);}S.especial('misil',1);}
   if(id==='PODER_SINGULARIDAD'){
    const g=new T.Group();g.position.z=-r*1.7;grupo.add(g);const nucleo=new T.Mesh(propio(new T.SphereGeometry(.55,24,16)),propio(new T.MeshBasicMaterial({color:0x07030e})));g.add(nucleo);
    for(const ang of [0,.55]){const m=new T.Mesh(propio(new T.TorusGeometry(.95,.065,8,64)),basico(0xb388ff,.7));m.rotation.x=Math.PI/2+ang;g.add(m);}a.singularidad=g;S.especial('singularidad',1);
   }
   if(id==='PODER_SALTO'){
    const copia=modelo.clone(true),mat=propio(new T.MeshBasicMaterial({color:0x69f0ae,transparent:true,opacity:.2,depthWrite:false,wireframe:true}));
    copia.traverse(n=>{if(n.isMesh)n.material=mat;});copia.position.set(0,0,0);copia.quaternion.identity();copia.scale.setScalar(1);grupo.add(copia);a.holograma=copia;aro(0x69f0ae);S.especial('salto',1);
   }
   modelo.add(grupo);return true;
  }
  function actualizar(dt,opciones={}){
   const a=actual;if(!a)return;dt=Math.max(0,Math.min(.1,dt));a.tiempo+=dt;const fin=a.tiempo>=a.duracion,mover=!opciones.reducirMovimiento,t=a.tiempo,fase=mover?t:1.2;
   a.grupo.visible=!fin;if(fin){if(!a.finalizada){for(const b of a.balas)S.liberarProyectil(b.mesh);a.balas=[];a.finalizada=true;}return;}
   for(const m of a.ondas){const f=((fase-(m.userData.desfase||0))%1.8+1.8)%1.8/1.8;m.scale.setScalar(mover?.6+f*2:1.1);m.material.opacity=opciones.reducirDestellos?.22:Math.max(.02,(1-f)*.6);}
   if(a.burbuja){a.burbuja.rotation.y=mover?t*.12:0;if(a.burbuja.material.uniforms?.uTime)a.burbuja.material.uniforms.uTime.value=opciones.reducirDestellos||!mover?0:t;}
   if(a.rayo){a.rayo.visible=t>1.4;a.rayo.scale.x=a.rayo.scale.z=opciones.reducirDestellos?.7:1;}
   if(a.singularidad){a.singularidad.rotation.z=mover?t*.25:0;a.singularidad.scale.setScalar(.6+Math.min(1,t)*.4);}
   if(a.holograma)a.holograma.position.z=mover?-a.r*Math.min(1,t/1.2)*1.5:-a.r;
   a.misiles.forEach((m,k)=>{const f=(fase*.32+k*.07)%1;m.position.set(Math.sin(k*2.4)*a.r*.4*(1-f),Math.cos(k)*.3,-a.r*.4-f*a.r*2.2);});
   a.nodos.forEach((m,k)=>{if(a.id==='MEJORA_MOTOR'){m.scale.y=1+(mover?Math.sin(t*11)*.08:0)+(a.nivelPrueba||1)*.12;}else{const f=(fase*.35+k*.1)%1,ang=k*2.4;m.position.set(Math.cos(ang)*a.r*(1-f),.8*(1-f),Math.sin(ang)*a.r*(1-f));m.rotation.z=mover?t:0;m.scale.setScalar(.5+f*.5);}});
   if(['PODER_OVERDRIVE','MEJORA_CANON'].includes(a.id)){
    a.timerDisparo-=dt;if(a.timerDisparo<=0&&a.balas.length<18&&(mover||a.rafagas===0)){const perfil=S.perfil(a.nave),factor=(a.stats?.cadencia||1)*(perfil.factorCadencia||1);a.timerDisparo=.16/factor*(a.id==='PODER_OVERDRIVE'?.55:1);
     const n=a.id==='PODER_OVERDRIVE'?3:perfil.laseres||2;for(let k=0;k<n;k++){const mesh=S.proyectil(a.nave,a.color,{longitud:1.35,ancho:.12,sobrecarga:a.id==='PODER_OVERDRIVE',reducirDestellos:!!opciones.reducirDestellos});mesh.position.set((k-(n-1)/2)*.35,0,-a.r*.65);mesh.rotation.y=Math.atan2((k-(n-1)/2)*(a.id==='PODER_OVERDRIVE'?.6:0),-12);grupoSeguro(a.grupo,mesh);a.balas.push({mesh,vida:mover?.55:a.duracion,desvio:(k-(n-1)/2)*(a.id==='PODER_OVERDRIVE'?.6:0)});}a.rafagas++;S.disparo(a.nave,{volumen:.25,sobrecarga:a.id==='PODER_OVERDRIVE'});}
   }
   for(let k=a.balas.length-1;k>=0;k--){const b=a.balas[k];b.vida-=dt;if(mover){b.mesh.position.z-=dt*12;b.mesh.position.x+=b.desvio*dt;}if(b.vida<=0){S.liberarProyectil(b.mesh);a.balas.splice(k,1);}}
  }
  function grupoSeguro(g,m){if(m.parent)m.parent.remove(m);g.add(m);}
  return Object.freeze({iniciar,actualizar,detener,diagnostico:()=>actual?{id:actual.id,nave:actual.nave,tiempo:actual.tiempo,finalizada:actual.finalizada,proyectiles:actual.balas.length,rafagas:actual.rafagas,recursos:actual.recursos.size}:null});
 }
 return Object.freeze({crear});
});
