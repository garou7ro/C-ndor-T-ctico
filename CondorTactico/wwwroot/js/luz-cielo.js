// Luz natural de cada territorio: una sola fuente de verdad para el sol, el cielo y la bruma.
// Cielo, terreno, agua, aviones y posproceso leen esta paleta; así el horizonte nunca "corta" con la niebla.
// Colores en espacio lineal y HDR: la curva tonal se aplica al final, en cinematica.js.
(function (r, f) { const api = f(); if (typeof module === 'object' && module.exports) module.exports = api; else r.LuzCieloCondor = api; })(typeof window !== 'undefined' ? window : globalThis, function () {
    'use strict';
    // sol: dirección hacia el sol · luz: irradiancia solar · bruma: extinción por metro
    const PALETAS = Object.freeze({
        // Media tarde en el altiplano: aire muy limpio, cenit profundo y oro bajo sobre el lago.
        titicaca: { sol: [-.52, .40, -.76], cenit: [.030, .118, .330], horizonte: [.62, .63, .64], halo: [1.45, .98, .60], luz: [3.25, 2.68, 1.98], ambiente: [.40, .54, .80], suelo: [.17, .145, .11], bruma: .000060, cobertura: .50, exposicion: 1 },
        1: { sol: [-.46, .58, -.67], cenit: [.030, .130, .370], horizonte: [.60, .72, .82], halo: [1.30, .98, .66], luz: [3.2, 2.80, 2.20], ambiente: [.42, .58, .84], suelo: [.15, .16, .09], bruma: .000066, cobertura: .47, exposicion: 1 },
        2: { sol: [-.62, .34, -.70], cenit: [.075, .130, .260], horizonte: [.92, .58, .34], halo: [1.90, .86, .30], luz: [3.5, 2.25, 1.22], ambiente: [.46, .46, .58], suelo: [.24, .13, .07], bruma: .000085, cobertura: .56, exposicion: .98 },
        3: { sol: [-.40, .36, -.84], cenit: [.045, .165, .400], horizonte: [.72, .84, .95], halo: [1.20, 1.02, .86], luz: [2.7, 2.62, 2.50], ambiente: [.50, .66, .92], suelo: [.36, .42, .50], bruma: .000080, cobertura: .46, exposicion: .92 },
        4: { sol: [-.58, .22, -.78], cenit: [.020, .012, .016], horizonte: [.40, .125, .045], halo: [1.30, .36, .08], luz: [3.1, 1.35, .62], ambiente: [.40, .25, .22], suelo: [.22, .06, .02], bruma: .000120, cobertura: .38, exposicion: 1.12 }
    });

    function clave(mundo = {}) {
        if (mundo.titicaca || /titicaca/i.test(mundo.bioma?.nombre || '')) return 'titicaca';
        return PALETAS[mundo.idBioma] ? mundo.idBioma : 1;
    }
    function paleta(mundo) { return PALETAS[clave(mundo)]; }
    function sol(mundo) {
        const s = paleta(mundo).sol, l = Math.hypot(s[0], s[1], s[2]);
        return [s[0] / l, s[1] / l, s[2] / l];
    }
    function uniformes(T, mundo) {
        const p = paleta(mundo), v = a => ({ value: new T.Vector3().fromArray(a) });
        return { uSol: v(sol(mundo)), uCenit: v(p.cenit), uHorizonte: v(p.horizonte), uHalo: v(p.halo), uLuzSol: v(p.luz), uAmbiente: v(p.ambiente), uSuelo: v(p.suelo), uBruma: { value: p.bruma } };
    }

    // Cielo analítico: Rayleigh aproximado por altura, dispersión de Mie alrededor del sol
    // y banda opuesta más fría. Se evalúa igual en el domo, en la bruma y en los reflejos.
    const GLSL = `
        uniform vec3 uSol,uCenit,uHorizonte,uHalo,uLuzSol,uAmbiente,uSuelo;uniform float uBruma;
        vec3 atmosfera(vec3 d){
            float y=max(d.y,0.),c=clamp(dot(d,uSol),-1.,1.),s=.5+.5*c;
            vec3 col=mix(uHorizonte,uCenit,1.-exp(-y*4.2));
            col=mix(col,uCenit*.62,smoothstep(.25,1.,y)*.6);
            float franja=exp(-y*7.5);
            col=mix(col,uHalo,franja*pow(s,5.)*.52);
            col*=mix(.80,1.,smoothstep(0.,.6,s));
            col+=uHalo*(pow(max(c,0.),10.)*.13+pow(max(c,0.),90.)*.32+pow(max(c,0.),900.)*.9);
            // Bajo el horizonte solo hay bruma: nunca negro.
            return mix(col,uHorizonte*.82,1.-smoothstep(-.30,0.,d.y));
        }
        // Perspectiva aérea: densa en los valles, limpia en altura, encendida hacia el sol.
        vec4 perspectivaAerea(vec3 camara,vec3 punto,float baseY){
            vec3 r=punto-camara;float dist=length(r);vec3 d=r/max(dist,.001);
            float h0=max(0.,camara.y-baseY),h1=max(0.,punto.y-baseY),k=.0011;
            float dh=h1-h0,media=abs(dh)>1.?(exp(-h0*k)-exp(-h1*k))/(dh*k):exp(-h0*k);
            float f=1.-exp(-dist*uBruma*(.55+1.35*media));
            return vec4(atmosfera(normalize(vec3(d.x,max(d.y,.012),d.z))),clamp(f,0.,.965));
        }`;
    return Object.freeze({ PALETAS, paleta, sol, uniformes, GLSL });
});
