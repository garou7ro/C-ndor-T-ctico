// Paisaje andino original: una superficie de colisión y dibujo, escala en metros.
// No utiliza imágenes de otros juegos ni descargas de texturas.
(function(r,f){const api=f();if(typeof module==='object'&&module.exports)module.exports=api;else r.PaisajeCondor=api;})(typeof window!=='undefined'?window:globalThis,function(){
    'use strict';
    const TAM=4200,SEG=192,PASO=TAM/SEG;
    const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
    const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
    function hash(x,z,s){let h=(Math.imul(x,374761393)+Math.imul(z,668265263)+Math.imul(s|0,1442695041))|0;h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967295;}
    function ruido(x,z,s){const i=Math.floor(x),j=Math.floor(z),a=x-i,b=z-j,u=a*a*(3-2*a),v=b*b*(3-2*b);return(hash(i,j,s)*(1-u)+hash(i+1,j,s)*u)*(1-v)+(hash(i,j+1,s)*(1-u)+hash(i+1,j+1,s)*u)*v;}
    function fbm(x,z,s,n=5){let a=.5,v=0,total=0;for(let i=0;i<n;i++){v+=a*ruido(x,z,s+i*79);total+=a;a*=.5;x=x*2.03+11.1;z=z*2.01-7.3;}return v/total;}
    function lago(m){return!!m.titicaca||/titicaca/i.test(m.bioma?.nombre||'');}
    function alturaContinua(m,x,z){
        const b=m.bioma||{},s=m.semilla||1074;
        if(b.espacio)return-100000;
        const agua=b.agua?.y||0,t=lago(m),a=fbm(x*.00052,z*.00052,s),r=1-Math.abs(2*fbm(x*.0011+5,z*.0011-8,s+29)-1);
        let h;
        if(t){
            const costa=Math.hypot((x+280)/1240,(z+80)/1580)-1+(a-.5)*.36;
            const islote=Math.exp(-((x-630)**2+(z+460)**2)/90000)*135;
            h=agua+clamp(costa,-1.2,1.2)*230+clamp(costa,0,1.4)*r*r*240+islote;
        }else{
            const amplitud=(b.alturaMax||380)*.78;
            const pliegue=Math.abs(Math.sin(x*.0009+z*.00042+(a-.5)*2.4));
            const valle=Math.exp(-(((x+Math.sin(z*.001)*220)/500)**2));
            h=agua-45+amplitud*(r*r*.52+a*.55+pliegue*.38)-valle*85;
        }
        const borde=smooth(1150,2100,Math.hypot(x,z));
        h+=borde*(120+340*r*r);
        h+=(fbm(x*.011,z*.011,s+137,3)-.5)*12;
        // Cordillera exterior continua, con contrafuertes y crestas de varias escalas.
        const lejano=smooth(4500,11000,Math.hypot(x,z));
        const macro=1-Math.abs(2*fbm(x*.00018,z*.00018,s+47)-1);
        const cadena=Math.pow(Math.max(0,Math.sin(x*.00024+z*.00017+(a-.5)*2)),2);
        h+=lejano*(250+macro*macro*1350+cadena*650);
        return h;
    }
    // Interpolación de los mismos dos triángulos de cada celda de la malla.
    // El jugador no colisiona con una fórmula distinta de la superficie visible.
    function altura(m,x,z){
        if(m.bioma?.espacio)return-100000;
        if(Math.abs(x)>TAM/2||Math.abs(z)>TAM/2)return alturaContinua(m,x,z);
        const gx=clamp((x+TAM/2)/PASO,0,SEG-1e-9),gz=clamp((z+TAM/2)/PASO,0,SEG-1e-9),ix=Math.floor(gx),iz=Math.floor(gz),u=gx-ix,v=gz-iz;
        const x0=-TAM/2+ix*PASO,z0=-TAM/2+iz*PASO;
        const a=alturaContinua(m,x0,z0),b=alturaContinua(m,x0+PASO,z0),c=alturaContinua(m,x0,z0+PASO),d=alturaContinua(m,x0+PASO,z0+PASO);
        return u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);
    }
    // Ruido original horneado una vez, con mipmaps: las laderas no recalculan
    // centenares de funciones trigonométricas por píxel ni aliasan a distancia.
    const NOISE=`uniform sampler2D uRuido;float ph(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float pn(vec2 p){return texture2D(uRuido,(p+.5)/256.).r;}float pf(vec2 p){return pn(p)*.57+pn(p*2.03+11.)*.28+pn(p*4.07-7.)*.15;}`;
    const VERT=`varying vec3 vP;varying vec3 vN;void main(){vec4 p=modelMatrix*vec4(position,1.);vP=p.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*p;}`;
    const TIERRA=NOISE+`
        uniform vec3 uSol;uniform vec3 uNiebla;uniform float uDetalle;uniform float uHielo;uniform float uMagma;uniform float uAgua;uniform sampler2D uAlturas;
        varying vec3 vP;varying vec3 vN;
        float alturaMapa(vec2 p){vec4 d=texture2D(uAlturas,clamp((p+2100.)/4200.,0.,1.));return(d.r*255.*256.+d.g*255.)/65535.*5000.-1000.;}
        float triplanar(vec3 p,vec3 pesos){return pf(p.yz)*pesos.x+pf(p.xz)*pesos.y+pf(p.xy)*pesos.z;}
        void main(){vec3 n=normalize(vN);float pendiente=1.-clamp(n.y,0.,1.);
            float distancia=length(cameraPosition-vP);float cerca=1.-smoothstep(1400.,6500.,distancia);
            float parche=pf(vP.xz*.003),macro=pf(vP.xz*.0008);
            vec3 suelo=mix(vec3(.18,.165,.115),vec3(.30,.285,.225),parche);
            vec3 hierba=mix(vec3(.095,.13,.065),vec3(.17,.20,.105),parche);
            vec3 pesos=pow(abs(n),vec3(4.));pesos/=max(.001,pesos.x+pesos.y+pesos.z);
            float erosion=triplanar(vP*.022,pesos);
            vec3 roca=mix(vec3(.085,.095,.10),vec3(.29,.27,.23),smoothstep(.22,.75,erosion));
            vec3 color=mix(suelo,hierba,smoothstep(.56,.87,n.y)*(1.-smoothstep(800.,2400.,vP.y)));
            // Parcelas irregulares y matorral del altiplano, de 80 m y 10 m:
            // detalle espacial visible desde vuelo, en vez de grano subpíxel.
            vec2 campoP=mat2(.93,-.367,.367,.93)*(vP.xz+vec2(pn(vP.xz*.001)*150.,pn(vP.zx*.001-5.)*150.))/80.;
            float parcela=ph(floor(campoP));vec2 borde=abs(fract(campoP)-.5);
            float lindero=smoothstep(.46,.498,max(borde.x,borde.y));
            vec3 cultivo=mix(vec3(.065,.092,.035),vec3(.20,.175,.085),parcela);
            cultivo*=1.-lindero*.12;
            float campo=smoothstep(.78,.97,n.y)*(1.-smoothstep(700.,1600.,vP.y))*(1.-smoothstep(.46,.68,macro));
            color=mix(color,cultivo,campo*.60*cerca*(1.-uHielo)*(1.-uMagma));
            float maleza=pf(vP.xz*.075);color*=1.-smoothstep(.52,.76,maleza)*.13*cerca;
            color=mix(color,roca,smoothstep(.16,.52,pendiente));
            if(uDetalle>.4){
                float huella=max(length(dFdx(vP)),length(dFdy(vP)));
                float fino=1.-smoothstep(3.,13.,huella);float micro=triplanar(vP*.13,pesos);
                color*=.91+micro*.18*fino*cerca;
                float relieve=(erosion*5.+micro*1.1*fino)*smoothstep(.1,.5,pendiente)*cerca;
                vec3 sx=dFdx(vP),sy=dFdy(vP),r1=cross(sy,n),r2=cross(n,sx);float det=dot(sx,r1);
                vec3 grad=sign(det)*(dFdx(relieve)*r1+dFdy(relieve)*r2);
                n=normalize(max(abs(det),.00001)*n-grad);
            }
            float nieve=smoothstep(2300.-uHielo*1700.,3000.-uHielo*1800.,vP.y+macro*250.)*smoothstep(.24,.68,n.y);
            color=mix(color,vec3(.68,.73,.76),nieve);
            if(uHielo>.5)color=mix(color,vec3(.29,.38,.44),.32);
            if(uMagma>.5)color=mix(color,vec3(.055,.043,.036),.82);
            float playa=1.-smoothstep(2.,14.,abs(vP.y-uAgua));color=mix(color,vec3(.25,.245,.19),playa*.45);
            float sombra=1.;float interior=(1.-step(1700.,abs(vP.x)))*(1.-step(1700.,abs(vP.z)));
            if(interior>.5&&uDetalle>.4){for(int i=1;i<=6;i++){float d=float(i)*80.;vec2 q=vP.xz+uSol.xz*d;float obstaculo=alturaMapa(q)-(vP.y+uSol.y*d+5.);sombra=min(sombra,1.-smoothstep(0.,18.,obstaculo)*.58);}}
            float dif=max(dot(n,normalize(uSol)),0.);float cielo=.5+.5*max(n.y,0.);
            color*=vec3(.40,.49,.64)*cielo*.50+vec3(1.12,1.00,.82)*dif*sombra*1.02;
            float bruma=1.-exp(-distancia*.000055);bruma=clamp(bruma,0.,.91);
            color=mix(color,uNiebla,bruma);gl_FragColor=vec4(color,1.);
            #include <tonemapping_fragment>
            #include <encodings_fragment>
        }`;
    const AGUA=NOISE+`
        uniform float uTiempo;uniform float uDetalle;uniform float uAgua;uniform float uMagma;uniform vec3 uSol;uniform vec3 uNiebla;uniform sampler2D uAlturas;
        varying vec3 vP;varying vec3 vN;
        void main(){vec2 p=vP.xz;float t=uTiempo;
            float detalle=clamp(220./max(1.,length(cameraPosition-vP)),.025,1.);
            vec3 n=normalize(vec3((sin(p.x*.52+p.y*.17+t*.9)*.009+sin(p.x*.12-p.y*.23+t*.6)*.018)*detalle,1.,(cos(p.y*.47+p.x*.21-t*.7)*.009+cos(p.y*.15-p.x*.19+t*.5)*.018)*detalle));
            vec3 v=normalize(cameraPosition-vP);vec3 reflejo=reflect(-v,n);
            float f=.025+.975*pow(1.-max(0.,dot(v,n)),5.);
            vec3 cielo=mix(vec3(.30,.45,.60),vec3(.03,.095,.20),smoothstep(0.,.8,reflejo.y));
            vec3 profundo=vec3(.004,.025,.036),somero=vec3(.025,.075,.065);
            vec2 uv=clamp((p+2100.)/4200.,0.,1.);vec4 dato=texture2D(uAlturas,uv);float h=(dato.r*255.*256.+dato.g*255.)/65535.*5000.-1000.;
            float dentro=(1.-step(2100.,abs(p.x)))*(1.-step(2100.,abs(p.y)));float profundidad=mix(90.,max(.1,uAgua-h),dentro);
            vec3 color=mix(somero,profundo,smoothstep(1.,65.,profundidad));color=mix(color,cielo,f*.95+.008);
            vec3 mitad=normalize(v+normalize(uSol));float brillo=pow(max(0.,dot(n,mitad)),400.);color+=vec3(1.,.88,.67)*brillo*.85;
            float ribera=(1.-smoothstep(0.,4.,profundidad))*dentro;float espuma=(.45+.55*pn(p*.27+t*.02))*ribera;
            color=mix(color,vec3(.47,.52,.48),espuma*.18);
            if(uMagma>.5){float lava=pow(max(0.,1.-abs(pf(p*.014+vec2(t*.01,0.))-.48)*10.),2.);color=mix(vec3(.035,.016,.009),vec3(1.7,.24,.012),lava);}
            float bruma=clamp(1.-exp(-length(cameraPosition-vP)*.000065),0.,.92);color=mix(color,uNiebla,bruma);
            gl_FragColor=vec4(color,1.);
            #include <tonemapping_fragment>
            #include <encodings_fragment>
        }`;
    function crear(T,m){
        if(m.bioma?.espacio)return null;
        const grupo=new T.Group();grupo.name='paisaje_andino';
        const color=hex=>new T.Color(hex).convertSRGBToLinear();
        const ruidoDatos=new Uint8Array(256*256*4);
        for(let z=0;z<256;z++)for(let x=0;x<256;x++){const i=(z*256+x)*4;ruidoDatos[i]=Math.round(hash(x,z,m.semilla||1074)*255);ruidoDatos[i+1]=ruidoDatos[i+2]=ruidoDatos[i];ruidoDatos[i+3]=255;}
        const texturaRuido=new T.DataTexture(ruidoDatos,256,256,T.RGBAFormat);texturaRuido.wrapS=texturaRuido.wrapT=T.RepeatWrapping;texturaRuido.magFilter=T.LinearFilter;texturaRuido.minFilter=T.LinearMipmapLinearFilter;texturaRuido.generateMipmaps=true;texturaRuido.needsUpdate=true;
        const sol=new T.Vector3(.4,.78,-.45);if(Array.isArray(m.direccionSol))sol.fromArray(m.direccionSol);else if(m.direccionSol?.isVector3)sol.copy(m.direccionSol);sol.normalize();
        const comunes={uSol:{value:sol},uNiebla:{value:color(lago(m)?0xb6b3ad:0xa4bfd0)},uDetalle:{value:1},uHielo:{value:m.idBioma===3?1:0},uMagma:{value:m.idBioma===4?1:0},uAgua:{value:m.bioma.agua?.y||0},uAlturas:{value:null},uRuido:{value:texturaRuido}};
        const tierraMat=new T.ShaderMaterial({vertexShader:VERT,fragmentShader:TIERRA,uniforms:comunes,extensions:{derivatives:true}});
        function superficie(tam,seg,lejano){
            const geo=new T.PlaneGeometry(tam,tam,seg,seg);geo.rotateX(-Math.PI/2);const p=geo.attributes.position;
            for(let i=0;i<p.count;i++){
                let x=p.getX(i),z=p.getZ(i);
                if(lejano){const mitad=tam/2;x=Math.sign(x)*mitad*Math.pow(Math.abs(x)/mitad,1.8);z=Math.sign(z)*mitad*Math.pow(Math.abs(z)/mitad,1.8);p.setX(i,x);p.setZ(i,z);}
                p.setY(i,alturaContinua(m,x,z));
            }
            if(lejano){const anterior=geo.index.array,indices=[];for(let i=0;i<anterior.length;i+=3){const ids=[anterior[i],anterior[i+1],anterior[i+2]];if(ids.every(k=>Math.abs(p.getX(k))<TAM/2-250&&Math.abs(p.getZ(k))<TAM/2-250))continue;indices.push(...ids);}geo.setIndex(indices);}
            geo.computeVertexNormals();geo.computeBoundingSphere();const mesh=new T.Mesh(geo,tierraMat);grupo.add(mesh);return mesh;
        }
        const terreno=superficie(TAM,SEG,false),horizonte=superficie(36000,144,true);terreno.name='terreno_colision';horizonte.name='cordillera_lejana';
        const N=128,datos=new Uint8Array(N*N*4);
        for(let z=0;z<N;z++)for(let x=0;x<N;x++){const h=altura(m,(x/(N-1)-.5)*TAM,(z/(N-1)-.5)*TAM),v=Math.round(clamp((h+1000)/5000,0,1)*65535),i=(z*N+x)*4;datos[i]=v>>>8;datos[i+1]=v&255;datos[i+3]=255;}
        const alturas=new T.DataTexture(datos,N,N,T.RGBAFormat);alturas.minFilter=T.LinearFilter;alturas.magFilter=T.LinearFilter;alturas.needsUpdate=true;
        comunes.uAlturas.value=alturas;
        const aguaMat=new T.ShaderMaterial({vertexShader:VERT,fragmentShader:AGUA,uniforms:{...comunes,uTiempo:{value:0},uAlturas:{value:alturas}},side:T.DoubleSide});
        const agua=new T.Mesh(new T.PlaneGeometry(36000,36000),aguaMat);agua.rotation.x=-Math.PI/2;agua.position.y=comunes.uAgua.value;agua.name='lago_reflejo';grupo.add(agua);
        let tiempo=0,liberado=false;
        function actualizar(dt,camara,prefs={},calidad='alta'){
            if(liberado)return;
            if(!prefs.reducirMovimiento)tiempo+=Math.max(0,Math.min(.1,Number(dt)||0));
            aguaMat.uniforms.uTiempo.value=tiempo;comunes.uDetalle.value=calidad==='baja'?.25:calidad==='media'?.6:1;
        }
        function liberar(){if(liberado)return;liberado=true;if(grupo.parent)grupo.parent.remove(grupo);for(const mesh of [terreno,horizonte,agua])mesh.geometry.dispose();tierraMat.dispose();aguaMat.dispose();alturas.dispose();texturaRuido.dispose();grupo.clear();}
        return Object.freeze({grupo,terreno,agua,actualizar,liberar,diagnostico:()=>({tipo:'paisaje-andino',triangulosTerreno:SEG*SEG*2,triangulosHorizonte:horizonte.geometry.index.count/3,llamadas:3,tiempo,liberado})});
    }
    return Object.freeze({altura,alturaContinua,crear,TAM,SEG,PASO});
});
