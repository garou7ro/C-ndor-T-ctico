// Firmas originales de los dieciséis aviones. El arte y el audio no alteran la balística.
(function (global, fabrica) {
    'use strict';
    const api = fabrica();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (global) global.ArsenalCondor = api;
})(typeof window !== 'undefined' ? window : null, function () {
    'use strict';
    // [avión, firma, forma, frecuencia inicial/final, duración, armónicos,
    //  modulación FM, relación FM, ruido, ritmo, frecuencia/tipo de turbina]
    const datos = [
        ['NAVE_CONDOR_X','Pluma solar',0,740,190,.19,[1,.22,.08],.7,2,.12,0,61,'sawtooth'],
        ['NAVE_F35','Prisma de iones',1,1150,310,.145,[1,.08,.35],1.8,3.1,.04,0,76,'triangle'],
        ['NAVE_F22','Doble filo',2,1850,410,.115,[1,.12,.04,.18],.35,4,.02,2,69,'sine'],
        ['NAVE_B2','Corona Eclipse',3,280,58,.34,[1,.48,.19,.11],2.6,.5,.18,0,39,'triangle'],
        ['NAVE_HALCON','Aguja Saeta',4,2250,670,.095,[1,.08,.03],.24,5,.03,0,91,'sawtooth'],
        ['NAVE_VIBORA','Espiral Ofidio',5,920,160,.22,[1,.25,.08,.07],3.8,1.45,.08,3,73,'sawtooth'],
        ['NAVE_TITAN','Obús Bastión',6,390,72,.28,[1,.6,.26,.12],.45,.7,.38,0,43,'square'],
        ['NAVE_VALKIRIA','Aureola Serafín',7,1300,470,.25,[1,.02,.2,.01,.08],1.6,1.998,.02,2,58,'sine'],
        ['NAVE_F15EX','Martillo de plasma',8,510,95,.235,[1,.45,.3,.16],1.2,.8,.26,0,48,'sawtooth'],
        ['NAVE_F16V','Dardo Aguijón',9,1660,275,.13,[1,.35,.03,.1],.65,2.5,.13,3,84,'triangle'],
        ['NAVE_FA18E','Creciente Manta',10,620,155,.26,[1,.08,.18],2.2,.65,.09,1,54,'triangle'],
        ['NAVE_RAFALE','Tridente Quimera',11,1070,245,.205,[1,.32,.28,.08,.12],1.45,2.7,.14,3,66,'sawtooth'],
        ['NAVE_TYPHOON','Relámpago Tempestad',12,1480,115,.16,[1,.1,.33,.18],4.2,3.7,.29,4,81,'square'],
        ['NAVE_GRIPEN_E','Celdas Libélula',13,1960,530,.155,[1,.03,.19,.04],.9,1.5,.025,4,88,'sine'],
        ['NAVE_SU57','Cruce Némesis',14,860,125,.215,[1,.42,.07,.2],2.85,1.25,.17,2,57,'sawtooth'],
        ['NAVE_J20','Lanza Leviatán',15,450,82,.31,[1,.24,.36,.09],3.2,.75,.21,1,46,'triangle']
    ];
    const perfiles = Object.freeze(Object.fromEntries(datos.map((d, i) => [d[0], Object.freeze({
        id:d[0], nombre:d[1], forma:d[2],
        sonido:Object.freeze({inicio:d[3],fin:d[4],duracion:d[5],armonicos:Object.freeze(d[6]),fm:d[7],relacion:d[8],ruido:d[9],ritmo:d[10],semilla:196613+i*8191}),
        motor:Object.freeze({frecuencia:d[11],relacion:1.007+(i%5)*.006,filtro:280+i*23,tipo:d[12]})
    })])));
    const obtenerPerfil = id => typeof id==='string'&&Object.hasOwn(perfiles,id) ? perfiles[id] : perfiles.NAVE_CONDOR_X;
    const acotar = (v, min, max, defecto) => Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : defecto;

    const vertexShader = `
        varying vec2 vUv;
        varying float vFrente;
        attribute float frontal;
        void main() {
            vUv=uv; vFrente=frontal;
            gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
        }`;
    const fragmentShader = `
        precision highp float;
        uniform vec3 uColor;
        uniform float uForma;
        uniform float uTiempo;
        uniform float uAmenaza;
        uniform float uSobrecarga;
        uniform float uAnimacion;
        varying vec2 vUv;
        varying float vFrente;
        float caja(vec2 p,vec2 b){vec2 q=abs(p)-b;return length(max(q,0.0))+min(max(q.x,q.y),0.0);}
        float tramo(vec2 p,vec2 a,vec2 b,float r){vec2 v=b-a;return length(p-a-v*clamp(dot(p-a,v)/dot(v,v),0.0,1.0))-r;}
        float anillo(vec2 p,vec2 centro,vec2 escala,float r){return abs(length((p-centro)/escala)-1.0)*min(escala.x,escala.y)-r;}
        float rombo(vec2 p,vec2 b){return (abs(p.x)/b.x+abs(p.y)/b.y-1.0)*min(b.x,b.y);}
        float punta(vec2 p,float y,float w,float h){vec2 q=p-vec2(0.0,y);return max(abs(q.x)+q.y*w/h-w*.5,-q.y-h*.5);}
        float firma(vec2 p){
            float d=1.0;
            if(uForma<.5){ // Pluma: caña y dos alas barridas.
                d=tramo(p,vec2(0.0,-.79),vec2(0.0,.82),.075);
                d=min(d,tramo(p,vec2(-.78,-.25),vec2(0.0,.57),.085));
                d=min(d,tramo(p,vec2(.78,-.25),vec2(0.0,.57),.085));
                d=min(d,rombo(p-vec2(0.0,.62),vec2(.20,.27)));
            }else if(uForma<1.5){ // Prisma: diamante hueco con núcleo separado.
                d=abs(rombo(p,vec2(.70,.83)))-.068;
                d=min(d,rombo(p,vec2(.22,.44)));
            }else if(uForma<2.5){ // Dos hojas paralelas, unidas por una pequeña proa.
                d=min(tramo(p,vec2(-.23,-.82),vec2(-.23,.50),.075),tramo(p,vec2(.23,-.82),vec2(.23,.50),.075));
                d=min(d,tramo(p,vec2(-.23,.50),vec2(0.0,.86),.065));
                d=min(d,tramo(p,vec2(.23,.50),vec2(0.0,.86),.065));
            }else if(uForma<3.5){ // Corona: dos aros anchos y perla central.
                d=min(anillo(p,vec2(0.0,.27),vec2(.73,.34),.065),anillo(p,vec2(0.0,-.39),vec2(.49,.23),.055));
                d=min(d,length(p-vec2(0.0,.29))-.13);
            }else if(uForma<4.5){ // Aguja de gran longitud y cabeza fina.
                d=min(tramo(p,vec2(0.0,-.89),vec2(0.0,.60),.047),punta(p,.57,.43,.65));
            }else if(uForma<5.5){ // Dos canales serpenteantes.
                d=max(abs(abs(p.x)-(.15+.20*sin(p.y*7.4)))-.055,abs(p.y)-.81);
                d=min(d,rombo(p-vec2(0.0,.72),vec2(.20,.18)));
            }else if(uForma<6.5){ // Obús: bloque escalonado y dos aletas cortas.
                d=min(caja(p-vec2(0.0,-.08),vec2(.35,.56)),punta(p,.51,.70,.51));
                d=min(d,caja(vec2(abs(p.x)-.52,p.y+.32),vec2(.10,.24)));
            }else if(uForma<7.5){ // Aureola con dos alas abiertas.
                d=anillo(p,vec2(0.0,.41),vec2(.30,.31),.065);
                d=min(d,tramo(p,vec2(-.72,.16),vec2(-.19,-.67),.09));
                d=min(d,tramo(p,vec2(.72,.16),vec2(.19,-.67),.09));
                d=min(d,tramo(p,vec2(0.0,.13),vec2(0.0,-.84),.06));
            }else if(uForma<8.5){ // Martillo: frente macizo ancho y asta gruesa.
                d=min(caja(p-vec2(0.0,.41),vec2(.72,.23)),caja(p-vec2(0.0,-.25),vec2(.14,.55)));
                d=min(d,caja(p-vec2(0.0,-.75),vec2(.30,.08)));
            }else if(uForma<9.5){ // Dardo: cabeza y dos barbas en la cola.
                d=punta(p,.40,.77,.88);
                d=min(d,tramo(p,vec2(0.0,-.79),vec2(0.0,.09),.067));
                d=min(d,tramo(p,vec2(-.36,-.59),vec2(0.0,-.30),.065));
                d=min(d,tramo(p,vec2(.36,-.59),vec2(0.0,-.30),.065));
            }else if(uForma<10.5){ // Creciente: una superficie curva abierta hacia atrás.
                float exterior=length((p-vec2(0.0,.14))/vec2(.82,.60))-1.0;
                float hueco=length((p-vec2(0.0,-.10))/vec2(.68,.53))-1.0;
                d=max(exterior*.60,-hueco*.53);
                d=min(d,tramo(p,vec2(0.0,-.71),vec2(0.0,-.20),.065));
            }else if(uForma<11.5){ // Tridente: tres púas separadas.
                d=tramo(p,vec2(0.0,-.80),vec2(0.0,.85),.073);
                d=min(d,tramo(p,vec2(-.49,-.39),vec2(-.49,.58),.085));
                d=min(d,tramo(p,vec2(.49,-.39),vec2(.49,.58),.085));
                d=min(d,tramo(p,vec2(-.49,-.39),vec2(.49,-.39),.065));
            }else if(uForma<12.5){ // Relámpago: tres planos diagonales en zigzag.
                d=min(tramo(p,vec2(-.27,-.83),vec2(.32,-.09),.12),tramo(p,vec2(.32,-.09),vec2(-.26,.13),.12));
                d=min(d,tramo(p,vec2(-.26,.13),vec2(.27,.83),.12));
            }else if(uForma<13.5){ // Cuatro celdas y un punto de guiado.
                d=rombo(vec2(abs(p.x)-.42,abs(p.y+.10)-.31),vec2(.24,.23));
                d=min(d,rombo(p-vec2(0.0,.71),vec2(.14,.17)));
                d=min(d,tramo(p,vec2(0.0,-.78),vec2(0.0,.31),.045));
            }else if(uForma<14.5){ // Hojas cruzadas con un ojo en la intersección.
                d=min(tramo(p,vec2(-.58,-.71),vec2(.58,.71),.080),tramo(p,vec2(.58,-.71),vec2(-.58,.71),.080));
                d=min(d,anillo(p,vec2(0.0),vec2(.33,.30),.065));
            }else{ // Lanza: gran cabeza y tres segmentos de aceleración.
                d=rombo(p-vec2(0.0,.37),vec2(.50,.48));
                d=min(d,caja(p-vec2(0.0,-.22),vec2(.20,.10)));
                d=min(d,caja(p-vec2(0.0,-.49),vec2(.14,.075)));
                d=min(d,caja(p-vec2(0.0,-.75),vec2(.08,.06)));
            }
            return d;
        }
        void main(){
            vec2 p=vUv*2.0-1.0;
            float d=firma(p);
            if(vFrente>.5){
                // El extremo mantiene una firma visible al venir hacia la cámara.
                float radio=length(p);
                float petalos=3.0+mod(uForma,5.0);
                float borde=.46+.10*cos(atan(p.y,p.x)*petalos+uForma*.3);
                d=abs(radio-borde)-.08;
                d=min(d,radio-.14);
            }
            // La cobertura sigue el tamaño del píxel también al alejarse en arena.
            float aa=clamp(fwidth(d)*.75,.015,.14);
            float cuerpo=1.0-smoothstep(-aa,aa,d);
            float halo=(1.0-smoothstep(.015,.16,d))*(1.0-cuerpo)*.20;
            float borde=(1.0-smoothstep(.015,.065,d))*(1.0-cuerpo);
            float pulso=1.0-uAnimacion*.055*(.5+.5*sin(p.y*8.0-uTiempo*7.0+uForma));
            vec3 tinta=mix(uColor,vec3(1.0),.10*cuerpo);
            vec3 contorno=mix(mix(uColor,vec3(1.0),.30),vec3(1.0,.055,.12),uAmenaza);
            vec3 rgb=mix(tinta,contorno,borde*.92)*pulso;
            float alpha=max(cuerpo*.95,borde*.85*uAmenaza)+halo;
            // Sobrecarga añade un borde fino, conservando la tinta seleccionada.
            alpha=max(alpha,borde*.52*uSobrecarga);
            if(alpha<.012)discard;
            gl_FragColor=vec4(rgb,min(alpha,.97));
            #include <encodings_fragment>
        }`;

    function crear(THREE) {
        const posiciones=[],uv=[],frontal=[];
        function plano(vertices,frente) {
            const orden=[0,1,2,0,2,3],coords=[[0,0],[1,0],[1,1],[0,1]];
            for(const i of orden){posiciones.push(...vertices[i]);uv.push(...coords[i]);frontal.push(frente);}
        }
        plano([[-.5,0,-.5],[.5,0,-.5],[.5,0,.5],[-.5,0,.5]],0);
        plano([[0,-.5,-.5],[0,.5,-.5],[0,.5,.5],[0,-.5,.5]],0);
        plano([[-.42,-.42,.34],[.42,-.42,.34],[.42,.42,.34],[-.42,.42,.34]],1);
        const geometria=new THREE.BufferGeometry();
        geometria.setAttribute('position',new THREE.Float32BufferAttribute(posiciones,3));
        geometria.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
        geometria.setAttribute('frontal',new THREE.Float32BufferAttribute(frontal,1));
        geometria.computeBoundingSphere();
        const reloj={value:0},libres=[],activos=new Set(),todos=new Set();
        const limite=96;
        let destruido=false,creadas=0,reutilizadas=0,descartadas=0,pico=0;
        function nueva() {
            const material=new THREE.ShaderMaterial({
                uniforms:{uColor:{value:new THREE.Color()},uForma:{value:0},uTiempo:reloj,uAmenaza:{value:0},uSobrecarga:{value:0},uAnimacion:{value:1}},
                vertexShader,fragmentShader,transparent:true,depthWrite:false,depthTest:true,side:THREE.DoubleSide,
                blending:THREE.NormalBlending,toneMapped:false,fog:false,extensions:{derivatives:true}
            });
            material.name='Firma_Arsenal';
            const m=new THREE.Mesh(geometria,material);m.name='firmaProyectil';m.userData.firmaProyectil=true;
            m.castShadow=false;m.receiveShadow=false;m.renderOrder=3;
            todos.add(m);creadas++;return m;
        }
        function obtener(id,color,opciones={}) {
            if(destruido)throw new Error('El arsenal ya fue destruido.');
            opciones=opciones&&typeof opciones==='object'?opciones:{};
            let m=libres.pop();if(m)reutilizadas++;else m=nueva();
            const p=obtenerPerfil(id),u=m.material.uniforms;
            u.uColor.value.setHex(Number.isInteger(color)?color&0xffffff:0x00dcff);
            u.uForma.value=p.forma;u.uAmenaza.value=opciones.amenaza?1:0;
            u.uSobrecarga.value=opciones.sobrecarga?1:0;u.uAnimacion.value=opciones.reducirDestellos?0:1;
            m.userData.modeloFirma=p.id;m.position.set(0,0,0);m.quaternion.identity();
            m.scale.set(acotar(opciones.ancho,.01,20,.45),acotar(opciones.ancho,.01,20,.45),acotar(opciones.longitud,.1,100,2));
            m.visible=true;activos.add(m);pico=Math.max(pico,activos.size);return m;
        }
        function liberar(m) {
            if(!activos.delete(m))return false;
            m.visible=false;if(m.parent)m.parent.remove(m);
            if(libres.length<limite&&!destruido)libres.push(m);
            else {m.material.dispose();todos.delete(m);descartadas++;}
            return true;
        }
        function actualizar(tiempo) {if(Number.isFinite(tiempo))reloj.value=Math.max(0,tiempo)%4096;}
        function destruir() {
            if(destruido)return;destruido=true;
            for(const m of todos){m.visible=false;if(m.parent)m.parent.remove(m);m.material.dispose();}
            todos.clear();activos.clear();libres.length=0;geometria.dispose();
        }
        return Object.freeze({obtener,liberar,actualizar,destruir,metricas:()=>({activas:activos.size,inactivas:libres.length,creadas,reutilizadas,descartadas,pico,limiteInactivas:limite,geometrias:destruido?0:1})});
    }

    function generarPCM(id,tasa=44100,sobrecarga=false) {
        const p=obtenerPerfil(id).sonido;
        tasa=Math.round(acotar(tasa,8000,192000,44100));
        const duracion=p.duracion*(sobrecarga?1.08:1),n=Math.ceil(duracion*tasa),muestras=new Float32Array(n);
        let fase=0,semilla=p.semilla,grave=0,medio=0,aire=0,pico=0,media=0;
        const indice=obtenerPerfil(id).forma;
        // Transitorio balístico, cuerpo grave y mecanismo: sin el barrido tonal del láser.
        const cuerpo=(58+p.fin*.105+indice*.7)*(sobrecarga?.94:1);
        const corteGrave=1-Math.exp(-2*Math.PI*(210+indice*11)/tasa);
        const corteMedio=1-Math.exp(-2*Math.PI*(1300+p.inicio*.24)/tasa);
        const corteAire=1-Math.exp(-2*Math.PI*Math.min(tasa*.38,5700+indice*95)/tasa);
        for(let i=0;i<n;i++){
            const t=i/tasa,q=t/duracion;
            semilla=(Math.imul(1664525,semilla)+1013904223)|0;
            const ruido=(semilla>>>0)/2147483648-1;
            grave+=corteGrave*(ruido-grave);medio+=corteMedio*(ruido-medio);aire+=corteAire*(ruido-aire);
            fase+=Math.PI*2*cuerpo*(.78+.22*Math.exp(-t*22))/tasa;
            const ataque=Math.min(1,t/.0008),cola=Math.min(1,(duracion-t)/.016);
            const golpe=(aire-medio)*Math.exp(-t/(.011+indice*.00045))*(1.6+p.ruido);
            const presion=(grave*3.1+Math.sin(fase)*.44)*Math.exp(-t/(.032+duracion*.14));
            const mecanismo=Math.sin(2*Math.PI*(820+indice*61)*t)*Math.exp(-t/.009)*.10;
            const reflexion=medio*.31*Math.exp(-t/(.043+duracion*.13))*(1+.1*Math.sin(q*indice*5));
            const valor=Math.tanh((golpe+presion+mecanismo+reflexion)*1.25)*ataque*cola;
            muestras[i]=valor;media+=valor;
        }
        // Quitar continua antes de normalizar evita clics y conserva margen entre capas.
        media/=n;
        for(let i=0;i<n;i++){muestras[i]-=media*Math.min(1,i/(tasa*.002),(n-1-i)/(tasa*.008));pico=Math.max(pico,Math.abs(muestras[i]));}
        const escala=pico>.0001?.72/pico:1;
        for(let i=0;i<n;i++)muestras[i]*=escala;
        muestras[0]=muestras[n-1]=0;
        return muestras;
    }

    function crearAudio(ctx,bus) {
        const cache=new Map(),voces=new Set();
        const limite=24;
        let destruido=false,emitidas=0,omitidas=0,pico=0;
        // Limitador suave local: nunca expone sumas sin acotar al bus compartido.
        const salida=ctx.createWaveShaper();
        const curva=new Float32Array(2048);
        for(let i=0;i<curva.length;i++){
            const x=i/(curva.length-1)*2-1,a=Math.abs(x);
            curva[i]=Math.sign(x)*(a<=.72?a:.72+.20*(1-Math.exp(-(a-.72)/.20)));
        }
        salida.curve=curva;salida.oversample='2x';salida.connect(bus);
        function terminar(voz) {
            if(!voces.delete(voz))return;
            voz.fuente.onended=null;
            voz.fuente.disconnect();voz.ganancia.disconnect();if(voz.pan)voz.pan.disconnect();
        }
        function disparar(id,opciones={}) {
            opciones=opciones&&typeof opciones==='object'?opciones:{};
            const volumen=acotar(opciones.volumen,0,1,.2);
            if(destruido||(ctx.state&&ctx.state!=='running')||volumen<=0)return false;
            if(voces.size>=limite){omitidas++;return false;}
            const perfil=obtenerPerfil(id),sobrecarga=!!opciones.sobrecarga,clave=perfil.id+(sobrecarga?'/1':'/0');
            let buffer=cache.get(clave);
            if(!buffer){
                const pcm=generarPCM(perfil.id,ctx.sampleRate,sobrecarga);
                buffer=ctx.createBuffer(1,pcm.length,ctx.sampleRate);
                buffer.getChannelData(0).set(pcm);cache.set(clave,buffer);
            }
            const fuente=ctx.createBufferSource(),ganancia=ctx.createGain();
            const pan=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():null;
            fuente.buffer=buffer;ganancia.gain.value=volumen;
            fuente.connect(ganancia);
            if(pan){pan.pan.value=acotar(opciones.pan,-1,1,0);ganancia.connect(pan);pan.connect(salida);}else ganancia.connect(salida);
            const voz={fuente,ganancia,pan};voces.add(voz);pico=Math.max(pico,voces.size);
            fuente.onended=()=>terminar(voz);
            try{fuente.start(ctx.currentTime);emitidas++;return true;}
            catch(_){terminar(voz);return false;}
        }
        function detener() {
            for(const voz of [...voces]){voz.fuente.onended=null;try{voz.fuente.stop();}catch(_){}terminar(voz);}
        }
        function destruir() {if(destruido)return;destruido=true;detener();cache.clear();salida.disconnect();}
        return Object.freeze({disparar,detener,destruir,metricas:()=>({voces:voces.size,buffers:cache.size,emitidas,omitidas,pico,limiteVoces:limite})});
    }
    return Object.freeze({perfiles,obtenerPerfil,crear,crearAudio,generarPCM});
});
