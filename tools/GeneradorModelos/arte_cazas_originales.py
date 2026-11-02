"""Cuatro diseños de autor: heráldica andina, flecha invertida y asalto pesado.

Geometría propia del juego. El exportador recibe los materiales compartidos para
conservar las pinturas, y fusiona las piezas por acabado al escribir el GLB.
"""
import math
from mathutils import Vector


def _curva(nodos, pasos=4):
    salida=[]
    for i in range(len(nodos)-1):
        p0,p1,p2,p3=[nodos[min(len(nodos)-1,max(0,k))] for k in (i-1,i,i+1,i+2)]
        for j in range(pasos):
            t=j/pasos
            v=[p1[0]*(1-t)+p2[0]*t]
            for k in range(1,len(p1)):
                v.append(.5*(2*p1[k]+(-p0[k]+p2[k])*t+(2*p0[k]-5*p1[k]+4*p2[k]-p3[k])*t*t+(-p0[k]+3*p1[k]-3*p2[k]+p3[k])*t*t*t))
            salida.append(tuple(v))
    return salida+[nodos[-1]]


def _casco(g,m,nodos,nombre,plano=.45,radomo=3.30):
    o=g.loft(nombre,_curva(nodos),m['casco'],lados=36,plano=plano)
    o.data.materials.append(m['panel']);o.data.materials.append(m['trim'])
    for f in o.data.polygons:
        c=sum((o.data.vertices[i].co for i in f.vertices),Vector())/len(f.vertices)
        if c.y>radomo:f.material_index=1
        elif abs(c.x)>.48 and c.z<.02:f.material_index=1
    # Juntas y tapas siguen el lomo real en vez de flotar en un plano horizontal.
    curva=_curva(nodos)
    def punto(x,y):
        a,b=curva[0],curva[-1]
        for aa,bb in zip(curva,curva[1:]):
            if aa[0]>=y>=bb[0]:a,b=aa,bb;break
        t=max(0,min(1,(a[0]-y)/max(.0001,a[0]-b[0])))
        _,w,h,z=[aa*(1-t)+bb*t for aa,bb in zip(a,b)]
        z+=h*max(0,1-(x/max(w,.01))**2)**((1+plano)/2)
        return x,y,z+.008
    for lado in (-1,1):
        for yy,ww in ((.38,.22),(-.72,.25),(-1.88,.20)):
            pts=[punto(lado*x,y) for x,y in ((ww,yy+.25),(ww+.16,yy+.13),(ww+.17,yy-.28),(ww,yy-.36),(ww,yy+.25))]
            g.tubo(nombre+'_Registro',pts,.010,m['panel'])
        # Líneas a cada lado del radomo resaltan sus quiebres y el flujo hacia la cabina.
        pts=[punto(lado*x,y) for x,y in ((.06,3.75),(.14,3.40),(.21,3.1))]
        g.tubo(nombre+'_Junta_Radomo',pts,.009,m['metal'])
    return o


