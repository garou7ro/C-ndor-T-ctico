// Cielo original: cúmulos 3D integrados por raymarching con extinción de Beer-Lambert.
// Con renderizador disponible, el volumen se resuelve por teselas en un panorama HDR y el domo solo lo
// consulta con corrección de paralaje: nubes de cine a una fracción del costo de trazarlas en cada fotograma.
// Es un fondo por encima del techo de vuelo: no ocluye objetos ni altera reglas.
(function(r,f){const api=f(typeof require==='function'&&typeof module==='object'?require('./luz-cielo.js'):r.LuzCieloCondor);if(typeof module==='object'&&module.exports)module.exports=api;else r.CieloVolumetricoCondor=api;})(typeof window!=='undefined'?window:globalThis,function(Luz){
    'use strict';
    const PASOS=Object.freeze({baja:12,media:18,alta:26,ultra:36});
    const CAPA=Object.freeze([1150,2700]);
    // Panorama por calidad: ancho, alto, teselas por vuelta y pasos por rayo.
    const PANORAMA=Object.freeze({software:[768,192,12,16],baja:[1536,384,48,26],media:[2048,512,72,40],alta:[3072,768,128,70],ultra:[4096,1024,192,78]});
    const LADO_SOMBRA=9600,PERIODO=7,TRANSICION=2.4;
    const sol=mundo=>Luz.sol(mundo);
    // Atlas de 32³ texeles, 8 x 4 cortes con bordes periódicos de un texel.
    // R: ruido blanco · G y B: celdas de Worley en dos escalas (la forma de coliflor de un cúmulo).
    function ruido(semilla=1){
        const lado=32,paso=34,ancho=paso*8,alto=paso*4,datos=new Uint8Array(ancho*alto*4);
        const az=(x,y,z,s)=>{let n=Math.imul(x+Math.imul(y,101)+Math.imul(z,10007),374761393)^Math.imul((semilla|0)+s,668265263);n=Math.imul(n^(n>>>13),1274126177);return(n^(n>>>16))>>>0;};
        const nubes=[4,8].map((c,k)=>{
            const pts=new Float32Array(c*c*c*3);for(let i=0;i<c*c*c;i++)for(let e=0;e<3;e++)pts[i*3+e]=(az(i,e,k,31)%1024)/1024;
            const v=new Uint8Array(32768),esc=c/32;
            for(let z=0;z<32;z++)for(let y=0;y<32;y++)for(let x=0;x<32;x++){
                const fx=(x+.5)*esc,fy=(y+.5)*esc,fz=(z+.5)*esc,ix=Math.floor(fx),iy=Math.floor(fy),iz=Math.floor(fz);let m=9;
                for(let c3=-1;c3<2;c3++)for(let b=-1;b<2;b++)for(let a=-1;a<2;a++){
                    const i=(((iz+c3+c)%c)*c+(iy+b+c)%c)*c+(ix+a+c)%c,dx=ix+a+pts[i*3]-fx,dy=iy+b+pts[i*3+1]-fy,dz=iz+c3+pts[i*3+2]-fz,d=dx*dx+dy*dy+dz*dz;if(d<m)m=d;}
                v[(z*32+y)*32+x]=Math.round(255*Math.max(0,1-Math.sqrt(m)));
            }return v;});
        for(let z=0;z<lado;z++)for(let y=0;y<paso;y++)for(let x=0;x<paso;x++){
            const px=(x+31)%32,py=(y+31)%32,i=(((z>>3)*paso+y)*ancho+(z%8)*paso+x)*4,k=(z*32+py)*32+px;
            datos[i]=az(px,py,z,0)%256;datos[i+1]=nubes[0][k];datos[i+2]=nubes[1][k];datos[i+3]=255;
        }
        return {datos,ancho,alto,lado};
    }
    const COMUN=`
        uniform sampler2D uRuido;uniform float uTiempo,uCobertura,uTormenta;
        vec3 atlas(vec3 p){
            vec3 q=mod(p,32.);float z=floor(q.z);vec2 xy=q.xy+1.;
            vec2 a=(vec2(mod(z,8.),floor(z/8.))*34.+xy+.5)/vec2(272.,136.);
            float zz=mod(z+1.,32.);vec2 b=(vec2(mod(zz,8.),floor(zz/8.))*34.+xy+.5)/vec2(272.,136.);
            return mix(texture2DLodEXT(uRuido,a,0.).rgb,texture2DLodEXT(uRuido,b,0.).rgb,fract(q.z));
        }
        float suave(vec3 p){vec3 i=floor(p),f=fract(p);return atlas(i+f*f*(3.-2.*f)).r;}
        float campo(vec2 x){return suave(vec3(x*.00062,3.))*.56+suave(vec3(x*.0017+9.1,7.))*.30+suave(vec3(x*.0046+3.3,13.))*.14;}
        const float BASE=1150.,CIMA=2700.;
        float densidad(vec3 p,bool fino){
            float h=(p.y-BASE)/(CIMA-BASE);if(h<=0.||h>=1.)return 0.;
            vec2 w=p.xz-vec2(uTiempo*6.,uTiempo*2.);
            float cob=smoothstep(uCobertura,uCobertura+.26,campo(w));if(cob<=.01)return 0.;
            // Base plana y cima redondeada: cuanto más denso el banco, más alto trepa.
            float techo=.18+.78*cob*(.55+.45*cob),perfil=smoothstep(0.,.07,h)*(1.-smoothstep(techo*.62,techo,h));if(perfil<=0.)return 0.;
            vec3 q=vec3(w.x,p.y*1.15,w.y);
            vec3 n=atlas(q*.0165),m=atlas(q*.0410+vec3(5.3,2.1,8.7));
            float forma=n.g*.60+m.g*.28+n.b*.12;
            forma=smoothstep(.22,.86,forma);float d=cob*perfil*1.18-(1.-forma)*.98;if(d<=0.)return 0.;
            if(fino){vec3 e=atlas(q*.071+vec3(1.7,9.2,4.4)),e2=atlas(q*.155);d-=(1.-(e.g*.60+e2.b*.40))*.42*(1.-smoothstep(.05,.55,d));}
            return clamp(d*2.6,0.,1.);
        }
        float hg(float c,float g){return (1.-g*g)/pow(1.+g*g-2.*g*c,1.5)*.0796;}
        // Devuelve luz dispersada (rgb) y transmitancia (a).
        vec4 trazar(vec3 ro,vec3 rd,float pasos,float jitter){
            vec3 fondo=atmosfera(rd);
            // Cirros: velos finos a 6 km, estirados por el viento de altura.
            vec2 c=(ro.xz*.15+rd.xz/max(rd.y,.03)*6000.)*.00030;c=mat2(.86,-.5,.5,.86)*c;
            float hebra=suave(vec3(c*vec2(1.1,3.6)+uTiempo*.0008,11.))*.5+suave(vec3(c*vec2(2.6,9.)+4.,17.))*.32+suave(vec3(c*vec2(6.,21.),23.))*.18;
            float cir=smoothstep(.48,.86,hebra)*smoothstep(.02,.22,rd.y)*.30*(1.-uTormenta);
            float cs=max(0.,dot(rd,uSol));
            vec3 res=(uLuzSol*(.24+pow(cs,6.)*.9)+uAmbiente*.30)*cir;float T=1.-cir;
            if(rd.y<.012)return vec4(0.,0.,0.,1.);
            float t0=max(0.,(BASE-ro.y)/rd.y),t1=min((CIMA-ro.y)/rd.y,26000.);if(t1<=t0)return vec4(res,T);
            float paso=(t1-t0)/pasos,t=t0+paso*jitter,tr=1.;vec3 luz=vec3(0.);
            float fase=mix(hg(cs,-.15),hg(cs,.62),.40)*12.566;fase=min(fase,2.6);
            for(int i=0;i<80;i++){
                if(float(i)>=pasos||tr<.012)break;
                vec3 p=ro+rd*t;float d=densidad(p,true)*(1.-smoothstep(15000.,26000.,t));
                if(d>.003){
                    float tau=0.,s=60.;vec3 l=p;
                    for(int j=0;j<5;j++){l+=uSol*s;tau+=densidad(l,j<2)*s;s*=1.75;}
                    float h=clamp((p.y-BASE)/(CIMA-BASE),0.,1.);
                    // Dos órdenes de dispersión: borde de plata y corazón luminoso, no gris plano.
                    float dir=exp(-tau*.0085)+.32*exp(-tau*.0019)*(.55+.45*h),polvo=1.-.62*exp(-d*6.);
                    vec3 amb=mix(uSuelo*.55+uAmbiente*.34,uAmbiente*1.05+uHorizonte*.22,smoothstep(0.,.8,h));
                    vec3 e=uLuzSol*dir*fase*polvo*.47+amb*.56;
                    e=mix(e,e*vec3(.30,.31,.35),uTormenta*(1.-h*.5));
                    float a=1.-exp(-d*paso*.0105);luz+=tr*a*e;tr*=1.-a;
                }
                t+=paso;
            }
            // Las nubes remotas se funden con el aire que las separa de la cámara.
            float aire=1.-exp(-t0*uBruma*.62);luz=mix(luz,fondo*(1.-tr),aire);
            return vec4(luz+tr*res,tr*T);
        }`;
    const CABEZA='precision highp float;\n'+Luz.GLSL+COMUN;
    const VERTEX=`varying vec3 vMundo;void main(){vec4 p=modelMatrix*vec4(position,1.);vMundo=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`;
    // Consulta compartida por domo y agua: re-proyecta el rayo sobre la altura media de las nubes.
    const CONSULTA=`uniform sampler2D uPanA,uPanB;uniform vec3 uOriA,uOriB;uniform float uMezcla,uPanorama;
        vec4 panorama(sampler2D m,vec3 ori,vec3 ro,vec3 rd){
            float t=min((1750.-ro.y)/max(rd.y,.012),15000.);vec3 d=normalize(ro+rd*t-ori);
            float el=asin(clamp(d.y,0.,1.))/1.5707963;
            vec2 uv=vec2(atan(d.z,d.x)/6.2831853+.5,pow(el,.55)),e=vec2(.00046,.0018);
            // Cinco lecturas en quincunce: deshacen el grano del muestreo sin perder el borde de la nube.
            return texture2DLodEXT(m,uv,0.)*.32+(texture2DLodEXT(m,uv+e,0.)+texture2DLodEXT(m,uv-e,0.)+texture2DLodEXT(m,uv+vec2(e.x,-e.y),0.)+texture2DLodEXT(m,uv+vec2(-e.x,e.y),0.))*.17;}
        vec4 nubes(vec3 ro,vec3 rd){return mix(panorama(uPanA,uOriA,ro,rd),panorama(uPanB,uOriB,ro,rd),uMezcla);}`;
    const DISCO=`float ang=dot(rd,uSol);vec3 disco=uLuzSol*(smoothstep(.999925,.999965,ang)*22.+smoothstep(.9985,.99996,ang)*1.2);`;
    const FRAGMENT=CABEZA+CONSULTA+`
        uniform float uPasos;varying vec3 vMundo;
        void main(){
            vec3 ro=cameraPosition,rd=normalize(vMundo-ro),cielo=atmosfera(rd);${DISCO}
            vec4 n=vec4(0.,0.,0.,1.);
            #ifdef PANORAMA
                n=nubes(ro,rd);n=mix(vec4(0.,0.,0.,1.),n,smoothstep(.0,.045,rd.y));
            #else
                float az=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
                if(rd.y>.012)n=trazar(ro,rd,uPasos,az);
            #endif
            gl_FragColor=vec4(n.rgb+n.a*cielo+disco*n.a*n.a*step(0.,rd.y),1.);
            #include <tonemapping_fragment>
            #include <encodings_fragment>
        }`;
    const VPLANO='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
    const HORNEAR=CABEZA+`uniform vec3 uOrigen;uniform float uPasosPan;varying vec2 vUv;
        void main(){float el=pow(vUv.y,1./.55)*1.5707963,az=(vUv.x-.5)*6.2831853;vec3 rd=vec3(cos(az)*cos(el),sin(el),sin(az)*cos(el));
            float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);gl_FragColor=trazar(uOrigen,rd,uPasosPan,.22+j*.56);}`;
    // Sombra de las nubes proyectada al suelo siguiendo al sol.
    const SOMBREAR=CABEZA+`varying vec2 vUv;void main(){vec3 p=vec3((vUv.x-.5)*${LADO_SOMBRA}.,150.,(vUv.y-.5)*${LADO_SOMBRA}.);float t=0.;
        for(int i=0;i<14;i++){float y=BASE+(float(i)+.5)/14.*(CIMA-BASE);t+=densidad(p+uSol*((y-p.y)/max(uSol.y,.16)),false);}
        gl_FragColor=vec4(vec3(exp(-t*.62)),1.);}`;

    function crear(T,mundo={}){
        if(mundo.bioma?.espacio)return null;
        const p=Luz.paleta(mundo),grupo=new T.Group();grupo.name='cielo_volumetrico';
        const atlas=ruido(mundo.semilla||1),textura=new T.DataTexture(atlas.datos,atlas.ancho,atlas.alto,T.RGBAFormat);
        textura.minFilter=T.LinearFilter;textura.magFilter=T.LinearFilter;textura.generateMipmaps=false;textura.needsUpdate=true;
        const uniforms={...Luz.uniformes(T,mundo),uRuido:{value:textura},uTiempo:{value:0},uPasos:{value:PASOS.alta},uCobertura:{value:p.cobertura},uTormenta:{value:mundo.idBioma===4?.85:0},
            uPanA:{value:null},uPanB:{value:null},uOriA:{value:new T.Vector3()},uOriB:{value:new T.Vector3()},uMezcla:{value:0},uSombraNubes:{value:null}};
        const geometria=new T.SphereGeometry(24500,32,16),material=new T.ShaderMaterial({uniforms,vertexShader:VERTEX,fragmentShader:FRAGMENT,extensions:{shaderTextureLOD:true},side:T.BackSide,depthWrite:false,depthTest:true,fog:false});
        const domo=new T.Mesh(geometria,material);domo.frustumCulled=false;domo.renderOrder=-50;grupo.add(domo);
        let liberado=false,taller=null,reloj=0;
        function montarTaller(calidad){
            const [ancho,alto,teselas,pasos]=PANORAMA[calidad]||PANORAMA.alta;
            const cfg={minFilter:T.LinearFilter,magFilter:T.LinearFilter,type:T.HalfFloatType,format:T.RGBAFormat,depthBuffer:false,generateMipmaps:false,wrapS:T.RepeatWrapping};
            const escena=new T.Scene(),camara=new T.Camera(),plano=new T.PlaneGeometry(2,2);
            const matPan=new T.ShaderMaterial({vertexShader:VPLANO,fragmentShader:HORNEAR,uniforms:{...uniforms,uOrigen:{value:new T.Vector3()},uPasosPan:{value:pasos}},depthTest:false,depthWrite:false,toneMapped:false});
            const matSombra=new T.ShaderMaterial({vertexShader:VPLANO,fragmentShader:SOMBREAR,uniforms,depthTest:false,depthWrite:false,toneMapped:false});
            const quad=new T.Mesh(plano,matPan);quad.frustumCulled=false;escena.add(quad);
            return {calidad,ancho,alto,teselas,columnas:teselas/ (teselas%16===0?8:teselas===12?3:6)|0,quad,escena,camara,plano,matPan,matSombra,
                panoramas:[new T.WebGLRenderTarget(ancho,alto,cfg),new T.WebGLRenderTarget(ancho,alto,cfg)],sombra:new T.WebGLRenderTarget(256,256,{...cfg,type:T.UnsignedByteType,wrapS:T.ClampToEdgeWrapping}),
                destino:0,tesela:-1,desde:0,transicion:-1};
        }
        function desmontarTaller(){if(!taller)return;taller.panoramas.forEach(r=>r.dispose());taller.sombra.dispose();taller.matPan.dispose();taller.matSombra.dispose();taller.plano.dispose();taller=null;}
        function dibujar(renderer,destino,mat,recorte){
            const previo=renderer.getRenderTarget(),limpiar=renderer.autoClear;
            taller.quad.material=mat;
            destino.scissorTest=!!recorte;if(recorte)destino.scissor.set(...recorte);
            renderer.autoClear=false;renderer.setRenderTarget(destino);renderer.render(taller.escena,taller.camara);
            renderer.setRenderTarget(previo);renderer.autoClear=limpiar;
        }
        function hornearTesela(renderer){
            const k=taller,filas=k.teselas/k.columnas,w=k.ancho/k.columnas,h=k.alto/filas,x=k.tesela%k.columnas,y=Math.floor(k.tesela/k.columnas);
            dibujar(renderer,k.panoramas[k.destino],k.matPan,[Math.round(x*w),Math.round(y*h),Math.ceil(w),Math.ceil(h)]);k.tesela++;
        }
        function iniciarVuelta(camara){taller.tesela=0;const o=taller.matPan.uniforms.uOrigen.value.copy(camara.position);o.y=Math.max(0,Math.min(1050,o.y));}
        function publicar(inmediato){
            const k=taller,ori=k.matPan.uniforms.uOrigen.value;
            if(k.destino===0){uniforms.uPanA.value=k.panoramas[0].texture;uniforms.uOriA.value.copy(ori);}else{uniforms.uPanB.value=k.panoramas[1].texture;uniforms.uOriB.value.copy(ori);}
            if(inmediato){uniforms.uPanA.value=uniforms.uPanB.value=k.panoramas[k.destino].texture;uniforms.uOriA.value.copy(ori);uniforms.uOriB.value.copy(ori);uniforms.uMezcla.value=k.destino;k.transicion=-1;}
            else k.transicion=0;
            k.meta=k.destino;k.destino=1-k.destino;k.tesela=-1;k.desde=reloj;
        }
        // Resuelve el primer panorama completo; se llama durante la carga, cediendo el hilo entre grupos de teselas.
        async function preparar(renderer,camara,calidad='alta',ceder=async()=>{},alProgresar){
            if(liberado||!renderer.capabilities.isWebGL2)return false;
            if(taller&&taller.calidad!==calidad)desmontarTaller();
            if(!taller)taller=montarTaller(calidad);
            iniciarVuelta(camara);
            while(taller&&taller.tesela<taller.teselas){
                for(let i=0;i<Math.ceil(taller.teselas/10)&&taller.tesela<taller.teselas;i++)hornearTesela(renderer);
                if(alProgresar)alProgresar(taller.tesela/taller.teselas);await ceder();if(liberado)return false;
            }
            if(!taller)return false;
            publicar(true);dibujar(renderer,taller.sombra,taller.matSombra);uniforms.uSombraNubes.value=taller.sombra.texture;
            if(!material.defines.PANORAMA){material.defines.PANORAMA=1;material.needsUpdate=true;}
            return true;
        }
        function actualizar(dt,camara,preferencias={},calidad='alta',renderer=null){
            if(liberado)return;
            if(camara)grupo.position.copy(camara.position);
            uniforms.uPasos.value=PASOS[calidad]||PASOS.alta;
            const paso=Math.max(0,Math.min(.1,Number(dt)||0));
            if(!preferencias.reducirMovimiento)uniforms.uTiempo.value+=paso;
            if(!renderer||!taller||!material.defines.PANORAMA||!camara)return;
            reloj+=paso;const k=taller;
            if(k.transicion>=0){k.transicion=Math.min(1,k.transicion+paso/TRANSICION);const s=k.transicion*k.transicion*(3-2*k.transicion);uniforms.uMezcla.value=k.meta===1?s:1-s;if(k.transicion>=1)k.transicion=-1;return;}
            // El cielo respira solo en calidades altas; en las demás basta el panorama de la carga.
            if(calidad==='baja'||k.calidad==='software'||preferencias.reducirMovimiento)return;
            if(k.tesela<0){if(reloj-k.desde>PERIODO||uniforms.uOriA.value.distanceTo(camara.position)>900)iniciarVuelta(camara);return;}
            hornearTesela(renderer);
            if(k.tesela>=k.teselas){publicar(false);dibujar(renderer,k.sombra,k.matSombra);}
        }
        function liberar(){if(liberado)return;desmontarTaller();if(grupo.parent)grupo.parent.remove(grupo);geometria.dispose();material.dispose();textura.dispose();liberado=true;}
        return Object.freeze({grupo,uniforms,actualizar,preparar,liberar,listo:()=>!!material.defines.PANORAMA,diagnostico:()=>({tecnica:material.defines.PANORAMA?'panorama-hdr-progresivo':'raymarching-3d-fondo',pasos:uniforms.uPasos.value,muestrasSombra:5,capas:CAPA.slice(),texturaBytes:atlas.datos.byteLength,llamadas:1,tiempo:uniforms.uTiempo.value,liberado})});
    }
    return Object.freeze({crear,sol,ruido,PASOS,CAPA,CONSULTA,LADO_SOMBRA});
});
