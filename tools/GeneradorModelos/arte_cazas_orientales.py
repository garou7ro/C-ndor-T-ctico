"""Némesis y Leviatán: dos células originales de superioridad aérea.

Las referencias Su-57/J-20 se interpretan mediante arquitectura y proporciones;
ningún modelo, textura o distintivo procede de terceros. API usada por el
generador común: construir(materiales, configuración, geometría).
"""
import math
from mathutils import Vector


def _interpolar(tabla, y):
    for a, b in zip(tabla, tabla[1:]):
        if a[0] >= y >= b[0]:
            t=(a[0]-y)/(a[0]-b[0])
            return tuple(a[k]*(1-t)+b[k]*t for k in range(1,len(a)))
    return tabla[0][1:] if y>tabla[0][0] else tabla[-1][1:]


def _cuerpo(g,m,tabla,doble=False):
    """Centro sustentador continuo: chines, bóveda y dos lomos de turbina."""
    muestras=[]
    for a,b in zip(tabla,tabla[1:]):
        for i in range(4):
            t=i/4
            muestras.append((a[0]*(1-t)+b[0]*t,*_interpolar(tabla,a[0]*(1-t)+b[0]*t)))
    muestras.append(tabla[-1])
    def altura(x,y):
        w,h,b=_interpolar(tabla,y);u=min(.999,abs(x)/max(.005,w))
        centro=h*max(0,1-u*u)**.57
        lomo=(.17*math.exp(-((abs(x)-.86)/.24)**2)*max(0,min(1,(1.3-y)/1.5))) if doble else .03*math.exp(-(x/.30)**2)
        return b+centro+lomo
    n=32;vs=[];fs=[]
    for y,w,h,b in muestras:
        for j in range(n):
            a=j/n*math.tau;x=math.cos(a)*w
            z=altura(x,y) if math.sin(a)>=0 else b-h*.78*abs(math.sin(a))**.8
            vs.append((x,y,z))
    for i in range(len(muestras)-1):
        for j in range(n):
            a=i*n+j;b=i*n+(j+1)%n;fs.append((a,b,b+n,a+n))
    fs.extend([tuple(reversed(range(n))),tuple(range(len(vs)-n,len(vs)))])
    o=g.malla('Casco_Celula_Integrada',vs,fs,m['casco'],True)
    o.data.materials.append(m['panel']);o.data.materials.append(m['trim'])
    for f in o.data.polygons:
        c=sum((o.data.vertices[v].co for v in f.vertices),Vector())/len(f.vertices)
        w,h,b=_interpolar(tabla,c.y)
        # Nariz de grafito y bandas de raíz asentadas en la misma malla.
        espina=(.13+.12*max(0,1-abs(c.y+1.5)/2.0)) if doble else (.10+.06*max(0,1-abs(c.y+.8)/2))
        if c.y>tabla[0][0]-.55 or (c.z>b and c.y<.1 and abs(c.x)<espina):
            f.material_index=1
        elif c.z>b and .66<abs(c.x)/max(.01,w)<.83 and c.y<1.5:
            f.material_index=2
    return altura