def _ala(g,m,nombre,secciones,lado,estilo=0):
    # (x, ataque, salida, altura, espesor): torsión y perfil cambian a lo largo del ala.
    puntos=[];caras=[];pasos=22
    secciones=_curva(secciones,3)
    for debajo in (False,True):
        for x,le,te,z,h in secciones:
            for j in range(pasos+1):
                t=j/pasos;esp=math.sin(math.pi*t)**.64*h
                puntos.append((lado*x,le*(1-t)+te*t,z+(-esp*.58 if debajo else esp)))
    capa=len(secciones)*(pasos+1)
    for abajo in (False,True):
        off=capa if abajo else 0
        for i in range(len(secciones)-1):
            for j in range(pasos):
                a=off+i*(pasos+1)+j;b=a+pasos+1
                caras.append((a,a+1,b+1,b) if (lado>0)!=abajo else (a,b,b+1,a+1))
    borde=list(range(pasos+1))+[i*(pasos+1)+pasos for i in range(1,len(secciones))]+list(range(capa-2,capa-pasos-2,-1))+[i*(pasos+1) for i in range(len(secciones)-2,0,-1)]
    for a,b in zip(borde,borde[1:]+borde[:1]):caras.append((a,b,b+capa,a+capa))
    o=g.malla(nombre,puntos,caras,m['casco'],True)
    for k in ('panel','trim','blanco','metal'):o.data.materials.append(m[k])
    for f in o.data.polygons:
        c=sum((o.data.vertices[i].co for i in f.vertices),Vector())/len(f.vertices)
        x=abs(c.x); sec=secciones[-1]
        for aa,bb in zip(secciones,secciones[1:]):
            if x<=bb[0]:
                t=max(0,min(1,(x-aa[0])/max(.0001,bb[0]-aa[0])));sec=[a*(1-t)+b*t for a,b in zip(aa,bb)];break
        t=(sec[1]-c.y)/max(.01,sec[1]-sec[2]);s=x/secciones[-1][0]
        if t>.86:f.material_index=1
        elif t<.04:f.material_index=4
        elif .05<t<.12 and s>.24:f.material_index=2
        elif estilo==0 and .36<t<.54 and s>.38:f.material_index=3
        elif estilo==1 and .58<t<.69 and s>.3:f.material_index=2
        elif estilo==2 and .20<t<.31 and .3<s<.8:f.material_index=1
        elif estilo==3 and .36<t<.59 and .30<s<.77:f.material_index=1
    # Líneas de control y metal de borde van sobre la propia superficie real.
    for t,mat,r in ((.86,m['oscuro'],.012),(.12,m['metal'],.009)):
        perfil=[]
        for x,le,te,z,h in secciones:
            if x<.6:continue
            perfil.append((lado*x,le*(1-t)+te*t,z+math.sin(math.pi*t)**.64*h+.006))
        if len(perfil)>1:g.tubo(nombre+'_Junta',perfil,r,mat)
    if secciones[-1][0]>2.3:
        def sobre(x,t):
            sec=secciones[-1]
            for aa,bb in zip(secciones,secciones[1:]):
                if x<=bb[0]:
                    u=max(0,min(1,(x-aa[0])/max(.0001,bb[0]-aa[0])))
                    sec=[a*(1-u)+b*u for a,b in zip(aa,bb)];break
            xx,le,te,z,h=sec
            return lado*x,le*(1-t)+te*t,z+math.sin(math.pi*t)**.64*h+.009
        span=secciones[-1][0]
        for fr in (.36,.58,.78):
            x=span*fr
            g.tubo(nombre+'_Panel_Estructural',[sobre(x,t) for t in (.13,.3,.5,.7,.85)],.009,m['panel'])
            # Tapas de inspección y cierres siguen el mismo perfil lenticular.
            a,b=x+.045,min(span*.96,x+.24)
            g.tubo(nombre+'_Registro_Alar',[sobre(xx,t) for xx,t in ((a,.60),(b,.60),(b,.77),(a,.77),(a,.60))],.008,m['metal'])
            for xx in (a+.018,b-.018):
                for t in (.62,.75):
                    px,py,pz=sobre(xx,t)
                    g.placa(nombre+'_Cierre_Alar',[(px-.012,py-.012,pz),(px+.012,py-.012,pz),(px+.012,py+.012,pz),(px-.012,py+.012,pz)],m['metal'],.006)
        # Pequeño código de escuadrón en tres trazos, visible sin tipografía externa.
        for i in range(3):
            px,py,pz=sobre(span*.64,.23+i*.035)
            g.placa(nombre+'_Codigo_Alar',[(px-.09,py,pz),(px+.09,py,pz),(px+.09,py-.016,pz),(px-.09,py-.016,pz)],m['panel'],.007)
    return o


