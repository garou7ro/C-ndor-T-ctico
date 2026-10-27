"""Dieciséis naves originales de ciencia ficción para Cóndor Táctico.

Blender 4.3+: --background --python generar_flota_futurista.py -- [ID ...]
Opciones: --retratos DIR (PNG transparentes), --solo-retratos, --muestras 48.
Cada constructor define su topología: anillos, cascos múltiples, alas en X,
crecientes, tridentes y planos adelantados. Los ID/archivos históricos se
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
    """Pintura neutra multiplicable: el color elegido conserva paneles y relieve."""
    yy,xx=np.mgrid[0:1024,0:1024].astype(np.float32)
    x,y=xx/1024*10-5,yy/1024*10-5
    rng=np.random.default_rng(sum(map(ord,cfg['archivo'])))
    grano=rng.normal(0,.003,(1024,1024)).astype(np.float32)
    # Paneles desplazados y chaflanes: legibles de cerca, sin simular otra silueta.
    filas=np.floor((y+5)/.64)
    u=np.mod(x+filas*.29, .88);v=np.mod(y+5,.64)
    junta=np.maximum(np.clip(1-u/.012,0,1),np.clip(1-v/.012,0,1))
    borde=np.maximum(np.clip(1-np.abs(u-.025)/.010,0,1),np.clip(1-np.abs(v-.025)/.010,0,1))
    tono=.83+grano-.17*junta+.04*borde+.018*np.sin(x*2+y)
    color=imagen(cfg['archivo']+'_Pintura',np.repeat(tono[:,:,None],3,axis=2),True)
    orm=np.ones((512,512,3),np.float32);orm[:,:,1]=(.43+grano*3+junta*.13)[::2,::2];orm[:,:,2]=.27
    superficie=imagen(cfg['archivo']+'_MetalRough',orm)
    gy,gx=np.gradient(junta*.08)
    normal=np.dstack((-gx*5,-gy*5,np.ones_like(gx)))[::2,::2]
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


def par_placas(nombre,xy,mat,z=0,grosor=.12,dihedral=0):
    for s in (-1,1):
        placa(nombre,[(s*x,y,z+abs(x)*dihedral) for x,y in xy],mat,grosor)


def casco(m,x=0,y=0,largo=7.8,ancho=.50,alto=.32,z=0,tipo='aguja'):
    perfiles={
        'aguja':[(.5,.015,.03),(.36,.25,.46),(.17,.78,.95),(-.06,1,1),(-.32,.78,.8),(-.5,.48,.58)],
        'rombo':[(.5,.01,.02),(.28,.54,.58),(0,1,1),(-.30,.70,.8),(-.5,.08,.12)],
        'tanque':[(.5,.27,.35),(.38,.79,.9),(.15,1,1),(-.28,.97,.95),(-.5,.76,.65)],
        'aleta':[(.5,.02,.05),(.20,1,.75),(-.12,.80,1),(-.40,.48,.80),(-.5,.05,.1)],
    }
    return loft('Casco_'+tipo,[(y+t*largo,max(.008,w*ancho),max(.008,h*alto),z) for t,w,h in perfiles[tipo]],m['casco'],x,32,True,.6)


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


def gondola(m,x,y=0,largo=5,r=.30,z=0):
    casco(m,x,y,largo,r,r*.8,z,'tanque');motor(m,x,y-largo*.5,z,r*.8)
    for s in (-1,1):
        tubo('Luz_Canal',[(x+s*r*.66,y+largo*.30,z+r*.65),(x+s*r*.82,y-largo*.30,z+r*.65)],.024,m['linea'])


def anillo(m,cx,cy,rx,ry,z=0,ancho=.34,segmentos=64,inicio=0,fin=math.tau):
    vs=[]
    for i in range(segmentos+1):
        a=inicio+(fin-inicio)*i/segmentos
        for dz,k in ((-.10,-1),(-.10,1),(.10,-1),(.10,1)):
            vs.append((cx+math.cos(a)*(rx+k*ancho/2),cy+math.sin(a)*(ry+k*ancho/2),z+dz))
    fs=[]
    for i in range(segmentos):
        a=i*4;b=a+4
        fs.extend([(a,a+1,b+1,b),(a+2,b+2,b+3,a+3),(a,b,b+2,a+2),(a+1,a+3,b+3,b+1)])
    fs.extend([(0,2,3,1),(segmentos*4,segmentos*4+1,segmentos*4+3,segmentos*4+2)])
    malla('Casco_Anillo',vs,fs,m['casco'])
    tubo('Luz_Borde_Interior',[(cx+math.cos(a)*(rx-ancho*.37),cy+math.sin(a)*(ry-ancho*.37),z+.11) for a in np.linspace(inicio,fin,segmentos+1)],.024,m['linea'])
    for a in np.linspace(inicio,fin,13)[1:-1]:
        tubo('Panel_Junta_Anillo',[(cx+math.cos(a)*(rx+d),cy+math.sin(a)*(ry+d),z+.105) for d in (-ancho*.45,ancho*.45)],.014,m['panel'])


def branquias(m,x,y,z,cantidad=6,ancho=.25):
    for i in range(cantidad):
        placa('Panel_Radiador',[(x-ancho,y-i*.12,z),(x+ancho,y-i*.12-.04,z),(x+ancho,y-i*.12-.085,z),(x-ancho,y-i*.12-.055,z)],m['oscuro'],.025)


def deriva(m,x,y,z=.12,altura=.95,cant=.4):
    poligono_solido('Trim_Deriva',[(x,y,z),(x,y-1.2,z),(x+cant,y-.86,z+altura),(x+cant,y-.38,z+altura)],m['trim'],.055)


def condor(m):
    casco(m,largo=8,ancho=.57);cabina(m,y=1.9)
    # Creciente de cóndor, con plumas posteriores físicamente separadas.
    par_placas('Casco_Creciente',[(.35,1.0),(1.4,.65),(3.0,-.3),(4.15,-2.2),(3.35,-1.55),(1.1,-1.5),(.4,-2.5)],m['casco'],.01,.20)
    for i in range(3):
        x=2.3+i*.5;y=-1.55-i*.32
        par_placas('Trim_Plumas',[(x-.25,y),(x+.20,y-.2),(x+.45,y-1.20),(x+.05,y-.85)],m['trim'],.06,.10)
    par_placas('Panel_Raiz',[(.7,.4),(1.2,.05),(2.0,-.5),(1.1,-.8)],m['panel'],.14,.07)
    for x in (-.43,.43):motor(m,x,-3.55,r=.27);branquias(m,x,-.3,.31,5,.15)
    deriva(m,0,-1.8,.30,.65,0)


def prisma(m):
    casco(m,largo=7.8,ancho=.62,tipo='rombo');cabina(m,y=1.2,z=.32,facetas=True)
    par_placas('Casco_Rombo',[(.27,2.7),(2.85,-.1),(1.90,-2.35),(.50,-3.4),(.38,-1.5)],m['casco'],0,.20)
    par_placas('Trim_Prismas',[(1.2,1.3),(2.4,-.1),(1.7,-1.1),(.95,-.6)],m['trim'],.13,.07)
    par_placas('Panel_Diamantes',[(1.8,-1.7),(2.6,-.4),(2.1,-1.8),(.8,-2.8)],m['panel'],.13,.055)
    for x in (-.8,.8):motor(m,x,-2.8,r=.28)
    branquias(m,0,-.4,.34,7,.29)


def espectro(m):
    # W tailless: nacelles externes y abertura posterior central.
    casco(m,largo=7.8,ancho=.34,tipo='aguja');cabina(m,y=1.8,ancho=.21,facetas=True)
    par_placas('Casco_W',[(.20,1.8),(1.8,-.8),(3.35,-1.4),(2.95,-3.6),(1.4,-2.2),(.4,-3.8)],m['casco'],.02,.17)
    par_placas('Trim_Cuchillas',[(1.65,-.6),(3.35,-1.4),(3.0,-2.0),(1.4,-1.2)],m['trim'],.13,.08)
    for x in (-2.7,2.7):gondola(m,x,-1.6,3.7,.27)
    par_placas('Panel_Chines',[(.3,1.3),(.9,.2),(.65,-1.3),(.3,-.7)],m['panel'],.22,.045)


def eclipse(m):
    # Sin fuselaje central: anillo abierto visualmente en el centro.
    anillo(m,0,0,3.5,3.45,ancho=.60)
    casco(m,y=2.65,largo=2.7,ancho=.49,alto=.24,tipo='rombo');cabina(m,y=2.75,z=.23,largo=1.05)
    for x in (-2.8,2.8):gondola(m,x,-.1,3.0,.40,z=-.02)
    par_placas('Trim_Agujas_Anillo',[(2.9,.0),(3.75,-.8),(3.60,-2.6),(2.45,-2.3)],m['trim'],.13,.10)
    par_placas('Panel_Puente_Anillo',[(.2,2.5),(2.8,1.9),(3,1.2),(.3,2.0)],m['panel'],-.04,.12)
    for x in (-.6,.6):motor(m,x,-3.4,r=.27)


def saeta(m):
    casco(m,largo=8.1,ancho=.29,alto=.26);cabina(m,y=1.9,z=.22,ancho=.2)
    # Alas adelantadas y dos largueros cortados a proa.
    par_placas('Casco_Ala_Invertida',[(.25,-1.2),(3.35,1.8),(3.10,.0),(.35,-2.5)],m['casco'],0,.13)
    par_placas('Trim_Flechas',[(.35,-1.15),(3.35,1.8),(3.35,1.3),(.35,-1.7)],m['trim'],.10,.06)
    for x in (-2.1,2.1):gondola(m,x,.2,5.3,.25)
    par_placas('Panel_Cola',[(.2,-2.6),(1.30,-3.6),(.8,-3.55),(.2,-3.0)],m['panel'],.12,.07)
    motor(m,0,-3.8,r=.21)


def ofidio(m):
    casco(m,largo=8.0,ancho=.37,alto=.27);cabina(m,y=1.8,z=.24,ancho=.21)
    # Dos carenas curvas en S, no otra ala trapezoidal.
    for s in (-1,1):
        pts=[(s*(1.45+.70*math.sin(t*math.pi*1.8)),3.35-6.7*t,.02+.1*math.sin(t*math.pi)) for t in np.linspace(0,1,30)]
        tubo('Casco_Serpentina',pts,.21,m['casco'])
        tubo('Luz_Serpentina',[(x,y,z+.21) for x,y,z in pts],.030,m['linea'])
        motor(m,s*(1.45+.70*math.sin(math.pi*1.8)),-3.35,r=.20)
    par_placas('Trim_Membrana',[(.20,1.2),(1.9,.5),(1.15,-1.35),(.25,-.2)],m['trim'],.02,.09)
    par_placas('Panel_Conectores',[(.25,-1.6),(1.05,-2.6),(.95,-2.95),(.2,-2.3)],m['panel'],0,.13)
    motor(m,0,-3.8,r=.24)


def bastion(m):
    # Dos cascos blindados anchos, un puente corto y cañón central independiente.
    for x in (-1.55,1.55):
        casco(m,x,0,7.4,.70,.47,0,'tanque');motor(m,x,-3.65,r=.48)
        branquias(m,x,-.5,.49,9,.36)
        for y in (1.6,-.2,-2.3):
            placa('Trim_Blindaje',[(x-.57,y+.55,.45),(x+.57,y+.4,.45),(x+.52,y-.2,.45),(x-.52,y-.1,.45)],m['trim'],.13)
    placa('Panel_Puente', [(-1.5,1.5,0),(1.5,1.5,0),(1.5,-1.0,0),(-1.5,-1.0,0)],m['panel'],.34)
    casco(m,0,.2,7.8,.23,.21,.1);cabina(m,y=.8,z=.30,largo=1.5,facetas=True)
    par_placas('Casco_Arbotantes',[(2.0,.7),(3.5,-1.7),(3.25,-2.6),(2.0,-1.4)],m['casco'],-.12,.28)


def serafin(m):
    casco(m,largo=8,ancho=.43,alto=.35);cabina(m,y=1.6,z=.32,facetas=True)
    # Cuatro planos a dos alturas. La X se ve de frente y en inspección.
    for h in (-1,1):
        par_placas('Casco_Alas_X',[(.3,.3),(3.5,-.75),(3.05,-2.4),(.35,-1.6)],m['casco'],h*.12,.14,h*.30)
        par_placas('Trim_Extremos_X',[(2.8,-.54),(3.5,-.75),(3.05,-2.4),(2.5,-1.9)],m['trim'],h*.12+.025,.09,h*.30)
        for x in (-2.7,2.7):motor(m,x,-2.50,z=h*.93,r=.20)
    motor(m,0,-3.65,r=.32)
    branquias(m,0,-.1,.37,8,.22)


def martillo(m):
    casco(m,largo=8.0,ancho=.52,alto=.38,tipo='tanque');cabina(m,y=1.35,z=.36,largo=1.7)
    # Travesaño delantero macizo; morro ancho y popa estrecha.
    par_placas('Casco_Martillo',[(.25,2.6),(3.55,2.25),(3.6,.65),(.25,.35)],m['casco'],0,.30)
    par_placas('Trim_Protectores',[(2.55,2.3),(3.55,2.25),(3.6,.65),(2.75,.72)],m['trim'],.20,.15)
    for x in (-2.8,2.8):
        branquias(m,x,1.85,.22,6,.30)
        tubo('Metal_Acelerador',[(x,2.5,-.02),(x,3.6,-.02)],.11,m['metal'])
    par_placas('Panel_Cola',[(.35,-1.4),(1.55,-3.1),(1.1,-3.5),(.3,-2.5)],m['panel'],0,.18)
    for x in (-.40,.40):motor(m,x,-3.8,r=.30)


def aguijon(m):
    casco(m,largo=8.4,ancho=.25,alto=.26);cabina(m,y=1.35,z=.24,ancho=.19,largo=1.25)
    anillo(m,0,-1.1,1.9,1.55,ancho=.27)
    par_placas('Trim_Agujas',[(.20,.3),(1.0,-.15),(1.05,-2.3),(.20,-1.6)],m['trim'],.10,.12)
    par_placas('Casco_Canard',[(.12,2.8),(1.25,2.4),(.75,1.8),(.15,1.9)],m['casco'],0,.06)
    motor(m,0,-3.95,r=.20)
    deriva(m,0,-2.0,.23,.6,0)


def manta(m):
    # Ala orgánica en creciente con raíz continua: sin cola ni góndola larga.
    casco(m,largo=7.7,ancho=.79,alto=.28,tipo='aleta');cabina(m,y=1.35,z=.26,largo=1.35,ancho=.29)
    for s in (-1,1):
        superficie('Casco_Manta',[(.35,2.9,-2.2),(1.25,2.2,-2.8),(2.4,.7,-2.5),(3.5,-1.0,-2.9),(4.1,-2.5,-3.3)],m['casco'],s,.23)
        superficie('Trim_Manta',[(1.35,1.8,1.55),(2.45,.48,.14),(3.5,-1.26,-1.55)],m['trim'],s,.035,.13)
        motor(m,s*.62,-3.3,r=.32)
    branquias(m,0,-.2,.29,7,.45)


def quimera(m):
    # Tridente: tres proas, casco central corto, gran vacío entre puntas.
    casco(m,y=-.5,largo=6.5,ancho=.50,alto=.3,tipo='rombo');cabina(m,y=.8,z=.28,largo=1.4,facetas=True)
    for x in (-2.25,2.25):
        casco(m,x,.3,7.1,.31,.25,.06);motor(m,x,-3.15,r=.24)
    par_placas('Casco_Arco_Tridente',[(.3,.5),(2.25,-.4),(2.8,-2.35),(.4,-2.8)],m['casco'],.02,.17)
    par_placas('Trim_Puntas',[(2.25,3.85),(2.9,1.75),(2.45,1.1),(2.1,2.0)],m['trim'],.05,.11)
    par_placas('Panel_Vacias',[(.8,-.25),(1.7,-.9),(1.9,-1.8),(.7,-1.5)],m['panel'],.14,.06)
    motor(m,0,-3.7,r=.28)


def tempestad(m):
    casco(m,largo=7.9,ancho=.36,alto=.29);cabina(m,y=1.7,z=.27,ancho=.22)
    # Dos grandes aros hexagonales laterales y fuselaje en eje separado.
    for x in (-2.05,2.05):
        anillo(m,x,-.5,1.6,2.35,ancho=.28,segmentos=6,inicio=math.pi/6,fin=math.tau+math.pi/6)
        motor(m,x,-2.75,r=.29)
    par_placas('Trim_Tormenta',[(.25,1.25),(2.5,.75),(2.6,.18),(.30,.45)],m['trim'],0,.12)
    par_placas('Panel_Puente_Trasero',[(.2,-1.3),(2.2,-1.8),(2.2,-2.2),(.2,-2.1)],m['panel'],0,.13)
    deriva(m,0,-2.1,.29,.85,0)


def libelula(m):
    casco(m,largo=7.8,ancho=.29,alto=.23);cabina(m,y=2.0,z=.21,largo=1.5,ancho=.22)
    # Cuatro alas finas separadas. Motores en las puntas posteriores.
    for y,angulo in ((1.05,.9),(-1.3,-.65)):
        par_placas('Casco_Alas_Libelula',[(.2,y+.4),(3.7,y+angulo),(3.35,y+angulo-.7),(.2,y-.25)],m['casco'],.01,.10)
        par_placas('Trim_Membrana_Libelula',[(.6,y+.1),(3.45,y+angulo-.1),(3.1,y+angulo-.4),(.65,y-.1)],m['trim'],.08,.05)
    for x in (-2.8,2.8):gondola(m,x,-1.8,2.1,.23)
    motor(m,0,-3.7,r=.21)


def nemesis(m):
    # Delta inversa con proas externas; centro ancho y cola bífida.
    casco(m,y=-.2,largo=7.4,ancho=.60,alto=.27,tipo='rombo');cabina(m,y=.9,z=.25,ancho=.27,facetas=True)
    par_placas('Casco_Delta_Inversa',[(.30,1.4),(3.45,3.65),(2.8,-1.25),(.5,-2.6)],m['casco'],0,.16)
    par_placas('Trim_Colmillos',[(2.6,2.9),(3.45,3.65),(3.1,1.05),(2.55,.0)],m['trim'],.12,.10)
    par_placas('Panel_Canales',[(.6,.7),(2.3,1.9),(2.15,.45),(.65,-1.2)],m['panel'],.14,.05)
    for x in (-.9,.9):
        gondola(m,x,-2,4.0,.30)
        deriva(m,x,-1.7,.20,.75,.4 if x>0 else -.4)


def leviatan(m):
    # Tres cascos longitudinales, proa central elevada y blindaje escalonado.
    casco(m,largo=8.1,ancho=.63,alto=.48,z=.10,tipo='tanque');cabina(m,y=1.65,z=.57,largo=1.7,ancho=.31,facetas=True)
    for x in (-2.1,2.1):
        casco(m,x,-.3,6.8,.48,.32,-.18,'tanque');motor(m,x,-3.7,-.18,.36)
        branquias(m,x,-.1,.16,8,.25)
    par_placas('Casco_Pontones',[(.4,1.5),(2.6,.2),(3.3,-2.9),(.4,-2.2)],m['casco'],-.15,.30)
    par_placas('Trim_Blindage',[(.9,.7),(2.3,.05),(2.7,-1.7),(1.2,-1.3)],m['trim'],.10,.12)
    for x in (-.4,.4):motor(m,x,-3.95,.10,.30)
    deriva(m,0,-.8,.53,1.0,0)


CONSTRUCTORES={f.__name__:f for f in (condor,prisma,espectro,eclipse,saeta,ofidio,bastion,serafin,martillo,aguijon,manta,quimera,tempestad,libelula,nemesis,leviatan)}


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
    CONSTRUCTORES[cfg['forma']](mats)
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
    """Una escena de estudio con los dieciséis GLB del juego, sin retoque ni modelos sustitutos."""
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
    plano('Fondo',0,0,72,62,-1.7,suelo)
    for i,(identificador,cfg) in enumerate(CAZAS.items()):
        antes=set(escena.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(SALIDA,cfg['archivo']+'.glb'))
        nuevos=[o for o in escena.objects if o not in antes];pintar_estudio(nuevos,cfg)
        pivote=bpy.data.objects.new('Soporte_'+identificador,None);escena.collection.objects.link(pivote)
        for o in nuevos:
            if o.parent is None:o.parent=pivote
        x=(i%4-1.5)*12.2;y=16.0-(i//4)*11.3
        pivote.location=(x,y,.1);pivote.rotation_euler=(.1,-.08,math.radians(-18));pivote.scale=(.86,)*3
        plano('Tarjeta',x,y-.7,11.6,11.2,-1.65,marco)
        texto(cfg['nombre'],x-5.25,y-5.1,.49,tinta)
        texto(f'{i+1:02d}',x-5.25,y+4.1,.34,oro)
    texto('CÓNDOR TÁCTICO',-23.5,25.7,1.05,tinta)
    texto('FLOTA DEL FUTURO  /  16 SILUETAS ORIGINALES',-23.5,24.2,.46,oro)
    texto('Cascos pintables  ·  Geometría propia  ·  Explora cada nave en 360°',-23.5,-26.0,.40,tinta)
    mundo=bpy.data.worlds.new('Estudio');mundo.use_nodes=True;mundo.node_tree.nodes['Background'].inputs['Color'].default_value=(.10,.14,.20,1);mundo.node_tree.nodes['Background'].inputs['Strength'].default_value=.45;escena.world=mundo
    for pos,energia,color in [((-16,15,28),15000,(1,.88,.72)),((20,0,22),11000,(.65,.82,1)),((0,-20,28),15000,(.8,.9,1))]:
        l=bpy.data.lights.new('Softbox','AREA');l.energy=energia;l.size=24;l.color=color
        o=bpy.data.objects.new('Softbox',l);escena.collection.objects.link(o);o.location=pos;o.rotation_euler=(-o.location).to_track_quat('-Z','Y').to_euler()
    c=bpy.data.cameras.new('Camara_Flota');o=bpy.data.objects.new('Camara_Flota',c);escena.collection.objects.link(o)
    o.location=(0,-6,70);o.rotation_euler=(Vector((0,0,0))-o.location).to_track_quat('-Z','Y').to_euler();c.type='ORTHO';c.ortho_scale=55;escena.camera=o
    escena.render.engine='CYCLES';escena.cycles.samples=muestras;escena.cycles.use_denoising=False;escena.cycles.device='CPU'
    escena.render.threads_mode='FIXED';escena.render.threads=4;escena.render.resolution_x=2048;escena.render.resolution_y=2160;escena.render.resolution_percentage=100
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
