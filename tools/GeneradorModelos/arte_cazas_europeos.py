"""Cuatro células de autor: delta francesa, interceptor europeo, ligero y escolta.

Las superficies, carenados, cabinas y perfiles se construyen aquí a escala del
juego. La pintura se reparte sobre caras reales: no hay calcomanías flotantes.
"""
import math


DISENOS = {
    'quimera': dict(
        cuerpo=[(4.25,.008,.02,-.08),(3.65,.18,.12,-.04),(2.9,.35,.24,0),(2.05,.49,.34,.02),(1.10,.63,.38,0),(.1,.92,.34,-.015),(-1.3,1.02,.31,-.04),(-2.7,.88,.24,-.05),(-3.55,.72,.21,-.055),(-3.85,.57,.18,-.055)],
        ala=[(.48,1.40,-2.80),(1.10,1.10,-2.86),(1.75,.45,-2.90),(2.45,-.30,-2.82),(3.35,-1.36,-2.62)],
        canard=[(.34,2.35,1.40),(.85,2.24,1.28),(1.72,1.64,1.08)],
        motores=(.54,.31,-3.92),cabina=(2.00,.40,1.65,.33),estilo=0),
    'tempestad': dict(
        cuerpo=[(4.45,.007,.015,-.08),(3.6,.18,.13,-.04),(2.7,.33,.26,0),(1.75,.46,.36,.01),(.6,.59,.40,-.03),(-.40,.78,.38,-.04),(-1.4,.84,.33,-.04),(-2.7,.80,.29,-.08),(-3.7,.67,.23,-.08),(-4.0,.50,.20,-.08)],
        ala=[(.43,1.20,-3.11),(1.08,.91,-3.15),(1.75,.03,-3.15),(2.36,-.78,-3.09),(3.08,-1.98,-2.97)],
        canard=[(.30,2.72,2.05),(.82,2.50,1.93),(1.51,1.98,1.58)],
        motores=(.52,.32,-4.00),cabina=(1.87,.43,1.85,.30),estilo=1),
    'libelula': dict(
        cuerpo=[(4.02,.006,.015,-.04),(3.35,.14,.13,-.03),(2.58,.28,.22,0),(1.78,.37,.31,.02),(.85,.46,.32,0),(-.25,.55,.28,-.02),(-1.35,.60,.26,-.02),(-2.5,.50,.24,-.04),(-3.40,.39,.23,-.05),(-3.83,.30,.21,-.05)],
        ala=[(.35,.46,-1.88),(.95,.39,-2.02),(1.7,-.12,-2.02),(2.64,-.70,-1.78),(2.97,-.84,-1.58)],
        canard=[(.26,2.10,1.42),(.86,2.32,1.30),(1.78,2.60,1.82)],
        motores=(0,.39,-3.77),cabina=(1.78,.35,1.52,.27),estilo=2),
    'serafin': dict(
        cuerpo=[(4.12,.008,.02,-.055),(3.55,.21,.15,-.04),(2.67,.40,.27,0),(1.8,.62,.39,.025),(.72,.91,.40,0),(-.35,1.02,.36,-.015),(-1.5,.95,.30,-.02),(-2.5,.79,.26,-.05),(-3.6,.66,.23,-.04),(-3.91,.48,.19,-.04)],
        ala=[(.48,1.90,-2.72),(1.15,1.45,-2.75),(1.90,.55,-2.63),(2.50,-.12,-2.20),(3.12,-.48,-1.61),(3.80,-1.27,-1.55)],
        canard=[(.38,2.28,1.43),(.95,2.04,1.20),(1.65,1.26,.97)],
        motores=(.61,.31,-3.88),cabina=(1.95,.43,1.75,.34),estilo=3),
}


def _interpolar(nodos, x, columna):
    for a,b in zip(nodos,nodos[1:]):
        if a[0]<=x<=b[0] or b[0]<=x<=a[0]:
            t=(x-a[0])/(b[0]-a[0]);return a[columna]*(1-t)+b[columna]*t
    return nodos[0 if abs(x-nodos[0][0])<abs(x-nodos[-1][0]) else -1][columna]