def _cabina(g,m,y,largo,ancho,z,alto=.36,facetas=False):
    nodos=[];n=18
    for i in range(n+1):
        t=i/n;w=max(.006,ancho*math.sin(math.pi*t)**.72)
        nodos.append((y+largo*(.5-t),w,max(.005,alto*math.sin(math.pi*t)**.8),z+.025*math.sin(math.pi*t)))
    g.loft('Canopy_Cristal_Panoramico',nodos,m['cabina'],lados=16 if facetas else 32,suave=not facetas,plano=.2)
    for lado in (-1,1):
        puntos=[(lado*w,yy,zz) for yy,w,h,zz in nodos]
        g.tubo('Metal_Marco_Optico',puntos,.025,m['metal'])
        g.tubo('Trim_Carena_Cabina',[(x*1.12,yy,zz-.04) for x,yy,zz in puntos],.030,m['trim'])
    yy,w,h,zz=nodos[13]
    g.tubo('Metal_Montante_Optico',[(w*math.cos(a),yy,zz+h*math.sin(a)) for a in [i*math.pi/16 for i in range(17)]],.018,m['metal'])
    # Pequeño proyector HUD bajo el parabrisas, no esfera luminosa exterior.
    g.placa('Luz_HUD', [(-.045,y+largo*.22,z+alto*.78),(.045,y+largo*.22,z+alto*.78),(.045,y+largo*.16,z+alto*.78),(-.045,y+largo*.16,z+alto*.78)],m['linea'],.009)


def _quilla(g,m,lado,x,y,z,alto=.9,largo=1.45,cant=.4,blanca=False):
    puntos=[(lado*x,y,z),(lado*(x+cant),y-.40,z+alto),(lado*(x+cant+.10),y-largo+.25,z+alto*.92),(lado*x,y-largo,z)]
    o=g.poligono_solido('Casco_Deriva_Esculpida',puntos,m['trim'],.045)
    # Aleta interior contrastante y actuador de la deriva.
    a,b,c,d=puntos
    inner=[tuple(a[k]*.45+b[k]*.55 for k in range(3)),tuple(b[k]*.9+c[k]*.1 for k in range(3)),tuple(b[k]*.18+c[k]*.82 for k in range(3)),tuple(a[k]*.28+d[k]*.72 for k in range(3))]
    inner=[(px+lado*.05,py,pz) for px,py,pz in inner]
    g.poligono_solido('Panel_Insignia_Deriva',inner,m['blanco'] if blanca else m['panel'],.009)
    g.tubo('Metal_Actuador_Deriva',[(lado*x,y-.18,z+.03),(lado*(x+cant*.12),y-.75,z+.16)],.034,m['metal'])


def _nacela(g,m,x,y0=-.25,y1=-3.65,r=.40,vector=False):
    g.loft('Casco_Hombro_Motor',_curva([(y0+.45,r*.38,.12,.02),(y0,r*.95,r*.55,.03),(y0-1.1,r,r*.69,.035),(y1+.45,r*.88,r*.68,.04),(y1,r*.77,r*.64,.04)],3),m['casco'],x,32,plano=.3)
    if vector:g.motor_vectorial(m,x,y1-.18,r*.88)
    else:g.motor(m,x,y1-.14,.03,r*.84)
    # Dorsal térmica articulada: paneles largos, no bloques de adorno.
    for i in range(4):
        yy=y1+.32+i*.21
        g.placa('Metal_Anillo_Termico',[(x-r*.56,yy,.24),(x+r*.56,yy,.24),(x+r*.61,yy+.085,.26),(x-r*.61,yy+.085,.26)],m['metal'],.018)


def _ventilacion(g,m,x,y,z,largo=.72,ancho=.18):
    g.placa('Panel_Apertura_Radiador',[(x-ancho,y,z),(x+ancho,y,z),(x+ancho*.85,y-largo,z),(x-ancho*.85,y-largo,z)],m['oscuro'],.012)
    for i in range(7):
        yy=y-.05-i*(largo-.1)/7
        g.tubo('Metal_Aleta_Radiador',[(x-ancho*.85,yy,z+.017),(x+ancho*.85,yy,z+.017)],.014,m['metal'])


