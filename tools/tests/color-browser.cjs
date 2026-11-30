const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
test('color lineal se convierte una sola vez a sRGB tanto directo como en composición', {timeout:90000},async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const p=await browser.newPage(),errores=[];p.on('pageerror',e=>errores.push(e.message));await p.setContent('<body></body>');
  await p.addScriptTag({path:path.resolve(__dirname,'../../CondorTactico/wwwroot/lib/three.min.js')});
  await p.addScriptTag({path:path.resolve(__dirname,'../../CondorTactico/wwwroot/js/cinematica.js')});
  const muestras=await p.evaluate(()=>{
   const T=THREE,r=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});r.setSize(64,64);r.outputEncoding=T.sRGBEncoding;
   const escena=new T.Scene(),cam=new T.Camera(),material=new T.MeshBasicMaterial({color:new T.Color(.18,.18,.18),toneMapped:false}),geometria=new T.PlaneGeometry(2,2);escena.add(new T.Mesh(geometria,material));
   const c=CinematicaCondor.crear(r),leer=()=>{const b=new Uint8Array(4),gl=r.getContext();gl.readPixels(32,32,1,1,gl.RGBA,gl.UNSIGNED_BYTE,b);return[...b];},salida=[];
   for(const calidad of ['baja','media','alta']){c.configurar({calidadGrafica:calidad,intensidadCinematica:1,reducirDestellos:true});c.renderizar(escena,cam);salida.push({calidad,pixel:leer()});}
   c.destruir();geometria.dispose();material.dispose();r.dispose();return salida;
  });
  assert.deepEqual(errores,[]);for(const m of muestras)for(const canal of m.pixel.slice(0,3))assert(canal>=115&&canal<=120,JSON.stringify(m));
  assert(Math.abs(muestras[0].pixel[0]-muestras[1].pixel[0])<=2,'el posprocesado no omite ni duplica gamma');
 }finally{await browser.close();}
});
