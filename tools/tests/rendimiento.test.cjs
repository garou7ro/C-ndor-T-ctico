const { test } = require('node:test');
const assert = require('node:assert/strict');
const { crear } = require('../../CondorTactico/wwwroot/js/rendimiento.js');

test('tiempos y percentiles usan intervalos reales, incluidos tirones de más de 250 ms', () => {
    const m=crear(); m.fotograma(900,500,1000);
    [10,10,20,20,400].forEach((ms,i)=>m.fotograma(ms,2,2000+i*500,7,120));
    const r=m.informe();
    assert.equal(r.omitidos,1);assert.equal(r.fps,10.87);assert.equal(r.fotograma.mediaMs,92);
    assert.equal(r.fotograma.p50Ms,20);assert.equal(r.fotograma.p95Ms,400);assert.equal(r.fotograma.p99Ms,400);
    assert.equal(r.trabajoCPU.mediaMs,2);assert.equal(r.fotogramasSobre50Ms,1);assert.equal(r.llamadas,7);
});
test('la ventana circular acota memoria y elimina los valores antiguos de los percentiles',()=>{
    const m=crear(60);m.fotograma(10,1,0);
    for(let i=0;i<60;i++)m.fotograma(100,5,i*100);
    for(let i=0;i<60;i++)m.fotograma(10,1,10000+i*10);
    assert.equal(m.informe().fotograma.maxMs,10);assert.equal(m.informe().fps,100);
    assert.equal(m.informe().fotograma.muestras,60);assert.equal(m.informe().totalFotogramas,120);
});
test('la entrada solo se registra tras un paso simulado y su siguiente envío a render',()=>{
    const m=crear();m.fotograma(10,1,0);m.entrada(100);
    m.fotograma(10,1,105);assert.equal(m.informe().entradaARender.muestras,0);
    m.simular();m.fotograma(10,1,116);assert.equal(m.informe().entradaARender.p50Ms,16);
    m.entrada(200);m.interrumpir();m.fotograma(10000,10,10200);
    assert.equal(m.informe().fotograma.maxMs,10);assert.equal(m.informe().entradasDescartadas,1);
    assert.equal(m.informe().entradaARender.muestras,1);
});
test('entradas acumuladas o caducadas no contaminan la medición al reanudar',()=>{
    const m=crear();m.fotograma(10,1,0);
    for(let i=0;i<1000;i++)m.entrada(i);
    assert.equal(m.informe().entradasPendientes,64);
    m.fotograma(10,1,1800);
    assert.equal(m.informe().entradasPendientes,0);assert.equal(m.informe().entradaARender.muestras,0);
    assert.equal(m.informe().entradasDescartadas,1000);
    m.entrada(2000);m.simular();m.fotograma(900,1,2900);
    assert.equal(m.informe().entradaARender.maxMs,900,'una respuesta lenta real no se recorta');
    m.reiniciar();assert.equal(m.informe().fps,null);assert.equal(m.informe().totalFotogramas,0);
});
test('rechaza valores no finitos y limita el tamaño de la ventana',()=>{
    const m=crear(Infinity);m.fotograma(1,1,0);m.fotograma(Infinity,1,1);m.fotograma(10,NaN,1);m.entrada(NaN);
    assert.equal(m.informe().capacidad,1800);assert.equal(m.informe().totalFotogramas,0);
    assert.equal(crear(50000).informe().capacidad,3600);
});
