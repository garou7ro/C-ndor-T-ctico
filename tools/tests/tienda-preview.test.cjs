const test=require('node:test'),assert=require('node:assert/strict'),T=require('../../CondorTactico/wwwroot/lib/three.min.js');
const P=require('../../CondorTactico/wwwroot/js/tienda-preview.js'),V=require('../../CondorTactico/wwwroot/js/vista-articulo.js'),A=require('../../CondorTactico/wwwroot/js/arsenal.js');
test('comparativas de mejoras son copias y respetan el nivel máximo',()=>{
 const stats={vida:120,escudo:50,velocidad:21,cadencia:1};
 const esperados={MEJORA_BLINDAJE:['vida',140],MEJORA_ESCUDO:['escudo',65],MEJORA_MOTOR:['velocidad',23.1],MEJORA_CANON:['cadencia',1.15]};
 for(const [id,[clave,valor]]of Object.entries(esperados)){const p=P.plan({id},stats);assert.equal(p.stats[clave],valor);assert.equal(stats[clave],{vida:120,escudo:50,velocidad:21,cadencia:1}[clave]);assert(Object.isFrozen(p.stats));}
 const max=P.plan({id:'MEJORA_BLINDAJE'},{...stats,vida:220},5);assert.equal(max.stats.vida,220);assert.equal(max.nivelPrueba,5);assert(max.maximo);
 assert.equal(P.plan({id:'MEJORA_ECONOMIA'},stats,2).comparacion.despues,160);assert.equal(P.plan({id:'INEXISTENTE'},stats),null);
});
test('las trece demostraciones limpian recursos sin destruir el modelo ni dejar proyectiles prestados',()=>{
 const original=new T.Mesh(new T.BoxGeometry(2,.2,3),new T.MeshStandardMaterial()),arsenal=A.crear(T);let destruidos=0;
 original.geometry.addEventListener('dispose',()=>destruidos++);original.material.addEventListener('dispose',()=>destruidos++);
 const vista=V.crear(T,{modelo:()=>original,radio:()=>3,escudo:c=>new T.ShaderMaterial({uniforms:{color:{value:new T.Color(c)}},vertexShader:'void main(){gl_Position=vec4(position,1.);}',fragmentShader:'void main(){gl_FragColor=vec4(1.);}'}),proyectil:(...a)=>arsenal.obtener(...a),liberarProyectil:m=>arsenal.liberar(m),misil:()=>new T.Group(),liberarTemporal:()=>{},sonar:()=>{},especial:()=>{},disparo:()=>{},perfil:()=>({factorCadencia:1,laseres:2})});
 for(const id of [...P.poderes,...P.mejoras]){assert(vista.iniciar({id,nave:'NAVE_B2',color:0xff00ff,stats:{cadencia:1.15},nivelPrueba:1}));for(let i=0;i<45;i++)vista.actualizar(1/60,{reducirDestellos:true,reducirMovimiento:true});assert.equal(vista.diagnostico().id,id);assert(vista.diagnostico().proyectiles<=18);vista.detener();assert.equal(original.children.length,0);assert.equal(vista.diagnostico(),null);}
 assert.equal(destruidos,0);original.geometry.dispose();original.material.dispose();arsenal.destruir();
});
