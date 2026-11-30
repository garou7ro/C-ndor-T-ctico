const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');
test('atmósfera: shader real, capas por calidad y recursos liberados al salir', {timeout:90000},async()=>{
    const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
    try{
        const page=await browser.newPage(),errores=[];
        page.on('pageerror',e=>errores.push(e.message));page.on('console',e=>{if(e.type()==='error')errores.push(e.text());});
        await page.setContent('<html><body></body></html>');
        await page.addScriptTag({path:path.resolve(__dirname,'../../CondorTactico/wwwroot/lib/three.min.js')});
        await page.addScriptTag({path:path.resolve(__dirname,'../../CondorTactico/wwwroot/js/atmosfera.js')});
        const resultado=await page.evaluate(()=>{
            const T=THREE,renderer=new T.WebGLRenderer({antialias:false});renderer.setSize(640,360);document.body.appendChild(renderer.domElement);
            const escena=new T.Scene(),grupo=new T.Group(),camara=new T.PerspectiveCamera(60,640/360,.5,9000);
            escena.add(grupo);escena.background=new T.Color(0x91badd);escena.fog=new T.Fog(0xaed2ec,500,3400);
            const a=AtmosferaCondor.crear(T,{grupo,semilla:1,bioma:{nubes:.65,niebla:[0xaed2ec,500,3400]}});
            const banco=AtmosferaCondor.bancos(1)[0];camara.position.set(banco.x,banco.y,banco.z+800);camara.lookAt(banco.x,banco.y,banco.z);
            const muestras=[];
            for(const calidad of ['baja','media','alta','ultra']){
                a.actualizar(.1,camara,escena.fog,calidad,{});renderer.render(escena,camara);
                muestras.push({calidad,llamadas:renderer.info.render.calls,triangulos:renderer.info.render.triangles,...a.diagnostico()});
            }
            camara.position.set(banco.x,banco.y,banco.z);for(let i=0;i<60;i++)a.actualizar(1/60,camara,escena.fog,'alta',{reducirMovimiento:true});
            renderer.render(escena,camara);const interior={cerca:escena.fog.near,lejos:escena.fog.far,intensidad:a.diagnostico().intensidad};
            a.liberar();renderer.render(escena,camara);const fin={...renderer.info.memory,objetos:grupo.children.length,lejos:escena.fog.far};renderer.dispose();
            return {muestras,interior,fin};
        });
        assert.deepEqual(errores,[]);
        assert.deepEqual(resultado.muestras.map(x=>x.capas),[54,90,126,162]);
        for(const m of resultado.muestras){assert.equal(m.llamadas,1);assert.equal(m.triangulos,m.capas*2);}
        assert(resultado.interior.intensidad>.95);assert(resultado.interior.lejos>1000&&resultado.interior.lejos<1200);
        assert.equal(resultado.fin.objetos,0);assert.equal(resultado.fin.geometries,0);assert.equal(resultado.fin.lejos,3400);
    }finally{await browser.close();}
});
