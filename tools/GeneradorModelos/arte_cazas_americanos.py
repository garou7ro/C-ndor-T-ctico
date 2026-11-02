"""Cuatro interpretaciones aeronáuticas, modeladas con arquitecturas independientes.

Los puntos están en el sistema del taller: X lateral, Y hacia el morro, Z arriba.
No se importan modelos externos. Los acabados son los materiales del juego.
"""
import math


def _interp(nodos, y):
    for a, b in zip(nodos, nodos[1:]):
        if b[0] <= y <= a[0]:
            t=(a[0]-y)/(a[0]-b[0]);t=t*t*(3-2*t)
            return tuple(a[k]*(1-t)+b[k]*t for k in range(1,4))
    return nodos[0][1:] if y>nodos[0][0] else nodos[-1][1:]


def _casco(g,m,nodos,nombre,plano=.25,radomo=3.0):
    estaciones=[]
    # Las estaciones originales son decisiones de volumen, no escalas del mismo casco.
    for a,b in zip(nodos,nodos[1:]):
        for j in range(4):
            y=a[0]+(b[0]-a[0])*j/4
            estaciones.append((y,*_interp(nodos,y)))
    estaciones.append(nodos[-1])
    o=g.loft('Casco_'+nombre,estaciones,m['casco'],lados=48,plano=plano)
    o.data.materials.append(m['panel']);o.data.materials.append(m['trim'])
    for f in o.data.polygons:
        co=sum((o.data.vertices[i].co for i in f.vertices),g.Vector())/len(f.vertices)
        if co.y>radomo or co.z<-.24:f.material_index=1
        elif abs(co.x)<.10 and -1.55<co.y<.8:f.material_index=2
    return o


def _ala(g,m,sec,lado,nombre,alto=.04,esp=.13,estilo=0):
    """Perfil cerrado con larguero claro, punta y paneles dentro de la misma malla."""
    densas=[]
    for a,b in zip(sec,sec[1:]):
        for j in range(4):
            t=j/4;densas.append(tuple(a[k]*(1-t)+b[k]*t for k in range(3)))
    densas.append(sec[-1]);n=24;verts=[];faces=[];materials=[]
    span=sec[-1][0]
    for abajo in (False,True):
        for x,le,te in densas:
            for j in range(n+1):
                t=j/n
                # Cámara suavemente adelantada; raíz maciza y filo fino.
                z=math.sin(math.pi*t)**.7*esp*(1-.75*x/span)
                verts.append((lado*x,le*(1-t)+te*t,alto+z*(-.6 if abajo else 1)))
    capa=len(densas)*(n+1)
    for abajo in (False,True):
        off=capa if abajo else 0
        for i in range(len(densas)-1):
            for j in range(n):
                a=off+i*(n+1)+j;b=a+n+1
                faces.append((a,a+1,b+1,b) if (lado>0)!=abajo else (a,b,b+1,a+1))
                frac=(densas[i][0]+densas[i+1][0])/(2*span);t=(j+.5)/n
                # Cuatro firmas cromáticas, con anchos legibles en tamaño de juego.
                if estilo==0:idx=1 if t<.085 or t>.92 else (2 if .63<frac<.79 and .16<t<.62 else 0)
                elif estilo==1:idx=1 if t<.085 or frac>.88 else (2 if .48<frac<.62 else 0)
                elif estilo==2:idx=1 if t>.76 or frac>.9 else (2 if .16<t<.27 else 0)
                else:idx=1 if t<.08 or t>.90 else (2 if .68<frac<.78 or .80<frac<.86 else 0)
                materials.append(idx)
    borde=list(range(n+1))+[i*(n+1)+n for i in range(1,len(densas))]+list(range(capa-2,capa-n-2,-1))+[i*(n+1) for i in range(len(densas)-2,0,-1)]
    for a,b in zip(borde,borde[1:]+borde[:1]):faces.append((a,b,b+capa,a+capa));materials.append(1)
    o=g.malla('Casco_'+nombre,verts,faces,m['casco'],True)
    o.data.materials.append(m['panel']);o.data.materials.append(m['trim'])
    for f,idx in zip(o.data.polygons,materials):f.material_index=idx
    # Elevón separado y juntas de bisagra visibles sin apilar una segunda ala.
    control=[(x,te-.025,te-.19) for x,le,te in sec]
    g.superficie('Trim_Elevon_'+nombre,control,m['trim'],lado,.026,alto)
    for f in (.42,.72):
        x=span*f
        le,te=g.interpolar_ala(sec,x)
        g.tubo('Metal_Bisagra_'+nombre,[(lado*(x-.07),te-.03,alto+.02),(lado*(x+.07),te-.03,alto+.02)],.017,m['metal'])
    # Escotillas de servicio y señal de escuadrón, a ras del perfil calculado.
    # Sólo las alas principales llevan estos detalles: no se repiten en cada aleta.
    if span>2.2:
        def altura(x,y):
            le,te=g.interpolar_ala(sec,x);t=max(0,min(1,(le-y)/(le-te)))
            return alto+math.sin(math.pi*t)**.7*esp*(1-.75*x/span)+.010
        for frac in (.34,.55):
            x=span*frac;le,te=g.interpolar_ala(sec,x);cy=le*.42+te*.58
            p=[(x-.12,cy+.20),(x+.12,cy+.12),(x+.12,cy-.16),(x-.12,cy-.08)]
            g.tubo('Panel_Escotilla_Alar',[(lado*xx,yy,altura(xx,yy)) for xx,yy in p+p[:1]],.007,m['panel'])
            for xx,yy in (p[0],p[2]):
                g.tubo('Metal_Cierre_Alar',[(lado*(xx-.027),yy,altura(xx,yy)+.004),(lado*(xx+.027),yy,altura(xx,yy)+.004)],.010,m['metal'])
        x=span*.76;le,te=g.interpolar_ala(sec,x);cy=le*.42+te*.58
        p=[(x-.12,cy+.10),(x+.12,cy+.025),(x+.12,cy-.025),(x-.02,cy+.015),(x-.02,cy-.10),(x-.12,cy-.06)]
        g.malla('Panel_Emblema_Escuadron',[(lado*xx,yy,altura(xx,yy)+.004) for xx,yy in p],[tuple(range(len(p)))],m['blanco'])
    return o


