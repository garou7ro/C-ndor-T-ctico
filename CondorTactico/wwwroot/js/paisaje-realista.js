// Paisaje andino original: una superficie de colisión y dibujo, escala en metros.
// No utiliza imágenes de otros juegos ni descargas de texturas.
(function(r,f){const api=f(typeof require==='function'&&typeof module==='object'?require('./luz-cielo.js'):r.LuzCieloCondor);if(typeof module==='object'&&module.exports)module.exports=api;else r.PaisajeCondor=api;})(typeof window!=='undefined'?window:globalThis,function(Luz){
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
    // Vértices de la malla, resueltos una vez por mundo. Las crestas más finas que una celda se
    // moderan aquí, antes de dibujar y de colisionar, para que no aparezcan dientes de sierra.
    const mallas=new WeakMap();
    function nudos(m){
        let h=mallas.get(m);if(h)return h;
        const n=SEG+1;h=new Float32Array(n*n);
        for(let j=0;j<n;j++)for(let i=0;i<n;i++)h[j*n+i]=alturaContinua(m,-TAM/2+i*PASO,-TAM/2+j*PASO);
        for(let vuelta=0;vuelta<2;vuelta++){const o=h.slice();for(let j=1;j<SEG;j++)for(let i=1;i<SEG;i++){const k=j*n+i,med=(o[k-1]+o[k+1]+o[k-n]+o[k+n])/4,e=o[k]-med,x=Math.abs(e)-3.5;if(x>0)h[k]=med+Math.sign(e)*(3.5+x*.25);}}
        mallas.set(m,h);return h;
    }
    // Interpolación de los mismos dos triángulos de cada celda de la malla.
    // El jugador no colisiona con una fórmula distinta de la superficie visible.
    function altura(m,x,z){
        if(m.bioma?.espacio)return-100000;
        if(Math.abs(x)>TAM/2||Math.abs(z)>TAM/2)return alturaContinua(m,x,z);
        const gx=clamp((x+TAM/2)/PASO,0,SEG-1e-9),gz=clamp((z+TAM/2)/PASO,0,SEG-1e-9),ix=Math.floor(gx),iz=Math.floor(gz),u=gx-ix,v=gz-iz;
        const h=nudos(m),k=iz*(SEG+1)+ix,a=h[k],b=h[k+1],c=h[k+SEG+1],d=h[k+SEG+2];
        return u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);
    }
    // ---- Texturas propias, generadas una vez y compartidas por todos los mundos ----
    const N_DET=512,N_OLA=256;let datosDetalle=null,datosOlas=null;
    function ruidoPeriodico(x,z,per,s){const i=Math.floor(x),j=Math.floor(z),a=x-i,b=z-j,u=a*a*(3-2*a),v=b*b*(3-2*b),m=k=>((k%per)+per)%per;
        const i0=m(i),i1=m(i+1),j0=m(j),j1=m(j+1);return(hash(i0,j0,s)*(1-u)+hash(i1,j0,s)*u)*(1-v)+(hash(i0,j1,s)*(1-u)+hash(i1,j1,s)*u)*v;}
    // RG: normal de roca fracturada · B: su relieve · A: grano de pasto y tierra.
    function detalle(){
        if(datosDetalle)return datosDetalle;
        const n=N_DET,h=new Float32Array(n*n),d=new Uint8Array(n*n*4);
        for(let z=0;z<n;z++)for(let x=0;x<n;x++){
            let per=6,a=.5,v=0,g=0,ag=.5,peso=1;
            for(let o=0;o<6;o++){const r=ruidoPeriodico(x/n*per,z/n*per,per,11+o*17),c=1-Math.abs(2*r-1);v+=a*c*c*peso;peso=Math.min(1,c*1.4);a*=.54;if(o>1){g+=ag*ruidoPeriodico(x/n*per,z/n*per*1,per,211+o*13);ag*=.62;}per*=2;}
            h[z*n+x]=v;d[(z*n+x)*4+3]=Math.round(clamp((g-.30)*1.35,0,1)*255);
        }
        for(let z=0;z<n;z++)for(let x=0;x<n;x++){const i=z*n+x,dx=h[z*n+(x+1)%n]-h[z*n+(x+n-1)%n],dz=h[((z+1)%n)*n+x]-h[((z+n-1)%n)*n+x];
            d[i*4]=Math.round(clamp(.5-dx*3.4,0,1)*255);d[i*4+1]=Math.round(clamp(.5-dz*3.4,0,1)*255);d[i*4+2]=Math.round(clamp(h[i]*.92,0,1)*255);}
        return datosDetalle=d;
    }
    // Pendientes de oleaje: suma de trenes de onda enteros, así la textura repite sin costura.
    function olas(){
        if(datosOlas)return datosOlas;
        const n=N_OLA,sx=new Float32Array(n*n),sz=new Float32Array(n*n),d=new Uint8Array(n*n*4),ondas=[];
        for(let i=0;i<34;i++){const k=2+Math.pow(hash(i,3,5),1.6)*22,ang=(hash(i,7,9)-.5)*2.5+.6,kx=Math.round(Math.cos(ang)*k),kz=Math.round(Math.sin(ang)*k);if(kx||kz)ondas.push([kx,kz,hash(i,11,2)*6.283,1/Math.pow(Math.hypot(kx,kz),.72)]);}
        for(const [kx,kz,f,a]of ondas)for(let z=0;z<n;z++)for(let x=0;x<n;x++){const c=Math.cos((kx*x+kz*z)/n*6.283185+f)*a,l=Math.hypot(kx,kz);sx[z*n+x]+=c*kx/l;sz[z*n+x]+=c*kz/l;}
        for(let i=0;i<n*n;i++){d[i*4]=Math.round(clamp(.5+sx[i]*.13,0,1)*255);d[i*4+1]=Math.round(clamp(.5+sz[i]*.13,0,1)*255);d[i*4+2]=Math.round(clamp(.5+(sx[i]+sz[i])*.09,0,1)*255);d[i*4+3]=255;}
        return datosOlas=d;
    }
    const VERT=`varying vec3 vP;varying vec3 vN;void main(){vec4 p=modelMatrix*vec4(position,1.);vP=p.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*p;}`;
    const COMUN=Luz.GLSL+`
        uniform sampler2D uAlturas,uHorneado,uDetalleTex,uSombraNubes;uniform float uAgua,uDetalle,uMagma,uHielo,uTiempo;uniform vec4 uAviones[4];
        const float LADO=${TAM.toFixed(1)},NODOS=${(SEG+1).toFixed(1)};
        float relieve(vec2 p){return texture2DLodEXT(uAlturas,((p+LADO*.5)/LADO*(NODOS-1.)+.5)/NODOS,0.).r;}
        float dentro(vec2 p){vec2 q=1.-smoothstep(vec2(LADO*.5-160.),vec2(LADO*.5),abs(p));return q.x*q.y;}
        vec4 horneado(vec2 p){return mix(vec4(1.,1.,.5,0.),texture2DLodEXT(uHorneado,p/LADO+.5,0.),dentro(p));}
        float nublado(vec3 p){vec2 q=p.xz/9600.+.5;return mix(1.,texture2D(uSombraNubes,q).r,(1.-smoothstep(.42,.5,abs(q.x-.5)))*(1.-smoothstep(.42,.5,abs(q.y-.5))));}
        // Sombra elíptica de cada avión, arrojada a lo largo de la dirección del sol.
        float sombraAviones(vec3 p){float s=1.;for(int i=0;i<4;i++){if(uAviones[i].w<=0.)continue;vec3 v=uAviones[i].xyz-p;float t=dot(v,uSol);if(t<0.)continue;float r=uAviones[i].w*(1.+t*.0022);s*=1.-.72*(1.-smoothstep(r*.35,r,length(v-uSol*t)))/(1.+t*.0045);}return s;}
        #define SALIDA gl_FragColor=vec4(max(color,vec3(0.)),1.);
    `;
    const TIERRA=COMUN+`
        varying vec3 vP;varying vec3 vN;
        vec4 tex(vec2 p){return texture2D(uDetalleTex,p);}
        float nn(vec2 p){return tex(p).a;}
        void main(){
            vec3 n=normalize(vN);vec3 geo=n;float dist=length(cameraPosition-vP);float h=vP.y-uAgua;
            float cerca=1.-smoothstep(500.,2600.,dist),medio=1.-smoothstep(2500.,9000.,dist);
            vec4 hr=horneado(vP.xz);
            // Pliegues de erosión a 420 m, 74 m y 11 m. La textura filtra sola a distancia: sin chispeo.
            vec4 g1=tex(vP.xz/420.),g2=tex(vP.xz/74.+.37);
            vec3 pesos=pow(abs(n),vec3(5.));pesos/=pesos.x+pesos.y+pesos.z;
            float pend=1.-n.y;
            vec4 g0=tex(vP.xz/1730.+.61);vec2 e=(g0.rg-.5)*1.5*smoothstep(900.,3200.,dist)+(g1.rg-.5)*1.15*medio+(g2.rg-.5)*.85*mix(.35,1.,cerca);
            vec4 rx=vec4(.5),ry=vec4(.5),rz=vec4(.5);float fino=0.;
            if(uDetalle>.4){rx=tex(vP.zy/38.);ry=tex(vP.xz/21.);rz=tex(vP.xy/38.);
                vec3 dn=vec3(0.,(rx.g-.5),(rx.r-.5))*pesos.x+vec3(ry.r-.5,0.,ry.g-.5)*pesos.y+vec3(rz.r-.5,rz.g-.5,0.)*pesos.z;
                n+=dn*(.55+1.1*smoothstep(.08,.4,pend))*mix(.12,1.,cerca);
                fino=rx.b*pesos.x+ry.b*pesos.y+rz.b*pesos.z;}
            n+=vec3(e.x,0.,e.y)*(.35+1.5*smoothstep(.04,.45,pend));n=normalize(n);
            float ladera=smoothstep(.13,.42,1.-n.y+(g2.b-.45)*.18);
            // ---- Suelos ----
            float macro=nn(vP.xz/2100.)*.6+nn(vP.xz/830.+.2)*.4,parche=nn(vP.xz/160.),grano=uDetalle>.4?nn(vP.xz/9.):.5;
            float humedad=(1.-smoothstep(4.,95.,h))*.75+smoothstep(.52,.40,hr.b)*.45;
            vec3 ichu=mix(vec3(.335,.250,.130),vec3(.215,.180,.095),parche),verde=mix(vec3(.085,.125,.045),vec3(.150,.165,.065),grano),tierra=mix(vec3(.265,.155,.085),vec3(.19,.125,.080),macro);
            vec3 suelo=mix(ichu,verde,clamp(humedad+(macro-.5)*1.1,0.,1.));
            suelo=mix(suelo,tierra,smoothstep(.56,.80,parche*.6+macro*.4)*.75);suelo*=.72+.56*grano;
            vec3 color=suelo;
            // Chacras del altiplano: parcelas giradas por zona, surcos y pircas de piedra.
            float plano=smoothstep(.93,.985,geo.y)*(1.-smoothstep(150.,260.,h))*smoothstep(5.,14.,h);
            if(plano>.01){
                vec2 zona=floor(vP.xz/610.);float giro=fract(sin(dot(zona,vec2(12.9,78.2)))*43758.5)*1.5;vec2 q=mat2(cos(giro),-sin(giro),sin(giro),cos(giro))*vP.xz/vec2(74.,46.);
                q.x+=floor(q.y)*.37;vec2 id=floor(q),f=abs(fract(q)-.5);float r=fract(sin(dot(id,vec2(127.1,311.7)))*43758.5453);
                vec3 cul=r<.28?vec3(.20,.235,.055):r<.5?vec3(.42,.31,.085):r<.68?vec3(.255,.15,.085):r<.84?vec3(.125,.165,.055):vec3(.33,.20,.23);
                float surco=sin(q.y*46.*(r>.5?1.:.6)*2.)*.5+.5;cul*=.80+.32*surco*cerca+.2*(grano-.5);
                float pirca=smoothstep(.472,.488,max(f.x*1.012,f.y))*(1.-smoothstep(1100.,2600.,dist));cul=mix(cul,vec3(.155,.14,.12),pirca*.8);
                float vecindad=smoothstep(.40,.56,nn(vP.xz/1300.+.6));color=mix(color,cul,plano*vecindad*.86*(1.-uHielo)*(1.-uMagma));}
            // Andenes: terrazas de cultivo talladas en la ladera, con muro de piedra y descanso verde.
            float anden=smoothstep(.045,.10,1.-geo.y)*(1.-smoothstep(.20,.34,1.-geo.y))*smoothstep(12.,24.,h)*(1.-smoothstep(150.,240.,h))*smoothstep(.50,.62,nn(vP.xz/940.+.81))*(1.-uHielo)*(1.-uMagma);
            if(anden>.01){float k=h/6.5,af=fwidth(k),f=fract(k);float muro=1.-smoothstep(.20,.20+af+.03,f);float vis=anden*(1.-smoothstep(.35,.9,af));
                vec2 cu=normalize(geo.xz+1e-5);n=normalize(mix(n,muro>.5?vec3(cu.x,.35,cu.y):vec3(cu.x*.05,1.,cu.y*.05),vis*.85));
                vec3 piso=mix(vec3(.16,.20,.055),vec3(.36,.29,.10),step(.5,fract(sin(floor(k)*7.13)*913.7)));color=mix(color,mix(piso*(.75+.5*grano),vec3(.17,.155,.135)*(.55+.8*fino),muro),vis*.92);}
            // ---- Roca: estratos inclinados, óxidos y musgo seco ----
            float estrato=nn(vec2((vP.y+g1.b*60.)/62.,macro*.7));
            vec3 roca=mix(vec3(.115,.098,.085),vec3(.335,.262,.20),smoothstep(.25,.80,estrato*.55+g2.b*.55));
            roca=mix(roca,vec3(.33,.165,.095),smoothstep(.58,.80,nn(vP.xz/510.+.44))*.55);roca*=.55+.95*mix(g2.b,fino,.5*cerca+.15);
            color=mix(color,roca,ladera);
            // ---- Territorios especiales ----
            float nieve=smoothstep(1120.-uHielo*1080.,1520.-uHielo*1120.,vP.y+macro*260.+(g0.b-.5)*420.)*smoothstep(.40,.74,n.y);
            float brilloSuelo=0.;vec3 emision=vec3(0.);
            if(uHielo>.5){color=mix(color*.75,vec3(.17,.27,.36),ladera*.65);color=mix(color,vec3(.74,.81,.88),smoothstep(.50,.80,n.y+(g2.b-.5)*.3));brilloSuelo=.5;}
            if(uMagma>.5){color=mix(vec3(.030,.026,.026),vec3(.085,.070,.066),fino*.6+parche*.4);color=mix(color,vec3(.13,.055,.03),smoothstep(.55,.8,macro)*.6);
                float grieta=pow(max(0.,1.-abs(g1.b-.40)*8.),3.)*(1.-smoothstep(30.,190.,h))+pow(max(0.,1.-abs(g2.b-.36)*9.),4.)*(1.-smoothstep(4.,60.,h));emision=vec3(3.4,.62,.06)*grieta*(.7+.3*sin(uTiempo*.8+macro*20.));}
            color=mix(color,vec3(.56,.60,.66),nieve*(1.-uMagma));
            // Orilla: arena clara, franja mojada y totorales oscuros.
            float orilla=(1.-smoothstep(1.,9.,h))*(1.-uMagma);color=mix(color,vec3(.37,.32,.225)*(.8+.4*grano),orilla*.8*(1.-ladera));color*=mix(1.,.46,(1.-smoothstep(.2,2.6,h))*(1.-uMagma));
            // ---- Luz ----
            float dif=clamp(dot(n,uSol),0.,1.),rasante=smoothstep(-.02,.10,dot(geo,uSol));
            float sol=dif*rasante*hr.r*nublado(vP)*sombraAviones(vP);float ao=mix(1.,hr.g,.9)*mix(1.,.62+.55*mix(g2.b,fino,.5),.75);
            vec3 v=normalize(cameraPosition-vP),m=normalize(v+uSol);
            vec3 luz=uLuzSol*sol+uAmbiente*(.34+.50*max(n.y,0.))*ao+uSuelo*uLuzSol*.20*(1.-n.y*.5)*ao;
            // Pelusa de pasto y nieve: brillo a contraluz, lo que da vida a las laderas al volar hacia el sol.
            float contra=pow(1.-max(dot(n,v),0.),4.)*pow(max(dot(-v,uSol),0.),3.);
            color=color*luz+color*uLuzSol*contra*sol*.9+uLuzSol*pow(max(dot(n,m),0.),48.)*(nieve+brilloSuelo)*.22*sol+emision;
            if(uMagma>.5)color+=vec3(.9,.16,.02)*(1.-smoothstep(0.,130.,h))*(.5+.5*max(-n.y+.6,0.))*.055;
            vec4 aire=perspectivaAerea(cameraPosition,vP,uAgua);color=mix(color,aire.rgb,aire.a);
            SALIDA
            #include <tonemapping_fragment>
            #include <encodings_fragment>
        }`;
    const AGUA=COMUN+`
        uniform sampler2D uOlas;varying vec3 vP;varying vec3 vN;
        #ifdef PANORAMA
        CONSULTA_CIELO
        #endif
        vec2 ola(vec2 p){return texture2D(uOlas,p).rg-.5;}
        void main(){
            vec2 p=vP.xz;float t=uTiempo,dist=length(cameraPosition-vP);vec3 v=(cameraPosition-vP)/dist;vec3 color;
            float d=dentro(p),fondo=mix(110.,max(.02,-relieve(p)),d);
            if(uMagma>.5){
                vec2 q=p+vec2(t*2.2,t*1.1);float a=texture2D(uDetalleTex,q/330.).b,b=texture2D(uDetalleTex,q/95.-t*.004).b,placa=smoothstep(.36,.62,a*.62+b*.38);
                float vena=pow(max(0.,1.-abs(a*.6+b*.4-.42)*7.),2.);color=mix(vec3(5.2,1.15,.10),vec3(.045,.028,.024),placa)+vec3(4.,.55,.04)*vena;color*=.86+.14*sin(t*.7+a*9.);
            }else{
                // Brisa, marejada y rizo; las rachas oscurecen zonas enteras como en un lago real.
                float racha=texture2D(uDetalleTex,p/3400.+t*.0008).a*.55+texture2D(uDetalleTex,p.yx/1300.-t*.0014).a*.45,viento=smoothstep(.18,.86,racha);
                vec2 s=ola(p/340.+vec2(t*.0052,t*.0031))*.55+ola(p.yx/118.-vec2(t*.013,-t*.009))*.75;
                if(uDetalle>.4)s+=ola(p/37.+vec2(-t*.040,t*.026))*(.55+.6*viento)+ola(p.yx/13.+vec2(t*.09,t*.07))*.55*viento*(1.-smoothstep(150.,900.,dist));
                float amp=mix(.16,.36,viento)*mix(1.,.55,smoothstep(300.,4000.,dist))*smoothstep(.0,5.,fondo);
                vec3 n=normalize(vec3(-s.x*amp,1.,-s.y*amp));float nv=max(dot(n,v),.02);
                float rug=mix(.045,.11,viento)+smoothstep(200.,5000.,dist)*.13;
                float f=.02+.98*pow(1.-nv,5.)*(1.-rug*1.6);
                vec3 r=reflect(-v,n);r.y=abs(r.y)+.008;r=normalize(r);
                vec3 cielo=atmosfera(r);
                #ifdef PANORAMA
                    vec4 nb=nubes(vP,normalize(vec3(r.x,r.y+.015,r.z)));cielo=nb.rgb+nb.a*cielo;
                #endif
                // Las montañas se reflejan de verdad: el rayo recorre el mapa de alturas.
                if(uDetalle>.4&&d>.0){float k=16.,ant=0.,choca=0.,alto=0.,sob=0.;vec2 toca=p;
                    for(int i=0;i<18;i++){ant=k;k*=1.29;vec2 q=p+r.xz*k;if(max(abs(q.x),abs(q.y))>LADO*.5-40.)break;
                        float hq=relieve(q),ray=r.y*k;if(hq>ray){float mm=(ant+k)*.5;vec2 q2=p+r.xz*mm;if(relieve(q2)<r.y*mm)mm=k;q2=p+r.xz*mm;
                            toca=q2;alto=hq;sob=hq-ray;choca=1.;break;}}
                    if(choca>.5){vec4 hh=horneado(toca);vec3 mon=vec3(.20,.165,.095)*(uLuzSol*hh.r*.42+uAmbiente*.5*hh.g);vec4 a=perspectivaAerea(vP,vec3(toca.x,uAgua+alto,toca.y),uAgua);
                        cielo=mix(cielo,mix(mon,a.rgb,a.a),smoothstep(0.,14.+k*.05,sob));}}
                float sombra=nublado(vP)*mix(1.,texture2D(uHorneado,p/LADO+.5).r,d)*sombraAviones(vP);
                // Cuerpo de agua: turquesa sobre bajíos, azul de altura en el centro.
                vec3 abs3=exp(-fondo*vec3(.30,.085,.060)*uClaridad);vec3 lecho=vec3(.34,.30,.20)*(uLuzSol*.42*sombra+uAmbiente*.45);
                vec3 cuerpo=uTinteAgua*(uLuzSol*.42*sombra+uAmbiente*.75);cuerpo=mix(cuerpo,lecho,abs3);
                cuerpo+=uTinteAgua*uLuzSol*max(0.,s.x*uSol.x+s.y*uSol.z)*viento*.9*sombra;
                color=mix(cuerpo,cielo,clamp(f,0.,1.));
                // Camino de sol: micro-facetas anchas a lo lejos, chispas sueltas de cerca.
                vec3 m=normalize(v+uSol);float nh=max(dot(n,m),0.),al=rug*rug,den=nh*nh*(al*al-1.)+1.,D=al*al/(3.1416*den*den+1e-7);
                float brillo=D*(.02+.98*pow(1.-max(dot(m,v),0.),5.))/(4.*max(nv,.12))*max(uSol.y,.0);
                color+=uLuzSol*min(brillo,26.)*sombra*1.6;
                float esp=texture2D(uDetalleTex,p/19.+vec2(t*.012,-t*.009)).b*.6+texture2D(uDetalleTex,p/7.-t*.018).b*.4;
                float rompe=(1.-smoothstep(.0,3.4,fondo+sin(t*.55+p.x*.021+p.y*.017)*.9))*d,cresta=smoothstep(.70,.86,racha)*smoothstep(.60,.78,esp)*(1.-smoothstep(900.,2600.,dist))*.45;
                color=mix(color,vec3(.80,.84,.86)*(uLuzSol*.34*sombra+uAmbiente*.6),clamp(rompe*smoothstep(.22,.55,esp)+cresta,0.,1.)*.82);
            }
            vec4 aire=perspectivaAerea(cameraPosition,vP,uAgua);color=mix(color,aire.rgb,aire.a);
            SALIDA
            #include <tonemapping_fragment>
            #include <encodings_fragment>
        }`;
    // Tinte del cuerpo de agua y claridad por territorio.
    const AGUAS={titicaca:[[.010,.052,.098],1],1:[[.012,.060,.085],1.1],2:[[.045,.055,.040],2.6],3:[[.010,.070,.105],.8],4:[[.1,.02,0],1]};
    // Sol y oclusión del relieve: el sol no se mueve, así que se resuelven una vez por mundo.
    function hornear(alt,sol,agua){
        const n=SEG+1,M=384,d=new Uint8Array(M*M*4);
        const leer=(x,z)=>{x=clamp(x,0,SEG-.0001);z=clamp(z,0,SEG-.0001);const i=x|0,j=z|0,u=x-i,v=z-j,k=j*n+i;return(alt[k]*(1-u)+alt[k+1]*u)*(1-v)+(alt[k+n]*(1-u)+alt[k+n+1]*u)*v;};
        const l=Math.hypot(sol.x,sol.z)||1,dx=sol.x/l,dz=sol.z/l,sube=sol.y/l;
        for(let z=0;z<M;z++)for(let x=0;x<M;x++){
            const gx=x/(M-1)*SEG,gz=z/(M-1)*SEG,h=Math.max(agua,leer(gx,gz));let libre=1;
            for(let s=1.2,i=0;i<26;i++,s*=1.17){const qx=gx+dx*s,qz=gz+dz*s;if(qx<0||qz<0||qx>SEG||qz>SEG)break;const dd=s*PASO,ex=h+4+sube*dd-leer(qx,qz);libre=Math.min(libre,.5+ex/(dd*.055+5));if(libre<=0)break;}
            let cerrado=0;for(let a=0;a<8;a++){const ca=Math.cos(a*.7854),sa=Math.sin(a*.7854);let m=0;for(const s of [1.5,4,9])m=Math.max(m,(leer(gx+ca*s,gz+sa*s)-h)/(s*PASO));cerrado+=m/(1+m);}
            const curva=(leer(gx-2,gz)+leer(gx+2,gz)+leer(gx,gz-2)+leer(gx,gz+2))*.25-h,i=(z*M+x)*4;
            d[i]=Math.round(clamp(libre,0,1)*255);d[i+1]=Math.round(clamp(1-cerrado/8*1.5,.15,1)*255);d[i+2]=Math.round(clamp(.5-curva*.03,0,1)*255);d[i+3]=255;
        }
        return{datos:d,lado:M};
    }
    function crear(T,m){
        if(m.bioma?.espacio)return null;
        const grupo=new T.Group();grupo.name='paisaje_andino';
        const textura=(datos,w,h,tipo,repetir,mips)=>{const t=new T.DataTexture(datos,w,h,T.RGBAFormat,tipo);t.wrapS=t.wrapT=repetir?T.RepeatWrapping:T.ClampToEdgeWrapping;t.magFilter=T.LinearFilter;t.minFilter=mips?T.LinearMipmapLinearFilter:T.LinearFilter;t.generateMipmaps=!!mips;if(mips)t.anisotropy=8;t.needsUpdate=true;return t;};
        const nivelAgua=m.bioma.agua?.y||0,luz=Luz.uniformes(T,m);
        // Una dirección solar explícita del mundo tiene prioridad sobre la paleta.
        const sol=luz.uSol.value;if(Array.isArray(m.direccionSol))sol.fromArray(m.direccionSol);else if(m.direccionSol?.isVector3)sol.copy(m.direccionSol);sol.normalize();
        const comunes={...luz,uDetalle:{value:1},uHielo:{value:m.idBioma===3?1:0},uMagma:{value:m.idBioma===4?1:0},uAgua:{value:nivelAgua},uTiempo:{value:0},
            uAlturas:{value:null},uHorneado:{value:null},uDetalleTex:{value:textura(detalle(),N_DET,N_DET,T.UnsignedByteType,true,true)},uSombraNubes:{value:textura(new Uint8Array([255,255,255,255]),1,1,T.UnsignedByteType)},
            uAviones:{value:[0,1,2,3].map(()=>new T.Vector4(0,0,0,0))}};
        const blanca=comunes.uSombraNubes.value;
        const tierraMat=new T.ShaderMaterial({vertexShader:VERT,fragmentShader:TIERRA,uniforms:comunes,extensions:{derivatives:true,shaderTextureLOD:true}});
        function superficie(tam,seg,lejano){
            const geo=new T.PlaneGeometry(tam,tam,seg,seg);geo.rotateX(-Math.PI/2);const p=geo.attributes.position;
            for(let i=0;i<p.count;i++){
                let x=p.getX(i),z=p.getZ(i);
                if(lejano){const mitad=tam/2;x=Math.sign(x)*mitad*Math.pow(Math.abs(x)/mitad,1.8);z=Math.sign(z)*mitad*Math.pow(Math.abs(z)/mitad,1.8);p.setX(i,x);p.setZ(i,z);}
                p.setY(i,lejano?alturaContinua(m,x,z):nudos(m)[i]);
            }
            if(lejano){const anterior=geo.index.array,indices=[];for(let i=0;i<anterior.length;i+=3){const ids=[anterior[i],anterior[i+1],anterior[i+2]];if(ids.every(k=>Math.abs(p.getX(k))<TAM/2-250&&Math.abs(p.getZ(k))<TAM/2-250))continue;indices.push(...ids);}geo.setIndex(indices);}
            geo.computeVertexNormals();geo.computeBoundingSphere();const mesh=new T.Mesh(geo,tierraMat);grupo.add(mesh);return mesh;
        }
        const terreno=superficie(TAM,SEG,false),horizonte=superficie(36000,144,true);terreno.name='terreno_colision';horizonte.name='cordillera_lejana';
        // El mapa de alturas son los propios vértices de colisión: orilla, sombras y reflejos coinciden con la malla.
        const n=SEG+1,pos=terreno.geometry.attributes.position,alt=new Float32Array(n*n),media=new Uint16Array(n*n*4);
        for(let i=0;i<n*n;i++){alt[i]=pos.getY(i);media[i*4]=T.DataUtils.toHalfFloat(clamp(alt[i]-nivelAgua,-600,6000));}
        comunes.uAlturas.value=textura(media,n,n,T.HalfFloatType);
        const h=hornear(alt,sol,nivelAgua);comunes.uHorneado.value=textura(h.datos,h.lado,h.lado,T.UnsignedByteType);
        const [tinte,claridad]=AGUAS[lago(m)?'titicaca':m.idBioma]||AGUAS[1];
        const aguaMat=new T.ShaderMaterial({vertexShader:VERT,fragmentShader:AGUA.replace('CONSULTA_CIELO','').replace(/uClaridad/g,claridad.toFixed(2)).replace(/uTinteAgua/g,`vec3(${tinte.join()})`),
            uniforms:{...comunes,uOlas:{value:textura(olas(),N_OLA,N_OLA,T.UnsignedByteType,true,true)}},extensions:{derivatives:true,shaderTextureLOD:true}});
        const agua=new T.Mesh(new T.PlaneGeometry(36000,36000),aguaMat);agua.rotation.x=-Math.PI/2;agua.position.y=nivelAgua;agua.name='lago_reflejo';grupo.add(agua);
        let tiempo=0,liberado=false;
        // El lago refleja las mismas nubes que dibuja el cielo y el suelo recibe su sombra.
        function conectarCielo(cielo,consulta){
            if(liberado||!cielo||aguaMat.defines.PANORAMA)return;
            for(const k of ['uPanA','uPanB','uOriA','uOriB','uMezcla'])aguaMat.uniforms[k]=cielo[k];
            tierraMat.uniforms.uSombraNubes=aguaMat.uniforms.uSombraNubes=cielo.uSombraNubes;
            aguaMat.fragmentShader=AGUA.replace('CONSULTA_CIELO',consulta).replace(/uClaridad/g,claridad.toFixed(2)).replace(/uTinteAgua/g,`vec3(${tinte.join()})`);
            aguaMat.defines.PANORAMA=1;aguaMat.needsUpdate=tierraMat.needsUpdate=true;
        }
        // Hasta cuatro aviones cercanos arrojan sombra: [{x,y,z,radio}]
        function sombrear(aviones){comunes.uAviones.value.forEach((v,i)=>{const a=aviones[i];if(a)v.set(a.x,a.y,a.z,a.radio);else v.w=0;});}
        function actualizar(dt,camara,prefs={},calidad='alta'){
            if(liberado)return;
            if(!prefs.reducirMovimiento)tiempo+=Math.max(0,Math.min(.1,Number(dt)||0));
            comunes.uTiempo.value=tiempo;comunes.uDetalle.value=calidad==='baja'?.25:calidad==='media'?.6:1;
        }
        function liberar(){if(liberado)return;liberado=true;if(grupo.parent)grupo.parent.remove(grupo);for(const mesh of [terreno,horizonte,agua])mesh.geometry.dispose();tierraMat.dispose();aguaMat.dispose();[comunes.uAlturas.value,comunes.uHorneado.value,comunes.uDetalleTex.value,aguaMat.uniforms.uOlas.value,blanca].forEach(t=>t.dispose());grupo.clear();}
        return Object.freeze({grupo,terreno,agua,actualizar,conectarCielo,sombrear,liberar,diagnostico:()=>({tipo:'paisaje-andino',triangulosTerreno:SEG*SEG*2,triangulosHorizonte:horizonte.geometry.index.count/3,llamadas:3,tiempo,liberado})});
    }
    return Object.freeze({altura,alturaContinua,crear,TAM,SEG,PASO,datosTextura:Object.freeze({detalle,olas})});
});
