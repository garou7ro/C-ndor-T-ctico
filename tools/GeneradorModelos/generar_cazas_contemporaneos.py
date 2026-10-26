"""Diez interpretaciones originales de cazas actuales para Cóndor Táctico.

Blender 4.3+: --background --python generar_cazas_contemporaneos.py -- [ID ...]
Opciones: --retratos DIR (PNG transparentes), --solo-retratos, --muestras 48.
Las proporciones y las siluetas son reconocibles; no son planos de ingeniería.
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

# Semienvergadura, anchura de fuselaje, motores, posición de motores, ala
# (raíz LE/TE, punta LE/TE), cola, canards y deriva. Longitud visual ~8 unidades.
CAZAS = {
    'NAVE_F22': dict(archivo='F22_Raptor', nombre='F-22 Raptor', span=2.87, ancho=.73, motores=2, separacion=.52, ala=(1.05,-2.08,-.97,-2.36), cola=True, deriva=2, cant=.48, stealth=True, color=(.34,.38,.40)),
    'NAVE_F35': dict(archivo='F35_Lightning_II', nombre='F-35A Lightning II', span=2.73, ancho=.72, motores=1, separacion=0, ala=(.6,-1.8,-.80,-2.16), cola=True, deriva=2, cant=.48, stealth=True, color=(.29,.33,.36)),
    'NAVE_F15EX': dict(archivo='F15EX_Eagle_II', nombre='F-15EX Eagle II', span=2.68, ancho=.60, motores=2, separacion=.55, ala=(.48,-2.20,-.95,-2.37), cola=True, deriva=2, cant=.04, stealth=False, color=(.27,.31,.34)),
    'NAVE_F16V': dict(archivo='F16V_Viper', nombre='F-16V Viper', span=2.65, ancho=.43, motores=1, separacion=0, ala=(.32,-2.05,-1.08,-1.88), cola=True, deriva=1, cant=0, stealth=False, color=(.38,.42,.44)),
    'NAVE_FA18E': dict(archivo='FA18E_Super_Hornet', nombre='F/A-18E Super Hornet', span=2.98, ancho=.59, motores=2, separacion=.43, ala=(.30,-1.86,-1.02,-2.1), cola=True, deriva=2, cant=.36, stealth=False, color=(.43,.46,.47)),
    'NAVE_RAFALE': dict(archivo='Rafale_C', nombre='Dassault Rafale C', span=2.85, ancho=.49, motores=2, separacion=.35, ala=(1.08,-2.72,-1.75,-2.62), cola=False, canard=(1.86,1.28,1.34,1.08,1.36), deriva=1, cant=0, stealth=False, color=(.39,.42,.42)),
    'NAVE_TYPHOON': dict(archivo='Eurofighter_Typhoon', nombre='Eurofighter Typhoon', span=2.74, ancho=.46, motores=2, separacion=.34, ala=(.69,-2.65,-1.84,-2.61), cola=False, canard=(2.25,1.48,1.49,1.37,1.36), deriva=1, cant=0, stealth=False, color=(.43,.45,.46)),
    'NAVE_GRIPEN_E': dict(archivo='Gripen_E', nombre='Saab Gripen E', span=2.27, ancho=.43, motores=1, separacion=0, ala=(.51,-2.37,-1.62,-2.33), cola=False, canard=(1.86,1.26,1.41,1.17,1.27), deriva=1, cant=0, stealth=False, color=(.31,.36,.36)),
    'NAVE_SU57': dict(archivo='Su57_Felon', nombre='Sukhoi Su-57', span=2.81, ancho=.69, motores=2, separacion=.74, ala=(1.02,-2.0,-.92,-2.29), cola=True, deriva=2, cant=.49, stealth=True, color=(.30,.38,.43)),
    'NAVE_J20': dict(archivo='J20_Mighty_Dragon', nombre='Chengdu J-20', span=2.63, ancho=.61, motores=2, separacion=.48, ala=(.28,-2.61,-1.81,-2.58), cola=False, canard=(1.77,1.13,1.18,.86,1.38), deriva=2, cant=.52, stealth=True, color=(.32,.36,.37)),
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
    """Atlas de pintura, juntas, suciedad fina y rugosidad; embebido en GLB."""
    h, w = 1024, 1024
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    x, y = xx / w * 8 - 4, yy / h * 9 - 4.5
    rng = np.random.default_rng(sum(ord(c) for c in cfg['archivo']))
    grano = rng.normal(0, .007, (h, w)).astype(np.float32)
    nube = np.sin(x * 1.7 + np.sin(y * 1.1)) * np.cos(y * 1.3 - x * .6)
    variacion = 1 + nube * .055 + grano
    if cfg['archivo'] in ('Su57_Felon', 'F22_Raptor', 'F16V_Viper'):
        # Camuflaje discreto de áreas amplias, no ruido indiscriminado.
        manchas = np.sin(x * 2.3 + y * .9) + np.cos(y * 2 - x * .7)
        variacion += np.where(manchas > .45, .11, -.035)
    base = np.array(cfg['color'], np.float32)[None, None, :] * variacion[:, :, None]
    juntas = np.zeros((h, w), np.float32)

    def trazo(puntos, grosor=.009):
        for (ax, ay), (bx, by) in zip(puntos, puntos[1:]):
            dx, dy = bx-ax, by-ay
            t = np.clip(((x-ax)*dx+(y-ay)*dy) / max(1e-8, dx*dx+dy*dy), 0, 1)
            d = np.hypot(x-ax-t*dx, y-ay-t*dy)
            np.maximum(juntas, np.clip(1-d/grosor, 0, 1), out=juntas)

    # Radomo, puertas de mantenimiento y paneles longitudinales del fuselaje.
    trazo([(-.40,2.55),(0,2.62),(.40,2.55)], .012)
    for s in (-1, 1):
        trazo([(s*.37,1.02),(s*.47,.72),(s*.47,-1.35),(s*.33,-1.70)])
        for k in range(5):
            y0 = .65-k*.53
            trazo([(s*.13,y0),(s*.41,y0-.12)])
        le, te, lt, tt = cfg['ala']
        for t in (.36,.64,.82):
            px = .45+(cfg['span']-.45)*t
            py = le+(lt-le)*t
            atras = te+(tt-te)*t
            trazo([(s*px,py-.1),(s*px,atras+.10)])
        trazo([(s*.80,te+.25),(s*(cfg['span']*.83),tt+.18)])
        trazo([(s*.62,-2.8),(s*1.25,-3.05),(s*1.4,-3.45)], .012)
    # Tornillería contenida: se aprecia en el hangar, no invade la silueta.
    remaches = np.zeros_like(juntas)
    for sy in np.arange(-2.7,1.0,.18):
        for sx in (-.43,.43):
            remaches = np.maximum(remaches, np.clip(1-np.hypot(x-sx,y-sy)/.014,0,1))
    base *= (1-juntas*.32-remaches*.16)[:, :, None]
    desgaste = np.maximum(0, np.gradient(juntas, axis=1))*.1
    base += desgaste[:, :, None]
    color = imagen(cfg['archivo']+'_Pintura', np.clip(base, 0, 1), True)
    rug = np.clip((.60 if cfg['stealth'] else .48) + grano*3 + juntas*.08, .3,.85)
    orm = np.empty((h,w,3),np.float32)
    orm[:,:,0]=1; orm[:,:,1]=rug; orm[:,:,2]=.12 if cfg['stealth'] else .24
    orm=orm.reshape(h//2,2,w//2,2,3).mean(axis=(1,3))
    superficie = imagen(cfg['archivo']+'_MetalRough',orm)
    relieve = juntas*.10 + remaches*.035
    gy,gx=np.gradient(relieve)
    normales=np.dstack((-gx*8,-gy*8,np.ones_like(gx)))
    normales/=np.linalg.norm(normales,axis=2)[:,:,None]
    normales=normales.reshape(h//2,2,w//2,2,3).mean(axis=(1,3))
    normales/=np.linalg.norm(normales,axis=2)[:,:,None]
    normal=imagen(cfg['archivo']+'_Normal',normales*.5+.5)
    return color,superficie,normal


def materiales(cfg):
    mats = {
        'casco':material('Casco_'+cfg['archivo'], cfg['color']),
        'panel':material('Panel_'+cfg['archivo'], tuple(c*.82 for c in cfg['color']),.17,.58),
        'radomo':material('Radomo_'+cfg['archivo'], tuple(c*.76 for c in cfg['color']),.04,.64),
        'metal':material('Metal_Titanio',(.23,.22,.20),.85,.34),
        'oscuro':material('Panel_Cavidad',(.016,.021,.025),.1,.8),
        'cabina':material('Canopy_Optico',(.18,.24,.27),.57,.075),
        'trim':material('Trim_Identificacion',(.36,.57,.60),.35,.4),
        'luz':material('Emision_Motor',(.95,.43,.12),.05,.3,2.2),
        'nav_rojo':material('Luz_Posicion_Roja',(.65,.018,.012),.1,.2,1.3),
        'nav_verde':material('Luz_Posicion_Verde',(.025,.5,.18),.1,.2,1.3),
    }
    p=mats['cabina'].node_tree.nodes['Principled BSDF']
    p.inputs['Coat Weight'].default_value=.9
    p.inputs['Coat Roughness'].default_value=.07
    color,orm,normal=mapas_pbr(cfg)
    m=mats['casco'];n=m.node_tree.nodes;l=m.node_tree.links;p=n['Principled BSDF']
    tex=n.new('ShaderNodeTexImage');tex.image=color;l.new(tex.outputs['Color'],p.inputs['Base Color'])
    tex=n.new('ShaderNodeTexImage');tex.image=orm
    sep=n.new('ShaderNodeSeparateColor');l.new(tex.outputs['Color'],sep.inputs['Color'])
    l.new(sep.outputs['Green'],p.inputs['Roughness']);l.new(sep.outputs['Blue'],p.inputs['Metallic'])
    tex=n.new('ShaderNodeTexImage');tex.image=normal
    bump=n.new('ShaderNodeNormalMap');bump.inputs['Strength'].default_value=.55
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
            uv.data[li].uv=((co.x+4)/8,(co.y+4.5)/9)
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


def cabina(cfg,mats):
    cy=1.74 if cfg['archivo']!='J20_Mighty_Dragon' else 1.87
    longitud=1.68 if cfg['archivo']!='F15EX_Eagle_II' else 2.02
    w=.25 if cfg['archivo']!='F16V_Viper' else .23
    estaciones=[]
    for i in range(21):
        t=i/20;forma=math.sin(math.pi*t)**.7
        estaciones.append((cy+longitud*(.5-t),max(.005,w*forma),max(.005,.24*forma),.27+.13*forma))
    loft('Canopy_Cupula',estaciones,mats['cabina'],lados=32)
    for lado in (-1,1):
        tubo('Marco_Cabina',[(lado*w*math.sin(math.pi*i/20)**.7,cy+longitud*(.5-i/20),.285) for i in range(21)],.015,mats['panel'])
    for t in (.29,.81):
        y=cy+longitud*(.5-t);forma=math.sin(math.pi*t)**.7
        tubo('Arco_Cabina',[(w*forma*math.cos(a),y,.27+.13*forma+.24*forma*math.sin(a)) for a in np.linspace(0,math.pi,17)],.013,mats['panel'])


def tobera(x,cfg,mats):
    r=.26 if cfg['motores']==2 else .39
    # Carcasa abierta, garganta, pétalos de titanio y núcleo pequeño: sin cono opaco gigante.
    estaciones=[(-3.28,r*1.13,r*.9,0),(-3.55,r,r*.9,0),(-3.88,r*.88,r*.8,0)]
    loft('Metal_Tobera',estaciones,mats['metal'],x,32)
    loft('Panel_Garganta',[(-3.885,r*.77,r*.69,0),(-3.89,r*.01,r*.01,0)],mats['oscuro'],x,32)
    for j in range(16):
        a=j/16*math.tau
        tubo('Petalo_Motor',[(x+math.cos(a)*rr,y,math.sin(a)*rr*.88) for y,rr in [(-3.30,r*1.13),(-3.56,r),(-3.88,r*.88)]],.009,mats['oscuro'])
    if cfg['archivo']=='F22_Raptor':
        for s in (-1,1):
            pts=[(x-r,-3.58,s*r*.6),(x+r,-3.58,s*r*.6),(x+r*.9,-3.95,s*r*.48),(x-r*.9,-3.95,s*r*.48)]
            malla('Metal_Tobera_Vectorial',pts,[(0,1,2,3)],mats['metal'])
    loft('propulsor',[(-3.91,r*.29,r*.26,0),(-4.12,.008,.008,0)],mats['luz'],x,24)


def toma_aire(x,y,z,w,h,mats,menton=False):
    # Tomas trapezoidales con labio fino y paredes interiores; volumen hueco real.
    contorno=[(-.8,1),(.72,1),(1,.56),(.89,-.74),(.56,-1),(-.7,-1),(-1,-.58),(-1,.64)]
    vertices=[]
    for avance,escala in ((.07,1),(.071,.83),(-.38,.72)):
        for u,v in contorno:vertices.append((x+u*w*escala,y+avance,z+v*h*escala))
    caras=[]
    for k in range(8):j=(k+1)%8;caras.append((k,j,j+8,k+8))
    malla('Casco_Labio_Toma',vertices,caras,mats['casco'])
    caras=[(k+8,(k+1)%8+8,(k+1)%8+16,k+16) for k in range(8)]+[tuple(range(16,24))]
    return malla('Panel_Conducto_Interior',vertices,caras,mats['oscuro'])


def fusionar_por_material():
    # Convertir curvas y agrupar por material: ~8 draw calls por avión, no una por remache.
    bpy.context.view_layer.objects.active=next(o for o in bpy.context.scene.objects if o.type=='MESH')
    bpy.ops.object.select_all(action='SELECT');bpy.ops.object.convert(target='MESH')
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
    w=cfg['ancho']
    # Longitudinal fino; morro ojival, hombros de cabina, chines y lomo de motores.
    nodos=[(4,.006,.006,-.03),(3.6,w*.20,.11,-.02),(3.1,w*.38,.19,0),(2.5,w*.53,.25,.015),(1.7,w*.75,.29,.015),(.7,w,.31,0),(-.3,w*1.05,.30,0),(-1.4,w*.94,.28,0),(-2.5,w*.78,.26,0),(-3.5,w*.5,.21,0)]
    estaciones=[]
    for i in range(len(nodos)-1):
        for j in range(4):
            t=j/4
            p0,p1,p2,p3=nodos[max(0,i-1)],nodos[i],nodos[i+1],nodos[min(len(nodos)-1,i+2)]
            valores=[p1[0]*(1-t)+p2[0]*t]
            for k in range(1,4):valores.append(.5*(2*p1[k]+(-p0[k]+p2[k])*t+(2*p0[k]-5*p1[k]+4*p2[k]-p3[k])*t*t+(-p0[k]+3*p1[k]-3*p2[k]+p3[k])*t*t*t))
            valores[1]=max(.006,valores[1]);valores[2]=max(.006,valores[2]);estaciones.append(tuple(valores))
    estaciones.append(nodos[-1])
    fuselaje=loft('Casco_Fuselaje',estaciones,mats['casco'],lados=48,plano=.55 if cfg['stealth'] else .08)
    # El radomo es una región del casco continuo. Una segunda malla casi
    # coincidente produce z-fighting en WebGL aunque Cycles la oculte.
    fuselaje.data.materials.append(mats['radomo'])
    for cara in fuselaje.data.polygons:
        y=sum(fuselaje.data.vertices[i].co.y for i in cara.vertices)/len(cara.vertices)
        if y>3.18:cara.material_index=1
    if cfg['stealth'] or cfg['archivo']=='F15EX_Eagle_II':
        factor=1.3 if cfg['archivo']=='Su57_Felon' else 1.0
        loft('Casco_Centro_Sustentador',[(2.25,w*.38,.12,-.08),(1.2,w*.88,.16,-.04),(.25,w*1.45*factor,.18,-.035),(-1.5,w*1.52*factor,.17,-.055),(-3.24,w*.72,.13,-.04)],mats['casco'],lados=32,plano=1.25)
    le,te,lt,tt=cfg['ala'];raiz=w*.65
    for s in (-1,1):
        superficie('Casco_Ala',[(raiz,le,te),(cfg['span']*.55,le+(lt-le)*.42,te+(tt-te)*.45),(cfg['span'],lt,tt)],mats['casco'],s,.09)
        # Superficies de control separadas por paneles de material, no sólo líneas genéricas.
        superficie('Panel_Aleron',[(cfg['span']*.56,te+.23,te+.05),(cfg['span']*.94,tt+.17,tt+.035)],mats['panel'],s,.017,.034)
        superficie('Trim_Ala',[(cfg['span']*.92,lt+.12,lt+.02),(cfg['span']*.99,lt+.025,lt-.045)],mats['trim'],s,.012,.018)
        if cfg['cola']:
            superficie('Casco_Estabilizador',[(w*.45,-2.38,-3.55),(1.62 if cfg['motores']==2 else 1.34,-3.02,-3.76)],mats['casco'],s,.045,.02)
        if cfg.get('canard'):
            cle,cte,ctl,ctt,span=cfg['canard']
            superficie('Casco_Canard',[(w*.67,cle,cte),(span,ctl,ctt)],mats['casco'],s,.043,.11)
        if cfg['archivo'] in ('FA18E_Super_Hornet','Su57_Felon','F16V_Viper'):
            superficie('Casco_LERX',[(w*.35,2.01,-.1),(w*1.57,.65,-.73)],mats['casco'],s,.032,.04)
        # Rieles, bisagras y luces aportan escala sin convertir las alas en franjas de neón.
        if not cfg['stealth']:
            loft('Metal_Riel_Alar',[(lt+.17,.022,.026,.0),(tt-.12,.022,.026,.0)],mats['metal'],s*cfg['span'],12)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12,ring_count=6,radius=.027,location=(s*cfg['span']*.98,lt-.08,.055))
        bpy.context.object.data.materials.append(mats['nav_rojo' if s<0 else 'nav_verde'])
    motores=[0] if cfg['motores']==1 else [-cfg['separacion'],cfg['separacion']]
    for x in motores:
        if cfg['motores']==2:
            r=.31 if cfg['archivo']!='Su57_Felon' else .35
            loft('Casco_Gondola',[(.28,r*.55,.15,-.10),(-.5,r,.28,-.04),(-2,r,.28,-.04),(-3.48,r*.91,.25,0)],mats['casco'],x,32)
        tobera(x,cfg,mats)
    if cfg['archivo']=='F16V_Viper':toma_aire(0,1.35,-.31,.32,.23,mats,True)
    elif cfg['archivo']=='Eurofighter_Typhoon':
        for s in (-1,1):toma_aire(s*.23,1.05,-.25,.22,.21,mats,True)
    else:
        for s in (-1,1):toma_aire(s*w*.94,1.06,-.10,.23 if cfg['motores']==2 else .20,.21,mats)
    cabina(cfg,mats)
    derivas=[0] if cfg['deriva']==1 else [-1,1]
    for s in derivas:
        x=s*(cfg['separacion']+.10);altura=1.28 if s==0 else .99
        y=-2.05 if cfg['archivo']!='F16V_Viper' else -1.92
        puntos=[(x,y,.19),(x,y-1.55,.12),(x+s*cfg['cant'],y-1.33,altura),(x+s*cfg['cant'],y-.67,altura+.11)]
        poligono_solido('Casco_Deriva',puntos,mats['casco'],.024)
        tubo('Panel_Timon',[(x+s*cfg['cant']*.1,y-1.24,.23),(x+s*cfg['cant']*.9,y-1.08,altura*.95)],.008,mats['panel'])
    # Antenas, sensores y paneles de mantenimiento con volúmenes visibles a corta distancia.
    poligono_solido('Sensor_Dorsal',[(0,-.5,.30),(0,-.85,.3),(0,-.73,.56)],mats['panel'],.014)
    for s in (-1,1):
        tubo('Panel_Linea_Dorsal',[(s*.18,.55,.30),(s*.20,-.6,.31),(s*.16,-1.5,.29)],.008,mats['panel'])
        for j in range(7):
            y=-.3-j*.09
            tubo('Panel_Rejilla_Ventilacion',[(s*.28,y,.29),(s*.46,y-.045,.255)],.010,mats['oscuro'])
    fusionar_por_material()
    if exportar:
        os.makedirs(SALIDA,exist_ok=True)
        destino=os.path.join(SALIDA,cfg['archivo']+'.glb')
        bpy.ops.export_scene.gltf(filepath=destino,export_format='GLB',export_apply=True,export_materials='EXPORT',export_extras=True)
        print('CAZA_EXPORTADO',identificador,os.path.getsize(destino),flush=True)
    return cfg


def retrato(identificador,directorio,muestras=48,formato='PNG'):
    cfg=CAZAS[identificador];escena=bpy.context.scene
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
    cam.type='ORTHO';cam.ortho_scale=10.9;escena.camera=o
    os.makedirs(directorio,exist_ok=True);escena.render.filepath=os.path.join(directorio,identificador+'.'+formato.lower())
    bpy.ops.render.render(write_still=True);print('RETRATO_EXPORTADO',identificador,flush=True)


def cargar(identificador):
    limpiar()
    bpy.ops.import_scene.gltf(filepath=os.path.join(SALIDA,CAZAS[identificador]['archivo']+'.glb'))


def exportar_showcase(destino,muestras=64):
    """Una escena de estudio con los diez GLB del juego, sin retoque ni modelos sustitutos."""
    limpiar();escena=bpy.context.scene
    suelo=material('Estudio_Obsidiana',(.008,.017,.024),.05,.85)
    marco=material('Estudio_Panel',(.017,.029,.038),.1,.65)
    tinta=material('Estudio_Texto',(.70,.79,.82),0,.6,1)
    oro=material('Estudio_Oro',(.74,.52,.24),.2,.5,1)
    def texto(contenido,x,y,tamano,mat):
        c=bpy.data.curves.new('Rotulo','FONT');c.body=contenido;c.size=tamano;c.space_character=1.05
        o=bpy.data.objects.new(contenido,c);escena.collection.objects.link(o);o.location=(x,y,.03);o.data.materials.append(mat)
    def plano(nombre,x,y,w,h,z,mat):
        return malla(nombre,[(x-w/2,y-h/2,z),(x+w/2,y-h/2,z),(x+w/2,y+h/2,z),(x-w/2,y+h/2,z)],[(0,1,2,3)],mat)
    plano('Fondo',0,0,68,42,-1.7,suelo)
    for i,(identificador,cfg) in enumerate(CAZAS.items()):
        antes=set(escena.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(SALIDA,cfg['archivo']+'.glb'))
        nuevos=[o for o in escena.objects if o not in antes]
        pivote=bpy.data.objects.new('Soporte_'+identificador,None);escena.collection.objects.link(pivote)
        for o in nuevos:
            if o.parent is None:o.parent=pivote
        x=(i%5-2)*12.2;y=5.0-(i//5)*12.0
        pivote.location=(x,y,.1);pivote.rotation_euler=(.1,-.08,math.radians(-18));pivote.scale=(.86,)*3
        plano('Tarjeta',x,y-.7,11.6,11.2,-1.65,marco)
        texto(cfg['nombre'],x-5.25,y-5.1,.49,tinta)
        texto(f'{i+1:02d}',x-5.25,y+4.1,.34,oro)
    texto('CÓNDOR TÁCTICO',-29.7,15.5,1.25,tinta)
    texto('CAZAS DEL MUNDO  /  10 MODELOS ORIGINALES',-29.7,13.8,.57,oro)
    texto('Geometría propia  ·  Materiales PBR  ·  Galería 360° en el juego',-29.7,-15.4,.50,tinta)
    mundo=bpy.data.worlds.new('Estudio');mundo.use_nodes=True;mundo.node_tree.nodes['Background'].inputs['Color'].default_value=(.10,.14,.20,1);mundo.node_tree.nodes['Background'].inputs['Strength'].default_value=.45;escena.world=mundo
    for pos,energia,color in [((-16,15,28),21000,(1,.88,.72)),((20,0,22),18000,(.65,.82,1)),((0,-20,28),22000,(.8,.9,1))]:
        l=bpy.data.lights.new('Softbox','AREA');l.energy=energia;l.size=24;l.color=color
        o=bpy.data.objects.new('Softbox',l);escena.collection.objects.link(o);o.location=pos;o.rotation_euler=(-o.location).to_track_quat('-Z','Y').to_euler()
    c=bpy.data.cameras.new('Camara_Flota');o=bpy.data.objects.new('Camara_Flota',c);escena.collection.objects.link(o)
    o.location=(0,-6,70);o.rotation_euler=(Vector((0,0,0))-o.location).to_track_quat('-Z','Y').to_euler();c.type='ORTHO';c.ortho_scale=65;escena.camera=o
    escena.render.engine='CYCLES';escena.cycles.samples=muestras;escena.cycles.use_denoising=False;escena.cycles.device='CPU'
    escena.render.threads_mode='FIXED';escena.render.threads=4;escena.render.resolution_x=2560;escena.render.resolution_y=1440;escena.render.resolution_percentage=100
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