def _cuerpo(g,m,c):
    """Célula oval de hombros anchos: curvas longitudinales suaves y chines."""
    estaciones=[];nodos=c['cuerpo']
    for i in range(len(nodos)-1):
        a,b=nodos[i],nodos[i+1]
        for j in range(5):
            t=j/5;fila=[a[0]*(1-t)+b[0]*t]
            for k in (1,2,3):
                p=nodos[max(i-1,0)][k];q=nodos[min(i+2,len(nodos)-1)][k]
                v=.5*(2*a[k]+(b[k]-p)*t+(2*p-5*a[k]+4*b[k]-q)*t*t+(-p+3*a[k]-3*b[k]+q)*t*t*t)
                fila.append(max(.007,v) if k in (1,2) else v)
            estaciones.append(fila)
    estaciones.append(nodos[-1])
    o=g.loft('Casco_Celula_Esculpida',estaciones,m['casco'],lados=40,plano=.30)
    o.data.materials.append(m['panel']);o.data.materials.append(m['trim'])
    for f in o.data.polygons:
        v=[o.data.vertices[k].co for k in f.vertices]
        x=sum(p.x for p in v)/len(v);y=sum(p.y for p in v)/len(v);z=sum(p.z for p in v)/len(v)
        w=_interpolar(nodos,y,1)
        if y>3.42 or (y<-.4 and z<-.14):f.material_index=1
        elif z>0 and abs(x)>.78*w and y<1.0:f.material_index=2
    return o


def _piel(g,m,sec,lado,estilo,nombre='Ala',grosor=.18,zbase=-.045,control=True):
    """Ala con 32 secciones y tres acabados integrados en su topología."""
    nspan=32;ncuerda=20;vs=[];fs=[];indices=[]
    x0,x1=sec[0][0],sec[-1][0]
    for abajo in (False,True):
        for i in range(nspan+1):
            for j in range(ncuerda+1):
                t=j/ncuerda;u=i/nspan
                # Nudos siguen los límites de las bandas: líneas diagonales lisas,
                # no una máscara escalonada sobre una cuadrícula rectangular.
                if estilo in (1,3):
                    knots=[(0,0),(10/32,.28+t*.30),(14/32,.40+t*.30),(1,1)] if estilo==1 else [(0,0),(9/32,.22+t*.52),(12/32,.32+t*.52),(1,1)]
                    frac=_interpolar(knots,u,1)
                else:frac=u
                x=x0+(x1-x0)*frac;le=_interpolar(sec,x,1);te=_interpolar(sec,x,2)
                te+=min(.25,(le-te)*.19) if control else 0
                esp=math.sin(math.pi*t)**.75*grosor*(1-.83*frac)
                vs.append((lado*x,le*(1-t)+te*t,zbase+(-esp*.65 if abajo else esp)))
    capa=(nspan+1)*(ncuerda+1)
    for abajo in (False,True):
        off=capa if abajo else 0
        for i in range(nspan):
            frac=(i+.5)/nspan
            for j in range(ncuerda):
                a=off+i*(ncuerda+1)+j;b=a+ncuerda+1
                fs.append((a,a+1,b+1,b) if (lado>0)!=abajo else (a,b,b+1,a+1))
                t=(j+.5)/ncuerda;idx=0
                # Gráfica aeronáutica propia, con márgenes claros y carbono protegido.
                if estilo==0:
                    if t>.74 or (frac>.72 and t>.30):idx=1
                    elif .45<frac<.54 or t<.075:idx=2
                elif estilo==1:
                    if 10/32<frac<14/32:idx=1
                    elif t<.075 or (frac>.81 and t>.55):idx=3
                elif estilo==2:
                    if frac>.69:idx=1
                    elif .46<frac<.57 or t<.075:idx=3
                else:
                    if 9/32<frac<12/32:idx=1
                    elif t>.76:idx=2
                    elif frac>.77 and t<.30:idx=3
                indices.append(idx)
    borde=list(range(ncuerda+1))+[i*(ncuerda+1)+ncuerda for i in range(1,nspan+1)]+list(range(capa-2,capa-ncuerda-2,-1))+[i*(ncuerda+1) for i in range(nspan-1,0,-1)]
    for a,b in zip(borde,borde[1:]+borde[:1]):fs.append((a,b,b+capa,a+capa));indices.append(1)
    o=g.malla('Casco_'+nombre,vs,fs,m['casco'],True)
    for k in ('panel','trim','blanco'):o.data.materials.append(m[k])
    for f,idx in zip(o.data.polygons,indices):f.material_index=idx
    if control:
        # Cada elevón es una pieza real independiente y no un trazo pintado.
        for inicio,fin in ((.03,.45),(.47,.79),(.81,.995)):
            piezas=[]
            for j in range(7):
                x=x0+(x1-x0)*(inicio+(fin-inicio)*j/6)
                le=_interpolar(sec,x,1);te=_interpolar(sec,x,2)
                piezas.append((x,te+min(.25,(le-te)*.19)-.025,te))
            g.superficie('Panel_'+nombre+'_Control',piezas,m['panel'],lado,.025,zbase)
    return o