def _deriva(g,m,x,y,z,altura,lado,estilo=0):
    # Toda la base se sumerge en la góndola; el timón ocupa el borde de salida.
    cant=lado*(.34 if estilo!=2 else .12)
    perfil=[(x,y,z),(x+cant,y-.65,z+altura),(x+cant,y-1.20,z+altura*.91),(x+cant*.28,y-1.68,z+.04)]
    o=g.poligono_solido('Casco_Deriva_Esculpida',perfil,m['casco'],.055)
    b=o.modifiers.new('Borde_de_ataque','BEVEL');b.width=.025;b.segments=2
    g.poligono_solido('Panel_Timon_Separado',[(x+cant*.30,y-1.72,z+.04),(x+cant,y-1.24,z+altura*.91),(x+cant*.85,y-1.43,z+altura*.75),(x+cant*.25,y-1.9,z+.03)],m['panel'],.04)
    # Filete lateral largo sobre la deriva; pie y cabeza adaptados a la inclinación.
    for costado in (-1,1):
        g.tubo('Trim_Insignia_Deriva',[(x+cant*.22+costado*.062,y-.47,z+altura*.22),(x+cant*.80+costado*.062,y-.91,z+altura*.75)],.025,m['trim'])


def _cabina(g,m,y,z,largo,ancho,alto=.30,angular=False):
    nodos=[(y+largo*.5,.015,.018,z-.015),(y+largo*.34,ancho*.52,alto*.64,z),
           (y+largo*.10,ancho,alto,z),(y-largo*.22,ancho*.91,alto*.85,z),
           (y-largo*.45,ancho*.42,alto*.24,z),(y-largo*.50,.015,.01,z-.04)]
    g.loft('Canopy_Cristal_Conformal',nodos,m['cabina'],lados=12 if angular else 32,suave=not angular,plano=.18)
    # Las jambas acompañan el volumen de la cúpula, en lugar de un marco de cápsula.
    for lado in (-1,1):
        g.tubo('Metal_Marco_Optico',[(lado*w,yy,zz) for yy,w,h,zz in nodos],.022,m['metal'])
    yy=y-largo*.22;w=ancho*.91;h=alto*.85
    g.tubo('Panel_Arco_Optico',[(math.cos(i*math.pi/16)*w,yy,z+math.sin(i*math.pi/16)*h) for i in range(17)],.018,m['panel'])


