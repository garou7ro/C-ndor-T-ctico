// Carga reproducible de la autoridad. No mide GPU ni sustituye pruebas humanas de equilibrio.
const {performance}=require('node:perf_hooks'),fs=require('node:fs'),os=require('node:os');
const C=require('../CondorTactico/wwwroot/js/control-cielo.js'),F=require('../CondorTactico/wwwroot/js/flota.js'),P=require('../CondorTactico/wwwroot/js/protocolo-control.js');
const resultados=[];
for(const mapa of C.mapas){
 const c=C.crear({mapa:mapa.id});for(let i=0;i<4;i++)c.unir({nombre:'IA '+i,nave:F.ids[(mapa.id*4+i)%16],bot:true});
 const tiempos=[],inicio=performance.now();let maxBalas=0,maxBytes=0,foto;
 for(let i=0;i<60*394;i++){const t=performance.now();c.paso();tiempos.push((performance.now()-t)*1000);if(i%3===0){foto=c.foto();maxBalas=Math.max(maxBalas,foto.proyectiles.length);maxBytes=Math.max(maxBytes,P.codificar(foto).byteLength);}if(foto?.fase==='final')break;}
 tiempos.sort((a,b)=>a-b);foto=c.foto();resultados.push({mapa:mapa.nombre,pasos:tiempos.length,segundosCPU:Math.round((performance.now()-inicio)*1000)/1e6,mediaPasoMicrosegundos:tiempos.reduce((a,b)=>a+b,0)/tiempos.length,p95PasoMicrosegundos:tiempos[Math.ceil(tiempos.length*.95)-1],maxBalas,maxBytesEstado:maxBytes,fin:foto.motivo,puntos:foto.puntos,pilotos:foto.pilotos.map(p=>({nave:p.nave,bajas:p.bajas,muertes:p.muertes,segundosZona:p.segundosZona}))});
}
const informe={fecha:new Date().toISOString(),node:process.version,plataforma:process.platform,cpu:os.cpus()[0]?.model,resultados,alcance:'Simulación determinista de cuatro IA. Tiempos de CPU de este equipo; no representa FPS, latencia de red ni equilibrio con jugadores.'};
const texto=JSON.stringify(informe,null,2);const i=process.argv.indexOf('--salida');if(i>=0)fs.writeFileSync(process.argv[i+1],texto+'\n');else process.stdout.write(texto+'\n');
