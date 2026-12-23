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
        carga:[.12,.22,.11,2],carga_llena:[.44,.35,.3,4],lanza:[.85,.60,.14,5],singularidad:[1.95,.53,.22,5],implosion:[1.30,.65,.24,6],misil:[.62,.47,.09,4],salto:[.78,.47,.18,4],rareza:[.8,.32,.55,3],rareza_captura:[1.25,.42,.7,4],
        impacto_escudo:[.40,.44,.05,3],bloqueo:[.36,.32,.2,5],buscando:[.075,.24,.1,1],bloqueado:[.62,.28,.6,6],alerta_misil:[.11,.24,.08,7],misil_lanzar:[1.7,.68,.15,6],misil_lejano:[1.4,.36,.3,4],
        bengalas:[1.35,.52,.2,5],evasion:[1.0,.44,.3,5],roce:[.95,.56,.25,4],derribo:[1.5,.46,.25,6],chapuzon:[1.6,.60,.4,6],oleada:[2.2,.48,1,7],oleada_as:[3.0,.54,1,7],
        navegar:[.07,.24,.02,1],poscombustion:[1.3,.56,.4,4],encendido:[3.6,.62,1,6],arranque:[2.8,.50,1,6]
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
    // ---- Recetas por capas: ataque, cuerpo, subgrave, restos y cola se diseñan por separado ----
    const TAU=Math.PI*2;
    const pasoBajo=tasa=>{let y=0;return(x,f)=>y+=(x-y)*(1-Math.exp(-TAU*f/tasa));};
    const golpeEn=(t,t0,ataque,caida)=>t<t0?0:(1-Math.exp(-(t-t0)/ataque))*Math.exp(-(t-t0)*caida);
    // Cuerda pulsada (charango) y zampoña: las dos voces andinas de las señales de juego.
    function cuerda(salida,tasa,azar,t0,f,ganancia,caida=.996){
        const largo=Math.max(2,Math.round(tasa/f)),b=new Float32Array(largo);for(let i=0;i<largo;i++)b[i]=azar();
        let previo=0;for(let i=Math.round(t0*tasa),k=0;i<salida.length;i++,k++){const j=k%largo,v=b[j];b[j]=(v*.52+previo*.48)*caida;previo=v;salida[i]+=v*ganancia;}
    }
    function siku(salida,tasa,azar,t0,dur,f,ganancia){
        const lp=pasoBajo(tasa),i0=Math.round(t0*tasa),n=Math.round(dur*tasa);let fase=0;
        for(let k=0;k<n&&i0+k<salida.length;k++){const t=k/tasa,e=(1-Math.exp(-t/.035))*Math.min(1,(dur-t)/.12);fase+=TAU*f*(1+.004*Math.sin(t*31)*Math.min(1,t*3))/tasa;
            const soplo=azar();salida[i0+k]+=(Math.sin(fase)*.62+Math.sin(fase*3)*.11+(soplo-lp(soplo,f*2.2))*.05*(1+4*Math.exp(-t*30)))*Math.max(0,e)*ganancia;}
    }
    function bombo(salida,tasa,azar,t0,ganancia,f=62){
        const lp=pasoBajo(tasa);let fase=0;for(let i=Math.round(t0*tasa),k=0;i<salida.length;i++,k++){const t=k/tasa;if(t>1.2)break;fase+=TAU*(f+58*Math.exp(-t*30))/tasa;
            salida[i]+=(Math.sin(fase)*Math.exp(-t*5.2)+lp(azar(),1400)*1.5*Math.exp(-t*48))*(1-Math.exp(-t/.0015))*ganancia;}
    }
    function detonacion(salida,tasa,azar,{escala=1,grieta=1,cola=1}){
        const cuerpo=pasoBajo(tasa),fondo=pasoBajo(tasa),sub=pasoBajo(tasa),aire=pasoBajo(tasa);let fase=0,crepita=0;
        for(let i=0;i<salida.length;i++){
            const t=i/tasa,a=azar(),b=azar(),ataque=1-Math.exp(-t/.0012);
            const chasquido=(a-aire(a,5200))*.34*Math.exp(-t*62)*grieta;
            const bola=cuerpo(a,170+2900*Math.exp(-t*(8/escala)))*(2.1*Math.exp(-t*(4.2/escala))+.42*Math.exp(-t*(1.25/escala)));
            fase+=TAU*(26+64*Math.exp(-t*(7.5/escala)))/tasa;const presion=Math.sin(fase)*1.05*Math.exp(-t*(3.0/escala));
            const rodar=sub(b,64)*4.4*cola*Math.exp(-t*(.95/escala))*smooth(.05,.35,t)*(.66+.34*Math.sin(t*9.1)*Math.sin(t*3.7+1));
            if(azar()>.9992-.0005*Math.exp(-t*2))crepita=1;crepita*=.972;
            const restos=fondo(b,900)*crepita*1.0*smooth(.10,.4,t)*Math.exp(-t*(1.9/escala));
            salida[i]=Math.tanh((chasquido+bola+presion+rodar+restos)*ataque*1.25);
        }
    }
    const RECETAS={
        explosion:(s,sr,z)=>detonacion(s,sr,z,{escala:.72,grieta:1.1,cola:.5}),
        explosion_grande:(s,sr,z)=>detonacion(s,sr,z,{escala:1.25,grieta:.8,cola:1}),
        trueno:(s,sr,z)=>{const a=pasoBajo(sr),b=pasoBajo(sr);for(let i=0;i<s.length;i++){const t=i/sr,x=z();let e=0;for(const[t0,g]of[[.02,1],[.21,.55],[.48,.8],[.95,.45],[1.5,.35]])e+=golpeEn(t,t0,.012,2.6)*g;
            s[i]=(a(x,120+900*Math.exp(-t*5))*2+b(x,58)*4.5)*e+(x-a(x,2600))*.12*Math.exp(-t*34);}},
        disparo:(s,sr,z,d)=>canon(s,sr,z,d,1),disparo_overdrive:(s,sr,z,d)=>canon(s,sr,z,d,1.8),
        impacto:(s,sr,z)=>{const a=pasoBajo(sr),b=pasoBajo(sr);for(let i=0;i<s.length;i++){const t=i/sr,x=z();s[i]=(a(x,3400*Math.exp(-t*20)+300)*1.1+(x-b(x,4200))*.12+Math.sin(TAU*(310*t+1.1*Math.exp(-t*60)))*.24+Math.sin(TAU*873*t)*.07)*(1-Math.exp(-t/.0008))*Math.exp(-t*34);}},
        impacto_escudo:(s,sr,z)=>{let f=0,m=0;const a=pasoBajo(sr);for(let i=0;i<s.length;i++){const t=i/sr,x=z();m+=TAU*97/sr;f+=TAU*(210+640*Math.exp(-t*11))/sr;s[i]=(Math.sin(f+Math.sin(m)*2.6*Math.exp(-t*7))*.5+a(x,1900)*.55*Math.abs(Math.sin(m*.5)))*(1-Math.exp(-t/.001))*Math.exp(-t*10);}},
        bloqueo:(s,sr)=>{for(let i=0;i<s.length;i++){const t=i/sr;s[i]=(tonoSuave(t,660)*golpeEn(t,0,.004,26)+tonoSuave(t,990)*golpeEn(t,.10,.004,11));}},
        buscando:(s,sr)=>{for(let i=0;i<s.length;i++){const t=i/sr;s[i]=tonoSuave(t,740)*golpeEn(t,0,.002,48);}},
        bloqueado:(s,sr)=>{for(let i=0;i<s.length;i++){const t=i/sr,p=t%.19;s[i]=t>.57?0:(tonoSuave(t,p<.09?520:415)*.9)*Math.min(1,p*220)*Math.exp(-p*5);}},
        alerta_misil:(s,sr)=>{for(let i=0;i<s.length;i++){const t=i/sr;s[i]=Math.tanh(tonoSuave(t,1046)*1.7+Math.sin(TAU*523*t)*.4)*Math.min(1,t*500)*Math.min(1,(.105-t)*70);}},
        misil_lanzar:(s,sr,z)=>{const a=pasoBajo(sr),b=pasoBajo(sr),c=pasoBajo(sr);let f=0;for(let i=0;i<s.length;i++){const t=i/sr,x=z(),q=Math.max(0,t-.09);f+=TAU*(46+90*Math.exp(-t*26))/sr;
            const motor=(a(x,500+5200*Math.exp(-q*2.1))*1.5+b(x,140)*3.1*(1+.35*Math.sin(t*190)))*(1-Math.exp(-q/.018))*Math.exp(-q*2.5);s[i]=Math.tanh(Math.sin(f)*.95*Math.exp(-t*13)+(x-c(x,2400))*.28*Math.exp(-t*70)+motor);}},
        misil_lejano:(s,sr,z)=>{const a=pasoBajo(sr),b=pasoBajo(sr);for(let i=0;i<s.length;i++){const t=i/sr,x=z();s[i]=(a(x,320+700*Math.exp(-t*3))+b(x,95)*2)*smooth(0,.12,t)*Math.exp(-t*2.6)*(1+.3*Math.sin(t*120));}},
        bengalas:(s,sr,z)=>{const a=pasoBajo(sr),b=pasoBajo(sr);for(let i=0;i<s.length;i++){const t=i/sr,x=z();let e=0,h=0;for(let k=0;k<6;k++){e+=golpeEn(t,.005+k*.105,.001,58)*(1-k*.07);h+=golpeEn(t,.02+k*.105,.02,3.4);}
            s[i]=a(x,900)*2.4*e+(x-b(x,2600))*.10*h+a(x,260)*.8*h;}},
        evasion:(s,sr,z)=>{const a=pasoBajo(sr),b=pasoBajo(sr);for(let i=0;i<s.length;i++){const t=i/sr,x=z(),c=Math.exp(-Math.pow((t-.24)/.13,2));s[i]=(a(x,500+2600*c)-b(x,240))*1.5*c;}cuerda(s,sr,z,.40,293.7,.20);cuerda(s,sr,z,.47,440,.17);},
        roce:(s,sr,z)=>{const a=pasoBajo(sr),b=pasoBajo(sr);let f=0;for(let i=0;i<s.length;i++){const t=i/sr,x=z(),u=(t-.36)/.12,c=1/(1+u*u*(u>0?.55:1.5)),dop=1.32-.52/(1+Math.exp(-u*2.4));f+=TAU*168*dop/sr;
            s[i]=((a(x,2600*dop*c+320)-b(x,210))*1.5+Math.sin(f)*.16+Math.sin(f*2.01)*.10+b(x,90)*1.3)*c;}},
        derribo:(s,sr,z)=>{bombo(s,sr,z,0,.85);cuerda(s,sr,z,.05,220,.24);cuerda(s,sr,z,.11,293.7,.24);cuerda(s,sr,z,.17,349.2,.24);cuerda(s,sr,z,.23,440,.26);},
        chapuzon:(s,sr,z)=>{const a=pasoBajo(sr),b=pasoBajo(sr);let gota=0,fg=0,fr=900;for(let i=0;i<s.length;i++){const t=i/sr,x=z();if(z()>.9988&&t>.15){gota=1;fr=600+Math.abs(z())*1500;fg=0;}gota*=.9975;fg+=TAU*fr*(1.4-gota*.4)/sr;
            s[i]=a(x,300+3600*Math.exp(-t*4.5))*1.6*(1-Math.exp(-t/.004))*Math.exp(-t*4)+b(x,110)*2.6*Math.exp(-t*7)+(x-a(x,1800))*.14*smooth(.06,.25,t)*Math.exp(-t*2.6)+Math.sin(fg)*gota*.09*Math.exp(-t*1.5);}},
        oleada:(s,sr,z)=>{bombo(s,sr,z,0,.95);bombo(s,sr,z,.42,.7);bombo(s,sr,z,.63,.8);siku(s,sr,z,.42,.42,293.7,.34);siku(s,sr,z,.84,.95,440,.36);siku(s,sr,z,.84,.95,293.7,.18);},
        oleada_as:(s,sr,z)=>{const a=pasoBajo(sr);for(const[t,g]of[[0,1],[.24,.6],[.48,1],[.96,1.05]])bombo(s,sr,z,t,g,54);let f=0,h=0;for(let i=0;i<s.length;i++){const t=i/sr,q=t-.48;if(q<0)continue;f+=TAU*73.4/sr;h+=TAU*77.8/sr;const e=smooth(0,.35,q)*Math.exp(-q*1.05);
            s[i]+=a(Math.tanh(Math.sin(f)*1.8+Math.sin(f*2)*.9+Math.sin(h*2)*.6+Math.sin(f*3)*.5),900+900*e)*.42*e;}siku(s,sr,z,.96,1.3,155.6,.30);siku(s,sr,z,.96,1.3,220,.22);},
        navegar:(s,sr,z)=>{const a=pasoBajo(sr);for(let i=0;i<s.length;i++){const t=i/sr;s[i]=a(z(),1700)*golpeEn(t,0,.0008,95)*1.4+Math.sin(TAU*392*t)*.30*golpeEn(t,0,.002,62);}},
        poscombustion:(s,sr,z)=>{const a=pasoBajo(sr),b=pasoBajo(sr);let f=0,p=0;for(let i=0;i<s.length;i++){const t=i/sr,x=z();f+=TAU*(38+70*Math.exp(-t*16))/sr;if(z()>.994)p=1;p*=.985;
            s[i]=Math.tanh(Math.sin(f)*1.1*Math.exp(-t*9)+(a(x,700+2400*Math.exp(-t*6))*1.2+b(x,120)*3*(1+p*.8))*(1-Math.exp(-t/.012))*Math.exp(-t*2.9));}},
        encendido:(s,sr,z)=>{const a=pasoBajo(sr),b=pasoBajo(sr),c=pasoBajo(sr);let f=0,g=0;for(let i=0;i<s.length;i++){const t=i/sr,x=z(),u=smooth(.1,2.0,t),o=smooth(1.75,2.0,t);f+=TAU*(120+980*u)/sr;g+=TAU*34/sr;
            s[i]=Math.tanh((Math.sin(f)*.10+Math.sin(f*1.505)*.05+Math.sin(f*2.01)*.03)*u*(1-o*.6)+(a(x,240+1500*u)-c(x,90))*.65*u+(b(x,150)*4.2+a(x,2600)*.4+Math.sin(g)*.5)*o*Math.exp(-(t-2)*(t>2?.9:0)))*Math.min(1,t*8)*Math.min(1,(3.58-t)*1.6);}},
        arranque:(s,sr,z)=>{const a=pasoBajo(sr);for(let i=0;i<s.length;i++){const t=i/sr,u=Math.min(1,t/.9);s[i]=(a(z(),180+3000*u*u)-0)*.5*u*u*(t<.9?1:Math.exp(-(t-.9)*9));}bombo(s,sr,z,.9,1.1,48);siku(s,sr,z,.95,1.6,146.8,.26);siku(s,sr,z,1.05,1.5,220,.24);siku(s,sr,z,1.2,1.4,293.7,.22);}
    };
    const tonoSuave=(t,f)=>Math.sin(TAU*f*t)*.72+Math.sin(TAU*f*2*t)*.17+Math.sin(TAU*f*3*t)*.06;
    // Cañón: detonación, golpe grave y cierre metálico; masa y timbre dependen de la aeronave.
    function canon(s,sr,z,d,fuerza){
        const a=pasoBajo(sr),b=pasoBajo(sr),c=pasoBajo(sr),p=d.p;let f=0;
        for(let i=0;i<s.length;i++){
            const t=i/sr,x=z();f+=TAU*(44+p.grave*.25+150*Math.exp(-t*62/p.peso))/sr;
            const boca=a(x,520+p.aire*3.4*Math.exp(-t*30))*1.7*Math.exp(-t*(30/p.peso)),chasquido=(x-b(x,3600+p.indice*120))*.30*Math.exp(-t*120);
            const cierre=(Math.sin(TAU*(700+p.indice*41)*t)+Math.sin(TAU*(1130+p.indice*57)*t)*.6)*.10*golpeEn(t,.022+p.indice*.0004,.0008,95);
            s[i]=Math.tanh((boca+chasquido+Math.sin(f)*.85*Math.exp(-t*(21/p.peso))+cierre+c(x,240)*.7*Math.exp(-t*11))*fuerza)*(1-Math.exp(-t/.0007));
        }
    }
    function generarPCM(tipo,opciones={},tasa=48000){
        if(typeof opciones==='number')opciones={carga:opciones};
        if(!opciones||typeof opciones!=='object')opciones={};
        tasa=Math.round(acotar(tasa,8000,96000,48000));const d=datos(tipo,opciones);if(!d)return new Float32Array(0);
        const n=Math.max(2,Math.round(d.duracion*tasa)),salida=new Float32Array(n),azar=aleatorio(hashTexto(d.tipo)+d.p.semilla+d.nivel*1733);
        let lp=0,sub=0,medio=0,fase=0,media=0;
        const receta=RECETAS[d.tipo];
        if(receta){receta(salida,tasa,azar,d);for(let i=0;i<n;i++)media+=salida[i];return acabar(salida,n,tasa,media/n,d.pico);}
        const k=1-Math.exp(-2*Math.PI*1550/tasa),ks=1-Math.exp(-2*Math.PI*95/tasa),km=1-Math.exp(-2*Math.PI*360/tasa);
        for(let i=0;i<n;i++){
            const t=i/tasa,x=t/d.duracion,blanco=azar();lp+=(blanco-lp)*k;sub+=(blanco-sub)*ks;medio+=(blanco-medio)*km;
            const banda=lp-medio,alto=blanco-lp,ataque=1-Math.exp(-t/.0018),final=Math.min(1,(n-1-i)/(tasa*.018));
            let v=0,envolvente=ataque*Math.exp(-x*5);
            switch(d.tipo){
                case 'click': v=(alto*.42+banda*.55+medio*.35)*ataque*Math.exp(-t*135);break;
                case 'laser_enemigo':{
                    const pulso=Math.exp(-t*(24/d.p.peso))+Math.exp(-Math.abs(t-.026-d.p.indice*.0004)*180)*.24;
                    fase+=2*Math.PI*(45+100*Math.exp(-t*38/d.p.peso))/tasa;
                    const metal=Math.sin(2*Math.PI*(740+d.p.indice*39)*t)*Math.exp(-t*72)*.065;
                    v=(banda*(1.0+d.p.indice*.025)+alto*(.13+(d.p.indice%4)*.025)+medio*.75+Math.sin(fase)*.15)*ataque*pulso+metal;
                    break;
                }
                case 'poder_solar':{
                    const caida=1.6;
                    fase+=2*Math.PI*(28+70*Math.exp(-t*9))/tasa;
                    const retumbo=1+.25*Math.sin(t*23)+.17*Math.sin(t*11.1);
                    v=(sub*2.2+medio*.75+lp*.45*Math.exp(-t*3)+Math.sin(fase)*.18)*ataque*Math.exp(-t*caida)*retumbo;
                    v+=alto*.18*Math.exp(-t*23)*ataque;break;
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
            salida[i]=v*final;media+=salida[i];
        }
        return acabar(salida,n,tasa,media/n,d.pico);
    }
    // Se elimina continua antes de normalizar y aplicar una salida sin clic.
    function acabar(salida,n,tasa,media,techo){
        let pico=0;for(let i=0;i<n;i++){const borde=Math.min(1,i/(tasa*.0015),(n-1-i)/(tasa*.018));salida[i]=(salida[i]-media)*Math.max(0,borde);pico=Math.max(pico,Math.abs(salida[i]));}
        const ganancia=techo/Math.max(.001,pico);for(let i=0;i<n;i++)salida[i]*=ganancia;
        salida[0]=salida[n-1]=0;return salida;
    }
    function smooth(a,b,x){const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);}
    // Bucles continuos: el final se funde con el principio, sin respiración ni clic.
    function ruidoMotor(tipo,tasa){
        const segundos=tipo==='hangar'?9:3.7,n=Math.round(tasa*segundos),cruce=Math.round(tasa*.35),total=n+cruce,bruto=new Float32Array(total),azar=aleatorio(hashTexto(tipo)+29029);
        let grave=0,medio=0,agudo=0,fase=0,crepita=0;const kg=1-Math.exp(-TAU*75/tasa),km=1-Math.exp(-TAU*540/tasa),ka=1-Math.exp(-TAU*2700/tasa);
        const golpes=[[1.3,410,.10],[1.52,640,.05],[4.7,298,.12],[7.4,523,.07]];
        for(let i=0;i<total;i++){
            const t=i/tasa,r=azar();grave+=(r-grave)*kg;medio+=(r-medio)*km;agudo+=(r-agudo)*ka;fase+=TAU*57/tasa;let v=0;
            switch(tipo){
                case 'nucleo':v=grave*2.8+medio*.8+Math.sin(fase)*.055+Math.sin(fase*2.013)*.018;break;
                case 'aire':v=agudo-medio*.55;break;
                case 'combustion':if(azar()>.9965)crepita=1;crepita*=.991;v=medio*1.4+grave*1.1+medio*crepita*1.9;break;
                case 'silbido':v=(Math.sin(TAU*1180*t)*.30+Math.sin(TAU*1776*t+.4*Math.sin(TAU*3*t))*.16+Math.sin(TAU*2368*t)*.08+Math.sin(TAU*590*t)*.16)*(.86+.14*Math.sin(TAU*2.1*t))+(agudo-medio)*.12;break;
                case 'viento':v=(agudo*.5+medio*.9-grave*.8)*(.72+.20*Math.sin(TAU*.54*t)+.12*Math.sin(TAU*1.35*t+1));break;
                case 'hangar':{v=grave*1.1+medio*.10+Math.sin(TAU*50*t)*.035+Math.sin(TAU*100*t)*.018;
                    for(const[t0,f,g]of golpes){const q=t-t0;if(q>0&&q<2.4)v+=g*(Math.sin(TAU*f*q)*.6+Math.sin(TAU*f*2.76*q)*.3+Math.sin(TAU*f*5.4*q)*.12)*(1-Math.exp(-q/.004))*(Math.exp(-q*4)*.7+Math.exp(-q*1.5)*.18);}break;}
                default:v=grave*3+Math.sin(fase*.53)*.035;
            }
            bruto[i]=Math.tanh(v)*.62;
        }
        const pcm=bruto.subarray(0,n);for(let i=0;i<cruce;i++){const x=i/cruce;pcm[i]=pcm[i]*Math.sqrt(x)+bruto[n+i]*Math.sqrt(1-x);}
        return pcm;
    }
    // Eco de valle: primeras reflexiones de las laderas y una cola oscura y ancha.
    function respuestaValle(tasa,canal){
        const n=Math.round(tasa*2.1),pcm=new Float32Array(n),azar=aleatorio(7411+canal*977),lp=pasoBajo(tasa);
        for(let i=0;i<n;i++){const t=i/tasa;pcm[i]=lp(azar(),380+3400*Math.exp(-t*3.2))*Math.exp(-t*3.1)*smooth(.008,.07,t)*.8;}
        for(const[t,g]of[[.041+canal*.007,.5],[.093-canal*.011,.38],[.171+canal*.013,.30],[.292-canal*.017,.24]]){const k=Math.round(t*tasa);for(let i=0;i<90;i++)pcm[k+i]+=azar()*g*Math.exp(-i/22);}
        return pcm;
    }
    const ENVIO=Object.freeze({click:0,navegar:0,compra:.05,buscando:.02,bloqueo:.06,alerta_misil:.03,bloqueado:.05,error:.03,explosion:.42,explosion_grande:.55,trueno:.7,disparo:.10,disparo_overdrive:.14,misil_lanzar:.30,misil_lejano:.45,roce:.22,derribo:.34,
        oleada:.45,oleada_as:.5,victoria:.4,derrota:.4,arranque:.45,encendido:.25,implosion:.4,lanza:.3,poder_solar:.4,chapuzon:.25});
    const FRECUENTES=['navegar','click','disparo','impacto','impacto_escudo','explosion','explosion_grande','misil_lanzar','bengalas','roce','derribo','poscombustion','dano_jugador','alerta_misil','oleada'];
    function crear(opciones={}){
        let ctx=opciones.contexto||opciones.ctx||null,propio=!ctx,mezcla=null,maestro=null,compresor=null,limitador=null,salida=null,filtro=null,eco=null,retorno=null,ambienteActual=null;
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
            if(ctx.createConvolver){
                eco=ctx.createConvolver();retorno=ctx.createGain();retorno.gain.value=.9;const b=ctx.createBuffer(2,Math.round(ctx.sampleRate*2.1),ctx.sampleRate);for(let c=0;c<2;c++)b.getChannelData(c).set(respuestaValle(ctx.sampleRate,c));
                eco.buffer=b;eco.connect(retorno);retorno.connect(maestro);nodosBus.push(eco,retorno);
            }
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
        function apagarAmbiente(){if(!ambienteActual)return;const a=ambienteActual;ambienteActual=null;set(a.gain.gain,0,ctx.currentTime,.12);try{a.fuente.stop(ctx.currentTime+.5);}catch(_){}a.fuente.onended=()=>{desconectar(a.fuente);desconectar(a.gain);};}
        function detener(){for(const v of [...voces])pararVoz(v);apagarMotor();apagarAmbiente();if(retorno)set(retorno.gain,0,ctx.currentTime,.03);ultimos.clear();}
        // Sonido del lugar. Idempotente: se puede pedir en cada fotograma.
        function ambiente(tipo,nivel=1){
            if(!tipo||!ctx||!disponible()){if(ambienteActual)apagarAmbiente();return false;}
            if(ambienteActual?.tipo!==tipo){apagarAmbiente();const fuente=ctx.createBufferSource(),gain=ctx.createGain();fuente.buffer=bufferMotor(tipo);fuente.loop=true;gain.gain.value=0;fuente.connect(gain);gain.connect(mezcla);fuente.start(ctx.currentTime);ambienteActual={tipo,fuente,gain};}
            set(ambienteActual.gain.gain,.42*acotar(nivel,0,1,1),ctx.currentTime,.6);return true;
        }
        // Prepara los sonidos habituales en huecos libres, para que el primer disparo no cueste un tirón.
        let colaPrevia=null,variacion=0;
        function precalentar(lista=FRECUENTES){
            if(colaPrevia||!ctx||destruido)return;colaPrevia=[...['nucleo','aire','grave','combustion','silbido','viento'].map(t=>()=>bufferMotor(t)),...lista.map(t=>()=>obtenerBuffer(t,{}))];
            const libre=raiz?.requestIdleCallback?f=>raiz.requestIdleCallback(f,{timeout:900}):f=>setTimeout(f,60);
            const seguir=()=>{if(destruido||!colaPrevia.length)return;try{colaPrevia.shift()();}catch(_){colaPrevia.length=0;}libre(seguir);};libre(seguir);
        }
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
            // Ni dos disparos ni dos explosiones suenan exactamente igual.
            if(fuente.playbackRate&&!parametros.exacto&&d.prioridad<7)fuente.playbackRate.value=1+Math.sin(++variacion*12.9898)*.045;
            gain.gain.value=volumenLocal*(d.tipo==='click'?.55:1);pan.pan.value=acotar(parametros.pan??0,-1,1,0);
            const nodos=[fuente,gain,pan],lejos=acotar(parametros.distancia??0,0,6000,0);let origen=fuente;
            // El aire se come los agudos y retrasa la explosión lejana.
            if(lejos>0){const aire=ctx.createBiquadFilter();aire.type='lowpass';aire.Q.value=.4;aire.frequency.value=380+17000*Math.exp(-lejos/420);fuente.connect(aire);origen=aire;nodos.push(aire);gain.gain.value*=1/(1+lejos/260);}
            origen.connect(gain);gain.connect(pan);pan.connect(mezcla);
            const envio=ENVIO[d.tipo]??.12;
            if(eco&&envio>0){const g=ctx.createGain();g.gain.value=envio*(1+Math.min(1.4,lejos/700));pan.connect(g);g.connect(eco);nodos.push(g);set(retorno.gain,.9,ahora,.02);}
            const voz={fuente,nodos,inicio,prioridad:d.prioridad};voces.add(voz);fuente.onended=()=>limpiarVoz(voz);
            try{fuente.start(inicio);fuente.stop(inicio+buffer.duration*1.06+.025);}catch(_){limpiarVoz(voz);return false;}
            ultimos.set(clave,inicio);emitidas++;picoVoces=Math.max(picoVoces,voces.size);return true;
        }
        function bufferMotor(tipo){const clave='motor:'+tipo;if(cache.has(clave))return cache.get(clave);const pcm=ruidoMotor(tipo,ctx.sampleRate),b=ctx.createBuffer(2,pcm.length,ctx.sampleRate),corte=Math.round(pcm.length*.37),der=b.getChannelData(1);b.getChannelData(0).set(pcm);der.set(pcm.subarray(corte));der.set(pcm.subarray(0,corte),pcm.length-corte);cache.set(clave,b);return b;}
        function asegurarMotor(){
            if(motorActual)return;
            const fuentes=[],nodos=[],capas={};
            for(const tipo of ['nucleo','aire','grave','combustion','silbido','viento']){
                const fuente=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();fuente.buffer=bufferMotor(tipo);fuente.loop=true;g.gain.value=0;
                const banda=tipo==='aire'||tipo==='viento';f.type=banda?'bandpass':'lowpass';f.Q.value=banda?.45:.55;f.frequency.value=tipo==='grave'?180:tipo==='aire'?950:tipo==='viento'?700:tipo==='silbido'?5200:1200;
                fuente.connect(f);f.connect(g);g.connect(mezcla);fuente.start(ctx.currentTime);fuentes.push(fuente);nodos.push(fuente,f,g);capas[tipo]={fuente,filtro:f,gain:g};
            }
            motorActual={fuentes,nodos,capas,modelo:null};
        }
        function motor(activo,potencia=0,boost=false,modeloId='NAVE_CONDOR_X',vuelo={}){
            if(!activo||destruido||mute||volumen<=0||pausado||documento?.hidden){apagarMotor();return false;}
            if(!ctx)return false;if(!disponible())return false;asegurarMotor();
            const p=perfil(modeloId),n=ctx.currentTime,pot=acotar(potencia,0,1.7,0),fuerte=!!boost,capas=motorActual.capas;
            motorActual.modelo=p.id;
            set(capas.nucleo.fuente.playbackRate,(.62+pot*.34)*(p.grave/61),n,.28);
            set(capas.nucleo.filtro.frequency,650+p.aire*.5+pot*550,n,.28);set(capas.nucleo.gain.gain,(.17+pot*.09)*Math.sqrt(p.peso),n,.2);
            set(capas.aire.fuente.playbackRate,.76+pot*.26,n,.25);set(capas.aire.filtro.frequency,650+pot*1050+p.indice*18,n,.22);set(capas.aire.gain.gain,.08+pot*pot*.08+(fuerte?.035:0),n,.16);
            set(capas.grave.fuente.playbackRate,.85+p.indice*.009+pot*.08,n,.25);set(capas.grave.gain.gain,(.12+pot*.035)*p.peso,n,.22);
            set(capas.combustion.fuente.playbackRate,.9+pot*.1,n,.2);set(capas.combustion.filtro.frequency,850+pot*450,n,.18);set(capas.combustion.gain.gain,fuerte?.23:0,n,.09);
            // Turbina y viento: el silbido sigue a las revoluciones; el aire, a la velocidad, la fuerza G y el rasante.
            const g=acotar(vuelo.g??1,0,9,1),rasante=acotar(vuelo.rasante??0,0,1,0),interior=!!vuelo.interior;
            set(capas.silbido.fuente.playbackRate,(.58+pot*.40+(fuerte?.05:0))*(.94+p.indice*.012),n,.45);set(capas.silbido.gain.gain,(.012+pot*.020)*(interior?1.7:1)*(1.15-p.peso*.3),n,.3);
            set(capas.viento.fuente.playbackRate,.7+pot*.45,n,.2);set(capas.viento.filtro.frequency,380+pot*820+(g-1)*150,n,.12);
            set(capas.viento.gain.gain,Math.min(.42,.03+pot*pot*.10+Math.max(0,g-1.4)*.045+rasante*.12)*(interior?.6:1),n,.12);
            return true;
        }
        function pausar(){pausado=true;detener();}
        function continuar(){if(!destruido&&!documento?.hidden)pausado=false;}
        const visibilidad=()=>{if(documento.hidden)pausar();else continuar();};
        const cerrarPagina=()=>pausar();
        documento?.addEventListener?.('visibilitychange',visibilidad);raiz?.addEventListener?.('pagehide',cerrarPagina);
        function destruir(){if(destruido)return;detener();destruido=true;for(const n of nodosBus)desconectar(n);cache.clear();documento?.removeEventListener?.('visibilitychange',visibilidad);raiz?.removeEventListener?.('pagehide',cerrarPagina);if(propio&&ctx?.close&&ctx.state!=='closed'){try{const p=ctx.close();if(p?.catch)p.catch(()=>{});}catch(_){}}}
        return Object.freeze({configurar,activar,contexto:()=>ctx,bus:()=>mezcla,efecto,motor,ambiente,precalentar,firma:op=>efecto(op?.sobrecarga?'disparo_overdrive':'disparo',op||{}),pausar,continuar,detener,destruir,
            diagnostico:()=>({voces:voces.size,limiteVoces:LIMITE,picoVoces,emitidas,omitidas,buffers:cache.size,motor:!!motorActual,capasMotor:motorActual?6:0,ambiente:ambienteActual?.tipo||null,modeloMotor:motorActual?.modelo||null,volumen,mute,pausado,destruido,estadoContexto:ctx?.state||'sin-activar'})});
    }
    return Object.freeze({crear,perfiles,perfil,generarPCM,tipos:Object.freeze(Object.keys(configuraciones))});
});