def _admisiones(g,m,x,y,z,w,h,angular=True):
    # Los labios exteriores y el conducto interior son anillos, no cajas negras pegadas.
    borde=[(-1,.75),(.55,1),(1,.42),(.83,-.85),(-.65,-1),(-1,-.35)] if angular else [(math.cos(i*math.tau/24),math.sin(i*math.tau/24)) for i in range(24)]
    vs=[];n=len(borde)
    for d,s in ((.06,1),(.07,.84),(-.65,.70),(-.74,.2)):
        vs.extend((x+u*w*s,y+d,z+v*h*s) for u,v in borde)
    g.malla('Metal_Labio_Admision',vs,[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)],m['metal'],not angular)
    g.malla('Panel_Conducto_Profundo',vs,[(i+n,(i+1)%n+n,(i+1)%n+2*n,i+2*n) for i in range(n)]+[(i+2*n,(i+1)%n+2*n,(i+1)%n+3*n,i+3*n) for i in range(n)]+[tuple(range(3*n,4*n))],m['oscuro'],not angular)
    for j in range(5):
        g.tubo('Metal_Estator_Admision',[(x-w*.53+j*w*.265,y-.63,z-h*.46),(x-w*.53+j*w*.265,y-.63,z+h*.46)],.014,m['metal'])


def _motor(g,m,x,y,z,r,vector=False):
    if vector:
        # Cámara rectangular con cuatro paredes y dos grandes rampas de deflexión.
        w=r*1.18;h=r*.59
        for lado in (-1,1):
            g.placa('Metal_Rampa_Vectorial',[(x-w,y+.4,z+lado*h),(x+w,y+.4,z+lado*h),(x+w*.94,y-.36,z+lado*h*.68),(x-w*.94,y-.36,z+lado*h*.68)],m['metal'],.035)
            g.placa('Panel_Pared_Tobera',[(x+lado*w,y+.4,z-h),(x+lado*w,y+.4,z+h),(x+lado*w*.94,y-.36,z+h*.68),(x+lado*w*.94,y-.36,z-h*.68)],m['panel'],.025)
        for j in range(7):
            xx=x+w*(-.8+j*.266)
            g.tubo('Panel_Petalo_Vectorial',[(xx,y+.33,z+h+.022),(xx,y-.28,z+h*.72+.022)],.012,m['oscuro'])
        g.loft('Emision_Motor',[(y+.22,w*.73,h*.62,z),(y+.21,.01,.01,z)],m['luz'],x,24)
    else:
        # Cuello de titanio y corona de pétalos de espesor físico.
        g.loft('Metal_Collar_Termico',[(y+.36,r*1.06,r*.95,z),(y+.10,r,r*.89,z)],m['metal'],x,32,cerrado=False)
        g.loft('Panel_Camara_Combustion',[(y-.29,r*.82,r*.74,z),(y+.12,r*.50,r*.45,z)],m['oscuro'],x,32,cerrado=False)
        for i in range(16):
            a=i*math.tau/16;b=a+math.tau/16*.87
            pts=[]
            for yy,rr in ((y+.1,r),(y-.3,r*.85)):
                pts.extend((x+math.cos(t)*rr,yy,z+math.sin(t)*rr*.90) for t in (a,b))
            g.malla('Metal_Petalo_Ceramico',pts,[(0,1,3,2)],m['metal'])
        g.loft('Emision_Motor',[(y+.11,r*.46,r*.4,z),(y+.105,.005,.005,z)],m['luz'],x,24)


