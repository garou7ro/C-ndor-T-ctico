const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const raiz = path.resolve(__dirname, '../../CondorTactico/wwwroot');
function leerGLB(ruta) {
    const bytes = fs.readFileSync(ruta);
    assert.equal(bytes.readUInt32LE(0), 0x46546c67, 'cabecera GLB');
    assert.equal(bytes.readUInt32LE(4), 2, 'glTF 2');
    assert.equal(bytes.readUInt32LE(8), bytes.length, 'tamaño declarado íntegro');
    const longitud = bytes.readUInt32LE(12);
    assert.equal(bytes.readUInt32LE(16), 0x4e4f534a, 'chunk JSON');
    const gltf = JSON.parse(bytes.subarray(20, 20 + longitud).toString('utf8'));
    const inicio = 20 + longitud;
    assert.equal(bytes.readUInt32LE(inicio + 4), 0x004e4942, 'chunk binario');
    const bin = bytes.subarray(inicio + 8, inicio + 8 + bytes.readUInt32LE(inicio));
    assert.equal(gltf.asset.version, '2.0');
    return { bytes, gltf, bin };
}
function valoresAccessor(gltf, bin, indice) {
    const a = gltf.accessors[indice], v = gltf.bufferViews[a.bufferView];
    assert(!a.sparse, 'atributos completos para validación reproducible');
    assert.equal(v.buffer, 0, 'buffer embebido');
    const dimensiones = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    const tamanos = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 };
    const paso = v.byteStride || dimensiones * tamanos[a.componentType];
    const offset = (v.byteOffset || 0) + (a.byteOffset || 0);
    const read = { 5121: 'readUInt8', 5123: 'readUInt16LE', 5125: 'readUInt32LE', 5126: 'readFloatLE' }[a.componentType];
    assert(read && dimensiones && Number.isInteger(a.count));
    assert(offset + (a.count - 1) * paso + dimensiones * tamanos[a.componentType] <= bin.length);
    const valores = [];
    for (let i = 0; i < a.count; i++) {
        const fila = [];
        for (let j = 0; j < dimensiones; j++) fila.push(bin[read](offset + paso * i + j * tamanos[a.componentType]));
        valores.push(fila);
    }
    return valores;
}

