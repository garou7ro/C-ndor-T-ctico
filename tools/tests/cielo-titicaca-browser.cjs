const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {abrirBanco}=require('../medir-rendimiento.cjs');
// La carga compila los programas en paralelo y descarta los de prueba. Si un material en uso conserva uno
// descartado, WebGL solo avisa por consola y el cielo desaparece: ni la lógica ni los errores de JS lo notan.
test('Titicaca: tras la carga el cielo se dibuja y ningún material usa programas descartados',{timeout:120000},async()=>{
    const banco=await abrirBanco({ancho:960,alto:540,calidad:'alta',perfil:'cinematico',gpu:'auto',transformar:(ruta,body)=>{
        // Con una avería simulada (CONDOR_AVERIA=1) esta prueba debe fallar.
        if(process.env.CONDOR_AVERIA&&ruta.endsWith(path.join('js','motor3d.js')))return body.toString().replace('if (!datos.currentProgram || descartados.has(datos.currentProgram) || variantes.some(p => descartados.has(p)))','if (!datos.currentProgram)');
        return body;
    }}),{page}=banco,avisos=[];
    page.on('console',m=>{if(/WebGL|deleted object/i.test(m.text())&&!/GPU stall/.test(m.text()))avisos.push(m.text());});
    try{
        await page.evaluate(()=>InterfazJuego.lanzarPartida('CampanaIntercepcion',2,{}));
        await page.waitForFunction(()=>Arena3D.diagnostico().operacion3d?.fase==='salida');await page.waitForTimeout(3500);
        const foto='data:image/png;base64,'+(await page.screenshot({clip:{x:300,y:80,width:560,height:70}})).toString('base64');
        const contraste=await page.evaluate(async src=>{
            const i=new Image();i.src=src;await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const g=c.getContext('2d');g.drawImage(i,0,0);
            const d=g.getImageData(0,0,c.width,c.height).data;let azul=0;for(let k=0;k<d.length;k+=4)if(d[k+2]>d[k]+18)azul++;return azul/(d.length/4);
        },foto);
        assert.deepEqual(avisos,[]);assert(contraste>.08,`el cielo debe tener azul visible (${(contraste*100).toFixed(1)} %)`);
        assert.deepEqual(banco.errores,[]);
    }finally{await banco.cerrar();}
});
