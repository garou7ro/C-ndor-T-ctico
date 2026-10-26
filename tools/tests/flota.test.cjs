const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const THREE = require('../../CondorTactico/wwwroot/lib/three.min.js');
const raiz = path.resolve(__dirname, '../..');
function modulo(archivo, contexto) { vm.runInContext(fs.readFileSync(path.join(raiz, 'CondorTactico/wwwroot/js/', archivo), 'utf8'), contexto); }
function preparar(asincrono = false) {
    const solicitudes = new Map();
    const biblioteca = { ...THREE, TextureLoader: class { load() { return new THREE.Texture(); } } };
    if (asincrono) biblioteca.GLTFLoader = class { load(url, listo) { solicitudes.set(url, listo); } };
    const contexto = { window: { solicitudes, THREE: biblioteca, addEventListener() {} }, THREE: biblioteca, document: { addEventListener() {} }, performance: { now: () => 0 } };
    vm.createContext(contexto); modulo('flota.js', contexto);
    const fuente = fs.readFileSync(path.join(raiz, 'CondorTactico/wwwroot/js/motor3d.js'), 'utf8').replace('    return {\n        inicializar,', `    window.auditFlota = {
        perfiles: PERFILES_VUELO, rutas: rutasModelosGLB, escalas: ESCALAS_MODELOS_GLB, calibrarMaterialesInstanciaGLB,
        preparar: () => { grupoHangar = new THREE.Group(); modoEscena = 'HANGAR'; crearModeloAeronave3D = () => new THREE.Group(); },
        prepararAsync: () => { grupoHangar = new THREE.Group(); modoEscena = 'HANGAR'; adjuntarNodosEfectosAeronave = () => {}; },
        malla: () => naveHangarMesh,
        jugador: () => ({ modelo: jugador.modeloId, color: jugador.colorSkin }),
        vista: () => ({ ...vistaHangar }), preview: () => previsualizacionHangar
    };
    return {\n        inicializar,`);
    try { vm.runInContext(fuente, contexto); } catch (e) { throw new Error("Cargar motor en prueba: " + e.message); }
    const arena = fs.readFileSync(path.join(raiz, 'CondorTactico/wwwroot/js/arena3d.js'), 'utf8').replace('    return {\n        iniciar,', '    window.auditArenaFlota = { perfiles: PERFILES, baseCompetitiva };\n    return {\n        iniciar,');
    vm.runInContext(arena, contexto);
    return contexto.window;
}
test('dieciséis identidades y diez cazas reales con GLB propios, no alias de pintura', () => {
    const w = preparar(), f = w.FlotaCondor;
    assert.equal(f.ids.length, 16); assert.equal(new Set(f.ids).size, 16);
    const reales = f.aviones.filter(a => a.real && a.caza);
    assert.equal(reales.length, 10);
    assert.equal(new Set(reales.map(a => a.modelo)).size, 10);
    assert.equal(new Set(reales.map(a => a.retrato)).size, 10);
    for (const a of reales) {
        assert.match(a.modelo, /\.glb$/); assert.match(a.retrato, /\.webp$/);
        assert.equal(w.auditFlota.rutas[a.id], a.modelo);
        assert.equal(w.auditFlota.escalas[a.id], .70);
        assert(a.pais && a.rol && a.generacion && a.rasgo);
        assert(a.id.length <= 24, 'identidad cabe íntegra en el protocolo de juego');
    }
});
test('campaña y arena reconocen toda la flota y normalizan vida sin mejoras de pago', () => {
    const w = preparar();
    for (const id of w.FlotaCondor.ids) {
        assert(w.auditFlota.perfiles[id]); assert(w.auditArenaFlota.perfiles[id]);
        const base = w.auditArenaFlota.baseCompetitiva(id), b = w.FlotaCondor.bonos[id];
        assert.equal(base.vidaMax, Math.round((100 + b[0]) * 1.6));
        assert.equal(base.escudoMax, Math.round((50 + b[1]) * 1.6));
        assert(base.perfil.max > base.perfil.crucero && base.perfil.min < base.perfil.crucero);
        assert(Number.isFinite(w.auditFlota.perfiles[id].factorVelocidad));
        assert(base.perfil.laseres >= 2 && base.perfil.laseres <= 3);
    }
});
test('calibración PBR respeta fuselaje mate, cabina y metal y solo pinta el acento', () => {
    const w = preparar(), root = new THREE.Group();
    const materiales = [
        new THREE.MeshStandardMaterial({ color: 0x343839, roughness: .87, metalness: .12 }),
        new THREE.MeshStandardMaterial({ color: 0x667788, roughness: .16, metalness: .05, transparent: true, opacity: .7 }),
        new THREE.MeshStandardMaterial({ color: 0xbbbbcc, roughness: .28, metalness: .86 }),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .5, metalness: .3 })
    ];
    materiales.forEach((m, i) => { m.name = ['Casco_Stealth', 'Canopy_Dorado', 'Metal_Tobera', 'Trim_Insignias'][i]; });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), materiales); root.add(mesh);
    w.auditFlota.calibrarMaterialesInstanciaGLB(root, 'NAVE_SU57', 0xff0055, false, false);
    assert.notEqual(mesh.material[0], materiales[0]);
    assert.equal(mesh.material[0].roughness, .87); assert.equal(mesh.material[0].metalness, .12);
    assert.equal(mesh.material[0].color.getHex(), 0x343839);
    assert.equal(mesh.material[1].roughness, .16); assert.equal(mesh.material[1].opacity, .7);
    assert.equal(mesh.material[2].metalness, .86);
    assert.equal(mesh.material[3].color.getHex(), 0xff0055);
    assert.equal(materiales[3].color.getHex(), 0xffffff, 'la caché GLB no recibe pintura de una instancia');
    mesh.geometry.dispose(); mesh.material.forEach(m => m.dispose()); materiales.forEach(m => m.dispose());
});
test('previsualizar un avión sin comprar no cambia el equipado y los controles son acotados', () => {
    const w = preparar(); w.auditFlota.preparar();
    w.Motor3D.actualizarNaveHangar3D('NAVE_F35', 0x112233);
    assert.equal(w.Motor3D.previsualizarAvionHangar('NAVE_J20', 0xff0055), true);
    assert.equal(w.auditFlota.jugador().modelo, 'NAVE_F35');
    assert.equal(w.auditFlota.jugador().color, 0x112233);
    assert.equal(w.auditFlota.preview().modeloId, 'NAVE_J20');
    for (let i = 0; i < 20; i++) { w.Motor3D.zoomHangar(100); w.Motor3D.rotarAvionHangar(100, 100); }
    assert.equal(w.auditFlota.vista().zoom, 3); assert.equal(w.auditFlota.vista().pitch, .75);
    w.Motor3D.rotarAvionHangar(NaN); w.Motor3D.zoomHangar(Infinity);
    assert(Number.isFinite(w.auditFlota.vista().yaw));
    w.Motor3D.restaurarAvionHangar();
    assert.equal(w.auditFlota.preview(), null); assert.equal(w.auditFlota.vista().zoom, 0);
    assert.equal(w.auditFlota.jugador().modelo, 'NAVE_F35');
    assert.equal(w.Motor3D.previsualizarAvionHangar('NAVE_INEXISTENTE'), false);
});

test('una carga GLB tardía de una previsualización retirada no cambia el avión visible ni el equipado', () => {
    const w = preparar(true); w.auditFlota.prepararAsync();
    w.Motor3D.actualizarNaveHangar3D('NAVE_F35', 0x112233);
    w.Motor3D.previsualizarAvionHangar('NAVE_J20', 0xffffff);
    const anterior = w.auditFlota.malla();
    w.Motor3D.previsualizarAvionHangar('NAVE_F15EX', 0xff0055);
    const actual = w.auditFlota.malla();
    const modelo = new THREE.Group(); modelo.name = 'J20_TARDIO';
    w.solicitudes.get(w.FlotaCondor.rutas.NAVE_J20)({ scene: modelo });
    assert.equal(anterior.parent, null);
    assert.equal(w.auditFlota.malla(), actual);
    assert(!actual.children.some(n => n.name === 'J20_TARDIO'));
    assert.equal(w.auditFlota.jugador().modelo, 'NAVE_F35');
    assert.equal(w.auditFlota.jugador().color, 0x112233);
    w.Motor3D.restaurarAvionHangar();
});
