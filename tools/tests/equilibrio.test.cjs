const test=require('node:test'),assert=require('node:assert/strict');
const E=require('../../CondorTactico/wwwroot/js/equilibrio.js'),F=require('../../CondorTactico/wwwroot/js/flota.js');
test('Control del cielo reparte dieciséis aviones entre cuatro roles y excluye las compras',()=>{
    const conteo={};
    for(const id of F.ids){
        const base=E.nave(id);conteo[base.rol]=(conteo[base.rol]||0)+1;
        const otra=E.nave(id,{vida:99999,velocidad:999,cadencia:999});
        assert.deepEqual(otra,base);assert.equal(base.factorVel,1);assert.equal(base.factorCadencia,1);
        base.perfil.max=1;assert.notEqual(E.nave(id).perfil.max,1);assert.equal(F.perfilesArena[id].max>100,true);
    }
    assert.deepEqual(Object.values(conteo),[4,4,4,4]);
    assert.equal(E.poder('PODER_FENIX'),'PODER_EMP');assert.equal(E.poder('PODER_SALTO'),'PODER_SALTO');
});
test('presupuesto de fuego mantiene el tiempo teórico de derribo entre tres y ocho segundos',()=>{
    for(const atacante of F.ids)for(const defensor of F.ids){
        const a=E.nave(atacante),d=E.nave(defensor),dps=a.dano*a.perfil.laseres/a.perfil.cadencia;
        const ttk=(d.vidaMax+d.escudoMax)/dps;
        assert(ttk>=3&&ttk<=8,`${atacante} contra ${defensor}: ${ttk}`);
    }
});
