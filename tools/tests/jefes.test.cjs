const { test } = require('node:test');
const assert = require('node:assert/strict');
const J = require('../../CondorTactico/wwwroot/js/jefes.js');
function tick(e, segundos, info = {}) {
    const eventos = [];
    for (let t = 0; t < segundos - 1e-9; t += 1 / 120) eventos.push(...J.avanzar(e, 1 / 120, { activo: true, vida: 1000, vidaMax: 1000, xJugador: 0, zJugador: 2, ...info }));
    return eventos;
}
test('diez encuentros originales, tres familias y secuencias diferenciadas', () => {
    assert.equal(J.encuentros.length, 10);
    assert.equal(new Set(J.encuentros.map(e => e.nombre)).size, 10);
    assert.equal(new Set(J.encuentros.map(e => e.familia)).size, 3);
    assert.equal(new Set(J.encuentros.map(e => JSON.stringify([e.patrones, e.ritmo, e.variante]))).size, 10);
    assert(J.encuentros[9].vida < 2500, 'la dificultad final no depende de la antigua inflación a3500HP');
});
test('no dispara al entrar ni durante el preaviso: se avisa antes de cada activación', () => {
    for (let nivel = 1; nivel <= 10; nivel++) {
        const e = J.crear(nivel); let anuncio = null, tiempo = 0;
        for (let i = 0; i < 120 * 35; i++) {
            tiempo += 1 / 120;
            for (const ev of J.avanzar(e, 1 / 120, { activo: true, vida: 1000, vidaMax: 1000, xJugador: 3, zJugador: 2 })) {
                if (ev.tipo === 'anunciar') anuncio = { tiempo, duracion: ev.plan.anticipacion };
                if (ev.tipo === 'activar') { assert(anuncio); assert(tiempo - anuncio.tiempo >= anuncio.duracion - .02); }
                if (ev.tipo === 'salva') assert.equal(e.etapa, 'amenaza');
            }
        }
    }
});
test('bombardeos dejan dos corredores libres, minas dejan rutas y el barrido puede esquivarse', () => {
    for (let n = 1; n <= 10; n++) {
        const e = J.crear(n);
        const anuncios = tick(e, 80).filter(ev => ev.tipo === 'anunciar');
        for (const { plan } of anuncios) {
            assert.equal(plan.refugios.length, 2);
            assert.equal(plan.carriles.length, 3);
            assert(plan.refugios.every(x => !plan.carriles.includes(x)));
            assert(plan.anticipacion >= 1.25);
            assert(plan.minas.every(m => Math.abs(m.x) + m.radio < 13.5));
            assert(22 / plan.duracion < 16.8 || plan.tipo !== 'barrido', 'incluso el Titán puede salir del barrido');
        }
    }
});
test('la puntería se fija en el aviso y no persigue al jugador durante la ejecución', () => {
    const e = J.crear(1); tick(e, 1, { xJugador: -7 });
    assert.equal(e.plan.xFijada, -7);
    tick(e, 1.2, { xJugador: 11 });
    assert.equal(e.plan.xFijada, -7);
});
test('cada ataque concede contraataque y el módulo débil responde a esa ventana', () => {
    for (let n = 1; n <= 10; n++) {
        const e = J.crear(n); const f = J.familias[J.encuentro(n).familia];
        assert.equal(J.multiplicadorImpacto(e, { x: -f.debilX }, { x: 0 }), .65);
        const eventos = tick(e, 7);
        assert(eventos.some(ev => ev.tipo === 'exponer'));
        e.etapa = 'contraataque';
        assert.equal(J.multiplicadorImpacto(e, { x: -f.debilX }, { x: 0 }), 1.9);
        assert.equal(J.multiplicadorImpacto(e, { x: 10 }, { x: 0 }), .65);
    }
});
test('los cambios de fase y EMP cancelan el ataque en lugar de sorprender al piloto', () => {
    const e = J.crear(4); tick(e, 2.8);
    const fase = tick(e, .02, { vida: 300 });
    assert(fase.some(ev => ev.tipo === 'fase' && ev.fase === 3));
    assert.equal(e.etapa, 'transicion');
    assert.equal(e.plan, null);
    const emp = tick(e, .1, { vida: 300, emp: true });
    assert.equal(emp.filter(ev => ev.tipo === 'cancelar').length, 1);
    assert.equal(e.etapa, 'contraataque');
    const restante = e.restante;
    tick(e, 1, { vida: 300, emp: true });
    assert.equal(e.restante, restante);
});
test('pausa y entrada sin actividad no consumen el preaviso; reanudar no acumula tiempo', () => {
    const e = J.crear(2); tick(e, 1);
    const antes = JSON.stringify(e);
    tick(e, 100, { activo: false });
    assert.equal(JSON.stringify(e), antes);
    tick(e, .1);
    assert.equal(e.etapa, 'anticipacion');
});
test('el estado se serializa y el invitado puede dibujar la misma amenaza sin simularla', () => {
    const e = J.crear(9); tick(e, 1);
    const clon = JSON.parse(JSON.stringify(e));
    assert.deepEqual(J.debilidad(clon), J.debilidad(e));
    assert.equal(J.mensaje(clon), J.mensaje(e));
    assert.equal(J.posicionBarrido(clon), J.posicionBarrido(e));
    assert(JSON.stringify(clon).length < 900);
});
test('los eventos son independientes de la frecuencia de renderizado y conservan los ciclos', () => {
    const simular = hz => { const e = J.crear(7), eventos=[]; for(let i=0;i<hz*30;i++) eventos.push(...J.avanzar(e,1/hz,{activo:true,vida:1000,vidaMax:1000,xJugador:2,zJugador:0}).map(v=>v.tipo));return {ciclo:e.ciclo,fase:e.fase,eventos}; };
    assert.deepEqual(simular(30),simular(60));
    assert.deepEqual(simular(60),simular(144));
});
