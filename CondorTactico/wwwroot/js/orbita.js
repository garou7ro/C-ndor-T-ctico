// Órbita baja para el vuelo libre: vacío negro con Vía Láctea, planeta vivo y campo de asteroides.
// arena3d.js coloca los asteroides (son obstáculos); aquí solo se dibujan.
window.OrbitaCondor = (function () {
    'use strict';
    const SOL = Object.freeze([.56, .47, -.68]);
    const CIELO = `uniform vec3 oSol;uniform float oDetalle;varying vec3 vD;
        float oh(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
        float on(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(oh(i),oh(i+vec3(1,0,0)),f.x),mix(oh(i+vec3(0,1,0)),oh(i+vec3(1,1,0)),f.x),f.y),mix(mix(oh(i+vec3(0,0,1)),oh(i+vec3(1,0,1)),f.x),mix(oh(i+vec3(0,1,1)),oh(i+vec3(1,1,1)),f.x),f.y),f.z);}
        float of(vec3 p){float a=.5,v=0.;int n=oDetalle>.5?5:3;for(int i=0;i<5;i++){if(i>=n)break;v+=a*on(p);p=p.zxy*2.07+3.1;a*=.5;}return v;}
        vec3 estrellas(vec3 d,float e,float corte,float fuerza){vec3 q=d*e,c=floor(q),f=fract(q)-.5;float h=oh(c);if(h<corte)return vec3(0.);
            vec3 o=(vec3(oh(c+7.),oh(c+13.),oh(c+29.))-.5)*.5;float r=length(f-o),b=pow(oh(c+41.),5.)*4.+.25;
            return mix(vec3(1.,.72,.48),vec3(.62,.78,1.),oh(c+3.))*exp(-r*r*190.)*b*fuerza;}
        void main(){vec3 d=normalize(vD),eje=normalize(vec3(.42,.62,.66));float lat=dot(d,eje),banda=exp(-lat*lat*13.);
            vec3 c=vec3(.0012,.0018,.0042);
            float gas=of(d*3.2+4.),polvo=of(d*6.5+vec3(2.,9.,4.));
            c+=banda*(vec3(.060,.052,.070)*smoothstep(.25,.75,gas)+vec3(.075,.045,.028)*exp(-lat*lat*70.)*gas)*smoothstep(.62,.36,polvo*(.55+.75*exp(-lat*lat*160.)));
            float neb=smoothstep(.50,.80,of(d*1.9+vec3(11.,3.,7.)));c+=neb*neb*vec3(.050,.016,.075)+smoothstep(.55,.85,of(d*2.3+20.))*vec3(.006,.030,.045);
            c+=estrellas(d,70.,.90-.05*banda,1.6)+estrellas(d,150.,.86-.18*banda,.8);
            float s=max(dot(d,oSol),0.);c+=vec3(1.,.93,.82)*(smoothstep(.99965,.99982,s)*42.+pow(s,1800.)*3.+pow(s,140.)*.22+pow(s,14.)*.018);
            gl_FragColor=vec4(c,1.);
            #include <tonemapping_fragment>
            #include <encodings_fragment>
        }`;
    function crear(T, asteroides) {
        const R = window.RelieveCampana, recursos = { geometrias: [], materiales: [], texturas: [] }, grupo = new T.Group(); grupo.name = 'orbita';
        const guardaG = g => { recursos.geometrias.push(g); return g; }, guardaM = m => { recursos.materiales.push(m); return m; };
        const fondo = new T.Group(); fondo.name = 'fondo_orbital'; grupo.add(fondo);
        const uCielo = { oSol: { value: new T.Vector3().fromArray(SOL).normalize() }, oDetalle: { value: 1 } };
        const cielo = new T.Mesh(guardaG(new T.SphereGeometry(8200, 32, 16)), guardaM(new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: uCielo, fragmentShader: CIELO,
            vertexShader: 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}' })));
        cielo.renderOrder = -10; cielo.frustumCulled = false; fondo.add(cielo);
        const planeta = R.planeta(5600, SOL, recursos); planeta.grupo.position.set(-900, -6350, -1900); fondo.add(planeta.grupo);
        // Tres siluetas de roca repartidas en instancias: ninguna vecina se repite.
        const mat = guardaM(new T.MeshStandardMaterial({ color: 0x4d463f, roughness: .96, metalness: .04, envMapIntensity: .5 })); mat.color.convertSRGBToLinear(); R.vestir(mat, 'asteroide');
        const m4 = new T.Matrix4(), tono = new T.Color();
        for (let k = 0; k < 3; k++) {
            const lista = asteroides.filter((_, i) => i % 3 === k); if (!lista.length) continue;
            const malla = new T.InstancedMesh(guardaG(R.geometrias.roca(11 + k * 7, 1, 4)), mat, lista.length);
            lista.forEach((a, i) => { malla.setMatrixAt(i, m4.compose(a.posicion, a.giro, a.escala)); malla.setColorAt(i, tono.setScalar(.7 + ((i * 37) % 10) * .065)); });
            malla.instanceMatrix.needsUpdate = true; malla.frustumCulled = false; grupo.add(malla);
        }
        return {
            grupo, fondo, sol: SOL,
            actualizar(dt, camara, calidad) {
                // El fondo acompaña a la cámara casi por completo: la distancia se siente orbital.
                fondo.position.set(camara.position.x * .97, camara.position.y * .93, camara.position.z * .97);
                planeta.uniformes.pGiro.value += dt * .0016; planeta.uniformes.pTiempo.value += dt;
                uCielo.oDetalle.value = planeta.uniformes.pDetalle.value = calidad === 'baja' || calidad === 'media' ? 0 : 1;
            },
            liberar() { recursos.geometrias.forEach(g => g.dispose()); recursos.materiales.forEach(m => m.dispose()); grupo.parent?.remove(grupo); }
        };
    }
    return { crear, SOL };
})();