def _cabina(g,m,c):
    y,z,largo,ancho=c['cabina'];estilo=c['estilo']
    estaciones=[]
    for i in range(25):
        t=i/24;f=math.sin(math.pi*t)**.66
        estaciones.append((y+largo*(.5-t),max(.006,ancho*f),max(.006,(.25 if estilo==2 else .31)*f),z+.035*f))
    o=g.loft('Canopy_Cristal_Continuo',estaciones,m['cabina'],lados=12 if estilo==3 else 32,plano=.10,suave=estilo!=3)
    for s in (-1,1):
        pts=[]
        for i in range(25):
            t=i/24;f=math.sin(math.pi*t)**.66
            pts.append((s*ancho*f,y+largo*(.5-t),z+.008))
        g.tubo('Metal_Marco_Fino',pts,.018,m['metal'])
    # Parabrisas fijo separado de la burbuja por un arco estructural.
    for t in ([.26,.80] if estilo==3 else [.26]):
        f=math.sin(math.pi*t)**.66
        g.tubo('Panel_Arco_Parabrisas',[(ancho*f*math.cos(a),y+largo*(.5-t),z+.035*f+(.25 if estilo==2 else .31)*f*math.sin(a)) for a in [i*math.pi/20 for i in range(21)]],.014,m['panel'])
    return o


def _deriva(g,m,puntos,nombre='Deriva'):
    o=g.poligono_solido('Casco_'+nombre,puntos,m['casco'],.045)
    # Timón en otra superficie: el hueco lateral marca la unión al estabilizador.
    a,b,c,d=puntos
    g.poligono_solido('Trim_'+nombre+'_Timon',[(b[0],b[1]-.04,b[2]),(b[0],b[1]-.23,b[2]),(c[0],c[1]-.19,c[2]),(c[0],c[1]-.04,c[2])],m['trim'],.036)
    for s in (-1,1):
        g.tubo('Metal_Borde_Deriva',[(p[0]+s*.047,p[1],p[2]) for p in (a,d,c)],.012,m['metal'])
    return o


def _nacela(g,m,x,sep,r,yfinal):
    # Volúmenes propios y una garganta libre, con pétalos en dos niveles.
    g.loft('Casco_Carena_Propulsion',[(.25,r*.70,r*.74,-.07),(-.65,r*1.12,r*.98,-.08),(-1.7,r*1.17,r*1.02,-.08),(-2.85,r*1.06,r*.93,-.08),(yfinal+.25,r,r*.91,-.07)],m['casco'],x,lados=32,plano=.25)
    g.motor(m,x,yfinal,-.07,r)
    for s in (-1,1):
        g.tubo('Metal_Junta_Termica',[(x+s*r*.88,-2.8,.04),(x+s*r*.92,yfinal+.32,.015)],.018,m['metal'])
    for k in range(10):
        a=k*math.tau/10
        g.tubo('Metal_Anillo_Servicio',[(x+math.cos(a)*r*1.025,yfinal+.21,-.07+math.sin(a)*r*.94),(x+math.cos(a+.45)*r*1.025,yfinal+.21,-.07+math.sin(a+.45)*r*.94)],.014,m['metal'])