def _ala(g,m,lado,secciones,altura=.02,grosor=.14,marca=0):
    """Ala con borde de ataque metálico y dos elevones independientes."""
    principal=[(x,le,te+.22) for x,le,te in secciones]
    o=g.superficie('Casco_Ala_Compuesta',principal,m['casco'],lado,grosor,altura)
    o.data.materials.append(m['panel']);o.data.materials.append(m['trim']);o.data.materials.append(m['metal'])
    span=secciones[-1][0]
    for f in o.data.polygons:
        c=sum((o.data.vertices[v].co for v in f.vertices),Vector())/len(f.vertices)
        le,te=g.interpolar_ala(secciones,abs(c.x));t=(le-c.y)/max(.01,le-te)
        if t<.065:f.material_index=3
        elif ((.48<abs(c.x)/span<.64 and .18<t<.83) if marca==0 else (.30<t<.48 and abs(c.x)/span>.42)):f.material_index=1
        elif .78<abs(c.x)/span<.94:f.material_index=2
    # Secciones intermedias hacen distinguibles los controles desde el hangar.
    for i,(a,b) in enumerate(zip(secciones,secciones[1:])):
        if i==0:continue
        xa,la,ta=a;xb,lb,tb=b
        g.superficie('Panel_Elevon_Independiente',[(xa+.025,ta+.18,ta+.025),(xb-.025,tb+.18,tb+.025)],m['panel'] if i%2 else m['trim'],lado,.035,altura)
    x=span*.70;le,te=g.interpolar_ala(secciones,x);cy=(le+te)*.5
    z=altura+grosor*.75
    # Insignia geométrica original, discreta; no texto ni logotipo industrial.
    g.placa('Panel_Insignia_Alar',[(lado*(x-.20),cy+.16,z),(lado*(x+.20),cy-.04,z),(lado*(x+.16),cy-.12,z),(lado*(x-.20),cy+.07,z)],m['blanco'],.012)
    g.tubo('Luz_Formacion_Alar',[(lado*(span-.36),secciones[-1][1]-.10,altura+.035),(lado*(span-.10),secciones[-1][1]-.23,altura+.025)],.012,m['linea'])
    # Las líneas de acceso siguen la sección lenticular exacta del ala.
    def sobre(xx,yy):
        le,te=g.interpolar_ala(principal,xx);t=max(.001,min(.999,(le-yy)/max(.01,le-te)))
        return altura+math.sin(math.pi*t)**.7*grosor*(1-.55*xx/span)+.006
    for f in (.36,.72):
        xx=span*f
        if xx<secciones[0][0]+.15:continue
        le,te=g.interpolar_ala(principal,xx)
        puntos=[(xx,le-.12),(xx+.08,le-.30),(xx+.08,te+.25)]
        g.tubo('Panel_Junta_Ala',[(lado*x,y,sobre(x,y)) for x,y in puntos],.007,m['panel'])
        for yy in (le-.24,te+.35):
            g.tubo('Metal_Fijacion_Alar',[(lado*(xx-.025),yy,sobre(xx-.025,yy)),(lado*(xx+.025),yy,sobre(xx+.025,yy))],.009,m['metal'])


def _canopy(g,m,y,largo,ancho,base,alto,facetado=False):
    estaciones=[]
    for i in range(21):
        t=i/20;f=math.sin(math.pi*t)**.65
        estaciones.append((y+largo*(.5-t),max(.006,ancho*f),max(.006,alto*f),base+.025*f))
    g.loft('Canopy_Cristal_Panoramico',estaciones,m['cabina'],lados=16 if facetado else 32,suave=not facetado)
    for lado in (-1,1):
        puntos=[(lado*ancho*math.sin(math.pi*i/20)**.65,y+largo*(.5-i/20),base+.015) for i in range(21)]
        g.tubo('Metal_Marco_Cristal',puntos,.023,m['metal'])
    # Arco posterior y largueros longitudinales siguen la curvatura real.
    t=.71;f=math.sin(math.pi*t)**.65;yy=y+largo*(.5-t)
    g.tubo('Panel_Arco_Cabina',[(ancho*f*math.cos(a),yy,base+.025*f+alto*f*math.sin(a)) for a in [i/16*math.pi for i in range(17)]],.018,m['panel'])


def _deriva(g,m,lado,x,y,alto=1.20,ancho=.8,cant=.44):
    pts=[(lado*x,y,.12),(lado*x,y-1.50,.12),(lado*(x+cant),y-1.18,alto),(lado*(x+cant),y-.72,alto)]
    o=g.poligono_solido('Casco_Deriva_Cantada',pts,m['casco'],.055)
    bevel=o.modifiers.new('Borde_deriva_mecanizado','BEVEL');bevel.width=.018;bevel.segments=2
    normals=o.modifiers.new('Normales_deriva','WEIGHTED_NORMAL');normals.keep_sharp=True
    # Panel de servo y borde de salida deliberadamente visible.
    g.poligono_solido('Panel_Timon_Direccion',[(lado*(x+.016),y-1.50,.14),(lado*(x+.016),y-1.31,.14),(lado*(x+cant+.016),y-1.04,alto-.03),(lado*(x+cant+.016),y-1.18,alto-.03)],m['panel'],.057)
    g.tubo('Trim_Filo_Deriva',[(lado*(x+cant),y-.72,alto+.008),(lado*(x+cant),y-1.18,alto+.008)],.025,m['trim'])
    # Registro trapezoidal sobre la cara exterior de la deriva inclinada.
    registro=[(y-.93,alto*.72),(y-.78,alto*.72),(y-.60,alto*.48),(y-.93,alto*.35),(y-1.08,alto*.45),(y-.93,alto*.72)]
    g.tubo('Panel_Registro_Deriva',[(lado*(x+cant*(z-.12)/(alto-.12)+.061),yy,z) for yy,z in registro],.008,m['panel'])


