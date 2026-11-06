const { test }=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const PIL=require('../../CondorTactico/wwwroot/js/pilotaje.js');
const THREE=require('../../CondorTactico/wwwroot/lib/three.min.js');
const perfil={crucero:95,max:150,min:52};
function piloto(){const p={perfil,factorVel:1,vel:95,tonel:0};PIL.restablecer(p);return p;}
function avanzar(p,seg,ent={},vertical=0){for(let i=0;i<Math.round(seg*60);i++)PIL.actualizar(p,ent,vertical,1/60);}

test('turbo agotado exige soltar y recuperar reserva, sin ciclos de microimpulso',()=>{
    const p=piloto();avanzar(p,4,{turbo:true});
    assert.equal(p.turbo,0);assert.equal(p.bloqueoTurbo,true);
    avanzar(p,8,{turbo:true});assert.equal(p.turbo,0);assert.equal(p.turboActivo,false);
    avanzar(p,1);assert(p.turbo>0&&p.turbo<.25);assert.equal(p.bloqueoTurbo,true);
    avanzar(p,1,{turbo:true});assert.equal(p.turboActivo,false);
    avanzar(p,2);assert(p.turbo>=.25);assert.equal(p.bloqueoTurbo,false);
    avanzar(p,.1,{turbo:true});assert.equal(p.turboActivo,true);
});
test('freno tiene prioridad y no consume turbo; soltar conserva velocidad y picar la aumenta',()=>{
    const freno=piloto();avanzar(freno,1,{turbo:true,freno:true});
    assert.equal(freno.turbo,1);assert.equal(freno.turboActivo,false);assert(freno.vel<perfil.crucero);
    const libre=piloto(),subir=piloto(),picar=piloto();
    for(const p of [libre,subir,picar])p.vel=130;
    avanzar(libre,1);avanzar(subir,1,{},.6);avanzar(picar,1,{},-.6);
    assert(subir.vel<libre.vel&&libre.vel<picar.vel);assert(libre.vel>115);
    const curva=piloto();avanzar(curva,1,{giro:1});assert(curva.vel<perfil.crucero);
});
test('tonel usa la misma reserva, conserva mínimos y espera antes de regenerar',()=>{
    const p=piloto();assert(PIL.gastarTonel(p));assert.equal(p.turbo,.76);
    assert(p.vel<perfil.crucero);avanzar(p,.5);assert.equal(p.turbo,.76);
    avanzar(p,1);assert(p.turbo>.76);
    p.turbo=.239;const v=p.vel;assert.equal(PIL.gastarTonel(p),false);assert.equal(p.vel,v);
    p.turbo=.24;assert(PIL.gastarTonel(p));assert.equal(p.turbo,0);
    PIL.restablecer(p);assert.equal(p.turbo,1);assert.equal(p.bloqueoTurbo,false);assert.equal(p.recuperacionEnergia,0);
});
test('frenar al mínimo pierde autoridad de giro frente a una velocidad útil',()=>{
    const p=piloto();p.vel=perfil.min;const lento=PIL.factorGiro(p);
    p.vel=perfil.crucero*.85;const util=PIL.factorGiro(p);p.vel=perfil.max;
    assert(util>lento&&util>PIL.factorGiro(p));
});
test('práctica exige aceleración real, soltar y recuperar, y terminar el tonel',()=>{
    const p=piloto(),c=PIL.crearPractica();
    PIL.avanzarPractica(c,p,2);assert.equal(c.fase,0);
    for(let i=0;i<120;i++){PIL.actualizar(p,{turbo:true},0,1/60);PIL.avanzarPractica(c,p,1/60);}
    assert.equal(c.fase,1);
    p.turbo=1;p.turboSolicitado=true;PIL.avanzarPractica(c,p,1);assert.equal(c.fase,1);
    p.turboSolicitado=false;PIL.avanzarPractica(c,p,1);assert.equal(c.fase,2);
    PIL.avanzarPractica(c,p,1);assert.equal(c.completada,false);
    p.tonel=.3;PIL.avanzarPractica(c,p,.1);assert.equal(c.completada,false);
    p.tonel=0;PIL.avanzarPractica(c,p,.1);assert.equal(c.completada,true);
});

