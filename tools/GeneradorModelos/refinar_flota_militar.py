"""Refina los dos aviones iniciales sin alterar IDs, ejes ni la pintura del juego.

Blender --background --python tools/GeneradorModelos/refinar_flota_militar.py
Proceso independiente: no modifica archivos .blend ni la escena del usuario.
El Cóndor es un diseño original de interceptor monomotor con proporciones militares.
"""
import os
import sys
import math
import argparse
import tempfile
import subprocess
import shutil
sys.dont_write_bytecode = True
import bpy
from mathutils import Vector

CARPETA = os.path.dirname(os.path.abspath(__file__))
if CARPETA not in sys.path:
    sys.path.insert(0, CARPETA)
import generar_flota_futurista as g
import arte_cazas_originales as a


def principled(mat):
    return next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')


def acabados(cfg):
    mats = g.materiales(cfg)
    for clave, col, metal, rough in [
        ('panel', (.065, .075, .085), .15, .66),
        ('metal', (.21, .23, .25), .72, .39),
        ('cabina', (.008, .014, .020), .30, .08),
        ('trim', (.64, .66, .68), .14, .55),
        ('luz', (.08, .025, .008), .08, .50),
    ]:
        p = principled(mats[clave])
        p.inputs['Base Color'].default_value = (*col, 1)
        p.inputs['Metallic'].default_value = metal
        p.inputs['Roughness'].default_value = rough
    principled(mats['cabina']).inputs['Coat Weight'].default_value = 1
    principled(mats['cabina']).inputs['Coat Roughness'].default_value = .055
    p = principled(mats['luz'])
    p.inputs['Emission Color'].default_value = (.08, .025, .008, 1)
    p.inputs['Emission Strength'].default_value = .18
    # No tubos de neón: la luz de navegación pequeña conserva el acabado del panel.
    mats['linea'] = mats['panel']
    mats['blanco'] = mats['panel']
    mats['radomo'] = g.material('Radomo_Absorbente', (.14, .16, .18), .025, .78)
    # El ORM del casco es pintura satinada, no metal pulido de una maqueta.
    for img in bpy.data.images:
        if img.name.startswith(cfg['archivo']) and '_MetalRough' in img.name:
            import numpy as np
            pix = np.array(img.pixels[:], dtype=np.float32).reshape((-1, 4))
            pix[:, 1] = np.clip(.50 + (pix[:, 1] - .31) * .55, .43, .72)
            pix[:, 2] = .12
            img.pixels.foreach_set(pix.ravel())
            img.pack()
    for n in mats['casco'].node_tree.nodes:
        if n.type == 'NORMAL_MAP':
            n.inputs['Strength'].default_value = .20
    return mats


