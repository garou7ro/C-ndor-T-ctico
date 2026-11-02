"""Dieciséis naves originales de ciencia ficción para Cóndor Táctico.

Blender 4.3+: --background --python generar_flota_futurista.py -- [ID ...]
Opciones: --retratos DIR (PNG transparentes), --solo-retratos, --muestras 48.
Cazas originales con fuselajes continuos, admisiones huecas, controles
separados, cabinas ópticas y propulsión vectorial. Las familias aerodinámicas
se distinguen por su planta alar, proporciones y configuración de cola. Los ID/archivos históricos se
conservan exclusivamente por compatibilidad del progreso guardado.
Modelado, mapas PBR y retratos se producen aquí, sin descargar modelos o imágenes.
"""
import argparse
import math
import os
import sys
import bpy
import bmesh
import numpy as np
from mathutils import Vector

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..'))
SALIDA = os.path.join(RAIZ, 'CondorTactico/wwwroot/assets/modelos')

# El nombre del archivo es estable; los nombres visibles y el arte son nuevos.
CAZAS = {
    'NAVE_CONDOR_X': dict(archivo='Condor_X', nombre='Cóndor Áureo', forma='condor', color=(.88,.51,.08)),
    'NAVE_F35': dict(archivo='F35_Lightning_II', nombre='Prisma NX', forma='prisma', color=(.12,.70,.80)),
    'NAVE_F22': dict(archivo='F22_Raptor', nombre='Espectro V', forma='espectro', color=(.46,.20,.80)),
    'NAVE_B2': dict(archivo='B2_Spirit', nombre='Eclipse', forma='eclipse', color=(.80,.26,.12)),
    'NAVE_HALCON': dict(archivo='Saeta', nombre='Saeta', forma='saeta', color=(.10,.66,.43)),
    'NAVE_VIBORA': dict(archivo='Ofidio', nombre='Ofidio', forma='ofidio', color=(.82,.08,.21)),
    'NAVE_TITAN': dict(archivo='Bastion', nombre='Bastión', forma='bastion', color=(.26,.43,.70)),
    'NAVE_VALKIRIA': dict(archivo='Serafin', nombre='Serafín', forma='serafin', color=(.80,.74,.54)),
    'NAVE_F15EX': dict(archivo='F15EX_Eagle_II', nombre='Martillo', forma='martillo', color=(.86,.37,.07)),
    'NAVE_F16V': dict(archivo='F16V_Viper', nombre='Aguijón', forma='aguijon', color=(.56,.73,.08)),
    'NAVE_FA18E': dict(archivo='FA18E_Super_Hornet', nombre='Manta', forma='manta', color=(.06,.53,.77)),
    'NAVE_RAFALE': dict(archivo='Rafale_C', nombre='Quimera', forma='quimera', color=(.67,.12,.47)),
    'NAVE_TYPHOON': dict(archivo='Eurofighter_Typhoon', nombre='Tempestad', forma='tempestad', color=(.16,.37,.83)),
    'NAVE_GRIPEN_E': dict(archivo='Gripen_E', nombre='Libélula', forma='libelula', color=(.15,.73,.62)),
    'NAVE_SU57': dict(archivo='Su57_Felon', nombre='Némesis', forma='nemesis', color=(.76,.16,.11)),
    'NAVE_J20': dict(archivo='J20_Mighty_Dragon', nombre='Leviatán', forma='leviatan', color=(.41,.29,.74)),
}


def limpiar():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def material(nombre, color, metal=.18, rugosidad=.52, emision=0):
    m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*color, 1)
    p.inputs['Metallic'].default_value = metal
    p.inputs['Roughness'].default_value = rugosidad
    if emision:
        p.inputs['Emission Color'].default_value = (*color, 1)
        p.inputs['Emission Strength'].default_value = emision
    return m


def imagen(nombre, valores, color=False):
    h, w = valores.shape[:2]
    img = bpy.data.images.new(nombre, w, h, alpha=True)
    img.colorspace_settings.name = 'sRGB' if color else 'Non-Color'
    rgba = np.ones((h, w, 4), np.float32)
    rgba[:, :, :3] = valores if valores.ndim == 3 else valores[:, :, None]
    img.pixels.foreach_set(rgba.ravel())
    img.pack()
    return img


