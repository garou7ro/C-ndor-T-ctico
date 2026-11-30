const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),os=require('node:os');
const {abrirBanco}=require('../medir-rendimiento.cjs');
test('operación 3D: briefing, pausa/reinicio, tres intercepciones, regreso y guardado independiente', {timeout:180000},async()=>{
    const banco=await abrirBanco({ancho:1280,alto:720,calidad:'media',transformar:(ruta,body)=>{
        const s=body.toString().replace(/\r\n/g,'\n');
        if(ruta.endsWith(path.join('js','arena3d.js')))return s.replace('simularVuelo(yo, ent, dt);','if(!window.__bancoOperacion)simularVuelo(yo, ent, dt);').replace('    return {\n        iniciar,',`    return {
            _operacion:{yo:()=>yo,mision:()=>misionVuelo,bots:()=>bots,paso:()=>simularPaso(1/60,tiempoSimulacion),danar:()=>{const b=misionVuelo.blanco;b.invulnerable=0;danarPiloto(b,10000,cfg.nombreLocal);}},
            iniciar,`);
        if(ruta.endsWith(path.join('js','interfaz.js')))return s.replace('    return {\n        empezarPrologo,','    return { _perfilOperacion:()=>JSON.parse(JSON.stringify(estado)),\n        empezarPrologo,');
        return body;
    }});
    const {page}=banco;
    const perfil=()=>page.evaluate(()=>{const p=InterfazJuego._perfilOperacion();return {nivel:p.nivelMaxCampana,estrellas:p.estrellasNivel,monedas:p.monedas,xp:p.xp,marca:p.operacionTiticaca||null};});
    const cuadros=()=>page.evaluate(async()=>{for(let i=0;i<5;i++)await new Promise(requestAnimationFrame);});
    const irBaliza=()=>page.evaluate(()=>{const a=Arena3D._operacion,p=a.yo();p.pos.fromArray(CampanaVueloCondor.baliza(a.mision().estado));p.invulnerable=1000;a.paso();});
    try{
        const antes=await perfil();await page.evaluate(()=>{window.__bancoOperacion=true;InterfazJuego.abrirModal('casual');});
        await page.locator('#campana-vuelo-preparar').click();
        assert(await page.getByRole('heading',{name:'Intercepción sobre el Titicaca',exact:true}).isVisible());
        assert.equal((await page.evaluate(()=>Arena3D.diagnostico())).activo,false,'el briefing no inicia el reloj de misión');
        await page.locator('#campana-vuelo-despegar').click();
        await page.waitForFunction(()=>Arena3D.diagnostico().operacion3d?.fase==='salida');
        assert.equal((await page.evaluate(()=>Arena3D.diagnostico())).bots.length,0);
        await page.evaluate(()=>Arena3D.sincronizarRed([{piloto:'Sala anterior',esHost:true,tipo:'END',objetivo:'T=0;F=1;Sala%20anterior:99:0'}]));
        assert.equal((await page.evaluate(()=>Arena3D.diagnostico())).terminado,false,'paquetes de otra sala no terminan la operación local');
        assert.equal(await page.locator('#arena-mision').isVisible(),true);
        await page.keyboard.press('Escape');
        const quieto=await page.evaluate(()=>({e:Arena3D.diagnostico().operacion3d,p:Arena3D.diagnostico().yo}));
        await cuadros();assert.deepEqual(await page.evaluate(()=>({e:Arena3D.diagnostico().operacion3d,p:Arena3D.diagnostico().yo})),quieto);
        assert(await page.locator('#pausa-btn-reiniciar').isVisible());
        await page.locator('#pausa-btn-reiniciar').click();
        await page.waitForFunction(()=>Arena3D.diagnostico().operacion3d?.fase==='salida'&&!Arena3D.menuAbierto());
        for(let oleada=1;oleada<=3;oleada++){
            await irBaliza();
            const d=await page.evaluate(()=>Arena3D.diagnostico());
            assert.equal(d.operacion3d.oleada,oleada);assert.equal(d.bots.length,3);assert.equal(d.operacion3d.fase,'intercepcion');
            await cuadros();assert((await page.evaluate(()=>Arena3D.diagnostico())).blanco.nombre.startsWith('Enlace'));
            if(oleada===1)await page.screenshot({path:path.join(os.tmpdir(),'condor-operacion-titicaca.png')});
            await page.evaluate(()=>{const a=Arena3D._operacion;a.danar();a.paso();});
            assert.equal((await page.evaluate(()=>Arena3D.diagnostico())).operacion3d.interceptados,oleada);
        }
        assert.equal((await page.evaluate(()=>Arena3D.diagnostico())).terminado,false,'derribar tres enlaces exige volver');
        await irBaliza();await page.waitForSelector('#fin-btn-reintentar',{state:'visible'});
        assert(await page.getByRole('heading',{name:'Misión cumplida',exact:true}).isVisible());
        const ganado=await perfil();assert(ganado.monedas>antes.monedas);assert(ganado.xp>antes.xp);assert.equal(ganado.marca.estrellas,3);
        assert.equal(ganado.nivel,antes.nivel);assert.deepEqual(ganado.estrellas,antes.estrellas);
        await page.locator('#fin-btn-reintentar').click();await irBaliza();
        await page.evaluate(()=>{const a=Arena3D._operacion;a.mision().estado.ventana=.01;a.paso();});
        await page.waitForSelector('#fin-btn-reintentar',{state:'visible'});
        assert(await page.getByRole('heading',{name:'Operación fallida',exact:true}).isVisible());
        assert.match(await page.locator('.informe-explicado').textContent(),/salió del sector/);
        assert.deepEqual((await perfil()).marca,ganado.marca,'una derrota no borra la mejor marca');
        await page.locator('#fin-btn-reintentar').click();
        await page.evaluate(()=>{const a=Arena3D._operacion;a.yo().invulnerable=0;a.yo().pos.set(0,-100,0);a.paso();});
        await page.waitForSelector('#fin-btn-reintentar',{state:'visible'});
        assert.match(await page.locator('.informe-explicado').textContent(),/Perdiste el avión/);
        await page.locator('#fin-btn-menu').click();await page.reload();
        await page.waitForFunction(()=>window.Motor3D?.diagnosticoRendimiento&&document.getElementById('pantalla-carga').classList.contains('oculta'),null,{timeout:90000});
        assert.deepEqual((await perfil()).marca,ganado.marca);
        await page.evaluate(()=>InterfazJuego.lanzarPartida('Multijugador_Deathmatch',1,{practicaAvion:true,entrenamiento:{objetivos:'estaticos',cantidad:1}}));
        assert.equal((await page.evaluate(()=>Arena3D.diagnostico())).operacion3d,null,'salir no deja la misión en la arena');
        await page.evaluate(()=>Motor3D.activarModoHangar());
        assert.deepEqual(banco.errores,[]);
    }finally{await banco.cerrar();}
});
