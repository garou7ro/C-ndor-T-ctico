// Cielo original: densidad 3D integrada por raymarching y extinción de Beer-Lambert.
// Es un volumen de fondo por encima del techo de vuelo: no ocluye objetos ni altera reglas.
(function(r,f){const api=f();if(typeof module==='object'&&module.exports)module.exports=api;else r.CieloVolumetricoCondor=api;})(typeof window!=='undefined'?window:globalThis,function(){
    'use strict';
    const PASOS=Object.freeze({baja:12,media:18,alta:26,ultra:36});
    const CAPA=Object.freeze([1100,2300]);
    function sol(mundo={}){return mundo.titicaca?[-.45,.58,-.68]:[-.44,.66,-.61];}
    // Atlas de 32³ texeles, 8 x 4 cortes con bordes periódicos de un texel.
    // Los bordes evitan mezclar cortes vecinos al interpolar cerca de los límites XY.
    function ruido(semilla=1){
        const lado=32,paso=34,ancho=paso*8,alto=paso*4,datos=new Uint8Array(ancho*alto*4);
        for(let z=0;z<lado;z++)for(let y=0;y<paso;y++)for(let x=0;x<paso;x++){
            const px=(x+31)%32,py=(y+31)%32;
            let n=Math.imul(px+Math.imul(py,101)+Math.imul(z,10007),374761393)^Math.imul(semilla|0,668265263);
            n=Math.imul(n^(n>>>13),1274126177);n^=n>>>16;
            const i=(((z>>3)*paso+y)*ancho+(z%8)*paso+x)*4;
            datos[i]=datos[i+1]=datos[i+2]=(n>>>0)%256;datos[i+3]=255;
        }
        return {datos,ancho,alto,lado};
    }
    const VERTEX=`varying vec3 vMundo;void main(){vec4 p=modelMatrix*vec4(position,1.);vMundo=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`;
    const FRAGMENT=`precision highp float;
        uniform sampler2D uRuido;uniform vec3 uSol;uniform float uTiempo;uniform float uPasos;uniform float uCobertura;uniform float uAtardecer;
        varying vec3 vMundo;
        float ruido3(vec3 p){
            vec3 q=mod(p,32.);float z=floor(q.z);vec2 xy=(floor(q.xy)+smoothstep(0.,1.,fract(q.xy))+1.5);
            vec2 a=(vec2(mod(z,8.),floor(z/8.))*34.+xy)/vec2(272.,136.);
            float zz=mod(z+1.,32.);vec2 b=(vec2(mod(zz,8.),floor(zz/8.))*34.+xy)/vec2(272.,136.);
            return mix(texture2D(uRuido,a).r,texture2D(uRuido,b).r,smoothstep(0.,1.,fract(q.z)));
        }
        float densidad(vec3 p,bool detalle){
            float h=(p.y-1100.)/1200.;if(h<=0.||h>=1.)return 0.;
            // Bancos separados con tres lóbulos redondeados: la silueta se mantiene
            // legible desde una cámara horizontal, además de mirando hacia arriba.
            vec2 campo=p.xz-vec2(uTiempo*5.,uTiempo*1.5),celda=floor(campo/4000.);
            float sem=fract(sin(dot(celda,vec2(127.1,311.7)))*43758.5453);
            float sem2=fract(sin(dot(celda,vec2(269.5,183.3)))*15731.743);
            vec2 centro=(celda+.5)*4000.+vec2(sem-.5,sem2-.5)*650.;
            vec3 q=vec3(campo.x-centro.x,p.y-(1610.+sem*130.),campo.y-centro.y);
            vec3 escala=vec3(1430.+sem2*160.,405.+sem2*65.,1370.+sem*180.);
            float r=length(q/escala);
            r=min(r,length((q-vec3(-520.,125.,120.))/(escala*vec3(.66,.98,.72))));
            r=min(r,length((q-vec3(490.,165.,-150.))/(escala*vec3(.64,1.02,.68))));
            if(r>1.4)return 0.;
            float irregular=ruido3(p*.0021+vec3(4.7,1.3,8.9))*.68+ruido3(p*.0052+vec3(8.1,2.6,3.7))*.32;
            float masa=1.-smoothstep(.48,.98,r+(irregular-.52)*.78);
            if(detalle&&masa>.01)masa=max(0.,masa-(1.-ruido3(p*.0113+13.7))*.22*(1.-masa));
            return masa*smoothstep(0.,.06,h)*(1.-smoothstep(.80,1.,h));
        }
        vec3 atmosfera(vec3 d){
            float altura=clamp(d.y,0.,1.),solAng=clamp(dot(d,uSol),0.,1.);
            vec3 cenit=mix(vec3(.040,.155,.34),vec3(.075,.14,.25),uAtardecer);
            vec3 horizonte=mix(vec3(.50,.64,.73),vec3(.73,.52,.34),uAtardecer);
            vec3 c=mix(horizonte,cenit,pow(altura,.42));
            float mie=pow(solAng,15.)*.12+pow(solAng,180.)*.16;
            c+=mix(vec3(.96,.80,.54),vec3(1.,.60,.26),uAtardecer)*mie;
            float disco=smoothstep(.99972,.99989,solAng);c+=vec3(1.,.82,.54)*disco*2.2;
            // La mitad inferior toma el color de la bruma lejana, nunca negro bajo el horizonte.
            c=mix(c,horizonte*.74,1.-smoothstep(-.35,0.,d.y));return c;
        }
        void main(){
            vec3 ro=cameraPosition,rd=normalize(vMundo-ro),cielo=atmosfera(rd);
            vec3 color=cielo;
            if(rd.y>.018){
                float entrada=max(0.,(1100.-ro.y)/rd.y),salida=(2300.-ro.y)/rd.y;
                salida=min(salida,18500.);
                if(salida>entrada){
                    // Cubrir la capa completa también en rayos oblicuos: limitar el
                    // paso a150m omitía la mayor parte del volumen en vista frontal.
                    float paso=(salida-entrada)/uPasos;
                    float jitter=fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.5453);
                    float t=entrada+paso*(.25+jitter*.5),transmitancia=1.;vec3 dispersada=vec3(0.);
                    float fase=.70+pow(max(0.,dot(rd,uSol)),7.)*.8;
                    for(int i=0;i<36;i++){
                        if(float(i)>=uPasos||transmitancia<.015)break;
                        vec3 p=ro+rd*t;float den=densidad(p,true)*(1.-smoothstep(9000.,18500.,t));
                        if(den>.002){
                            float sombra=0.;
                            for(int j=1;j<=3;j++)sombra+=densidad(p+uSol*(float(j)*190.),false)*1.35;
                            float luzSol=exp(-sombra);
                            float h=clamp((p.y-1100.)/1200.,0.,1.);
                            vec3 ambiente=mix(vec3(.10,.15,.22),vec3(.26,.32,.39),h);
                            vec3 solar=mix(vec3(1.04,.98,.86),vec3(1.03,.78,.48),uAtardecer);
                            vec3 luz=ambiente+solar*luzSol*fase*.74;
                            float extincion=exp(-den*paso*.0032),alfa=1.-extincion;
                            // Perspectiva aérea sobre las nubes remotas; no sobre el terreno ni HUD.
                            luz=mix(luz,cielo,1.-exp(-t*.000024));
                            dispersada+=transmitancia*alfa*luz;transmitancia*=extincion;
                        }
                        t+=paso;
                    }
                    color=dispersada+transmitancia*cielo;
                }
            }
            gl_FragColor=vec4(color,1.);
            #include <tonemapping_fragment>
            #include <encodings_fragment>
        }`;
    function crear(T,mundo={}){
        if(mundo.bioma?.espacio)return null;
        const grupo=new T.Group();grupo.name='cielo_volumetrico';
        const atlas=ruido(mundo.semilla||1),textura=new T.DataTexture(atlas.datos,atlas.ancho,atlas.alto,T.RGBAFormat);
        textura.minFilter=T.LinearFilter;textura.magFilter=T.LinearFilter;textura.generateMipmaps=false;textura.needsUpdate=true;
        const uniforms={uRuido:{value:textura},uSol:{value:new T.Vector3().fromArray(sol(mundo)).normalize()},uTiempo:{value:0},uPasos:{value:PASOS.alta},
            uCobertura:{value:.48+(.65-(mundo.bioma?.nubes??.65))*.15},uAtardecer:{value:mundo.titicaca?.25:0}};
        const geometria=new T.SphereGeometry(24500,32,16),material=new T.ShaderMaterial({uniforms,vertexShader:VERTEX,fragmentShader:FRAGMENT,side:T.BackSide,depthWrite:false,depthTest:true,fog:false});
        const domo=new T.Mesh(geometria,material);domo.frustumCulled=false;domo.renderOrder=-50;grupo.add(domo);
        let liberado=false;
        function actualizar(dt,camara,preferencias={},calidad='alta'){
            if(liberado)return;
            if(camara)grupo.position.copy(camara.position);
            uniforms.uPasos.value=PASOS[calidad]||PASOS.alta;
            if(!preferencias.reducirMovimiento)uniforms.uTiempo.value+=Math.max(0,Math.min(.1,Number(dt)||0));
        }
        function liberar(){if(liberado)return;if(grupo.parent)grupo.parent.remove(grupo);geometria.dispose();material.dispose();textura.dispose();liberado=true;}
        return Object.freeze({grupo,actualizar,liberar,diagnostico:()=>({tecnica:'raymarching-3d-fondo',pasos:uniforms.uPasos.value,muestrasSombra:3,capas:CAPA.slice(),texturaBytes:atlas.datos.byteLength,llamadas:1,tiempo:uniforms.uTiempo.value,liberado})});
    }
    return Object.freeze({crear,sol,ruido,PASOS,CAPA});
});
