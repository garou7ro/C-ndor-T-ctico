// Reglas de la operación de vuelo libre, independientes de Three.js y del guardado.
(function(r,f){const api=f();if(typeof module==='object'&&module.exports)module.exports=api;else r.CampanaVueloCondor=api;})(typeof window!=='undefined'?window:globalThis,function(){
    'use strict';
    const definicion=Object.freeze({id:'intercepcion-titicaca',nombre:'Intercepción sobre el Titicaca',duracion:420,ventana:110,intercepciones:3,radio:180,recompensa:480,
        salida:Object.freeze([0,700,1050]),base:Object.freeze([0,700,950]),
        rutas:Object.freeze([Object.freeze([0,700,250]),Object.freeze([650,740,-200]),Object.freeze([-650,680,-300])])});
    function crear(){return {fase:'salida',segundos:0,restante:definicion.duracion,oleada:0,interceptados:0,ventana:0,tiempoBlanco:0,final:false,victoria:false,motivo:''};}
    function finalizar(s,victoria,motivo){s.final=true;s.victoria=victoria;s.motivo=motivo;s.fase=victoria?'completada':'fallida';}
    function baliza(s){return s.fase==='regreso'?definicion.base:['salida','rumbo'].includes(s.fase)?definicion.rutas[s.interceptados]:null;}
    function avanzar(s,dt,entrada={}){
        if(s.final||!Number.isFinite(dt)||dt<=0||entrada.pausa)return;
        s.segundos+=dt;s.restante=Math.max(0,definicion.duracion-s.segundos);
        if(entrada.muerto){finalizar(s,false,'AVION_DERRIBADO');return;}
        if(s.fase==='intercepcion'){
            s.ventana=Math.max(0,s.ventana-dt);s.tiempoBlanco+=dt;
            if(entrada.objetivoMuerto){s.interceptados++;s.fase=s.interceptados===definicion.intercepciones?'regreso':'rumbo';}
            else if(s.ventana<=1e-8){finalizar(s,false,'ENLACE_ESCAPO');return;}
        }else if(Number.isFinite(entrada.distanciaBaliza)&&entrada.distanciaBaliza<=definicion.radio){
            if(s.fase==='regreso')finalizar(s,true,'REGRESO_SEGURO');
            else {s.fase='intercepcion';s.oleada++;s.ventana=definicion.ventana;s.tiempoBlanco=0;}
        }
        if(!s.final&&s.restante<=1e-8)finalizar(s,false,'TIEMPO_AGOTADO');
    }
    function rutaBlanco(oleada,segundos){
        const a=oleada*2.1+segundos*.105;
        return {x:650*Math.sin(a),y:690+65*Math.sin(a*2),z:650*Math.cos(a),vx:68.25*Math.cos(a),vy:13.65*Math.cos(a*2),vz:-68.25*Math.sin(a)};
    }
    function informe(s,casco=1){return {id:definicion.id,victoria:s.victoria,motivo:s.motivo,interceptados:s.interceptados,estrellas:s.victoria?1+(s.segundos<=300?1:0)+(casco>=.5?1:0):0,tiempo:Math.floor(s.segundos)};}
    return Object.freeze({definicion,crear,avanzar,baliza,rutaBlanco,informe});
});
