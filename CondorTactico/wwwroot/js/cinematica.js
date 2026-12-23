// Composición de cámara: el mundo 3D se dibuja en HDR y pasa por una óptica virtual.
//   escena HDR + profundidad → bloom en cascada → rayos de sol → desenfoque de fondo (hangar) → revelado
// El HUD no pasa por aquí y conserva su nitidez. En calidad baja se dibuja directo, sin buffers.
window.CinematicaCondor = (function () {
    'use strict';
    const VERTEX = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';

    // Primer descenso: 13 muestras con media de Karis para que un destello de un píxel no parpadee.
    const DESCENSO = `uniform sampler2D imagen;uniform vec2 texel;uniform float umbral;varying vec2 vUv;
        vec3 m(vec2 o){vec3 c=min(texture2D(imagen,vUv+o*texel).rgb,vec3(60.));
            if(umbral>0.){float l=max(c.r,max(c.g,c.b));c*=smoothstep(umbral*.55,umbral*1.9,l);}
            return max(c,vec3(0.));}
        vec3 k(vec3 a,vec3 b,vec3 c,vec3 d){vec3 s=(a+b+c+d)*.25;return umbral>0.?s/(1.+max(s.r,max(s.g,s.b))*.22):s;}
        void main(){
            vec3 a=m(vec2(-2,2)),b=m(vec2(0,2)),c=m(vec2(2,2)),d=m(vec2(-2,0)),e=m(vec2(0)),f=m(vec2(2,0)),g=m(vec2(-2,-2)),h=m(vec2(0,-2)),i=m(vec2(2,-2));
            vec3 j=m(vec2(-1,1)),l=m(vec2(1,1)),n=m(vec2(-1,-1)),o=m(vec2(1,-1));
            gl_FragColor=vec4(k(j,l,n,o)*.5+(k(a,b,d,e)+k(b,c,e,f)+k(d,e,g,h)+k(e,f,h,i))*.125,1.);
        }`;
    const ASCENSO = `uniform sampler2D imagen;uniform vec2 texel;uniform float peso;varying vec2 vUv;
        void main(){vec3 s=texture2D(imagen,vUv).rgb*4.;
            s+=(texture2D(imagen,vUv+vec2(texel.x,0.)).rgb+texture2D(imagen,vUv-vec2(texel.x,0.)).rgb+texture2D(imagen,vUv+vec2(0.,texel.y)).rgb+texture2D(imagen,vUv-vec2(0.,texel.y)).rgb)*2.;
            s+=texture2D(imagen,vUv+texel).rgb+texture2D(imagen,vUv-texel).rgb+texture2D(imagen,vUv+vec2(texel.x,-texel.y)).rgb+texture2D(imagen,vUv+vec2(-texel.x,texel.y)).rgb;
            gl_FragColor=vec4(s/16.*peso,1.);}`;
    // Rayos: el cielo visible (profundidad infinita) se arrastra desde el sol; montañas y aviones los cortan.
    const RAYOS = `uniform sampler2D imagen,profundidad;uniform vec2 solUv;uniform float aspecto;varying vec2 vUv;
        float az(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
        void main(){vec2 paso=(solUv-vUv)*(.92/26.),p=vUv+paso*az(gl_FragCoord.xy);vec3 s=vec3(0.);float w=1.;
            for(int i=0;i<26;i++){
                if(p.x>0.&&p.x<1.&&p.y>0.&&p.y<1.){float libre=step(.99999,texture2D(profundidad,p).r);
                    vec2 r=(p-solUv)*vec2(aspecto,1.);
                    s+=min(texture2D(imagen,p).rgb,vec3(6.))*libre*exp(-dot(r,r)*9.)*w;}
                w*=.955;p+=paso;}
            gl_FragColor=vec4(s/26.,1.);}`;
    // Desenfoque de objetivo en espiral áurea; el radio crece solo detrás del plano de enfoque.
    const ENFOQUE = `uniform sampler2D imagen,profundidad;uniform vec2 texel,camara;uniform vec2 foco;varying vec2 vUv;
        float z(vec2 p){float d=texture2DLodEXT(profundidad,p,0.).r*2.-1.;return 2.*camara.x*camara.y/(camara.y+camara.x-d*(camara.y-camara.x));}
        float coc(float v){return clamp((v-foco.x)/foco.y,0.,1.);}
        void main(){float c0=coc(z(vUv));vec3 s=min(texture2D(imagen,vUv).rgb,vec3(12.));float t=1.;float r=1.;
            for(int i=0;i<30;i++){float a=float(i)*2.39996323;r+=1./r;vec2 p=vUv+vec2(cos(a),sin(a))*(r-1.)*texel*1.55*max(.12,c0);
                float c=coc(z(p));vec3 m=min(texture2D(imagen,p).rgb,vec3(12.));float w=smoothstep(0.,.35,c)*(1.+min(4.,dot(m,vec3(.3)))*.5);
                s+=m*w;t+=w;}
            gl_FragColor=vec4(s/t,c0);}`;
    // Oclusión ambiental de contacto en media resolución (solo hangar).
    const OCLUSION = `uniform sampler2D profundidad;uniform vec2 texel,camara;uniform vec2 escala;varying vec2 vUv;
        float z(vec2 p){float d=texture2DLodEXT(profundidad,p,0.).r*2.-1.;return 2.*camara.x*camara.y/(camara.y+camara.x-d*(camara.y-camara.x));}
        vec3 pos(vec2 p){float v=z(p);return vec3((p*2.-1.)*escala*v,-v);}
        float az(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
        void main(){vec3 o=pos(vUv);if(-o.z>60.){gl_FragColor=vec4(1.);return;}
            vec3 dx=pos(vUv+vec2(texel.x,0.))-o,dx2=o-pos(vUv-vec2(texel.x,0.)),dy=pos(vUv+vec2(0.,texel.y))-o,dy2=o-pos(vUv-vec2(0.,texel.y));
            dx=abs(dx.z)<abs(dx2.z)?dx:dx2;dy=abs(dy.z)<abs(dy2.z)?dy:dy2;vec3 n=normalize(cross(dx,dy));
            float ang=az(gl_FragCoord.xy)*6.2831,s=0.;
            for(int i=0;i<12;i++){float f=(float(i)+.5)/12.,a=ang+f*18.85,r=f*f*.95+.03;
                vec2 u=vUv+vec2(cos(a),sin(a))*r/(escala*2.*-o.z);vec3 v=pos(u)-o;float d2=dot(v,v);
                s+=max(0.,dot(v,n)-.012*-o.z*.1)/(d2+.02)*step(d2,2.2)*(1.-f*.4);}
            gl_FragColor=vec4(vec3(mix(clamp(1.-s*.085,0.,1.),1.,smoothstep(18.,42.,-o.z))),1.);}`;

    const REVELADO = `uniform sampler2D imagen,brillo,rayos,fondo,oclusion;uniform vec2 texel,solUv;uniform vec3 sombras,luces,colorSol;
        uniform float intensidad,halo,conRayos,conFondo,conOclusion,exposicion,contraste,saturacion,suavizar,aspecto,tiempo,solVisible,velocidad,dano,desmayo,destello;
        varying vec2 vUv;
        float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
        float az(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
        // Curva fílmica con tramo recto en medios (0,18 entra y sale como 0,18) y hombro amplio.
        vec3 curva(vec3 x){const float m=.22,a=1.,l0=.532*(1.-m);const float S0=m+l0,S1=m+a*l0,C2=a/(1.-S1);
            vec3 w0=1.-smoothstep(0.,m,x),w2=step(m+l0,x),w1=1.-w0-w2;
            vec3 T=m*pow(max(x/m,0.),vec3(1.08)),L=m+a*(x-m),S=1.-(1.-S1)*exp(-C2*(x-S0));return T*w0+L*w1+S*w2;}
        vec3 toma(vec2 p){vec3 c=texture2D(imagen,p).rgb;if(conFondo>.5){vec4 f=texture2D(fondo,p);c=mix(c,f.rgb,smoothstep(.02,.22,f.a));}return c;}
        vec3 reflejo(vec2 centro,float r,vec3 tinte){vec2 d=(vUv-centro)*vec2(aspecto,1.);float q=length(d)/r;return tinte*(smoothstep(1.,.86,q)*.35+smoothstep(1.,.93,q)*smoothstep(.80,.96,q)*.9);}
        void main(){
            vec2 p=vUv-.5;float r2=dot(p*vec2(aspecto/1.6,1.),p*vec2(aspecto/1.6,1.));
            float g=az(gl_FragCoord.xy+floor(mod(tiempo*24.,64.))*5.588);
            vec3 c;
            // Aberración y arrastre radial: solo en los bordes, el blanco del centro queda nítido.
            float arr=velocidad*smoothstep(.05,.42,r2);
            if(arr>.002){c=vec3(0.);vec2 dir=p*arr*.075;for(int i=0;i<7;i++){float f=(float(i)+g)/7.;c+=toma(vUv-dir*f);}c/=7.;}
            else c=toma(vUv);
            float ca=(.0011+dano*.006+velocidad*.0003)*intensidad*smoothstep(.02,.40,r2);
            if(ca>.0002&&arr<=.002){c.r=mix(c.r,toma(vUv-p*ca*2.2).r,.85);c.b=mix(c.b,toma(vUv+p*ca*2.2).b,.85);}
            if(suavizar>.5){vec3 n=texture2D(imagen,vUv+vec2(0.,texel.y)).rgb,s=texture2D(imagen,vUv-vec2(0.,texel.y)).rgb,e=texture2D(imagen,vUv+vec2(texel.x,0.)).rgb,w=texture2D(imagen,vUv-vec2(texel.x,0.)).rgb;
                float ln=lum(n),ls=lum(s),le=lum(e),lw=lum(w),k=max(max(ln,ls),max(le,lw))-min(min(ln,ls),min(le,lw));c=mix(c,abs(ln-ls)<abs(le-lw)?(n+s)*.5:(e+w)*.5,smoothstep(.08,.28,k)*.35);}
            if(conOclusion>.5){vec2 t=texel*2.;float o=(texture2D(oclusion,vUv+t*vec2(.5,1.5)).r+texture2D(oclusion,vUv+t*vec2(-1.5,.5)).r+texture2D(oclusion,vUv+t*vec2(-.5,-1.5)).r+texture2D(oclusion,vUv+t*vec2(1.5,-.5)).r)*.25;c*=mix(1.,o,.9);}
            c=max(c,vec3(0.));
            vec3 b=texture2D(brillo,vUv).rgb*halo;
            c+=b*(.10+.14*intensidad);
            if(conRayos>.5){vec2 t=texel*3.;c+=(texture2D(rayos,vUv+t).rgb+texture2D(rayos,vUv-t).rgb+texture2D(rayos,vUv+vec2(t.x,-t.y)).rgb+texture2D(rayos,vUv+vec2(-t.x,t.y)).rgb)*colorSol*.1375*intensidad;}
            if(solVisible>.01){vec2 s=solUv-.5;vec3 f=vec3(0.);
                f+=reflejo(.5-s*.42,.085,vec3(.10,.22,.34));f+=reflejo(.5-s*.80,.045,vec3(.34,.20,.08));f+=reflejo(.5-s*1.25,.16,vec3(.05,.11,.16));f+=reflejo(.5+s*.40,.030,vec3(.28,.30,.14));
                vec2 q=(vUv-solUv)*vec2(aspecto,1.);f+=vec3(.55,.62,.85)*exp(-abs(q.y)*190.)*exp(-abs(q.x)*3.6)*.28;
                f+=vec3(1.,.72,.42)*exp(-length(q)*4.6)*.10;
                c+=f*colorSol*solVisible*.55*intensidad;}
            c+=vec3(1.,.95,.86)*destello;
            c*=exposicion;
            // Etalonaje: sombras y luces con tinte propio del territorio, en torno al gris medio.
            float l=lum(c);c*=mix(vec3(1.),mix(sombras,luces,smoothstep(.02,.75,l)),intensidad);
            c=max(vec3(0.),mix(vec3(lum(c)),c,1.+(saturacion-1.)*intensidad));
            c=.18*pow(max(c/.18,vec3(1e-4)),vec3(1.+(contraste-1.)*intensidad));
            // Mitad por canal y mitad por luminancia máxima: los fuegos llegan a blanco sin virar de tono antes.
            float mx=max(c.r,max(c.g,c.b));vec3 h=c/max(mx,1e-4)*curva(vec3(mx)).r;c=mix(curva(c),h,.38);
            c*=1.-smoothstep(.16,.78,r2)*.40*intensidad;
            if(dano>.001){float e=smoothstep(.10,.62,r2);c=mix(c,vec3(lum(c))*vec3(1.25,.30,.24),e*dano*.72);}
            if(desmayo>.001){float d=smoothstep(.62-desmayo*.62,.95-desmayo*.55,sqrt(r2)*1.35);c=mix(c,vec3(lum(c)),desmayo*.55)*(1.-d*.93);}
            // Grano de película proporcional a la luz: sin trama visible en las sombras.
            vec2 gp=fract((gl_FragCoord.xy+floor(mod(tiempo*24.,64.))*vec2(37.,17.))*vec2(.1031,.1030));gp+=dot(gp,gp.yx+33.33);float grano=fract((gp.x+gp.y)*gp.x*gp.y)-.5;
            c+=grano*(.0012+.05*c*(1.-.7*lum(c)))*intensidad;
            c=clamp(c,0.,1.);
            gl_FragColor=vec4(c,1.);
            #include <encodings_fragment>
            gl_FragColor.rgb+=(g-.5)/255.;
        }`;

    // Etalonaje por territorio. Valores cercanos a 1: el arte manda, la óptica une.
    const ETALONAJES = {
        hangar: { sombras: [.90, .98, 1.12], luces: [1.045, 1, .945], contraste: 1.09, saturacion: 1.08 },
        titicaca: { sombras: [.92, .99, 1.10], luces: [1.05, 1.005, .94], contraste: 1.08, saturacion: 1.13 },
        1: { sombras: [.94, 1, 1.07], luces: [1.03, 1.005, .96], contraste: 1.06, saturacion: 1.10 },
        2: { sombras: [.96, .97, 1.10], luces: [1.06, 1, .92], contraste: 1.09, saturacion: 1.08 },
        3: { sombras: [.92, 1, 1.12], luces: [1.01, 1.01, 1.01], contraste: 1.05, saturacion: 1.04 },
        4: { sombras: [1.02, .95, 1.02], luces: [1.07, .985, .90], contraste: 1.11, saturacion: 1.10 },
        5: { sombras: [.95, .97, 1.12], luces: [1.02, 1, 1.02], contraste: 1.08, saturacion: 1.12 }
    };

    function crear(renderer) {
        const T = window.THREE;
        const pantalla = new T.Scene(), camara = new T.Camera(), geometria = new T.PlaneGeometry(2, 2), materiales = [];
        const v2 = () => ({ value: new T.Vector2() }), v3 = () => ({ value: new T.Vector3(1, 1, 1) }), n = v => ({ value: v }), tex = () => ({ value: null });
        const material = (fragmentShader, uniforms, extra) => {
            const m = new T.ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, extensions: { shaderTextureLOD: true }, ...extra });
            materiales.push(m); return m;
        };
        const descender = material(DESCENSO, { imagen: tex(), texel: v2(), umbral: n(0) });
        const ascender = material(ASCENSO, { imagen: tex(), texel: v2(), peso: n(1) }, { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendEquation: T.AddEquation, transparent: true });
        const rayar = material(RAYOS, { imagen: tex(), profundidad: tex(), solUv: v2(), aspecto: n(1) });
        const enfocar = material(ENFOQUE, { imagen: tex(), profundidad: tex(), texel: v2(), camara: v2(), foco: v2() });
        const ocluir = material(OCLUSION, { profundidad: tex(), texel: v2(), camara: v2(), escala: v2() });
        const revelar = material(REVELADO, {
            imagen: tex(), brillo: tex(), rayos: tex(), fondo: tex(), oclusion: tex(), texel: v2(), solUv: v2(), sombras: v3(), luces: v3(), colorSol: v3(),
            intensidad: n(.8), halo: n(0), conRayos: n(0), conFondo: n(0), conOclusion: n(0), exposicion: n(1), contraste: n(1), saturacion: n(1), suavizar: n(0), aspecto: n(1),
            tiempo: n(0), solVisible: n(0), velocidad: n(0), dano: n(0), desmayo: n(0), destello: n(0)
        });
        const quad = new T.Mesh(geometria, revelar); quad.frustumCulled = false; pantalla.add(quad);
        const dimension = new T.Vector2(), proyectado = new T.Vector3(), vista = new T.Vector3();
        let color = null, cascada = [], rtRayos = null, rtFondo = null, rtOclusion = null, firma = '', ancho = 0, alto = 0, muestras = 0;
        let opciones = {}, destruido = false, fotogramas = 0, solSuave = 0;

        function liberarBuffers() {
            if (color && color.depthTexture) color.depthTexture.dispose();
            [color, ...cascada, rtRayos, rtFondo, rtOclusion].forEach(t => { if (t) t.dispose(); });
            color = rtRayos = rtFondo = rtOclusion = null; cascada = []; ancho = alto = 0; firma = '';
        }
        function ajustarBuffers(niveles, hangar) {
            renderer.getDrawingBufferSize(dimension);
            const w = Math.max(1, Math.floor(dimension.x)), h = Math.max(1, Math.floor(dimension.y)), f = [w, h, niveles, hangar].join();
            if (f === firma) return;
            liberarBuffers(); firma = f; ancho = w; alto = h;
            const gl2 = renderer.capabilities.isWebGL2;
            const cfg = { minFilter: T.LinearFilter, magFilter: T.LinearFilter, format: T.RGBAFormat, type: gl2 ? T.HalfFloatType : T.UnsignedByteType, stencilBuffer: false, generateMipmaps: false };
            const multisample = gl2 && T.WebGLMultisampleRenderTarget;
            muestras = multisample ? Math.min(4, renderer.capabilities.maxSamples || 4) : 0;
            color = multisample ? new T.WebGLMultisampleRenderTarget(w, h, cfg) : new T.WebGLRenderTarget(w, h, cfg);
            if (multisample) color.samples = muestras;
            if (gl2) {
                color.depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType);
                color.depthTexture.minFilter = color.depthTexture.magFilter = T.NearestFilter;
            }
            // La cadena de brillo solo existe cuando se usa.
            const plano = (x, y) => new T.WebGLRenderTarget(Math.max(1, x | 0), Math.max(1, y | 0), { ...cfg, depthBuffer: false });
            for (let i = 1; i <= niveles; i++) cascada.push(plano(w / 2 ** i, h / 2 ** i));
            if (niveles && gl2) {
                rtRayos = plano(w / 4, h / 4);
                if (hangar) { rtFondo = plano(w / 2, h / 2); rtOclusion = plano(w / 2, h / 2); }
            }
        }
        function pase(m, destino) { quad.material = m; renderer.setRenderTarget(destino); renderer.render(pantalla, camara); }
        function configurar(cfg) { opciones = { ...opciones, ...cfg }; }
        function intensidadActual() { const v = Number(opciones.intensidadCinematica); return Number.isFinite(v) ? Math.max(0, Math.min(100, v)) / 100 : .8; }
        // ¿Se compone este fotograma? El motor lo consulta para calentar los mismos programas que usará el juego.
        function compone() { return !destruido && opciones.calidadGrafica !== 'baja' && intensidadActual() > 0 && !opciones.altoContraste; }
        // Dibuja en el buffer HDR sin revelar: precompila materiales con la misma codificación que en vuelo.
        function calentar(escena, camaraEscena, soloCompilar) {
            const tono = renderer.toneMapping, previo = renderer.getRenderTarget();
            try {
                if (compone()) { ajustarBuffers(niveles(), false); renderer.toneMapping = T.NoToneMapping; renderer.setRenderTarget(color); }
                if (soloCompilar) renderer.compile(escena, camaraEscena); else renderer.render(escena, camaraEscena);
            } finally { renderer.toneMapping = tono; renderer.setRenderTarget(previo); }
        }
        function niveles() {
            const calidad = opciones.calidadGrafica || 'alta';
            return !opciones.reducirDestellos && (calidad === 'alta' || calidad === 'ultra') ? (calidad === 'ultra' ? 6 : 5) : 0;
        }
        function brillar(m) {
            descender.uniforms.umbral.value = m.umbral;
            let origen = color, w = ancho, h = alto;
            for (const destino of cascada) {
                descender.uniforms.imagen.value = origen.texture; descender.uniforms.texel.value.set(1 / w, 1 / h);
                pase(descender, destino); descender.uniforms.umbral.value = 0; origen = destino; w = destino.width; h = destino.height;
            }
            const limpiar = renderer.autoClear; renderer.autoClear = false;
            for (let i = cascada.length - 1; i > 0; i--) {
                ascender.uniforms.imagen.value = cascada[i].texture; ascender.uniforms.texel.value.set(1 / cascada[i].width, 1 / cascada[i].height);
                ascender.uniforms.peso.value = m.apertura; pase(ascender, cascada[i - 1]);
            }
            renderer.autoClear = limpiar;
        }
        function situarSol(sol, camaraEscena) {
            if (!sol) return false;
            camaraEscena.getWorldDirection(vista);
            proyectado.fromArray(sol.direccion);
            if (vista.dot(proyectado) < .12) return false;
            proyectado.multiplyScalar(1e4).add(camaraEscena.position).project(camaraEscena);
            revelar.uniforms.solUv.value.set(proyectado.x * .5 + .5, proyectado.y * .5 + .5);
            rayar.uniforms.solUv.value.copy(revelar.uniforms.solUv.value);
            return Math.abs(proyectado.x) < 2.1 && Math.abs(proyectado.y) < 2.1;
        }
        // contexto: { modo, nivel, sol:{direccion,color,libre}, velocidad, dano, desmayo, destello, foco:[distancia,transición], etalonaje }
        function renderizar(escena, camaraEscena, contexto = {}) {
            if (!compone()) {
                if (color) liberarBuffers();
                renderer.render(escena, camaraEscena); return;
            }
            const intensidad = intensidadActual(), nv = niveles(), hangar = contexto.modo === 'HANGAR', bloom = nv > 0;
            ajustarBuffers(nv, hangar);
            const previo = renderer.getRenderTarget(), tono = renderer.toneMapping, sombraAuto = renderer.shadowMap.autoUpdate;
            const u = revelar.uniforms;
            try {
                // La curva tonal se aplica una sola vez, al revelar: los emisivos conservan su energía para el bloom.
                renderer.toneMapping = T.NoToneMapping;
                renderer.setRenderTarget(color); renderer.render(escena, camaraEscena);
                renderer.shadowMap.autoUpdate = false;
                const aspecto = ancho / alto, prof = color.depthTexture || null;
                if (bloom) brillar({ umbral: hangar ? 1.05 : 1.15, apertura: hangar ? .92 : .85 });
                const solEnCuadro = bloom && prof && contexto.sol && situarSol(contexto.sol, camaraEscena);
                solSuave += ((solEnCuadro ? (contexto.sol.libre ?? 1) : 0) - solSuave) * .18; if (solSuave < .004) solSuave = 0;
                if (solEnCuadro) {
                    rayar.uniforms.imagen.value = color.texture;
                    rayar.uniforms.profundidad.value = prof; rayar.uniforms.aspecto.value = aspecto; pase(rayar, rtRayos);
                    u.colorSol.value.fromArray(contexto.sol.color || [1, .85, .65]);
                }
                if (rtFondo && prof) {
                    enfocar.uniforms.imagen.value = color.texture; enfocar.uniforms.profundidad.value = prof;
                    enfocar.uniforms.texel.value.set(2 / ancho, 2 / alto).multiplyScalar(alto / 1080); enfocar.uniforms.camara.value.set(camaraEscena.near, camaraEscena.far);
                    enfocar.uniforms.foco.value.fromArray(contexto.foco || [16, 26]); pase(enfocar, rtFondo);
                    const e = ocluir.uniforms; e.profundidad.value = prof; e.texel.value.set(2 / ancho, 2 / alto); e.camara.value.set(camaraEscena.near, camaraEscena.far);
                    const t = Math.tan(camaraEscena.fov * Math.PI / 360) / camaraEscena.zoom; e.escala.value.set(t * camaraEscena.aspect, t); pase(ocluir, rtOclusion);
                }
                const zona = contexto.etalonaje || (hangar ? 'hangar' : Math.max(1, Math.min(5, Math.ceil((contexto.nivel || 1) / 2))));
                const e = ETALONAJES[zona] || ETALONAJES[1], suave = opciones.reducirMovimiento ? 0 : 1, calma = opciones.reducirDestellos ? 0 : 1;
                u.imagen.value = color.texture; u.brillo.value = bloom ? cascada[0].texture : color.texture; u.halo.value = bloom ? 1 : 0;
                u.rayos.value = rtRayos ? rtRayos.texture : null; u.conRayos.value = solEnCuadro && !contexto.sinRayos ? 1 : 0;
                u.fondo.value = rtFondo ? rtFondo.texture : null; u.conFondo.value = rtFondo ? 1 : 0;
                u.oclusion.value = rtOclusion ? rtOclusion.texture : null; u.conOclusion.value = rtOclusion ? 1 : 0;
                u.solVisible.value = solSuave; u.texel.value.set(1 / ancho, 1 / alto); u.aspecto.value = aspecto;
                u.intensidad.value = intensidad; u.exposicion.value = renderer.toneMappingExposure; u.suavizar.value = muestras ? 0 : 1;
                u.sombras.value.fromArray(e.sombras); u.luces.value.fromArray(e.luces); u.contraste.value = e.contraste; u.saturacion.value = e.saturacion;
                u.tiempo.value = suave ? performance.now() / 1000 % 1000 : 0;
                u.velocidad.value = suave * Math.max(0, Math.min(1, contexto.velocidad || 0)) * intensidad;
                u.dano.value = calma * Math.max(0, Math.min(1, contexto.dano || 0));
                u.desmayo.value = suave * Math.max(0, Math.min(1, contexto.desmayo || 0));
                u.destello.value = calma * Math.max(0, Math.min(.6, contexto.destello || 0));
                pase(revelar, previo); fotogramas++;
            } finally { renderer.toneMapping = tono; renderer.shadowMap.autoUpdate = sombraAuto; renderer.setRenderTarget(previo); }
        }
        function destruir() {
            if (destruido) return;
            destruido = true; liberarBuffers(); materiales.forEach(m => m.dispose()); geometria.dispose();
        }
        // buffers: 0 directo · 1 revelado simple · 3 cadena completa (escena, brillo y luz solar)
        return { configurar, renderizar, calentar, compone, destruir,
            diagnostico: () => ({ ancho, alto, bloom: cascada.length > 0, buffers: color ? (cascada.length ? 3 : 1) : 0, muestras: color ? muestras : 0, hdr: !!color && color.texture.type === T.HalfFloatType, niveles: cascada.length, fotogramas }) };
    }
    return { crear };
})();
