// Reglas de vuelo arcade independientes de Three.js, compartidas por jugador e IA.
(function (raiz, fabricar) {
    'use strict';
    const api = fabricar();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (raiz) raiz.PilotajeCondor = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
    'use strict';
    const reglas = Object.freeze({ consumoTurbo:.32, recuperacion:.14, esperaRecuperacion:.75, umbralRearme:.25, costeTonel:.24, perdidaTonel:.07 });
    const limitar = (n,a,b) => Math.max(a,Math.min(b,n));
    function restablecer(p) {
        p.turbo=1; p.turboActivo=false; p.turboSolicitado=false;
        p.bloqueoTurbo=false; p.recuperacionEnergia=0;
    }
    function factorGiro(p) {
        const crucero=p.perfil.crucero*p.factorVel, r=p.vel/crucero;
        const suelo=p.perfil.min*.7/p.perfil.crucero;
        // El giro más eficiente requiere velocidad útil; frenar al mínimo pierde autoridad.
        return r<.85 ? .7+.38*limitar((r-suelo)/(.85-suelo),0,1)
            : 1.08-.30*limitar((r-.85)/(p.perfil.max/p.perfil.crucero-.85),0,1);
    }
    function actualizar(p,ent,vertical,dt) {
        if (!Number.isFinite(dt)||dt<=0) return;
        const P=p.perfil, factor=p.factorVel;
        p.turbo=limitar(Number.isFinite(p.turbo)?p.turbo:1,0,1);
        p.recuperacionEnergia=Math.max(0,p.recuperacionEnergia||0);
        const freno=!!ent.freno, solicitado=!!ent.turbo;
        p.turboSolicitado=solicitado;
        // Agotar exige soltar y recuperar una reserva mínima antes de encender de nuevo.
        if(!solicitado&&p.turbo>=reglas.umbralRearme) p.bloqueoTurbo=false;
        p.turboActivo=solicitado&&!freno&&!p.bloqueoTurbo&&p.turbo>0;
        let potencia=0;
        if(p.turboActivo){
            potencia=Math.min(1,p.turbo/(reglas.consumoTurbo*dt));
            p.turbo=Math.max(0,p.turbo-reglas.consumoTurbo*dt);
            if(p.turbo<1e-9){p.turbo=0;p.bloqueoTurbo=true;}
            p.recuperacionEnergia=reglas.esperaRecuperacion;
        }else if(!solicitado||freno){
            const disponible=Math.max(0,dt-p.recuperacionEnergia);
            p.recuperacionEnergia=Math.max(0,p.recuperacionEnergia-dt);
            p.turbo=Math.min(1,p.turbo+reglas.recuperacion*disponible);
            if(!solicitado&&p.turbo>=reglas.umbralRearme) p.bloqueoTurbo=false;
        }
        const crucero=P.crucero*factor;
        const objetivo=freno?P.min*factor:crucero+(P.max*factor-crucero)*potencia;
        // Soltar turbo conserva inercia; el freno reduce velocidad de forma deliberada.
        const respuesta=freno?1.8:potencia>0?1.4:p.vel>crucero?.35:.9;
        p.vel+=(objetivo-p.vel)*(1-Math.exp(-respuesta*dt));
        p.vel-=limitar(Number.isFinite(vertical)?vertical:0,-1,1)*26*dt;
        const esfuerzo=limitar(ent.giro||0,-1,1)**2+limitar(ent.cabeceo||0,-1,1)**2;
        p.vel-=crucero*.045*esfuerzo*dt;
        p.vel=limitar(p.vel,P.min*.7*factor,P.max*1.2*factor);
    }
    function gastarTonel(p) {
        if(!Number.isFinite(p.turbo)||p.turbo+1e-9<reglas.costeTonel) return false;
        p.turbo=Math.max(0,p.turbo-reglas.costeTonel);
        p.recuperacionEnergia=reglas.esperaRecuperacion;
        p.vel=Math.max(p.perfil.min*.7*p.factorVel,p.vel-p.perfil.crucero*p.factorVel*reglas.perdidaTonel);
        return true;
    }
    function crearPractica() { return { fase:0, segundos:0, tonelIniciado:false, completada:false }; }
    function avanzarPractica(curso,p,dt) {
        if(curso.completada||!Number.isFinite(dt)||dt<=0) return;
        if(curso.fase===0){
            curso.segundos=p.turboActivo&&p.vel>=p.perfil.crucero*p.factorVel*1.15?curso.segundos+dt:0;
            if(curso.segundos+1e-9>=1){curso.fase=1;curso.segundos=0;}
        }else if(curso.fase===1){
            if(!p.turboSolicitado&&p.turbo>=.95) curso.fase=2;
        }else if(curso.fase===2){
            if(p.tonel>0)curso.tonelIniciado=true;
            else if(curso.tonelIniciado){curso.fase=3;curso.completada=true;}
        }
    }
    return Object.freeze({ reglas,restablecer,factorGiro,actualizar,gastarTonel,crearPractica,avanzarPractica });
});
