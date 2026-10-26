// Valida el árbol de trabajo o el índice completo que se va a confirmar.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.resolve(__dirname, '..');
const staged = process.argv.includes('--staged');
const indiceRef = process.argv.indexOf('--ref');
const ref = indiceRef < 0 ? null : process.argv[indiceRef + 1];
if (indiceRef >= 0 && (!ref || !/^[a-f0-9]{40,64}$/i.test(ref))) throw new Error('Se necesita un SHA de commit completo para --ref.');
function git(args, encoding = 'utf8') {
    return execFileSync('git', args, { cwd: raiz, encoding, maxBuffer: 32 * 1024 * 1024 });
}
const leer = staged || ref
    ? archivo => git(['show', `${ref || ''}:${archivo}`], null)
    : archivo => fs.readFileSync(path.join(raiz, archivo));
const archivos = [...new Set(git(ref ? ['ls-tree', '-rz', '--name-only', ref] : ['ls-files', '-z', ...(staged ? [] : ['--cached', '--others', '--exclude-standard'])])
    .split('\0').filter(Boolean))]
    .filter(archivo => staged || ref || fs.existsSync(path.join(raiz, archivo)));
const errores = [];
const prohibidos = /(^|\/)(bin|obj|node_modules|__pycache__|\.vs|TestResults|publicacion|publish|artifacts)(\/|$)|\.(zip|7z|bak|tmp|temp|log|pyc|pyo|blend[12]|db|db-shm|db-wal|sqlite|sqlite3|exe|dll|pdb)$/i;
for (const archivo of archivos) {
    if (prohibidos.test(archivo) || /(^|\/)\.env(?:\..+)?$/.test(archivo) && !archivo.endsWith('.env.example') ||
        archivo === '.codex/config.toml' || archivo.startsWith('.codex/config.toml.') || archivo.endsWith('/sesion.token') || archivo === 'sesion.token') {
        errores.push(`Archivo local o generado: ${archivo}`);
    }
    if (archivo.startsWith('assets/') && archivo !== 'assets/renders/Flota_Showcase.png') {
        errores.push(`Recurso de presentación sin uso aprobado: ${archivo}`);
    }
    if (leer(archivo).length > 10 * 1024 * 1024) errores.push(`Archivo de más de 10 MiB: ${archivo}`);
}
const fuentesWeb = archivos.filter(archivo => /^CondorTactico\/wwwroot\/.*\.(js|css|html)$/.test(archivo));
const textoWeb = fuentesWeb.map(archivo => leer(archivo).toString('utf8')).join('\n');
const recursos = archivos.filter(archivo => /^CondorTactico\/wwwroot\/(assets|fonts|lib)\//.test(archivo));
for (const archivo of recursos) {
    if (!textoWeb.includes(path.posix.basename(archivo))) errores.push(`Recurso web sin referencia: ${archivo}`);
}
// Las rutas literales deben existir también en el árbol que se valida.
for (const coincidencia of textoWeb.matchAll(/assets\/(?:modelos|texturas)\/[A-Za-z0-9_.\/-]+/g)) {
    if (!archivos.includes(`CondorTactico/wwwroot/${coincidencia[0]}`)) errores.push(`Referencia rota: ${coincidencia[0]}`);
}
if (errores.length) {
    console.error([...new Set(errores)].join('\n'));
    process.exitCode = 1;
} else {
    console.log(`Repositorio limpio: ${archivos.length} archivos, ${recursos.length} recursos web referenciados (${ref ? 'commit ' + ref.slice(0, 8) : staged ? 'índice' : 'árbol de trabajo'}).`);
}