def _detalles(g,m,c):
    estilo=c['estilo'];ancho=.34 if estilo==2 else .48
    for s in (-1,1):
        # Sensores oblicuos frente a cabina, ranuras de disipación alineadas al lomo.
        g.tubo('Panel_Sensor_Oblicuo',[(s*.24,2.8,.18),(s*.37,2.39,.25)],.021,m['panel'])
        g.branquias(m,s*ancho,-.45,.34 if estilo!=2 else .28,5,.11)
        # Insignia partida en rombo, integrada sobre carenado de raíz.
        x=s*(1.14 if estilo!=2 else .89);y=-.55
        g.placa('Panel_Escudo_Escuadron',[(x,y+.20,.105),(x+s*.14,y,.105),(x,y-.20,.105),(x-s*.14,y,.105)],m['blanco'],.012)
        # Placa de acceso hexagonal en el cuello del motor.
        z=.29 if estilo!=2 else .23
        g.placa('Panel_Tapa_Tecnica',[(s*.25,-1.4,z),(s*.43,-1.37,z),(s*.48,-1.55,z),(s*.44,-1.82,z),(s*.25,-1.84,z),(s*.20,-1.61,z)],m['panel'],.012)
        g.tubo('Luz_Estado_Piloto',[(s*.48,-1.86,z+.015),(s*.48,-2.12,z+.015)],.011,m['linea'])
    # Bodega ventral, tapas de tren y puntos de mantenimiento; siguen cerrados en vuelo.
    g.placa('Panel_Bodega',[( -.24,.45,-.39),(.24,.45,-.39),(.29,-1.6,-.39),(-.29,-1.6,-.39)],m['panel'],.024)
    g.tubo('Metal_Junta_Bodega',[(0,.4,-.407),(0,-1.55,-.407)],.008,m['metal'])


def _quimera(g,m,c):
    _cuerpo(g,m,c);_cabina(g,m,c)
    for s in (-1,1):
        _piel(g,m,c['ala'],s,0,grosor=.22)
        _piel(g,m,c['canard'],s,0,'Canard',.075,.05,False)
        # LEX escultórico une raíz, canard y garganta, con labio recortado.
        g.superficie('Trim_Lex_Esculpido',[(.40,2.00,-.70),(.75,1.46,-1.00),(1.17,.76,-1.1)],m['trim'],s,.15,-.06)
        g.admision(m,s*.70,1.15,-.13,.36,.26)
        _nacela(g,m,s*.54,.54,.31,-3.92)
        g.tubo('Panel_Canal_Refrigeracion',[(s*.68,.51,.23),(s*.85,-.35,.25),(s*.80,-1.20,.22)],.022,m['panel'])
    _deriva(g,m,[(0,-1.44,.27),(0,-3.55,.22),(0,-3.17,1.47),(0,-2.28,1.67)],'Quilla_Quimera')
    _detalles(g,m,c)