test('diez cazas reales: GLB originales diferenciados, PBR embebido y geometría válida con presupuesto acotado', () => {
    const contexto = { window: {} }; vm.createContext(contexto);
    vm.runInContext(fs.readFileSync(path.join(raiz, 'js/flota.js'), 'utf8'), contexto);
    const aviones = contexto.window.FlotaCondor.aviones.filter(a => a.real && a.caza);
    assert.equal(aviones.length, 10);
    const hashes = new Set();
    for (const avion of aviones) {
        assert(fs.existsSync(path.join(raiz, avion.retrato)), `${avion.id}: retrato original incluido`);
        const { bytes, gltf, bin } = leerGLB(path.join(raiz, avion.modelo));
        assert(bytes.length < 5 * 1024 * 1024, `${avion.id}: GLB menor de 5 MiB`);
        assert(gltf.buffers.every(b => !b.uri), `${avion.id}: sin buffers externos`);
        assert(gltf.images.length >= 3 && gltf.images.every(i => i.bufferView !== undefined && !i.uri), `${avion.id}: color, normal y ORM embebidos`);
        let pixeles = 0;
        for (const imagen of gltf.images) {
            const vista = gltf.bufferViews[imagen.bufferView];
            const datos = bin.subarray(vista.byteOffset || 0, (vista.byteOffset || 0) + vista.byteLength);
            if (imagen.mimeType === 'image/png') {
                assert.equal(datos.readUInt32BE(0), 0x89504e47, `${avion.id}: textura PNG íntegra`);
                const ancho = datos.readUInt32BE(16), alto = datos.readUInt32BE(20);
                assert(ancho > 0 && alto > 0 && ancho <= 1024 && alto <= 1024, `${avion.id}: texturas hasta 1024 px`);
                pixeles += ancho * alto;
            }
        }
        assert(pixeles <= 3 * 1024 * 1024, `${avion.id}: presupuesto de píxeles de texturas`);
        assert(gltf.materials.length <= 10, `${avion.id}: máximo diez materiales`);
        const casco = gltf.materials.find(m => m.name.startsWith('Casco_'));
        assert(casco?.pbrMetallicRoughness?.baseColorTexture, `${avion.id}: albedo propio`);
        assert(casco.pbrMetallicRoughness.metallicRoughnessTexture, `${avion.id}: rugosidad y metal empaquetados`);
        assert(casco.normalTexture, `${avion.id}: normales de detalle`);
        assert(gltf.materials.some(m => m.name.startsWith('Canopy_')), `${avion.id}: material de cabina diferenciado`);
        assert(gltf.materials.some(m => m.name.startsWith('Trim_')), `${avion.id}: acentos de pintura diferenciados`);
        const hash = crypto.createHash('sha256'), min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
        let triangulos = 0, primitivas = 0;
        const rayosMorro = [-3.35, -3.5, -3.65].map(z => ({ x: .02, z, impactos: [] }));
        for (const mesh of gltf.meshes) for (const p of mesh.primitives) {
            primitivas++;
            assert(p.mode === undefined || p.mode === 4, `${avion.id}: triángulos`);
            const pos = valoresAccessor(gltf, bin, p.attributes.POSITION);
            const normal = valoresAccessor(gltf, bin, p.attributes.NORMAL);
            assert.equal(normal.length, pos.length, `${avion.id}: una normal por vértice`);
            pos.forEach(v => v.forEach((n, i) => { assert(Number.isFinite(n)); min[i] = Math.min(min[i], n); max[i] = Math.max(max[i], n); }));
            normal.forEach(v => { assert(v.every(Number.isFinite)); assert(Math.abs(Math.hypot(...v) - 1) < .02, `${avion.id}: normales unitarias`); });
            if (p.attributes.TEXCOORD_0 !== undefined) {
                const uv = valoresAccessor(gltf, bin, p.attributes.TEXCOORD_0);
                assert.equal(uv.length, pos.length); assert(uv.every(v => v.every(Number.isFinite)));
            }
            hash.update(JSON.stringify(pos));
            const indices = valoresAccessor(gltf, bin, p.indices).flat();
            assert.equal(indices.length % 3, 0);
            assert(indices.every(i => Number.isInteger(i) && i >= 0 && i < pos.length), `${avion.id}: índices dentro de la malla`);
            // Un rayo vertical debe encontrar una sola superficie superior en
            // el morro. Dos cascos casi coincidentes producen franjas en WebGL.
            for (let i = 0; i < indices.length; i += 3) {
                const [a,b,c] = indices.slice(i,i+3).map(indice => pos[indice]);
                const ny = (b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]);
                if (ny <= 1e-10) continue;
                const den = (b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2]);
                if (Math.abs(den) < 1e-10) continue;
                for (const r of rayosMorro) {
                    const u = ((b[2]-c[2])*(r.x-c[0])+(c[0]-b[0])*(r.z-c[2]))/den;
                    const v = ((c[2]-a[2])*(r.x-c[0])+(a[0]-c[0])*(r.z-c[2]))/den;
                    if (u >= -1e-7 && v >= -1e-7 && u+v <= 1+1e-7) r.impactos.push(u*a[1]+v*b[1]+(1-u-v)*c[1]);
                }
            }
            triangulos += indices.length / 3;
        }
        for (const r of rayosMorro) {
            const alturas = r.impactos.filter((n,i,ys) => ys.findIndex(y => Math.abs(y-n)<1e-6)===i);
            assert.equal(alturas.length,1,`${avion.id}: morro con una sola superficie superior en z=${r.z}: ${alturas}`);
        }
        assert(primitivas <= 10, `${avion.id}: máximo diez llamadas de dibujo base`);
        assert(triangulos > 1000 && triangulos <= 15000, `${avion.id}: triángulos ${triangulos} dentro del presupuesto`);
        assert(max[2] - min[2] >= 7 && max[2] - min[2] <= 10, `${avion.id}: longitud normalizada próxima a ocho unidades`);
        assert(max[0] - min[0] > 2 && max[0] - min[0] < 9, `${avion.id}: envergadura coherente`);
        assert(max[1] - min[1] > .3 && max[1] - min[1] < 4, `${avion.id}: altura coherente con eje Y vertical`);
        const identidad = hash.digest('hex'); assert(!hashes.has(identidad), `${avion.id}: geometría propia, no solo otra pintura`); hashes.add(identidad);
    }
});
