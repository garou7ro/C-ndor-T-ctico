// Acabados originales sobre la superficie PBR del avión: sin mallas de calcomanía.
(function (raiz, fabricar) {
    'use strict';
    const api = fabricar();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (raiz) raiz.AcabadosCondor = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
    'use strict';
    const catalogo = Object.freeze([
        { id:'SKIN_ESTANDAR',nombre:'Titanio satinado',categoria:'Apariencia',precio:0,color:0x87939d,acabado:'Satinado',rugosidad:.64,metalizado:.18,desc:'Gris titanio de escuadrón. Reflejos suaves y paneles de grafito.' },
        { id:'SKIN_ORO_IMPERIAL',nombre:'Bronce cepillado',categoria:'Apariencia',precio:500,color:0x9f9177,acabado:'Metal satinado',rugosidad:.56,metalizado:.34,desc:'Bronce desaturado con brillo contenido y acabado de metal cepillado.' },
        { id:'SKIN_CARMESI',nombre:'Acero azul',categoria:'Apariencia',precio:350,color:0x52697a,acabado:'Satinado',rugosidad:.66,metalizado:.16,desc:'Azul acero profundo con matiz frío y superficies satinadas.' },
        { id:'SKIN_ARTICO_ANDINO',nombre:'Porcelana ártica',categoria:'Apariencia',precio:300,color:0xc5c8c1,acabado:'Cerámico',rugosidad:.72,metalizado:.06,desc:'Blanco mineral ligeramente cálido, con recubrimiento cerámico mate.' },
        { id:'SKIN_FURTIVO_NOCTURNO',nombre:'Grafito furtivo',categoria:'Apariencia',precio:400,color:0x303840,acabado:'Mate',rugosidad:.79,metalizado:.08,desc:'Grafito oscuro de baja reflectancia; conserva la lectura de bordes y paneles.' },
        { id:'SKIN_GLACIAR',nombre:'Plata polar',categoria:'Apariencia',precio:180,color:0xa5b0b7,acabado:'Metal satinado',rugosidad:.58,metalizado:.30,desc:'Plata fría satinada con reflejos amplios y sin acabado de espejo.' },
        { id:'SKIN_COBRE',nombre:'Cobre envejecido',categoria:'Apariencia',precio:240,color:0x88705c,acabado:'Metal satinado',rugosidad:.61,metalizado:.32,desc:'Cobre oscuro y desaturado con carácter industrial.' },
        { id:'SKIN_OCASO',nombre:'Arena mineral',categoria:'Apariencia',precio:260,color:0xa39983,acabado:'Mate',rugosidad:.75,metalizado:.09,desc:'Arena grisácea para una librea de reconocimiento discreta.' },
        { id:'SKIN_AMATISTA',nombre:'Pizarra ahumada',categoria:'Apariencia',precio:360,color:0x676979,acabado:'Satinado',rugosidad:.69,metalizado:.15,desc:'Pizarra gris con un matiz violáceo suave y contraste moderado.' },
        { id:'SKIN_LAGUNA',nombre:'Oliva mineral',categoria:'Apariencia',precio:300,color:0x657166,acabado:'Mate',rugosidad:.76,metalizado:.09,desc:'Oliva frío de baja saturación, inspirado en acabados de servicio.' },
        { id:'SKIN_OBSIDIANA',nombre:'Azul medianoche',categoria:'Apariencia',precio:320,color:0x2f4655,acabado:'Mate',rugosidad:.74,metalizado:.12,desc:'Azul naval oscuro, sobrio y de reflejo reducido.' },
        { id:'ESQUEMA_LISO',nombre:'Monocromo',categoria:'Esquema',precio:0,simbolo:'●',desc:'Una superficie uniforme que conserva el detalle del fuselaje.' },
        { id:'ESQUEMA_VECTOR',nombre:'Línea de escuadrón',categoria:'Esquema',precio:220,simbolo:'❯',desc:'Bandas diagonales discretas en dos tonos de la pintura.' },
        { id:'ESQUEMA_CAMUFLAJE',nombre:'Bicolor táctico',categoria:'Esquema',precio:280,simbolo:'▰',desc:'Camuflaje angular de contraste contenido y tonos minerales.' },
        { id:'ESQUEMA_CIRCUITO',nombre:'Panelado técnico',categoria:'Esquema',precio:360,simbolo:'⌁',desc:'Juntas y registros de mantenimiento finos sobre la librea.' },
        { id:'ESQUEMA_AURORA',nombre:'Flujo aerodinámico',categoria:'Esquema',precio:420,simbolo:'≈',desc:'Dos tonos satinados unidos por bandas curvas de bajo contraste.' },
        { id:'STICKER_NINGUNO',nombre:'Sin sticker',categoria:'Sticker',precio:0,simbolo:'—',desc:'Deja las alas libres de emblemas.' },
        { id:'STICKER_CONDOR',nombre:'Ala del Cóndor',categoria:'Sticker',precio:180,simbolo:'◇',desc:'Emblema de alas extendidas dibujado para la flota.' },
        { id:'STICKER_RAYO',nombre:'Rayo',categoria:'Sticker',precio:160,simbolo:'ϟ',desc:'Un trazo afilado para ambos planos alares.' },
        { id:'STICKER_INTI',nombre:'Sol Inti',categoria:'Sticker',precio:220,simbolo:'☀',desc:'Disco solar con una corona de doce rayos.' },
        { id:'STICKER_ORBITA',nombre:'Órbita',categoria:'Sticker',precio:240,simbolo:'◎',desc:'Dos trayectorias alrededor de un núcleo.' },
        { id:'STICKER_GARRA',nombre:'Garra',categoria:'Sticker',precio:200,simbolo:'≋',desc:'Tres marcas curvas de intercepción.' }
    ].map(Object.freeze));
    const porDefecto = Object.freeze({ esquema:'ESQUEMA_LISO',sticker:'STICKER_NINGUNO',texto:'' });
    const esquemas = catalogo.filter(a=>a.categoria==='Esquema').map(a=>a.id);
    const stickers = new Set(catalogo.filter(a=>a.categoria==='Sticker').map(a=>a.id));
    const caches = new WeakMap(), instancias = new WeakMap(), uniformesMaterial = new WeakMap();
    const MAX_CACHE = 64;

    function limpiarTexto(valor) {
        if (typeof valor !== 'string') return '';
        const limpio = valor.normalize('NFKC').replace(/\s+/gu,' ').replace(/[^\p{L}\p{N} ._-]/gu,'').replace(/ +/g,' ').trim();
        return Array.from(limpio).slice(0,18).join('').trim();
    }
    function normalizar(valor) {
        const v = valor && typeof valor==='object' && !Array.isArray(valor) ? valor : {};
        return {
            esquema:esquemas.includes(v.esquema) ? v.esquema : porDefecto.esquema,
            sticker:stickers.has(v.sticker) ? v.sticker : porDefecto.sticker,
            texto:limpiarTexto(v.texto)
        };
    }

    // Centro de cada emblema en las alas y largo de la inscripción dorsal.
    // Coordenadas del GLB: X lateral, Y arriba, proa hacia -Z.
    const ZONAS = Object.freeze({
        NAVE_CONDOR_X:[2.65,1.48,1.00,.64, .55,2.00,.45],
        NAVE_F35:[1.81,1.32,.69,.56, .99,1.35,.38],
        NAVE_F22:[2.18,1.43,.82,.63, .55,1.86,.42],
        NAVE_B2:[3.13,1.28,1.05,.72, .05,1.66,.48],
        NAVE_HALCON:[2.40,-.08,.70,.53, .45,1.82,.34],
        NAVE_VIBORA:[1.83,2.02,.74,.57, .85,1.90,.38],
        NAVE_TITAN:[2.68,.67,.90,.64, .52,1.82,.48],
        NAVE_VALKIRIA:[2.39,1.36,.85,.65, .61,1.90,.46],
        NAVE_F15EX:[2.46,1.07,.83,.57, .64,1.92,.36],
        NAVE_F16V:[1.63,1.25,.63,.54, .75,1.80,.32],
        NAVE_FA18E:[2.62,1.18,.83,.64, .43,2.03,.45],
        NAVE_RAFALE:[2.18,1.51,.79,.60, .62,1.91,.42],
        NAVE_TYPHOON:[2.08,2.02,.72,.58, .67,1.96,.40],
        NAVE_GRIPEN_E:[2.10,1.26,.62,.52, .61,1.77,.32],
        NAVE_SU57:[2.64,1.54,.81,.61, .73,2.01,.46],
        NAVE_J20:[2.10,2.04,.70,.57, .66,2.14,.40]
    });
    Object.values(ZONAS).forEach(Object.freeze);

    function poligono(ctx,puntos) {
        ctx.beginPath();puntos.forEach((p,i)=>i ? ctx.lineTo(p[0],p[1]) : ctx.moveTo(p[0],p[1]));ctx.closePath();ctx.fill();
    }
    function dibujarSticker(ctx,id) {
        ctx.save();ctx.translate(256,380);ctx.fillStyle='#fff';ctx.strokeStyle='#fff';ctx.lineWidth=14;ctx.lineJoin='round';ctx.lineCap='round';
        if (id==='STICKER_CONDOR') {
            poligono(ctx,[[-112,-51],[-48,-24],[-23,-34],[0,-7],[23,-34],[48,-24],[112,-51],[80,-4],[39,7],[13,29],[0,59],[-13,29],[-39,7],[-80,-4]]);
            ctx.globalCompositeOperation='destination-out';poligono(ctx,[[-89,-29],[-44,-10],[-34,-3],[-65,-7]]);poligono(ctx,[[89,-29],[44,-10],[34,-3],[65,-7]]);
        } else if (id==='STICKER_RAYO') {
            poligono(ctx,[[10,-108],[-68,17],[-13,5],[-31,108],[72,-35],[17,-22],[39,-108]]);
        } else if (id==='STICKER_INTI') {
            ctx.beginPath();ctx.arc(0,0,34,0,Math.PI*2);ctx.fill();
            for(let i=0;i<12;i++){ctx.save();ctx.rotate(i*Math.PI/6);poligono(ctx,[[-9,-51],[0,-103],[9,-51]]);ctx.restore();}
        } else if (id==='STICKER_ORBITA') {
            ctx.save();ctx.rotate(-.47);ctx.beginPath();ctx.ellipse(0,0,104,44,0,0,Math.PI*2);ctx.stroke();ctx.restore();
            ctx.save();ctx.rotate(.70);ctx.beginPath();ctx.ellipse(0,0,92,49,0,0,Math.PI*2);ctx.stroke();ctx.restore();
            ctx.beginPath();ctx.arc(0,0,20,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(83,-51,12,0,Math.PI*2);ctx.fill();
        } else if (id==='STICKER_GARRA') {
            for(let i=-1;i<=1;i++){ctx.save();ctx.translate(i*53,i*9);ctx.beginPath();ctx.moveTo(12,-104);ctx.bezierCurveTo(-49,-29,-37,47,-9,103);ctx.lineTo(11,67);ctx.bezierCurveTo(-12,16,-11,-45,12,-104);ctx.closePath();ctx.fill();ctx.restore();}
        }
        ctx.restore();
    }
    function crearLienzo() {
        if (typeof document!=='undefined' && document.createElement) return document.createElement('canvas');
        if (typeof OffscreenCanvas!=='undefined') return new OffscreenCanvas(512,512);
        return null;
    }
    function crearTextura(T,datos) {
        if (!datos.texto && datos.sticker==='STICKER_NINGUNO') {
            const t = new T.DataTexture(new Uint8Array([0,0,0,0]),1,1,T.RGBAFormat);t.needsUpdate=true;return t;
        }
        const canvas=crearLienzo();
        if (!canvas) return null;
        canvas.width=canvas.height=512;
        const ctx=canvas.getContext('2d');
        if (!ctx) return null;
        ctx.clearRect(0,0,512,512);
        if(datos.texto){
            ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='middle';
            let tam=112;ctx.font=`700 ${tam}px Arial, sans-serif`;
            const ancho=ctx.measureText(datos.texto).width;
            if(ancho>472){tam=Math.floor(tam*472/ancho);ctx.font=`700 ${tam}px Arial, sans-serif`;}
            ctx.fillText(datos.texto,256,95,472);
        }
        dibujarSticker(ctx,datos.sticker);
        const t=new T.CanvasTexture(canvas);t.name='Marcas_Condor';t.anisotropy=4;
        t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.generateMipmaps=true;
        t.wrapS=t.wrapT=T.ClampToEdgeWrapping;
        return t;
    }
    function adquirirTextura(T,datos) {
        let cache=caches.get(T);if(!cache){cache=new Map();caches.set(T,cache);}
        const clave=JSON.stringify([datos.sticker,datos.texto]);let entrada=cache.get(clave);
        if(entrada){entrada.referencias++;return entrada;}
        const textura=crearTextura(T,datos);
        entrada={textura,referencias:1,cacheada:cache.size<MAX_CACHE,clave,cache};
        if(entrada.cacheada)cache.set(clave,entrada);
        return entrada;
    }
    function soltarTextura(entrada) {
        entrada.referencias--;
        if(entrada.referencias===0){
            if(entrada.cacheada)entrada.cache.delete(entrada.clave);
            if(entrada.textura)entrada.textura.dispose();
            entrada.textura=null;
        }
    }
    const COMUN_VERT = `
        varying vec3 vAcabadoPosicion;
        varying vec3 vAcabadoNormal;
    `;
    const COMUN_FRAG = `
        varying vec3 vAcabadoPosicion;
        varying vec3 vAcabadoNormal;
        uniform sampler2D uAcabadoMarcas;
        uniform float uAcabadoEsquema;
        uniform float uAcabadoPintable;
        uniform float uAcabadoTieneTexto;
        uniform float uAcabadoTieneSticker;
        uniform vec4 uAcabadoAla;
        uniform vec3 uAcabadoTexto;
        float acabadoHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float acabadoRect(vec2 uv){return step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);}
        vec3 acabadoPatron(vec3 base,vec2 p){
            vec3 oscuro=base*.68,claro=mix(base,vec3(.55),.10);
            float a=0.;float b=0.;
            if(uAcabadoEsquema<.5)return base;
            if(uAcabadoEsquema<1.5){
                float v=fract(abs(p.x)*.49+p.y*.17);
                a=smoothstep(.58,.60,v)*(1.-smoothstep(.78,.80,v));
                b=smoothstep(.81,.825,v)*(1.-smoothstep(.845,.86,v));
            }else if(uAcabadoEsquema<2.5){
                vec2 q=vec2(abs(p.x)*1.7+p.y*.55,p.y*1.25);
                vec2 celda=floor(q);float h=acabadoHash(celda);
                float diagonal=step(fract(q.x)+fract(q.y),1.);
                a=step(.69,h)*(.60+.40*diagonal);b=step(h,.19)*diagonal;
            }else if(uAcabadoEsquema<3.5){
                vec2 q=vec2(abs(p.x)*1.8+p.y*.20,p.y*2.0),f=fract(q);
                float canal=(1.-smoothstep(.035,.065,min(f.x,f.y)));
                float nodo=1.-smoothstep(.075,.12,length(f-vec2(.12,.12)));
                a=canal*.35;b=max(nodo,(1.-smoothstep(.012,.028,abs(f.x-.16)))*step(.12,f.y)*step(f.y,.72))*.30;
            }else{
                float ola=sin(p.y*2.5+sin(abs(p.x)*2.8)*1.15+abs(p.x)*.65);
                a=smoothstep(.40,.76,ola)*.62;b=(1.-smoothstep(-.86,-.72,ola))*.35;
            }
            return mix(mix(base,oscuro,clamp(a,0.,1.)),claro,clamp(b,0.,1.));
        }
        vec3 acabadoColor(vec3 base){
            vec2 p=vAcabadoPosicion.xz;
            vec3 color=mix(base,acabadoPatron(base,p),uAcabadoPintable);
            // Igual que la iluminación DoubleSide de Three: algunas superficies
            // del GLB se ven por su cara posterior. Orientar también la máscara.
            float arriba=smoothstep(.28,.72,normalize(vAcabadoNormal).y*(gl_FrontFacing?1.:-1.));
            // Texto longitudinal en la espina, evitando la cabina y el metal.
            vec2 t=vec2((p.y-uAcabadoTexto.x)/uAcabadoTexto.y+.5,p.x/uAcabadoTexto.z+.5);
            float letras=texture2D(uAcabadoMarcas,vec2(t.x,.625+t.y*.375)).a*acabadoRect(t)*uAcabadoTieneTexto;
            // El mismo emblema acompaña las alas, reflejado hacia fuera.
            vec2 s=vec2((abs(p.x)-uAcabadoAla.x)/uAcabadoAla.z+.5,(p.y-uAcabadoAla.y)/uAcabadoAla.w+.5);
            float emblema=texture2D(uAcabadoMarcas,vec2(.25+s.x*.5,.5-s.y*.5)).a*acabadoRect(s)*uAcabadoTieneSticker;
            float tinta=max(letras,emblema)*arriba;
            vec3 contraste=mix(vec3(.88,.93,.96),vec3(.012,.025,.038),step(.20,dot(color,vec3(.2126,.7152,.0722))));
            return mix(color,contraste,clamp(tinta,0.,1.));
        }
    `;

    function aplicar(T,instancia,modeloId,colorHex,personalizacion) {
        const anterior=instancias.get(instancia);if(anterior)anterior.liberar();
        const datos=Object.freeze(normalizar(personalizacion));
        const entrada=(datos.esquema==='ESQUEMA_LISO' && datos.sticker==='STICKER_NINGUNO' && !datos.texto) ? null : adquirirTextura(T,datos);
        const zona=ZONAS[modeloId]||ZONAS.NAVE_CONDOR_X;
        const comunes={
            uAcabadoMarcas:{value:entrada && entrada.textura},
            uAcabadoEsquema:{value:esquemas.indexOf(datos.esquema)},
            uAcabadoTieneTexto:{value:entrada&&entrada.textura&&datos.texto ? 1 : 0},
            uAcabadoTieneSticker:{value:entrada&&entrada.textura&&datos.sticker!=='STICKER_NINGUNO' ? 1 : 0},
            uAcabadoAla:{value:new T.Vector4(zona[0],zona[1],zona[2],zona[3])},
            uAcabadoTexto:{value:new T.Vector3(zona[4],zona[5],zona[6])}
        };
        const materiales=[],vistos=new Set();let liberado=false;
        instancia.traverse(n=>{
            if(!entrada||!n.isMesh||!n.material)return;
            for(const m of Array.isArray(n.material)?n.material:[n.material]){
                if(vistos.has(m)||!(/^(Casco_|Trim_|Panel_Grafito)/.test(m.name||'')))continue;
                vistos.add(m);
                const previo=m.onBeforeCompile,clave=m.customProgramCacheKey;
                const pintable=/^(Casco_|Trim_)/.test(m.name||'') ? 1 : 0;
                // r128 puede reutilizar los uniformes de un programa ya compilado
                // al cambiar onBeforeCompile. Mantener sus referencias evita que
                // una edición muestre el primer atlas o patrón del material.
                let uniformes=uniformesMaterial.get(m);
                if(!uniformes){uniformes={};uniformesMaterial.set(m,uniformes);}
                for(const [nombre,uniforme] of Object.entries({...comunes,uAcabadoPintable:{value:pintable}})){
                    if(uniformes[nombre])uniformes[nombre].value=uniforme.value;
                    else uniformes[nombre]={value:uniforme.value};
                }
                const gancho=function(shader,renderer){
                    if(previo)previo.call(this,shader,renderer);
                    Object.assign(shader.uniforms,uniformes);
                    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\n'+COMUN_VERT)
                        .replace('#include <begin_vertex>','#include <begin_vertex>\n vAcabadoPosicion=position; vAcabadoNormal=normal;');
                    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\n'+COMUN_FRAG)
                        .replace('#include <map_fragment>','#include <map_fragment>\n diffuseColor.rgb=acabadoColor(diffuseColor.rgb);');
                };
                m.onBeforeCompile=gancho;
                // Un programa para todos los patrones: cambia el uniforme, no el shader.
                m.customProgramCacheKey=function(){return (clave?clave.call(this):'')+'|condor-acabados-v1';};
                m.needsUpdate=true;materiales.push({m,previo,clave,gancho});
            }
        });
        instancia.userData=instancia.userData||{};
        instancia.userData.acabadoAplicado={...datos};
        const manejador={datos,color:Number.isInteger(colorHex)?colorHex&0xffffff:0x00dcff,
            liberar(){
                if(liberado)return;liberado=true;
                materiales.forEach(({m,previo,clave,gancho})=>{
                    if(m.onBeforeCompile===gancho){
                        m.onBeforeCompile=previo;m.customProgramCacheKey=clave;m.needsUpdate=true;
                        const uniformes=uniformesMaterial.get(m);
                        if(uniformes)uniformes.uAcabadoMarcas.value=null;
                    }
                });
                if(entrada)soltarTextura(entrada);
                if(instancias.get(instancia)===manejador){instancias.delete(instancia);delete instancia.userData.acabadoAplicado;}
            }
        };
        instancias.set(instancia,manejador);return manejador;
    }
    function metricas(T) {
        const cache=caches.get(T);let referencias=0;
        if(cache)for(const e of cache.values())referencias+=e.referencias;
        return {texturas:cache?cache.size:0,referencias,limiteCache:MAX_CACHE};
    }
    const pinturasPorColor=new Map(catalogo.filter(a=>a.categoria==='Apariencia').map(a=>[a.color,a]));
    return Object.freeze({catalogo,porDefecto,normalizar,limpiarTexto,aplicar,metricas,pinturaPorColor:color=>pinturasPorColor.get(color)||null});
});