def _detalle_lomo(g,m,nodos,y0,y1,ancho=.15,numero=6):
    for s in (-1,1):
        for j in range(numero):
            y=y0+(y1-y0)*j/max(1,numero-1);w,h,z=_interp(nodos,y)
            x=s*w*.50;zz=z+h*.87+.014
            g.tubo('Panel_Rejilla_Dorsal',[(x-s*ancho,y,zz),(x+s*ancho,y-.065,zz)],.015,m['panel'])
        # Escotillas curvadas y dos pasadores de cierre, asentados sobre el lomo.
        puntos=[]
        for y in (y0+.18,y0-.20,y1-.18):
            w,h,z=_interp(nodos,y);puntos.append((s*w*.70,y,z+h*.70+.012))
        g.tubo('Panel_Junta_Mantenimiento',puntos,.009,m['panel'])


def _sensor(g,m,x,y,z):
    g.placa('Panel_Sensor_Rombo',[(x-.08,y+.14,z),(x+.08,y+.14,z),(x+.12,y-.06,z),(x,y-.14,z),(x-.12,y-.06,z)],m['panel'],.04)
    g.tubo('Luz_Lente_Sensor',[(x-.045,y+.08,z+.026),(x+.045,y+.08,z+.026)],.012,m['linea'])


def _espectro(g,m):
    n=[(4.35,.015,.015,-.05),(3.35,.30,.15,-.04),(2.55,.50,.26,0),(1.60,.78,.33,.02),(.40,1.04,.37,.01),(-.65,1.10,.33,0),(-1.75,1.0,.27,-.02),(-2.9,.84,.22,-.02),(-3.70,.76,.17,-.025)]
    _casco(g,m,n,'Espectro_Diamante',.65,3.43)
    _cabina(g,m,2.0,.31,1.66,.30,.28,True)
    for s in (-1,1):
        _ala(g,m,[(.58,1.50,-1.72),(1.32,1.0,-1.83),(3.26,-.93,-2.65),(3.37,-1.42,-2.48)],s,'Espectro_Lambda',esp=.19,estilo=0)
        # Dos hombros de admisión con labios angulares y rampas superiores.
        g.loft('Casco_Hombro_Furtivo',[(1.38,.26,.23,-.11),(.55,.43,.30,-.12),(-1.3,.41,.29,-.12),(-3.15,.34,.22,-.08)],m['casco'],s*.70,24,plano=.7,cerrado=False)
        _admisiones(g,m,s*.73,1.40,-.11,.28,.235)
        _ala(g,m,[(.58,-2.15,-3.50),(1.39,-2.58,-3.96),(2.15,-3.21,-3.65)],s,'Espectro_Estabilizador',alto=.04,esp=.10,estilo=1)
        _deriva(g,m,s*.77,-1.85,.17,.94,s)
        _motor(g,m,s*.62,-3.66,-.03,.31,True)
        _sensor(g,m,s*.35,2.78,.20)
        g.tubo('Trim_Borde_Chine',[(s*.29,3.12,.08),(s*.68,1.88,.10),(s*1.14,.3,.09)],.018,m['trim'])
    _detalle_lomo(g,m,n,.40,-1.18,.12,6)


