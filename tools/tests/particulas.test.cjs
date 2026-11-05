const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../../CondorTactico/wwwroot/lib/three.min.js');
const Particulas = require('../../CondorTactico/wwwroot/js/particulas.js');
const emitir = (p, humo = false, vida = 1, x = 0, z = -10) => p.emitir(humo, x, 0, z, 0, 0, 0, vida, 1, 2, 0x2488cc, .8, 0, 0);

test('seiscientas partículas saturadas usan dos mallas instanciadas y capacidad fija', () => {
    const p = Particulas.crear(T), [chispa, humo] = p.grupo.children;
    for (let i = 0; i < 1000; i++) { emitir(p, false, 1, i); emitir(p, true, 1, i); }
    p.actualizar(.1, 0);
    assert.deepEqual(p.metricas(), { chispas: 420, humo: 180, capacidadChispas: 420, capacidadHumo: 180, lotesActivos: 2, emitidas: 2000, reemplazadas: 1400, destruido: false });
    assert.equal(p.grupo.children.length, 2);
    for (const [mesh, cantidad] of [[chispa, 420], [humo, 180]]) {
        assert(mesh.geometry.isInstancedBufferGeometry);
        assert.equal(mesh.geometry.attributes.position.count, 4);
        assert.equal(mesh.geometry.index.count, 6);
        assert.equal(mesh.geometry.instanceCount, cantidad);
        assert.equal(mesh.geometry.attributes.aCentro.count, cantidad);
        assert.equal(mesh.frustumCulled, false);
        assert(mesh.material.isShaderMaterial); assert.equal(mesh.material.depthWrite, false);
        for (const a of ['aCentro', 'aForma', 'aColor']) assert([...mesh.geometry.attributes[a].array].every(Number.isFinite));
    }
    assert.equal(chispa.material.blending, T.AdditiveBlending); assert.equal(humo.material.blending, T.NormalBlending);
    p.destruir();
});

test('advección, gravedad, tamaño y desaparición conservan la respuesta de las partículas', () => {
    const p = Particulas.crear(T, { cantidadChispas: 1, cantidadHumo: 1 });
    for (const humo of [false, true]) p.emitir(humo, 1, 2, -10, 10, 5, 4, 1, 2, 4, 0xff0000, .8, 2, 4);
    p.actualizar(.1, 3);
    const a = Math.exp(-.2), [chispa, humo] = p.grupo.children;
    const centro = mesh => mesh.geometry.attributes.aCentro.array;
    assert(Math.abs(centro(chispa)[0] - (1 + 10 * a * .1)) < 1e-5);
    assert(Math.abs(centro(chispa)[1] - (2 + (5 * a - .4) * .1)) < 1e-5);
    assert(Math.abs(centro(humo)[2] - centro(chispa)[2] - 1.65) < 1e-5);
    assert(Math.abs(chispa.geometry.attributes.aForma.array[0] - 2.2) < 1e-5);
    assert(Math.abs(chispa.geometry.attributes.aForma.array[2] - .8 * .99) < 1e-5);
    assert(Math.abs(humo.geometry.attributes.aForma.array[2] - .8 * .6 * .9) < 1e-5);
    assert.deepEqual([...chispa.geometry.attributes.aColor.array], [1, 0, 0]);
    p.actualizar(1, 0);
    assert.equal(p.metricas().lotesActivos, 0);
    assert.equal(chispa.geometry.instanceCount, 0); assert.equal(humo.geometry.instanceCount, 0);
    p.destruir();
});

test('el humo se ordena de atrás hacia delante al cambiar de dirección de cámara', () => {
    const camara = new T.PerspectiveCamera(60, 1, .1, 100);
    const p = Particulas.crear(T, { cantidadChispas: 0, cantidadHumo: 3, camara });
    emitir(p, true, 4, 0, -4); emitir(p, true, 4, 0, -20); emitir(p, true, 4, 0, -10);
    p.actualizar(.1, 0);
    const centro = p.grupo.children[1].geometry.attributes.aCentro.array;
    assert.deepEqual([centro[2], centro[5], centro[8]], [-20, -10, -4]);
    camara.lookAt(0, 0, 1); p.actualizar(.1, 0);
    assert.deepEqual([centro[2], centro[5], centro[8]], [-4, -10, -20]);
    p.destruir();
});

test('reutiliza buffers tras expiraciones y reinicios sin mallas o materiales adicionales', () => {
    const p = Particulas.crear(T, { cantidadChispas: 4, cantidadHumo: 3 });
    const mallas = [...p.grupo.children], buffers = mallas.map(m => m.geometry.attributes.aCentro.array);
    for (let vuelta = 0; vuelta < 100; vuelta++) {
        for (let i = 0; i < 15; i++) emitir(p, i % 2 === 0, .05);
        p.actualizar(.1, 0); emitir(p, false, 1); p.vaciar();
        assert.equal(p.metricas().chispas + p.metricas().humo, 0);
        assert.deepEqual(p.grupo.children, mallas);
        mallas.forEach((m, i) => assert.equal(m.geometry.attributes.aCentro.array, buffers[i]));
    }
    emitir(p); assert.equal(p.metricas().chispas, 1);
    assert.equal(mallas[0].geometry.instanceCount, 1, 'la emisión inicial ya configura las instancias antes del primer update');
    p.destruir();
});

test('entradas no finitas no contaminan los buffers y destruir respeta las texturas ajenas', () => {
    const textura = new T.Texture(), p = Particulas.crear(T, { texturaChispa: textura, texturaHumo: textura });
    let mapasLiberados = 0, recursosLiberados = 0;
    textura.addEventListener('dispose', () => mapasLiberados++);
    p.grupo.children.forEach(m => { m.geometry.addEventListener('dispose', () => recursosLiberados++); m.material.addEventListener('dispose', () => recursosLiberados++); assert.equal(m.material.uniforms.uMapa.value, textura); });
    assert.equal(p.emitir(false, NaN, 0, 0, 0, 0, 0, 1, 1, 2, 0xffffff), false);
    assert.equal(p.emitir(false, 0, 0, 0, Infinity, 0, 0, 1, 1, 2, 0xffffff), false);
    assert.equal(emitir(p, false, -1), false);
    emitir(p); p.actualizar(NaN, 0); p.actualizar(-10, 0);
    assert.equal(p.metricas().chispas, 1);
    p.actualizar(1000, Infinity); assert.equal(p.metricas().chispas, 0);
    p.destruir(); p.destruir();
    assert.equal(recursosLiberados, 4); assert.equal(mapasLiberados, 0);
    assert.equal(emitir(p), false); assert.equal(p.metricas().destruido, true);
    textura.dispose();
});
