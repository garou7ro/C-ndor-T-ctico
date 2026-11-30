const {test}=require('node:test'),assert=require('node:assert/strict');
const M=require('../../CondorTactico/wwwroot/js/campana-vuelo.js');
test('operación exige salida, tres enlaces en sectores distintos y regreso seguro',()=>{
    const e=M.crear();assert.equal(e.fase,'salida');
    M.avanzar(e,1,{objetivoMuerto:true});assert.equal(e.oleada,0,'no puede saltarse la navegación');
    for(let i=0;i<3;i++){
        assert.deepEqual(M.baliza(e),M.definicion.rutas[i]);
        M.avanzar(e,1,{distanciaBaliza:170});assert.equal(e.oleada,i+1);assert.equal(e.fase,'intercepcion');
        M.avanzar(e,40,{objetivoMuerto:false});assert.equal(e.final,false);
        M.avanzar(e,1,{objetivoMuerto:true});assert.equal(e.interceptados,i+1);
    }
    assert.equal(e.fase,'regreso');assert.equal(e.victoria,false);
    M.avanzar(e,1,{distanciaBaliza:181});assert.equal(e.final,false);
    M.avanzar(e,1,{distanciaBaliza:180});assert.equal(e.victoria,true);
    const informe=M.informe(e,.5);assert.equal(informe.estrellas,3);assert.equal(informe.interceptados,3);
    const anterior=JSON.stringify(e);M.avanzar(e,300,{muerto:true});assert.equal(JSON.stringify(e),anterior);
});
test('escape, pérdida del avión y agotamiento son derrotas; pausa no consume tiempo ni eventos',()=>{
    const pausa=M.crear(),base=JSON.stringify(pausa);M.avanzar(pausa,100,{pausa:true,muerto:true,distanciaBaliza:0});assert.equal(JSON.stringify(pausa),base);
    for(const dt of [0,-1,NaN,Infinity])M.avanzar(pausa,dt);assert.equal(JSON.stringify(pausa),base);
    const escape=M.crear();M.avanzar(escape,.1,{distanciaBaliza:0});M.avanzar(escape,110);assert.equal(escape.motivo,'ENLACE_ESCAPO');
    const muerte=M.crear();M.avanzar(muerte,.1,{muerto:true,distanciaBaliza:0});assert.equal(muerte.motivo,'AVION_DERRIBADO');
    const largo=M.crear();for(let i=0;i<480*60;i++)M.avanzar(largo,1/60);assert.equal(largo.motivo,'TIEMPO_AGOTADO');assert.equal(M.informe(largo).estrellas,0);
});
test('las tres rutas son continuas y están dentro del sector de vuelo; velocidades coherentes',()=>{
    for(let oleada=1;oleada<=3;oleada++)for(let t=0;t<110;t+=.5){
        const p=M.rutaBlanco(oleada,t),q=M.rutaBlanco(oleada,t+1e-4);
        assert(Math.hypot(p.x,p.z)<1000);assert(p.y>600&&p.y<800);
        for(const [punto,vel]of [['x','vx'],['y','vy'],['z','vz']])assert(Math.abs((q[punto]-p[punto])/1e-4-p[vel])<.002);
    }
});
test('misión equivalente a 30, 60 y 144 pasos por segundo y estrellas con condiciones independientes',()=>{
    for(const fps of [30,60,144]){
        const e=M.crear();for(let i=0;i<60*fps;i++)M.avanzar(e,1/fps);assert(Math.abs(e.restante-360)<1e-7);
        e.victoria=true;e.segundos=301;assert.equal(M.informe(e,.49).estrellas,1);assert.equal(M.informe(e,.5).estrellas,2);
    }
});
