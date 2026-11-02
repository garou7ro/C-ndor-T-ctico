"""Dos alas integradas dibujadas para Eclipse B-2 y Manta.

Geometría de autor: el bombardero comparte una piel sustentadora continua;
Manta tiene una sección naval redondeada y empennaje compacto. No reutilizan
el fuselaje de los interceptores. Todos los acabados usan el atlas del juego.
"""
import math
import bpy


def _interpolar(secciones, x):
    for (a, le, te), (b, bl, bt) in zip(secciones, secciones[1:]):
        if x <= b:
            t = max(0, min(1, (x-a)/(b-a)))
            return le+(bl-le)*t, te+(bt-te)*t
    return secciones[-1][1:]


def _piel(g, m, nombre, secciones, altura, coloracion, divisiones=4, pasos=32):
    """Ala completa sin intersección fuselaje/ala ni superposición de pintura."""
    xs = []
    for a, b in zip(secciones, secciones[1:]):
        xs += [a[0]+(b[0]-a[0])*i/divisiones for i in range(divisiones)]
    xs.append(secciones[-1][0])
    xs = [-x for x in reversed(xs[1:])] + xs
    vs, fs = [], []
    for inferior in (False, True):
        for x in xs:
            le, te = _interpolar(secciones, abs(x))
            for j in range(pasos+1):
                t=j/pasos; y=le+(te-le)*t
                z=altura(x,y,t,inferior)
                vs.append((x,y,z))
    capa=len(xs)*(pasos+1)
    for inferior in (False,True):
        off=capa if inferior else 0
        for i in range(len(xs)-1):
            for j in range(pasos):
                a=off+i*(pasos+1)+j; b=a+pasos+1
                fs.append((a,b,b+1,a+1) if inferior else (a,a+1,b+1,b))
    borde=list(range(pasos+1))+[i*(pasos+1)+pasos for i in range(1,len(xs))]+list(range(capa-2,capa-pasos-2,-1))+[i*(pasos+1) for i in range(len(xs)-2,0,-1)]
    for a,b in zip(borde,borde[1:]+borde[:1]):fs.append((a,b,b+capa,a+capa))
    o=g.malla(nombre,vs,fs,m['casco'],True)
    for clave in ('panel','trim','metal'):o.data.materials.append(m[clave])
    for f in o.data.polygons:
        x=sum(o.data.vertices[v].co.x for v in f.vertices)/len(f.vertices)
        y=sum(o.data.vertices[v].co.y for v in f.vertices)/len(f.vertices)
        z=sum(o.data.vertices[v].co.z for v in f.vertices)/len(f.vertices)
        le,te=_interpolar(secciones,abs(x));t=(le-y)/max(.001,le-te)
        f.material_index=coloracion(abs(x),y,z,t)
    def techo(x,y):
        le,te=_interpolar(secciones,abs(x));t=max(.001,min(.999,(le-y)/max(.001,le-te)))
        return altura(x,y,t,False)
    return techo


def _trazo(g,m,nombre,puntos,techo,radio=.009,acabado='panel'):
    g.tubo(nombre,[(x,y,techo(x,y)+.012) for x,y in puntos],radio,m[acabado])


def _panel(g,m,nombre,puntos,techo,acabado='panel',esp=.008):
    return g.placa(nombre,[(x,y,techo(x,y)+.014) for x,y in puntos],m[acabado],esp)


def _borde_dentado(g,m,techo,x0,x1,y0,y1,n=8):
    pts=[]
    for i in range(n+1):
        t=i/n;pts.append((x0+(x1-x0)*t,y0+(y1-y0)*t+(.035 if i%2 else 0)))
    _trazo(g,m,'Junta_RAM_dentada',pts,techo,.009)


def _ventana(g,m,puntos):
    """Cristal facetado con un marco interior muy fino."""
    g.placa('Canopy_Parabrisas_Facetado',puntos,m['cabina'],.008)
    g.tubo('Metal_Marco_Fino',puntos+[puntos[0]],.014,m['metal'])


