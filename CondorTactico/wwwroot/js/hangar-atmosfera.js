// Atardecer en la bahía Kuntur: cordillera tras el portal, suelo húmedo con reflejo
// plano, polvo suspendido, balizas de pista y mapa de reflejos propio del lugar.
window.HangarAtmosferaCondor = (function () {
    'use strict';
    const PISO = -1.5, SOL = Object.freeze([-.118, .148, -.982]);
    const LUZ = Object.freeze({
        solPosicion: [-7, 15, -58], solColor: [1, .56, .27], solIntensidad: 4.6,
        rellenoPosicion: [7, 9, 9], rellenoColor: [.66, .80, 1], rellenoIntensidad: .85,
        cielo: [.42, .52, .70], suelo: [.34, .24, .19], ambiente: .34,
        niebla: [.34, .215, .165], densidad: .0048, exposicion: .92
    });
    const RUIDO = `
float az(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float rs(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(az(i),az(i+vec2(1.,0.)),f.x),mix(az(i+vec2(0.,1.)),az(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*rs(p);p=p*2.03+17.1;a*=.5;}return s;}`;

    function crear(T, grupo, matPiso) {
        const recursos = new Set(), reg = r => { recursos.add(r); return r; };
        const tiempo = { value: 0 }, reflejo = { value: null }, conReflejo = { value: 0 }, matrizReflejo = { value: new T.Matrix4() };

        // ---- Exterior: todo se calcula por dirección de mirada, como si estuviera en el infinito ----
        const matCielo = reg(new T.ShaderMaterial({
            depthWrite: false, fog: false, side: T.DoubleSide, uniforms: { t: tiempo, sol: { value: new T.Vector3().fromArray(SOL).normalize() } },
            vertexShader: 'varying vec3 vDir;void main(){vec4 w=modelMatrix*vec4(position,1.);vDir=w.xyz-cameraPosition;gl_Position=projectionMatrix*viewMatrix*w;}',
            fragmentShader: `varying vec3 vDir;uniform float t;uniform vec3 sol;${RUIDO}
float cresta(float a,float s,float e){float v=0.,k=.5,x=a*s+e;for(int i=0;i<5;i++){v+=k*(1.-abs(2.*rs(vec2(x,e))-1.));x=x*2.07+3.7;k*=.47;}return v;}
vec3 cielo(vec3 d){float h=max(d.y,0.),m=max(dot(d,sol),0.);
 vec3 c=mix(vec3(.74,.30,.105),vec3(.25,.165,.215),smoothstep(0.,.15,h));c=mix(c,vec3(.035,.07,.165),smoothstep(.10,.55,h));
 c+=vec3(1.2,.46,.14)*pow(m,14.)*.42+vec3(2.2,1.,.38)*pow(m,220.)*.62;return c;}
void main(){vec3 d=normalize(vDir);float a=atan(d.x,-d.z),h=d.y;vec3 c=cielo(d);float m=max(dot(d,sol),0.);
 // Cirros en bandas, encendidos por debajo.
 vec2 p=vec2(a*5.+t*.004,h*26.);float n=smoothstep(.46,.86,fbm(p+fbm(p*1.7)*.9))*smoothstep(.015,.10,h)*(1.-smoothstep(.34,.6,h));
 c=mix(c,mix(vec3(.17,.11,.16),vec3(1.25,.48,.17),smoothstep(.80,.995,m)*.8+.16),n*.72);
 c+=vec3(20.,11.,4.4)*smoothstep(.99976,.99989,m);
 // Tres cordones: el más lejano se funde con la bruma.
 for(int i=0;i<3;i++){float k=float(i),alto=(.040-.012*k)+(.105-.029*k)*pow(cresta(a,3.2+k*2.3,11.+k*7.3),1.7);
  float e=smoothstep(-.0009,.0009,alto-h);if(e>0.){float rel=h/alto,g=cresta(a+h*.7,15.+k*9.,h*30.+k*5.);
   vec3 roca=mix(vec3(.105,.075,.105),vec3(.030,.026,.038),k*.5);
   float nieve=(1.-k*.5)*smoothstep(.52,.80,rel+g*.22-.1);roca=mix(roca,vec3(.50,.30,.29)*(.45+.75*g),clamp(nieve,0.,1.));
   roca=mix(roca,cielo(normalize(vec3(d.x,.015,d.z)))*.62,(1.-k*.36)*exp(-rel*2.4)*.72+.08*(2.-k));c=mix(c,roca,e);}}
 // Lago bajo el horizonte: camino de sol sobre el oleaje.
 if(h<0.){float q=-h;vec3 r=normalize(vec3(d.x,q+.012,d.z));c=cielo(r)*.42*(.72+.28*rs(vec2(a*90.,q*900.+t*.6)));
  float s=exp(-pow((a-atan(sol.x,-sol.z))/(.018+q*1.6),2.));c+=vec3(1.9,.86,.28)*s*smoothstep(.35,.9,rs(vec2(a*260.,q*1500.-t*1.1)));c=mix(vec3(.55,.25,.11),c,smoothstep(0.,.008,q));}
 gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <encodings_fragment>
}`
        }));
        const exterior = new T.Mesh(reg(new T.PlaneGeometry(420, 170)), matCielo); exterior.name = 'atardecer_altiplano'; exterior.position.set(0, 40, -160); grupo.add(exterior);

        // ---- Suelo pulido con humedad irregular ----
        matPiso.onBeforeCompile = s => {
            Object.assign(s.uniforms, { uReflejo: reflejo, uConReflejo: conReflejo, uMatReflejo: matrizReflejo });
            s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uMatReflejo;varying vec4 vReflejo;varying vec3 vPiso;')
                .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 mundoPiso=modelMatrix*vec4(position,1.);vPiso=mundoPiso.xyz;vReflejo=uMatReflejo*mundoPiso;');
            s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uReflejo;uniform float uConReflejo;varying vec4 vReflejo;varying vec3 vPiso;' + RUIDO)
                .replace('#include <map_fragment>', `#include <map_fragment>
float mancha=fbm(vPiso.xz*.21+3.),humedo=smoothstep(.44,.60,mancha)*.85+.15*smoothstep(.3,.6,fbm(vPiso.xz*.9));
diffuseColor.rgb*=mix(.74+.5*fbm(vPiso.xz*.07+9.),.36,humedo*.8);`)
                .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor*.86,.34,humedo);');
            s.fragmentShader = s.fragmentShader.replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );', `if(uConReflejo>0.){
 vec3 vista=normalize(cameraPosition-vPiso);float fres=.045+.955*pow(1.-clamp(vista.y,0.,1.),5.);
 vec2 onda=(vec2(rs(vPiso.xz*7.),rs(vPiso.xz*7.+31.))-.5)*.012*(1.4-humedo);vec2 u=vReflejo.xy/vReflejo.w+onda;
 float nivel=mix(4.6,1.1,humedo);vec3 r=texture2DLodEXT(uReflejo,u,nivel).rgb*.5+texture2DLodEXT(uReflejo,u+vec2(0.,.006),nivel+1.).rgb*.5;
 outgoingLight=mix(outgoingLight,min(r,vec3(6.)),clamp(fres*mix(.30,1.25,humedo),0.,.9)*uConReflejo);}
// Hombro propio: el camino de sol conserva textura en vez de quemarse.
float luzPiso=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));outgoingLight*=1./(1.+max(0.,luzPiso-.55)*.55);
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`);
        };
        matPiso.extensions = { shaderTextureLOD: true };

        // ---- Polvo en el haz: brilla cuando queda entre el ojo y el sol ----
        const N = 520, pos = new Float32Array(N * 3), azar = new Float32Array(N * 2);
        let semilla = 90210; const al = () => ((semilla = Math.imul(semilla, 1664525) + 1013904223 | 0) >>> 0) / 4294967296;
        for (let i = 0; i < N; i++) { pos[i * 3] = -13 + al() * 26; pos[i * 3 + 1] = PISO + .1 + al() * 9; pos[i * 3 + 2] = -22 + al() * 32; azar[i * 2] = al(); azar[i * 2 + 1] = al(); }
        const geoPolvo = reg(new T.BufferGeometry()); geoPolvo.setAttribute('position', new T.BufferAttribute(pos, 3)); geoPolvo.setAttribute('azar', new T.BufferAttribute(azar, 2));
        const matPolvo = reg(new T.ShaderMaterial({
            transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { t: tiempo, sol: matCielo.uniforms.sol, alto: { value: 720 } },
            vertexShader: `attribute vec2 azar;uniform float t,alto;uniform vec3 sol;varying float vB;void main(){vec3 p=position;float q=azar.x*6.28;
p.x+=sin(t*(.05+azar.y*.07)+q)*1.3;p.y=${PISO.toFixed(1)}+mod(p.y-(${PISO.toFixed(1)})+t*(.02+azar.y*.05)+sin(t*.3+q)*.2,9.);p.z+=cos(t*(.04+azar.x*.06)+q)*1.1;
vec4 v=modelViewMatrix*vec4(p,1.);vec3 d=normalize((modelMatrix*vec4(p,1.)).xyz-cameraPosition);
vB=(.05+.95*pow(max(dot(d,sol),0.),7.))*(.45+.55*sin(t*(.6+azar.y)+q))*smoothstep(1.,3.2,-v.z);gl_Position=projectionMatrix*v;gl_PointSize=clamp(alto*(.010+.016*azar.y)/-v.z,1.,9.);}`,
            fragmentShader: `varying float vB;void main(){float r=length(gl_PointCoord-.5);float a=smoothstep(.5,.08,r)*vB*.62;gl_FragColor=vec4(vec3(1.,.72,.44)*max(a,0.),1.);
#include <tonemapping_fragment>
#include <encodings_fragment>
}`
        }));
        const polvo = new T.Points(geoPolvo, matPolvo); polvo.name = 'polvo_suspendido'; polvo.frustumCulled = false; polvo.renderOrder = 4; grupo.add(polvo);

        // ---- Balizas de rodaje: guían la vista hacia la pista ----
        const geoLuz = reg(new T.SphereGeometry(.11, 8, 6)), balizas = new T.InstancedMesh(geoLuz, reg(new T.MeshBasicMaterial({ color: 0xffffff, fog: false })), 32), m4 = new T.Matrix4(), col = new T.Color();
        balizas.setColorAt(0, col); for (let i = 0; i < 32; i++) { const lado = i % 2 ? 1 : -1; m4.makeTranslation(lado * 7.5, -1.32, -43 - (i >> 1) * 6.5); balizas.setMatrixAt(i, m4); balizas.setColorAt(i, col.setRGB(.12, .55, 1.7)); }
        balizas.name = 'balizas_rodaje'; grupo.add(balizas);

        // ---- Reflejo plano: cámara especular a media resolución ----
        let rt = null; const espejo = new T.PerspectiveCamera(), ojo = new T.Vector3(), mira = new T.Vector3(), arriba = new T.Vector3(), tam = new T.Vector2(), sesgo = new T.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
        function liberarReflejo() { if (rt) { rt.dispose(); rt = null; reflejo.value = null; } conReflejo.value = 0; }
        function reflejar(renderer, escena, camara, calidad) {
            const activo = (calidad === 'alta' || calidad === 'ultra') && renderer.capabilities.isWebGL2 && camara.position.y > PISO + .05;
            if (!activo) { if (rt) liberarReflejo(); return; }
            renderer.getDrawingBufferSize(tam); const w = Math.max(2, tam.x >> 1), h = Math.max(2, tam.y >> 1);
            if (!rt || rt.width !== w || rt.height !== h) { liberarReflejo(); rt = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, format: T.RGBAFormat, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true, stencilBuffer: false }); }
            camara.updateMatrixWorld(); ojo.setFromMatrixPosition(camara.matrixWorld); mira.set(0, 0, -1).applyQuaternion(camara.quaternion); arriba.set(0, 1, 0).applyQuaternion(camara.quaternion);
            espejo.position.set(ojo.x, 2 * PISO - ojo.y, ojo.z); espejo.up.set(-arriba.x, arriba.y, -arriba.z);
            espejo.lookAt(espejo.position.x + mira.x, espejo.position.y - mira.y, espejo.position.z + mira.z);
            espejo.projectionMatrix.copy(camara.projectionMatrix); espejo.projectionMatrixInverse.copy(camara.projectionMatrixInverse); espejo.updateMatrixWorld(); espejo.matrixWorldInverse.copy(espejo.matrixWorld).invert();
            matrizReflejo.value.copy(sesgo).multiply(espejo.projectionMatrix).multiply(espejo.matrixWorldInverse);
            const previo = renderer.getRenderTarget(), tono = renderer.toneMapping, sombra = renderer.shadowMap.autoUpdate;
            conReflejo.value = 0; reflejo.value = null; polvo.visible = false;
            try { renderer.toneMapping = T.NoToneMapping; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(escena, espejo); }
            finally { renderer.toneMapping = tono; renderer.shadowMap.autoUpdate = sombra; renderer.setRenderTarget(previo); polvo.visible = true; }
            reflejo.value = rt.texture; conReflejo.value = 1;
        }

        // ---- Entorno para metales: portal cálido, luminarias frías y nave en penumbra ----
        let entorno = null;
        // Tras perder el contexto, la GPU ya descartó la textura anterior: no hay nada que liberar.
        function crearEntorno(renderer, contextoNuevo = false) {
            if (entorno && !contextoNuevo) entorno.dispose();
            entorno = null;
            if (!T.PMREMGenerator) return null;
            const e = new T.Scene(), usados = [], placa = (w, h, x, y, z, r, g, b) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(r, g, b), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); e.add(m); usados.push(m); return m; };
            const caja = new T.Mesh(new T.BoxGeometry(44, 15, 72), new T.MeshBasicMaterial({ color: new T.Color(.050, .058, .075), side: T.BackSide })); caja.position.set(0, 6, -3); e.add(caja); usados.push(caja);
            const suelo = placa(43, 71, 0, -1.4, -3, .070, .060, .058); suelo.rotation.set(-Math.PI / 2, 0, 0);
            const portal = placa(27, 6, 0, 3.4, -38, 2.6, 1.15, .46); portal.rotation.set(0, 0, 0); const alto = placa(27, 6, 0, 8.6, -37.9, .62, .46, .52); alto.rotation.set(0, 0, 0);
            placa(3, 3, -4.6, 5.6, -37, 15, 7.5, 3);
            for (const x of [-9, 9]) for (const z of [-29, -14, 1, 16]) { const l = placa(6.6, 1.1, x, 11.9, z, 5.2, 6, 7); l.rotation.set(Math.PI / 2, 0, 0); }
            const pm = new T.PMREMGenerator(renderer);
            try { entorno = pm.fromScene(e, .015, .5, 120); } finally { pm.dispose(); usados.forEach(m => { m.geometry.dispose(); m.material.dispose(); }); }
            return entorno.texture;
        }
        return {
            SOL, LUZ, reflejar, crearEntorno, entorno: () => entorno && entorno.texture,
            actualizar(dt, cfg, alto) { if (!cfg.reducirMovimiento) tiempo.value = (tiempo.value + dt) % 3600; if (alto) matPolvo.uniforms.alto.value = alto; polvo.visible = cfg.calidadGrafica !== 'baja'; },
            liberar() { liberarReflejo(); if (entorno) entorno.dispose(); entorno = null; recursos.forEach(r => r.dispose()); recursos.clear(); }
        };
    }
    return Object.freeze({ crear, LUZ, SOL });
})();