def mapas_pbr(cfg):
    """Atlas aeronáutico neutro: juntas dirigidas, accesos, tornillería y rugosidad."""
    yy,xx=np.mgrid[0:1024,0:1024].astype(np.float32)
    x,y=xx/1024*10-5,yy/1024*10-5
    rng=np.random.default_rng(sum(map(ord,cfg['archivo'])))
    grano=rng.normal(0,.0025,(1024,1024)).astype(np.float32)
    juntas=np.zeros_like(x);remaches=np.zeros_like(x)
    def linea(ax,ay,bx,by,g=.010):
        dx,dy=bx-ax,by-ay;t=np.clip(((x-ax)*dx+(y-ay)*dy)/max(1e-8,dx*dx+dy*dy),0,1)
        d=np.hypot(x-ax-t*dx,y-ay-t*dy)
        np.maximum(juntas,np.clip(1-d/g,0,1),out=juntas)
    for lado in (-1,1):
        for k in range(7):
            cy=1.1-k*.58;cx=lado*(.28+.10*math.sin(k))
            linea(cx,cy,cx+lado*.29,cy-.10)
            linea(cx+lado*.29,cy-.10,cx+lado*.26,cy-.37)
            linea(cx+lado*.26,cy-.37,cx,cy-.32)
            for px,py in ((cx+lado*.04,cy-.05),(cx+lado*.24,cy-.14)):
                remaches=np.maximum(remaches,np.clip(1-np.hypot(x-px,y-py)/.014,0,1))
        for cy in (2.8,1.65,.55,-.55,-1.6,-2.8):
            linea(0,cy,lado*.7,cy-.13)
        linea(lado*.17,2.1,lado*.54,.85)
        linea(lado*.54,.85,lado*.55,-2.1)
        # Paneles alares alineados con los bordes de ataque de cada diseño.
        secciones=AERODINAMICA[cfg['forma']]['ala']
        for (ax,le,te),(bx,bl,bt) in zip(secciones,secciones[1:]):
            linea(lado*ax,le-.15,lado*bx,bl-.15)
            linea(lado*ax,te+.26,lado*bx,bt+.26)
        for px in np.arange(.9,secciones[-1][0],.55):
            le,te=interpolar_ala(secciones,float(px))
            linea(lado*px,le-.22,lado*px,te+.34)
    tono=.84+grano-.23*juntas-.10*remaches+.018*np.sin(x*1.3+y*.8)
    color=imagen(cfg['archivo']+'_Pintura',np.repeat(tono[:,:,None],3,axis=2),True)
    orm=np.ones((512,512,3),np.float32)
    orm[:,:,1]=(.42+grano*3+juntas*.16+remaches*.08)[::2,::2];orm[:,:,2]=.29
    superficie=imagen(cfg['archivo']+'_MetalRough',orm)
    gy,gx=np.gradient(juntas*.10+remaches*.035)
    normal=np.dstack((-gx*6,-gy*6,np.ones_like(gx)))[::2,::2]
    normal/=np.linalg.norm(normal,axis=2)[:,:,None]
    return color,superficie,imagen(cfg['archivo']+'_Normal',normal*.5+.5)


def materiales(cfg):
    mats={
        'casco':material('Casco_Pintura',(.84,.84,.84),.27,.43),
        'panel':material('Panel_Grafito',(.032,.048,.067),.38,.46),
        'metal':material('Metal_Titanio',(.27,.30,.34),.82,.28),
        'oscuro':material('Panel_Cavidad',(.008,.014,.023),.05,.85),
        'cabina':material('Canopy_Optico',(.05,.20,.29),.52,.09),
        'trim':material('Trim_Pintura',(.93,.93,.93),.28,.32),
        'luz':material('Emision_Motor',(.14,.62,.92),.05,.28,2.0),
        'linea':material('Luz_Circuito',(.11,.57,.74),.1,.25,1.25),
        'blanco':material('Panel_Ceramica',(.75,.80,.85),.15,.42),
    }
    mats['cabina'].node_tree.nodes['Principled BSDF'].inputs['Coat Weight'].default_value=.9
    color,orm,normal=mapas_pbr(cfg)
    m=mats['casco'];n=m.node_tree.nodes;l=m.node_tree.links;p=n['Principled BSDF']
    tex=n.new('ShaderNodeTexImage');tex.image=color;l.new(tex.outputs['Color'],p.inputs['Base Color'])
    tex=n.new('ShaderNodeTexImage');tex.image=orm
    sep=n.new('ShaderNodeSeparateColor');l.new(tex.outputs['Color'],sep.inputs['Color'])
    l.new(sep.outputs['Green'],p.inputs['Roughness']);l.new(sep.outputs['Blue'],p.inputs['Metallic'])
    tex=n.new('ShaderNodeTexImage');tex.image=normal
    bump=n.new('ShaderNodeNormalMap');bump.inputs['Strength'].default_value=.5
    l.new(tex.outputs['Color'],bump.inputs['Color']);l.new(bump.outputs['Normal'],p.inputs['Normal'])
    return mats


def malla(nombre, vertices, caras, mat, suave=False):
    geo=bpy.data.meshes.new(nombre);geo.from_pydata(vertices,[],caras);geo.update()
    bm=bmesh.new();bm.from_mesh(geo);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(geo);bm.free()
    obj=bpy.data.objects.new(nombre,geo);bpy.context.collection.objects.link(obj);obj.data.materials.append(mat)
    # Atlas planar coherente en casco y superficies; no costuras aleatorias entre piezas.
    uv=geo.uv_layers.new(name='UVMap')
    for poly in geo.polygons:
        poly.use_smooth=suave
        for li in poly.loop_indices:
            co=geo.vertices[geo.loops[li].vertex_index].co
            uv.data[li].uv=((co.x+5)/10,(co.y+5)/10)
    return obj


def loft(nombre, estaciones, mat, centro_x=0, lados=40, suave=True, plano=.0, cerrado=True):
    vertices=[];caras=[]
    for y,w,h,z in estaciones:
        for j in range(lados):
            a=j/lados*math.tau
            xx=math.cos(a);zz=math.sin(a)
            # El lomo y los chines de furtivos se aplanan sin volver el casco octogonal.
            superior=math.copysign(abs(zz)**(1+plano),zz)
            vertices.append((centro_x+xx*w,y,z+superior*h))
    for i in range(len(estaciones)-1):
        for j in range(lados):
            a=i*lados+j;b=i*lados+(j+1)%lados;caras.append((a,b,b+lados,a+lados))
    if cerrado:caras += [tuple(reversed(range(lados))),tuple(range((len(estaciones)-1)*lados,len(vertices)))]
    return malla(nombre,vertices,caras,mat,suave)


