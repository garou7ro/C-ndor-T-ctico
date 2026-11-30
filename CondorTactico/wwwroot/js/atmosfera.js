// Bancos originales de capas instanciadas: volumen aparente, sin raymarching ni texturas.
// La densidad solo modifica presentación; nunca participa en apuntado, IA o colisiones.
(function(r,f){if(typeof module==='object'&&module.exports)module.exports=f();else r.AtmosferaCondor=f();})(typeof window!=='undefined'?window:globalThis,function(){
    'use strict';
    const CAPAS=Object.freeze({baja:6,media:10,alta:14,ultra:18});
    const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
    const suave=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
    function azar(i,semilla){const n=Math.sin(i*127.1+semilla*311.7)*43758.5453;return n-Math.floor(n);}
    function bancos(semilla=1){
        return Array.from({length:9},(_,i)=>{
            const ang=i*2.399963+azar(i,semilla)*.3,radio=i===0?160:550+azar(i+10,semilla)*850;
            return Object.freeze({x:Math.cos(ang)*radio,y:570+azar(i+20,semilla)*240,z:Math.sin(ang)*radio,
                rx:340+azar(i+30,semilla)*170,ry:125+azar(i+40,semilla)*60,rz:280+azar(i+50,semilla)*170});
        });
    }
    function densidad(p,lista){
        let max=0;
        for(const b of lista){const radio=Math.hypot((p.x-b.x)/b.rx,(p.y-b.y)/b.ry,(p.z-b.z)/b.rz);max=Math.max(max,1-suave((radio-.25)/.75));}
        return max;
    }
    function mezclar(actual,destino,dt){return actual+(destino-actual)*(1-Math.exp(-4*Math.max(0,Math.min(.5,Number(dt)||0))));}
    function crear(T,{grupo,bioma,semilla=1}){
        if(bioma.espacio||!bioma.nubes)return null;
        const lista=bancos(semilla),geometria=new T.PlaneGeometry(1,1),color=new T.Color(bioma.nubes<.4?0x887b72:0xe6edf0);
        const uniforms={uDerecha:{value:new T.Vector3(1,0,0)},uArriba:{value:new T.Vector3(0,1,0)},uTiempo:{value:0},
            uColor:{value:color},uOpacidad:{value:.25+bioma.nubes*.18},uDetalle:{value:1},
            uNiebla:{value:new T.Color(bioma.niebla[0])},uCerca:{value:bioma.niebla[1]},uLejos:{value:bioma.niebla[2]}};
        const material=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
            vertexShader:`uniform vec3 uDerecha; uniform vec3 uArriba; varying vec2 vUv; varying float vDist; varying float vSemilla;
                void main(){vUv=uv;vec3 centro=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
                    vec3 mundo=centro+uDerecha*position.x*length(instanceMatrix[0].xyz)+uArriba*position.y*length(instanceMatrix[1].xyz);
                    vec4 vista=viewMatrix*vec4(mundo,1.);vDist=-vista.z;vSemilla=sin(dot(centro,vec3(.017,.023,.031)))*31.;
                    gl_Position=projectionMatrix*vista;}`,
            fragmentShader:`uniform float uTiempo;uniform float uOpacidad;uniform float uDetalle;uniform vec3 uColor;
                uniform vec3 uNiebla;uniform float uCerca;uniform float uLejos;varying vec2 vUv;varying float vDist;varying float vSemilla;
                float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
                float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);}
                void main(){vec2 p=(vUv-.5)*2.;float borde=length(p*vec2(.87,1.));
                    float ruido=noise(p*3.+vec2(vSemilla,uTiempo*.018));
                    if(uDetalle>.5)ruido=ruido*.7+noise(p*8.+vSemilla)*.3;
                    float a=(1.-smoothstep(.28,.98,borde+(ruido-.5)*.24))*uOpacidad;
                    a*=smoothstep(8.,65.,vDist);if(a<.004)discard;
                    vec3 c=uColor*(.75+.25*smoothstep(-.8,.8,p.y)+ruido*.08);
                    c=mix(c,uNiebla,smoothstep(uCerca,uLejos,max(vDist,0.)));
                    gl_FragColor=vec4(c,a);
                    #include <tonemapping_fragment>
                    #include <encodings_fragment>
                }`});
        const mesh=new T.InstancedMesh(geometria,material,lista.length*CAPAS.ultra),obj=new T.Object3D();
        mesh.name='bancos_nubes_arena';mesh.frustumCulled=false;mesh.renderOrder=2;
        // Capas intercaladas por banco: cambiar calidad conserva centros y volumen de visibilidad.
        for(let capa=0;capa<CAPAS.ultra;capa++)for(let i=0;i<lista.length;i++){
            const b=lista[i],n=capa*lista.length+i,a=azar(n+100,semilla)*Math.PI*2,r=capa===0?0:Math.sqrt(azar(n+200,semilla))*.68;
            obj.position.set(b.x+Math.cos(a)*b.rx*r,b.y+(azar(n+300,semilla)-.5)*b.ry,b.z+Math.sin(a)*b.rz*r);
            obj.scale.set(b.rx*(.8+azar(n+400,semilla)*.45),b.ry*(1.2+azar(n+500,semilla)*.6),1);
            obj.updateMatrix();mesh.setMatrixAt(n,obj.matrix);
        }
        mesh.instanceMatrix.needsUpdate=true;grupo.add(mesh);
        let base=null,intensidad=0,liberada=false;
        function restaurar(){if(base){base.fog.near=base.near;base.fog.far=base.far;base.fog.color.copy(base.color);}base=null;intensidad=0;}
        function actualizar(dt,camara,fog,calidad='alta',preferencias={}){
            if(liberada||!camara||!fog)return;
            if(!base||base.fog!==fog){restaurar();base={fog,near:fog.near,far:fog.far,color:fog.color.clone()};}
            camara.updateMatrixWorld();uniforms.uDerecha.value.setFromMatrixColumn(camara.matrixWorld,0);uniforms.uArriba.value.setFromMatrixColumn(camara.matrixWorld,1);
            mesh.count=lista.length*(CAPAS[calidad]||CAPAS.alta);uniforms.uDetalle.value=calidad==='baja'?0:1;
            // No parpadeos ni pulsos. Reducir movimiento congela exclusivamente el ruido decorativo.
            if(!preferencias.reducirMovimiento)uniforms.uTiempo.value+=Math.max(0,Math.min(.1,Number(dt)||0));
            intensidad=mezclar(intensidad,densidad(camara.position,lista),dt);
            const fuerza=intensidad*.78;
            fog.near=base.near+(35-base.near)*fuerza;fog.far=base.far+(340-base.far)*fuerza;
            fog.color.copy(base.color).lerp(color,fuerza*.6);
            uniforms.uNiebla.value.copy(fog.color);uniforms.uCerca.value=fog.near;uniforms.uLejos.value=fog.far;
        }
        function liberar(){if(liberada)return;restaurar();if(mesh.parent)mesh.parent.remove(mesh);geometria.dispose();material.dispose();liberada=true;}
        return Object.freeze({actualizar,restaurar,liberar,diagnostico:()=>({bancos:lista.length,capas:mesh.count,intensidad,tiempo:uniforms.uTiempo.value,liberada})});
    }
    return Object.freeze({crear,bancos,densidad,mezclar,CAPAS});
});
