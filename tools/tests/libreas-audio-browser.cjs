// Integración sobre el juego real. Los accesores y la salida muda existen solo en la respuesta del banco.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {abrirBanco}=require('../medir-rendimiento.cjs');

const PINTURAS=['SKIN_ESTANDAR','SKIN_ORO_IMPERIAL','SKIN_CARMESI','SKIN_ARTICO_ANDINO','SKIN_FURTIVO_NOCTURNO','SKIN_GLACIAR','SKIN_COBRE','SKIN_OCASO','SKIN_AMATISTA','SKIN_LAGUNA','SKIN_OBSIDIANA'];
const NAVES=['NAVE_CONDOR_X','NAVE_F35','NAVE_F22','NAVE_B2','NAVE_HALCON','NAVE_VIBORA','NAVE_TITAN','NAVE_VALKIRIA','NAVE_F15EX','NAVE_F16V','NAVE_FA18E','NAVE_RAFALE','NAVE_TYPHOON','NAVE_GRIPEN_E','NAVE_SU57','NAVE_J20'];

test('libreas y audio integrados: once previews PBR sin compras, cristal intacto y mezcla compartida con mute/foco', {timeout:180000},async()=>{
    const banco=await abrirBanco({ancho:1280,alto:720,perfil:'cinematico',calidad:'baja',transformar:(ruta,body)=>{
        if(ruta.endsWith(path.join('js','motor3d.js'))){
            return body.toString().replace('function bucleRenderizado() {','function bucleRenderizado() { if(window.__LIBREAS_DETENER_RENDER__)return;')
                .replace(/return \{\r?\n        inicializar,/,`return {
                _libreasAudio:{
                    materiales:()=>{const lista=[];naveHangarMesh.traverse(n=>{if(!n.isMesh)return;for(const m of Array.isArray(n.material)?n.material:[n.material])if(/^(casco_|canopy_|trim_)/i.test(m.name))lista.push({nombre:m.name,color:m.color.getHex(),rugosidad:m.roughness,metalizado:m.metalness,opacidad:m.opacity,transparente:m.transparent,transmision:m.transmission??null});});return lista;},
                    dibujar:()=>renderer.render(scene,camera),
                    audio:()=>({sonido:sonidoCondor?.diagnostico()||null,firmas:audioFirmas?.metricas()||null,compartido:!!audioCtx&&audioCtx===sonidoCondor?.contexto()}),
                    firma:sonarDisparoFirma,efecto:sonarEfecto,motor:actualizarMotorAudio
                },
                inicializar,`);
        }
        if(ruta.endsWith(path.join('js','interfaz.js')))return body.toString().replace(/return \{\r?\n        empezarPrologo,/,`return {_libreasEstado:()=>({skin:estado.skinEquipada,nave:estado.aeronaveEquipada,monedas:estado.monedas,comprados:[...estado.comprados]}),
        empezarPrologo,`);
        return body;
    }});
    const {page}=banco;
    try{
        // Silenciar únicamente el destino físico del banco. Todo el grafo, compresor y volúmenes se prueban intactos.
        await page.evaluate(()=>{
            window.__LIBREAS_DETENER_RENDER__=true;
            const original=AudioNode.prototype.connect,gates=new WeakMap();
            AudioNode.prototype.connect=function(destino,...args){
                if(destino===this.context.destination){let gate=gates.get(this.context);if(!gate){gate=this.context.createGain();gate.gain.value=0;original.call(gate,destino);gates.set(this.context,gate);}return original.call(this,gate,...args);}
                return original.call(this,destino,...args);
            };
        });
        const antes=await page.evaluate(()=>InterfazJuego._libreasEstado());
        const guardado=await page.evaluate(()=>localStorage.getItem('condor_tactico_3d_estado'));
        assert.deepEqual(await page.evaluate(()=>FlotaCondor.ids),NAVES,'se conservan las dieciséis identidades de aeronave');
        await page.locator('[data-menu-item]').nth(1).click();
        assert.equal(await page.locator('#galeria-flota').isVisible(),true);
        const cards=await page.locator('#galeria-pinturas [data-pintura]').evaluateAll(els=>els.map(e=>({id:e.dataset.pintura,nombre:e.querySelector('.pintura-opcion-nombre')?.textContent,acabado:e.querySelector('.pintura-acabado')?.textContent})));
        assert.deepEqual(cards.map(c=>c.id),PINTURAS,'catálogo completo y con sus IDs históricos');
        assert(cards.every(c=>c.nombre&&c.acabado),'cada pintura muestra nombre y acabado');
        const base=await page.evaluate(()=>Motor3D._libreasAudio.materiales()),canopy=base.filter(m=>/^canopy_/i.test(m.nombre));
        assert(canopy.length>0,'la cabina del GLTF real participa en la comprobación');
        const muestras=[];
        for(const id of PINTURAS){
            await page.locator(`[data-pintura="${id}"]`).click();
            const r=await page.evaluate(id=>{
                Motor3D._libreasAudio.dibujar();
                const pintura=AcabadosCondor.catalogo.find(p=>p.id===id);
                return {pintura,materiales:Motor3D._libreasAudio.materiales(),colorEsperado:new THREE.Color(pintura.color).convertSRGBToLinear().getHex()};
            },id);
            const casco=r.materiales.filter(m=>/^casco_/i.test(m.nombre));assert(casco.length>0,id);
            for(const m of casco){assert.equal(m.color,r.colorEsperado,id+': color lineal del casco');assert.equal(m.rugosidad,r.pintura.rugosidad,id+': rugosidad');assert.equal(m.metalizado,r.pintura.metalizado,id+': metal');}
            assert.deepEqual(r.materiales.filter(m=>/^canopy_/i.test(m.nombre)),canopy,id+': cristal preservado');
            assert.equal(await page.locator(`#galeria-pinturas [data-pintura="${id}"]`).getAttribute('aria-pressed'),'true');
            assert.deepEqual(await page.evaluate(()=>InterfazJuego._libreasEstado()),antes,id+': previsualizar no compra ni equipa');
            muestras.push({id,rugosidad:casco[0].rugosidad,metal:casco[0].metalizado,color:casco[0].color});
        }
        assert.equal(new Set(muestras.map(m=>m.color)).size,11,'once tonos físicos distintos');
        const mate=muestras.find(m=>m.id==='SKIN_FURTIVO_NOCTURNO'),bronce=muestras.find(m=>m.id==='SKIN_ORO_IMPERIAL');
        assert(mate.rugosidad>bronce.rugosidad&&mate.metal<bronce.metal,'grafito mate y bronce satinado responden con acabados distintos');
        assert.equal(await page.evaluate(()=>localStorage.getItem('condor_tactico_3d_estado')),guardado,'el borrador no se persiste');

        await page.evaluate(()=>Motor3D.configurarPreferencias(.65,false,false));
        await page.locator('.galeria-camara summary').click();
        await page.locator('#galeria-escuchar').click();
        await page.waitForFunction(()=>Motor3D._libreasAudio.audio().firmas?.emitidas>0&&Motor3D._libreasAudio.audio().sonido?.estadoContexto==='running');
        const activado=await page.evaluate(()=>Motor3D._libreasAudio.audio());
        assert.equal(activado.compartido,true,'Arsenal y efectos comparten AudioContext');assert.equal(activado.sonido.volumen,.65);
        assert(activado.firmas.buffers>0,'la escucha de galería utiliza el arsenal real');
        await page.evaluate(()=>{Motor3D._libreasAudio.efecto('explosion');Motor3D._libreasAudio.motor(true,1.2,false,'NAVE_CONDOR_X');});
        assert.equal((await page.evaluate(()=>Motor3D._libreasAudio.audio())).sonido.motor,true);
        for(const modo of ['mute','cero','foco']){
            await page.evaluate(modo=>{if(modo==='foco')window.dispatchEvent(new Event('blur'));else Motor3D.configurarPreferencias(modo==='cero'?0:.65,modo==='mute',false);},modo);
            const parado=await page.evaluate(()=>Motor3D._libreasAudio.audio());
            assert.equal(parado.sonido.voces,0,modo+': efectos detenidos');assert.equal(parado.sonido.motor,false,modo+': turbina detenida');assert.equal(parado.firmas.voces,0,modo+': arsenal detenido');
            await page.evaluate(()=>{Motor3D._libreasAudio.firma('NAVE_F35');Motor3D._libreasAudio.efecto('impacto');Motor3D._libreasAudio.motor(true,1,false,'NAVE_F35');});
            const bloqueado=await page.evaluate(()=>Motor3D._libreasAudio.audio());
            assert.equal(bloqueado.firmas.emitidas,parado.firmas.emitidas,modo+': sin firmas nuevas');assert.equal(bloqueado.sonido.emitidas,parado.sonido.emitidas,modo+': sin efectos nuevos');assert.equal(bloqueado.sonido.motor,false);
            await page.evaluate(()=>{window.dispatchEvent(new Event('focus'));Motor3D.configurarPreferencias(.65,false,false);});
            await page.waitForTimeout(100);
            await page.locator('#galeria-escuchar').click();
            await page.waitForFunction(anterior=>Motor3D._libreasAudio.audio().firmas.emitidas>anterior,parado.firmas.emitidas);
        }
        await page.evaluate(()=>Motor3D.configurarPreferencias(0,true,false));
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('#capa-menu-principal').isVisible(),true);
        assert.deepEqual(await page.evaluate(()=>InterfazJuego._libreasEstado()),antes,'salir conserva equipo y saldo');
        assert.deepEqual(await page.evaluate(()=>Motor3D._libreasAudio.materiales().filter(m=>/^canopy_/i.test(m.nombre))),canopy);
        assert.deepEqual(banco.errores,[],'sin errores de JavaScript, shader o recursos');
        console.log('Libreas y mezcla compartida verificadas:',JSON.stringify({pinturas:muestras,contextoCompartido:activado.compartido,volumen:activado.sonido.volumen}));
    }finally{await banco.cerrar();}
});