def _prisma(g,m):
    n=[(4.05,.015,.015,-.02),(3.18,.26,.19,0),(2.38,.48,.32,.04),(1.4,.71,.43,.04),(.30,.91,.48,.01),(-.80,.91,.45,-.025),(-1.90,.71,.36,-.02),(-3.03,.45,.32,0),(-3.64,.39,.30,0)]
    _casco(g,m,n,'Prisma_Monocasco',.35,3.25)
    _cabina(g,m,1.84,.39,1.82,.315,.35)
    for s in (-1,1):
        _ala(g,m,[(.57,.91,-1.77),(1.28,.58,-1.90),(2.65,-.82,-2.08),(2.75,-1.38,-1.95)],s,'Prisma_Trapezoide',esp=.17,estilo=1)
        _ala(g,m,[(.34,-2.20,-3.56),(1.12,-2.50,-3.72),(1.94,-3.02,-3.53)],s,'Prisma_Cola',esp=.09,alto=.03,estilo=1)
        # Carenados S-duct con joroba delante del ala y garganta real.
        g.loft('Casco_Carena_Sduct',[(1.50,.23,.26,-.13),(.85,.34,.33,-.12),(-.20,.31,.31,-.12),(-1.1,.19,.22,-.11)],m['casco'],s*.64,28,plano=.45,cerrado=False)
        _admisiones(g,m,s*.64,1.50,-.13,.24,.25)
        _deriva(g,m,s*.61,-1.80,.25,1.00,s)
        _sensor(g,m,s*.25,2.79,.24)
    # Una única tapa octogonal: el marco y la pintura son regiones contiguas,
    # nunca dos tapas superpuestas que puedan cruzarse al triangular el GLB.
    esquinas=[(-.17,.59),(.17,.59),(.36,.35),(.36,-.22),
              (.18,-.49),(-.18,-.49),(-.36,-.22),(-.36,.35)]
    contorno=[]
    for a,b in zip(esquinas,esquinas[1:]+esquinas[:1]):
        for j in range(3):
            t=j/3;contorno.append((a[0]*(1-t)+b[0]*t,a[1]*(1-t)+b[1]*t))
    centro=(0,.05);cantidad=len(contorno)
    def sobre_casco(x,y,offset=.045):
        w,h,z=_interp(n,y)
        # .675 = (1 + plano .35) / 2, igual al perfil del monocasco.
        return (x,y,z+h*max(0,1-(x/w)**2)**.675+offset)
    vs=[sobre_casco(*centro)];fs=[];indices_material=[]
    radios=(.18,.36,.54,.72,1)
    for radio in radios:
        for px,py in contorno:
            x=centro[0]+(px-centro[0])*radio;y=centro[1]+(py-centro[1])*radio
            vs.append(sobre_casco(x,y))
    for j in range(cantidad):
        fs.append((0,1+j,1+(j+1)%cantidad));indices_material.append(1)
    for r in range(len(radios)-1):
        for j in range(cantidad):
            a=1+r*cantidad+j;b=1+r*cantidad+(j+1)%cantidad
            fs.append((a,b,b+cantidad,a+cantidad))
            indices_material.append(0 if r==len(radios)-2 else 1)
    # Canto real fino, conectado al último anillo sin una segunda superficie.
    inicio_borde=len(vs);vs.extend(sobre_casco(x,y,.022) for x,y in contorno)
    inicio_superior=1+(len(radios)-1)*cantidad
    for j in range(cantidad):
        k=(j+1)%cantidad
        fs.append((inicio_superior+j,inicio_superior+k,inicio_borde+k,inicio_borde+j));indices_material.append(0)
    tapa=g.malla('Panel_Compuerta_Octogonal_Conformal',vs,fs,m['panel'],True)
    tapa.data.materials.append(m['trim'])
    for cara,indice in zip(tapa.data.polygons,indices_material):cara.material_index=indice
    _motor(g,m,0,-3.73,0,.40)
    _detalle_lomo(g,m,n,-.65,-1.45,.11,5)