def superficie(nombre, secciones, mat, lado=1, grosor=.06, altura=0):
    """Ala cerrada con perfil lenticular; secciones (x, borde ataque, salida)."""
    vertices=[];caras=[];pasos=12
    for inferior in (False,True):
        for x,le,te in secciones:
            for j in range(pasos+1):
                t=j/pasos
                esp=math.sin(math.pi*t)**.7*grosor*(1-.55*x/max(.1,secciones[-1][0]))
                vertices.append((lado*x,le*(1-t)+te*t,altura+(-esp*.65 if inferior else esp)))
    capa=len(secciones)*(pasos+1)
    for inferior in (False,True):
        off=capa if inferior else 0
        for i in range(len(secciones)-1):
            for j in range(pasos):
                a=off+i*(pasos+1)+j;b=a+pasos+1
                caras.append((a,a+1,b+1,b) if (lado>0)!=inferior else (a,b,b+1,a+1))
    borde=list(range(pasos+1))+[i*(pasos+1)+pasos for i in range(1,len(secciones))]+list(range(capa-2,capa-pasos-2,-1))+[i*(pasos+1) for i in range(len(secciones)-2,0,-1)]
    for a,b in zip(borde,borde[1:]+borde[:1]):caras.append((a,b,b+capa,a+capa))
    return malla(nombre,vertices,caras,mat,True)


def poligono_solido(nombre,puntos,mat,esp=.025):
    n=len(puntos);vertices=[(x-esp,y,z) for x,y,z in puntos]+[(x+esp,y,z) for x,y,z in puntos]
    caras=[tuple(reversed(range(n))),tuple(range(n,n*2))]
    for i in range(n):j=(i+1)%n;caras.append((i,j,j+n,i+n))
    return malla(nombre,vertices,caras,mat)


def tubo(nombre,puntos,radio,mat):
    curva=bpy.data.curves.new(nombre,'CURVE');curva.dimensions='3D';curva.resolution_u=1;curva.bevel_depth=radio;curva.bevel_resolution=1
    s=curva.splines.new('POLY');s.points.add(len(puntos)-1)
    for punto,co in zip(s.points,puntos):punto.co=(*co,1)
    obj=bpy.data.objects.new(nombre,curva);bpy.context.collection.objects.link(obj);obj.data.materials.append(mat)
    return obj