def crear_condor(m):
    # Longitud 8.45; envergadura 6.20. Morro fino, espina de cabina y toma ventral.
    estaciones = a._curva([
        (4.25, .006, .008, -.035), (3.75, .105, .12, -.015),
        (3.0, .23, .23, .015), (2.18, .34, .30, .025),
        (1.05, .55, .35, .015), (-.35, .65, .35, .005),
        (-1.75, .58, .32, .015), (-3.0, .43, .29, .025),
        (-3.79, .34, .27, .025)
    ], 5)
    casco = g.loft('Casco_Condor_Interceptor', estaciones, m['casco'], lados=40, plano=.17)
    casco.data.materials.append(m['radomo'])
    for f in casco.data.polygons:
        cy = sum(casco.data.vertices[i].co.y for i in f.vertices) / len(f.vertices)
        if cy > 2.77:
            f.material_index = 1
    a._cabina(g, m, 1.65, 1.86, .27, .32, .35)
    # Admisión ventral con conducto oscuro, labio suave y separador del fuselaje.
    g.loft('Casco_Toma_Ventral', a._curva([(1.49,.34,.25,-.30),(.8,.38,.25,-.29),(-.3,.38,.21,-.23),(-1.2,.25,.12,-.17)],4), m['casco'], lados=32, cerrado=False)
    g.admision(m, 0, 1.50, -.31, .32, .22)
    # Alas recortadas y estabilizadores horizontales: no canards de fantasía.
    secciones = [(.48,1.05,-1.75,.015,.10),(.93,.63,-1.87,.015,.095),(1.6,.1,-1.97,.01,.075),(2.45,-.61,-2.02,-.015,.045),(3.10,-1.16,-1.95,-.025,.012)]
    for s in (-1,1):
        a._ala(g,m,'Casco_Condor_Ala_Recortada',secciones,s,3)
        a._ala(g,m,'Casco_Condor_Estabilizador',[(.32,-2.13,-3.71,.10,.055),(.85,-2.40,-3.79,.095,.045),(1.62,-3.05,-3.61,.075,.012)],s,2)
        # LERX integrados al hombro, carril de punta y juntas de control.
        g.placa('Casco_Lerx',[(s*.36,1.7,.07),(s*.55,.6,.10),(s*.92,.25,.06),(s*.62,-.1,.035)],m['casco'],.035)
        g.loft('Metal_Rail_Alar',[( -1.05,.025,.025,-.015),(-1.92,.025,.025,-.015)],m['metal'],s*3.08,12)
        a._ventilacion(g,m,s*.39,-.68,.337,.45,.085)
        g.tubo('Panel_Junta_Morro',[(s*.13,3.5,.10),(s*.25,2.81,.19)],.006,m['panel'])
    # Una deriva militar, con extensión dorsal y timón claramente separados.
    g.poligono_solido('Casco_Deriva_Vertical',[(0,-1.42,.30),(0,-2.12,1.48),(0,-3.14,1.58),(0,-3.43,.34)],m['casco'],.035)
    g.poligono_solido('Panel_Timon_Direccion',[(.039,-2.72,1.53),(.039,-3.12,1.56),(.039,-3.39,.37),(.039,-3.13,.36)],m['trim'],.007)
    for s in (-1,1):
        g.tubo('Panel_Junta_Timon',[(s*.045,-2.74,1.5),(s*.045,-3.14,.37)],.006,m['panel'])
        g.poligono_solido('Casco_Quilla_Ventral',[(s*.27,-2.45,-.20),(s*.33,-3.31,-.48),(s*.28,-3.52,-.19)],m['panel'],.018)
    g.motor(m,0,-3.74,.025,.34)
    # Cámara negra interna delante del disco térmico, no una esfera emisiva exterior.
    g.loft('Panel_Interior_Turbina',[(-3.78,.24,.22,.025),(-3.84,.20,.19,.025)],m['oscuro'],lados=32,cerrado=False)
    for i in range(18):
        ang=i*math.tau/18
        g.tubo('Metal_Alabe_Turbina',[(math.cos(ang)*.045,-3.75,.025+math.sin(ang)*.045),(math.cos(ang+.22)*.20,-3.75,.025+math.sin(ang+.22)*.18)],.009,m['metal'])
    # Paneles de acceso siguen el lomo real.
    for lado in (-1,1):
        for y,w,z in ((.5,.25,.335),(-.55,.30,.34),(-1.7,.26,.325)):
            g.tubo('Panel_Registro_Lomo',[(lado*w,y+.18,z),(lado*(w+.11),y+.12,z-.01),(lado*(w+.10),y-.19,z-.01),(lado*w,y-.22,z),(lado*w,y+.18,z)],.005,m['panel'])


def cilindro(nombre,a,b,radio,mat,vertices=16):
    delta=Vector(b)-Vector(a)
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices,radius=radio,depth=delta.length,location=(Vector(a)+Vector(b))*.5)
    o=bpy.context.object;o.name=nombre;o.rotation_euler=delta.to_track_quat('Z','Y').to_euler();o.data.materials.append(mat)
    for f in o.data.polygons:f.use_smooth=True
    return o


def tren_aterrizaje(m):
    antes=set(bpy.context.scene.objects)
    for x,y,r in ((0,2.08,.15),(-.82,-1.32,.205),(.82,-1.32,.205)):
        z=-1.02+r
        anclaje=(x*.48,y+.12,-.20)
        horquilla=(x,y,z)
        cilindro('Metal_Tren_Amortiguador',anclaje,horquilla,.038,m['metal'])
        cilindro('Metal_Tren_Piston',(x*.25,y+.1,-.35),(x*.75,y,z+.07),.022,m['metal'])
        cilindro('Metal_Eje_Rueda',(x-.085,y,z),(x+.085,y,z),.035,m['metal'])
        bpy.ops.mesh.primitive_torus_add(major_segments=28,minor_segments=12,major_radius=r*.72,minor_radius=r*.28,location=horquilla,rotation=(0,math.pi/2,0))
        o=bpy.context.object;o.name='Panel_Neumatico';o.data.materials.append(m['oscuro'])
        for f in o.data.polygons:f.use_smooth=True
        cilindro('Metal_Llanta',(x-.057,y,z),(x+.057,y,z),r*.46,m['metal'],24)
    nuevos=[o for o in bpy.context.scene.objects if o not in antes]
    grupo=bpy.data.objects.new('tren_aterrizaje',None);bpy.context.collection.objects.link(grupo)
    por_material=[(mat,[o for o in nuevos if o.type=='MESH' and o.data.materials[0]==mat]) for mat in (m['metal'],m['oscuro'])]
    for mat,objetos in por_material:
        bpy.ops.object.select_all(action='DESELECT')
        for o in objetos:o.select_set(True)
        bpy.context.view_layer.objects.active=objetos[0];bpy.ops.object.join();o=bpy.context.object
        bpy.ops.object.transform_apply(location=True,rotation=True,scale=True);o.parent=grupo
        o.name='Metal_Tren_Aterrizaje' if mat==m['metal'] else 'Panel_Neumaticos'
    grupo['mostrar_solo_hangar']=True