// Ejecuta física y traducción de controles reales; el acceso solo se inyecta en esta copia de prueba.
function motor(){
    let pad=null, raton={x:0,y:0,disparando:false}, usarRaton=false;
    const c={window:{VueloCondor:require('../../CondorTactico/wwwroot/js/vuelo3d.js'), PilotajeCondor:PIL},externalTHREE:THREE,navigator:{getGamepads:()=>pad?[pad]:[]},performance:{now:()=>0},setTimeout,clearTimeout};
    vm.createContext(c);
    for(const f of ['entrada','flota'])vm.runInContext(fs.readFileSync(path.join(__dirname,`../../CondorTactico/wwwroot/js/${f}.js`),'utf8'),c);
    const source=fs.readFileSync(path.join(__dirname,'../../CondorTactico/wwwroot/js/arena3d.js'),'utf8').replace('    return {\n        iniciar,',`window.auditVuelo={
        preparar:(id)=>{THREE=externalTHREE;V={};for(const k of ['fwd','up','der','obj','cruz','tmp'])V[k]=new THREE.Vector3();V.q=new THREE.Quaternion();V.EJE_X=new THREE.Vector3(1,0,0);V.EJE_Y=new THREE.Vector3(0,1,0);
            yo={perfil:PERFILES[id],factorVel:1,pos:new THREE.Vector3(),quat:new THREE.Quaternion(),vel:PERFILES[id].crucero,tonel:0,cooldownTonel:0,muerto:false};PIL.restablecer(yo);activo=true;terminado=menuAbierto=false;tiempoPartida=0;E.modo('arena');acumulado=tiempoSimulacion=0;},
        servicios:s=>{S=s;},pasosFijos,simular:dt=>simularVuelo(yo,leerEntrada(),dt),tonel:tonelLocal,
        estado:()=>({pos:yo.pos.toArray(),q:yo.quat.toArray(),vel:yo.vel,energia:yo.turbo,tonel:yo.tonel,dir:yo.dirTonel,cooldown:yo.cooldownTonel}),
        regla:(energia,cooldown=0)=>{yo.turbo=energia;yo.cooldownTonel=cooldown;yo.tonel=0;}
    };return {\n        iniciar,`);
    vm.runInContext(source,c);
    const a=c.window.auditVuelo,e=c.window.EntradaJuego;
    a.servicios({sonar:()=>{},raton:()=>raton,usarRaton:()=>usarRaton});
    return {a,e,ids:c.window.FlotaCondor.ids,mandos:p=>{pad=p;},raton:r=>{usarRaton=true;raton=e.raton(r.x,r.y);}};
}
test('los dieciséis aviones conservan trayectoria, energía y tonel a 20/30/60/144/240 FPS',()=>{
    const {a,e,ids}=motor();
    for(const id of ids){
        let referencia;
        for(const fps of [20,30,60,144,240]){
            a.preparar(id);e.configurar({});e.teclado('KeyD',true);e.teclado('ShiftLeft',true);
            for(let i=0;i<fps*2;i++)a.pasosFijos(1/fps,dt=>a.simular(dt));
            e.teclado('ShiftLeft',false);a.tonel();
            assert(a.estado().tonel>0,'el recorrido incluye un tonel real');
            for(let i=0;i<fps*4;i++)a.pasosFijos(1/fps,dt=>a.simular(dt));
            const r=JSON.parse(JSON.stringify(a.estado()));
            assert(Number.isFinite(r.vel)&&r.energia>=0&&r.energia<=1,id);
            if(!referencia)referencia=r;else assert.deepEqual(r,referencia,`${id}, ${fps} FPS`);
        }
    }
});
test('teclado reasignado, ratón y mando coinciden en ambos ejes, inversión y tonel',()=>{
    for(const [giro,cabeceo,invertir] of [[1,0,false],[-1,0,false],[0,1,false],[0,-1,false],[1,1,false],[0,1,true]]){
        const casos=[];
        for(const tipo of ['teclado','raton','mando']){
            const {a,e,mandos,raton}=motor();a.preparar('NAVE_CONDOR_X');
            e.configurar({mapaTeclas:{derecha:['KeyL']},invertirCabeceo:invertir});
            if(tipo==='teclado'){
                if(giro)e.teclado(giro>0?'KeyL':'KeyA',true);
                if(cabeceo)e.teclado(cabeceo>0?'KeyS':'KeyW',true);
            }
            if(tipo==='raton')raton({x:giro,y:cabeceo});
            if(tipo==='mando')mandos({connected:true,axes:[giro,cabeceo],buttons:[]});
            for(let i=0;i<60;i++)a.simular(1/60);a.tonel();
            const r=JSON.parse(JSON.stringify(a.estado()));assert.equal(r.dir,giro||1);assert.equal(r.energia,.76);casos.push(r);
        }
        assert.deepEqual(casos[1],casos[0]);assert.deepEqual(casos[2],casos[0]);
    }
});
test('tonel bloqueado por energía o enfriamiento no descuenta reserva',()=>{
    const {a}=motor();a.preparar('NAVE_B2');
    // El rechazo no inicia la animación ni modifica la reserva.
    a.regla(.5,1);a.tonel();assert.equal(a.estado().energia,.5);assert.equal(a.estado().tonel,0);
    a.regla(.1);a.tonel();assert.equal(a.estado().energia,.1);assert.equal(a.estado().tonel,0);
});
test('alabeo explícito elige el lado del tonel aunque el cursor apunte hacia el otro lado',()=>{
    const {a,e,raton}=motor();a.preparar('NAVE_F35');raton({x:1,y:0});
    e.teclado('KeyQ',true);a.tonel();assert.equal(a.estado().dir,-1);
});