def placa(nombre,puntos,mat,grosor=.10):
    """Volumen poligonal cerrado; chaflán real y normales planas ponderadas."""
    n=len(puntos);vs=[(x,y,z+dz) for dz in (-grosor/2,grosor/2) for x,y,z in puntos]
    fs=[tuple(reversed(range(n))),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    o=malla(nombre,vs,fs,mat)
    bevel=o.modifiers.new('Chaflan_mecanizado','BEVEL');bevel.width=min(.035,grosor*.23);bevel.segments=2
    normals=o.modifiers.new('Normales_ponderadas','WEIGHTED_NORMAL');normals.keep_sharp=True;normals.weight=40
    return o


def cabina(m,x=0,y=1.5,z=.27,largo=1.55,ancho=.25,facetas=False):
    estaciones=[]
    for i in range(17):
        t=i/16;f=math.sin(math.pi*t)**.7
        estaciones.append((y+largo*(.5-t),max(.008,ancho*f),max(.008,.29*f),z+.06*f))
    loft('Canopy_Cupula',estaciones,m['cabina'],x,8 if facetas else 24,not facetas)
    for lado in (-1,1):
        tubo('Panel_Marco_Cabina',[(x+lado*ancho*math.sin(math.pi*i/16)**.7,y+largo*(.5-i/16),z) for i in range(17)],.024,m['metal'])
    y1=y-largo*.22;f=math.sin(math.pi*.72)**.7
    tubo('Panel_Arco_Cabina',[(x+ancho*f*math.cos(a),y1,z+.06*f+.29*f*math.sin(a)) for a in np.linspace(0,math.pi,13)],.016,m['metal'])


def motor(m,x=0,y=-3.4,z=0,r=.28):
    """Tobera abierta: blindaje facetado, pétalos y núcleo de plasma hundido."""
    loft('Metal_Tobera',[(y+.42,r*1.08,r*.92,z),(y+.12,r,r*.9,z),(y-.15,r*.87,r*.78,z)],m['metal'],x,24,cerrado=False)
    loft('Panel_Garganta',[(y-.16,r*.82,r*.73,z),(y+.08,r*.45,r*.40,z)],m['oscuro'],x,24,cerrado=False)
    loft('Emision_Motor',[(y+.04,r*.38,r*.34,z),(y+.045,.005,.005,z)],m['luz'],x,24)
    for j in range(12):
        a=j/12*math.tau
        tubo('Panel_Petalo',[(x+math.cos(a)*r*k,yy,z+math.sin(a)*r*k*.9) for yy,k in ((y+.38,1.05),(y+.1,.99),(y-.15,.87))],.014,m['oscuro'])


def branquias(m,x,y,z,cantidad=6,ancho=.25):
    for i in range(cantidad):
        placa('Panel_Radiador',[(x-ancho,y-i*.12,z),(x+ancho,y-i*.12-.04,z),(x+ancho,y-i*.12-.085,z),(x-ancho,y-i*.12-.055,z)],m['oscuro'],.025)


def deriva(m,x,y,z=.12,altura=.95,cant=.4):
    poligono_solido('Trim_Deriva',[(x,y,z),(x,y-1.2,z),(x+cant,y-.86,z+altura),(x+cant,y-.38,z+altura)],m['trim'],.055)


# Secciones alares (semienvergadura, ataque, salida), independientes del color.
# La diversidad procede de configuraciones aeronáuticas, no de figuras espaciales.
AERODINAMICA={
 'condor':dict(ala=[(.42,1.15,-1.65),(1.3,.72,-1.85),(3.25,-.85,-2.30)],ancho=.67,motores=2,sep=.48,cola=2,canard=True,estabilizador=True,altura=.34),
 'prisma':dict(ala=[(.38,1.4,-2.35),(1.15,.86,-2.35),(2.50,-1.45,-2.43)],ancho=.65,motores=1,cola=2,estabilizador=False,altura=.36),
 'espectro':dict(ala=[(.48,1.6,-1.95),(1.35,.35,-2.18),(3.05,-1.70,-2.76)],ancho=.72,motores=2,sep=.54,cola=2,vector=True,estabilizador=True,altura=.30),
 'eclipse':dict(ala=[(.45,2.55,-3.0),(1.35,1.94,-2.65),(2.50,.70,-3.28),(4.25,-1.90,-2.96)],ancho=1.02,motores=2,sep=.85,cola=0,estabilizador=False,altura=.29,volante=True),
 'saeta':dict(ala=[(.32,-.4,-2.05),(1.3,.26,-1.75),(2.95,2.00,.9)],ancho=.48,motores=2,sep=.35,cola=2,canard=True,estabilizador=True,altura=.29),
 'ofidio':dict(ala=[(.30,1.1,-2.50),(1.18,.72,-2.53),(1.55,-.5,-2.45),(2.35,-1.95,-2.56)],ancho=.45,motores=1,cola=1,canard=False,estabilizador=False,altura=.30),
 'bastion':dict(ala=[(.55,1.05,-1.75),(1.7,.75,-1.62),(3.35,.14,-1.12)],ancho=.80,motores=2,sep=.59,cola=2,estabilizador=True,altura=.39,pesado=True),
 'serafin':dict(ala=[(.4,1.15,-2.50),(1.48,.35,-2.55),(3.22,-1.10,-2.0)],ancho=.56,motores=2,sep=.42,cola=2,canard=True,estabilizador=False,altura=.32),
 'martillo':dict(ala=[(.48,.2,-1.55),(1.6,.42,-1.65),(3.8,-.68,-1.28)],ancho=.69,motores=2,sep=.65,cola=2,estabilizador=True,altura=.34,variable=True),
 'aguijon':dict(ala=[(.28,.25,-2.3),(1.05,-.3,-2.5),(1.92,-1.8,-2.75)],ancho=.40,motores=1,cola=1,estabilizador=True,altura=.28,largo=8.5),
 'manta':dict(ala=[(.45,2.2,-2.9),(1.05,1.9,-2.85),(1.9,.82,-2.65),(3.1,-.72,-2.6),(4.10,-2.2,-2.95)],ancho=.92,motores=2,sep=.82,cola=0,estabilizador=False,altura=.34,volante=True,puntas=-.13),
 'quimera':dict(ala=[(.40,.72,-1.9),(1.3,.32,-2.08),(2.83,-1.16,-1.86)],ancho=.59,motores=2,sep=.44,cola=1,canard=True,estabilizador=True,altura=.31),
 'tempestad':dict(ala=[(.36,1.4,-2.42),(1.0,.88,-2.5),(1.55,-.1,-2.48),(2.15,-1.45,-2.56),(2.80,-2.15,-2.60)],ancho=.64,motores=2,sep=.60,cola=1,canard=True,estabilizador=False,altura=.31,ojiva=True),
 'libelula':dict(ala=[(.28,.18,-1.68),(1.05,-.32,-1.68),(2.30,-.50,-1.20)],ancho=.41,motores=1,cola=1,canard=True,estabilizador=False,altura=.29,ligero=True),
 'nemesis':dict(ala=[(.44,1.62,-1.45),(1.4,.44,-1.85),(3.30,-.72,-1.95)],ancho=.73,motores=2,sep=.73,cola=2,estabilizador=True,altura=.28,chines=True),
 'leviatan':dict(ala=[(.5,.5,-1.9),(1.45,.03,-2.10),(2.40,-1.45,-2.5),(3.15,-1.80,-2.65)],ancho=.66,motores=2,sep=.50,cola=2,estabilizador=True,altura=.33,largo=8.6,puntas=.24,pesado=True),
}


def interpolar_ala(secciones,x):
    for (ax,al,at),(bx,bl,bt) in zip(secciones,secciones[1:]):
        if x<=bx:
            t=max(0,min(1,(x-ax)/(bx-ax)))
            return al+(bl-al)*t,at+(bt-at)*t
    return secciones[-1][1:]


def fuselaje_integrado(m,c):
    ancho=c['ancho'];alto=c['altura'];largo=c.get('largo',8.1)
    # Chines y lomo de motores unidos en una superficie continua de 31 secciones.
    nodos=[(.5,.008,.01,-.035),(.44,.15,.31,-.035),(.36,.36,.58,-.01),(.25,.55,.82,.01),(.12,.84,1,.015),(-.03,1.0,.96,0),(-.18,1.04,.90,-.01),(-.32,.91,.80,-.015),(-.43,.76,.65,-.015),(-.49,.60,.57,-.01)]
    estaciones=[]
    for i in range(len(nodos)-1):
        for j in range(4):
            t=j/4;p0,p1,p2,p3=nodos[max(0,i-1)],nodos[i],nodos[i+1],nodos[min(len(nodos)-1,i+2)]
            valores=[(p1[0]*(1-t)+p2[0]*t)*largo]
            for k in (1,2,3):
                val=.5*(2*p1[k]+(-p0[k]+p2[k])*t+(2*p0[k]-5*p1[k]+4*p2[k]-p3[k])*t*t+(-p0[k]+3*p1[k]-3*p2[k]+p3[k])*t*t*t)
                valores.append(val)
            estaciones.append((valores[0],max(.005,valores[1]*ancho),max(.005,valores[2]*alto),valores[3]))
    estaciones.append((nodos[-1][0]*largo,nodos[-1][1]*ancho,nodos[-1][2]*alto,nodos[-1][3]))
    obj=loft('Casco_Fuselaje_Continuo',estaciones,m['casco'],lados=40,plano=.5)
    # Radomo es región de material del mismo casco, nunca una segunda malla encima.
    obj.data.materials.append(m['panel'])
    for f in obj.data.polygons:
        cy=sum(obj.data.vertices[v].co.y for v in f.vertices)/len(f.vertices)
        if cy>largo*.425:f.material_index=1
    return largo


def ala_control(m,c,lado):
    sec=c['ala'];span=sec[-1][0]
    principal=[(x,le,te+min(.28,(le-te)*.18)) for x,le,te in sec]
    ala=superficie('Casco_Ala_Perfilada',principal,m['casco'],lado,.11 if not c.get('volante') else .16)
    # Bandas de identificación pertenecen a la misma superficie; sin solapamientos.
    ala.data.materials.append(m['trim']);ala.data.materials.append(m['panel'])
    for f in ala.data.polygons:
        centro=sum((ala.data.vertices[v].co for v in f.vertices),Vector())/len(f.vertices)
        t=abs(centro.x)/span
        if .70<t<.82:f.material_index=1
        if .43<t<.47:f.material_index=2
    trasera=[(x,te+min(.28,(le-te)*.18)-.035,te) for x,le,te in sec]
    superficie('Panel_Elevon_Separado',trasera,m['panel'],lado,.028)
    # Mecánica vista sólo en articulaciones, nunca como un ala hecha de bloques.
    for frac in (.55,.86):
        x=span*frac;le,te=interpolar_ala(sec,x)
        tubo('Metal_Bisagra',[(lado*(x-.055),te+.14,.045),(lado*(x+.055),te+.14,.045)],.024,m['metal'])
    if c.get('puntas'):
        x,le,te=sec[-1]
        placa('Trim_Punta_Plegada',[(lado*(x-.25),le,.01),(lado*(x+.12),le-.18,c['puntas']),(lado*(x+.02),te+.04,c['puntas']),(lado*(x-.30),te,.01)],m['trim'],.045)
    # Dos trazos de escuadrón originales en cada ala; no logotipos de fabricantes.
    x=span*.55;le,te=interpolar_ala(sec,x);cy=(le+te)*.5
    for dy in (0,-.14):
        placa('Panel_Marca_Escuadron',[(lado*(x-.17),cy+.08+dy,.12),(lado*(x+.17),cy-.03+dy,.12),(lado*(x+.17),cy-.08+dy,.12),(lado*(x-.17),cy+.03+dy,.12)],m['blanco'],.010)


def admision(m,x,y,z,w=.28,h=.22):
    borde=[(-.85,1),(.72,1),(1,.58),(.84,-1),(-.62,-1),(-1,-.46)]
    vs=[]
    for avance,escala in ((.035,1),(.036,.82),(-.55,.65)):
        vs.extend((x+u*w*escala,y+avance,z+v*h*escala) for u,v in borde)
    n=len(borde)
    malla('Casco_Labio_Admision',vs,[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)],m['casco'])
    malla('Panel_Interior_Admision',vs,[(i+n,(i+1)%n+n,(i+1)%n+2*n,i+2*n) for i in range(n)]+[tuple(range(2*n,3*n))],m['oscuro'])
    for i in range(3):
        tubo('Metal_Separador_Admision',[(x-w*.43+i*w*.43,y-.44,z-h*.55),(x-w*.43+i*w*.43,y-.44,z+h*.55)],.013,m['metal'])


