(function(r,f){const api=f();if(typeof module==='object'&&module.exports)module.exports=api;if(r)r.FormacionCondor=api;})(typeof window!=='undefined'?window:globalThis,function(){
    'use strict';
    const tipos=Object.freeze(['persecucion','evasion']);
    const nombres=Object.freeze({energia:'Práctica de energía',persecucion:'Persecución táctica',evasion:'Evasión táctica'});
    const nombre=tipo=>Object.hasOwn(nombres,tipo)?nombres[tipo]:'';
    function crear(tipo){if(!tipos.includes(tipo))throw new Error('Ejercicio no válido');return {tipo,fase:0,progreso:0,tiempo:0,seguimiento:0,perdidas:0,completada:false,etapa:'espera',reloj:1,intentos:0,evitados:0};}
    function persecucion(c,dt,distancia,alineacion,velocidadRelativa,energia){
        if(c.completada||!Number.isFinite(dt)||dt<=0)return;
        c.tiempo+=dt;
        const visible=Number.isFinite(distancia)&&Number.isFinite(alineacion)&&distancia>=100&&distancia<=550&&alineacion>=Math.cos(.13);
        const estable=visible&&distancia>=150&&distancia<=350&&Math.abs(velocidadRelativa)<=30&&energia>=.25;
        const correcto=c.fase===0?visible:estable;
        if(correcto){c.progreso+=dt;c.seguimiento+=dt;}else{if(c.progreso>0)c.perdidas++;c.progreso=0;}
        const meta=c.fase===0?2:4;
        if(c.progreso+1e-8>=meta){c.progreso=0;c.fase++;if(c.fase===2)c.completada=true;}
    }
    function avanzarEvasion(c,dt){
        if(c.completada||!Number.isFinite(dt)||dt<=0)return;
        c.tiempo+=dt;c.reloj=Math.max(0,c.reloj-dt);
        if(c.reloj<1e-8){if(c.etapa==='espera'){c.etapa='aviso';c.reloj=.85;}else if(c.etapa==='aviso'){c.etapa='disparo';c.reloj=.6;}}
    }
    function resolverEvasion(c,evitado){
        if(c.completada||c.etapa!=='disparo')return false;
        c.intentos++;if(evitado)c.evitados++;c.fase=c.evitados;c.completada=c.evitados>=3;
        c.etapa=c.completada?'completada':'espera';c.reloj=1.5;return true;
    }
    function resumen(c){return {tipo:c.tipo,completado:c.completada,fase:c.fase,seguimientoSegundos:Math.round(c.seguimiento*10)/10,perdidas:c.perdidas,intentos:c.intentos,evitados:c.evitados,recomendacion:c.tipo==='evasion'?(c.completada?'Evitaste tres ataques anunciados.':'Rompe la trayectoria señalada o reserva el tonel para el impacto; anticiparlo demasiado deja una ventana expuesta.'):(c.completada?'Conservaste distancia, orientación y energía.':c.fase===0?'Coloca al instructor dentro de la mira, entre 100 y 550 m.':'Mantén 150–350 m, ajusta velocidad y conserva al menos 25 % de energía.')};}
    return Object.freeze({tipos,nombre,crear,persecucion,avanzarEvasion,resolverEvasion,resumen});
});
