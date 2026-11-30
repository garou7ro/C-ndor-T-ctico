// Partitura original Kuntur. Pads analógicos, cuerdas suaves y percusión sintetizada;
// comparte compositor entre reproducción y muestras OfflineAudioContext. Sin pistas externas.
window.MusicaCondor = (() => {
    'use strict';
    const PERFILES = Object.freeze({hangar:{bpm:68,compas:16},combate:{bpm:100,compas:8},peligro:{bpm:112,compas:8},victoria:{bpm:80,compas:8}});
    const ACORDES = [[50,57,64],[46,53,60],[48,55,62],[45,52,59]];
    const RESOLUCION = [[48,55,62],[46,53,60],[50,57,64],[50,57,66]];
    const hz = midi => 440*Math.pow(2,(midi-69)/12);
    let contexto,mezcla,reloj,actual,escenaActual='hangar',volumen=.25,silencio=false;

    function crearMezcla(ctx,nivel) {
        const master=ctx.createGain(),compresor=ctx.createDynamicsCompressor(),entrada=ctx.createGain();
        compresor.threshold.value=-20;compresor.knee.value=14;compresor.ratio.value=3;
        compresor.attack.value=.012;compresor.release.value=.32;
        entrada.connect(compresor);compresor.connect(master);master.connect(ctx.destination);master.gain.value=nivel*.7;
        // Una red difusa y filtrada para toda la música; realimentación siempre menor que uno.
        const envio=ctx.createGain(),retardo=ctx.createDelay(1),amortiguacion=ctx.createBiquadFilter(),retorno=ctx.createGain();
        envio.gain.value=.14;retardo.delayTime.value=.31;amortiguacion.type='lowpass';amortiguacion.frequency.value=1600;retorno.gain.value=.22;
        entrada.connect(envio);envio.connect(retardo);retardo.connect(amortiguacion);amortiguacion.connect(retorno);retorno.connect(retardo);amortiguacion.connect(compresor);
        const onda = armonicos => ctx.createPeriodicWave(new Float32Array(armonicos.length),new Float32Array(armonicos),{disableNormalization:false});
        const ondas={pad:onda([0,1,.28,.12,.065,.025,.012]),cuerda:onda([0,1,.44,.24,.13,.08,.045,.022,.012]),motivo:onda([0,1,.18,.045,.016])};
        const ruido=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate),datos=ruido.getChannelData(0);
        let semilla=73021;for(let i=0;i<datos.length;i++){semilla=(Math.imul(1664525,semilla)+1013904223)>>>0;datos[i]=semilla/2147483648-1;}
        const voces=new Set(),buses=new Set();let liberada=false;
        const admitir=(t,cantidad)=>!liberada&&[...voces].filter(v=>v.fin>t).length+cantidad<=40;
        function conectar(bus,fuentes,nodos,t,fin){
            let pendientes=fuentes.length;
            fuentes.forEach(source=>{
                const voz={source,inicio:t,fin,bus};voces.add(voz);bus.voces.add(voz);
                source.onended=()=>{voces.delete(voz);bus.voces.delete(voz);source.disconnect();if(--pendientes===0)nodos.forEach(n=>n.disconnect());if(bus.retirado&&!bus.voces.size){bus.gain.disconnect();buses.delete(bus);}};
                source.start(t);source.stop(fin);
            });
        }
        function envolvente(g,t,ataque,sostener,salida,ganancia){
            g.setValueAtTime(0,t);g.linearRampToValueAtTime(ganancia,t+ataque);
            g.linearRampToValueAtTime(ganancia*.75,t+ataque+sostener);g.linearRampToValueAtTime(0,t+ataque+sostener+salida);
            return t+ataque+sostener+salida+.02;
        }
        function tono(bus,midi,t,tipo,duracion,ganancia){
            const pad=tipo==='pad',cantidad=pad?2:1;if(!admitir(t,cantidad))return;
            const filtro=ctx.createBiquadFilter(),amp=ctx.createGain();filtro.type='lowpass';filtro.frequency.value=pad?1100:tipo==='bajo'?420:tipo==='motivo'?1600:2300;filtro.Q.value=.5;
            const ataque=pad?.8:tipo==='cuerda'?.055:tipo==='motivo'?.14:.035,salida=pad?1.2:tipo==='motivo'?.9:tipo==='bajo'?.18:.18;
            const fin=envolvente(amp.gain,t,ataque,Math.max(.02,duracion-ataque),salida,ganancia);
            filtro.connect(amp);
            const panorama=ctx.createStereoPanner&&tipo!=='bajo'?ctx.createStereoPanner():null;
            if(panorama){panorama.pan.value=(midi%2?1:-1)*(pad?.28:.12);amp.connect(panorama);panorama.connect(bus.gain);}else amp.connect(bus.gain);
            const fuentes=[];for(let i=0;i<cantidad;i++){
                const o=ctx.createOscillator();o.frequency.value=hz(midi);o.detune.value=pad?(i?4:-4):0;
                if(tipo==='bajo')o.type='sine';else o.setPeriodicWave(ondas[tipo]);o.connect(filtro);fuentes.push(o);
            }
            conectar(bus,fuentes,panorama?[filtro,amp,panorama]:[filtro,amp],t,fin);
        }
        function golpe(bus,t,fuerte,peligro){
            if(!admitir(t,2))return;
            const fuente=ctx.createBufferSource(),filtro=ctx.createBiquadFilter(),amp=ctx.createGain();fuente.buffer=ruido;filtro.type=fuerte?'lowpass':'bandpass';filtro.frequency.value=fuerte?420:1800;filtro.Q.value=.65;
            const duracion=fuerte?.28:.12,fin=envolvente(amp.gain,t,.008,.015,duracion,fuerte?.065:peligro?.021:.014);
            fuente.connect(filtro);filtro.connect(amp);amp.connect(bus.gain);conectar(bus,[fuente],[filtro,amp],t,fin);
            if(fuerte){const o=ctx.createOscillator(),g=ctx.createGain();o.type='sine';o.frequency.setValueAtTime(78,t);o.frequency.exponentialRampToValueAtTime(38,t+.18);const f=envolvente(g.gain,t,.006,.025,.26,.13);o.connect(g);g.connect(bus.gain);conectar(bus,[o],[g],t,f);}
        }
        function iniciar(tipo,t,fundido=.65){
            const gain=ctx.createGain(),bus={tipo,gain,voces:new Set(),paso:0,siguiente:t,retirado:false};
            gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(1,t+fundido);gain.connect(entrada);buses.add(bus);return bus;
        }
        function retirar(bus,t){
            if(!bus||bus.retirado)return;bus.retirado=true;
            if(bus.gain.gain.cancelAndHoldAtTime)bus.gain.gain.cancelAndHoldAtTime(t);else{bus.gain.gain.cancelScheduledValues(t);bus.gain.gain.setValueAtTime(bus.gain.gain.value,t);}
            bus.gain.gain.linearRampToValueAtTime(0,t+.65);
            for(const v of bus.voces){v.fin=Math.min(v.fin,t+.7);try{v.source.stop(v.fin);}catch(_){}}
            if(!bus.voces.size){bus.gain.disconnect();buses.delete(bus);}
        }
        function paso(bus){
            if(bus.retirado||liberada)return;
            const {tipo}=bus,p=PERFILES[tipo],n=bus.paso,t=bus.siguiente,pulso=60/p.bpm/2;
            const acorde=(tipo==='victoria'?RESOLUCION:ACORDES)[Math.floor(n/p.compas)%4];
            if(n%p.compas===0){
                acorde.forEach((nota,i)=>tono(bus,nota+(i?12:0),t,'pad',pulso*p.compas,.024));
                tono(bus,acorde[0]-12,t,'bajo',tipo==='hangar'?pulso*6:pulso*2,.07);
            }
            if(tipo==='hangar'){
                const posiciones=[0,6,10,14,18,22,26,30],i=posiciones.indexOf(n%32);
                if(i>=0)tono(bus,[74,76,81,79,77,74,72,76][i],t,'motivo',.95,.045);
            }else if(tipo==='victoria'){
                if(n%4===0)tono(bus,acorde[(n/4)%3|0]+24,t,'motivo',1.1,.04);
            }else{
                const peligro=tipo==='peligro';
                if(n%2===0||peligro)tono(bus,acorde[n%3]+12,t,'cuerda',pulso*.74,peligro?.028:.023);
                if(n%4===0&&n%p.compas!==0)tono(bus,acorde[0]-12,t,'bajo',pulso*1.5,.06);
                if(n%4===0)golpe(bus,t,true,peligro);else if(n%2===1)golpe(bus,t,false,peligro);
                const motivo={0:74,5:76,10:81,14:79,18:77,23:76,26:72};
                if(Object.hasOwn(motivo,n%32))tono(bus,motivo[n%32],t,'motivo',pulso*1.8,.035);
            }
            bus.paso++;bus.siguiente+=pulso;
        }
        function vaciar(t){for(const v of voces){v.fin=Math.min(v.fin,t);try{v.source.stop(v.fin);}catch(_){}}}
        function liberar(){if(liberada)return;liberada=true;vaciar(ctx.currentTime);for(const v of voces){v.source.disconnect();v.source.onended=null;}voces.clear();for(const b of buses)b.gain.disconnect();buses.clear();[entrada,envio,retardo,amortiguacion,retorno,compresor,master].forEach(n=>n.disconnect());}
        return {master,iniciar,retirar,paso,vaciar,liberar};
    }
    const audible=()=>!silencio&&volumen>0&&!document.hidden;
    function actualizarVolumen(){
        if(!contexto||!mezcla)return;
        mezcla.master.gain.setTargetAtTime(audible()?volumen*.7:0,contexto.currentTime,.09);
        if(!audible()){mezcla.vaciar(contexto.currentTime+.2);if(actual){actual.paso=0;actual.siguiente=contexto.currentTime+.04;}}
    }
    function programar(){
        if(!contexto||!mezcla||!actual)return;
        if(contexto.state!=='running'||!audible()){actual.siguiente=contexto.currentTime+.04;return;}
        if(actual.siguiente<contexto.currentTime-.05)actual.siguiente=contexto.currentTime+.04;
        let pasos=0;while(actual.siguiente<contexto.currentTime+.18&&pasos++<4)mezcla.paso(actual);
    }
    async function activar(){
        if(!audible())return;
        try{
            if(!contexto){const Clase=window.AudioContext||window.webkitAudioContext;if(!Clase)return;contexto=new Clase();mezcla=crearMezcla(contexto,0);actual=mezcla.iniciar(escenaActual,contexto.currentTime+.04);actualizarVolumen();reloj=setInterval(programar,80);}
            if(contexto.state==='suspended')await contexto.resume();
        }catch(_){/* El audio opcional nunca impide jugar. */}
    }
    function configurar(nivel,mute){volumen=Number.isFinite(nivel)?Math.max(0,Math.min(1,nivel)):.25;silencio=!!mute;actualizarVolumen();}
    function escena(tipo){
        if(!Object.hasOwn(PERFILES,tipo)||tipo===escenaActual)return;escenaActual=tipo;
        if(!contexto||!mezcla)return;
        mezcla.retirar(actual,contexto.currentTime);actual=mezcla.iniciar(tipo,contexto.currentTime+.04);
    }
    function detener(){clearInterval(reloj);reloj=undefined;if(mezcla)mezcla.liberar();const c=contexto;contexto=mezcla=actual=undefined;if(c)c.close().catch(()=>{});}
    // Escucha/QA explícita: mismo grafo y partitura, sin altavoces ni temporizadores.
    async function renderizarMuestra(tipo='hangar',segundos=10){
        if(!Object.hasOwn(PERFILES,tipo))throw new RangeError('Escena musical desconocida');
        if(!Number.isFinite(segundos)||segundos<1||segundos>30)throw new RangeError('Duración admitida: 1–30 segundos');
        const Clase=window.OfflineAudioContext||window.webkitOfflineAudioContext;if(!Clase)throw new Error('OfflineAudioContext no disponible');
        const ctx=new Clase(2,Math.ceil(segundos*44100),44100),m=crearMezcla(ctx,.6),bus=m.iniciar(tipo,.05);
        while(bus.siguiente<segundos-.15)m.paso(bus);m.master.gain.setTargetAtTime(0,Math.max(.1,segundos-.6),.12);
        try{return await ctx.startRendering();}finally{m.liberar();}
    }
    document.addEventListener('pointerdown',activar,{passive:true});document.addEventListener('keydown',activar);
    document.addEventListener('visibilitychange',()=>{actualizarVolumen();if(actual&&contexto){actual.paso=0;actual.siguiente=contexto.currentTime+.04;}});
    window.addEventListener('pagehide',detener);
    return Object.freeze({configurar,escena,activar,detener,renderizarMuestra});
})();
