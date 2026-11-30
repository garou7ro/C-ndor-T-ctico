// Identidad y equilibrio arcade compartidos por campaña, arena y hangar.
// Cazas futuristas originales de diseño aeronáutico, con perfiles de vuelo equilibrados para el juego.
// Los precios y la propiedad de aeronaves pertenecen al catálogo nativo C#.
(function (raiz, fabrica) {
    const api = fabrica();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else raiz.FlotaCondor = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
    'use strict';
    // Identidades de ciencia ficción. Los ID históricos se conservan para el progreso.
    const modelos = [
        ['NAVE_CONDOR_X','Cóndor Áureo','Interceptor monomotor de ala recortada','SF · Multirrol','Equilibrio y resistencia','Condor_X.glb'],
        ['NAVE_F35','Prisma NX','Caza compacto de motor único','SF · Interceptor','Respuesta ágil y cadencia sostenida','F35_Lightning_II.glb'],
        ['NAVE_F22','Espectro V','Caza furtivo de ala lambda','SF · Superioridad','Velocidad punta y estabilidad','F22_Raptor.glb'],
        ['NAVE_B2','Eclipse B‑2','Ala volante de gran envergadura','SF · Bombardero','Triple láser y escudo reforzado','B2_Spirit.glb'],
        ['NAVE_HALCON','Saeta','Interceptor de flecha invertida','SF · Ligero','Tonel rápido y bajo blindaje','Saeta.glb'],
        ['NAVE_VIBORA','Ofidio','Caza de ataque de doble delta','SF · Asalto','Recarga acelerada de superpoder','Ofidio.glb'],
        ['NAVE_TITAN','Bastión','Caza pesado de alas trapezoidales','SF · Acorazado','Blindaje y triple cañón pesado','Bastion.glb'],
        ['NAVE_VALKIRIA','Serafín','Escolta de delta recortada y cola en V','SF · Escolta','Escudo regenerativo','Serafin.glb'],
        ['NAVE_F15EX','Martillo','Caza pesado de doble propulsión','SF · Pesado','Reserva de casco y ataque sostenido','F15EX_Eagle_II.glb'],
        ['NAVE_F16V','Aguijón','Interceptor de alas cortas en flecha','SF · Interceptor','Giro ágil y recuperación rápida','F16V_Viper.glb'],
        ['NAVE_FA18E','Manta','Caza naval de hombros integrados','SF · Defensor','Resistencia y control a baja velocidad','FA18E_Super_Hornet.glb'],
        ['NAVE_RAFALE','Quimera','Caza polivalente de delta y canards','SF · Polivalente','Agilidad y cadencia equilibradas','Rafale_C.glb'],
        ['NAVE_TYPHOON','Tempestad','Interceptor de delta ojival','SF · Interceptor','Aceleración y velocidad de intercepción','Eurofighter_Typhoon.glb'],
        ['NAVE_GRIPEN_E','Libélula','Caza ligero de canards largos','SF · Ligero','Respuesta inmediata y tonel corto','Gripen_E.glb'],
        ['NAVE_SU57','Némesis','Caza de flecha avanzada y doble deriva','SF · Superioridad','Maniobrabilidad con casco reforzado','Su57_Felon.glb'],
        ['NAVE_J20','Leviatán','Interceptor pesado de canards altos','SF · Largo alcance','Velocidad y escudo; giro más amplio','J20_Mighty_Dragon.glb']
    ];
    const retratos = {
        NAVE_CONDOR_X:'assets/flota/NAVE_CONDOR_X.webp', NAVE_F35:'assets/flota/NAVE_F35.webp', NAVE_F22:'assets/flota/NAVE_F22.webp',
        NAVE_B2:'assets/flota/NAVE_B2.webp', NAVE_HALCON:'assets/flota/NAVE_HALCON.webp', NAVE_VIBORA:'assets/flota/NAVE_VIBORA.webp',
        NAVE_TITAN:'assets/flota/NAVE_TITAN.webp', NAVE_VALKIRIA:'assets/flota/NAVE_VALKIRIA.webp', NAVE_F15EX:'assets/flota/NAVE_F15EX.webp',
        NAVE_F16V:'assets/flota/NAVE_F16V.webp', NAVE_FA18E:'assets/flota/NAVE_FA18E.webp', NAVE_RAFALE:'assets/flota/NAVE_RAFALE.webp',
        NAVE_TYPHOON:'assets/flota/NAVE_TYPHOON.webp', NAVE_GRIPEN_E:'assets/flota/NAVE_GRIPEN_E.webp', NAVE_SU57:'assets/flota/NAVE_SU57.webp', NAVE_J20:'assets/flota/NAVE_J20.webp'
    };
    // Referencias de diseño, independientes de los perfiles arcade del juego.
    const inspiraciones = Object.freeze({
        NAVE_F35:'F‑35 Lightning II', NAVE_F22:'F‑22 Raptor', NAVE_B2:'B‑2 Spirit',
        NAVE_F15EX:'F‑15EX Eagle II', NAVE_F16V:'F‑16 Viper', NAVE_FA18E:'F/A‑18 Super Hornet',
        NAVE_RAFALE:'Rafale', NAVE_TYPHOON:'Eurofighter Typhoon', NAVE_GRIPEN_E:'Gripen E',
        NAVE_SU57:'Su‑57', NAVE_J20:'J‑20'
    });
    const aviones = Object.freeze(modelos.map(([id,nombre,rol,generacion,rasgo,modelo]) => Object.freeze({
        id,nombre,pais:'Universo Cóndor',rol,generacion,real:false,rasgo,caza:true,
        inspiracion:inspiraciones[id] || null,retrato:retratos[id],modelo:`assets/modelos/${modelo}`
    })));
    const bonos = {
        NAVE_CONDOR_X:[20,0], NAVE_F35:[0,0], NAVE_F22:[12,15], NAVE_B2:[0,25],
        NAVE_HALCON:[-25,-10], NAVE_VIBORA:[0,10], NAVE_TITAN:[60,30], NAVE_VALKIRIA:[25,25],
        NAVE_F15EX:[25,10], NAVE_F16V:[-5,0], NAVE_FA18E:[18,15], NAVE_RAFALE:[8,10],
        NAVE_TYPHOON:[5,5], NAVE_GRIPEN_E:[-10,-5], NAVE_SU57:[15,15], NAVE_J20:[20,20]
    };
    const perfilesClasicos = {
        NAVE_CONDOR_X:{aceleracion:7.5,frenado:6,factorVelocidad:1,factorCadencia:1,rollMax:.62,respuestaRoll:7,cooldownManiobra:1.55},
        NAVE_F35:{aceleracion:10.5,frenado:8.5,factorVelocidad:1.06,factorCadencia:1.12,rollMax:.78,respuestaRoll:10,cooldownManiobra:1.2},
        NAVE_F22:{aceleracion:8.5,frenado:5,factorVelocidad:1.14,factorCadencia:1,rollMax:.70,respuestaRoll:8.5,cooldownManiobra:1.4},
        NAVE_B2:{aceleracion:4.6,frenado:3.4,factorVelocidad:.86,factorCadencia:.92,rollMax:.34,respuestaRoll:4.5,cooldownManiobra:2.1,laseres:3},
        NAVE_HALCON:{aceleracion:12.5,frenado:10,factorVelocidad:1.20,factorCadencia:1.05,rollMax:.86,respuestaRoll:12,cooldownManiobra:.85},
        NAVE_VIBORA:{aceleracion:9,frenado:7,factorVelocidad:1.08,factorCadencia:1.05,rollMax:.72,respuestaRoll:9.5,cooldownManiobra:1.3,factorCarga:1.4},
        NAVE_TITAN:{aceleracion:4,frenado:3,factorVelocidad:.80,factorCadencia:.85,rollMax:.28,respuestaRoll:4,cooldownManiobra:2.4,laseres:3,factorDano:1.25},
        NAVE_VALKIRIA:{aceleracion:9.5,frenado:7.5,factorVelocidad:1.10,factorCadencia:1.08,rollMax:.70,respuestaRoll:9,cooldownManiobra:1.3,laseres:3,regenEscudo:4},
        NAVE_F15EX:{aceleracion:8,frenado:5.5,factorVelocidad:1.09,factorCadencia:1.02,rollMax:.64,respuestaRoll:7.5,cooldownManiobra:1.7},
        NAVE_F16V:{aceleracion:11,frenado:9,factorVelocidad:1.08,factorCadencia:1.10,rollMax:.82,respuestaRoll:11,cooldownManiobra:1.05},
        NAVE_FA18E:{aceleracion:9,frenado:8,factorVelocidad:1,factorCadencia:1.08,rollMax:.72,respuestaRoll:9,cooldownManiobra:1.4},
        NAVE_RAFALE:{aceleracion:10,frenado:8.5,factorVelocidad:1.10,factorCadencia:1.08,rollMax:.80,respuestaRoll:10.5,cooldownManiobra:1.2},
        NAVE_TYPHOON:{aceleracion:11,frenado:6.5,factorVelocidad:1.16,factorCadencia:1.04,rollMax:.78,respuestaRoll:10,cooldownManiobra:1.3},
        NAVE_GRIPEN_E:{aceleracion:12,frenado:10,factorVelocidad:1.06,factorCadencia:1.12,rollMax:.86,respuestaRoll:12,cooldownManiobra:.95},
        NAVE_SU57:{aceleracion:9.5,frenado:7,factorVelocidad:1.12,factorCadencia:1,rollMax:.76,respuestaRoll:9.5,cooldownManiobra:1.3},
        NAVE_J20:{aceleracion:8.5,frenado:5.5,factorVelocidad:1.15,factorCadencia:.96,rollMax:.60,respuestaRoll:7,cooldownManiobra:1.65}
    };
    const perfilesArena = {
        NAVE_CONDOR_X:{crucero:95,max:150,min:52,giro:1.15,cabeceo:1.35,alabeo:2.7,cadencia:.15,laseres:2,cdTonel:2},
        NAVE_F35:{crucero:100,max:155,min:52,giro:1.4,cabeceo:1.6,alabeo:3.3,cadencia:.13,laseres:2,cdTonel:1.6},
        NAVE_F22:{crucero:112,max:178,min:58,giro:1.25,cabeceo:1.45,alabeo:2.9,cadencia:.15,laseres:2,cdTonel:1.8},
        NAVE_B2:{crucero:86,max:132,min:48,giro:.85,cabeceo:1,alabeo:1.9,cadencia:.17,laseres:3,cdTonel:2.6},
        NAVE_HALCON:{crucero:118,max:192,min:60,giro:1.48,cabeceo:1.68,alabeo:3.7,cadencia:.13,laseres:2,cdTonel:.9},
        NAVE_VIBORA:{crucero:104,max:165,min:54,giro:1.32,cabeceo:1.5,alabeo:3,cadencia:.14,laseres:2,cdTonel:1.5,factorCarga:1.4},
        NAVE_TITAN:{crucero:82,max:125,min:46,giro:.8,cabeceo:.95,alabeo:1.7,cadencia:.19,laseres:3,cdTonel:2.8,factorDano:1.25},
        NAVE_VALKIRIA:{crucero:108,max:170,min:55,giro:1.3,cabeceo:1.5,alabeo:3,cadencia:.14,laseres:3,cdTonel:1.6,regenEscudo:4},
        NAVE_F15EX:{crucero:104,max:169,min:54,giro:1.14,cabeceo:1.30,alabeo:2.7,cadencia:.15,laseres:2,cdTonel:2.1},
        NAVE_F16V:{crucero:103,max:164,min:49,giro:1.46,cabeceo:1.62,alabeo:3.4,cadencia:.132,laseres:2,cdTonel:1.35},
        NAVE_FA18E:{crucero:98,max:154,min:47,giro:1.32,cabeceo:1.52,alabeo:3.0,cadencia:.14,laseres:2,cdTonel:1.75},
        NAVE_RAFALE:{crucero:106,max:170,min:51,giro:1.43,cabeceo:1.58,alabeo:3.35,cadencia:.14,laseres:2,cdTonel:1.55},
        NAVE_TYPHOON:{crucero:114,max:184,min:56,giro:1.35,cabeceo:1.52,alabeo:3.2,cadencia:.145,laseres:2,cdTonel:1.65},
        NAVE_GRIPEN_E:{crucero:101,max:158,min:47,giro:1.50,cabeceo:1.68,alabeo:3.6,cadencia:.13,laseres:2,cdTonel:1.2},
        NAVE_SU57:{crucero:109,max:176,min:54,giro:1.38,cabeceo:1.60,alabeo:3.2,cadencia:.15,laseres:2,cdTonel:1.65},
        NAVE_J20:{crucero:113,max:182,min:58,giro:1.10,cabeceo:1.28,alabeo:2.6,cadencia:.16,laseres:2,cdTonel:2.1}
    };
    const rutas = {}, escalas = {};
    aviones.forEach(a => { if(a.modelo) { rutas[a.id]=a.modelo; escalas[a.id]=a.id==='NAVE_B2' ? .62 : .70; } });
    const congelarTabla = tabla => { Object.values(tabla).forEach(Object.freeze); return Object.freeze(tabla); };
    return Object.freeze({ aviones,ids:Object.freeze(aviones.map(a=>a.id)),lista:()=>aviones.slice(),obtener:id=>aviones.find(a=>a.id===id)||null,
        bonos:congelarTabla(bonos),perfilesClasicos:congelarTabla(perfilesClasicos),perfilesArena:congelarTabla(perfilesArena),
        rutas:Object.freeze(rutas),escalas:Object.freeze(escalas) });
});
