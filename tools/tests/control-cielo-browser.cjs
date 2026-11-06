const test=require('node:test'),assert=require('node:assert/strict');
const {abrirBanco}=require('../medir-rendimiento.cjs');
test('Control del cielo: UI real, trabajador, tres mapas, controles, pausa y regreso limpio',{timeout:180000},async()=>{
 const b=await abrirBanco({ancho:1280,alto:720});try{const p=b.page;
  for(const mapa of [1,2,3]){
   await p.evaluate(()=>InterfazJuego.abrirOperaciones('cielo'));await p.locator('#cielo-nave').selectOption(mapa===3?'NAVE_B2':'NAVE_F35');await p.locator(`[data-mapa-cielo="${mapa}"]`).click();await p.locator('#cielo-practicar').click();
   await p.waitForFunction(()=>Arena3D.diagnostico().simulacion?.fase==='combate');
   const antes=await p.evaluate(()=>Arena3D.diagnostico());assert.equal(antes.autoridad,'worker');assert.equal(antes.simulacion.pilotos.length,4);assert.equal(antes.simulacion.mapa,mapa);assert.equal(antes.aviones,4);
   await p.keyboard.down('ShiftLeft');await p.keyboard.down('KeyJ');await p.waitForTimeout(500);await p.keyboard.up('ShiftLeft');await p.keyboard.up('KeyJ');
   await p.keyboard.press('Escape');await p.waitForSelector('#pausa-btn-reanudar',{state:'visible'});await p.waitForTimeout(150);const tick=await p.evaluate(()=>Arena3D.diagnostico().simulacion.tick);await p.waitForTimeout(250);assert.equal(await p.evaluate(()=>Arena3D.diagnostico().simulacion.tick),tick);await p.locator('#pausa-btn-reanudar').click();
   await p.screenshot({path:`/tmp/condor-cielo-${mapa}.png`});
   assert((await p.locator('#control-ayuda').textContent()).includes(['Kuntur','Inti','Supay'][mapa-1]));
   await p.evaluate(()=>Motor3D.finalizarEntrenamiento());await p.waitForSelector('#fin-btn-menu',{state:'visible'});await p.locator('#fin-btn-menu').click();assert.equal(await p.locator('#hud-arena').innerHTML(),'');
  }
  assert.deepEqual(b.errores,[]);
 }finally{await b.cerrar();}
});
