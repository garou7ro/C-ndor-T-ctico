"""Flota hostil original: tres drones y tres capitales para Cóndor Táctico.

Blender 4.3+: --background --python generar_flota_enemiga.py -- [ID ...]
--retratos DIR genera vistas temporales de revisión, nunca recursos web sin uso.
Ejes de modelado: proa +Y, altura Z; glTF exporta proa -Z y altura Y.
"""
import argparse
import importlib.util
import math
import os
import sys
sys.dont_write_bytecode = True
import bpy
import numpy as np
from mathutils import Vector

RUTA_HELPERS = os.path.join(os.path.dirname(__file__), 'generar_flota_futurista.py')
spec = importlib.util.spec_from_file_location('condor_arte_compartido', RUTA_HELPERS)
F = importlib.util.module_from_spec(spec)
spec.loader.exec_module(F)
SALIDA = F.SALIDA
FLOTA = {
    'NAVE_ENEMIGO_LIGERO':dict(archivo='Enemigo_Ligero', nombre='Centinela', clase='ligero', ancho=6.4, largo=8),
    'NAVE_ENEMIGO_ATAQUE':dict(archivo='Enemigo_Ataque', nombre='Verdugo', clase='ataque', ancho=7.4, largo=8.3),
    'NAVE_ENEMIGO_PESADO':dict(archivo='Enemigo_Pesado', nombre='Ariete', clase='pesado', ancho=8.2, largo=8.6),
    'NAVE_JEFE_INTERCEPTOR':dict(archivo='Jefe_Interceptor', nombre='Azote capital', clase='interceptor', ancho=18, largo=16),
    'NAVE_JEFE_FORTALEZA':dict(archivo='Valkiria_Boss', nombre='Fortaleza Cerbero', clase='fortaleza', ancho=20, largo=20),
    'NAVE_JEFE_ORBITAL':dict(archivo='Jefe_Orbital', nombre='Acorazado del Vacío', clase='orbital', ancho=24, largo=22),
}


def materiales(cfg):
    m={
        'casco':F.material('Hostil_Blindaje_Obsidiana',(.055,.046,.080),.47,.49),
        'panel':F.material('Hostil_Placas_Pizarra',(.115,.125,.165),.38,.56),
        'trim':F.material('Hostil_Ceramica',(.26,.245,.29),.17,.63),
        'metal':F.material('Hostil_Titanio',(.23,.25,.29),.79,.34),
        'oscuro':F.material('Hostil_Cavidad',(.007,.008,.014),.08,.86),
        'luz':F.material('Emision_Motor',(.95,.025,.008),.10,.34,2.0),
        'sensor':F.material('Luz_Sensor_Carmesi',(.75,.008,.026),.12,.30,1.5),
    }
    # Atlas original de juntas industriales; el negro violeta está en el albedo,
    # no depende de recolorear el material del jugador en tiempo de ejecución.
    yy,xx=np.mgrid[0:512,0:512].astype(np.float32)
    rng=np.random.default_rng(sum(map(ord,cfg['archivo'])))
    junta=(np.mod(xx+np.floor(yy/64)*27,104)<2)|(np.mod(yy,64)<2)
    tono=.86+rng.normal(0,.009,(512,512))-.29*junta
    base=np.array((.22,.185,.30),np.float32)
    color=F.imagen(cfg['archivo']+'_Blindaje',tono[:,:,None]*base,True)
    orm=np.ones((256,256,3),np.float32);orm[:,:,1]=(.52+.17*junta)[::2,::2];orm[:,:,2]=.47
    gy,gx=np.gradient(junta.astype(np.float32)*.07)
    normal=np.dstack((-gx*4,-gy*4,np.ones_like(gx)))[::2,::2];normal/=np.linalg.norm(normal,axis=2)[:,:,None]
    normal=F.imagen(cfg['archivo']+'_Normal',normal*.5+.5)
    orm=F.imagen(cfg['archivo']+'_ORM',orm)
    mat=m['casco'];n=mat.node_tree.nodes;l=mat.node_tree.links;p=n['Principled BSDF']
    tex=n.new('ShaderNodeTexImage');tex.image=color;l.new(tex.outputs['Color'],p.inputs['Base Color'])
    tex=n.new('ShaderNodeTexImage');tex.image=orm
    sep=n.new('ShaderNodeSeparateColor');l.new(tex.outputs['Color'],sep.inputs['Color'])
    l.new(sep.outputs['Green'],p.inputs['Roughness']);l.new(sep.outputs['Blue'],p.inputs['Metallic'])
    tex=n.new('ShaderNodeTexImage');tex.image=normal
    bump=n.new('ShaderNodeNormalMap');bump.inputs['Strength'].default_value=.45
    l.new(tex.outputs['Color'],bump.inputs['Color']);l.new(bump.outputs['Normal'],p.inputs['Normal'])
    return m


