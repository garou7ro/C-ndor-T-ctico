const test=require('node:test'),assert=require('node:assert/strict'),{abrirBanco}=require('../medir-rendimiento.cjs');
test('inicio: elección explícita, nombre aleatorio, invitado sin formulario y tutorial opcional',{timeout:120000},async()=>{
 const b=await abrirBanco({ancho:1024,alto:640,estadoInicial:{config:{calidadGrafica:'media',volumenEfectos:0,volumenMusica:0}}});try{const p=b.page;await p.waitForSelector('#inicio-invitado',{state:'visible'});
  assert.equal(await p.locator('#hud-combate').isVisible(),false);const nombre=await p.locator('#inicio-nombre').textContent();assert.match(nombre,/^CÓNDOR-[A-F0-9]{8}$/);assert.equal(await p.locator('#bienvenida-nombre').count(),0);
  await p.locator('#inicio-acceso').click();assert(await p.getByRole('heading',{name:'Iniciar sesión',exact:true}).isVisible());assert(await p.locator('#cta-enviar').isDisabled());assert((await p.locator('#modal-cuerpo').textContent()).includes('aplicación de Windows'));
  await p.locator('#cta-invitado').click();await p.waitForSelector('#btn-omitir-tutorial',{state:'visible'});await p.locator('#btn-omitir-tutorial').click();assert.equal(await p.locator('#ui-nombre-piloto').textContent(),nombre);assert.equal(await p.locator('#menu-cuenta').textContent(),'Iniciar sesión');
  await p.reload();await p.waitForFunction(()=>document.getElementById('pantalla-carga').classList.contains('oculta'));assert.equal(await p.locator('#hud-combate').isVisible(),false);assert.equal(await p.locator('#ui-nombre-piloto').textContent(),nombre);assert.deepEqual(b.errores,[]);
 }finally{await b.cerrar();}
});