def _conducto_b2(g,m,techo,x,y,ancho=.34):
    z=techo(x,y)
    # Labio de admisión enrasado con el lomo; boca oscura abierta hacia proa.
    boca=[(x-ancho,y,z+.022),(x+ancho,y,z+.022),(x+ancho*.84,y-.015,z+.13),(x-ancho*.84,y-.015,z+.13)]
    g.placa('Panel_Boca_Admision',boca,m['oscuro'],.008)
    # La cubierta nace del ala; su sección se aplana con continuidad hacia atrás.
    vs,fs=[],[]
    for j in range(15):
        t=j/14;yy=y-.018-t*1.12;w=ancho*(1+.18*math.sin(t*math.pi))
        for k in range(13):
            u=k/6-1;xx=x+u*w
            elev=.145*(1-t)**1.6*max(0,1-abs(u)**8)**.7
            vs.append((xx,yy,techo(xx,yy)+.006+elev))
    for j in range(14):
        for k in range(12):
            i=j*13+k;fs.append((i,i+1,i+14,i+13))
    g.malla('Casco_Conducto_Enrasado',vs,fs,m['casco'],True)
    g.tubo('Metal_Labio_Admision',[(x-ancho*.87,y-.016,z+.126),(x+ancho*.87,y-.016,z+.126)],.012,m['metal'])
    for k in (-.5,0,.5):
        g.tubo('Metal_Separador_Conducto',[(x+ancho*k,y-.025,z+.045),(x+ancho*k,y-.025,z+.105)],.008,m['metal'])
    # Canal térmico ancho y bajo; no se prolonga una tobera fuera del ala.
    ey=-2.30 if abs(x)<1.2 else -2.60
    z1=techo(x,ey)
    _panel(g,m,'Panel_Canal_Termico',[(x-ancho*.85,y-.95),(x+ancho*.85,y-.95),(x+ancho*.78,ey),(x-ancho*.78,ey)],techo,'panel')
    for k in range(7):
        yy=ey+.12+k*.075
        _trazo(g,m,'Metal_Aleta_Termica',[(x-ancho*.65,yy),(x+ancho*.65,yy)],techo,.012,'metal')
    g.placa('Emision_Escape_Ranura',[(x-ancho*.63,ey,z1+.025),(x+ancho*.63,ey,z1+.025),(x+ancho*.63,ey-.035,z1+.075),(x-ancho*.63,ey-.035,z1+.075)],m['luz'],.006)


