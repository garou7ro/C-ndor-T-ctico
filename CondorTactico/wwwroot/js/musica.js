// Partitura original Kuntur: zampoña, charango, cuerdas, bombo leguero y chajchas, todo sintetizado.
// La escena decide el tema y la intensidad del combate añade o quita instrumentos;
// comparte compositor entre reproducción y muestras OfflineAudioContext. Sin pistas externas.
window.MusicaCondor = (() => {
    'use strict';
    const PERFILES = Object.freeze({hangar:{bpm:72,compas:16},vuelo:{bpm:92,compas:8},combate:{bpm:116,compas:8},peligro:{bpm:126,compas:8},as:{bpm:132,compas:8},victoria:{bpm:92,compas:8}});
    // Re menor y su relativa mayor. Dos vueltas armónicas por tema evitan el bucle corto.
    const VUELTAS = {
        hangar:[[50,57,65],[46,53,62],[53,60,69],[48,55,64],[50,57,65],[43,50,58],[46,53,62],[45,52,61]],
        vuelo:[[53,60,69],[48,55,64],[50,57,65],[46,53,62],[53,60,69],[48,55,64],[46,53,62],[48,55,64]],
        combate:[[50,57,65],[50,57,65],[46,53,62],[48,55,64],[50,57,65],[43,50,58],[46,53,62],[45,52,61]],
        victoria:[[46,53,62],[48,55,64],[50,57,66],[50,57,66]]
    };
    // [paso, nota, duración en pasos]; cada frase ocupa cuatro compases y descansa en la siguiente vuelta.
    const FRASES = {
        hangar:[[[2,74,3],[6,77,2],[8,81,5],[14,79,2],[16,77,3],[20,74,6],[34,77,2],[36,79,2],[38,81,2],[40,84,5],[46,81,2],[48,79,4],[52,76,8]],[[4,81,3],[8,79,2],[10,77,2],[12,74,6],[24,72,2],[26,74,5],[36,74,2],[38,77,2],[40,79,3],[44,77,2],[46,74,2],[48,73,3],[52,69,8]]],
        vuelo:[[[0,77,2],[2,81,2],[4,84,3],[8,84,1],[9,86,1],[10,84,2],[12,79,3],[16,81,2],[18,77,2],[20,74,3],[24,77,1],[25,79,1],[26,77,2],[28,74,3]],[[0,81,3],[4,77,2],[6,81,1],[8,79,4],[14,76,1],[16,77,3],[20,74,3],[24,74,1],[25,77,1],[26,79,5]]],
        combate:[[[0,74,1],[1,77,1],[2,81,2],[5,79,1],[6,77,1],[8,74,2],[11,72,1],[12,74,3],[16,77,1],[17,79,1],[18,81,2],[21,84,1],[22,81,1],[24,79,2],[27,76,1],[28,79,3]],[[0,81,2],[3,79,1],[4,77,2],[7,74,1],[8,77,2],[11,74,1],[12,70,3],[16,74,2],[19,77,1],[20,81,2],[23,79,1],[24,76,2],[27,73,1],[28,69,3]]],
        victoria:[[[0,74,1],[1,77,1],[2,82,2],[4,79,1],[5,82,1],[6,84,2],[8,81,2],[10,84,1],[11,86,5],[18,81,2],[20,78,2],[22,81,1],[23,86,6]]]
    };
    const hz = midi => 440*Math.pow(2,(midi-69)/12);
    let contexto,mezcla,reloj,actual,escenaActual='hangar',volumen=.25,silencio=false,fuerza=.5;

    function crearMezcla(ctx,nivel) {
        const master=ctx.createGain(),compresor=ctx.createDynamicsCompressor(),entrada=ctx.createGain();
        compresor.threshold.value=-20;compresor.knee.value=14;compresor.ratio.value=3;
        compresor.attack.value=.012;compresor.release.value=.32;
        entrada.connect(compresor);compresor.connect(master);master.connect(ctx.destination);master.gain.value=nivel*.7;
        // Una red difusa y filtrada para toda la música; realimentación siempre menor que uno.
        const envio=ctx.createGain(),retardo=ctx.createDelay(1),amortiguacion=ctx.createBiquadFilter(),retorno=ctx.createGain();
        envio.gain.value=.14;retardo.delayTime.value=.31;amortiguacion.type='lowpass';amortiguacion.frequency.value=1600;retorno.gain.value=.22;
        entrada.connect(envio);envio.connect(retardo);retardo.connect(amortiguacion);amortiguacion.connect(retorno);retorno.connect(retardo);amortiguacion.connect(compresor);
        // Sala de cola larga y oscura; donde no exista convolución queda la red de retardo.
        let sala=null,vueltaSala=null;
        if(ctx.createConvolver){
            sala=ctx.createConvolver();vueltaSala=ctx.createGain();vueltaSala.gain.value=.55;const n=Math.round(ctx.sampleRate*2.8),ir=ctx.createBuffer(2,n,ctx.sampleRate);
            for(let c=0;c<2;c++){const d=ir.getChannelData(c);let x=4177+c*991,y=0;for(let i=0;i<n;i++){x=(Math.imul(1664525,x)+1013904223)>>>0;const t=i/ctx.sampleRate;y+=((x/2147483648-1)-y)*(.08+.5*Math.exp(-t*3));d[i]=y*Math.exp(-t*2.3)*Math.min(1,t*60)*.5;}}
            sala.buffer=ir;sala.connect(vueltaSala);vueltaSala.connect(compresor);
        }
        const onda = armonicos => ctx.createPeriodicWave(new Float32Array(armonicos.length),new Float32Array(armonicos),{disableNormalization:false});
        const ondas={pad:onda([0,1,.28,.12,.065,.025,.012]),cuerda:onda([0,1,.44,.24,.13,.08,.045,.022,.012]),motivo:onda([0,1,.05,.17,.015,.045])};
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
            const pad=tipo==='pad',doble=pad||tipo==='charango',flauta=tipo==='motivo',cantidad=doble?2:1;if(!admitir(t,cantidad+(flauta?1:0)))return;
            const filtro=ctx.createBiquadFilter(),amp=ctx.createGain();filtro.type='lowpass';filtro.Q.value=.5;
            const brillo={pad:820+fuerza*700,bajo:520,motivo:2600,charango:4200,cuerda:1500+fuerza*1500}[tipo];filtro.frequency.value=brillo;
            const ataque={pad:.9,bajo:.012,motivo:.05,charango:.004,cuerda:.02}[tipo],salida={pad:1.4,bajo:.16,motivo:.22,charango:.12,cuerda:.10}[tipo];
            let fin;
            if(tipo==='charango'){amp.gain.setValueAtTime(0,t);amp.gain.linearRampToValueAtTime(ganancia,t+ataque);amp.gain.exponentialRampToValueAtTime(ganancia*.02,t+duracion);amp.gain.linearRampToValueAtTime(0,t+duracion+.03);fin=t+duracion+.05;filtro.frequency.setValueAtTime(brillo,t);filtro.frequency.exponentialRampToValueAtTime(900,t+duracion);}
            else fin=envolvente(amp.gain,t,ataque,Math.max(.02,duracion-ataque),salida,ganancia);
            filtro.connect(amp);
            const panorama=ctx.createStereoPanner&&tipo!=='bajo'?ctx.createStereoPanner():null,extra=[];
            const ultimo=panorama||amp;if(panorama){panorama.pan.value=flauta?.12:tipo==='charango'?-.38:(midi%2?1:-1)*(pad?.45:.30);amp.connect(panorama);}
            ultimo.connect(bus.gain);
            if(sala){const e=ctx.createGain();e.gain.value={pad:.5,bajo:.04,motivo:.65,charango:.30,cuerda:.28}[tipo];ultimo.connect(e);e.connect(bus.sala);extra.push(e);}
            const fuentes=[];for(let i=0;i<cantidad;i++){
                const o=ctx.createOscillator(),f=hz(midi);
                // La zampoña ataca un poco por debajo de la nota y se asienta, como un soplo real.
                if(flauta){o.frequency.setValueAtTime(f*.978,t);o.frequency.linearRampToValueAtTime(f,t+.07);if(duracion>.5){o.frequency.linearRampToValueAtTime(f*1.006,t+duracion*.7);o.frequency.linearRampToValueAtTime(f*.997,t+duracion);}}else o.frequency.value=f;
                o.detune.value=doble?(i?6:-6):0;
                if(tipo==='bajo')o.type='triangle';else o.setPeriodicWave(ondas[tipo==='charango'?'cuerda':tipo]);o.connect(filtro);fuentes.push(o);
            }
            if(flauta){const soplo=ctx.createBufferSource(),bp=ctx.createBiquadFilter(),g=ctx.createGain();soplo.buffer=ruido;soplo.loop=true;bp.type='bandpass';bp.frequency.value=hz(midi)*2;bp.Q.value=1.1;
                g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(ganancia*.75,t+.025);g.gain.linearRampToValueAtTime(ganancia*.16,t+.16);g.gain.linearRampToValueAtTime(0,t+duracion+.12);soplo.connect(bp);bp.connect(g);g.connect(ultimo);fuentes.push(soplo);extra.push(bp,g);}
            conectar(bus,fuentes,[filtro,amp,...(panorama?[panorama]:[]),...extra],t,fin);
        }
        const rasgueo=(bus,acorde,t,g,sube)=>{const n=[acorde[0]+24,acorde[1]+12,acorde[2]+12];(sube?n.reverse():n).forEach((m,i)=>tono(bus,m,t+i*.013,'charango',.34,g));};
        // tipo: bombo | aro | chajchas
        function percutir(bus,t,tipo,g=1){
            if(!admitir(t,2))return;
            const fuente=ctx.createBufferSource(),filtro=ctx.createBiquadFilter(),amp=ctx.createGain();fuente.buffer=ruido;filtro.Q.value=.8;
            const [clase,f,dur,n]={bombo:['lowpass',900,.07,.085],aro:['bandpass',2300,.035,.075],chajchas:['highpass',5200,.075,.030]}[tipo];filtro.type=clase;filtro.frequency.value=f;
            const fin=envolvente(amp.gain,t,tipo==='chajchas'?.018:.002,.008,dur,n*g);fuente.connect(filtro);filtro.connect(amp);amp.connect(bus.gain);if(sala&&tipo!=='bombo')amp.connect(bus.sala);
            conectar(bus,[fuente],[filtro,amp],t,fin);
            if(tipo==='bombo'){const o=ctx.createOscillator(),a=ctx.createGain();o.type='sine';o.frequency.setValueAtTime(128,t);o.frequency.exponentialRampToValueAtTime(49,t+.11);a.gain.setValueAtTime(0,t);a.gain.linearRampToValueAtTime(.30*g,t+.004);a.gain.exponentialRampToValueAtTime(.004,t+.42);a.gain.linearRampToValueAtTime(0,t+.45);
                o.connect(a);a.connect(bus.gain);if(sala){const e=ctx.createGain();e.gain.value=.25;a.connect(e);e.connect(bus.sala);conectar(bus,[o],[a,e],t,t+.47);}else conectar(bus,[o],[a],t,t+.47);}
        }
        function iniciar(tipo,t,fundido=.65){
            const gain=ctx.createGain(),bus={tipo,gain,sala:null,voces:new Set(),paso:0,siguiente:t,retirado:false};
            // El envío a la sala vive dentro del bus: un fundido también se lleva la reverberación.
            if(sala){bus.sala=ctx.createGain();bus.sala.gain.setValueAtTime(0,t);bus.sala.gain.linearRampToValueAtTime(1,t+fundido);bus.sala.connect(sala);}
            gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(1,t+fundido);gain.connect(entrada);buses.add(bus);return bus;
        }
        function retirar(bus,t){
            if(!bus||bus.retirado)return;bus.retirado=true;
            if(bus.gain.gain.cancelAndHoldAtTime)bus.gain.gain.cancelAndHoldAtTime(t);else{bus.gain.gain.cancelScheduledValues(t);bus.gain.gain.setValueAtTime(bus.gain.gain.value,t);}
            bus.gain.gain.linearRampToValueAtTime(0,t+.65);
            if(bus.sala)bus.sala.gain.setTargetAtTime(0,t,.2);
            for(const v of bus.voces){v.fin=Math.min(v.fin,t+.7);try{v.source.stop(v.fin);}catch(_){}}
            if(!bus.voces.size){bus.gain.disconnect();buses.delete(bus);}
        }
        function paso(bus){
            if(bus.retirado||liberada)return;
            const {tipo}=bus,p=PERFILES[tipo],n=bus.paso,t=bus.siguiente,pulso=60/p.bpm/2,x=n%p.compas;
            const tenso=tipo==='peligro'||tipo==='as',batalla=tipo==='combate'||tenso,tema=batalla?'combate':tipo,vuelta=VUELTAS[tema],acorde=vuelta[Math.floor(n/p.compas)%vuelta.length];
            const f=batalla?Math.max(tenso?.75:.25,fuerza):.5,largo=p.compas*4,seccion=Math.floor(n/largo);
            if(x===0){
                acorde.forEach((nota,i)=>tono(bus,nota+(i===0?0:i===1?0:-12)+(tipo==='hangar'&&i===2?12:0),t,'pad',pulso*p.compas,batalla?.020:.027));
                if(!batalla)tono(bus,acorde[0]-12,t,'bajo',pulso*(tipo==='hangar'?7:3),.11);
            }
            // Melodía: suena una frase, descansa la siguiente; en combate entra cuando la pelea se calienta.
            const frases=FRASES[tema],turno=tipo==='victoria'?0:seccion%3,canta=tipo==='victoria'||turno<2&&(!batalla||f>.55||turno===0);
            if(canta)for(const [k,nota,d]of frases[turno%frases.length])if(k===n%largo)tono(bus,nota,t,'motivo',pulso*d*.92,batalla?.052:.060);
            if(tipo==='hangar'){
                // Charango en arpegio y un bombo lejano que marca el paso de la caravana.
                if(x%2===0&&seccion>0)tono(bus,acorde[[0,1,2,1,0,2,1,2][x/2]]+([0,1,2,1,0,2,1,2][x/2]===0?24:12),t,'charango',1.1,.030);
                if(seccion>0&&(x===0||x===10))percutir(bus,t,'bombo',x?.22:.36);
                if(seccion>1&&x%4===2)percutir(bus,t,'chajchas',.5);
            }else if(tipo==='vuelo'){
                if(x===0||x===3||x===6)rasgueo(bus,acorde,t,x?.022:.030,x===3);
                if(x===4)tono(bus,acorde[1]-12,t,'bajo',pulso*2,.09);
                if(x===0||x===6)percutir(bus,t,'bombo',x?.35:.6);
                percutir(bus,t,'chajchas',x%2?.6:1);
            }else if(tipo==='victoria'){
                if(x===0||x===2||x===3||x===6)rasgueo(bus,acorde,t,.032,x%2===1);
                if(x===0||x===4)percutir(bus,t,'bombo',.8);percutir(bus,t,'chajchas',1);
            }else{
                // Tinku: bombo firme, bajo que empuja y cuerdas en ostinato; la intensidad abre las capas.
                const golpes=tenso?[0,2,3,5,6]:f>.6?[0,3,4,6]:[0,3,6];
                if(golpes.includes(x))percutir(bus,t,'bombo',x===0?1:.72);
                if(x===2||x===6)percutir(bus,t,'aro',.6+f*.5);
                if(tenso&&x===7)percutir(bus,t+pulso/2,'bombo',.5);
                if([0,2,3,5,6].includes(x))tono(bus,acorde[0]-12+(x===5?7:0),t,'bajo',pulso*.8,.12);
                tono(bus,acorde[[0,2,1,2,0,2,1,2][x]]+12,t,'cuerda',pulso*.55,.018+f*.018);
                if(f>.5)percutir(bus,t,'chajchas',x%2?.7:1.1);
                if(f>.65&&(x===0||x===3||x===6))rasgueo(bus,acorde,t,.026,x===3);
                if(tenso&&(x===0||x===4))tono(bus,acorde[0]+(x?1:0)-(tipo==='as'?12:0),t,'cuerda',pulso*2.6,.040);
            }
            bus.paso++;bus.siguiente+=pulso;
        }
        function vaciar(t){for(const v of voces){v.fin=Math.min(v.fin,t);try{v.source.stop(v.fin);}catch(_){}}}
        function liberar(){if(liberada)return;liberada=true;vaciar(ctx.currentTime);for(const v of voces){v.source.disconnect();v.source.onended=null;}voces.clear();for(const b of buses){b.gain.disconnect();b.sala?.disconnect();}buses.clear();sala?.disconnect();vueltaSala?.disconnect();[entrada,envio,retardo,amortiguacion,retorno,compresor,master].forEach(n=>n.disconnect());}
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
        // Entre temas de batalla se conserva el pulso: el cambio cae en el siguiente tiempo.
        const antes=actual,batalla=t=>t==='combate'||t==='peligro'||t==='as',ahora=contexto.currentTime,t=batalla(antes.tipo)&&batalla(tipo)?Math.max(ahora+.04,antes.siguiente):ahora+.04;
        mezcla.retirar(antes,ahora);actual=mezcla.iniciar(tipo,t,batalla(tipo)?.25:.65);
    }
    // 0: patrulla · 1: combate cerrado. Se aplica nota a nota, sin cortes.
    function intensidad(v){fuerza=Number.isFinite(v)?Math.max(0,Math.min(1,v)):.5;}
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
    return Object.freeze({configurar,escena,intensidad,activar,detener,renderizarMuestra});
})();