def placa(nombre,xy,z,material,grosor=.16):
    return F.placa(nombre,[(x,y,z) for x,y in xy],material,grosor)


def par(nombre,xy,z,material,grosor=.16):
    for lado in (-1,1):placa(nombre,[(lado*x,y) for x,y in xy],z,material,grosor)


def cuerpo(m,x=0,y=0,largo=8,ancho=.65,alto=.38,z=0):
    F.loft('Hostil_Casco_Facetado',[(y+t*largo,w*ancho,h*alto,z) for t,w,h in [(.5,.08,.12),(.33,.68,.65),(.1,1,1),(-.22,.90,.85),(-.5,.60,.65)]],m['casco'],x,8,False)


def aleta(m,x,y,z,alto=1.0,largo=1.5,lado=1):
    vertices=[(x+d,y+dy,z+dz) for d in (-.045,.045) for dy,dz in [(0,0),(-largo,0),(-largo*.75,alto),(largo*.10,alto*.30)]]
    F.malla('Hostil_Aleta_Mecanizada',vertices,[(0,1,2,3),(4,7,6,5),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)],m['panel'])


def ojo(m,x=0,y=1.5,z=.45,ancho=.5):
    # Visor horizontal empotrado, no cúpula transparente de piloto.
    placa('Hostil_Marco_Sensor',[(x-ancho*.68,y+.18),(x+ancho*.68,y+.18),(x+ancho*.84,y-.13),(x-ancho*.84,y-.13)],z,m['trim'],.11)
    placa('Hostil_Receso_Sensor',[(x-ancho*.58,y+.10),(x+ancho*.58,y+.10),(x+ancho*.66,y-.08),(x-ancho*.66,y-.08)],z+.062,m['oscuro'],.025)
    placa('Luz_Ojo_Carmesi',[(x-ancho*.46,y+.065),(x+ancho*.46,y+.065),(x+ancho*.50,y-.035),(x-ancho*.50,y-.035)],z+.079,m['sensor'],.018)


def arma(m,x,y,z=.0,largo=1.3,r=.10):
    F.loft('Hostil_Canon',[(y+largo*.5,r*.75,r*.75,z),(y-largo*.5,r,r,z)],m['metal'],x,8,False)
    F.loft('Hostil_Boca_Canon',[(y+largo*.51,r*.48,r*.48,z),(y+largo*.52,r*.47,r*.47,z)],m['oscuro'],x,8,False)


def motor(m,x,y,z=0,r=.28):
    F.motor(m,x,y,z,r)


def modulo(m,x,y,largo=3,ancho=.35,z=0):
    cuerpo(m,x,y,largo,ancho,ancho*.66,z)
    motor(m,x,y-largo*.43,z,ancho*.75)
    F.branquias(m,x,y+.2,z+ancho*.67,5,ancho*.70)


def blindaje(m,x,y,z,ancho=.5,largo=1.0):
    placa('Hostil_Placa_Ceramica',[(x-ancho,y+largo*.5),(x+ancho,y+largo*.5),(x+ancho*.83,y-largo*.5),(x-ancho*.83,y-largo*.5)],z,m['trim'],.09)


def ligero(m):
    cuerpo(m,largo=8,ancho=.48,alto=.32)
    par('Hostil_Alas_Cuchilla',[(.25,1.4),(2.25,.10),(3.20,-2.20),(2.55,-1.65),(.4,-1.30)],0,m['casco'],.17)
    par('Hostil_Bisagra_Alar',[(.65,.75),(1.15,.35),(1.55,-.80),(.60,-.60)],.13,m['panel'],.13)
    for s in (-1,1):
        aleta(m,s*1.50,-.6,.1,.85,1.5,s);arma(m,s*2.1,-.1,-.05,1.8,.09)
        blindaje(m,s*2.0,-1.05,.16,.32,.60)
    ojo(m,y=1.9,z=.32,ancho=.50);motor(m,0,-3.70,r=.30)
    F.branquias(m,0,-.50,.34,7,.27)


def ataque(m):
    cuerpo(m,largo=8.3,ancho=.68,alto=.43)
    par('Hostil_Ala_Quebrada',[(.35,1.40),(2.35,.65),(3.70,-.45),(3.25,-1.85),(1.85,-1.05),(.45,-2.45)],-.08,m['casco'],.23)
    par('Hostil_Planos_Articulados',[(1.15,.75),(2.30,.42),(2.75,-.10),(1.8,-.35)],.10,m['panel'],.16)
    for s in (-1,1):
        modulo(m,s*2.50,-.90,3.70,.37,-.10);aleta(m,s*.65,-1.5,.35,1.10,1.70,s)
        for dx in (-.15,.15):arma(m,s*1.15+dx,.60,-.22,1.9,.09)
        blindaje(m,s*2.5,-.30,.2,.28,.85)
    ojo(m,y=1.6,z=.43,ancho=.72)
    for x in (-.36,.36):motor(m,x,-3.8,r=.26)


