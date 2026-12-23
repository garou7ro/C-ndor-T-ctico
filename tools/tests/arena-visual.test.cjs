const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const THREE = require('../../CondorTactico/wwwroot/lib/three.min.js');
function visual() {
    const context = { window: {}, externalTHREE: THREE, performance: { now: () => 0 } };
    const source = fs.readFileSync(path.join(__dirname, '../../CondorTactico/wwwroot/js/arena3d.js'), 'utf8')
        .replace('    return {\n        iniciar,', `    window.visual = {
            roca: bioma => { THREE = externalTHREE; return crearRocaArena(bioma); },
            distanciaCamaraSegura,
            camaraFinal: (posicion, columnas, asteroides) => {
                THREE=externalTHREE;
                const vec=()=>new THREE.Vector3();
                V={fwd:vec(),up:vec(),tmp:vec(),obj:vec(),camPos:vec().copy(posicion),camUp:new THREE.Vector3(0,1,0),EJE_Y:new THREE.Vector3(0,1,0)};
                S={camera:new THREE.PerspectiveCamera(64,1,.5,9000)};
                yo={pos:vec().copy(posicion),quat:new THREE.Quaternion(),muerto:true};
                mundo={columnas,asteroides,bioma:{espacio:true}};terminado=true;opcionesArena={reducirMovimiento:true};
                actualizarCamara(1,0);return S.camera.position;
            },
            material: (tipo, parametros) => { THREE = externalTHREE; const m = { visual: { tiempo: { value: 0 }, detalle: { value: 1 }, suave: { value: 0 } } }; return { material: materialPaisaje(m,tipo,parametros), mundo: m }; },
            avanzar: (m, preferencias, calidad, dt) => { mundo=m; S={preferenciasVisuales:()=>preferencias,calidadGrafica:()=>calidad}; actualizarAtmósferaVisual(dt); }
        };
    return {\n        iniciar,`);
    vm.createContext(context); vm.runInContext(source, context);
    return context.window.visual;
}
test('arte procedural extiende el material iluminado sin sustituir geometría o alterar colisiones', () => {
    const v = visual();
    for (const tipo of ['tierra', 'agua', 'lava', 'planeta']) {
        const { material, mundo } = v.material(tipo, { color: 0x337799 });
        const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
        material.onBeforeCompile(shader);
        assert.equal(shader.uniforms.arenaTiempo, mundo.visual.tiempo);
        assert(shader.vertexShader.includes('#include <begin_vertex>'), 'posición original conservada');
        assert(shader.vertexShader.includes('vArenaMundo=(modelMatrix*arenaPos).xyz'));
        assert(shader.vertexShader.includes('arenaPos=instanceMatrix*arenaPos'), 'textura continua también en columnas y asteroides instanciados');
        assert(shader.fragmentShader.includes('#include <lights_fragment_begin>'), 'iluminación PBR original conservada');
        assert.equal(material.map, null, 'ninguna textura externa adicional');
        assert.equal(typeof material.dispose, 'function');
        material.dispose();
    }
});
test('reducir movimiento congela flujos visuales y calidad baja reduce el detalle del shader', () => {
    const v = visual(); const { mundo, material } = v.material('agua', {});
    v.avanzar(mundo, {}, 'alta', 0.05);
    assert.equal(mundo.visual.tiempo.value, 0.05);
    v.avanzar(mundo, { reducirMovimiento: true, reducirDestellos: true }, 'baja', 0.05);
    assert.equal(mundo.visual.tiempo.value, 0.05);
    assert.equal(mundo.visual.detalle.value, 0.35);
    assert.equal(mundo.visual.suave.value, 1);
    material.dispose();
});


test('rocas fracturadas por bioma permanecen dentro de la envolvente de colisión', () => {
    const v = visual(); const perfiles = [];
    for (const bioma of [1, 2, 3, 4]) {
        const geo = v.roca(bioma), a = geo.attributes.position;
        let radioMax = 0;
        for (let i = 0; i < a.count; i++) {
            const r = Math.hypot(a.getX(i), a.getZ(i));
            radioMax = Math.max(radioMax, r);
            assert(r <= 0.93501);
            assert(a.getY(i) >= -1e-6 && a.getY(i) <= 1.00001);
        }
        assert(radioMax > 0.8, 'silueta maciza, sin desaparecer dentro del collider');
        perfiles.push([...a.array].slice(0, 24).join(','));
        geo.dispose();
    }
    assert.equal(new Set(perfiles).size, 4);
});

test('cámara se acerca al avión antes de atravesar rocas y conserva distancia en vistas despejadas', () => {
    const v = visual(), origen = { x: 0, y: 10, z: 0 }, destino = { x: 0, y: 10, z: -30 };
    const roca = { x: 0, z: -18, r: 4, base: 0, tope: 20 };
    assert.equal(v.distanciaCamaraSegura(origen, destino, [roca], []), 11);
    assert.equal(v.distanciaCamaraSegura({ x: 0, y: 30, z: 0 }, { x: 0, y: 30, z: -30 }, [roca], []), 30, 'por encima de la roca');
    assert.equal(v.distanciaCamaraSegura(origen, destino, [{ ...roca, x: 20 }], []), 30, 'fuera del rayo');
    assert.equal(v.distanciaCamaraSegura(origen, destino, [], [{ x: 0, y: 10, z: -18, r: 4 }]), 11, 'asteroide orbital');
    const grande = v.distanciaCamaraSegura({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -40 }, [], [{ x: 0, y: 0, z: -100, r: 72, radioVisual: 96 }]);
    assert(Math.abs(grande - 1) < 1e-6, 'la cámara respeta la malla escalada y rotada aunque el collider de combate sea menor');
});

test('órbita del resultado conserva una cámara exterior y no cruza la columna tras el derribo', () => {
    const v=visual(), origen={x:0,y:10,z:0}, roca={x:70,z:0,r:20,base:0,tope:100};
    const camara=v.camaraFinal(origen,[roca],[]);
    assert(camara.x<48, `la órbita se contrae antes de la columna: ${camara.x}`);
    const dentro=v.camaraFinal({x:70,y:50,z:0},[roca],[]);
    assert(dentro.y>roca.tope+2, 'el encuadre del choque parte de un ancla exterior');
    assert([dentro.x,dentro.y,dentro.z].every(Number.isFinite));
});