def eclipse(g,m):
    # Delta ancha y borde W: proporciones de ala volante, no caza sin cola.
    sec=[(0,3.52,-3.64),(.62,3.14,-3.25),(1.2,2.68,-2.64),(1.9,2.10,-3.53),(2.55,1.50,-2.95),(3.30,.75,-2.10),(3.9,.12,-2.58),(4.65,-.63,-2.13),(5.50,-1.48,-1.78),(5.8,-1.78,-1.80)]
    def altura(x,y,t,inferior):
        perfil=math.sin(math.pi*t)**.82
        nucleo=math.exp(-(x/1.12)**2)
        hombros=sum(math.exp(-((x-s)/.52)**2) for s in (-1.48,1.48))
        alto=(.095+.48*nucleo+.16*hombros)*perfil
        return -.10*perfil-.13*nucleo*perfil if inferior else alto
    def pintura(x,y,z,t):
        if t<.052 or t>.88:return 1
        if 1.92<x<2.55 and .18<t<.89:return 1
        if 4.30<x<4.68 and .12<t<.87:return 2
        if x<.60 and y>2.68:return 1
        return 0
    techo=_piel(g,m,'Casco_Eclipse_Ala_Continua',sec,altura,pintura,4,36)
    # Cúpula corta de mando, ancho bombardero; cuatro paños de vidrio.
    y=2.35
    for s in (-1,1):
        _ventana(g,m,[(s*.035,2.69,techo(.035,2.69)+.016),(s*.45,2.42,techo(.45,2.42)+.055),(s*.41,2.04,techo(.41,2.04)+.060),(s*.035,2.20,techo(.035,2.20)+.10)])
        _ventana(g,m,[(s*.47,2.42,techo(.47,2.42)+.045),(s*.66,2.16,techo(.66,2.16)+.03),(s*.59,1.83,techo(.59,1.83)+.026),(s*.43,2.02,techo(.43,2.02)+.055)])
        _conducto_b2(g,m,techo,s*.76,.53,.28)
        _conducto_b2(g,m,techo,s*1.48,-.02,.26)
        # Paneles largos en dirección de sustentación y elevones segmentados.
        for frac in (.12,.37,.65,.83):
            pts=[]
            for x,le,te in sec[1:-1]:
                pts.append((s*x,le+(te-le)*frac))
            _trazo(g,m,'Junta_Eclipse_Abanico',pts,techo,.008)
        for x in (.68,1.20,1.90,2.55,3.3,3.9,4.65,5.25):
            le,te=_interpolar(sec,x)
            _trazo(g,m,'Panel_Elevon_Eclipse',[(s*x,te+.08),(s*x,te+.62)],techo,.010)
            _borde_dentado(g,m,techo,s*(x-.11),s*(x+.11),te+.59,te+.59,6)
        # Dos grandes tapas conformales: lectura técnica desde el hangar.
        _panel(g,m,'Panel_Tapa_Electronica',[(s*.20,1.32),(s*.49,1.15),(s*.49,.48),(s*.20,.60)],techo,'trim')
        _borde_dentado(g,m,techo,s*.22,s*.47,.57,.46,7)
        # Galón geométrico propio, sobre cada ala.
        _panel(g,m,'Panel_Emblema_Eclipse',[(s*3.12,-.31),(s*3.32,-.57),(s*3.12,-.48),(s*2.92,-.57)],techo,'blanco')
        _trazo(g,m,'Luz_Navegacion_Eclipse',[(s*5.37,-1.47),(s*5.55,-1.66)],techo,.012,'linea')
    # Bodega ventral de dos hojas, enrasada en la sección central.
    for s in (-1,1):
        g.placa('Panel_Bodega_Eclipse',[(s*.07,.55,-.218),(s*.61,.22,-.203),(s*.59,-1.62,-.191),(s*.07,-1.92,-.220)],m['panel'],.014)
        for yy in (-.5,-1.2):
            g.tubo('Metal_Cierre_Bodega',[(s*.48,yy,-.215),(s*.62,yy,-.215)],.011,m['metal'])


