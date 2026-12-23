const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {abrirBanco}=require('../medir-rendimiento.cjs');

test('centro de operaciones: navegación, foco, ventanas pequeñas y aeronave estacionada', {timeout:240000},async()=>{
 const b=await abrirBanco({ancho:1280,alto:720,calidad:'baja',transformar:(ruta,body)=>{
  if(!ruta.endsWith(path.join('js','motor3d.js')))return body;
  return body.toString().replace('requestAnimationFrame(bucleRenderizado);','requestAnimationFrame(bucleRenderizado);if(window.__congelarMenuPrueba)return;').replace('    return {\n        inicializar,',`    return {
   _auditarEstacionamiento:()=>{const g=naveHangarMesh.getObjectByName('tren_aterrizaje'),c=new THREE.Box3().setFromObject(naveHangarMesh);const vuelo=crearModeloAeronave3D('NAVE_CONDOR_X',0x7c8997,false,false,false);const oculto=vuelo.getObjectByName('tren_aterrizaje').visible===false;retirarTemporal(vuelo);return{tren:g.visible,suelo:c.min.y,oculto};},
        inicializar,`);
 }});
 const p=b.page;
 try{
  await p.evaluate(()=>window.__congelarMenuPrueba=true);
  const estacionamiento=await p.evaluate(()=>Motor3D._auditarEstacionamiento());
  assert.equal(estacionamiento.tren,true);assert.equal(estacionamiento.oculto,true);assert(Math.abs(estacionamiento.suelo+1.5)<.015,'ruedas apoyadas en el suelo');
  await p.keyboard.press('Home');await p.keyboard.press('ArrowUp');
  assert.equal(await p.locator('[data-menu-item]').nth(4).evaluate(e=>e===document.activeElement),true);
  await p.keyboard.press('ArrowDown');await p.keyboard.press('ArrowDown');await p.keyboard.press('Enter');
  assert(await p.locator('#galeria-flota').isVisible());await p.keyboard.press('Escape');
  assert(await p.locator('#galeria-flota').isHidden());
  assert.equal(await p.locator('[data-menu-item]').nth(1).evaluate(e=>e===document.activeElement&&e.classList.contains('seleccionada')),true);
  for(const [width,height]of [[960,540],[1280,720],[1920,1080],[390,844]]){
   await p.setViewportSize({width,height});await p.keyboard.press('Home');
   const menu=await p.evaluate(()=>{
    const rect=s=>{const r=document.querySelector(s).getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height,b:r.bottom,r:r.right};};
    const items=[...document.querySelectorAll('[data-menu-item]')].map(e=>{const r=e.getBoundingClientRect();return{y:r.y,b:r.bottom,r:r.right};});
    return{pie:rect('.menu-pie'),operacion:rect('.menu-operacion'),contexto:rect('.menu-contexto'),items};
   });
   assert(menu.pie.h>0&&menu.pie.b<=height+1,`${width}: ajustes y pie alcanzables`);
   assert(menu.items.every(r=>r.y>=0&&r.b<menu.operacion.y&&r.r<=width),`${width}: cinco opciones completas antes de ficha de misión`);
   assert(menu.contexto.b<=menu.operacion.y+1,`${width}: descripción no invade la misión`);
   await p.keyboard.press('Enter');assert(await p.locator('#campana-vuelo-despegar').isVisible());
   if(width>650){
    const layout=await p.evaluate(()=>{
     const r=s=>{const e=document.querySelector(s),b=e.getBoundingClientRect();return{y:b.y,b:b.bottom,r:b.right,overflow:getComputedStyle(e).overflowY};};
     return{pie:r('.briefing-pie'),mapa:r('.briefing-cartografia'),ordenes:r('.briefing-ordenes'),boton:r('#campana-vuelo-despegar')};
    });
    assert(layout.mapa.b<=layout.pie.y+1&&layout.ordenes.b<=layout.pie.y+1,`${width}: mapa y órdenes no invaden las acciones`);
    assert(layout.boton.b<=height,`${width}: despegar visible sin desplazar`);
    if(height===540){await p.locator('.briefing-ordenes').focus();await p.keyboard.press('End');assert(await p.waitForFunction(()=>document.querySelector('.briefing-ordenes').scrollTop>0,null,{timeout:3000}).then(()=>true,()=>false),'órdenes desplazables con el teclado');}
   }
   for(let i=0;i<6;i++){await p.keyboard.press('Tab');assert.equal(await p.evaluate(()=>document.getElementById('contenedor-modal').contains(document.activeElement)),true);}
   await p.keyboard.press('Escape');assert(await p.locator('#contenedor-modal').isHidden());
   assert.equal(await p.getByTestId('jugar-ahora').evaluate(e=>document.activeElement===e),true);
  }
  assert.deepEqual(b.errores,[]);
 }finally{await b.cerrar();}
});
