const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
function entrada(pad = null) {
    const context = { window: {}, navigator: { getGamepads: () => pad ? [pad] : [] } };
    vm.createContext(context);
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../../CondorTactico/wwwroot/js/entrada.js'), 'utf8'), context);
    return context.window.EntradaJuego;
}
test('reasignar disparo sustituye la tecla original y conserva lecturas continuas legacy', () => {
    const e = entrada(); e.configurar({ mapaTeclas: { disparar: ['KeyZ'] } });
    e.teclado('Space', true); assert.equal(e.accion('disparar'), false);
    assert.equal(e.teclado('KeyZ', true).includes('disparar'), true);
    assert.equal(e.accion('disparar'), true);
    assert.equal(e.teclasCompatibles().Space, true);
    assert.equal(e.teclado('KeyZ', true).length, 0, 'autorepetición no genera flancos');
    e.teclado('KeyZ', false); assert.equal(e.accion('disparar'), false);
});
test('mando respeta botones reasignados y zona muerta/sensibilidad', () => {
    const pad = { connected: true, axes: [0.1, 0.6], buttons: Array.from({ length: 16 }, () => ({ pressed: false })) };
    const e = entrada(pad); e.configurar({ mapaMando: { disparar: [3] }, zonaMuerta: 0.2, sensibilidadMando: 2 });
    pad.buttons[0].pressed = true; assert.equal(e.accion('disparar'), false);
    pad.buttons[3].pressed = true; assert.equal(e.accion('disparar'), true);
    assert.equal(e.eje('horizontal'), 0);
    assert(Math.abs(e.eje('vertical') - 1) < 1e-9);
});
test('perfil arena no dispara el poder al pulsar alabeo y el remap explícito funciona en ambos perfiles', () => {
    const e = entrada(); e.modo('arena'); e.teclado('KeyQ', true);
    assert.equal(e.accion('poder'), false); assert.equal(e.accion('alabeoIzq'), true);
    e.configurar({ mapaTeclas: { poder: ['KeyT'] } });
    for (const perfil of ['arena', 'clasico']) {
        e.modo(perfil); e.teclado('KeyQ', true); assert.equal(e.accion('poder'), false);
        e.teclado('KeyT', true); assert.equal(e.accion('poder'), true);
    }
});
test('normaliza preferencias corruptas y limpiar evita acciones atascadas', () => {
    const e = entrada(); const c = e.configurar({ zonaMuerta: 9, sensibilidadRaton: 'invalid', escalaHUD: -10, mapaTeclas: { disparar: ['invalid-code'] } });
    assert.equal(c.zonaMuerta, 0.5); assert.equal(c.sensibilidadRaton, 1); assert.equal(c.escalaHUD, 100);
    e.teclado('Space', true); e.limpiar(); assert.equal(e.accion('disparar'), false);
    e.configurar({ sensibilidadRaton: 2 }); assert(Math.abs(e.raton(0.525, 0).x - 1) < 1e-9);
});
test('la lectura de controles por fotograma comparte una configuración inmutable', () => {
    const e = entrada();
    e.configurar({mapaTeclas:{disparar:['KeyJ']},sensibilidadMando:1.6});
    const lectura = e.lectura();
    assert.equal(e.lectura(),lectura); assert(Object.isFrozen(lectura));
    assert(Object.isFrozen(lectura.mapaTeclas)); assert(Object.isFrozen(lectura.mapaTeclas.disparar));
    assert.throws(()=>lectura.mapaTeclas.disparar.push('KeyK'));
    const copia=e.configuracion();copia.mapaTeclas.disparar.push('KeyK');
    assert.deepEqual(Array.from(e.lectura().mapaTeclas.disparar),['KeyJ']);
    e.configurar({...copia,reducirMovimiento:true});assert.notEqual(e.lectura(),lectura);
});
