const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {abrirBanco}=require('../medir-rendimiento.cjs');
test('presentación integrada: acceso principal 3D, cuatro calidades, color y reutilización de mundo', {timeout:240000},async()=>{
 const b=await abrirBanco({ancho:1024,alto:576,calidad:'media',transformar:(ruta,body)=>ruta.endsWith(path.join('js','motor3d.js'))?body.toString().replace('    return {\n        inicializar,','    return { _presentacion:()=>({encoding:renderer.outputEncoding,geometrias:renderer.info.memory.geometries,texturas:renderer.info.memory.textures}),\n        inicializar,'):body});
 const p=b.page,cuadros=()=>p.evaluate(async()=>{for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);});
 try{
  assert.equal(await p.locator('#menu-cta-texto').textContent(),'Iniciar operación');
  await p.getByTestId('jugar-ahora').click();assert(await p.locator('#campana-vuelo-despegar').isVisible());await p.locator('#campana-vuelo-despegar').click();await cuadros();
  const d=await p.evaluate(()=>Arena3D.diagnostico());assert.equal(d.paisaje.tipo,'paisaje-andino');assert.equal(d.cielo.tecnica,'panorama-hdr-progresivo');assert.equal(d.atmosfera,null,'no se superpone la niebla del sistema anterior');
  assert.equal(await p.evaluate(()=>Motor3D._presentacion().encoding===THREE.sRGBEncoding),true);
  for(const [calidad,pasos]of [['baja',12],['media',18],['alta',26],['ultra',36]]){
   await p.evaluate(calidad=>Motor3D.configurarPreferencias(0,true,false,{...EntradaJuego.configuracion(),calidadGrafica:calidad,reducirMovimiento:true,reducirDestellos:true}),calidad);await cuadros();
   assert.equal((await p.evaluate(()=>Arena3D.diagnostico())).cielo.pasos,pasos);
  }
  // Caché por mapa: repetir no vuelve a reservar el paisaje ni atlas de nubes.
  await p.evaluate(()=>Motor3D.configurarPreferencias(0,true,false,{...EntradaJuego.configuracion(),calidadGrafica:'media',reducirMovimiento:true,reducirDestellos:true}));await cuadros();
  const memoria=await p.evaluate(()=>Motor3D._presentacion());
  await p.evaluate(()=>{Motor3D.activarModoHangar();InterfazJuego.lanzarPartida('CampanaIntercepcion',2);});await cuadros();
  const otra=await p.evaluate(()=>Motor3D._presentacion());assert(otra.geometrias<=memoria.geometrias+1);assert(otra.texturas<=memoria.texturas+1);
  assert(await p.locator('#arena-rumbo').isVisible());assert.match(await p.locator('#arena-rumbo').getAttribute('aria-label'),/Rumbo \d+ grados/);
  await p.evaluate(()=>{Motor3D.activarModoHangar();InterfazJuego.lanzarPartida('Multijugador_Deathmatch',9,{practicaAvion:true,entrenamiento:{objetivos:'estaticos',cantidad:1}});});await cuadros();
  const orbita=await p.evaluate(()=>Arena3D.diagnostico());assert.equal(orbita.paisaje,null);assert.equal(orbita.cielo,null,'el sistema terrestre no cubre la órbita');
  assert.deepEqual(b.errores,[]);
 }finally{await b.cerrar();}
});
