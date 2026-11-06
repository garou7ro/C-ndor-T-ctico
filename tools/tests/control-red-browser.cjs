const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {abrirBanco}=require('../medir-rendimiento.cjs'),{crearServidor}=require('../ServidorCombate/servidor.cjs');
test('Control del cielo conecta el render real al servidor, mantiene el reloj al pausar y recupera sesión',{timeout:120000},async()=>{
 const server=await crearServidor({puerto:0,mapa:3,practica:true});let b;
 try{b=await abrirBanco({ancho:1024,alto:576,transformar:(ruta,cuerpo)=>ruta.endsWith(path.join('js','red-control.js'))?cuerpo.toString().replace('socket=new WebSocket(direccion);','socket=new WebSocket(direccion);window.__socketControl=socket;'):cuerpo});const p=b.page;
  await p.evaluate(()=>InterfazJuego.abrirOperaciones('cielo'));await p.locator('[data-mapa-cielo="3"]').click();await p.locator('#cielo-nave').selectOption('NAVE_B2');await p.locator('#cielo-poder').selectOption('PODER_SALTO');await p.getByText('Servidor local',{exact:true}).click();await p.locator('#cielo-servidor').fill(server.direccion());await p.locator('#cielo-conectar').click();
  await p.waitForFunction(()=>Arena3D.diagnostico().simulacion?.fase==='combate');
  assert((await p.locator('#hud-txt-poder').textContent()).includes('Salto'));
  let d=await p.evaluate(()=>Arena3D.diagnostico());assert.equal(d.autoridad,'servidor');assert.equal(d.simulacion.pilotos.length,4);assert.equal(d.simulacion.pilotos[d.local].nave,'NAVE_B2');
  await p.keyboard.down('ShiftLeft');await p.keyboard.down('KeyJ');await p.waitForTimeout(400);await p.keyboard.up('ShiftLeft');await p.keyboard.up('KeyJ');await p.evaluate(()=>Motor3D.ejecutarManiobraEvasiva());
  await p.waitForFunction(()=>{const d=Arena3D.diagnostico();return d.simulacion.pilotos[d.local].ultimoTonel>0;});
  d=await p.evaluate(()=>Arena3D.diagnostico());assert(d.simulacion.pilotos[d.local].ack>0);assert(d.prediccion.pendientes<=120);
  const local=d.local,tick=d.simulacion.tick;await p.evaluate(()=>window.__socketControl.close(4000,'Prueba de reconexión'));
  await p.waitForFunction(({local,tick})=>{const d=Arena3D.diagnostico();return d.local===local&&d.simulacion.tick>tick+35&&d.simulacion.pilotos[local].conectado;},{local,tick});
  await p.keyboard.press('Escape');await p.waitForSelector('#pausa-btn-reanudar',{state:'visible'});const antes=await p.evaluate(()=>Arena3D.diagnostico().simulacion.tick);await p.waitForTimeout(300);assert((await p.evaluate(()=>Arena3D.diagnostico().simulacion.tick))>antes);await p.locator('#pausa-btn-reanudar').click();
  await p.evaluate(()=>Motor3D.finalizarEntrenamiento());await p.waitForSelector('#fin-btn-menu',{state:'visible'});assert((await p.locator('#overlay-resultado').textContent()).includes('Servidor local'));await p.locator('#fin-btn-menu').click();assert.equal(await p.locator('#hud-arena').innerHTML(),'');assert.deepEqual(b.errores,[]);
 }finally{if(b)await b.cerrar();await server.cerrar();}
});