def _admision(g,m,lado,x,y,z,w=.36,h=.27):
    # Anillo trapecial con labio cerámico, conducto oscuro y lamas interiores.
    g.admision(m,lado*x,y,z,w,h)
    g.placa('Panel_Rampa_Admision',[(lado*(x-w),y+.09,z+h),(lado*(x+w*.75),y+.09,z+h),(lado*(x+w*.60),y-.62,z+h+.045),(lado*(x-w*.85),y-.58,z+h+.045)],m['panel'],.035)


def _tobera(g,m,x,y,z,r=.33):
    g.motor(m,x,y,z,r)
    # Aros, pétalos externos y tornillería crean un mecanismo real, no un cilindro.
    for yy,k in ((y+.39,1.09),(y+.17,1.02)):
        g.tubo('Metal_Aro_Turbina',[(x+math.cos(j/32*math.tau)*r*k,yy,z+math.sin(j/32*math.tau)*r*k*.92) for j in range(33)],.021,m['metal'])
    for j in range(12):
        a=j/12*math.tau;da=.16
        pts=[(x+math.cos(a-da)*r*1.1,y+.38,z+math.sin(a-da)*r*.99),(x+math.cos(a+da)*r*1.1,y+.38,z+math.sin(a+da)*r*.99),(x+math.cos(a+da)*r*.9,y-.14,z+math.sin(a+da)*r*.79),(x+math.cos(a-da)*r*.9,y-.14,z+math.sin(a-da)*r*.79)]
        g.malla('Metal_Petalo_Vectorial',pts,[(0,1,2,3)],m['metal'])


def _paneles(g,m,altura,ancho,ys,estrecho=False):
    for lado in (-1,1):
        for k,y in enumerate(ys):
            x=lado*(ancho+.05*math.sin(k));w=.15 if estrecho else .24
            puntos=[(x-w,y+.13),(x+w,y+.08),(x+w*.8,y-.25),(x-w*.85,y-.20),(x-w,y+.13)]
            g.tubo('Panel_Registro_Enrasado',[(xx,yy,altura(xx,yy)+.008) for xx,yy in puntos],.009,m['panel'])
            for xx,yy in (puntos[0],puntos[2]):
                g.tubo('Metal_Cierre_Registro',[(xx-.018,yy,altura(xx,yy)+.010),(xx+.018,yy,altura(xx,yy)+.010)],.008,m['metal'])
        # Tres lamas de alivio térmico, sentadas sobre el lomo.
        x=lado*ancho
        for j in range(5):
            y=-1.20-j*.12
            g.tubo('Panel_Lama_Termica',[(x-.12,y,altura(x-.12,y)+.012),(x+.12,y-.04,altura(x+.12,y-.04)+.012)],.019,m['oscuro'])


def _nemesis(g,m):
    tabla=[(4.30,.015,.015,-.05),(3.94,.18,.13,-.03),(3.40,.39,.22,0),(2.72,.58,.28,0),(1.92,.70,.30,0),(.95,1.05,.27,-.01),(.0,1.40,.23,-.02),(-1.05,1.45,.20,-.02),(-2.12,1.32,.18,-.01),(-3.16,1.22,.16,-.015),(-3.72,1.12,.11,-.015),(-3.92,.94,.06,-.01)]
    altura=_cuerpo(g,m,tabla,True)
    _canopy(g,m,1.90,1.95,.32,.30,.37)
    alas=[(.78,1.43,-1.85),(1.60,.90,-1.98),(2.64,-.26,-2.12),(3.88,-1.55,-2.15)]
    for lado in (-1,1):
        _ala(g,m,lado,alas,.015,.20)
        # Grandes estabilizadores trapezoidales independientes del ala principal.
        _ala(g,m,lado,[(.90,-2.28,-3.80),(1.50,-2.48,-3.96),(2.33,-3.30,-4.03)],.025,.09)
        _deriva(g,m,lado,1.05,-2.0,1.25,cant=.48)
        _admision(g,m,lado,.93,.96,-.14,.38,.25)
        # Motor semicarenado, con hombro ancho integrado en centro sustentador.
        g.loft('Casco_Lomo_Turbina',[(-.50,.24,.17,.15),(-1.25,.37,.23,.10),(-2.40,.38,.26,.04),(-3.35,.34,.27,-.01)],m['casco'],lado*.86,32)
        _tobera(g,m,lado*.86,-3.77,-.015,.33)
        # Carenado de sensor en el flanco del morro.
        g.loft('Panel_Sensor_Electrooptico',[(2.73,.015,.02,.04),(2.54,.09,.09,.05),(2.19,.055,.055,.04)],m['panel'],lado*.49,12)
        g.tubo('Luz_Sensor_Lateral',[(lado*.52,2.55,.105),(lado*.53,2.40,.12)],.012,m['linea'])
    _paneles(g,m,altura,.45,[.50,-.28,-1.05,-2.2])
    # Aristas interiores de bodega conformal; no misiles externos de juguete.
    for lado in (-1,1):
        g.placa('Panel_Bodega_Conformal',[(lado*.17,.40,-.255),(lado*.64,.22,-.255),(lado*.62,-2.25,-.24),(lado*.17,-2.52,-.24)],m['panel'],.023)