def _emblema(g,m,lado,x,y,z,tipo=0):
    # Símbolo Cóndor: doble pluma angular original, no insignia real.
    for j in range(3 if tipo==0 else 2):
        yy=y-j*.15
        g.placa('Panel_Pluma_Emblema',[(lado*(x-.18),yy+.05,z),(lado*(x+.13),yy-.08,z),(lado*(x+.13),yy-.13,z),(lado*(x-.18),yy-.005,z)],m['blanco'],.009)


def _condor(g,m):
    _casco(g,m,[(4.25,.006,.009,-.03),(3.70,.16,.17,-.005),(2.85,.38,.29,.02),(1.75,.65,.37,.04),(.65,1.04,.37,.02),(-.65,1.10,.34,.01),(-1.8,.86,.28,.03),(-3.1,.56,.19,.03),(-3.85,.20,.12,.02)],'Casco_Condor_Espina_Noble',radomo=3.58)
    _cabina(g,m,1.95,2.05,.33,.36,.37)
    for s in (-1,1):
        _ala(g,m,'Casco_Condor_Ala_Pluma',[(.44,2.40,-2.65,.02,.19),(1.15,1.35,-2.56,.02,.19),(1.65,.78,-2.23,.015,.15),(2.68,-.10,-2.16,.0,.10),(3.68,-1.13,-2.31,.06,.05),(4.16,-1.52,-2.21,.23,.015)],s,0)
        _ala(g,m,'Casco_Condor_Canard',[(.45,2.35,1.64,.02,.045),(1.25,1.96,1.45,.045,.04),(1.63,1.49,1.24,.075,.012)],s,1)
        _ala(g,m,'Casco_Condor_Cola',[(.55,-2.30,-3.86,.08,.06),(1.48,-2.82,-3.93,.10,.04),(1.92,-3.36,-3.72,.19,.015)],s,2)
        _nacela(g,m,s*.85,-.35,-3.72,.43,True)
        g.admision(m,s*.79,1.12,-.08,.39,.26)
        _quilla(g,m,s,.96,-1.40,.23,.92,1.62,.48,True)
        _ventilacion(g,m,s*.62,-.28,.39,.76,.19)
        _emblema(g,m,s,2.06,-.87,.14)
        g.tubo('Luz_Condor_Faro',[(s*3.77,-1.30,.14),(s*3.94,-1.45,.18)],.018,m['linea'])
        # Rail longitudinal de nariz en el cambio de sección del fuselaje.
        g.tubo('Metal_Condor_Chine',[(s*.17,3.6,.09),(s*.38,2.84,.16),(s*.57,1.93,.24)],.012,m['metal'])
    g.placa('Panel_Condor_Escotilla',[(-.25,-.25,.39),(.25,-.25,.39),(.31,-1.4,.32),(-.31,-1.4,.32)],m['panel'],.012)