def _martillo(g,m):
    n=[(4.30,.012,.013,0),(3.44,.26,.20,.01),(2.58,.41,.28,.035),(1.65,.47,.32,.04),(.42,.56,.30,.01),(-.75,.55,.28,-.025),(-1.90,.48,.24,-.04),(-3.36,.32,.17,-.06)]
    _casco(g,m,n,'Martillo_Espina',.12,3.48)
    _cabina(g,m,1.78,.34,2.03,.28,.31)
    for s in (-1,1):
        # Góndolas profundas independientes, con el valle central propio del F-15.
        canal=[(1.12,.33,.36,-.15),(.55,.44,.39,-.13),(-.72,.47,.42,-.12),(-1.80,.44,.38,-.11),(-2.98,.38,.34,-.08),(-3.55,.34,.30,-.055)]
        g.loft('Casco_Gondola_Martillo',canal,m['casco'],s*.72,32,plano=.48,cerrado=False)
        _admisiones(g,m,s*.72,1.17,-.15,.335,.36)
        _ala(g,m,[(.68,.40,-1.47),(1.38,.32,-1.68),(3.53,-.35,-1.97),(3.68,-.85,-1.86)],s,'Martillo_Hombro',esp=.16,estilo=2)
        _ala(g,m,[(.72,-2.30,-3.67),(1.34,-2.67,-3.97),(2.0,-3.10,-3.75)],s,'Martillo_Estabilizador',alto=-.04,esp=.08,estilo=2)
        _deriva(g,m,s*.79,-1.62,.23,1.20,s,2)
        _motor(g,m,s*.72,-3.62,-.06,.35)
        # Rail y misil corto bajo el ala, contenidos dentro de su silueta.
        g.loft('Metal_Rail_Martillo',[(.0,.045,.095,-.16),(-1.42,.045,.095,-.16)],m['metal'],s*1.65,12)
        g.loft('Panel_Munition_Martillo',[(.34,.008,.008,-.30),(.07,.075,.075,-.30),(-1.3,.075,.075,-.30),(-1.48,.04,.04,-.30)],m['panel'],s*1.65,16)
        for j in range(6):
            yy=.35-j*.18
            g.tubo('Panel_Prise_Air_Martillo',[(s*.53,yy,.267),(s*.91,yy-.065,.267)],.015,m['panel'])
        g.tubo('Trim_Liseret_Gondola',[(s*1.05,.55,.06),(s*1.14,-.65,.04),(s*.99,-2.62,.04)],.025,m['trim'])
    _sensor(g,m,0,3.0,.25)


def _aguijon(g,m):
    n=[(4.48,.010,.012,-.025),(3.40,.22,.17,-.015),(2.43,.34,.26,0),(1.51,.39,.33,.03),(.55,.46,.35,.025),(-.55,.51,.34,0),(-1.62,.46,.32,-.02),(-2.75,.34,.29,-.035),(-3.66,.30,.26,-.03)]
    _casco(g,m,n,'Aguijon_Aguja',.03,3.47)
    _cabina(g,m,1.91,.28,1.96,.30,.40)
    # Admisión ventral ovalada con la envolvente del conducto independiente.
    g.loft('Casco_Tunel_Ventral',[(1.30,.31,.29,-.33),(.61,.36,.31,-.30),(-.45,.34,.28,-.26),(-1.6,.25,.22,-.22)],m['casco'],0,32,cerrado=False)
    _admisiones(g,m,0,1.33,-.34,.31,.28,False)
    for s in (-1,1):
        _ala(g,m,[(.34,.40,-1.69),(1.05,.18,-1.89),(2.25,-.74,-2.00),(2.43,-1.10,-1.94)],s,'Aguijon_Fleche',esp=.12,estilo=3)
        # Extensiones curvas de borde de ataque características del caza ligero.
        g.superficie('Casco_Aguijon_LERX',[(.20,2.35,-1.22),(.48,1.56,-1.46),(.92,.41,-1.52)],m['casco'],s,.075,-.06)
        _ala(g,m,[(.27,-2.32,-3.72),(1.14,-2.73,-3.96),(1.67,-3.23,-3.78)],s,'Aguijon_Cola',alto=-.07,esp=.075,estilo=3)
        # Contenedores finos, esculpidos en la prolongación de la punta del ala.
        x=s*2.38
        g.loft('Panel_Aguijon_Pod',[(.02,.008,.008,.025),(-.27,.075,.075,.025),(-1.72,.075,.075,.025),(-2.19,.015,.015,.025)],m['panel'],x,16)
        g.tubo('Luz_Aguijon_Position',[(x,-.28,.095),(x,-.54,.095)],.012,m['linea'])
    _deriva(g,m,0,-1.56,.21,1.23,0,2)
    _motor(g,m,0,-3.73,-.03,.32)
    _detalle_lomo(g,m,n,.2,-.80,.10,5)


def construir(m,cfg,g):
    creadores={'espectro':_espectro,'prisma':_prisma,'martillo':_martillo,'aguijon':_aguijon}
    crear=creadores.get(cfg['forma'])
    if crear is None:return False
    crear(g,m)
    return True