def _leviatan(g,m):
    tabla=[(4.60,.012,.015,-.025),(4.05,.15,.09,-.02),(3.40,.34,.19,-.01),(2.61,.56,.27,0),(1.72,.63,.33,0),(.82,.94,.34,0),(-.20,1.14,.30,0),(-1.26,1.06,.27,-.01),(-2.40,.94,.24,-.01),(-3.35,.83,.20,-.015),(-4.02,.77,.14,-.01),(-4.20,.60,.08,0)]
    altura=_cuerpo(g,m,tabla,False)
    _canopy(g,m,2.10,1.65,.265,.33,.31,True)
    # Espina dorsal de perfil triangular prolonga la cabina hacia las turbinas.
    g.loft('Panel_Espina_Dorsal',[(1.18,.10,.035,.34),(.72,.17,.10,.34),(-.60,.19,.09,.28),(-1.70,.10,.04,.26)],m['panel'],lados=12)
    alas=[(.75,.58,-2.46),(1.44,.08,-2.65),(2.24,-.85,-2.75),(3.08,-1.92,-2.65)]
    for lado in (-1,1):
        _ala(g,m,lado,alas,.01,.18,1)
        # Canards altos con articulación recortada y más cuerda que otros cazas.
        _ala(g,m,lado,[(.52,2.24,1.45),(1.05,2.04,1.18),(1.88,1.46,1.03)],.15,.075,1)
        _admision(g,m,lado,.76,1.24,-.03,.34,.28)
        # Chines largos forman una quilla lateral continua con el morro.
        g.superficie('Casco_Chine_Avanzado',[(.28,3.12,1.12),(.64,2.20,.64),(1.11,.76,-1.08)],m['casco'],lado,.06,.035)
        _deriva(g,m,lado,.72,-2.62,1.16,cant=.48)
        # Aletas ventrales equilibran el perfil trasero; propia arquitectura J‑20.
        g.poligono_solido('Panel_Quilla_Ventral',[(lado*.78,-2.90,-.15),(lado*.72,-4.14,-.12),(lado*.98,-3.85,-.63),(lado*1.03,-3.24,-.51)],m['panel'],.045)
        g.loft('Casco_Carena_Posterior',[(-1.65,.28,.20,.04),(-2.55,.34,.25,.02),(-3.85,.29,.23,-.01)],m['casco'],lado*.49,28)
        _tobera(g,m,lado*.49,-4.19,-.01,.29)
        # Escudo térmico con dientes y branquias finas, no placas flotantes.
        for j in range(4):
            yy=-2.50-j*.18
            g.tubo('Metal_Rejilla_Trasera',[(lado*.26,yy,.285),(lado*.70,yy-.06,.255)],.011,m['metal'])
        g.tubo('Luz_Columna_Lateral',[(lado*.68,.64,.30),(lado*.73,.24,.305)],.014,m['linea'])
        g.loft('Panel_Lente_Lateral',[(3.17,.015,.02,.10),(3.01,.065,.045,.10),(2.81,.025,.03,.12)],m['oscuro'],lado*.34,12)
    _paneles(g,m,altura,.39,[.42,-.36,-1.20,-2.15],True)
    # Dos bodegas longitudinales y registros de cañón discretos.
    for lado in (-1,1):
        g.placa('Panel_Bodega_Longitudinal',[(lado*.18,.41,-.29),(lado*.60,.12,-.29),(lado*.56,-2.70,-.245),(lado*.18,-2.94,-.245)],m['panel'],.022)


def construir(m,cfg,g):
    forma=cfg['forma']
    if forma=='nemesis':_nemesis(g,m)
    elif forma=='leviatan':_leviatan(g,m)
    else:return False
    return True
