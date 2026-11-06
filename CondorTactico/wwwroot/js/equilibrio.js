// Reglas públicas de Control del cielo. Las compras nunca entran en el cálculo.
(function(r,f){if(typeof module==='object'&&module.exports)module.exports=f(require('./flota.js'));else r.EquilibrioCondor=f(r.FlotaCondor);})(typeof window!=='undefined'?window:globalThis,function(F){
    'use strict';
    const grupos={
        multirrol:['NAVE_CONDOR_X','NAVE_F35','NAVE_RAFALE','NAVE_SU57'],
        interceptor:['NAVE_HALCON','NAVE_F16V','NAVE_TYPHOON','NAVE_GRIPEN_E'],
        asalto:['NAVE_B2','NAVE_TITAN','NAVE_F15EX','NAVE_J20'],
        escolta:['NAVE_F22','NAVE_VIBORA','NAVE_VALKIRIA','NAVE_FA18E']
    };
    const roles=Object.freeze({multirrol:'Multirrol',interceptor:'Interceptor',asalto:'Asalto',escolta:'Escolta'});
    const poderes=Object.freeze(['PODER_EMP','PODER_ESCUDO','PODER_SALTO']);
    const rol=id=>Object.keys(grupos).find(k=>grupos[k].includes(id))||'multirrol';
    function nave(id){
        if(!F.ids.includes(id))id=F.ids[0];
        const perfil={...F.perfilesArena[id]},b=F.bonos[id],r=rol(id);
        perfil.factorCarga=Math.min(1.2,perfil.factorCarga||1);
        const dps={multirrol:57,interceptor:52,asalto:60,escolta:56}[r];
        // Presupuesto por ráfaga: tres cañones reparten el daño, no lo multiplican.
        const dano=dps*perfil.cadencia/perfil.laseres;
        return {id,rol:r,vidaMax:Math.round((100+b[0])*1.6),escudoMax:Math.round((50+b[1])*1.6),perfil,dano,factorVel:1,factorCadencia:1};
    }
    return Object.freeze({roles,poderes,rol,nave,poder:id=>poderes.includes(id)?id:poderes[0],duracion:360,meta:120,radioZona:180});
});