def pesado(m):
    cuerpo(m,largo=8.6,ancho=.87,alto=.62)
    par('Hostil_Escudo_Lateral',[(.50,1.6),(2.30,1.3),(4.10,-.8),(3.75,-2.2),(1.15,-2.75)],-.12,m['casco'],.43)
    for s in (-1,1):
        modulo(m,s*2.0,-.9,5.1,.62,-.1)
        blindaje(m,s*2.0,.1,.47,.45,1.55);blindaje(m,s*3.15,-1.2,.2,.40,.95)
        for dx in (-.18,.18):arma(m,s*1.14+dx,1.45,-.16,2.7,.14)
        aleta(m,s*1.85,-1.6,.35,1.45,2.1,s)
    ojo(m,y=1.5,z=.65,ancho=.85)
    for x in (-.48,.48):motor(m,x,-3.9,r=.34)
    F.branquias(m,0,-.65,.64,7,.48)


def interceptor(m):
    cuerpo(m,largo=16,ancho=1.0,alto=.77)
    par('Hostil_Alas_Capital',[(.60,2.6),(4.30,.10),(9.0,-4.7),(8.3,-6.8),(4.2,-3.85),(1.1,-5.8)],-.25,m['casco'],.42)
    par('Hostil_Articulacion_Capital',[(1.2,1.1),(2.2,.6),(5.8,-2.85),(4.2,-3.50)],.1,m['panel'],.30)
    for s in (-1,1):
        modulo(m,s*4.7,-3.1,6.8,.78,-.15);ojo(m,s*4.7,-1.05,.4,.85)
        aleta(m,s*3.1,-3.4,.2,2.5,3.2,s)
        for dx in (-.27,.27):arma(m,s*2.0+dx,1.25,-.45,4.2,.21)
        blindaje(m,s*6.4,-4.4,.10,.55,1.7)
    ojo(m,y=2.5,z=.81,ancho=1.3)
    for x in (-.55,.55):motor(m,x,-7.0,r=.48)
    F.branquias(m,0,-1.5,.78,10,.6)


def torreta(m,x,y,z=1.1):
    placa('Hostil_Torreta_Base',[(x-.8,y+.7),(x+.8,y+.7),(x+.95,y-.5),(x-.95,y-.5)],z,m['panel'],.6)
    blindaje(m,x,y,z+.35,.60,.85)
    for dx in (-.25,.25):arma(m,x+dx,y+.85,z+.16,2.7,.16)


def fortaleza(m):
    cuerpo(m,largo=20,ancho=1.55,alto=1.15)
    par('Hostil_Baluartes',[(.9,5.2),(4.5,4.0),(10,-1.8),(9.6,-5.4),(6.9,-6.3),(3.4,-3.9),(1.3,-7.6)],-.3,m['casco'],.70)
    for s in (-1,1):
        modulo(m,s*5.7,-1.3,13.6,1.2,-.40);ojo(m,s*5.7,2.0,.48,1.05)
        for y in (-.3,-4.5):torreta(m,s*3.0,y,.65)
        blindaje(m,s*7.7,-2.5,.2,.80,2.8)
        aleta(m,s*5.7,-4.6,.5,3.3,4.0,s)
        for x in (s*.75,s*5.7):motor(m,x,-8.8,r=.72)
    ojo(m,y=4.1,z=1.15,ancho=1.8)
    blindaje(m,0,-1.5,1.2,1.05,2.6);F.branquias(m,0,-3,1.29,9,.75)