def _saeta(g,m):
    _casco(g,m,[(4.4,.005,.008,-.04),(3.68,.11,.14,-.025),(2.85,.25,.24,0),(1.55,.43,.33,.01),(.15,.51,.31,.01),(-1.15,.63,.26,0),(-2.55,.43,.22,0),(-3.75,.18,.12,0)],'Casco_Saeta_Cuchilla',plano=.12,radomo=3.90)
    _cabina(g,m,1.68,2.36,.255,.31,.39)
    for s in (-1,1):
        _ala(g,m,'Casco_Saeta_Flecha_Invertida',[(.36,-.70,-2.50,.03,.16),(.92,-.32,-2.08,.03,.15),(1.65,.18,-1.36,.045,.11),(2.45,.89,-.47,.07,.075),(3.22,1.62,.66,.18,.035),(3.53,1.94,1.33,.28,.012)],s,1)
        _ala(g,m,'Casco_Saeta_Canard',[(.25,2.40,1.95,.04,.04),(.98,2.22,1.65,.05,.035),(1.55,1.82,1.57,.08,.01)],s,0)
        _ala(g,m,'Casco_Saeta_Estabilizador',[(.3,-2.58,-3.91,.1,.065),(1.33,-2.82,-3.77,.12,.035),(1.72,-3.2,-3.59,.27,.015)],s,2)
        _nacela(g,m,s*.49,-1.27,-3.9,.29)
        g.admision(m,s*.48,.65,-.13,.22,.20)
        _quilla(g,m,s,.50,-2.01,.17,.76,1.42,.51,True)
        # Largas cintas de cerámica siguen la raíz y hacen reconocible su flecha.
        g.tubo('Trim_Saeta_Raiz',[(s*.57,-1.9,.22),(s*1.24,-1.25,.18),(s*1.89,-.55,.15),(s*2.56,.25,.14)],.036,m['trim'])
        _emblema(g,m,s,2.2,.04,.17,1)
        _ventilacion(g,m,s*.37,-1.35,.27,.61,.10)
        g.tubo('Luz_Saeta_Extremo',[(s*3.24,1.60,.22),(s*3.43,1.79,.27)],.013,m['linea'])
    g.poligono_solido('Panel_Saeta_Antena',[(0,-.2,.33),(0,-.62,.32),(0,-.49,.61)],m['panel'],.018)


def _ofidio(g,m):
    _casco(g,m,[(4.35,.006,.007,-.06),(3.8,.15,.13,-.04),(2.75,.35,.24,-.015),(1.55,.52,.30,.01),(.05,.71,.36,.01),(-1.4,.76,.32,.0),(-2.7,.61,.25,0),(-3.65,.36,.19,0)],'Casco_Ofidio_Aspide',plano=.85,radomo=3.4)
    _cabina(g,m,1.93,1.81,.31,.30,.26,True)
    for s in (-1,1):
        _ala(g,m,'Casco_Ofidio_Delta_Doble',[(.30,3.10,-2.86,.0,.15),(.65,1.95,-2.95,.0,.18),(1.20,1.14,-3.02,.005,.16),(1.46,-.16,-3.00,.025,.12),(2.18,-1.00,-2.93,.045,.08),(2.78,-1.83,-2.79,.10,.015)],s,2)
        # Colmillos sensoriales: perfiles finos integrados en ambos hombros.
        g.loft('Panel_Ofidio_Colmillo',_curva([(1.6,.012,.012,.12),(.6,.12,.10,.13),(-.8,.16,.13,.13),(-2.75,.08,.08,.13)],3),m['panel'],s*.82,20,plano=.8)
        g.admision(m,s*.61,.42,-.13,.28,.22)
        _ventilacion(g,m,s*.40,-.25,.38,.99,.15)
        _emblema(g,m,s,1.83,-1.96,.16,1)
        g.tubo('Trim_Ofidio_Bisel',[(s*.20,3.4,.10),(s*.38,2.7,.17),(s*.51,2.11,.21)],.016,m['trim'])
        g.tubo('Luz_Ofidio_Ojo',[(s*.48,1.01,.25),(s*.55,.72,.27)],.015,m['linea'])
        # Dos cañones alojados en la raíz, sin carga externa pesada.
        g.loft('Metal_Ofidio_Canon',[(.34,.056,.056,-.17),(-.30,.064,.064,-.17)],m['metal'],s*.96,16,cerrado=False)
        g.loft('Panel_Ofidio_Anima',[(.35,.037,.037,-.17),(.19,.035,.035,-.17)],m['oscuro'],s*.96,12)
    _nacela(g,m,0,-1.2,-3.85,.46,True)
    # Quilla dorsal dentada, estructura característica del caza de ataque.
    g.poligono_solido('Casco_Ofidio_Cresta',[(0,-.89,.28),(0,-1.53,1.22),(0,-2.16,1.12),(0,-2.38,.83),(0,-2.72,.76),(0,-3.31,.18)],m['trim'],.055)
    for s in (-1,1):
        g.poligono_solido('Panel_Ofidio_Cresta_Inserto',[(s*.062,-1.43,.69),(s*.062,-1.65,1.06),(s*.062,-2.12,.98),(s*.062,-2.65,.39)],m['panel'],.008)