def motor_vectorial(m,x,y,r=.29):
    # Geometría rectangular en bancos, cámara interior y placas de deflexión.
    for s in (-1,1):
        placa('Metal_Tobera_Vectorial',[(x-r,y+.35,s*r*.65),(x+r,y+.35,s*r*.65),(x+r*.85,y-.30,s*r*.42),(x-r*.85,y-.30,s*r*.42)],m['metal'],.04)
    placa('Panel_Tobera_Interior',[(x-r*.8,y+.13,-r*.38),(x+r*.8,y+.13,-r*.38),(x+r*.8,y+.13,r*.38),(x-r*.8,y+.13,r*.38)],m['oscuro'],.02)
    for a in np.linspace(-.75,.75,6):
        tubo('Metal_Petalo_Vectorial',[(x+r*a,y+.3,r*.69),(x+r*a*.85,y-.28,r*.44)],.014,m['oscuro'])
    loft('Emision_Motor',[(y+.10,r*.6,r*.24,0),(y+.09,.006,.006,0)],m['luz'],x,20)


def construir_caza_moderno(m,cfg):
    c=AERODINAMICA[cfg['forma']];largo=fuselaje_integrado(m,c);w=c['ancho'];h=c['altura']
    # Centro sustentador discreto unido visualmente a los hombros del fuselaje.
    if c.get('volante') or c.get('chines') or cfg['forma']=='espectro':
        for lado in (-1,1):
            superficie('Casco_Chine_Integrado',[(w*.38,2.3,-2.55),(w*1.55,.60,-2.88)],m['casco'],lado,.075,-.08)
    cy=1.7 if not c.get('volante') else 1.85
    cabina(m,y=cy,z=h*.91,largo=1.65 if c.get('pesado') else 1.48,ancho=.265 if c.get('pesado') else .235,facetas=False)
    for lado in (-1,1):
        ala_control(m,c,lado)
        if c.get('canard'):
            largo_canard=1.48 if c.get('ligero') else 1.27
            superficie('Casco_Canard',[(w*.5,2.08,1.48),(largo_canard,1.52,1.17)],m['casco'],lado,.048,.02)
        if c.get('estabilizador'):
            span=1.75 if c.get('pesado') else 1.48
            superficie('Casco_Estabilizador',[(w*.48,-2.6,-3.8),(span,-3.08,-3.97)],m['casco'],lado,.045,.04)
        # Admisiones ventrolaterales hundidas, con caras interiores y separadores.
        if not c.get('volante'):
            admision(m,lado*w*.93,.98,-.14,.25 if c['motores']==2 else .22,.21)
        else:admision(m,lado*.8,-.3,.26,.31,.10)
        # Carenado de raíz del ala y sensores laterales del morro.
        tubo('Panel_Sensor_Lateral',[(lado*.17,2.65,.15),(lado*.28,2.29,.21)],.018,m['panel'])
        if c.get('variable'):
            loft('Metal_Pivote_Alar',[(.6,.23,.07,.12),(.55,.23,.07,.12)],m['metal'],lado*1.22,24)
        if c.get('pesado'):
            # Pilones cortos de misiles integrados bajo el ala: escala de caza.
            x=lado*1.60
            loft('Metal_Pilon',[(.0,.055,.10,-.14),(-1.15,.055,.10,-.14)],m['metal'],x,12)
            loft('Panel_Misil',[(.25,.01,.01,-.28),(.10,.085,.085,-.28),(-1.25,.085,.085,-.28),(-1.45,.06,.06,-.28)],m['panel'],x,16)
    motores=[0] if c['motores']==1 else [-c['sep'],c['sep']]
    for x in motores:
        r=.34 if c['motores']==1 else .25
        # Carcasa posterior de motor: no duplica la superficie superior del morro.
        loft('Casco_Carena_Motor',[(-1.4,r*.82,.17,-.08),(-2.3,r,.24,-.04),(-3.5,r*.97,.23,0)],m['casco'],x,28)
        if c.get('vector'):motor_vectorial(m,x,-3.62,r)
        else:motor(m,x,-largo*.46,r=r)
    if c['cola']:
        for lado in ([0] if c['cola']==1 else [-1,1]):
            x=0 if lado==0 else lado*(c.get('sep',.38)+.12)
            alt=1.02 if lado==0 else .76;cant=0 if lado==0 else lado*.40
            deriva(m,x,-2.0,h*.55,alt,cant)
    for lado in (-1,1):
        branquias(m,lado*w*.42,-.10,h+.018,6,.13)
        tubo('Luz_Identificacion',[(lado*w*.75,-1.2,h*.70),(lado*w*.65,-2.0,h*.68)],.016,m['linea'])
    poligono_solido('Panel_Antena_Dorsal',[(0,-.65,h),(0,-1.0,h),(0,-.89,h+.23)],m['panel'],.018)
    # Escotilla de bodega ventral con volumen bajo; evita armas de tamaño de nave.
    placa('Panel_Bodega_Ventral',[(-.23,-.2,-h-.018),(.23,-.2,-h-.018),(.23,-1.8,-h-.018),(-.23,-1.8,-h-.018)],m['panel'],.018)


