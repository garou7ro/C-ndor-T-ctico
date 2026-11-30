// Render de escucha del compositor real en OfflineAudioContext; nunca abre altavoces.
// CHROMIUM_PATH permite usar Edge instalado. Cada salida es nueva: no sobrescribe muestras.
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require('playwright');
async function renderizar(directorio){
    const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
    try{
        const page=await browser.newPage(),errores=[];
        page.on('pageerror',e=>errores.push(e.message));page.on('console',m=>{if(m.type()==='error')errores.push(m.text());});
        await page.setContent('<!doctype html><title>Muestras originales Kuntur</title>');
        await page.addScriptTag({path:path.resolve(__dirname,'../CondorTactico/wwwroot/js/musica.js')});
        await fs.mkdir(directorio,{recursive:true});const informes=[];
        for(const tipo of ['hangar','combate','peligro','victoria']){
            const datos=await page.evaluate(async tipo=>{
                const buffer=await MusicaCondor.renderizarMuestra(tipo,10),n=buffer.length,canales=buffer.numberOfChannels;
                const bytes=new Uint8Array(44+n*canales*2),v=new DataView(bytes.buffer),str=(p,s)=>{for(let i=0;i<s.length;i++)v.setUint8(p+i,s.charCodeAt(i));};
                str(0,'RIFF');v.setUint32(4,bytes.length-8,true);str(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,canales,true);v.setUint32(24,buffer.sampleRate,true);v.setUint32(28,buffer.sampleRate*canales*2,true);v.setUint16(32,canales*2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,bytes.length-44,true);
                const ondas=Array.from({length:canales},(_,i)=>buffer.getChannelData(i));let pico=0,suma=0,invalidas=0,recortadas=0,delta=0;
                for(let i=0;i<n;i++)for(let c=0;c<canales;c++){const x=ondas[c][i];if(!Number.isFinite(x))invalidas++;pico=Math.max(pico,Math.abs(x));suma+=x*x;if(Math.abs(x)>=.99)recortadas++;if(i)delta=Math.max(delta,Math.abs(x-ondas[c][i-1]));v.setInt16(44+(i*canales+c)*2,Math.round(Math.max(-1,Math.min(1,x))*32767),true);}
                let binary='';for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));
                return {wav:btoa(binary),tipo,segundos:n/buffer.sampleRate,canales,sampleRate:buffer.sampleRate,pico,rms:Math.sqrt(suma/(n*canales)),invalidas,recortadas,maxDelta:delta};
            },tipo);
            const {wav,...informe}=datos;if(informe.invalidas||informe.recortadas||informe.pico>.9||informe.rms<.002)throw new Error('Señal fuera de límites: '+JSON.stringify(informe));
            const destino=path.join(directorio,`kuntur-${tipo}.wav`);await fs.writeFile(destino,Buffer.from(wav,'base64'),{flag:'wx'});informes.push({...informe,archivo:destino});
        }
        if(errores.length)throw new Error(errores.join('\n'));
        await fs.writeFile(path.join(directorio,'musica-informe.json'),JSON.stringify({origen:'OfflineAudioContext, mismo compositor del juego, nivel de escucha 60%. Sin reproducción automática.',muestras:informes},null,2)+'\n',{flag:'wx'});
        return informes;
    }finally{await browser.close();}
}
if(require.main===module){const directorio=process.argv[2];if(!directorio)throw new Error('Indica una carpeta nueva para las cuatro muestras WAV.');renderizar(path.resolve(directorio)).then(r=>console.log(JSON.stringify(r,null,2))).catch(e=>{console.error(e.message);process.exitCode=1;});}
module.exports={renderizar};