def _bastion(g,m):
    _casco(g,m,[(4.06,.008,.01,-.035),(3.58,.22,.20,-.02),(2.66,.54,.39,.015),(1.51,.91,.49,.03),(.18,1.22,.43,.02),(-1.28,1.23,.38,.02),(-2.80,.84,.25,0),(-3.78,.50,.17,0)],'Casco_Bastion_Blindaje_Integrado',plano=.72,radomo=3.56)
    _cabina(g,m,1.96,1.91,.43,.47,.32,True)
    for s in (-1,1):
        _ala(g,m,'Casco_Bastion_Ala_Arsenal',[(.61,1.46,-2.35,.015,.23),(1.54,.98,-2.20,.015,.20),(2.30,.70,-1.98,.02,.15),(3.45,-.02,-1.52,.06,.065),(3.94,-.18,-1.21,.14,.02)],s,3)
        _ala(g,m,'Casco_Bastion_Cola',[(.64,-2.24,-3.94,.12,.11),(1.70,-2.47,-3.98,.15,.075),(2.23,-3.12,-3.71,.26,.015)],s,1)
        _nacela(g,m,s*1.02,-.20,-3.79,.52)
        g.admision(m,s*.98,1.33,-.04,.45,.32)
        _quilla(g,m,s,1.05,-1.53,.25,1.03,1.80,.44)
        # Blindajes cerámicos integrados en el lomo, separados por canales.
        for j in range(3):
            yy=.24-j*.50
            g.placa('Panel_Bastion_Ceramica',[(s*.50,yy,.43),(s*.95,yy-.10,.38),(s*.94,yy-.48,.37),(s*.53,yy-.42,.43)],m['panel'] if j==1 else m['trim'],.027)
        _ventilacion(g,m,s*.33,-.36,.45,1.1,.17)
        # Barquillas aerodinámicas: un cañón y un misil del tamaño correcto.
        xx=s*2.05
        g.loft('Panel_Bastion_Armamento',_curva([(.48,.045,.07,-.22),(.14,.16,.16,-.22),(-1.27,.17,.18,-.22),(-1.82,.06,.08,-.22)],3),m['panel'],xx,24,plano=.5)
        g.loft('Metal_Bastion_Canon',[(.66,.065,.065,-.22),(.05,.075,.075,-.22)],m['metal'],xx,16,cerrado=False)
        g.loft('Panel_Bastion_Anima',[(.67,.043,.043,-.22),(.47,.040,.040,-.22)],m['oscuro'],xx,12)
        _emblema(g,m,s,2.71,-.49,.18)
        g.tubo('Luz_Bastion_Ala',[(s*3.50,-.18,.11),(s*3.77,-.31,.14)],.018,m['linea'])
    # Conducto central del sistema de escudo: ranura corta protegida.
    g.placa('Panel_Bastion_Escudo',[(-.22,-1.45,.40),(.22,-1.45,.40),(.20,-2.25,.31),(-.20,-2.25,.31)],m['panel'],.025)
    for j in range(3):
        g.tubo('Luz_Bastion_Indice',[(-.11,-1.65-j*.14,.425),(.11,-1.65-j*.14,.425)],.012,m['linea'])


def construir(m,cfg,g):
    constructor={'condor':_condor,'saeta':_saeta,'ofidio':_ofidio,'bastion':_bastion}.get(cfg['forma'])
    if not constructor:return False
    constructor(g,m)
    return True
