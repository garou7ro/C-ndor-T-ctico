const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

function repositorio(t, archivos) {
    const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'condor-limpieza-'));
    t.after(() => {
        if (path.dirname(path.resolve(raiz)) !== path.resolve(os.tmpdir()) || !path.basename(raiz).startsWith('condor-limpieza-')) {
            throw new Error('Directorio temporal fuera de alcance');
        }
        fs.rmSync(raiz, { recursive: true, force: true });
    });
    execFileSync('git', ['init', '--quiet'], { cwd: raiz });
    for (const [archivo, contenido] of Object.entries(archivos)) {
        const destino = path.join(raiz, archivo);
        fs.mkdirSync(path.dirname(destino), { recursive: true });
        fs.writeFileSync(destino, contenido);
    }
    fs.mkdirSync(path.join(raiz, 'tools'), { recursive: true });
    fs.copyFileSync(__filename.replace('.test.cjs', '.cjs'), path.join(raiz, 'tools/verificar-repositorio.cjs'));
    execFileSync('git', ['add', '--all'], { cwd: raiz });
    return {
        raiz,
        validar: (...args) => spawnSync(process.execPath, ['tools/verificar-repositorio.cjs', ...args], { cwd: raiz, encoding: 'utf8' })
    };
}

test('acepta un recurso activo y la imagen del README', t => {
    const r = repositorio(t, {
        'CondorTactico/wwwroot/js/juego.js': "cargar('assets/modelos/avion.glb');",
        'CondorTactico/wwwroot/assets/modelos/avion.glb': 'modelo',
        'assets/renders/Flota_Showcase.png': 'imagen'
    });
    assert.equal(r.validar('--staged').status, 0);
});

test('rechaza archivos generados aunque se hayan añadido al índice', t => {
    const r = repositorio(t, { 'CondorTactico/bin/juego.dll': 'binario' });
    const resultado = r.validar('--staged');
    assert.equal(resultado.status, 1);
    assert.match(resultado.stderr, /Archivo local o generado/);
});

test('rechaza recursos sin uso y rutas rotas', t => {
    const r = repositorio(t, {
        'CondorTactico/wwwroot/js/juego.js': "cargar('assets/modelos/falta.glb');",
        'CondorTactico/wwwroot/assets/modelos/sobra.glb': 'modelo'
    });
    const resultado = r.validar('--staged');
    assert.equal(resultado.status, 1);
    assert.match(resultado.stderr, /Recurso web sin referencia/);
    assert.match(resultado.stderr, /Referencia rota/);
});

test('un arreglo sin preparar no oculta el fallo del índice', t => {
    const r = repositorio(t, {
        'CondorTactico/wwwroot/js/juego.js': '// sin modelo',
        'CondorTactico/wwwroot/assets/modelos/avion.glb': 'modelo'
    });
    fs.writeFileSync(path.join(r.raiz, 'CondorTactico/wwwroot/js/juego.js'), "cargar('assets/modelos/avion.glb');");
    assert.equal(r.validar().status, 0);
    assert.equal(r.validar('--staged').status, 1);
});

test('rechaza datos de piloto y renders regenerables', t => {
    const r = repositorio(t, { 'sesion.token': 'prueba', 'assets/renders/Avion_Render_Game.png': 'imagen' });
    const resultado = r.validar('--staged');
    assert.equal(resultado.status, 1);
    assert.match(resultado.stderr, /sesion.token/);
    assert.match(resultado.stderr, /Recurso de presentación/);
});

test('el control de subida valida el commit aunque se arregle el árbol local', t => {
    const r = repositorio(t, { 'assets/renders/sobra.png': 'imagen' });
    execFileSync('git', ['-c', 'user.name=Prueba', '-c', 'user.email=prueba@example.invalid', 'commit', '-qm', 'fixture'], { cwd: r.raiz });
    const sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: r.raiz, encoding: 'utf8' }).trim();
    fs.unlinkSync(path.join(r.raiz, 'assets/renders/sobra.png'));
    assert.equal(r.validar().status, 0);
    assert.equal(r.validar('--ref', sha).status, 1);
});
