const test=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const THREE=require('../../CondorTactico/wwwroot/lib/three.min.js');
const arsenal=require('../../CondorTactico/wwwroot/js/arsenal.js');

const IDS=['NAVE_CONDOR_X','NAVE_F35','NAVE_F22','NAVE_B2','NAVE_HALCON','NAVE_VIBORA','NAVE_TITAN','NAVE_VALKIRIA','NAVE_F15EX','NAVE_F16V','NAVE_FA18E','NAVE_RAFALE','NAVE_TYPHOON','NAVE_GRIPEN_E','NAVE_SU57','NAVE_J20'];

test('las dieciséis aeronaves tienen firma visual, timbre y turbina propios',()=>{
    assert.deepEqual(Object.keys(arsenal.perfiles),IDS);
    const firmas=new Set(),sonidos=new Set(),motores=new Set();
    for(const id of IDS){
        const p=arsenal.obtenerPerfil(id);
        assert.equal(p.id,id);assert(p.nombre);assert(Object.isFrozen(p)&&Object.isFrozen(p.sonido));
        firmas.add(p.forma);sonidos.add(JSON.stringify(p.sonido));motores.add(JSON.stringify(p.motor));
        assert(['sine','triangle','square','sawtooth'].includes(p.motor.tipo));
        assert(p.motor.frecuencia>20&&p.motor.frecuencia<150);
    }
    assert.equal(firmas.size,16);assert.equal(sonidos.size,16);assert.equal(motores.size,16);
    assert.equal(arsenal.obtenerPerfil('desconocido').id,'NAVE_CONDOR_X');
    assert.equal(arsenal.obtenerPerfil('toString').id,'NAVE_CONDOR_X');
    assert.equal(arsenal.obtenerPerfil('__proto__').id,'NAVE_CONDOR_X');
});

test('el reciclaje restablece forma, pintura, amenaza y escala sin modificar balística',()=>{
    const a=arsenal.crear(THREE),escena=new THREE.Scene();
    const primero=a.obtener('NAVE_B2',0xff3d57,{longitud:12,ancho:2,amenaza:true,sobrecarga:true});
    escena.add(primero);primero.position.set(2,3,4);primero.rotation.y=2;
    assert.equal(primero.geometry.attributes.position.count,18);
    assert.equal(primero.children.length,0,'una única malla por proyectil');
    assert.equal(primero.material.uniforms.uColor.value.getHex(),0xff3d57);
    assert.equal(primero.material.uniforms.uForma.value,3);
    assert.equal(primero.material.uniforms.uAmenaza.value,1);
    assert.equal(a.liberar(primero),true);assert.equal(primero.parent,null);assert.equal(primero.visible,false);
    assert.equal(a.liberar(primero),false,'liberación repetida no duplica el pool');
    const segundo=a.obtener('NAVE_HALCON',0x23bbaa,{longitud:2,ancho:.5,reducirDestellos:true});
    assert.equal(primero,segundo);assert.equal(segundo.userData.modeloFirma,'NAVE_HALCON');
    assert.deepEqual(segundo.position.toArray(),[0,0,0]);assert.equal(segundo.quaternion.w,1);
    assert.deepEqual(segundo.scale.toArray(),[.5,.5,2]);
    assert.equal(segundo.material.uniforms.uColor.value.getHex(),0x23bbaa);
    assert.equal(segundo.material.uniforms.uForma.value,4);assert.equal(segundo.material.uniforms.uAmenaza.value,0);
    assert.equal(segundo.material.uniforms.uSobrecarga.value,0);assert.equal(segundo.material.uniforms.uAnimacion.value,0);
    const tercero=a.obtener('NAVE_J20',0,{longitud:NaN,ancho:Infinity,sobrecarga:true});
    assert.equal(tercero.material.uniforms.uColor.value.getHex(),0,'el negro también es una pintura válida');
    assert(tercero.scale.toArray().every(Number.isFinite));assert.equal(segundo.geometry,tercero.geometry);
    assert.equal(segundo.material.uniforms.uTiempo,tercero.material.uniforms.uTiempo,'el reloj no se copia en cada fotograma');
    a.actualizar(123.25);assert.equal(segundo.material.uniforms.uTiempo.value,123.25);
    a.actualizar(NaN);assert.equal(segundo.material.uniforms.uTiempo.value,123.25);
    a.destruir();
});