def orbital(m):
    F.loft('Hostil_Quilla_Orbital',[(11,.62,.30,.2),(8,1.42,1.05,.2),(2,1.80,1.35,.2),(-6,1.65,1.20,.2),(-11,.85,.70,.2)],m['casco'],0,8,False)
    # Acorazado de cubierta escalonada: tres proas y hombros acorazados;
    # no anillo ni avión del jugador ampliado.
    par('Hostil_Cubierta_Orbital',[(1.0,6.0),(7.8,5.0),(12,1.0),(11.5,-5.5),(8.8,-7.2),(2.3,-8.7)],-.38,m['casco'],1.05)
    par('Hostil_Segunda_Cubierta',[(1.4,3.9),(6.7,3.15),(9.5,-.15),(8.8,-4.7),(2.0,-5.7)],.35,m['panel'],.58)
    for s in (-1,1):
        modulo(m,s*7.1,-.15,16.9,1.2,-.15);ojo(m,s*7.1,3.7,.72,1.2)
        for y in (1.8,-3.0):torreta(m,s*4.0,y,1.0)
        for j in range(3):blindaje(m,s*(8.5+j*.55),1.2-j*2.2,.30,.65,1.30)
        blindaje(m,s*6.3,-5.3,1.1,.60,2.0)
        for dx in (-.62,.62):motor(m,s*7.1+dx,-8.8,-.15,.60)
    ojo(m,y=5,z=1.55,ancho=2.0)
    placa('Hostil_Bastion_Central',[(-1.15,1.5),(1.15,1.5),(1.35,-4.3),(-1.35,-4.3)],1.55,m['casco'],.65)
    for x in (-.9,.9):motor(m,x,-9.5,.15,.76)
    placa('Hostil_Puente_Bajo',[(-1.35,-.7),(1.35,-.7),(1.1,-4.7),(-1.1,-4.7)],2.15,m['panel'],.80)
    placa('Hostil_Torre_Dorsal',[(-.85,-1.5),(.85,-1.5),(.65,-3.9),(-.65,-3.9)],2.94,m['casco'],.90)
    ojo(m,y=-1.7,z=3.42,ancho=1.1)
    for x in (-.46,.46):
        F.loft('Hostil_Antena_Dorsal',[(-3.1,.075,.075,4.1),(-3.8,.11,.11,3.50)],m['metal'],x,6,False)
    F.branquias(m,0,-.7,1.9,5,.8)


CONSTRUCTORES={f.__name__:f for f in (ligero,ataque,pesado,interceptor,fortaleza,orbital)}


def construir(identificador,exportar=True):
    cfg=FLOTA[identificador];F.limpiar();m=materiales(cfg);CONSTRUCTORES[cfg['clase']](m)
    for o in list(bpy.context.scene.objects):
        if o.type=='MESH':
            bpy.context.view_layer.objects.active=o
            for mod in list(o.modifiers):bpy.ops.object.modifier_apply(modifier=mod.name)
    F.fusionar_por_material()
    # Los nodos y materiales permiten comprobar procedencia/familia sin pintar
    # Hostil_ desde las opciones cosméticas de las naves del jugador.
    for o in bpy.context.scene.objects:
        if o.type=='MESH':o['faccion']='Legion de Obsidiana';o['familia']=cfg['clase'];o['modeloOriginal']=True
    if exportar:
        os.makedirs(SALIDA,exist_ok=True);destino=os.path.join(SALIDA,cfg['archivo']+'.glb')
        bpy.ops.export_scene.gltf(filepath=destino,export_format='GLB',export_apply=True,export_materials='EXPORT',export_extras=True)
        print('HOSTIL_EXPORTADO',identificador,os.path.getsize(destino),flush=True)
    return cfg


def retrato(identificador,directorio,muestras=32):
    cfg=FLOTA[identificador];s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.device='CPU';s.cycles.samples=muestras
    s.cycles.use_denoising=False;s.render.threads_mode='FIXED';s.render.threads=4
    s.render.resolution_x=960;s.render.resolution_y=640;s.render.resolution_percentage=100
    s.render.film_transparent=True;s.render.image_settings.file_format='PNG';s.render.image_settings.color_mode='RGBA';s.view_settings.view_transform='AgX'
    mundo=bpy.data.worlds.new('Revision_Obsidiana');mundo.use_nodes=True;mundo.node_tree.nodes['Background'].inputs['Strength'].default_value=.45;s.world=mundo
    factor=cfg['largo']/8
    for nombre,pos,energia,color in [('Principal',(3,6,9),1800,(.86,.90,1)),('Contorno',(-6,-4,6),2000,(.90,.50,.62)),('Relleno',(7,-1,4),1500,(.65,.73,1))]:
        luz=bpy.data.lights.new(nombre,'AREA');luz.energy=energia*factor*factor;luz.color=color;luz.shape='DISK';luz.size=7*factor
        o=bpy.data.objects.new(nombre,luz);s.collection.objects.link(o);o.location=tuple(v*factor for v in pos);o.rotation_euler=(-o.location).to_track_quat('-Z','Y').to_euler()
    cam=bpy.data.cameras.new('Revision');o=bpy.data.objects.new('Revision',cam);s.collection.objects.link(o)
    o.location=(9*factor,11*factor,9*factor);o.rotation_euler=(Vector((0,0,.1))-o.location).to_track_quat('-Z','Y').to_euler();cam.type='ORTHO';cam.ortho_scale=12.5*factor;s.camera=o
    os.makedirs(directorio,exist_ok=True);s.render.filepath=os.path.join(directorio,identificador+'.png');bpy.ops.render.render(write_still=True)


def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('ids',nargs='*');parser.add_argument('--retratos');parser.add_argument('--muestras',type=int,default=32)
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    for id in args.ids or FLOTA:
        if id not in FLOTA:parser.error('ID hostil desconocido: '+id)
        construir(id)
        if args.retratos:retrato(id,args.retratos,args.muestras)


if __name__=='__main__':main()
