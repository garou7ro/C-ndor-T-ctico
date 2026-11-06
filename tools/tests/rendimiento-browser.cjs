const { test }=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const { abrirBanco }=require('../medir-rendimiento.cjs');
const { version }=require('../../package.json');

test('rendimiento: perfil competitivo, medición real y restauración de ajustes sin alterar el mundo', {timeout:180000},async()=>{
    const banco=await abrirBanco({ancho:1024,alto:576,calidad:'alta',transformar:(ruta,body)=>ruta.endsWith(path.join('js','motor3d.js'))?body.toString().replace('return {\n        inicializar,',`return {
        _medicion:{ renderer:()=>renderer, jugador:()=>jugador, estado:()=>estadoJuego, mundo:()=>escenarioActivo, preferencias:()=>({...accesibilidadJuego}) },
        inicializar,`):body});
    const {page}=banco;
    const cuadros=n=>page.evaluate(async n=>{for(let i=0;i<n;i++)await new Promise(requestAnimationFrame);},n);
    try{
        assert.equal((await page.evaluate(()=>Motor3D.diagnosticoVisual())).bloom,true,'el hangar conserva su presentación');
        for(const modalidad of ['TutorialInteractivo','Multijugador_Deathmatch']){
            await page.evaluate(modalidad=>InterfazJuego.lanzarPartida(modalidad,1,{modeloId:'NAVE_B2',practicaAvion:true,entrenamiento:{objetivos:'estaticos',cantidad:2},multijugador:{pilotos:{},duracionSeg:600}}),modalidad);
            await cuadros(8);
            const antes=await page.evaluate(()=>({mundo:Motor3D._medicion.mundo()?.grupo.uuid,nave:Motor3D.obtenerAvionLocal(),pref:EntradaJuego.configuracion()}));
            assert.equal(antes.pref.reducirMovimiento,true);assert.equal(antes.pref.reducirDestellos,true);
            assert.deepEqual(antes.pref.mapaTeclas.disparar,['KeyJ']);assert.equal(antes.pref.sensibilidadMando,1.6);
            assert.equal((await page.evaluate(()=>Motor3D.diagnosticoVisual())).bloom,false);
            await page.keyboard.press('KeyJ');await cuadros(4);
            await page.waitForFunction(()=>Motor3D.diagnosticoRendimiento().medicion.entradaARender.muestras>0);
            const d=await page.evaluate(()=>Motor3D.diagnosticoRendimiento());
            assert(d.medicion.fps>0);assert(d.medicion.fotograma.p95Ms>0);assert(d.medicion.trabajoCPU.p95Ms>=0);
            assert(d.medicion.llamadas>0);assert(d.memoria.geometrias>0);assert(d.medicion.triangulos>0);
            assert.equal(await page.locator('#hud-rendimiento').isVisible(),true);
            if(modalidad==='TutorialInteractivo'){
                await page.evaluate(()=>Motor3D.alternarPausa());await cuadros(2);
                const cantidad=await page.evaluate(()=>Motor3D.diagnosticoRendimiento().medicion.totalFotogramas);
                await cuadros(4);assert.equal(await page.evaluate(()=>Motor3D.diagnosticoRendimiento().medicion.totalFotogramas),cantidad);
                await page.evaluate(()=>Motor3D.alternarPausa());await cuadros(3);
            }
            await page.evaluate(()=>Motor3D.configurarPreferencias(0,false,false,{...EntradaJuego.configuracion(),calidadGrafica:'alta',perfilVisual:'cinematico',intensidadCinematica:80,reducirMovimiento:false,reducirDestellos:false}));
            await cuadros(2);
            const despues=await page.evaluate(()=>({mundo:Motor3D._medicion.mundo()?.grupo.uuid,nave:Motor3D.obtenerAvionLocal()}));
            assert.equal(despues.mundo,antes.mundo);assert.deepEqual(despues.nave,antes.nave);
            await page.evaluate(()=>Motor3D.activarModoHangar());await cuadros(2);
            assert.equal((await page.evaluate(()=>Motor3D.diagnosticoVisual())).bloom,true);
            const config=await page.evaluate(()=>EntradaJuego.configuracion());
            assert.equal(config.reducirMovimiento,false);assert.equal(config.reducirDestellos,false);
            await page.evaluate(()=>Motor3D.configurarPreferencias(0,false,false,{...EntradaJuego.configuracion(),calidadGrafica:'alta',perfilVisual:'competitivo',mostrarRendimiento:true,intensidadCinematica:80}));
        }
        await page.evaluate(()=>InterfazJuego.abrirModal('ajustes'));
        await page.getByRole('button',{name:'Gráficos',exact:true}).click();
        await page.locator('[data-seg="perfilVisual"] [data-valor="cinematico"]').click();
        await page.locator('#cfg-rendimiento').uncheck();await page.locator('#cfg-informe-rendimiento').click();
        const informe=JSON.parse(await page.locator('#cfg-informe-datos').inputValue());
        assert.equal(informe.version,version);
        assert(informe.medicion);assert.equal('nombrePiloto' in informe,false);
        await page.locator('#cfg-btn-guardar').click();await page.reload();
        await page.waitForFunction(()=>document.getElementById('pantalla-carga').classList.contains('oculta'),null,{timeout:90000});
        const guardado=await page.evaluate(()=>JSON.parse(localStorage.getItem('condor_tactico_3d_estado')).config);
        assert.equal(guardado.perfilVisual,'cinematico');assert.equal(guardado.mostrarRendimiento,false);
        assert.equal((await page.evaluate(()=>Motor3D.diagnosticoVisual())).bloom,true);
        assert.equal(await page.locator('#hud-rendimiento').isVisible(),false);
        assert.deepEqual(banco.errores,[]);
    }finally{await banco.cerrar();}
});
