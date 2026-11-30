// Selección y solución de tiro arcade. No modifica daño ni mensajes de red.
(function (r, f) { const api=f(); if(typeof module==='object'&&module.exports)module.exports=api; else r.BlancosCondor=api; })(typeof window!=='undefined'?window:globalThis,function(){
    'use strict';
    function interceptar(r, v, rapidez, duracion) {
        if (![r.x,r.y,r.z,v.x,v.y,v.z,rapidez,duracion].every(Number.isFinite)||rapidez<=0||duracion<=0) return null;
        const a=v.x*v.x+v.y*v.y+v.z*v.z-rapidez*rapidez;
        const b=2*(r.x*v.x+r.y*v.y+r.z*v.z),c=r.x*r.x+r.y*r.y+r.z*r.z;
        if(c<1e-8)return null;
        let t;
        if(Math.abs(a)<1e-8*Math.max(1,rapidez*rapidez))t=Math.abs(b)>1e-8?-c/b:NaN;
        else{
            const d=b*b-4*a*c;if(d<0)return null;
            const q=-.5*(b+(b>=0?1:-1)*Math.sqrt(d));
            const tiempos=[q/a,c/q].filter(n=>Number.isFinite(n)&&n>0);
            t=Math.min(...tiempos);
        }
        return Number.isFinite(t)&&t>0&&t<=duracion?t:null;
    }
    function crear({alcance=2400,cono=.2}={}){
        let id=null;
        function elegir(candidatos,cambiar=false){
            const validos=candidatos.filter(p=>p.rival&&!p.muerto&&Number.isFinite(p.distancia)&&p.distancia>0&&p.distancia<=alcance&&Number.isFinite(p.angulo))
                .sort((a,b)=>a.angulo-b.angulo||a.distancia-b.distancia||String(a.id).localeCompare(String(b.id)));
            const actual=validos.findIndex(p=>p.id===id);
            const siguiente=cambiar?validos[actual<0?0:(actual+1)%validos.length]:actual>=0?validos[actual]:validos.find(p=>p.angulo<cono);
            id=siguiente?siguiente.id:null;return siguiente||null;
        }
        return Object.freeze({elegir,restablecer:()=>{id=null;},actual:()=>id});
    }
    return Object.freeze({crear,interceptar});
});