def fusionar_por_material():
    # Convertir curvas y agrupar por material: una llamada por acabado.
    bpy.context.view_layer.objects.active=next(o for o in bpy.context.scene.objects if o.type=='MESH')
    bpy.ops.object.select_all(action='SELECT');bpy.ops.object.convert(target='MESH')
    # Separar las regiones pintadas de una misma superficie antes de agrupar.
    for o in list(bpy.context.scene.objects):
        if o.type!='MESH' or len(o.data.materials)<=1:continue
        bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
        bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.separate(type='MATERIAL');bpy.ops.object.mode_set(mode='OBJECT')
    for o in list(bpy.context.scene.objects):
        if o.type=='MESH' and o.data.polygons and len(o.data.materials)>1:
            mat=o.data.materials[o.data.polygons[0].material_index]
            o.data.materials.clear();o.data.materials.append(mat)
            for f in o.data.polygons:f.material_index=0
    grupos={}
    for o in list(bpy.context.scene.objects):
        if o.type=='MESH':grupos.setdefault(o.data.materials[0].name,[]).append(o)
    for nombre,objetos in grupos.items():
        bpy.ops.object.select_all(action='DESELECT')
        for o in objetos:o.select_set(True)
        bpy.context.view_layer.objects.active=objetos[0]
        bpy.ops.object.join();bpy.context.object.name='propulsor' if nombre=='Emision_Motor' else nombre


