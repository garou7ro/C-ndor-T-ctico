const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {abrirBanco}=require('../medir-rendimiento.cjs');
test('arena: blanco persistente, cambio reasignado, pausa, pérdida y solución de tiro', {timeout:180000},async()=>{
    // Fijar solo el movimiento del jugador en esta copia evita que una GPU software
    // aleje los blancos mientras se comprueban pulsaciones reales de navegador.
    const banco=await abrirBanco({ancho:1280,alto:720,transformar:(ruta,body)=>ruta.endsWith(path.join('js','arena3d.js'))?body.toString().replace(/\r\n/g,'\n').replace('simularVuelo(yo, ent, dt);','if(!window.__fijarBlancos)simularVuelo(yo, ent, dt);').replace('    return {\n        iniciar,',`    return {
        _blancos:{yo:()=>yo,bots:()=>bots,actualizar:()=>buscarObjetivo()},
        iniciar,`):body});
    const {page}=banco;
    try{
        await page.evaluate(()=>{window.__fijarBlancos=true;window.__rarezasForzadas={fenomeno:null,condor:false};InterfazJuego.lanzarPartida('Multijugador_Deathmatch',1,{modeloId:'NAVE_CONDOR_X',practicaAvion:true,entrenamiento:{objetivos:'estaticos',cantidad:2},multijugador:{pilotos:{},duracionSeg:600}});});
        await page.evaluate(()=>{
            EntradaJuego.configurar({...EntradaJuego.configuracion(),mapaTeclas:{objetivo:['KeyY']}});
            const a=Arena3D._blancos,p=a.yo();p.pos.set(0,1050,0);p.quat.identity();p.vel=95;
            a.bots().forEach((b,i)=>{b.pos.set(i*90,1050,-400);b.vel=0;b.quat.identity();});a.actualizar();
        });
        const inicial=await page.evaluate(()=>Arena3D.diagnostico().blanco);
        assert(inicial?.solucion);assert(inicial.tiempo>0&&inicial.tiempo<1.45);
        await page.waitForFunction(()=>document.getElementById('arena-blanco-tecla').textContent==='Y');
        await page.keyboard.press('KeyT');
        assert.equal((await page.evaluate(()=>Arena3D.diagnostico())).blanco.nombre,inicial.nombre,'reasignación sustituye T');
        await page.evaluate(()=>{
            EntradaJuego.configurar({...EntradaJuego.configuracion(),mapaMando:{objetivo:[11]}});
            window.__padBlancos={connected:true,id:'Prueba',mapping:'standard',index:0,axes:[0,0,0,0],buttons:Array.from({length:32},()=>({pressed:false,value:0}))};
            Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[window.__padBlancos]});
            window.__padBlancos.buttons[10].pressed=true;
        });
        const cuadros=()=>page.evaluate(async()=>{for(let i=0;i<6;i++)await new Promise(requestAnimationFrame);});
        await cuadros();assert.equal((await page.evaluate(()=>Arena3D.diagnostico())).blanco.nombre,inicial.nombre);
        await page.evaluate(()=>{window.__padBlancos.buttons[10].pressed=false;window.__padBlancos.buttons[11].pressed=true;});
        await page.waitForFunction(nombre=>Arena3D.diagnostico().blanco?.nombre!==nombre,inicial.nombre);
        const mando=await page.evaluate(()=>Arena3D.diagnostico().blanco.nombre);
        await cuadros();assert.equal((await page.evaluate(()=>Arena3D.diagnostico())).blanco.nombre,mando,'mantener el botón no recorre la lista cada fotograma');
        await page.evaluate(()=>{window.__padBlancos.buttons[11].pressed=false;});await cuadros();
        await page.evaluate(()=>{window.__padBlancos.buttons[11].pressed=true;});
        await page.waitForFunction(nombre=>Arena3D.diagnostico().blanco?.nombre===nombre,inicial.nombre);
        await page.evaluate(()=>{window.__padBlancos.buttons[11].pressed=false;});await cuadros();
        await page.keyboard.press('KeyY');
        await page.waitForFunction(nombre=>Arena3D.diagnostico().blanco?.nombre!==nombre,inicial.nombre);
        const segundo=await page.evaluate(()=>Arena3D.diagnostico().blanco.nombre);
        await page.evaluate(()=>{const p=Arena3D._blancos.yo();p.quat.setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI);Arena3D._blancos.actualizar();});
        assert.equal((await page.evaluate(()=>Arena3D.diagnostico())).blanco.nombre,segundo,'girar conserva blanco');
        await page.keyboard.press('Escape');await page.keyboard.press('KeyY');
        assert.equal((await page.evaluate(()=>Arena3D.diagnostico())).blanco.nombre,segundo,'la pausa ignora selección');
        await page.keyboard.press('Escape');
        await page.evaluate(()=>{const p=Arena3D._blancos.yo();p.quat.identity();for(const b of Arena3D._blancos.bots())b.pos.copy(p.pos).add(new THREE.Vector3(0,0,-1800));Arena3D._blancos.actualizar();});
        const lejos=await page.evaluate(()=>Arena3D.diagnostico().blanco);
        assert.equal(lejos.solucion,false);assert.equal(lejos.tiempo,null);
        await page.waitForFunction(()=>document.getElementById('arena-pip').classList.contains('oculta'));
        await page.evaluate(()=>{for(const b of Arena3D._blancos.bots())b.muerto=true;Arena3D._blancos.actualizar();});
        assert.equal((await page.evaluate(()=>Arena3D.diagnostico())).blanco,null);
        await page.evaluate(()=>Motor3D.activarModoHangar());
        assert.equal((await page.evaluate(()=>Arena3D.diagnostico())).blanco,null);
        assert.deepEqual(banco.errores,[]);
    }finally{await banco.cerrar();}
});