def render_preview(ruta):
    escena=bpy.context.scene;escena.render.engine='CYCLES';escena.cycles.samples=32
    escena.cycles.use_denoising=True;escena.render.resolution_x=1280;escena.render.resolution_y=720;escena.render.resolution_percentage=100
    escena.world=bpy.data.worlds.new('Estudio_Neutro');escena.world.use_nodes=True
    escena.world.node_tree.nodes.get('Background').inputs['Color'].default_value=(.10,.13,.17,1)
    escena.world.node_tree.nodes.get('Background').inputs['Strength'].default_value=.45
    for pos,energia,color,tamano in [((-5,2,8),1800,(.86,.93,1),5),((5,-4,6),1600,(1,.87,.70),4),((-2,-5,4),1200,(.6,.75,1),3)]:
        l=bpy.data.lights.new('Estudio_Area','AREA');l.energy=energia;l.color=color;l.size=tamano
        o=bpy.data.objects.new('Estudio_Area',l);escena.collection.objects.link(o);o.location=pos;o.rotation_euler=(-o.location).to_track_quat('-Z','Y').to_euler()
    camera=bpy.data.cameras.new('Estudio_Camara');o=bpy.data.objects.new('Estudio_Camara',camera);escena.collection.objects.link(o)
    o.location=(9,10,6.6);o.rotation_euler=(Vector((0,0,.1))-o.location).to_track_quat('-Z','Y').to_euler();camera.type='ORTHO';camera.ortho_scale=11.8;escena.camera=o
    escena.render.image_settings.file_format='PNG';escena.render.filepath=ruta;escena.view_settings.view_transform='AgX'
    bpy.ops.render.render(write_still=True)


def render_retrato_estudio(identificador,directorio,muestras,formato):
    """Render neutro del GLB final, con antialias y denoiser de Cycles explícitos."""
    cfg=g.CAZAS[identificador];g.pintar_estudio(list(bpy.context.scene.objects),cfg)
    escena=bpy.context.scene;escena.render.engine='CYCLES';escena.cycles.device='CPU'
    escena.cycles.samples=muestras;escena.cycles.use_pixel_jitter=True
    escena.cycles.use_denoising=True;escena.cycles.denoiser='OPENIMAGEDENOISE'
    if hasattr(escena.cycles,'denoising_use_gpu'):escena.cycles.denoising_use_gpu=False
    escena.cycles.max_bounces=4;escena.cycles.diffuse_bounces=2;escena.cycles.glossy_bounces=2
    escena.render.threads_mode='FIXED';escena.render.threads=4
    escena.render.resolution_x=960;escena.render.resolution_y=640;escena.render.resolution_percentage=100
    escena.render.film_transparent=True;escena.render.image_settings.file_format=formato
    escena.render.image_settings.color_mode='RGBA';escena.render.image_settings.quality=94
    escena.view_settings.view_transform='AgX'
    mundo=bpy.data.worlds.new('Estudio_Titanio');mundo.use_nodes=True
    mundo.node_tree.nodes['Background'].inputs['Color'].default_value=(.23,.28,.34,1)
    mundo.node_tree.nodes['Background'].inputs['Strength'].default_value=.25;escena.world=mundo
    for nombre,pos,energia,color,tam in [
        ('Caja_Principal',(-3,4,8),1100,(.90,.95,1),5),
        ('Caja_Cobre',(-6,0,4),650,(1,.79,.60),4),
        ('Caja_Contorno',(2,-6,5),1500,(.58,.79,1),4)]:
        luz=bpy.data.lights.new(nombre,'AREA');luz.energy=energia;luz.color=color;luz.shape='DISK';luz.size=tam
        objeto=bpy.data.objects.new(nombre,luz);escena.collection.objects.link(objeto)
        objeto.location=pos;objeto.rotation_euler=(-objeto.location).to_track_quat('-Z','Y').to_euler()
    camara=bpy.data.cameras.new('Camara_Retrato');objeto=bpy.data.objects.new('Camara_Retrato',camara)
    escena.collection.objects.link(objeto);objeto.location=(8.9,10.8,9.2)
    objeto.rotation_euler=(Vector((0,0,.05))-objeto.location).to_track_quat('-Z','Y').to_euler()
    camara.type='ORTHO';camara.ortho_scale=13.0 if identificador=='NAVE_B2' else 11.8;escena.camera=objeto
    escena.render.filepath=os.path.join(directorio,identificador+'.'+formato.lower())
    bpy.ops.render.render(write_still=True)


