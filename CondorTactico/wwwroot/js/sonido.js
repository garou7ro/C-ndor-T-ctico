// Diseño sonoro original: transitorios, presión, mecánica y turbinas sintetizados.
// Sin archivos remotos. El bus de entrada también admite las firmas del arsenal.
(function(r,f){const api=f(r);if(typeof module==='object'&&module.exports)module.exports=api;if(r)r.SonidoCondor=api;})(typeof window!=='undefined'?window:null,function(raiz){
    'use strict';
    const acotar=(v,a,b,def=a)=>Number.isFinite(Number(v))?Math.max(a,Math.min(b,Number(v))):def;
    const ids=['NAVE_CONDOR_X','NAVE_F35','NAVE_F22','NAVE_B2','NAVE_HALCON','NAVE_VIBORA','NAVE_TITAN','NAVE_VALKIRIA','NAVE_F15EX','NAVE_F16V','NAVE_FA18E','NAVE_RAFALE','NAVE_TYPHOON','NAVE_GRIPEN_E','NAVE_SU57','NAVE_J20'];
    const bases=[61,76,69,39,91,73,43,58,48,84,54,66,81,88,57,46];
    const pesos=[1,.82,.94,1.52,.63,.92,1.60,.86,1.28,.74,1.15,.89,.80,.68,1.18,1.38];
    const perfiles=Object.freeze(Object.fromEntries(ids.map((id,i)=>[id,Object.freeze({id,indice:i,grave:bases[i],peso:pesos[i],aire:680+i*37,velocidad:.86+i*.011,semilla:11939+i*7919})])));
    const perfil=id=>perfiles[id]||perfiles.NAVE_CONDOR_X;
    const configuraciones=Object.freeze({
        click:[.055,.30,.025,1],compra:[.36,.38,.15,3],error:[.30,.38,.25,4],victoria:[1.65,.48,.65,7],derrota:[1.35,.48,.65,7],
        impacto:[.13,.47,.035,2],dano_jugador:[.36,.53,.12,6],explosion:[1.05,.64,.065,5],explosion_grande:[2.25,.70,.14,6],trueno:[3.4,.57,.75,4],
        disparo:[.24,.57,.035,3],disparo_overdrive:[.27,.61,.035,3],laser_enemigo:[.19,.40,.045,2],maniobra:[.55,.40,.12,2],
        peligro:[.42,.42,.45,6],alarma:[.55,.38,.65,7],item:[.34,.34,.14,3],item_vida:[.50,.36,.18,3],item_escudo:[.52,.36,.18,3],item_fuego:[.48,.38,.18,3],
        poder:[.62,.48,.16,4],poder_emp:[.72,.57,.18,5],poder_escudo:[.82,.44,.18,4],poder_overdrive:[.80,.50,.18,4],poder_solar:[1.25,.64,.22,5],fin_poder:[.23,.31,.18,2],
        carga:[.12,.22,.11,2],carga_llena:[.44,.35,.3,4],lanza:[.85,.60,.14,5],singularidad:[1.95,.53,.22,5],implosion:[1.30,.65,.24,6],misil:[.62,.47,.09,4],salto:[.78,.47,.18,4],rareza:[.8,.32,.55,3],rareza_captura:[1.25,.42,.7,4]
    });
    const alias=Object.freeze({comprar:'compra',confirmar:'compra',cancelar:'click',seleccionar:'click',fallo:'error',alarma_tono:'alarma',escudo:'poder_escudo',emp:'poder_emp',overdrive:'poder_overdrive',solar:'poder_solar',reparacion:'item_vida',canon:'disparo'});
    const canonico=t=>alias[t]||t;
    const hashTexto=s=>{let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return h>>>0;};
    function aleatorio(semilla){let s=semilla||1;return()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return(s>>>0)/4294967296*2-1;};}
    function datos(tipo,opciones={}){
        if(!opciones||typeof opciones!=='object')opciones={};
        tipo=canonico(tipo);const p=perfil(opciones.modeloId||opciones.nave);const def=configuraciones[tipo];
        if(!def)return null;
        return{tipo,p,duracion:def[0],pico:def[1],cooldown:def[2],prioridad:def[3],nivel:Math.round(acotar(opciones.carga??opciones.intensidad??0,0,1)*4)/4};
    }
    function generarPCM(tipo,opciones={},tasa=48000){
        if(typeof opciones==='number')opciones={carga:opciones};
        if(!opciones||typeof opciones!=='object')opciones={};
        tasa=Math.round(acotar(tasa,8000,96000,48000));const d=datos(tipo,opciones);if(!d)return new Float32Array(0);
        const n=Math.max(2,Math.round(d.duracion*tasa)),salida=new Float32Array(n),azar=aleatorio(hashTexto(d.tipo)+d.p.semilla+d.nivel*1733);
        let lp=0,sub=0,medio=0,fase=0,fase2=0,pico=0,media=0;
        const k=1-Math.exp(-2*Math.PI*1550/tasa),ks=1-Math.exp(-2*Math.PI*95/tasa),km=1-Math.exp(-2*Math.PI*360/tasa);
        for(let i=0;i<n;i++){
            const t=i/tasa,x=t/d.duracion,blanco=azar();lp+=(blanco-lp)*k;sub+=(blanco-sub)*ks;medio+=(blanco-medio)*km;
            const banda=lp-medio,alto=blanco-lp,ataque=1-Math.exp(-t/.0018),final=Math.min(1,(n-1-i)/(tasa*.018));
            let v=0,envolvente=ataque*Math.exp(-x*5);
            switch(d.tipo){
                case 'click': v=(alto*.42+banda*.55+medio*.35)*ataque*Math.exp(-t*135);break;
                case 'impacto': v=(alto*.22+banda*.75+medio*.45)*ataque*Math.exp(-t*38);break;
                case 'disparo':case 'disparo_overdrive':case 'laser_enemigo':{
                    const pulso=Math.exp(-t*(24/d.p.peso))+Math.exp(-Math.abs(t-.026-d.p.indice*.0004)*180)*.24;
                    fase+=2*Math.PI*(45+100*Math.exp(-t*38/d.p.peso))/tasa;
                    const metal=Math.sin(2*Math.PI*(740+d.p.indice*39)*t)*Math.exp(-t*72)*.065;
                    v=(banda*(1.0+d.p.indice*.025)+alto*(.13+(d.p.indice%4)*.025)+medio*.75+Math.sin(fase)*.15)*ataque*pulso+metal;
                    if(d.tipo==='disparo_overdrive')v=Math.tanh(v*1.3)*.9;break;
                }
                case 'explosion':case 'explosion_grande':case 'trueno':case 'poder_solar':{
                    const grande=d.tipo!=='explosion',caida=grande?1.6:3.5;
                    fase+=2*Math.PI*(28+70*Math.exp(-t*9))/tasa;
                    const retumbo=1+.25*Math.sin(t*23)+.17*Math.sin(t*11.1);
                    v=(sub*2.2+medio*.75+lp*.45*Math.exp(-t*3)+Math.sin(fase)*.18)*ataque*Math.exp(-t*caida)*retumbo;
                    v+=alto*.18*Math.exp(-t*23)*ataque;
                    if(d.tipo==='trueno')v*=smooth(.0,.13,t)*(.68+.32*Math.sin(t*4.1)**2);break;
                }
                case 'dano_jugador':{
                    fase+=2*Math.PI*(75+55*Math.exp(-t*25))/tasa;v=(medio*1.1+banda*.65+Math.sin(fase)*.21)*envolvente;break;
                }
                case 'maniobra':case 'salto':case 'misil':case 'lanza':case 'poder_overdrive':{
                    const barrido=Math.sin(Math.PI*Math.min(1,x*1.35))**2;
                    const presion=d.tipo==='misil'?Math.exp(-t*5):barrido;
                    fase+=2*Math.PI*(52+55*x+d.nivel*25)/tasa;
                    v=(lp*.85+medio*.6+alto*(.10+.18*x)+Math.sin(fase)*.06)*presion*ataque;
                    if(d.tipo==='misil')v+=medio*.8*Math.exp(-t*22)*ataque;break;
                }
                case 'singularidad':case 'implosion':{
                    const aspiracion=Math.sin(Math.PI*x)**2;fase+=2*Math.PI*(38+24*(1-x))/tasa;
                    v=(medio*.7+sub*1.4+Math.sin(fase)*.15)*aspiracion;
                    if(d.tipo==='implosion'){const golpe=Math.max(0,t-.24);v+=(medio+sub*2+Math.sin(golpe*2*Math.PI*52)*.16)*Math.exp(-golpe*5)*smooth(.22,.25,t);}break;
                }
                case 'peligro':case 'alarma':case 'error':{
                    const espaciado=d.tipo==='alarma'?.18:.14;const fasePulso=t%espaciado;
                    const freq=d.tipo==='error'?180:d.tipo==='alarma'?270:225;
                    const e=(1-Math.exp(-fasePulso*400))*Math.exp(-fasePulso*38)*Math.exp(-x*2.6);
                    v=(Math.sin(2*Math.PI*freq*t)*.28+Math.sin(2*Math.PI*(freq*1.51)*t)*.09+banda*.45)*e;break;
                }
                case 'carga':case 'carga_llena':{
                    fase+=2*Math.PI*(110+d.nivel*100)/tasa;v=(Math.sin(fase)*.16+medio*.65+banda*.15)*Math.sin(Math.PI*x)**2;
                    if(d.tipo==='carga_llena')v+=Math.sin(2*Math.PI*330*t)*.05*envolvente;break;
                }
                case 'poder_emp':{
                    fase+=2*Math.PI*(42+95*Math.exp(-t*12))/tasa;v=(Math.sin(fase)*.28+sub*1.3+lp*.75)*ataque*Math.exp(-t*6.5);break;
                }
                case 'poder':case 'poder_escudo':{
                    v=(medio*.9+banda*.35+Math.sin(2*Math.PI*165*t)*.13+Math.sin(2*Math.PI*247.5*t)*.06)*Math.sin(Math.PI*x)**2*Math.exp(-x*2.5);break;
                }
                case 'victoria':case 'derrota':case 'rareza':case 'rareza_captura':{
                    const mayor=d.tipo==='victoria'||d.tipo==='rareza_captura',f=mayor?110:98;
                    const e=smooth(0,.11,t)*Math.exp(-x*3)*final;
                    v=(Math.sin(2*Math.PI*f*t)*.14+Math.sin(2*Math.PI*f*(mayor?1.25:1.2)*t)*.09+Math.sin(2*Math.PI*f*1.5*t)*.09+Math.sin(2*Math.PI*f*2*t)*.04+medio*.25)*e;break;
                }
                case 'compra':case 'item':case 'item_vida':case 'item_escudo':case 'item_fuego':case 'fin_poder':{
                    const f=d.tipo==='item_vida'?247:d.tipo==='item_escudo'?196:d.tipo==='item_fuego'?146:220;
                    fase+=2*Math.PI*(f+(d.tipo==='fin_poder'?-70:35)*x)/tasa;
                    v=(Math.sin(fase)*.15+Math.sin(fase*1.5)*.045+medio*.55+banda*.21)*envolvente;
                    v+=alto*.16*Math.exp(-t*90)*ataque;break;
                }
            }
            salida[i]=v*final;pico=Math.max(pico,Math.abs(salida[i]));media+=salida[i];
        }
        // Se elimina continua antes de normalizar y aplicar una salida sin clic.
        media/=n;pico=0;for(let i=0;i<n;i++){const borde=Math.min(1,i/(tasa*.0015),(n-1-i)/(tasa*.018));salida[i]=(salida[i]-media)*Math.max(0,borde);pico=Math.max(pico,Math.abs(salida[i]));}
        const ganancia=d.pico/Math.max(.001,pico);for(let i=0;i<n;i++)salida[i]*=ganancia;
        salida[0]=salida[n-1]=0;return salida;
    }
    function smooth(a,b,x){const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);}
    function ruidoMotor(tipo,tasa){
        const n=Math.round(tasa*3.7),pcm=new Float32Array(n),azar=aleatorio(hashTexto(tipo)+29029);let grave=0,medio=0,agudo=0,fase=0;
        const kg=1-Math.exp(-2*Math.PI*75/tasa),km=1-Math.exp(-2*Math.PI*540/tasa),ka=1-Math.exp(-2*Math.PI*2700/tasa);
        for(let i=0;i<n;i++){
            const t=i/tasa,r=azar();grave+=(r-grave)*kg;medio+=(r-medio)*km;agudo+=(r-agudo)*ka;fase+=2*Math.PI*57/tasa;
            let v=tipo==='nucleo'?grave*2.8+medio*.8+Math.sin(fase)*.055+Math.sin(fase*2.013)*.018:tipo==='aire'?agudo-medio*.55:tipo==='combustion'?medio*1.6+grave*.8:grave*3+Math.sin(fase*.53)*.035;
            const borde=Math.min(1,i/(tasa*.018),(n-1-i)/(tasa*.018));pcm[i]=Math.tanh(v)*.62*Math.max(0,borde)*(.92+.08*Math.sin(t*8.3));
        }
        return pcm;
    }
    function crear(opciones={}){
        let ctx=opciones.contexto||opciones.ctx||null,propio=!ctx,mezcla=null,maestro=null,compresor=null,limitador=null,salida=null,filtro=null;
        let volumen=.8,mute=false,pausado=false,destruido=false,motorActual=null,emitidas=0,omitidas=0,picoVoces=0;
        const cache=new Map(),voces=new Set(),ultimos=new Map(),nodosBus=[],LIMITE=24;
        const documento=raiz?.document;
        function desconectar(n){try{n.disconnect();}catch(_){}}
        function set(param,v,t,tiempo=.03){if(param.setTargetAtTime)param.setTargetAtTime(v,t,tiempo);else param.value=v;}
        function construirBus(){
            if(mezcla)return;
            mezcla=ctx.createGain();maestro=ctx.createGain();filtro=ctx.createBiquadFilter();filtro.type='highpass';filtro.frequency.value=25;filtro.Q.value=.7;
            compresor=ctx.createDynamicsCompressor();compresor.threshold.value=-12;compresor.knee.value=9;compresor.ratio.value=8;compresor.attack.value=.004;compresor.release.value=.16;
            limitador=ctx.createWaveShaper();const curva=new Float32Array(2049);for(let i=0;i<curva.length;i++){const x=i/(curva.length-1)*2-1;curva[i]=.88*Math.tanh(x/.88);}limitador.curve=curva;limitador.oversample='2x';
            salida=ctx.createGain();salida.gain.value=.88;maestro.gain.value=mute?0:volumen*.68;
            mezcla.connect(maestro);maestro.connect(filtro);filtro.connect(compresor);compresor.connect(limitador);limitador.connect(salida);salida.connect(opciones.destino||ctx.destination);
            nodosBus.push(mezcla,maestro,filtro,compresor,limitador,salida);
        }
        function activar(){
            if(destruido||mute||volumen<=0||documento?.hidden)return ctx;
            if(!ctx){const C=raiz&&(raiz.AudioContext||raiz.webkitAudioContext);if(!C&&!opciones.crearContexto)return null;try{ctx=opciones.crearContexto?opciones.crearContexto():new C({latencyHint:'interactive'});}catch(_){return null;}if(!ctx)return null;}
            if(ctx.state==='closed')return null;construirBus();pausado=false;
            if(ctx.state==='suspended'&&ctx.resume&&typeof ctx.startRendering!=='function'){try{const p=ctx.resume();if(p?.catch)p.catch(()=>{});}catch(_){}}
            return ctx;
        }
        function disponible(){return!destruido&&!pausado&&!mute&&volumen>0&&!documento?.hidden&&ctx&&(ctx.state==='running'||typeof ctx.startRendering==='function'&&ctx.state!=='closed');}
        function limpiarVoz(voz){if(!voces.has(voz))return;voces.delete(voz);for(const n of voz.nodos)desconectar(n);voz.fuente.onended=null;}
        function pararVoz(voz){try{voz.fuente.stop(ctx.currentTime);}catch(_){}limpiarVoz(voz);}
        function apagarMotor(){
            if(!motorActual)return;const actual=motorActual;motorActual=null;
            for(const fuente of actual.fuentes){try{fuente.stop(ctx.currentTime);}catch(_){}fuente.onended=null;}
            for(const n of actual.nodos)desconectar(n);
        }
        function detener(){for(const v of [...voces])pararVoz(v);apagarMotor();ultimos.clear();}
        function configurar(v,silencio=false){volumen=acotar(v,0,1,.8);mute=!!silencio;if(maestro)set(maestro.gain,mute?0:volumen*.68,ctx.currentTime,.015);if(mute||volumen<=0)detener();}
        function obtenerBuffer(tipo,opts){
            const d=datos(tipo,opts),clave=d.tipo+':'+d.nivel+((d.tipo==='disparo'||d.tipo==='disparo_overdrive'||d.tipo==='laser_enemigo')?':'+d.p.id:'');
            if(cache.has(clave))return cache.get(clave);
            const pcm=generarPCM(tipo,opts,ctx.sampleRate),b=ctx.createBuffer(1,pcm.length,ctx.sampleRate);b.getChannelData(0).set(pcm);cache.set(clave,b);return b;
        }
        function efecto(tipo,parametros={}){
            if(typeof parametros==='number')parametros={carga:parametros};
            if(!parametros||typeof parametros!=='object')parametros={};
            const d=datos(tipo,parametros);if(!d)return false;
            const volumenLocal=acotar(parametros.volumen??1,0,1,1);if(destruido||mute||volumen<=0||volumenLocal<=0||pausado||documento?.hidden)return false;
            if(!ctx)activar();if(!disponible()){omitidas++;return false;}
            const ahora=ctx.currentTime,inicio=ahora+acotar(parametros.retraso??0,0,30),clave=d.tipo+((d.tipo==='disparo'||d.tipo==='disparo_overdrive')?':'+d.p.id:'');
            if(inicio-(ultimos.get(clave)??-Infinity)<d.cooldown){omitidas++;return false;}
            if(voces.size>=LIMITE){const vieja=[...voces].sort((a,b)=>a.prioridad-b.prioridad||a.inicio-b.inicio)[0];if(vieja.prioridad>=d.prioridad){omitidas++;return false;}pararVoz(vieja);}
            const buffer=obtenerBuffer(d.tipo,parametros),fuente=ctx.createBufferSource(),gain=ctx.createGain(),pan=ctx.createStereoPanner();fuente.buffer=buffer;
            gain.gain.value=volumenLocal*(d.tipo==='click'?.55:1);pan.pan.value=acotar(parametros.pan??0,-1,1,0);
            fuente.connect(gain);gain.connect(pan);pan.connect(mezcla);
            const voz={fuente,nodos:[fuente,gain,pan],inicio,prioridad:d.prioridad};voces.add(voz);fuente.onended=()=>limpiarVoz(voz);
            try{fuente.start(inicio);fuente.stop(inicio+buffer.duration+.025);}catch(_){limpiarVoz(voz);return false;}
            ultimos.set(clave,inicio);emitidas++;picoVoces=Math.max(picoVoces,voces.size);return true;
        }
        function bufferMotor(tipo){const clave='motor:'+tipo;if(cache.has(clave))return cache.get(clave);const pcm=ruidoMotor(tipo,ctx.sampleRate),b=ctx.createBuffer(1,pcm.length,ctx.sampleRate);b.getChannelData(0).set(pcm);cache.set(clave,b);return b;}
        function asegurarMotor(){
            if(motorActual)return;
            const fuentes=[],nodos=[],capas={};
            for(const tipo of ['nucleo','aire','grave','combustion']){
                const fuente=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();fuente.buffer=bufferMotor(tipo);fuente.loop=true;g.gain.value=0;
                f.type=tipo==='aire'?'bandpass':'lowpass';f.Q.value=tipo==='aire'?.45:.55;f.frequency.value=tipo==='grave'?180:tipo==='aire'?950:1200;
                fuente.connect(f);f.connect(g);g.connect(mezcla);fuente.start(ctx.currentTime);fuentes.push(fuente);nodos.push(fuente,f,g);capas[tipo]={fuente,filtro:f,gain:g};
            }
            motorActual={fuentes,nodos,capas,modelo:null};
        }
        function motor(activo,potencia=0,boost=false,modeloId='NAVE_CONDOR_X'){
            if(!activo||destruido||mute||volumen<=0||pausado||documento?.hidden){apagarMotor();return false;}
            if(!ctx)return false;if(!disponible())return false;asegurarMotor();
            const p=perfil(modeloId),n=ctx.currentTime,pot=acotar(potencia,0,1.7,0),fuerte=!!boost,capas=motorActual.capas;
            motorActual.modelo=p.id;
            set(capas.nucleo.fuente.playbackRate,(.62+pot*.34)*(p.grave/61),n,.28);
            set(capas.nucleo.filtro.frequency,650+p.aire*.5+pot*550,n,.28);set(capas.nucleo.gain.gain,(.17+pot*.09)*Math.sqrt(p.peso),n,.2);
            set(capas.aire.fuente.playbackRate,.76+pot*.26,n,.25);set(capas.aire.filtro.frequency,650+pot*1050+p.indice*18,n,.22);set(capas.aire.gain.gain,.08+pot*pot*.08+(fuerte?.035:0),n,.16);
            set(capas.grave.fuente.playbackRate,.85+p.indice*.009+pot*.08,n,.25);set(capas.grave.gain.gain,(.12+pot*.035)*p.peso,n,.22);
            set(capas.combustion.fuente.playbackRate,.9+pot*.1,n,.2);set(capas.combustion.filtro.frequency,850+pot*450,n,.18);set(capas.combustion.gain.gain,fuerte?.23:0,n,.09);
            return true;
        }
        function pausar(){pausado=true;detener();}
        function continuar(){if(!destruido&&!documento?.hidden)pausado=false;}
        const visibilidad=()=>{if(documento.hidden)pausar();else continuar();};
        const cerrarPagina=()=>pausar();
        documento?.addEventListener?.('visibilitychange',visibilidad);raiz?.addEventListener?.('pagehide',cerrarPagina);
        function destruir(){if(destruido)return;detener();destruido=true;for(const n of nodosBus)desconectar(n);cache.clear();documento?.removeEventListener?.('visibilitychange',visibilidad);raiz?.removeEventListener?.('pagehide',cerrarPagina);if(propio&&ctx?.close&&ctx.state!=='closed'){try{const p=ctx.close();if(p?.catch)p.catch(()=>{});}catch(_){}}}
        return Object.freeze({configurar,activar,contexto:()=>ctx,bus:()=>mezcla,efecto,motor,firma:op=>efecto(op?.sobrecarga?'disparo_overdrive':'disparo',op||{}),pausar,continuar,detener,destruir,
            diagnostico:()=>({voces:voces.size,limiteVoces:LIMITE,picoVoces,emitidas,omitidas,buffers:cache.size,motor:!!motorActual,capasMotor:motorActual?4:0,modeloMotor:motorActual?.modelo||null,volumen,mute,pausado,destruido,estadoContexto:ctx?.state||'sin-activar'})});
    }
    return Object.freeze({crear,perfiles,perfil,generarPCM,tipos:Object.freeze(Object.keys(configuraciones))});
});
