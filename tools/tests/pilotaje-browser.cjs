const { test }=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path'),os=require('node:os');
const {abrirBanco}=require('../medir-rendimiento.cjs');

test('pilotaje: práctica guiada, reserva compartida, controles y salida sin progreso', {timeout:180000},async()=>{
    const banco=await abrirBanco({ancho:1024,alto:576,transformar:(ruta,body)=>{
        if(ruta.endsWith(path.join('js','arena3d.js')))return body.toString().replace('    return {\n        iniciar,',`return {
            _vuelo:{yo:()=>yo,leccion:()=>leccionVuelo,rareza:()=>rareza,reaparecer:()=>reaparecer(yo,true)},
            iniciar,`);
        if(ruta.endsWith(path.join('js','interfaz.js')))return body.toString().replace('return {\n        empezarPrologo,','return { _estadoVuelo:()=>JSON.parse(JSON.stringify(estado)),\n        empezarPrologo,');
        return body;
    }});
    const {page}=banco;
    const progreso=()=>page.evaluate(()=>{
        const e=InterfazJuego._estadoVuelo();return {monedas:e.monedas,xp:e.xp,comprados:e.comprados,nave:e.aeronaveEquipada,partidas:e.partidas,maestria:e.maestria,contratos:e.contratos,competitivo:e.competitivo};
    });
    try{
        const base=await progreso();
        await page.evaluate(()=>InterfazJuego.abrirOperaciones('entrenamiento'));
        assert(await page.locator('#prueba-objetivos [value="energia"]').evaluate(e=>e.disabled),await page.locator('#prueba-objetivos [value="energia"]').evaluate(e=>e.outerHTML));
        await page.locator('#prueba-motor').selectOption('arena');
        await page.locator('#prueba-objetivos').selectOption('energia');
        assert(await page.locator('#prueba-cantidad').isDisabled());
        await page.locator('#prueba-motor').selectOption('clasico');
        assert.equal(await page.locator('#prueba-objetivos').inputValue(),'estaticos');
        await page.locator('#prueba-motor').selectOption('arena');await page.locator('#prueba-objetivos').selectOption('energia');
        await page.evaluate(()=>EntradaJuego.configurar({...EntradaJuego.configuracion(),mapaTeclas:{tonel:['KeyZ'],turbo:['KeyT']}}));
        await page.evaluate(()=>{window.__rarezasForzadas={fenomeno:'RAREZA_TORMENTA',condor:true};});
        await page.locator('[data-probar="NAVE_B2"]').click();
        await page.waitForFunction(()=>Arena3D.diagnostico().ejercicioVuelo?.fase===0);
        await page.waitForFunction(()=>document.getElementById('arena-leccion').textContent.includes('1 / 3'));
        assert.equal((await page.evaluate(()=>Arena3D.diagnostico())).bots.length,0);
        assert.equal(await page.evaluate(()=>Arena3D._vuelo.rareza()),null,'la lección no introduce peligros aleatorios');
        assert.equal(await page.locator('#hud-badge-mision').textContent(),'Práctica de energía');
        assert.equal(await page.locator('#arena-puntuacion').isVisible(),false);
        assert.match(await page.locator('#arena-leccion').textContent(),/\(T\)/);
        await page.screenshot({path:path.join(os.tmpdir(),'condor-5312-practica.png')});
        await page.keyboard.down('KeyT');
        try{await page.waitForFunction(()=>Arena3D.diagnostico().ejercicioVuelo?.fase===1,null,{timeout:20000});}
        finally{await page.keyboard.up('KeyT');}
        await page.keyboard.press('Escape');
        assert(await page.getByRole('heading',{name:'Pausa',exact:true}).isVisible());
        const pausado=()=>page.evaluate(()=>({pos:Arena3D._vuelo.yo().pos.toArray(),energia:Arena3D._vuelo.yo().turbo,fase:Arena3D._vuelo.leccion().fase}));
        const quieto=await pausado();
        await page.evaluate(async()=>{for(let i=0;i<12;i++)await new Promise(requestAnimationFrame);});
        assert.deepEqual(await pausado(),quieto,'la pausa de la lección congela vuelo, energía y avance');
        await page.locator('#pausa-btn-reanudar').click();
        await page.waitForFunction(()=>Arena3D.diagnostico().ejercicioVuelo?.fase===2,null,{timeout:20000});
        assert.match(await page.locator('#arena-leccion').textContent(),/\(Z\)/);
        const energia=await page.evaluate(()=>Arena3D._vuelo.yo().turbo);
        await page.keyboard.press('KeyZ');
        const gasto=await page.evaluate(()=>({reserva:Arena3D._vuelo.yo().turbo,dir:Arena3D._vuelo.yo().dirTonel}));
        assert(gasto.reserva<energia-.20&&gasto.reserva>=energia-.25);assert.equal(gasto.dir,1);
        await page.waitForFunction(()=>Arena3D.diagnostico().ejercicioVuelo?.completado,null,{timeout:10000});
        assert.equal(await page.locator('#arena-reserva').getAttribute('aria-label'),'Energía de vuelo');

        const copias=await page.evaluate(async()=>{
            const original=EntradaJuego.configuracion;let cantidad=0;
            EntradaJuego.configuracion=()=>{cantidad++;return original();};
            try{for(let i=0;i<12;i++)await new Promise(requestAnimationFrame);return cantidad;}
            finally{EntradaJuego.configuracion=original;}
        });
        assert.equal(copias,0,'la arena no clona la configuración por fotograma');
        await page.evaluate(()=>Motor3D.finalizarEntrenamiento());
        await page.waitForSelector('#fin-btn-menu',{state:'visible'});
        assert(await page.getByText('Práctica de energía completada:',{exact:false}).isVisible());
        assert.match(await page.locator('#fin-xp').textContent(),/0 XP/);
        await page.locator('#fin-btn-menu').click();
        assert.deepEqual(await progreso(),base);

        await page.evaluate(()=>InterfazJuego.lanzarPartida('Multijugador_Deathmatch',1,{practicaAvion:true,entrenamiento:{objetivos:'energia'}}));
        const reinicio=await page.evaluate(()=>{
            const p=Arena3D._vuelo.yo();p.turbo=0;p.bloqueoTurbo=true;p.cooldownTonel=3;p.recuperacionEnergia=.75;
            Arena3D._vuelo.leccion().fase=2;Arena3D._vuelo.reaparecer();
            return {reserva:p.turbo,bloqueo:p.bloqueoTurbo,cooldown:p.cooldownTonel,fase:Arena3D._vuelo.leccion().fase};
        });
        assert.deepEqual(reinicio,{reserva:1,bloqueo:false,cooldown:0,fase:0});
        assert.deepEqual(banco.errores,[]);
    }finally{await banco.cerrar();}
});
