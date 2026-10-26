// Bahía Kuntur: arquitectura, relieves y luz originales construidos en geometría.
window.HangarCondor = (function () {
    'use strict';
    function construir(T) {
        const grupo = new T.Group(); grupo.name = 'Bahia Kuntur';
        const recursos = new Set();
        const registrar = r => { recursos.add(r); return r; };
        const metal = (color, roughness = .45, metalness = .7) => registrar(new T.MeshStandardMaterial({ color, roughness, metalness }));
        const luz = color => registrar(new T.MeshBasicMaterial({ color, toneMapped: false }));
        const oscuro = metal(0x111e25), cobre = metal(0x8a6741, .35), roca = metal(0x293e43, .85, .2);
        const cian = luz(0x5ac5bd), oro = luz(0xe9b66d);
        function pieza(geo, mat, x, y, z) {
            const m = new T.Mesh(registrar(geo), mat); m.position.set(x, y, z); grupo.add(m); return m;
        }
        const caja = (x, y, z, w, h, d, mat) => pieza(new T.BoxGeometry(w, h, d), mat, x, y, z);
        // Suelo continuo de obsidiana; marcas de alineación grabadas y dispersión suave.
        const matSuelo = registrar(new T.ShaderMaterial({
            uniforms: {}, vertexShader: `varying vec3 p; void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
            fragmentShader: `varying vec3 p; void main(){
                float dist=length(p.xy); vec2 g=abs(fract(p.xy/3.+.5)-.5);
                float junta=1.-smoothstep(.008,.021,min(g.x,g.y));
                float eje=(1.-smoothstep(.018,.04,abs(abs(p.x)-3.8)))*step(mod(p.y+60.,2.4),1.3);
                float guia=(1.-smoothstep(.02,.07,abs(p.x)))*.25;
                vec3 base=mix(vec3(.016,.027,.032),vec3(.045,.072,.075),exp(-dist*.06));
                base+=vec3(.08,.13,.14)*junta*.23+vec3(.26,.39,.34)*(eje+guia);
                base+=vec3(.16,.08,.025)*exp(-length(p.xy-vec2(-8.,-5.))*.13);
                gl_FragColor=vec4(base*exp(-max(0.,dist-14.)*.022),1.);}`
        }));
        const suelo = pieza(new T.PlaneGeometry(180, 180), matSuelo, 0, -1.51, -18); suelo.rotation.x = -Math.PI / 2;
        // Plataforma de servicio octogonal, más baja para que la silueta del avión mande.
        const plataforma = pieza(new T.CylinderGeometry(5.3, 5.7, .32, 8), oscuro, 0, -1.3, 0); plataforma.receiveShadow = true;
        const interior = pieza(new T.CylinderGeometry(4.9, 5.05, .1, 8), metal(0x243235, .32, .8), 0, -1.09, 0); interior.receiveShadow = true;
        const anillo1 = pieza(new T.TorusGeometry(5.08, .018, 5, 8), cian, 0, -1.015, 0); anillo1.rotation.x = Math.PI / 2;
        const anillo2 = pieza(new T.TorusGeometry(3.75, .012, 4, 64, Math.PI * .65), oro, 0, -1.01, 0); anillo2.rotation.x = Math.PI / 2;
        // Gran apertura hacia la cordillera. Costillas en vuelo, sin pilares ante la aeronave.
        [-1, 1].forEach(s => {
            const viga = caja(s * 13.6, 5.3, -10, .85, 14, 1.6, oscuro); viga.rotation.z = -s * .18;
            caja(s * 13.6, 4.6, -9.1, .055, 10.5, .07, cian);
            for (let i = 0; i < 5; i++) {
                const costilla = caja(s * (11.9 + i * .42), 6.3 + i * .38, -10.5 - i * 2.9, .32, 12, .4, oscuro);
                costilla.rotation.z = -s * .32;
                caja(s * (9.7 + i * .42), -.9, -10.5 - i * 2.9, .11, .07, 1.1, i % 2 ? cian : oro);
            }
            const rampa = caja(s * 8.9, -1.24, -2, 3.5, .4, 14, roca); rampa.rotation.y = -s * .08;
            for (let i = 0; i < 9; i++) {
                const m = caja(s * 7.3, -.99, 4 - i * 1.55, .12, .035, .5, oro); m.rotation.y = s * -.4;
            }
        });
        caja(0, 11.5, -11, 29, .8, 1.8, oscuro);
        caja(0, 11.03, -10.02, 25, .045, .08, oro);
        // Vocabulario escalonado inspirado en terrazas andinas: friso tallado sobre la bahía.
        for (let i = -9; i <= 9; i++) {
            const h = .22 + (3 - Math.abs(i % 4)) * .14;
            caja(i * .62, 10.36 + h / 2, -10, .43, h, .12, cobre);
        }
        // Cordillera en tres capas: geometría determinista y paleta de amanecer.
        for (let capa = 0; capa < 3; capa++) {
            const posiciones = [], indices = [];
            for (let i = 0; i <= 64; i++) {
                const x = -120 + i * 3.75;
                const y = -1 + Math.pow(Math.abs(Math.sin(i * .36 + capa * 2.4)), 2.7) * (4.5 + capa * .7) + Math.sin(i * .83) * .7;
                posiciones.push(x, -18, 0, x, y, 0);
                if (i < 64) { const n = i * 2; indices.push(n, n + 2, n + 1, n + 1, n + 2, n + 3); }
            }
            const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(posiciones, 3)); geo.setIndex(indices);
            pieza(geo, registrar(new T.MeshBasicMaterial({ color: [0x777d85, 0x465963, 0x253e48][capa], fog: false })), 0, 0, -95 + capa * 17);
        }
        const cielo = registrar(new T.ShaderMaterial({ depthWrite: false, fog: false, side: T.DoubleSide,
            vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
            fragmentShader: `varying vec2 v;void main(){vec3 c=mix(vec3(.54,.30,.17),vec3(.055,.145,.21),smoothstep(.05,.85,v.y));
                float sol=exp(-length((v-vec2(.31,.31))*vec2(2.3,1.))*15.);c+=vec3(.5,.3,.12)*sol;
                gl_FragColor=vec4(c,1.);}` }));
        pieza(new T.PlaneGeometry(420, 160), cielo, 0, 40, -120);
        // Polvo iluminado en la bahía: puntos redondos, intensidad fija, sin centelleos.
        const puntos = new Float32Array(180 * 3);
        for (let i = 0; i < 180; i++) { puntos[i * 3] = Math.sin(i * 127.1) * 17; puntos[i * 3 + 1] = .2 + (i % 31) * .32; puntos[i * 3 + 2] = Math.cos(i * 37.7) * 19 - 9; }
        const geoPolvo = registrar(new T.BufferGeometry()); geoPolvo.setAttribute('position', new T.BufferAttribute(puntos, 3));
        const matPolvo = registrar(new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending,
            vertexShader: 'void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=clamp(16./-p.z,1.,2.8);gl_Position=projectionMatrix*p;}',
            fragmentShader: 'void main(){float a=1.-smoothstep(.05,.5,length(gl_PointCoord-.5));gl_FragColor=vec4(.67,.76,.65,a*.22);}' }));
        const polvo = new T.Points(geoPolvo, matPolvo); grupo.add(polvo);
        // Luz lateral real sobre el fuselaje, contraste cálido/frío de baja intensidad.
        const rebote = new T.PointLight(0xffba74, .9, 26, 2); rebote.position.set(-8, 4, -5); grupo.add(rebote);
        const borde = new T.PointLight(0x65d7d0, 1.3, 23, 2); borde.position.set(7, 5, -5); grupo.add(borde);
        let reloj = 0;
        function actualizar(dt, opciones = {}) {
            const movimiento = !opciones.reducirMovimiento;
            if (movimiento) reloj += Math.min(.1, Math.max(0, dt));
            polvo.rotation.y = Math.sin(reloj * .025) * .08;
            polvo.position.y = movimiento ? Math.sin(reloj * .13) * .4 : 0;
            polvo.visible = opciones.calidadGrafica !== 'baja' && !opciones.reducirMovimiento;
            rebote.visible = borde.visible = opciones.calidadGrafica !== 'baja';
        }
        return { grupo, anillo1, anillo2, actualizar, destruir: () => { recursos.forEach(r => r.dispose()); if (grupo.parent) grupo.parent.remove(grupo); } };
    }
    return { construir };
})();