def construir(identificador,exportar=True):
    cfg=CAZAS[identificador];limpiar();mats=materiales(cfg)
    construir_caza_moderno(mats,cfg)
    # Aplicar chaflanes antes de agrupar, conservando materiales y ejes.
    for o in list(bpy.context.scene.objects):
        if o.type=='MESH' and o.modifiers:
            bpy.context.view_layer.objects.active=o
            for mod in list(o.modifiers):bpy.ops.object.modifier_apply(modifier=mod.name)
    fusionar_por_material()
    if exportar:
        os.makedirs(SALIDA,exist_ok=True)
        destino=os.path.join(SALIDA,cfg['archivo']+'.glb')
        bpy.ops.export_scene.gltf(filepath=destino,export_format='GLB',export_apply=True,export_materials='EXPORT',export_extras=True)
        print('NAVE_EXPORTADA',identificador,os.path.getsize(destino),flush=True)
    return cfg


def pintar_estudio(objetos,cfg):
    """Mismo principio que el juego: pintura amplia, paneles y cristal intactos."""
    # Los colores artísticos están en sRGB; el BSDF recibe luz en espacio lineal.
    color=tuple(c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4 for c in cfg['color'])
    vistos=set()
    for o in objetos:
        if o.type!='MESH':continue
        for slot in o.material_slots:
            m=slot.material
            if not m or m in vistos or not m.use_nodes:continue
            vistos.add(m);p=m.node_tree.nodes.get('Principled BSDF')
            if not p:continue
            if m.name.startswith('Casco_'):
                entrada=p.inputs['Base Color']
                if entrada.is_linked:
                    origen=entrada.links[0].from_socket;m.node_tree.links.remove(entrada.links[0])
                    mezcla=m.node_tree.nodes.new('ShaderNodeMixRGB');mezcla.blend_type='MULTIPLY';mezcla.inputs[0].default_value=1
                    mezcla.inputs[2].default_value=(*color,1)
                    m.node_tree.links.new(origen,mezcla.inputs[1]);m.node_tree.links.new(mezcla.outputs[0],entrada)
                else:entrada.default_value=(*color,1)
            elif m.name.startswith('Trim_'):
                p.inputs['Base Color'].default_value=(*tuple(min(1,c*1.25+.08) for c in color),1)


def retrato(identificador,directorio,muestras=48,formato='PNG'):
    cfg=CAZAS[identificador];pintar_estudio(list(bpy.context.scene.objects),cfg);escena=bpy.context.scene
    escena.render.engine='CYCLES';escena.cycles.device='CPU';escena.cycles.samples=muestras
    escena.cycles.use_denoising=bool(getattr(bpy.app.build_options,'openimagedenoise',False))
    escena.render.threads_mode='FIXED';escena.render.threads=4
    escena.render.resolution_x=960;escena.render.resolution_y=640;escena.render.resolution_percentage=100
    escena.render.film_transparent=True;escena.render.image_settings.file_format=formato;escena.render.image_settings.color_mode='RGBA'
    escena.render.image_settings.quality=94
    escena.view_settings.view_transform='AgX'
    mundo=bpy.data.worlds.new('Estudio_Original');mundo.use_nodes=True
    mundo.node_tree.nodes['Background'].inputs['Color'].default_value=(.23,.28,.34,1)
    mundo.node_tree.nodes['Background'].inputs['Strength'].default_value=.4;escena.world=mundo
    for nombre,pos,energia,color,tam in [
        ('Caja_Principal',(1,5,8),1500,(.90,.95,1),7),
        ('Caja_Cobre',(-6,0,4),1100,(1,.79,.60),5),
        ('Caja_Contorno',(2,-6,5),1700,(.58,.79,1),5)]:
        l=bpy.data.lights.new(nombre,'AREA');l.energy=energia;l.color=color;l.shape='DISK';l.size=tam
        o=bpy.data.objects.new(nombre,l);escena.collection.objects.link(o);o.location=pos;o.rotation_euler=(-o.location).to_track_quat('-Z','Y').to_euler()
    cam=bpy.data.cameras.new('Camara_Retrato');o=bpy.data.objects.new('Camara_Retrato',cam);escena.collection.objects.link(o)
    o.location=(8.9,10.8,9.2);o.rotation_euler=(Vector((0,0,.05))-o.location).to_track_quat('-Z','Y').to_euler()
    cam.type='ORTHO';cam.ortho_scale=11.8;escena.camera=o
    os.makedirs(directorio,exist_ok=True);escena.render.filepath=os.path.join(directorio,identificador+'.'+formato.lower())
    bpy.ops.render.render(write_still=True);print('RETRATO_EXPORTADO',identificador,flush=True)


def cargar(identificador):
    limpiar()
    bpy.ops.import_scene.gltf(filepath=os.path.join(SALIDA,CAZAS[identificador]['archivo']+'.glb'))


