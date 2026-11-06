const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {abrirBanco}=require('../medir-rendimiento.cjs');
test('formación: instructor visible, seguimiento geométrico, pausa e informe sin premios',{timeout:180000},async()=>{
 const b=await abrirBanco({ancho:1024,alto:576,transformar:(ruta,body)=>{
  if(ruta.endsWith(path.join('js','arena3d.js')))return body.toString().replace('    return {\n        iniciar,',`return {_formacion:{
    instructor:()=>instructorVuelo,yo:()=>yo,amenaza:()=>amenazaVuelo,
    esquivar:()=>{let ultima;for(let i=0;i<900&&!leccionVuelo.completada;i++){if(amenazaVuelo&&ultima!==amenazaVuelo&&leccionVuelo.etapa==='aviso'){ultima=amenazaVuelo;yo.pos.y=amenazaVuelo.destino.y>760?680:820;}simularPaso(1/60,i/60);}},
    seguir:()=>{for(let i=0;i<420;i++){const f=V.tmp.set(0,0,-1).applyQuaternion(instructorVuelo.quat);yo.pos.copy(instructorVuelo.pos).addScaledVector(f,-230);yo.quat.copy(instructorVuelo.quat);yo.vel=instructorVuelo.vel;simularPaso(1/60,i/60);}},
    renderer:()=>S.scene },
    iniciar,`);
  if(ruta.endsWith(path.join('js','interfaz.js')))return body.toString().replace('return {\n        empezarPrologo,','return {_estadoFormacion:()=>JSON.parse(JSON.stringify(estado)),\n        empezarPrologo,');
  return body;
 }});
 try{
  const p=b.page,progreso=()=>p.evaluate(()=>{const e=InterfazJuego._estadoFormacion();return {monedas:e.monedas,xp:e.xp,nave:e.aeronaveEquipada,comprados:e.comprados,partidas:e.partidas,maestria:e.maestria};});
  const antes=await progreso();
  await p.evaluate(()=>InterfazJuego.abrirOperaciones('entrenamiento'));await p.locator('#prueba-motor').selectOption('arena');await p.locator('#prueba-objetivos').selectOption('persecucion');await p.locator('[data-probar="NAVE_B2"]').click();
  await p.waitForFunction(()=>document.getElementById('arena-leccion').textContent.includes('instructor'));
  assert.equal(await p.locator('#hud-badge-mision').textContent(),'Persecución táctica');
  const m=await p.evaluate(()=>{const i=Arena3D._formacion.instructor();let meshes=0;i.mesh.traverse(n=>{if(n.isMesh)meshes++;});return {meshes,distancia:i.pos.distanceTo(Arena3D._formacion.yo().pos)};});assert(m.meshes>3);assert(m.distancia>100&&m.distancia<550);
  await p.keyboard.press('Escape');assert(await p.getByRole('heading',{name:'Pausa',exact:true}).isVisible());await p.locator('#pausa-btn-reanudar').click();
  // Trayectoria ideal de referencia; no es una medición de habilidad humana.
  await p.evaluate(()=>Arena3D._formacion.seguir());assert((await p.evaluate(()=>Arena3D.diagnostico())).ejercicioVuelo.completado);
  await p.evaluate(()=>Motor3D.finalizarEntrenamiento());await p.waitForSelector('#fin-btn-menu',{state:'visible'});await p.locator('#fin-btn-menu').click();assert.deepEqual(await progreso(),antes);
  assert.equal(await p.evaluate(()=>Arena3D._formacion.instructor()),null);
  await p.evaluate(()=>InterfazJuego.lanzarPartida('Multijugador_Deathmatch',1,{practicaAvion:true,entrenamiento:{objetivos:'evasion'}}));
  const vida=await p.evaluate(()=>Arena3D._formacion.yo().vida);
  await p.evaluate(()=>Arena3D._formacion.esquivar());
  const c=await p.evaluate(()=>Arena3D.diagnostico().ejercicioVuelo);assert(c.completado);assert.equal(c.evitados,3);
  assert.equal(await p.evaluate(()=>Arena3D._formacion.yo().vida),vida);assert.equal(await p.evaluate(()=>Arena3D._formacion.amenaza()),null);
  await p.evaluate(()=>Motor3D.finalizarEntrenamiento());await p.waitForSelector('#fin-btn-menu',{state:'visible'});await p.locator('#fin-btn-menu').click();assert.deepEqual(await progreso(),antes);
  assert.deepEqual(b.errores,[]);
 }finally{await b.cerrar();}
});
