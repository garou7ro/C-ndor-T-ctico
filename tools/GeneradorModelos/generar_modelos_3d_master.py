# ==============================================================================
# PROYECTO: CÓNDOR TÁCTICO 3D - GENERADOR DE MODELOS 3D MASTER GLB (BLENDER 4.3+)
# La flota del jugador se delega a generar_flota_futurista.py (16 naves).
# La flota hostil se delega a generar_flota_enemiga.py (3 drones y 3 capitales).
# Este módulo conserva los objetos y recursos tácticos independientes.
# ==============================================================================

import bpy
import math
import os
import importlib.util
import sys
sys.dont_write_bytecode = True

# Única fuente de verdad: el juego carga los GLB desde wwwroot (la compilación los copia a bin)
PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
WWWROOT_MODELOS = os.path.join(PROJECT_ROOT, "CondorTactico", "wwwroot", "assets", "modelos")
os.makedirs(WWWROOT_MODELOS, exist_ok=True)


def limpiar_escena():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for mesh in list(bpy.data.meshes):
        bpy.data.meshes.remove(mesh, do_unlink=True)
    for mat in list(bpy.data.materials):
        bpy.data.materials.remove(mat, do_unlink=True)
    for img in list(bpy.data.images):
        bpy.data.images.remove(img, do_unlink=True)


# ==============================================================================
# GESTIÓN DE MATERIALES PBR PROFESIONALES (BLENDER 4.3+ PRINCIPLED BSDF)
# ==============================================================================
def crear_mat(nombre, color_base, metalico=0.5, rugosidad=0.3, emision_color=(0, 0, 0, 1), emision_fuerza=0.0):
    mat = bpy.data.materials.new(name=nombre)
    mat.use_nodes = True
    p = mat.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = color_base
    p.inputs['Metallic'].default_value = metalico
    p.inputs['Roughness'].default_value = rugosidad
    if 'Emission Color' in p.inputs:
        p.inputs['Emission Color'].default_value = emision_color
        p.inputs['Emission Strength'].default_value = emision_fuerza
    return mat


# ==============================================================================
# UTILIDADES GEOMÉTRICAS B-MESH DE ALTA PRECISIÓN
# ==============================================================================
def exportar_glb(nombre_base):
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(WWWROOT_MODELOS, f"{nombre_base}.glb"),
        export_format='GLB',
        use_selection=False,
        export_apply=True,
        export_materials='EXPORT'
    )
    tam = os.path.getsize(os.path.join(WWWROOT_MODELOS, f"{nombre_base}.glb"))
    print(f"[EXPORTADO GLB MASTER] {nombre_base}.glb -> {tam:,} bytes")


# ==============================================================================
# OBJETOS Y RECURSOS
# ==============================================================================
def construir_asteroide_volcanico():
    limpiar_escena()
    mat_ast = crear_mat("Mat_Asteroide", (0.35, 0.30, 0.28, 1.0), metalico=0.15, rugosidad=0.85,
                        emision_color=(1.0, 0.35, 0.05, 1.0), emision_fuerza=2.0)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4, radius=1.0)
    ast = bpy.context.active_object
    mesh = ast.data
    for v in mesh.vertices:
        p = v.co.copy()
        l = p.length
        if l > 0.001:
            u = p / l
            deform = 0.22 * math.sin(u.x * 3.0) * math.cos(u.y * 3.5) + 0.12 * math.sin(u.z * 5.0)
            v.co = p * (1.0 + deform)
    mesh.update()
    ast.scale = (1.3, 1.1, 0.95)
    bpy.ops.object.transform_apply(scale=True)
    ast.data.materials.append(mat_ast)
    bpy.ops.object.shade_smooth()
    exportar_glb("Asteroide_Volcanico")


