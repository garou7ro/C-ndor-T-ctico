// Materiales de los diez escenarios clásicos: relieve por píxel, agua con fondo, lava, hielo y planeta.
// escenarios.js decide la forma y el contenido de cada mapa; este módulo decide cómo responde a la luz.
window.RelieveCampana = (function () {
    'use strict';
    const LARGO = 160, ANCHO = 200, TEX_X = 768, TEX_Z = 640, OMEGA = Math.PI * 2 / LARGO;
    const TIPOS = { pasto: 0, roca: 1, nieve: 2, basalto: 3, metal: 4 };
    // La luz de cada mapa se expresa en espacio lineal: el sol manda y el cielo solo rellena.
    const LUZ = {
        1: { sol: 2.9, cielo: .95, exposicion: .92, niebla: .0052 }, 2: { sol: 3.9, cielo: 1.15, exposicion: .95, niebla: .0062 },
        3: { sol: 2.1, cielo: 1.5, exposicion: 1, niebla: .0088 }, 4: { sol: 2.6, cielo: 1.7, exposicion: 1.12, niebla: .0088 },
        5: { sol: 1.75, cielo: .50, exposicion: .72, niebla: .0058 }, 6: { sol: 2.2, cielo: 2.4, exposicion: 1.12, niebla: .0078 },
        7: { sol: 2.7, cielo: 1.7, exposicion: 1.05, niebla: .0080 }, 8: { sol: 2.3, cielo: 1.9, exposicion: 1.05, niebla: .0088 },
        9: { sol: 3.2, cielo: .55, exposicion: 1, niebla: .0012 }, 10: { sol: 2.1, cielo: 1.7, exposicion: 1.05, niebla: .0078 }
    };
    let comunes = null;
    function texturas() {
        if (comunes) return comunes;
        const crear = (datos, n) => {
            const t = new THREE.DataTexture(datos, n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
            t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
            t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
        };
        const d = window.PaisajeCondor.datosTextura;
        return comunes = { detalle: { value: crear(d.detalle(), 512) }, olas: { value: crear(d.olas(), 256) } };
    }
    const aLineal = c => c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4);

    // RGB: color del suelo con su oclusión · A: altura cercana al agua. Se calcula una vez por mapa.
    function hornear(cfg) {
        const n = TEX_X, m = TEX_Z, alturas = new Float32Array(n * m), datos = new Uint8Array(n * m * 4);
        for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) alturas[j * n + i] = cfg.elevacion((i / n - .5) * ANCHO, (j / m - .5) * LARGO);
        const leer = (i, j) => alturas[((j + m) % m) * n + Math.max(0, Math.min(n - 1, i))];
        for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
            const k = j * n + i, h = alturas[k], c = cfg.color((i / n - .5) * ANCHO, (j / m - .5) * LARGO, h);
            let cierre = 0;
            for (const r of [3, 8]) { const media = (leer(i + r, j) + leer(i - r, j) + leer(i, j + r) + leer(i, j - r)) * .25; cierre += Math.max(-.35, (media - h)) / (r * .55); }
            const luz = Math.max(.35, Math.min(1.12, 1 - cierre * .55));
            for (let q = 0; q < 3; q++) datos[k * 4 + q] = Math.round(255 * Math.sqrt(Math.min(1, aLineal(c[q]) * luz)));
            datos[k * 4 + 3] = Math.round(255 * Math.max(0, Math.min(1, (h + 12) / 8)));
        }
        const t = new THREE.DataTexture(datos, n, m, THREE.RGBAFormat, THREE.UnsignedByteType);
        t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
        return t;
    }
    const COORD = `vec2 uvMapa(vec2 p){return vec2(p.x/${ANCHO}.+.5,p.y/${LARGO}.+.5);}`;
    const inyectar = (shader, cabV, cabF, cambios) => {
        shader.vertexShader = cabV + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRel=position;vRelN=normal;');
        shader.fragmentShader = cabF + shader.fragmentShader;
        for (const [a, b] of cambios) shader.fragmentShader = shader.fragmentShader.replace(a, a + '\n' + b);
    };
    const VAR = 'varying vec3 vRel;varying vec3 vRelN;\n', VARF = 'uniform mat3 normalMatrix;' + VAR;

    function terreno(cfg, nivel, recursos) {
        const tipo = TIPOS[cfg.textura] || 0, tex = texturas(), mapa = hornear(cfg); recursos.texturas.push(mapa);
        const agua = cfg.agua ? cfg.agua.y : -99;
        const mat = new THREE.MeshStandardMaterial({ roughness: cfg.rugosidad || .9, metalness: cfg.metal || 0, envMapIntensity: tipo === 4 ? .8 : .12 });
        if (cfg.emisionTrinchera) { mat.emissive.setHex(cfg.emisionTrinchera.color); mat.emissiveIntensity = cfg.emisionTrinchera.intensidad; }
        mat.onBeforeCompile = s => {
            s.uniforms.rcMapa = { value: mapa }; s.uniforms.rcDetalle = tex.detalle;
            inyectar(s, VAR, VARF + `uniform sampler2D rcMapa,rcDetalle;${COORD}
                vec4 rcA,rcB,rcC;vec3 rcPeso;float rcMoja,rcMezcla;float rcAzar(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}
                vec4 rcTri(float e){vec3 q=vRel/e;return texture2D(rcDetalle,q.xz)*rcPeso.y+texture2D(rcDetalle,q.zy)*rcPeso.x+texture2D(rcDetalle,q.xy)*rcPeso.z;}\n`, [
                ['#include <color_fragment>', `
                rcPeso=pow(abs(normalize(vRelN)),vec3(4.));rcPeso/=rcPeso.x+rcPeso.y+rcPeso.z;
                rcA=rcTri(40.);rcB=rcTri(10.);rcC=rcTri(${tipo === 4 ? '2.5' : '3.2'});
                vec2 rcOnda=(rcA.rg-.5)*2.4+(rcB.rg-.5)*.9;
                vec4 rcM=texture2D(rcMapa,uvMapa(vRel.xz+rcOnda*${tipo === 4 ? '0.' : '1.'}));
                vec3 rcCol=rcM.rgb*rcM.rgb;float rcLadera=1.-clamp(normalize(vRelN).y,0.,1.);
                rcMoja=${agua > -50 && cfg.agua.textura !== 'lava' ? `1.-smoothstep(${(agua + .05).toFixed(2)},${(agua + .75).toFixed(2)},vRel.y+(rcB.a-.5)*.5)` : '0.'};
                float rcGrano=rcB.b*.55+rcC.b*.45;rcMezcla=rcA.a;
                ${[`// Cultivos: surcos por parcela, linderos de tierra y manchas de humedad.
                    vec2 rcP=vRel.xz+rcOnda*.35,rcCel=floor(rcP/8.),rcU=abs(fract(rcP/8.)-.5);float rcCampo=(1.-smoothstep(19.,20.5,abs(vRel.x)))*smoothstep(.40,.50,rcM.a);
                    float rcDir=rcAzar(rcCel)>.5?rcP.x:rcP.y,rcSurco=.5+.5*sin(rcDir*9.42478);
                    rcCol*=mix(1.,.62+.55*rcSurco,rcCampo*.75);rcCol*=mix(1.,.80+.40*rcAzar(rcCel+3.),rcCampo);
                    rcCol=mix(rcCol,vec3(.19,.135,.075),rcCampo*smoothstep(.455,.485,max(rcU.x,rcU.y))*.8);
                    rcCol*=.55+.9*rcC.a*.6+rcB.a*.38;rcCol=mix(rcCol,vec3(.17,.14,.105)*(.45+1.2*rcGrano),smoothstep(.16,.42,rcLadera+rcA.b*.15));`,
                `rcCol*=.30+1.35*rcGrano;rcCol=mix(rcCol,rcCol*vec3(1.25,.98,.76),rcA.a*.5);rcCol=mix(rcCol,vec3(.10,.115,.05)*(.6+rcC.a),(1.-smoothstep(.08,.28,rcLadera))*smoothstep(.48,.72,rcA.a)*${nivel === 3 || nivel === 4 ? '.55' : '0.'});`,
                `rcCol*=.80+.34*rcA.a+.08*rcC.a;rcCol=mix(rcCol,vec3(.10,.24,.42),smoothstep(.62,.95,rcB.b)*.34*(1.-rcA.a));
                    rcCol=mix(rcCol,vec3(.115,.125,.145)*(.35+1.3*rcGrano),smoothstep(.50,.56,rcLadera+rcB.b*.22+rcC.b*.16));`,
                `rcCol*=.24+1.55*rcGrano;rcCol+=vec3(.012,.013,.016)*rcC.a;`,
                `vec2 rcQ=vRel.xz/vec2(4.),rcF=abs(fract(rcQ)-.5),rcR=abs(fract(vRel.zy/vec2(8.,3.2))-.5);vec2 rcJ=mix(rcF,rcR,rcPeso.x>.5?1.:0.);
                    float rcPanel=rcAzar(floor(rcQ))*.35+.72,rcJunta=smoothstep(.482,.496,max(rcJ.x,rcJ.y));rcCol*=rcPanel*(.78+.34*rcC.a)*(1.-.78*rcJunta);`][tipo]}
                rcCol*=mix(1.,.42,rcMoja);
                ${tipo === 0 ? 'rcCol=mix(vec3(dot(rcCol,vec3(.3,.6,.1))),rcCol,.62)*vec3(.86,.84,.80);' : nivel === 4 ? 'rcCol=mix(rcCol,vec3(dot(rcCol,vec3(.33))),.45);' : ''}
                diffuseColor.rgb=rcCol;`],
                ['#include <roughnessmap_fragment>', `roughnessFactor=mix(clamp(roughnessFactor*${tipo === 4 ? '(.55+.9*rcC.a)' : '(.82+.3*rcC.a)'},.06,1.),.16,rcMoja);`],
                ['#include <normal_fragment_maps>', tipo === 4 ? '' : `{vec3 q=vRel;float f=${['.55', '1.25', '.42', '1.35'][tipo]};
                    vec2 a=(texture2D(rcDetalle,q.xz/10.).rg-.5)*1.1+(texture2D(rcDetalle,q.xz/3.2).rg-.5)*.7,b=(texture2D(rcDetalle,q.zy/10.).rg-.5)*1.1+(texture2D(rcDetalle,q.zy/3.2).rg-.5)*.7,c=(texture2D(rcDetalle,q.xy/10.).rg-.5)*1.1+(texture2D(rcDetalle,q.xy/3.2).rg-.5)*.7;
                    vec3 e=vec3(a.x,0.,a.y)*rcPeso.y+vec3(0.,b.y,b.x)*rcPeso.x+vec3(c.x,c.y,0.)*rcPeso.z;
                    normal=normalize(normalMatrix*normalize(normalize(vRelN)+e*f*(1.-rcMoja*.8)));}`],
                ['#include <emissivemap_fragment>', tipo === 4 ? `{float x=abs(vRel.x);float l=smoothstep(.10,.03,abs(x-7.))+smoothstep(.10,.03,abs(x-19.2));l*=step(.12,abs(fract(vRel.z/10.)-.5))*step(vRel.y,-7.2);
                    float v=smoothstep(.12,.03,abs(vRel.y+3.))*rcPeso.x*step(.18,abs(fract(vRel.z/8.)-.5));totalEmissiveRadiance*=(l+v)*2.6;}` :
                    tipo === 2 ? `{vec2 g=floor(vRel.xz*9.);float b=rcAzar(g),d=pow(max(0.,sin(b*6.283+dot(normalize(vViewPosition),vec3(17.,9.,13.))*3.)),40.);totalEmissiveRadiance+=vec3(.9,.96,1.)*step(.985,b)*d*(1.-rcLadera)*.8;}` :
                    tipo === 3 ? `{float g=smoothstep(.80,.97,rcB.b)*(1.-smoothstep(-8.6,-5.6,vRel.y));totalEmissiveRadiance+=vec3(1.9,.30,.03)*g*1.3+vec3(1.7,.20,.015)*(1.-smoothstep(${(agua - .2).toFixed(2)},${(agua + 1.5).toFixed(2)},vRel.y))*(.05+smoothstep(.42,.86,rcC.b*.5+rcB.b*.55)*1.1);}` : '']
            ]);
        };
        mat.customProgramCacheKey = () => 'relieve_campana_' + nivel;
        mat.extensions = { derivatives: true };
        recursos.materiales.push(mat);
        return { material: mat, mapa };
    }

    // Agua con profundidad y orilla, hielo con grietas azules o lava con costra que se abre.
    function fluido(cfg, nivel, mapa, recursos) {
        const a = cfg.agua, tex = texturas(), lava = a.textura === 'lava', hielo = a.textura === 'hielo', lago = a.tipo !== 'rio';
        const tiempo = { value: 0 }, intensidad = { value: 1 }, avance = { value: 0 };
        const mat = new THREE.MeshStandardMaterial({ color: a.color, emissive: lava ? 0xffffff : a.emisivo, emissiveIntensity: lava ? a.intEmisiva : a.intEmisiva * .35, metalness: 0, roughness: lava ? .8 : hielo ? .16 : .11, envMapIntensity: .5, transparent: !lava && !hielo });
        const p = cfg.ambiente, cielo = new THREE.Color(p.cielo).convertSRGBToLinear(), horizonte = new THREE.Color(p.fondo).convertSRGBToLinear();
        mat.onBeforeCompile = s => {
            Object.assign(s.uniforms, { rcMapa: { value: mapa }, rcDetalle: tex.detalle, rcOlas: tex.olas, rcTiempo: tiempo, rcFuerza: intensidad, rcAvance: avance, rcCielo: { value: cielo }, rcHorizonte: { value: horizonte } });
            inyectar(s, VAR, VARF + `uniform sampler2D rcMapa,rcDetalle,rcOlas;uniform float rcTiempo,rcFuerza,rcAvance;uniform vec3 rcCielo,rcHorizonte;${COORD}
                float rcFondo,rcEspuma,rcGrieta,rcCosta;vec2 rcPend;\n`, [
                ['#include <color_fragment>', `
                vec2 rcP=vRel.xz,rcV=vec2(0.,rcAvance);
                rcFondo=vRel.y-(texture2D(rcMapa,uvMapa(rcP)).a*8.-12.);
                ${lava ? `
                    vec4 l1=texture2D(rcDetalle,(rcP-rcV*4.)/20.),l2=texture2D(rcDetalle,(rcP-rcV*4.+(l1.rg-.5)*3.)/8.);
                    rcGrieta=smoothstep(.34,.86,l1.b*.62+l2.b*.5);rcCosta=1.-smoothstep(.15,1.1,rcFondo);
                    rcGrieta=max(rcGrieta,rcCosta*.8);rcPend=(l2.rg-.5)*1.6;
                    diffuseColor.rgb=mix(vec3(.022,.014,.012)*(.6+l2.a),vec3(.30,.05,.01),rcGrieta);` : hielo ? `
                    vec4 h1=texture2D(rcDetalle,rcP/20.),h2=texture2D(rcDetalle,rcP/5.+(h1.rg-.5)*.2);
                    rcGrieta=smoothstep(.66,.92,h1.b)*.8+smoothstep(.74,.95,h2.b)*.4;rcPend=(h2.rg-.5)*.25*(.3+h1.a);
                    diffuseColor.rgb=mix(vec3(.035,.17,.30),vec3(.26,.52,.66),smoothstep(.2,.8,h1.a));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.90,.96),rcGrieta);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.82,.90),smoothstep(.5,.75,h2.a*h1.a*1.9));` : `
                    vec2 o1=texture2D(rcOlas,(rcP-rcV*${lago ? '3.' : '9.'})/${lago ? '20.' : '8.'}+vec2(rcTiempo*.006,0.)).rg-.5,o2=texture2D(rcOlas,(rcP.yx+vec2(rcTiempo*.5,-rcTiempo*.32))/${lago ? '8.' : '5.'}).rg-.5;
                    rcPend=(o1*1.1+o2.yx*.8)*${lago ? '.62' : '.85'}*(.35+.65*rcFuerza);
                    vec3 rcAbs=exp(-max(rcFondo,0.)*vec3(1.35,.52,.36)*${lago ? '.75' : '1.15'});
                    vec3 rcSuelo=texture2D(rcMapa,uvMapa(rcP+rcPend*.8)).rgb;rcSuelo*=rcSuelo;
                    vec3 rcHondo=mix(vec3(dot(diffuseColor.rgb,vec3(.3,.5,.2))),diffuseColor.rgb,.62)*.26;diffuseColor.rgb=mix(rcHondo,rcSuelo*.62+rcHondo*.4,rcAbs);
                    float rcRuido=texture2D(rcDetalle,(rcP-rcV*${lago ? '2.' : '9.'})/5.).a;
                    rcEspuma=(1.-smoothstep(.0,${lago ? '.42' : '.30'},rcFondo+(rcRuido-.5)*.35+sin(rcTiempo*1.1+rcP.y*.6)*.05))*smoothstep(.35,.62,rcRuido);
                    ${lago ? '' : `rcEspuma=max(rcEspuma,smoothstep(.70,.90,texture2D(rcDetalle,vec2(rcP.x/5.,(rcP.y-rcAvance*9.)/20.)).b)*${nivel === 3 ? '.6' : '.28'});`}
                    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.86,.88),rcEspuma*.8);diffuseColor.a=smoothstep(-.02,.10,rcFondo);`}`],
                ['#include <roughnessmap_fragment>', lava ? 'roughnessFactor=mix(.85,.4,rcGrieta);' : hielo ? 'roughnessFactor=mix(.12,.6,rcGrieta);' : 'roughnessFactor=mix(roughnessFactor,.8,rcEspuma);'],
                ['#include <normal_fragment_maps>', 'normal=normalize(normalMatrix*normalize(vec3(-rcPend.x,1.,-rcPend.y)));'],
                ['#include <emissivemap_fragment>', lava ? `{float k=rcGrieta*rcGrieta;totalEmissiveRadiance*=mix(vec3(.05,.004,0.),mix(vec3(1.5,.16,.012),vec3(3.6,1.45,.28),smoothstep(.45,1.,rcGrieta)),k)*(.85+.15*sin(rcTiempo*.9+vRel.x*.3+vRel.z*${(OMEGA * 8).toFixed(6)}));}` :
                    `{vec3 v=normalize(vViewPosition);float f=.03+.97*pow(1.-clamp(dot(normalize(normal),v),0.,1.),5.);vec3 r=reflect(-v,normalize(normal));r=(vec4(r,0.)*viewMatrix).xyz;
                    totalEmissiveRadiance=totalEmissiveRadiance*.5+mix(rcHorizonte,rcCielo*.7,clamp(r.y*1.3,0.,1.))*f*1.5${nivel === 6 ? '+vec3(.10,.95,.52)*pow(max(0.,1.-abs(r.y-.62)*2.2),3.)*f*2.2*(.7+.3*sin(vRel.z*.12+rcTiempo*.3))' : ''};}`]
            ]);
        };
        mat.customProgramCacheKey = () => 'fluido_campana_' + nivel;
        recursos.materiales.push(mat);
        return { material: mat, tiempo, intensidad, avance };
    }

    // Piedra, adobe, paja o hielo: da grano y desgaste a la decoración instanciada.
    function vestir(mat, clase) {
        const tex = texturas(), esc = { piedra: 5, paja: 1.6, hielo: 7, metal: 4, follaje: 1.3, asteroide: 46 }[clase] || 5;
        mat.onBeforeCompile = s => {
            s.uniforms.rcDetalle = tex.detalle;
            s.vertexShader = VAR + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
                vRel=position;vRelN=normal;
                #ifdef USE_INSTANCING
                    vRel=(instanceMatrix*vec4(position,1.)).xyz;vRelN=mat3(instanceMatrix)*normal;
                #endif`);
            s.fragmentShader = VARF + 'uniform sampler2D rcDetalle;vec4 dcA;vec3 dcP;\n' + s.fragmentShader
                .replace('#include <color_fragment>', `#include <color_fragment>
                dcP=pow(abs(normalize(vRelN)),vec3(3.));dcP/=dcP.x+dcP.y+dcP.z;vec3 dq=vRel/${esc.toFixed(1)};
                dcA=texture2D(rcDetalle,dq.xz)*dcP.y+texture2D(rcDetalle,dq.zy)*dcP.x+texture2D(rcDetalle,dq.xy)*dcP.z;
                ${{ hielo: 'diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.42,.66,.86),diffuseColor.rgb,smoothstep(.25,.7,dcA.a*.6+dcP.y*.5));diffuseColor.rgb*=.86+.25*dcA.b;', follaje: 'diffuseColor.rgb*=.35+1.25*dcA.a;', metal: 'diffuseColor.rgb*=.72+.45*dcA.a;' }[clase] || 'diffuseColor.rgb*=.38+.75*dcA.b+.45*dcA.a;'}`)
                .replace('#include <normal_fragment_maps>', `{vec2 d=(dcA.rg-.5)*${clase === 'metal' ? '.18' : clase === 'hielo' ? '.7' : '1.5'};vec3 w=normalize(vRelN);normal=normalize(normal+normalMatrix*(vec3(d.x,0.,d.y)*dcP.y+vec3(0.,d.y,d.x)*dcP.x+vec3(d.x,d.y,0.)*dcP.z));}`);
        };
        mat.customProgramCacheKey = () => 'decoracion_campana_' + clase;
        return mat;
    }
    const onda = (x, y, z, s) => Math.sin(x * 2.1 + s) * Math.cos(y * 1.9 - s * 1.3) * .5 + Math.sin(z * 3.7 + x * 1.3 + s * 2.1) * .3 + Math.cos(y * 6.1 + z * 4.3 - s) * .14;
    // Rocas y bloques: icosaedro con facetas de fractura; todas las copias comparten la malla.
    function roca(semilla = 1, aplastado = 1, detalle = 3) {
        const g = new THREE.IcosahedronGeometry(1, detalle), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
            let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
            let k = 1 + onda(x, y, z, semilla) * .26;
            for (const [a, b, c, d] of [[.6, .7, .38, .80], [-.8, .3, .5, .82], [.1, .5, -.86, .78], [-.3, -.4, .86, .8]]) { const q = x * a + y * b + z * c; if (q * k > d) k = d / q; }
            p.setXYZ(i, x * k, y * k * aplastado, z * k);
        }
        g.computeVertexNormals(); return g;
    }
    function unir(lista) {
        const v = [], n = []; for (let g of lista) { if (g.index) g = g.toNonIndexed(); v.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return g;
    }
    // Queñua: copas irregulares superpuestas, más anchas que altas.
    function arbol() {
        const partes = []; [[0, 1.2, 0, 1], [.55, 1.75, .2, .75], [-.45, 1.9, -.3, .78], [.05, 2.5, .1, .62]].forEach(([x, y, z, e], i) => {
            const g = new THREE.IcosahedronGeometry(e, 2), p = g.attributes.position;
            for (let k = 0; k < p.count; k++) { const a = p.getX(k), b = p.getY(k), c = p.getZ(k), f = 1 + onda(a * 3, b * 3, c * 3, i * 3) * .34; p.setXYZ(k, a * f + x, b * f * .78 + y, c * f + z); }
            g.computeVertexNormals(); partes.push(g);
        });
        const t = new THREE.CylinderGeometry(.12, .2, 1.2, 5); t.translate(0, .5, 0); partes.push(t); return unir(partes);
    }
    // Macizo de hielo: prismas afilados que nacen de la misma base.
    function cristal() {
        return unir([[0, 0, 1.15, 6, 0, 0], [.95, .3, .7, 3.9, .22, .1], [-.8, .5, .62, 3.3, -.2, .18], [.2, -.9, .55, 2.7, .05, -.28]].map(([x, z, radio, alto, rz, rx]) => {
            const g = new THREE.CylinderGeometry(radio * .52, radio, alto, 6, 1), h = new THREE.ConeGeometry(radio * .52, alto * .28, 6, 1); g.translate(0, alto / 2, 0); h.translate(radio * .12, alto * 1.14, 0);
            const u = unir([g, h]); u.rotateX(rx); u.rotateZ(-rz); u.translate(x, 0, z); u.computeVertexNormals(); return u;
        }));
    }
    // Casa de adobe con tejado a dos aguas y alero.
    function tejado() {
        const f = new THREE.Shape([[-1.15, 0], [1.15, 0], [0, .82]].map(q => new THREE.Vector2(...q))), g = new THREE.ExtrudeGeometry(f, { depth: 1.8, bevelEnabled: false }); g.translate(0, 0, -.9); return g;
    }

    // Planeta visto desde la órbita: Pacífico, costa desértica, Andes, Amazonia, nubes con sombra y limbo.
    const PLANETA = `
        uniform vec3 pSol;uniform float pGiro,pTiempo,pDetalle;varying vec3 vN,vVista,vBase;
        // Ruido de valor: las ocho esquinas se calculan en dos vec4 (compila y corre mucho antes que ocho hashes sueltos).
        vec4 ph(vec4 x,vec4 y,float z){return fract(x*y*z*(x+y+z));}
        float pn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*f*(f*(f*6.-15.)+10.);vec3 a=fract(i*.3183099+vec3(.1,.17,.13))*17.,b=fract((i+1.)*.3183099+vec3(.1,.17,.13))*17.;
            vec4 X=vec4(a.x,b.x,a.x,b.x),Y=vec4(a.yy,b.yy),h=mix(ph(X,Y,a.z),ph(X,Y,b.z),f.z);vec2 r=mix(h.xy,h.zw,f.y);return mix(r.x,r.y,f.x);}
        float pf(vec3 p,int n){float a=.5,v=0.;for(int i=0;i<8;i++){if(i>=n)break;v+=a*pn(p);p=p.yzx*2.03+vec3(1.7,9.2,3.1);a*=.5;}return v;}
        float tierra(vec3 q,int n){return pf(q*2.3+vec3(4.7,1.3,8.1),n);}
        float nube(vec3 q,int n){vec3 w=vec3(pf(q*3.+pTiempo*.004,3),pf(q*3.+7.,3),pf(q*3.+13.,3));float a=pf(q*vec3(5.,6.,5.)+w*2.6+vec3(pTiempo*.006,0.,0.),n);float z=.5+.5*sin(q.x*7.+w.x*5.);return smoothstep(.50-.07*z,.76,a);}
        void main(){
            vec3 n=normalize(vN),v=normalize(vVista),b=normalize(vBase);float cg=cos(pGiro),sg=sin(pGiro);
            mat3 R=mat3(1.,0.,0.,0.,cg,sg,0.,-sg,cg);vec3 q=R*b;int oct=pDetalle>.5?8:5;
            vec3 e1=normalize(cross(n,vec3(0.,0.,1.))),e2=cross(n,e1),alt;float e=.0045,mar=.505;
            for(int k=0;k<3;k++){vec3 d=k==0?q:R*normalize(b+(k==1?e1:e2)*e);float a=tierra(d,oct);if(k==0)alt.x=a;else if(k==1)alt.y=a;else alt.z=a;}
            float h=alt.x,hx=alt.y,hz=alt.z,t=smoothstep(mar-.002,mar+.004,h);
            vec3 rel=normalize(n-(e1*(hx-h)+e2*(hz-h))*t*26.);
            float hum=pf(q*4.1+vec3(9.),4),lat=abs(q.y+.12);
            vec3 desierto=mix(vec3(.36,.225,.12),vec3(.50,.36,.21),hum),selva=mix(vec3(.018,.060,.018),vec3(.055,.105,.030),hum),roca=vec3(.20,.155,.115);
            vec3 suelo=mix(desierto,selva,smoothstep(.42,.60,hum+.10));suelo=mix(suelo,roca,smoothstep(.56,.63,h));suelo=mix(suelo,vec3(.78,.83,.88),smoothstep(.645,.69,h+(hum-.5)*.06));
            float prof=clamp((mar-h)*9.,0.,1.);vec3 oceano=mix(vec3(.022,.17,.20),vec3(.0035,.020,.062),pow(prof,.55));
            vec3 base=mix(oceano,suelo,t);float dif=max(dot(rel,pSol),0.),luz=smoothstep(-.10,.25,dot(n,pSol));
            vec3 cub;for(int k=0;k<3;k++){float a=nube(k==0?q:R*normalize(b+pSol*(k==1?.010:.004)),k==0?(pDetalle>.5?7:5):k==1?4:5);if(k==0)cub.x=a;else if(k==1)cub.y=a;else cub.z=a;}
            float c=cub.x,s=cub.y;
            vec3 col=base*(dif*3.0*mix(1.,.32,s)+vec3(.05,.08,.13)*luz);
            vec3 r=reflect(-v,normalize(n+(vec3(pn(q*420.),pn(q*420.+5.),pn(q*420.+9.))-.5)*.05));col+=(1.-t)*(1.-c)*vec3(1.,.86,.66)*(pow(max(dot(r,pSol),0.),90.)*2.4+pow(max(dot(r,pSol),0.),9.)*.10);
            float grosor=c-cub.z;
            col=mix(col,vec3(.93,.96,1.)*(max(dot(n,pSol),0.)*2.4*clamp(.86+grosor*1.3,.45,1.25)+.07)*luz,clamp(c*1.02,0.,.97));
            float borde=pow(clamp(1.-dot(n,v),0.,1.),2.6);
            col=mix(col,vec3(.16,.40,.92)*(1.5*luz+.01),clamp(borde*.92+.045,0.,.94));
            gl_FragColor=vec4(col,1.);
            #include <tonemapping_fragment>
            #include <encodings_fragment>
        }`;
    const LIMBO = `uniform vec3 pSol;varying vec3 vN,vVista,vBase;void main(){vec3 n=normalize(vN),v=normalize(vVista);float d=max(0.,-dot(n,v));
            float f=d*3.2;f=smoothstep(0.,1.,f)*exp(-pow(max(0.,.30-d)*7.,2.));float l=smoothstep(-.2,.35,dot(-n,pSol)*-1.);gl_FragColor=vec4(mix(vec3(.10,.30,1.),vec3(.45,.75,1.),smoothstep(.1,.4,d))*f*l*1.7,f);
            #include <tonemapping_fragment>
            #include <encodings_fragment>
        }`;
    const VPLANETA = 'varying vec3 vN,vVista,vBase;void main(){vBase=position;vN=normalize(mat3(modelMatrix)*normal);vec4 p=modelMatrix*vec4(position,1.);vVista=cameraPosition-p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}';
    function planeta(radio, sol, recursos) {
        const u = { pSol: { value: new THREE.Vector3().fromArray(sol).normalize() }, pGiro: { value: 0 }, pTiempo: { value: 0 }, pDetalle: { value: 1 } };
        const geo = new THREE.SphereGeometry(radio, 96, 64), grupo = new THREE.Group();
        const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VPLANETA, fragmentShader: PLANETA, fog: false });
        const aire = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VPLANETA, fragmentShader: LIMBO, fog: false, transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending });
        const cuerpo = new THREE.Mesh(geo, mat), halo = new THREE.Mesh(geo, aire); halo.scale.setScalar(1.022); cuerpo.name = 'planeta'; halo.name = 'limbo';
        cuerpo.renderOrder = -9; halo.renderOrder = -8; grupo.add(cuerpo, halo);
        if (recursos) { recursos.geometrias.push(geo); recursos.materiales.push(mat, aire); }
        return { grupo, uniformes: u };
    }

    // Los colores del catálogo están escritos en sRGB; la escena trabaja en lineal.
    function linealizar(grupo, recursos, excluir = []) {
        const vistos = new Set(excluir);
        const material = m => {
            if (!m || vistos.has(m) || m.isShaderMaterial) return; vistos.add(m);
            if (m.color) m.color.convertSRGBToLinear();
            if (m.isMeshStandardMaterial && !m.emissiveMap) m.envMapIntensity = m.metalness > .4 ? .9 : .15;
            if (m.emissive) m.emissive.convertSRGBToLinear();
            for (const t of [m.map, m.emissiveMap]) if (t && recursos.texturas.includes(t)) t.encoding = THREE.sRGBEncoding;
        };
        grupo.traverse(o => {
            (Array.isArray(o.material) ? o.material : [o.material]).forEach(material);
            const c = o.geometry && o.geometry.attributes.color;
            if (c && !vistos.has(c)) { vistos.add(c); for (let i = 0; i < c.array.length; i++) c.array[i] = aLineal(c.array[i]); c.needsUpdate = true; }
        });
    }
    return { LUZ, terreno, fluido, planeta, linealizar, texturas, vestir, geometrias: { roca, arbol, cristal, tejado } };
})();
