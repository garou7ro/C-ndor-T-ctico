// Composición de luz propia. Solo procesa el mundo 3D; el HUD conserva su nitidez.
// Buffers reutilizables, brillo a resolución reducida y salida directa en calidad baja.
window.CinematicaCondor = (function () {
    'use strict';
    const VERTEX = 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
    const EXTRACCION = `uniform sampler2D imagen; uniform vec2 texel; varying vec2 vUv;
        vec3 luz(vec2 p){vec3 c=texture2D(imagen,p).rgb; float l=max(c.r,max(c.g,c.b)); return c*smoothstep(.62,.98,l);}
        void main(){vec3 c=luz(vUv)*.2;
            c+=(luz(vUv+texel)+luz(vUv-texel)+luz(vUv+vec2(texel.x,-texel.y))+luz(vUv+vec2(-texel.x,texel.y)))*.2;
            gl_FragColor=vec4(c,1.);}`;
    const DESENFOQUE = `uniform sampler2D imagen; uniform vec2 direccion; varying vec2 vUv;
        void main(){vec3 c=texture2D(imagen,vUv).rgb*.227027;
            c+=(texture2D(imagen,vUv+direccion*1.384615).rgb+texture2D(imagen,vUv-direccion*1.384615).rgb)*.316216;
            c+=(texture2D(imagen,vUv+direccion*3.230769).rgb+texture2D(imagen,vUv-direccion*3.230769).rgb)*.070270;
            gl_FragColor=vec4(c,1.);}`;
    const COMPOSICION = `uniform sampler2D imagen; uniform sampler2D brillo; uniform float intensidad;
        uniform float halo; uniform vec3 tinte; uniform vec2 texel; uniform float suavizar; varying vec2 vUv;
        float luminancia(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
        void main(){vec3 c=texture2D(imagen,vUv).rgb;
            if(suavizar>.5){
                vec3 n=texture2D(imagen,vUv+vec2(0.,texel.y)).rgb;
                vec3 s=texture2D(imagen,vUv-vec2(0.,texel.y)).rgb;
                vec3 e=texture2D(imagen,vUv+vec2(texel.x,0.)).rgb;
                vec3 w=texture2D(imagen,vUv-vec2(texel.x,0.)).rgb;
                float l=luminancia(c), ln=luminancia(n), ls=luminancia(s), le=luminancia(e), lw=luminancia(w);
                float contraste=max(max(ln,ls),max(le,lw))-min(min(ln,ls),min(le,lw));
                vec3 vecinos=abs(ln-ls)<abs(le-lw)?(n+s)*.5:(e+w)*.5;
                c=mix(c,vecinos,smoothstep(.08,.28,contraste)*.35);
            }
            // Hombro suave: los emisivos se expanden sin blanquear el color de las amenazas.
            vec3 b=texture2D(brillo,vUv).rgb*halo*intensidad;
            c+=b*(1.-clamp(c,0.,1.))*.28;
            float l=dot(c,vec3(.2126,.7152,.0722));
            c=mix(vec3(l),c,1.+.035*intensidad);
            c+=tinte*(1.-smoothstep(.08,.65,l))*.018*intensidad;
            vec2 p=vUv-.5; float borde=smoothstep(.16,.57,dot(p,p));
            c*=1.-borde*.12*intensidad;
            gl_FragColor=vec4(clamp(c,0.,1.),1.);
            #include <encodings_fragment>
        }`;

    function crear(renderer) {
        const T = window.THREE;
        const pantalla = new T.Scene(), camara = new T.Camera();
        const geometria = new T.PlaneGeometry(2, 2);
        const materiales = [];
        const material = (fragmentShader, uniforms) => {
            const m = new T.ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms,
                depthTest: false, depthWrite: false, toneMapped: false });
            materiales.push(m); return m;
        };
        const extraer = material(EXTRACCION, { imagen: { value: null }, texel: { value: new T.Vector2() } });
        const blur = material(DESENFOQUE, { imagen: { value: null }, direccion: { value: new T.Vector2() } });
        const componer = material(COMPOSICION, { imagen: { value: null }, brillo: { value: null }, intensidad: { value: .8 }, halo: { value: 0 }, tinte: { value: new T.Color(0x246b8c) }, texel: { value: new T.Vector2() }, suavizar: { value: 0 } });
        const quad = new T.Mesh(geometria, componer); quad.frustumCulled = false; pantalla.add(quad);
        const dimension = new T.Vector2();
        let color = null, a = null, b = null, ancho = 0, alto = 0, divisorAnterior = 0, muestras = 0;
        let opciones = {}, destruido = false, fotogramas = 0;
        function liberarBuffers() {
            [color, a, b].forEach(t => { if (t) t.dispose(); });
            color = a = b = null; ancho = alto = divisorAnterior = 0;
        }
        function ajustarBuffers(divisor) {
            renderer.getDrawingBufferSize(dimension);
            const w = Math.max(1, Math.floor(dimension.x)), h = Math.max(1, Math.floor(dimension.y));
            if (w === ancho && h === alto && divisor === divisorAnterior) return;
            liberarBuffers(); ancho = w; alto = h; divisorAnterior = divisor;
            const cfg = { minFilter: T.LinearFilter, magFilter: T.LinearFilter, format: T.RGBAFormat, stencilBuffer: false, generateMipmaps: false };
            const multisample = renderer.capabilities.isWebGL2 && T.WebGLMultisampleRenderTarget;
            muestras = multisample ? Math.min(4, renderer.capabilities.maxSamples || 4) : 0;
            color = multisample ? new T.WebGLMultisampleRenderTarget(w, h, cfg) : new T.WebGLRenderTarget(w, h, cfg);
            if (multisample) color.samples = muestras;
            // No se reserva una cadena de bloom cuando está desactivada.
            if (divisor) {
                a = new T.WebGLRenderTarget(Math.max(1, Math.floor(w / divisor)), Math.max(1, Math.floor(h / divisor)), { ...cfg, depthBuffer: false });
                b = a.clone();
            }
        }
        function pase(m, destino) { quad.material = m; renderer.setRenderTarget(destino); renderer.render(pantalla, camara); }
        function configurar(cfg) { opciones = { ...opciones, ...cfg }; }
        function renderizar(escena, camaraEscena, contexto = {}) {
            const valor = Number(opciones.intensidadCinematica);
            const intensidad = Number.isFinite(valor) ? Math.max(0, Math.min(100, valor)) / 100 : .8;
            const calidad = opciones.calidadGrafica || 'alta';
            if (destruido || calidad === 'baja' || intensidad === 0 || opciones.altoContraste) {
                if (color) liberarBuffers();
                renderer.render(escena, camaraEscena); return;
            }
            const bloom = !opciones.reducirDestellos && (calidad === 'alta' || calidad === 'ultra');
            const divisor = bloom ? (calidad === 'ultra' ? 2 : 4) : 0;
            ajustarBuffers(divisor);
            const previo = renderer.getRenderTarget();
            try {
                renderer.setRenderTarget(color); renderer.render(escena, camaraEscena);
                if (bloom) {
                    extraer.uniforms.imagen.value = color.texture;
                    extraer.uniforms.texel.value.set(1 / ancho, 1 / alto); pase(extraer, a);
                    blur.uniforms.imagen.value = a.texture;
                    blur.uniforms.direccion.value.set(1 / a.width, 0); pase(blur, b);
                    blur.uniforms.imagen.value = b.texture;
                    blur.uniforms.direccion.value.set(0, 1 / a.height); pase(blur, a);
                }
                componer.uniforms.imagen.value = color.texture;
                componer.uniforms.brillo.value = bloom ? a.texture : color.texture;
                componer.uniforms.halo.value = bloom ? 1 : 0;
                componer.uniforms.intensidad.value = intensidad;
                componer.uniforms.texel.value.set(1 / ancho, 1 / alto);
                componer.uniforms.suavizar.value = muestras ? 0 : 1;
                const zona = contexto.modo === 'HANGAR' ? 0 : Math.ceil((contexto.nivel || 1) / 2);
                componer.uniforms.tinte.value.setHex([0x246b8c, 0x294d60, 0x755034, 0x315685, 0x7e3225, 0x263f77][zona] || 0x246b8c);
                pase(componer, previo); fotogramas++;
            } finally { renderer.setRenderTarget(previo); }
        }
        function destruir() {
            if (destruido) return;
            destruido = true; liberarBuffers(); materiales.forEach(m => m.dispose()); geometria.dispose();
        }
        return { configurar, renderizar, destruir,
            diagnostico: () => ({ ancho, alto, bloom: !!a, buffers: color ? (a ? 3 : 1) : 0, muestras: color ? muestras : 0, fotogramas }) };
    }
    return { crear };
})();
