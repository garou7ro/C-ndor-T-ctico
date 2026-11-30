// Bahía Kuntur: hangar de mantenimiento original, construido en metros.
// Materiales PBR y texturas procedurales locales; no contiene recursos de otros juegos.
window.HangarCondor = (function () {
    'use strict';
    function construir(T) {
        const grupo=new T.Group();grupo.name='Hangar Kuntur · mantenimiento';
        const recursos=new Set(),lotes=new Map();let destruido=false;
        const registrar=r=>{recursos.add(r);return r;};
        const color=hex=>new T.Color(hex).convertSRGBToLinear();
        const metal=(hex,roughness=.65,metalness=.35)=>registrar(new T.MeshStandardMaterial({color:color(hex),roughness,metalness}));
        const emision=(hex,intensidad=1)=>registrar(new T.MeshStandardMaterial({color:color(hex),emissive:color(hex),emissiveIntensity:intensidad,roughness:.5,metalness:0}));
        const acero=metal(0x363e44,.6,.6),aceroClaro=metal(0x667078,.55,.5),pared=metal(0x525960,.85,.18);
        const negro=metal(0x1c2022,.8,.08),caucho=metal(0x151719,.95,0),marfil=metal(0xa0a39d,.76,.12);
        const amarillo=metal(0xb39a55,.72,.2),rojo=metal(0x714b40,.73,.18),verde=metal(0x4e594f,.78,.18);
        const vidrio=metal(0x17242d,.28,.55),luminaria=emision(0xf1eddf,1.25),fria=emision(0xb8cbd9,.7);
        const cajaGeo=registrar(new T.BoxGeometry(1,1,1)),cilindroGeo=registrar(new T.CylinderGeometry(1,1,1,12));
        const matriz=new T.Matrix4(),q=new T.Quaternion(),p=new T.Vector3(),escala=new T.Vector3();
        function instancia(geo,mat,x,y,z,w,h,d,rotacion=null){
            let porMat=lotes.get(geo);if(!porMat){porMat=new Map();lotes.set(geo,porMat);}
            let instancias=porMat.get(mat);if(!instancias){instancias=[];porMat.set(mat,instancias);}
            p.set(x,y,z);escala.set(w,h,d);q.identity();if(rotacion)q.setFromEuler(new T.Euler(...rotacion));matriz.compose(p,q,escala);instancias.push(matriz.clone());
        }
        const caja=(x,y,z,w,h,d,mat,rotacion)=>instancia(cajaGeo,mat,x,y,z,w,h,d,rotacion);
        function barra(a,b,grosor,mat){
            const centro=new T.Vector3().addVectors(a,b).multiplyScalar(.5),direccion=new T.Vector3().subVectors(b,a);
            const orientacion=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),direccion.clone().normalize());
            let porMat=lotes.get(cajaGeo);if(!porMat){porMat=new Map();lotes.set(cajaGeo,porMat);}let lista=porMat.get(mat);if(!lista){lista=[];porMat.set(mat,lista);}
            lista.push(new T.Matrix4().compose(centro,orientacion,new T.Vector3(grosor,direccion.length(),grosor)));
        }
        function pieza(geo,mat,x,y,z){const m=new T.Mesh(registrar(geo),mat);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;grupo.add(m);return m;}
        function textura(datos,n,srgb=false,repetir=1){
            const t=registrar(new T.DataTexture(datos,n,n,T.RGBAFormat));t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.repeat.set(repetir,repetir);if(srgb)t.encoding=T.sRGBEncoding;t.needsUpdate=true;return t;
        }
        const hash=(x,y)=>{let h=(Math.imul(x,374761393)+Math.imul(y,668265263))|0;h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967295;};
        const ruidoSuave=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j,u=a*a*(3-2*a),v=b*b*(3-2*b);return(hash(i,j)*(1-u)+hash(i+1,j)*u)*(1-v)+(hash(i,j+1)*(1-u)+hash(i+1,j+1)*u)*v;};
        // Hormigón: agregados, parches, caucho y juntas de losa. Los mapas PBR
        // conservan las luces y sombras configuradas por el motor.
        const N=512,base=new Uint8Array(N*N*4),rugosidad=new Uint8Array(N*N*4),relieve=new Uint8Array(N*N*4);
        for(let y=0;y<N;y++)for(let x=0;x<N;x++){
            const i=(y*N+x)*4,n=hash(x,y),macro=ruidoSuave(x/64,y/64),borde=Math.min(x,y,N-1-x,N-1-y);
            const junta=borde<2?.35:borde<4?.72:1;
            const parche=(Math.sin(x*.016)*Math.cos(y*.021)+1)*.5;
            const curva=Math.abs(Math.hypot(x-110,y-410)-220),neumatico=curva<3?.13:0;
            const mancha=Math.exp(-((x-370)**2+(y-180)**2)/8000)*.13;
            const gris=Math.max(0,Math.min(255,(88+n*6+macro*10+parche*4)*(1-neumatico-mancha)*junta));
            base[i]=gris;base[i+1]=gris*1.025;base[i+2]=gris*1.035;base[i+3]=255;
            const rough=198+n*18+macro*14-mancha*190;for(let k=0;k<3;k++){rugosidad[i+k]=rough;relieve[i+k]=borde<3?55:122+n*8;}rugosidad[i+3]=relieve[i+3]=255;
        }
        const mapaPiso=textura(base,N,true,18),rugPiso=textura(rugosidad,N,false,18),bumpPiso=textura(relieve,N,false,18);
        const matPiso=registrar(new T.MeshStandardMaterial({color:0xffffff,map:mapaPiso,roughnessMap:rugPiso,roughness:.91,bumpMap:bumpPiso,bumpScale:.018,metalness:.035}));
        const piso=pieza(new T.PlaneGeometry(90,110),matPiso,0,-1.5,-8);piso.rotation.x=-Math.PI/2;piso.castShadow=false;
        const apron=pieza(new T.PlaneGeometry(110,170),metal(0x59646c,.94,.02),0,-1.52,-111);apron.rotation.x=-Math.PI/2;apron.castShadow=false;
        // Oclusión de contacto estática bajo el avión, complementaria al shadow map.
        const S=256,sombraDatos=new Uint8Array(S*S*4);
        for(let z=0;z<S;z++)for(let x=0;x<S;x++){
            const xx=(x/(S-1)-.5)*15,zz=(z/(S-1)-.5)*14;
            const cuerpo=Math.exp(-(xx*xx/1.7+zz*zz/17)),alas=Math.exp(-(xx*xx/18+(zz+.3)**2/1.3)),cola=Math.exp(-(xx*xx/5+(zz-3.5)**2/1.6));
            const i=(z*S+x)*4;sombraDatos[i]=sombraDatos[i+1]=sombraDatos[i+2]=0;sombraDatos[i+3]=Math.round(Math.min(.42,cuerpo*.32+alas*.23+cola*.14)*255);
        }
        const matContacto=registrar(new T.MeshBasicMaterial({map:textura(sombraDatos,S),transparent:true,depthWrite:false,toneMapped:false}));
        const contacto=pieza(new T.PlaneGeometry(15,14),matContacto,0,-1.481,0);contacto.rotation.x=-Math.PI/2;contacto.castShadow=false;contacto.renderOrder=1;
        // Laterales y techo de nave. El portal central abierto está al fondo.
        caja(-22,5.4,-5,.35,13.8,70,pared);caja(22,5.4,-5,.35,13.8,70,pared);
        caja(0,6.2,30,44,15.4,.45,pared);
        caja(-18,5,-40,8,13,.65,pared);caja(18,5,-40,8,13,.65,pared);
        caja(0,12.25,-40,28,2.3,.7,acero);
        // Una hoja corredera parcialmente cerrada conserva fondo oscuro detrás
        // del fuselaje y deja una abertura lateral de luz, como una nave operativa.
        caja(-4.2,4.6,-39.1,17.6,12.2,.3,acero);
        for(let y=-1.2;y<10.6;y+=.55)caja(-4.2,y,-38.92,17.4,.025,.04,aceroClaro);
        caja(-11,13.3,-5,22.2,.3,70,acero,[0,0,.09]);caja(11,13.3,-5,22.2,.3,70,acero,[0,0,-.09]);
        for(const z of [-36,-22,-8,6,20,29]){
            for(const s of [-1,1]){
                caja(s*21,5.4,z,.38,13.8,.5,acero);caja(s*21,-1.1,z,1,.8,1,aceroClaro);
                barra(new T.Vector3(s*21,9.4,z),new T.Vector3(s*17,12.4,z),.16,aceroClaro);
            }
            caja(0,11.7,z,42,.24,.35,aceroClaro);
            barra(new T.Vector3(-21,12.3,z),new T.Vector3(0,14.25,z),.24,acero);
            barra(new T.Vector3(0,14.25,z),new T.Vector3(21,12.3,z),.24,acero);
            for(let x=-18;x<20;x+=6){const alto=14.25-Math.abs(x+3)/21*1.95;barra(new T.Vector3(x,11.8,z),new T.Vector3(x+3,alto,z),.095,aceroClaro);barra(new T.Vector3(x+3,alto,z),new T.Vector3(x+6,11.8,z),.095,aceroClaro);}
        }
        for(let z=-37;z<=28;z+=5){caja(-21.72,4,z,.05,10,.09,aceroClaro);caja(21.72,4,z,.05,10,.09,aceroClaro);}
        for(const s of [-1,1]){
            caja(s*21.65,.1,-5,.07,.22,69,amarillo);caja(s*21.6,7.9,-5,.18,.16,69,aceroClaro);
            caja(s*13.6,4.8,-39.4,.3,12.6,.3,aceroClaro);
            for(let x=0;x<4;x++)caja(s*(14.3+x*.32),4.5,-39.1,.17,11.9,.25,acero);
        }
        // Las luminarias no añaden luces por pieza: el motor gobierna key/fill.
        for(const x of [-9,9])for(const z of [-29,-14,1,16]){
            caja(x,12.15,z,7.1,.21,1.15,negro);caja(x,11.99,z,6.65,.035,.8,luminaria);
            caja(x-3.1,11.94,z,.05,.07,.8,aceroClaro);caja(x+3.1,11.94,z,.05,.07,.8,aceroClaro);
        }
        caja(-13.15,5.5,-39.2,.12,10,.12,fria);caja(13.15,5.5,-39.2,.12,10,.12,fria);
        const cielo=registrar(new T.ShaderMaterial({depthWrite:false,fog:false,side:T.DoubleSide,toneMapped:false,
            vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
            fragmentShader:'varying vec2 v;void main(){vec3 c=mix(vec3(.30,.37,.42),vec3(.16,.23,.32),smoothstep(.2,1.,v.y));gl_FragColor=vec4(c,1.);\n#include <encodings_fragment>\n}'
        }));
        const exterior=pieza(new T.PlaneGeometry(190,80),cielo,0,27,-160);exterior.castShadow=false;
        if(typeof document!=='undefined'&&document.createElement){
            const lienzo=document.createElement('canvas');lienzo.width=512;lienzo.height=256;
            const g=lienzo.getContext('2d');
            if(g){
                g.fillStyle='rgba(205,211,210,.65)';g.textAlign='center';g.textBaseline='middle';g.font='700 190px Arial, sans-serif';g.fillText('07',256,132);
                const tex=registrar(new T.CanvasTexture(lienzo));tex.encoding=T.sRGBEncoding;
                const mat=registrar(new T.MeshStandardMaterial({map:tex,color:0xffffff,transparent:true,roughness:.95,metalness:0,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}));
                const numero=pieza(new T.PlaneGeometry(7.2,3.6),mat,-4.2,5.8,-38.88);numero.castShadow=false;
            }
        }
        caja(-38,2,-100,24,7,16,metal(0x57646c,.93,.1));caja(40,1,-122,32,5,22,pared);
        for(let x=-48;x<-27;x+=4)caja(x,1.4,-91.9,2.4,2.2,.06,negro);
        // Pintura mate de aparcamiento; no hay pedestal ni anillos luminosos.
        for(const s of [-1,1]){
            caja(s*6,-1.475,0,.085,.012,13,amarillo);caja(s*5.2,-1.474,6.5,1.7,.012,.085,amarillo);caja(s*5.2,-1.474,-6.5,1.7,.012,.085,amarillo);
        }
        for(let z=-11;z>-110;z-=5)caja(0,-1.47,z,.095,.012,2,marfil);
        // Tractor de remolque fuera del volumen principal del avión.
        caja(-11,-.8,3,1.9,.9,3.4,verde);caja(-11,-.25,4.1,1.7,.42,1.2,verde);
        caja(-11,.02,2.6,.9,.18,1.1,caucho);caja(-11,.55,3.05,1.05,1,.18,caucho);
        caja(-11,.9,3.8,1.5,.1,1.7,aceroClaro);caja(-11,.6,4.5,1.4,.65,.08,vidrio);
        for(const x of [-11.8,-10.2])barra(new T.Vector3(x,-.2,4.5),new T.Vector3(x,.9,4.5),.06,aceroClaro);
        for(const x of [-12.02,-9.98])for(const z of [1.9,4.1]){
            instancia(cilindroGeo,caucho,x,-1.05,z,.42,.26,.42,[0,0,Math.PI/2]);
            instancia(cilindroGeo,aceroClaro,x+(x<-11?-.145:.145),-1.05,z,.19,.035,.19,[0,0,Math.PI/2]);
        }
        barra(new T.Vector3(-11,-1.08,1.4),new T.Vector3(-9.1,-1.08,-1),.09,amarillo);
        // Plataforma rodante y escalera de mantenimiento a la derecha.
        caja(10.7,.35,-4,2.8,.16,3.8,aceroClaro);caja(10.7,.48,-4,2.65,.08,3.65,verde);
        for(const x of [9.5,11.9])for(const z of [-5.6,-2.4]){
            barra(new T.Vector3(x,-1.18,z),new T.Vector3(x,1.65,z),.065,amarillo);
            instancia(cilindroGeo,caucho,x,-1.25,z,.22,.14,.22,[0,0,Math.PI/2]);
        }
        for(const x of [9.4,12])for(const y of [1,1.65])barra(new T.Vector3(x,y,-5.7),new T.Vector3(x,y,-2.3),.055,amarillo);
        for(const y of [1,1.65])barra(new T.Vector3(9.4,y,-5.7),new T.Vector3(12,y,-5.7),.055,amarillo);
        for(let i=0;i<7;i++)caja(10.7,-1.25+i*.25,-.6-i*.24,1.25,.08,.42,aceroClaro);
        for(const x of [10,11.4])barra(new T.Vector3(x,-.8,-.4),new T.Vector3(x,1.4,-2.5),.06,amarillo);
        // Armario, cajones y botellas de aire del servicio de mantenimiento.
        caja(-10,-.55,-9,2.5,1.65,1.1,rojo);caja(-10,.31,-9,2.7,.12,1.25,negro);
        for(let y=-1.05;y<.2;y+=.24){caja(-10,y,-8.43,2.25,.025,.025,acero);caja(-10,y+.08,-8.4,.55,.04,.08,aceroClaro);}
        for(const x of [-11,-9])for(const z of [-9.4,-8.6])instancia(cilindroGeo,caucho,x,-1.27,z,.18,.12,.18,[0,0,Math.PI/2]);
        for(let i=0;i<3;i++){
            instancia(cilindroGeo,verde,14+i*.65,-.3,-18,.26,2.2,.26);instancia(cilindroGeo,aceroClaro,14+i*.65,.86,-18,.09,.15,.09);
        }
        caja(14.6,-1.28,-18,2.25,.16,1,acero);
        caja(-17,1.2,29.65,4,5.4,.1,negro);caja(-17,1.2,29.5,3.5,5,.08,verde);caja(17,1.8,29.6,6,6.6,.1,acero);
        caja(-17,10.4,-5,.28,.45,66,amarillo);caja(17,10.4,-5,.28,.45,66,amarillo);
        caja(0,10.1,-20,34,.5,.5,amarillo);caja(3,9.6,-20,1.8,.7,1.2,acero);
        // Publicación por lotes: centenares de detalles, pocas llamadas de dibujo.
        let instancias=0;
        for(const [geo,materiales] of lotes)for(const [mat,transformaciones] of materiales){
            const mesh=new T.InstancedMesh(geo,mat,transformaciones.length);for(let i=0;i<transformaciones.length;i++)mesh.setMatrixAt(i,transformaciones[i]);mesh.instanceMatrix.needsUpdate=true;mesh.castShadow=true;mesh.receiveShadow=true;grupo.add(mesh);instancias+=transformaciones.length;
        }
        function actualizar(){/* Escena de servicio deliberadamente estática. */}
        function destruir(){if(destruido)return;destruido=true;if(grupo.parent)grupo.parent.remove(grupo);recursos.forEach(r=>r.dispose());grupo.clear();}
        return {grupo,anillo1:null,anillo2:null,actualizar,destruir,diagnostico:()=>({tipo:'hangar-industrial',instancias,objetos:grupo.children.length,recursos:recursos.size,destruido})};
    }
    return {construir};
})();