def exportar_showcase(destino,muestras=64):
    """Lámina de las tres identidades, importando exclusivamente los GLB del juego."""
    limpiar();escena=bpy.context.scene
    suelo=material('Estudio_Obsidiana',(.007,.014,.024),.05,.85)
    marco=material('Estudio_Panel',(.014,.025,.038),.10,.65)
    tinta=material('Estudio_Texto',(.70,.79,.82),0,.6,1)
    oro=material('Estudio_Oro',(.74,.52,.24),.2,.5,1)
    rojo=material('Estudio_Carmesi',(.75,.14,.18),.1,.5,1)
    def texto(contenido,x,y,tamano,mat):
        c=bpy.data.curves.new('Rotulo','FONT');c.body=contenido;c.size=tamano;c.space_character=1.05
        o=bpy.data.objects.new(contenido,c);escena.collection.objects.link(o);o.location=(x,y,.03);o.data.materials.append(mat)
    def plano(nombre,x,y,w,h,mat,z=-1.65):
        return malla(nombre,[(x-w/2,y-h/2,z),(x+w/2,y-h/2,z),(x+w/2,y+h/2,z),(x-w/2,y+h/2,z)],[(0,1,2,3)],mat)
    def colocar(archivo,x,y,escala,cfg=None):
        antes=set(escena.objects);bpy.ops.import_scene.gltf(filepath=os.path.join(SALIDA,archivo+'.glb'))
        nuevos=[o for o in escena.objects if o not in antes]
        if cfg:pintar_estudio(nuevos,cfg)
        pivote=bpy.data.objects.new('Soporte_'+archivo,None);escena.collection.objects.link(pivote)
        for o in nuevos:
            if o.parent is None:o.parent=pivote
        pivote.location=(x,y,.1);pivote.rotation_euler=(.12,-.10,math.radians(-18));pivote.scale=(escala,)*3
    plano('Fondo',0,0,90,110,suelo,-2.2)
    texto('CÓNDOR TÁCTICO',-31,42,1.50,tinta)
    texto('CAZAS DEL JUGADOR  /  16 DISEÑOS AERONÁUTICOS ORIGINALES',-31,39.8,.60,oro)
    for i,(identificador,cfg) in enumerate(CAZAS.items()):
        x=(i%4-1.5)*16;y=32-(i//4)*11.3
        plano('Tarjeta_Caza',x,y-.6,15.4,10.7,marco)
        colocar(cfg['archivo'],x,y,.88,cfg)
        texto(cfg['nombre'],x-6.8,y-4.9,.58,tinta)
        texto(f'{i+1:02d}',x-6.8,y+3.9,.36,oro)
    texto('FACCIÓN OBSIDIANA  /  DRONES DE COMBATE',-31,-10.2,.60,rojo)
    for archivo,nombre,x in [('Enemigo_Ligero','Centinela',-24),('Enemigo_Ataque','Verdugo',-3),('Enemigo_Pesado','Ariete',19)]:
        plano('Tarjeta_Dron',x,-17.8,20.4,11.2,marco);colocar(archivo,x,-17.5,.82)
        texto(nombre,x-9.2,-22.1,.58,tinta)
    texto('CAPITALES ENEMIGOS  /  TRES ARQUITECTURAS DE JEFE',-31,-25.6,.60,rojo)
    for archivo,nombre,x,escala in [('Jefe_Interceptor','Interceptor capital',-24,.62),('Valkiria_Boss','Fortaleza aérea',-3,.56),('Jefe_Orbital','Acorazado orbital',19,.53)]:
        plano('Tarjeta_Capital',x,-35.3,20.4,15.5,marco);colocar(archivo,x,-34,.62 if archivo=='Jefe_Interceptor' else escala)
        texto(nombre,x-9.2,-41.5,.56,tinta)
    texto('Modelos del juego  ·  Materiales PBR  ·  Pintura personalizable en la flota del jugador',-31,-45.2,.46,tinta)
    mundo=bpy.data.worlds.new('Estudio');mundo.use_nodes=True
    mundo.node_tree.nodes['Background'].inputs['Color'].default_value=(.10,.14,.20,1);mundo.node_tree.nodes['Background'].inputs['Strength'].default_value=.35;escena.world=mundo
    for pos,energia,color in [((-20,28,32),21000,(1,.88,.72)),((24,0,28),18000,(.65,.82,1)),((0,-30,30),21000,(.8,.9,1))]:
        l=bpy.data.lights.new('Softbox','AREA');l.energy=energia;l.size=30;l.color=color
        o=bpy.data.objects.new('Softbox',l);escena.collection.objects.link(o);o.location=pos;o.rotation_euler=(-o.location).to_track_quat('-Z','Y').to_euler()
    c=bpy.data.cameras.new('Camara_Flota');o=bpy.data.objects.new('Camara_Flota',c);escena.collection.objects.link(o)
    o.location=(0,-8,100);o.rotation_euler=(Vector((0,-1.5,0))-o.location).to_track_quat('-Z','Y').to_euler();c.type='ORTHO';c.ortho_scale=100;escena.camera=o
    escena.render.engine='CYCLES';escena.cycles.samples=muestras;escena.cycles.use_denoising=False;escena.cycles.device='CPU'
    escena.render.threads_mode='FIXED';escena.render.threads=4
    escena.render.resolution_x=2048;escena.render.resolution_y=2560;escena.render.resolution_percentage=100
    escena.render.image_settings.file_format='PNG';escena.render.image_settings.color_mode='RGB';escena.view_settings.view_transform='AgX'
    os.makedirs(os.path.dirname(os.path.abspath(destino)),exist_ok=True);escena.render.filepath=os.path.abspath(destino)
    bpy.ops.render.render(write_still=True);print('FLOTA_EXPORTADA',destino,flush=True)


def main():
    parser=argparse.ArgumentParser();parser.add_argument('ids',nargs='*');parser.add_argument('--retratos');parser.add_argument('--solo-retratos',action='store_true');parser.add_argument('--muestras',type=int,default=64)
    parser.add_argument('--formato',choices=['PNG','WEBP'],default='PNG');parser.add_argument('--showcase');parser.add_argument('--solo-showcase',action='store_true')
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    if not args.solo_showcase:
        for identificador in args.ids or CAZAS:
            if identificador not in CAZAS:raise ValueError('Avión desconocido: '+identificador)
            if args.solo_retratos:cargar(identificador)
            else:construir(identificador)
            if args.retratos:retrato(identificador,args.retratos,args.muestras,args.formato)
    if args.showcase:exportar_showcase(args.showcase,args.muestras)


if __name__=='__main__':main()
