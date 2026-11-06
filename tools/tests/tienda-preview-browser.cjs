const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {abrirBanco}=require('../medir-rendimiento.cjs');
test('tienda: todos los poderes y mejoras tienen demostración sobre el avión equipado y pruebas sin compras',{timeout:240000},async()=>{
 const b=await abrirBanco({ancho:1280,alto:720,transformar:(ruta,body)=>{
  if(ruta.endsWith(path.join('js','interfaz.js')))return body.toString().replace('return {\n        empezarPrologo,','return {_estadoTienda:()=>JSON.parse(JSON.stringify(estado)),\n        empezarPrologo,');
  if(ruta.endsWith(path.join('js','motor3d.js')))return body.toString().replace('return {\n        inicializar,','return {_tienda:{poder:()=>poderEquipadoActual(),estado:()=>({vida:jugador.vidaMax,cadencia:jugador.cadenciaFactor,overdrive:estadoJuego.tiempoPoderActivo,invulnerable:estadoJuego.tiempoInvulnerable})},\n        inicializar,');
  return body;
 }});
 try{const p=b.page;await p.evaluate(()=>{InterfazJuego.abrirModal('inventario','Aeronave');});
  // Equipamiento real de la UI; el poder de pago se mantiene bloqueado para comprobar el préstamo.
  await p.evaluate(()=>{const e=JSON.parse(localStorage.getItem('condor_tactico_3d_estado'));e.aeronaveEquipada='NAVE_F35';e.monedas=0;e.mejorasNave={NAVE_F35:{MEJORA_CANON:4}};localStorage.setItem('condor_tactico_3d_estado',JSON.stringify(e));});await p.reload();await p.waitForFunction(()=>window.InterfazJuego&&document.getElementById('pantalla-carga').classList.contains('oculta'));
  const antes=await p.evaluate(()=>InterfazJuego._estadoTienda());
  for(const categoria of ['Apariencia','Esquema','Sticker','Poder','Mejora']){
   await p.evaluate(c=>InterfazJuego.abrirModal('tienda',c),categoria);const ids=await p.locator('[data-ver-articulo]').evaluateAll(bs=>bs.map(b=>b.dataset.verArticulo));assert(ids.length>0);
   for(const id of ids){await p.locator(`[data-ver-articulo="${id}"]`).click();await p.waitForSelector('#galeria-flota',{state:'visible'});
    if(categoria==='Poder'||categoria==='Mejora'){assert.equal(await p.locator('#vista-articulo-avion').textContent(),'Prisma NX');assert.equal((await p.evaluate(()=>Motor3D.diagnosticoVistaArticulo())).id,id);await p.keyboard.press('ArrowRight');assert.equal((await p.evaluate(()=>Motor3D.diagnosticoVistaArticulo())).nave,'NAVE_F35');}
    assert.equal((await p.evaluate(()=>InterfazJuego._estadoTienda())).aeronaveEquipada,'NAVE_F35');await p.evaluate(()=>new Promise(requestAnimationFrame));await p.locator('#galeria-volver').click();assert.equal(await p.evaluate(()=>Motor3D.diagnosticoVistaArticulo()),null);
   }
  }
  const despues=await p.evaluate(()=>InterfazJuego._estadoTienda());for(const k of ['monedas','xp','aeronaveEquipada','skinEquipada','poderEquipado','comprados','mejorasNave','mejoras','personalizaciones'])assert.deepEqual(despues[k],antes[k],k);
  await p.evaluate(()=>InterfazJuego.abrirModal('tienda','Poder'));await p.locator('[data-ver-articulo="PODER_ESCUDO"]').click();await p.locator('#galeria-probar').click();
  assert.equal(await p.evaluate(()=>Motor3D._tienda.poder()),'PODER_ESCUDO');assert.equal((await p.evaluate(()=>InterfazJuego._estadoTienda())).poderEquipado,'PODER_EMP');await p.evaluate(()=>Motor3D.activarSuperpoderJugador());assert((await p.evaluate(()=>Motor3D._tienda.estado())).invulnerable>4);
  await p.evaluate(()=>Motor3D.finalizarEntrenamiento());await p.waitForSelector('#fin-btn-tienda',{state:'visible'});await p.locator('#fin-btn-tienda').click();assert.equal(await p.locator('#galeria-nombre').textContent(),'Escudo Invencible');await p.locator('#galeria-volver').click();
  await p.evaluate(()=>InterfazJuego.abrirModal('tienda','Mejora'));await p.locator('[data-ver-articulo="MEJORA_CANON"]').click();await p.locator('#galeria-probar').click();const estado=await p.evaluate(()=>Motor3D._tienda.estado());assert(Math.abs(estado.cadencia-1.75*1.12)<1e-8);assert.equal(estado.overdrive,0);
  await p.evaluate(()=>Motor3D.finalizarEntrenamiento());await p.waitForSelector('#fin-btn-menu',{state:'visible'});await p.locator('#fin-btn-menu').click();const final=await p.evaluate(()=>InterfazJuego._estadoTienda());for(const k of ['monedas','xp','comprados','mejorasNave','mejoras','poderEquipado'])assert.deepEqual(final[k],antes[k],k);
  assert.deepEqual(b.errores,[]);
 }finally{await b.cerrar();}
});