test('ráfagas sostenidas mantienen acotado el pool y liberar el arsenal dispone todos sus recursos',()=>{
    const a=arsenal.crear(THREE),mallas=[];
    let materialesLiberados=0,geometriasLiberadas=0;
    for(let i=0;i<160;i++){
        const m=a.obtener(IDS[i%16],0x00dcff);m.material.addEventListener('dispose',()=>materialesLiberados++);mallas.push(m);
    }
    mallas[0].geometry.addEventListener('dispose',()=>geometriasLiberadas++);
    for(const m of mallas)a.liberar(m);
    assert.equal(a.metricas().inactivas,96);assert.equal(a.metricas().activas,0);
    assert.equal(materialesLiberados,64);assert.equal(geometriasLiberadas,0,'la geometría compartida sobrevive al reciclaje');
    for(let ronda=0;ronda<20;ronda++){
        const usados=Array.from({length:48},(_,i)=>a.obtener(IDS[i%16],0x91bade));
        usados.forEach(m=>a.liberar(m));
    }
    assert.equal(a.metricas().creadas,160);assert.equal(a.metricas().reutilizadas,960);
    a.destruir();a.destruir();
    assert.equal(materialesLiberados,160);assert.equal(geometriasLiberadas,1);
    assert.equal(a.metricas().activas,0);assert.equal(a.metricas().inactivas,0);
    assert.throws(()=>a.obtener(IDS[0],0xff0000),/destruido/);
});

test('síntesis determinista: dieciséis señales distintas, finitas, con ataque y salida sin clic',()=>{
    const huellas=new Set();
    for(const id of IDS)for(const fuerte of [false,true]){
        const pcm=arsenal.generarPCM(id,48000,fuerte);
        assert(pcm.length>4000&&pcm.length<19000,id+': duración corta acotada');
        assert.equal(pcm[0],0);assert.equal(pcm[pcm.length-1],0);
        let pico=0,energia=0,media=0;
        for(const v of pcm){assert(Number.isFinite(v));pico=Math.max(pico,Math.abs(v));energia+=v*v;media+=v;}
        assert(pico<=.721&&pico>.70,id+': señal con margen antes del limitador');
        assert(Math.sqrt(energia/pcm.length)>.06,id+': timbre audible, no silencio');
        assert(Math.abs(media/pcm.length)<.025,id+': componente continua pequeña');
        const huella=crypto.createHash('sha256').update(Buffer.from(pcm.buffer)).digest('hex');
        assert(!huellas.has(huella),id+': firma acústica independiente');huellas.add(huella);
        assert.deepEqual(arsenal.generarPCM(id,48000,fuerte),pcm,id+': síntesis reproducible');
    }
    assert.equal(huellas.size,32);
    for(const tasa of [8000,96000,NaN])assert(arsenal.generarPCM('NAVE_B2',tasa).every(Number.isFinite));
});

function contextoAudio(){
    const nodos=[],fuentes=[];
    const nodo=()=>{const n={conexiones:[],connect(d){this.conexiones.push(d);},disconnect(){this.conexiones=[];this.desconectado=true;}};nodos.push(n);return n;};
    const ctx={state:'running',sampleRate:48000,currentTime:5,
        createWaveShaper(){const n=nodo();n.curve=null;return n;},
        createGain(){const n=nodo();n.gain={value:0};return n;},
        createStereoPanner(){const n=nodo();n.pan={value:0};return n;},
        createBuffer(ch,n,tasa){const data=new Float32Array(n);return {length:n,sampleRate:tasa,getChannelData:()=>data};},
        createBufferSource(){const n=nodo();Object.assign(n,{onended:null,start(t){this.inicio=t;},stop(){this.detenido=true;},terminar(){this.onended?.();}});fuentes.push(n);return n;}
    };
    return {ctx,nodos,fuentes};
}

test('Web Audio limita las voces, reutiliza buffers y desconecta fuentes al terminar o silenciar',()=>{
    const e=contextoAudio(),a=arsenal.crearAudio(e.ctx,{});
    e.ctx.state='suspended';assert.equal(a.disparar(IDS[0]),false);assert.equal(a.metricas().buffers,0);
    e.ctx.state='running';assert.equal(a.disparar(IDS[0],{volumen:0}),false);assert.equal(e.fuentes.length,0);
    for(let i=0;i<24;i++)assert.equal(a.disparar(IDS[i%16],{pan:100,volumen:.2}),true);
    assert.equal(a.metricas().voces,24);assert.equal(a.metricas().buffers,16);
    assert.equal(a.disparar(IDS[0]),false);assert.equal(a.metricas().omitidas,1);
    assert.equal(e.fuentes.length,24,'no se crean fuentes que excedan el límite');
    e.fuentes[0].terminar();assert.equal(a.metricas().voces,23);assert.equal(e.fuentes[0].desconectado,true);
    assert.equal(a.disparar(IDS[0],{sobrecarga:true}),true);assert.equal(a.metricas().buffers,17);
    a.detener();assert.equal(a.metricas().voces,0);
    assert(e.fuentes.every(n=>n.desconectado));
    assert(e.nodos.filter(n=>n.pan).every(n=>Math.abs(n.pan.value)<=1&&n.desconectado));
    assert.equal(e.nodos.filter(n=>n.pan)[0].pan.value,1);
    for(const n of e.nodos.filter(n=>n.curve))assert(Math.max(...n.curve)<.9&&Math.min(...n.curve)>-.9,'limitador con margen de salida');
    a.destruir();a.destruir();assert.equal(a.metricas().buffers,0);assert(e.nodos.every(n=>n.desconectado));
    assert.equal(a.disparar(IDS[0]),false);
});