def construir_items_y_recursos():
    # Item Escudo
    limpiar_escena()
    mat_shield = crear_mat("Mat_Shield_Core", (0.0, 0.88, 1.0, 1.0), metalico=0.2, rugosidad=0.15,
                           emision_color=(0.0, 0.85, 1.0, 1.0), emision_fuerza=3.5)
    mat_ring = crear_mat("Mat_Shield_Ring", (0.8, 0.95, 1.0, 1.0), metalico=0.6, rugosidad=0.2,
                         emision_color=(0.0, 0.65, 0.95, 1.0), emision_fuerza=2.0)
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.75, depth=0.35)
    core_s = bpy.context.active_object
    core_s.data.materials.append(mat_shield)
    bpy.ops.mesh.primitive_torus_add(major_radius=1.1, minor_radius=0.11)
    ring1 = bpy.context.active_object
    ring1.data.materials.append(mat_ring)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.95, minor_radius=0.07)
    ring2 = bpy.context.active_object
    ring2.rotation_euler = (math.radians(90), 0, 0)
    bpy.ops.object.transform_apply(rotation=True)
    ring2.data.materials.append(mat_ring)
    exportar_glb("Item_Escudo")

    # Item Reparación
    limpiar_escena()
    mat_rep = crear_mat("Mat_Rep_Core", (0.05, 0.95, 0.42, 1.0), metalico=0.2, rugosidad=0.18,
                        emision_color=(0.05, 0.95, 0.42, 1.0), emision_fuerza=3.5)
    mat_rep_frame = crear_mat("Mat_Rep_Frame", (0.85, 1.0, 0.90, 1.0), metalico=0.5, rugosidad=0.22,
                              emision_color=(0.05, 0.75, 0.35, 1.0), emision_fuerza=1.5)
    bpy.ops.mesh.primitive_cube_add(size=0.9)
    c1 = bpy.context.active_object
    c1.scale = (1.5, 0.45, 0.45)
    bpy.ops.object.transform_apply(scale=True)
    c1.data.materials.append(mat_rep)
    bpy.ops.mesh.primitive_cube_add(size=0.9)
    c2 = bpy.context.active_object
    c2.scale = (0.45, 1.5, 0.45)
    bpy.ops.object.transform_apply(scale=True)
    c2.data.materials.append(mat_rep)
    bpy.ops.mesh.primitive_torus_add(major_radius=1.1, minor_radius=0.08)
    halo = bpy.context.active_object
    halo.data.materials.append(mat_rep_frame)
    exportar_glb("Item_Reparacion")

    # Misil Táctico
    limpiar_escena()
    mat_misil = crear_mat("Mat_Misil", (0.85, 0.88, 0.92, 1.0), metalico=0.6, rugosidad=0.25)
    mat_ojiva = crear_mat("Mat_Ojiva", (1.0, 0.18, 0.22, 1.0), metalico=0.3, rugosidad=0.2,
                          emision_color=(0.95, 0.12, 0.15, 1.0), emision_fuerza=1.5)
    mat_llama = crear_mat("Mat_Llama", (1.0, 0.52, 0.06, 1.0), metalico=0.1, rugosidad=0.1,
                          emision_color=(1.0, 0.52, 0.06, 1.0), emision_fuerza=5.0)
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.12, depth=1.6)
    misil = bpy.context.active_object
    misil.rotation_euler = (math.radians(90), 0, 0)
    bpy.ops.object.transform_apply(rotation=True)
    misil.data.materials.append(mat_misil)

    bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.12, depth=0.48, location=(0, 1.04, 0))
    punta = bpy.context.active_object
    punta.rotation_euler = (math.radians(-90), 0, 0)
    bpy.ops.object.transform_apply(rotation=True)
    punta.data.materials.append(mat_ojiva)

    bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.10, depth=0.55, location=(0, -1.05, 0))
    ll = bpy.context.active_object
    ll.name = "propulsor"
    ll.rotation_euler = (math.radians(90), 0, 0)
    bpy.ops.object.transform_apply(rotation=True)
    ll.data.materials.append(mat_llama)
    exportar_glb("Misil_Tactico")


def main():
    print("=== INICIANDO CONSTRUCCIÓN MASTER DE MODELOS 3D (BLENDER 4.3+) ===")
    ruta_hostiles = os.path.join(os.path.dirname(__file__), "generar_flota_enemiga.py")
    spec_hostiles = importlib.util.spec_from_file_location("flota_enemiga", ruta_hostiles)
    hostiles = importlib.util.module_from_spec(spec_hostiles)
    spec_hostiles.loader.exec_module(hostiles)
    for identificador in hostiles.FLOTA:
        hostiles.construir(identificador)
    construir_asteroide_volcanico()
    construir_items_y_recursos()
    ruta = os.path.join(os.path.dirname(__file__), "generar_flota_futurista.py")
    spec = importlib.util.spec_from_file_location("flota_futurista", ruta)
    cazas = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(cazas)
    for identificador in cazas.CAZAS:
        cazas.construir(identificador)
    print("=== TODOS LOS MODELOS 3D MASTER HAN SIDO EXPORTADOS CON ÉXITO ===")


if __name__ == "__main__":
    main()
