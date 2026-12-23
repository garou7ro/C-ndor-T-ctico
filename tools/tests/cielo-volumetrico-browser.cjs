const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),os=require('node:os');
const {chromium}=require('playwright');
test('cielo volumétrico: GLSL real, cuatro presupuestos y conservación de objetos delante', {timeout:120000},async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
    try{
        const page=await browser.newPage({viewport:{width:1280,height:720}}),errores=[];
        page.on('pageerror',e=>errores.push(e.message));page.on('console',e=>{if(e.type()==='error')errores.push(e.text());});
        await page.setContent('<style>body{margin:0}</style>');
        await page.addScriptTag({path:path.resolve(__dirname,'../../CondorTactico/wwwroot/lib/three.min.js')});
        await page.addScriptTag({path:path.resolve(__dirname,'../../CondorTactico/wwwroot/js/luz-cielo.js')});await page.addScriptTag({path:path.resolve(__dirname,'../../CondorTactico/wwwroot/js/cielo-volumetrico.js')});
        const salida=await page.evaluate(()=>{
            const T=THREE,r=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});r.setSize(1280,720);r.outputEncoding=T.sRGBEncoding;r.toneMapping=T.ACESFilmicToneMapping;document.body.append(r.domElement);
            const escena=new T.Scene(),camara=new T.PerspectiveCamera(64,1280/720,.5,30000);camara.position.set(0,708.5,680);camara.lookAt(0,704,590);
            const cielo=CieloVolumetricoCondor.crear(T,{semilla:1074,titicaca:true,bioma:{nubes:.65}});escena.add(cielo.grupo);
            const objeto=new T.Mesh(new T.BoxGeometry(12,12,12),new T.MeshBasicMaterial({color:0xff0000,toneMapped:false}));objeto.position.set(0,704,580);escena.add(objeto);
            const muestras=[];
            for(const calidad of ['baja','media','alta','ultra']){cielo.actualizar(0,camara,{},calidad);r.render(escena,camara);muestras.push({...cielo.diagnostico(),draws:r.info.render.calls});}
            // La captura final usa la calidad real media, no ultra ni una cámara hacia el cenit.
            cielo.actualizar(0,camara,{},'media');r.render(escena,camara);
            const gl=r.getContext(),datos=new Uint8Array(1280*720*4);gl.readPixels(0,0,1280,720,gl.RGBA,gl.UNSIGNED_BYTE,datos);
            let rojos=0,claros=0,azules=0;
            for(let i=0;i<datos.length;i+=4){
                const y=Math.floor(i/4/1280);if(datos[i]>220&&datos[i+1]<50&&datos[i+2]<50)rojos++;
                if(y>420&&datos[i]>195&&datos[i+2]-datos[i]<25)claros++;
                if(y>420&&datos[i+2]-datos[i]>40)azules++;
            }
            window.__cielo={r,escena,camara,cielo,objeto};return {muestras,rojos,claros,azules,programas:r.info.programs.length};
        });
        await page.screenshot({path:path.join(os.tmpdir(),'condor-cielo-volumetrico.png')});
        assert.deepEqual(errores,[]);assert.deepEqual(salida.muestras.map(m=>m.pasos),[12,18,26,36]);assert(salida.rojos>500,'las nubes del fondo no borran la geometría del primer plano');
        assert(salida.claros>500,'la cámara frontal debe ver masas de nube iluminadas');
        assert(salida.azules>500,'los bancos deben conservar huecos azules y no formar una pared gris');
        for(const m of salida.muestras)assert.equal(m.draws,2);
        const fin=await page.evaluate(()=>{const {r,escena,camara,cielo,objeto}=window.__cielo;cielo.liberar();escena.remove(objeto);objeto.geometry.dispose();objeto.material.dispose();r.render(escena,camara);const m={...r.info.memory};r.dispose();return m;});
        assert.equal(fin.geometries,0);assert.equal(fin.textures,0);
    }finally{await browser.close();}
});