def _tempestad(g,m,c):
    _cuerpo(g,m,c);_cabina(g,m,c)
    for s in (-1,1):
        _piel(g,m,c['ala'],s,1,grosor=.21)
        _piel(g,m,c['canard'],s,1,'Canard',.060,.08,False)
        _nacela(g,m,s*.52,.52,.32,-4.00)
        # Admisiones gemelas ventrales con separador central en espina.
        g.admision(m,s*.38,1.05,-.36,.34,.22)
        g.superficie('Trim_Hombro_Delta',[(.34,1.16,-2.8),(.78,.31,-2.97),(1.12,-1.15,-2.95)],m['trim'],s,.17,-.08)
        g.tubo('Panel_Canal_Delta',[(s*.55,.02,.27),(s*.70,-.94,.24),(s*.62,-2.15,.20)],.020,m['panel'])
    _deriva(g,m,[(0,-1.40,.27),(0,-3.76,.23),(0,-3.35,1.69),(0,-2.80,1.80)],'Flecha_Tempestad')
    # Gola ventral: un solo órgano alimenta dos reactores.
    g.placa('Metal_Quilla_Admision',[(-.055,1.18,-.57),(.055,1.18,-.57),(.075,.36,-.57),(-.075,.36,-.57)],m['metal'],.07)
    _detalles(g,m,c)


def _libelula(g,m,c):
    _cuerpo(g,m,c);_cabina(g,m,c)
    for s in (-1,1):
        _piel(g,m,c['ala'],s,2,grosor=.14)
        _piel(g,m,c['canard'],s,2,'Canard',.055,.065,False)
        g.admision(m,s*.44,1.08,-.12,.24,.20)
        # Pod esculpido de guerra electrónica; es parte reconocible de la silueta.
        x=s*2.92
        g.loft('Panel_Pod_Alar',[( -.15,.008,.008,-.035),(-.40,.105,.10,-.035),(-1.35,.105,.10,-.035),(-1.86,.055,.06,-.035)],m['panel'],x,lados=24)
        g.loft('Trim_Pod_Alar',[( -.50,.109,.104,-.035),(-.72,.109,.104,-.035)],m['trim'],x,lados=24)
        g.tubo('Luz_Punta_Alar',[(x,-.22,.015),(x,-.40,.055)],.014,m['linea'])
    _nacela(g,m,0,0,.39,-3.77)
    _deriva(g,m,[(0,-1.31,.22),(0,-3.52,.19),(0,-3.08,1.35),(0,-2.30,1.49)],'Vela_Libelula')
    # Estabilizadores traseros pequeños y bajos equilibran el gran canard.
    for s in (-1,1):g.superficie('Panel_Aleta_Ventral',[(.27,-2.35,-3.5),(.90,-2.92,-3.44)],m['panel'],s,.05,-.27)
    _detalles(g,m,c)


def _serafin(g,m,c):
    _cuerpo(g,m,c);_cabina(g,m,c)
    for s in (-1,1):
        _piel(g,m,c['ala'],s,3,grosor=.24)
        _piel(g,m,c['canard'],s,3,'Canard',.065,.055,False)
        g.superficie('Trim_Lomo_Serafin',[(.34,1.70,-3.15),(.80,1.20,-3.18),(1.23,.08,-2.82)],m['trim'],s,.21,-.07)
        g.admision(m,s*.79,.98,-.11,.37,.23)
        _nacela(g,m,s*.61,.61,.31,-3.88)
        # Derivas abiertas esculpidas en V; no par idéntico a los otros tres cazas.
        _deriva(g,m,[(s*.66,-1.43,.22),(s*.76,-3.31,.18),(s*1.52,-3.04,1.13),(s*1.31,-2.01,1.34)],'Corona_Serafin')
        g.superficie('Casco_Estabilizador_Serafin',[(.60,-2.69,-3.85),(1.78,-2.94,-3.57),(2.05,-3.22,-3.49)],m['casco'],s,.055,-.04)
        # Cresta protectora cerámica acompañando las dos raíces, visible desde arriba.
        g.tubo('Panel_Arco_Corona',[(s*1.17,.1,.11),(s*1.42,-.43,.12),(s*1.72,-.96,.08),(s*2.05,-1.35,.07)],.024,m['blanco'])
    _detalles(g,m,c)


CONSTRUCTORES={'quimera':_quimera,'tempestad':_tempestad,'libelula':_libelula,'serafin':_serafin}


def construir(m,cfg,g):
    forma=cfg['forma']
    if forma not in CONSTRUCTORES:return False
    CONSTRUCTORES[forma](g,m,DISENOS[forma])
    return True