def manta(g,m):
    sec=[(0,4.04,-3.62),(.35,3.62,-3.58),(.75,2.70,-3.18),(1.15,1.67,-2.64),(1.65,.94,-2.25),(2.35,.22,-2.12),(3.2,-.70,-2.46),(3.92,-1.76,-2.43),(4.18,-2.22,-2.42)]
    def altura(x,y,t,inferior):
        p=math.sin(math.pi*t)**.72
        centro=math.exp(-(x/.72)**2)
        motores=math.exp(-((abs(x)-.85)/.38)**2)*math.exp(-((y+1.45)/2.0)**4)
        return (-.13-.16*centro)*p if inferior else (.10+.38*centro+.20*motores)*p
    def pintura(x,y,z,t):
        if t<.042 or t>.88:return 1
        if .16<t<.27 and 2.0<x<3.8:return 2
        if .77<x<1.08 and y<-.3:return 1
        if x<.17 and y>3.5:return 1
        return 0
    techo=_piel(g,m,'Casco_Manta_Seccion_Continua',sec,altura,pintura,4,32)
    # Cabina naval de dos puestos, larga y elevada sobre hombros anchos.
    g.cabina(m,y=1.90,z=.39,largo=1.86,ancho=.28)
    for s in (-1,1):
        # Espina lateral de admisión con labio inclinado amplio.
        g.admision(m,s*.89,1.27,.10,.31,.25)
        g.loft('Casco_Manta_Conducto',[(1.14,.37,.29,.10),(.25,.38,.28,.12),(-1.20,.33,.26,.13),(-2.62,.32,.23,.10)],m['casco'],s*.86,28)
        g.motor_vectorial(m,s*.86,-3.29,.33)
        # Doble deriva extendida lateralmente: perfil naval compacto.
        g.poligono_solido('Trim_Manta_Deriva',[(s*.99,-1.70,.28),(s*1.17,-3.10,.17),(s*1.76,-2.94,.96),(s*1.68,-2.27,1.05)],m['trim'],.041)
        g.poligono_solido('Panel_Manta_Borde_Deriva',[(s*1.02,-1.80,.28),(s*1.08,-2.02,.29),(s*1.69,-2.43,1.02),(s*1.68,-2.27,1.05)],m['panel'],.044)
        # Segmento de punta con bisagra real y borde inclinado hacia abajo.
        x=3.50
        _trazo(g,m,'Metal_Manta_Bisagra_Punta',[(s*x,-1.15),(s*x,-2.36)],techo,.016,'metal')
        g.placa('Trim_Manta_Punta_Plegada',[(s*3.92,-1.76,.02),(s*4.18,-2.22,-.16),(s*4.18,-2.42,-.16),(s*3.92,-2.43,.02)],m['trim'],.022)
        # Escalones de paneles y louvres de refrigeración escalonados.
        for frac in (.12,.54,.82):
            pts=[]
            for x,le,te in sec[2:-1]:pts.append((s*x,le+(te-le)*frac))
            _trazo(g,m,'Junta_Manta_Alar',pts,techo,.008)
        for x in (1.50,2.22,3.05):
            le,te=_interpolar(sec,x)
            _borde_dentado(g,m,techo,s*x,s*x,le-.25,te+.25,8)
        for k in range(7):
            yy=-.05-k*.13
            _panel(g,m,'Panel_Manta_Louvre',[(s*1.22,yy),(s*1.55,yy-.12),(s*1.55,yy-.175),(s*1.22,yy-.055)],techo,'panel')
        _panel(g,m,'Panel_Manta_Galon',[(s*2.63,-.83),(s*2.82,-1.03),(s*2.63,-.96),(s*2.44,-1.03)],techo,'blanco')
        _trazo(g,m,'Luz_Manta_Navegacion',[(s*3.78,-1.65),(s*3.96,-1.91)],techo,.014,'linea')
        # Raíl ventral con pod corto, deliberadamente integrado bajo ala.
        g.loft('Panel_Manta_Pod',[(.08,.02,.02,-.27),(-.19,.115,.115,-.27),(-1.36,.12,.115,-.27),(-1.57,.06,.06,-.27)],m['panel'],s*1.80,16)
        g.placa('Metal_Manta_Pilon',[(s*1.76,-.22,-.12),(s*1.84,-.22,-.12),(s*1.84,-1.10,-.27),(s*1.76,-1.10,-.27)],m['metal'],.045)
    # Gancho y barquilla de sensor; formas menudas de función naval.
    g.tubo('Metal_Manta_Gancho',[(0,-2.80,-.21),(0,-3.42,-.27),(0,-3.58,-.22)],.025,m['metal'])
    g.placa('Panel_Manta_Sensor',[(0,3.15,-.16),(.18,2.89,-.25),(0,2.61,-.30),(-.18,2.89,-.25)],m['cabina'],.015)


def construir(m,cfg,g):
    constructor={'eclipse':eclipse,'manta':manta}.get(cfg['forma'])
    if constructor is None:return False
    constructor(g,m)
    return True
