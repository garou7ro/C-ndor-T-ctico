// Selección portable: no depende de expansión de comodines del shell de Windows.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const raiz = path.resolve(__dirname, '..');
const navegador = process.argv.includes('--browser');
const archivos = fs.readdirSync(path.join(__dirname, 'tests'))
    .filter(nombre => navegador ? /(?:-browser|campana-regresion)\.cjs$/.test(nombre) : nombre.endsWith('.test.cjs'))
    .sort().map(nombre => path.join(__dirname, 'tests', nombre));
if (!navegador) archivos.unshift(path.join(__dirname, 'verificar-repositorio.test.cjs'));
if (!archivos.length) throw new Error('No se encontraron pruebas para ejecutar.');
const resultado = spawnSync(process.execPath, ['--test', '--test-concurrency=1', ...archivos], { cwd: raiz, stdio: 'inherit', env: process.env });
if (resultado.error) throw resultado.error;
process.exitCode = resultado.status ?? 1;
