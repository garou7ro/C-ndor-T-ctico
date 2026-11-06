// El cliente, el trabajador y el servidor ejecutan exactamente la misma física de vuelo.
(function (r, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else r.VueloCondor = f(); })(typeof window !== 'undefined' ? window : globalThis, function () {
    'use strict';
    function crear(THREE, PIL) {
        const DURACION_TONEL = .55, limitar = (v,a,b) => Math.max(a,Math.min(b,v));
        const V = {fwd:new THREE.Vector3(),up:new THREE.Vector3(),der:new THREE.Vector3(),obj:new THREE.Vector3(),cruz:new THREE.Vector3(),q:new THREE.Quaternion(),EJE_X:new THREE.Vector3(1,0,0),EJE_Y:new THREE.Vector3(0,1,0)};
    function simular(e, ent, dt) {
        const P = e.perfil;
        const fwd = V.fwd.set(0, 0, -1).applyQuaternion(e.quat);

        // 1. Giro respecto a la vertical del mundo: A/D siempre giran a la izquierda/derecha en pantalla
        const agil = PIL.factorGiro(e);
        V.q.setFromAxisAngle(V.EJE_Y, -ent.giro * P.giro * agil * dt);
        e.quat.premultiply(V.q);

        // 2. Cabeceo alrededor del ala (eje X local)
        V.q.setFromAxisAngle(V.EJE_X, ent.cabeceo * P.cabeceo * agil * dt);
        e.quat.multiply(V.q);

        // 3. Alabeo: manual (Q/E) o inclinación automática según el giro; también endereza si vuela invertido
        fwd.set(0, 0, -1).applyQuaternion(e.quat);
        const arriba = V.up.set(0, 1, 0).applyQuaternion(e.quat);
        if (e.tonel > 0) {
            const paso = (Math.PI * 2 / DURACION_TONEL) * dt * e.dirTonel;
            V.q.setFromAxisAngle(fwd, paso);
            e.quat.premultiply(V.q);
        } else if (ent.alabeo !== 0) {
            V.q.setFromAxisAngle(fwd, ent.alabeo * P.alabeo * dt);
            e.quat.premultiply(V.q);
        } else if (Math.abs(fwd.y) < 0.93) {
            // Vertical "ideal": el arriba del mundo sin la componente del morro, inclinado hacia el giro
            const obj = V.obj.copy(V.EJE_Y).addScaledVector(fwd, -fwd.y).normalize();
            V.q.setFromAxisAngle(fwd, ent.giro * 0.85);
            obj.applyQuaternion(V.q);
            V.cruz.crossVectors(arriba, obj);
            const ang = Math.atan2(V.cruz.dot(fwd), arriba.dot(obj));
            V.q.setFromAxisAngle(fwd, limitar(ang, -1.2, 1.2) * 3.4 * dt);
            e.quat.premultiply(V.q);
        }

        // 4. Asistencia suave: sin cabeceo, el morro tiende a nivelarse si está casi horizontal
        if (ent.cabeceo === 0 && Math.abs(fwd.y) < 0.35 && e.tonel <= 0) {
            const der = V.der.set(1, 0, 0).applyQuaternion(e.quat);
            V.q.setFromAxisAngle(der, -Math.asin(fwd.y) * 0.7 * dt);
            e.quat.premultiply(V.q);
        }
        e.quat.normalize();
        fwd.set(0, 0, -1).applyQuaternion(e.quat);

        // 5. Energía compartida, conservación de velocidad y coste del giro.
        PIL.actualizar(e, ent, fwd.y, dt);

        // 6. Avance (+ desplazamiento lateral durante el tonel)
        e.pos.addScaledVector(fwd, e.vel * dt);
        if (e.tonel > 0) {
            const prog = 1 - e.tonel / DURACION_TONEL;
            const der = V.der.set(1, 0, 0).applyQuaternion(e.quat);
            der.y = 0; der.normalize();
            e.pos.addScaledVector(der, e.dirTonel * 55 * (1 - prog) * dt);
            e.tonel = Math.max(0, e.tonel - dt);
        }
        if (e.cooldownTonel > 0) e.cooldownTonel = Math.max(0, e.cooldownTonel - dt);
    }

    function tonel(p, direccion) {
        if(p.muerto||p.tonel>0||p.cooldownTonel>0||!PIL.gastarTonel(p)) return false;
        p.evasionRegistrada=false; p.dirTonel=direccion||1; p.tonel=DURACION_TONEL;
        p.cooldownTonel=p.perfil.cdTonel+DURACION_TONEL;
        return true;
    }

    return Object.freeze({simular,tonel});
    }
    return Object.freeze({crear});
});
