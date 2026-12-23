// Puesta en escena del vuelo libre: une paisaje, cielo, luces, reflejos y cámara óptica.
// arena3d.js decide las reglas; este módulo decide cómo se ven. No toca posiciones ni colisiones.
window.AmbienteVueloCondor = (function () {
    'use strict';
    const SOFTWARE = /swiftshader|llvmpipe|basic render|software/i;
    const SOL_ORBITA = (window.OrbitaCondor && window.OrbitaCondor.SOL) || [.45, .82, .34];
    let previo = null;      // estado del motor antes de entrar en vuelo
    const ctx = { sol: { direccion: SOL_ORBITA, color: [1, .9, .75], libre: 1 }, velocidad: 0, dano: 0, desmayo: 0, destello: 0, etalonaje: 1 };
    let relojLinea = 0;

    function porSoftware(renderer) {
        if (renderer.__condorSoftware === undefined) {
            let nombre = '';
            try { const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); nombre = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; } catch { }
            renderer.__condorSoftware = SOFTWARE.test(nombre);
        }
        return renderer.__condorSoftware;
    }
    const calidadCielo = S => porSoftware(S.renderer) ? 'software' : S.calidadGrafica();

    // Reflejos del territorio para los aviones: cielo real arriba y suelo iluminado (o planeta) abajo.
    function crearEntorno(S, mundo) {
        const T = S.THREE, fondo = mundo.orbita ? mundo.orbita.fondo : mundo.cieloVolumetrico && mundo.cieloVolumetrico.grupo;
        if (mundo.entorno || !fondo || !T.PMREMGenerator) return;
        const escena = new T.Scene(), padre = fondo.parent, posicion = fondo.position.clone(); let suelo = null;
        fondo.position.set(0, 0, 0); escena.add(fondo);
        // La captura guarda el color en RGBE: una mezcla aditiva alteraría el exponente.
        const velos = []; if (mundo.orbita) fondo.traverse(o => { if (o.visible && o.material && o.material.transparent) { o.visible = false; velos.push(o); } });
        if (!mundo.orbita) {
            const p = window.LuzCieloCondor.paleta(mundo), c = i => p.suelo[i] * p.luz[i] * .5 + p.horizonte[i] * .12;
            suelo = new T.Mesh(new T.CircleGeometry(20000, 32), new T.MeshBasicMaterial({ color: new T.Color(c(0), c(1), c(2)) }));
            suelo.rotation.x = -Math.PI / 2; suelo.position.y = -400; escena.add(suelo);
        }
        const pmrem = new T.PMREMGenerator(S.renderer);
        try { mundo.entorno = pmrem.fromScene(escena, 0.01, 1, 30000); }
        finally {
            pmrem.dispose(); velos.forEach(o => { o.visible = true; }); if (suelo) { suelo.geometry.dispose(); suelo.material.dispose(); }
            fondo.position.copy(posicion); if (padre) padre.add(fondo); else escena.remove(fondo);
        }
    }

    // Cielo y reflejos se calculan en la GPU: si el contexto se pierde, cada mundo los rehace al usarse.
    let generacion = 0;
    function restaurar(S) {
        generacion++; if (!previo) return;
        const mundo = previo.mundo; previo.entorno = S.scene.environment;
        if (mundo.realista) preparar(S, mundo); else if (mundo.orbita) { mundo.entorno = null; crearEntorno(S, mundo); if (mundo.entorno) S.scene.environment = mundo.entorno.texture; }
    }

    // Trabajo pesado y único por mundo. Se reparte entre fotogramas durante la carga;
    // sin `ceder`, termina antes del siguiente fotograma.
    async function preparar(S, mundo, ceder, alProgresar) {
        if (mundo.generacionGpu !== undefined && mundo.generacionGpu !== generacion) { mundo.preparado = false; mundo.entorno = null; }
        mundo.generacionGpu = generacion;
        if (!mundo.realista || mundo.preparado) return;
        const cielo = mundo.cieloVolumetrico, calidad = calidadCielo(S);
        const listo = await cielo.preparar(S.renderer, S.camera, calidad, ceder, alProgresar);
        if (listo) mundo.paisaje.conectarCielo(cielo.uniforms, window.CieloVolumetricoCondor.CONSULTA);
        crearEntorno(S, mundo);
        mundo.preparado = true;
        if (previo && previo.mundo === mundo && mundo.entorno) S.scene.environment = mundo.entorno.texture;
    }

    function entrar(S, mundo) {
        const T = S.THREE, L = S.luces, sol = L.sol;
        if (!previo) previo = { entorno: S.scene.environment, exposicion: S.renderer.toneMappingExposure, sombra: sol && sol.castShadow };
        previo.mundo = mundo;
        ctx.velocidad = ctx.dano = ctx.desmayo = ctx.destello = 0; ctx.sol.libre = 1; ctx.sinRayos = !!mundo.orbita;
        if (!mundo.realista) {
            ctx.etalonaje = mundo.bioma.espacio ? 5 : undefined; ctx.sol.direccion = SOL_ORBITA; ctx.sol.color = [1, .94, .86];
            if (!mundo.orbita) return;
            // Vacío: un sol duro, sin aire que lo suavice, y el azul del planeta desde abajo.
            crearEntorno(S, mundo);
            S.scene.background = new T.Color(0, 0, 0); S.scene.fog = null;
            sol.color.setRGB(1, .95, .88); sol.intensity = 3.4;
            if (L.ambiente) { L.ambiente.color.setRGB(.05, .06, .10); L.ambiente.groundColor.setRGB(.16, .34, .62); L.ambiente.intensity = .85; }
            if (L.relleno) { L.relleno.color.setRGB(.4, .6, 1); L.relleno.intensity = .12; }
            if (mundo.entorno) S.scene.environment = mundo.entorno.texture;
            encuadrarSombra(sol);
            return;
        }
        const p = window.LuzCieloCondor.paleta(mundo), tope = Math.max(...p.luz);
        ctx.etalonaje = mundo.titicaca ? 'titicaca' : mundo.idBioma; ctx.sol.direccion = mundo.direccionSol; ctx.sol.color = p.luz.map(v => v / tope);
        S.scene.background = new T.Color(...p.horizonte);
        const n = new T.Color(...p.horizonte); S.scene.fog = new T.FogExp2(n, p.bruma * 1.15);
        sol.color.setRGB(p.luz[0] / tope, p.luz[1] / tope, p.luz[2] / tope); sol.intensity = tope * .92;
        if (L.ambiente) { L.ambiente.color.setRGB(...p.ambiente); L.ambiente.groundColor.setRGB(...p.suelo); L.ambiente.intensity = mundo.entorno ? .42 : .9; }
        if (L.relleno) { L.relleno.color.setRGB(...p.ambiente); L.relleno.intensity = .22; }
        S.renderer.toneMappingExposure = p.exposicion;
        if (mundo.entorno) S.scene.environment = mundo.entorno.texture;
        // Sombra propia y nítida sobre el avión: el mapa entero cubre 40 m alrededor del piloto.
        encuadrarSombra(sol);
    }
    function encuadrarSombra(sol) {
        const c = sol.shadow.camera; c.left = c.bottom = -20; c.right = c.top = 20; c.near = 5; c.far = 130; c.updateProjectionMatrix();
        sol.shadow.bias = -.0004; sol.shadow.normalBias = .03; sol.castShadow = true;
    }

    // Sigue al piloto cada fotograma. `estado`: { yo, pilotos, velocidad, dano, desmayo, destello, altura(x,z) }
    function seguir(S, mundo, dt, estado) {
        const yo = estado.yo, k = 1 - Math.exp(-6 * dt);
        ctx.velocidad += ((estado.velocidad || 0) - ctx.velocidad) * k;
        ctx.dano += ((estado.dano || 0) - ctx.dano) * k;
        ctx.desmayo += ((estado.desmayo || 0) - ctx.desmayo) * (1 - Math.exp(-2.4 * dt));
        ctx.destello = estado.destello || 0;
        if (mundo.orbita) mundo.orbita.actualizar(dt, S.camera, S.calidadGrafica());
        if (!(mundo.realista || mundo.orbita) || !yo) return;
        const sol = S.luces.sol, d = mundo.direccionSol || SOL_ORBITA;
        sol.target.position.copy(yo.pos); sol.target.updateMatrixWorld();
        sol.position.set(yo.pos.x + d[0] * 70, yo.pos.y + d[1] * 70, yo.pos.z + d[2] * 70);
        if (mundo.orbita) return;
        const cerca = estado.pilotos.filter(p => !p.muerto).sort((a, b) => a.pos.distanceToSquared(S.camera.position) - b.pos.distanceToSquared(S.camera.position)).slice(0, 4);
        mundo.paisaje.sombrear(cerca.map(p => ({ x: p.pos.x, y: p.pos.y, z: p.pos.z, radio: 9.5 })));
        // ¿Hay una montaña entre la cámara y el sol? Entonces no hay destello de lente.
        relojLinea -= dt;
        if (relojLinea <= 0) {
            relojLinea = .15; const c = S.camera.position; let libre = 1;
            for (let s = 60; s < 2600; s *= 1.4) if (estado.altura(c.x + d[0] * s, c.z + d[2] * s) > c.y + d[1] * s) { libre = 0; break; }
            ctx.sol.libre = libre;
        }
    }

    function salir(S) {
        if (!previo) return;
        S.scene.environment = previo.entorno; S.renderer.toneMappingExposure = previo.exposicion;
        if (S.luces.sol) S.luces.sol.castShadow = previo.sombra;
        previo = null;
    }
    return { preparar, restaurar, entrar, seguir, salir, porSoftware, contexto: () => ctx, activo: () => !!previo };
})();