def retrato_desde_glb(identificador,directorio,muestras,python_imagen=None):
    """El retrato importa el GLB exportado: no reconstruye otra versión del avión."""
    directorio=os.path.abspath(directorio if os.path.isabs(directorio) else os.path.join(g.RAIZ,directorio))
    g.cargar(identificador)
    g.CAZAS[identificador]['color']=(135/255,147/255,157/255)
    os.makedirs(directorio,exist_ok=True)
    formatos={i.identifier for i in bpy.types.ImageFormatSettings.bl_rna.properties['file_format'].enum_items}
    if 'WEBP' in formatos:
        render_retrato_estudio(identificador,directorio,muestras,'WEBP')
    else:
        # Blender no siempre incorpora WebP como salida. Codificar solo la imagen
        # ya renderizada con Pillow, disponible en el Python del entorno del proyecto.
        python_imagen=python_imagen or shutil.which('python')
        if not python_imagen:raise RuntimeError('Indica --python-imagen con un Python que incluya Pillow.')
        temporal=tempfile.mkdtemp(prefix='condor-retrato-')
        png=os.path.join(temporal,identificador+'.png')
        try:
            render_retrato_estudio(identificador,temporal,muestras,'PNG')
            destino=os.path.abspath(os.path.join(directorio,identificador+'.webp'))
            codigo="from PIL import Image; import sys; im=Image.open(sys.argv[1]).convert('RGBA'); im.save(sys.argv[2],format='WEBP',quality=94,method=6)"
            env=os.environ.copy();env.pop('PYTHONHOME',None);env.pop('PYTHONPATH',None)
            subprocess.run([python_imagen,'-c',codigo,png,destino],check=True,env=env)
        finally:
            if os.path.isfile(png):os.remove(png)
            os.rmdir(temporal)
    print('RETRATO_GLB_EXPORTADO',identificador,flush=True)


def main():
    parser=argparse.ArgumentParser();parser.add_argument('--preview');parser.add_argument('--solo-condor',action='store_true')
    parser.add_argument('--toda-flota',action='store_true')
    parser.add_argument('--retratos');parser.add_argument('--solo-retratos',action='store_true');parser.add_argument('--muestras',type=int,default=48);parser.add_argument('--python-imagen')
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    for identificador in (list(g.CAZAS) if args.toda_flota else ['NAVE_CONDOR_X'] if args.solo_condor else ['NAVE_CONDOR_X','NAVE_F35']):
        if args.solo_retratos:
            if not args.retratos:raise ValueError('--solo-retratos requiere --retratos DIR')
            retrato_desde_glb(identificador,args.retratos,args.muestras,args.python_imagen)
            continue
        cfg=g.CAZAS[identificador];g.limpiar()
        if identificador=='NAVE_CONDOR_X':
            g.AERODINAMICA['condor']['ala']=[(.48,1.05,-1.75),(.93,.63,-1.87),(1.6,.1,-1.97),(2.45,-.61,-2.02),(3.1,-1.16,-1.95)]
        m=acabados(cfg)
        if identificador=='NAVE_CONDOR_X':crear_condor(m)
        else:g.construir_caza_moderno(m,cfg)
        for o in list(bpy.context.scene.objects):
            if o.type=='MESH' and o.modifiers:
                bpy.context.view_layer.objects.active=o
                for mod in list(o.modifiers):bpy.ops.object.modifier_apply(modifier=mod.name)
        g.fusionar_por_material()
        if identificador=='NAVE_CONDOR_X':tren_aterrizaje(m)
        salida=os.path.join(g.SALIDA,cfg['archivo']+'.glb')
        bpy.context.scene['procedencia']='Diseño y geometría originales del proyecto; refinamiento militar reproducible.'
        bpy.ops.export_scene.gltf(filepath=salida,export_format='GLB',export_apply=True,export_materials='EXPORT',export_extras=True)
        print('MODELO_REFINADO',identificador,os.path.getsize(salida),flush=True)
        if args.preview and identificador=='NAVE_CONDOR_X':
            g.pintar_estudio(list(bpy.context.scene.objects),{**cfg,'color':(.49,.54,.59)})
            render_preview(args.preview)
        if args.retratos:retrato_desde_glb(identificador,args.retratos,args.muestras,args.python_imagen)

if __name__=='__main__':main()
