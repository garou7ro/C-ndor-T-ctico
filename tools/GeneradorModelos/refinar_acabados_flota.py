"""Acabado aeronáutico común para los 16 GLB del jugador.

Python con Pillow; no requiere Blender para este paso. Conserva byte por byte
los bufferViews de geometría, índices, normales, UV y jerarquías. Solo modifica
materiales y las imágenes PBR embebidas. Las siluetas y anclajes no se regeneran.
Los retratos se producen después, importando estos GLB con refinar_flota_militar.py.
"""
import argparse
import hashlib
import io
import json
import os
import struct
import tempfile
from PIL import Image, ImageOps, ImageStat, ImageDraw, ImageFont

RAIZ=os.path.abspath(os.path.join(os.path.dirname(__file__),'../..'))
MODELOS={
    'NAVE_CONDOR_X':'Condor_X','NAVE_F35':'F35_Lightning_II','NAVE_F22':'F22_Raptor','NAVE_B2':'B2_Spirit',
    'NAVE_HALCON':'Saeta','NAVE_VIBORA':'Ofidio','NAVE_TITAN':'Bastion','NAVE_VALKIRIA':'Serafin',
    'NAVE_F15EX':'F15EX_Eagle_II','NAVE_F16V':'F16V_Viper','NAVE_FA18E':'FA18E_Super_Hornet','NAVE_RAFALE':'Rafale_C',
    'NAVE_TYPHOON':'Eurofighter_Typhoon','NAVE_GRIPEN_E':'Gripen_E','NAVE_SU57':'Su57_Felon','NAVE_J20':'J20_Mighty_Dragon'
}
ACABADO='Aeronáutico satinado; materiales originales, geometría e IDs preservados.'


def cargar(ruta):
    datos=open(ruta,'rb').read()
    if datos[:4]!=b'glTF' or struct.unpack_from('<I',datos,4)[0]!=2:raise ValueError('Se requiere GLB 2')
    n=struct.unpack_from('<I',datos,12)[0]
    doc=json.loads(datos[20:20+n]);inicio=20+n
    longitud,tipo=struct.unpack_from('<II',datos,inicio)
    if tipo!=0x004E4942:raise ValueError('Falta chunk BIN')
    return doc,datos[inicio+8:inicio+8+longitud],len(datos)


def fuente_imagen(doc,indice):
    return doc['textures'][indice]['source']


def imagen_png(contenido,rol):
    im=Image.open(io.BytesIO(contenido)).convert('RGBA')
    if max(im.size)>1024:raise ValueError('El refinamiento no admite ampliar el presupuesto de texturas')
    if rol=='albedo':
        gris=ImageOps.grayscale(im);media=ImageStat.Stat(gris).mean[0]
        # Pintura neutral. Las juntas conservan relieve, con menor contraste que
        # el panelado negro del prototipo; la variación fina sigue siendo propia.
        lut=[round(max(165,min(224,202+(v-media)*.46))) for v in range(256)]
        tono=gris.point(lut);im=Image.merge('RGBA',(tono,tono,tono,im.getchannel('A')))
    elif rol=='orm':
        r,g,b,a=im.split();media=ImageStat.Stat(g).mean[0]
        g=g.point([round(max(128,min(178,145+(v-media)*.34))) for v in range(256)])
        b=Image.new('L',im.size,41)
        im=Image.merge('RGBA',(r,g,b,a))
    salida=io.BytesIO();im.save(salida,format='PNG',optimize=True)
    return salida.getvalue()


def huella_geometria(doc,binario):
    vistas=set()
    for mesh in doc['meshes']:
        for p in mesh['primitives']:
            accesores=list(p.get('attributes',{}).values())+([p['indices']] if 'indices' in p else [])
            for i in accesores:vistas.add(doc['accessors'][i]['bufferView'])
    h=hashlib.sha256()
    for i in sorted(vistas):
        v=doc['bufferViews'][i];h.update(binario[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']])
    h.update(json.dumps(doc.get('nodes'),sort_keys=True,separators=(',',':')).encode())
    return h.hexdigest()


def refinar(ruta):
    doc,binario,antes_bytes=cargar(ruta);antes=huella_geometria(doc,binario)
    # No volver a comprimir el contraste de las texturas en ejecuciones sucesivas.
    if doc.get('asset',{}).get('extras',{}).get('acabado')==ACABADO:
        return {'archivo':os.path.basename(ruta),'bytesAntes':antes_bytes,'bytesDespues':antes_bytes,
                'geometriaSHA256':antes,'geometriaConservada':True,'materiales':len(doc['materials']),'yaRefinado':True}
    modificaciones={}
    for material in doc['materials']:
        nombre=material.get('name','');p=material.setdefault('pbrMetallicRoughness',{})
        if nombre.startswith('Casco_'):
            p['baseColorFactor']=[1,1,1,1];p['metallicFactor']=1;p['roughnessFactor']=1
            for tipo,llave in [('albedo','baseColorTexture'),('orm','metallicRoughnessTexture')]:
                imagen=fuente_imagen(doc,p[llave]['index']);vista=doc['images'][imagen]['bufferView'];v=doc['bufferViews'][vista]
                if vista not in modificaciones:modificaciones[vista]=imagen_png(binario[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']],tipo)
            if 'normalTexture' in material:material['normalTexture']['scale']=.17
        else:
            if nombre.startswith('Canopy_'):color,metal,rough=(.006,.010,.015),.26,.095
            elif nombre.startswith('Metal_'):color,metal,rough=(.22,.24,.26),.40,.52
            elif nombre.startswith('Panel_Cavidad'):color,metal,rough=(.012,.015,.019),.05,.78
            elif nombre.startswith('Radomo_'):color,metal,rough=(.16,.18,.20),.08,.69
            elif nombre.startswith('Trim_'):color,metal,rough=(.57,.60,.63),.13,.60
            elif nombre.startswith('Panel_Ceramica'):color,metal,rough=(.29,.32,.35),.12,.62
            elif nombre.startswith('Emision_'):color,metal,rough=(.10,.035,.011),.15,.63
            elif nombre.startswith('Luz_'):color,metal,rough=(.10,.12,.14),.12,.64
            else:color,metal,rough=(.09,.105,.12),.16,.66
            p['baseColorFactor']=[*color,1];p['metallicFactor']=metal;p['roughnessFactor']=rough
        if nombre.startswith('Emision_'):material['emissiveFactor']=[.018,.005,.0015]
        elif 'emissiveFactor' in material:material['emissiveFactor']=[0,0,0]
        extensiones=material.get('extensions',{})
        if 'KHR_materials_emissive_strength' in extensiones:extensiones['KHR_materials_emissive_strength']['emissiveStrength']=1
    # Reempaquetar cada vista conservando intactos todos los bytes de geometría.
    destino=bytearray()
    for indice,vista in enumerate(doc['bufferViews']):
        while len(destino)%4:destino.append(0)
        inicio=vista.get('byteOffset',0);contenido=modificaciones.get(indice,binario[inicio:inicio+vista['byteLength']])
        vista['byteOffset']=len(destino);vista['byteLength']=len(contenido);destino.extend(contenido)
    doc['buffers'][0]['byteLength']=len(destino)
    doc.setdefault('asset',{}).setdefault('extras',{})['acabado']=ACABADO
    despues=huella_geometria(doc,destino)
    if antes!=despues:raise RuntimeError('Se intentó alterar geometría o jerarquía')
    texto=json.dumps(doc,separators=(',',':'),ensure_ascii=False).encode();texto+=b' '*((-len(texto))%4)
    destino+=b'\0'*((-len(destino))%4)
    paquete=struct.pack('<III',0x46546C67,2,12+8+len(texto)+8+len(destino))+struct.pack('<II',len(texto),0x4E4F534A)+texto+struct.pack('<II',len(destino),0x004E4942)+destino
    temporal=None
    try:
        with tempfile.NamedTemporaryFile(suffix='.glb',delete=False) as archivo:
            temporal=archivo.name;archivo.write(paquete)
        os.replace(temporal,ruta)
    finally:
        if temporal and os.path.isfile(temporal):os.remove(temporal)
    return {'archivo':os.path.basename(ruta),'bytesAntes':antes_bytes,'bytesDespues':len(paquete),'geometriaSHA256':despues,'geometriaConservada':True,'materiales':len(doc['materials'])}


def lamina_retratos(ruta):
    """Lámina de verificación; compone los retratos, no altera los assets del juego."""
    fondo=Image.new('RGBA',(1440,1110),(15,23,31,255));dibujo=ImageDraw.Draw(fondo)
    try:
        fuente=ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf',18)
        titulo=ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf',28)
    except OSError:fuente=titulo=ImageFont.load_default()
    dibujo.text((30,22),'FLOTA · TITANIO SATINADO',font=titulo,fill=(214,224,230))
    for i,(identificador,archivo) in enumerate(MODELOS.items()):
        x=(i%4)*360;y=80+(i//4)*250
        dibujo.rounded_rectangle((x+12,y+5,x+348,y+240),radius=6,fill=(21,31,40))
        with Image.open(os.path.join(RAIZ,'CondorTactico','wwwroot','assets','flota',identificador+'.webp')) as im:
            retrato=im.convert('RGBA').resize((336,224),Image.Resampling.LANCZOS)
            fondo.alpha_composite(retrato,(x+12,y))
        nombre=archivo.replace('_',' ')
        dibujo.text((x+26,y+210),f'{i+1:02d}  {nombre}',font=fuente,fill=(189,204,214))
    dibujo.text((30,1080),'16 modelos del juego · retratos generados desde los GLB finales',font=fuente,fill=(139,158,171))
    destino=os.path.abspath(ruta);os.makedirs(os.path.dirname(destino),exist_ok=True)
    fondo.convert('RGB').save(destino)


def main():
    parser=argparse.ArgumentParser();parser.add_argument('ids',nargs='*');parser.add_argument('--informe');parser.add_argument('--lamina')
    args=parser.parse_args();resultados=[]
    for identificador in args.ids or MODELOS:
        if identificador not in MODELOS:raise ValueError('Aeronave no reconocida: '+identificador)
        ruta=os.path.join(RAIZ,'CondorTactico','wwwroot','assets','modelos',MODELOS[identificador]+'.glb')
        r=refinar(ruta);resultados.append({'id':identificador,**r});print(json.dumps(resultados[-1],ensure_ascii=False),flush=True)
    if args.informe:
        with open(args.informe,'w',encoding='utf8') as archivo:json.dump(resultados,archivo,ensure_ascii=False,indent=2)
    if args.lamina:lamina_retratos(args.lamina)

if __name__=='__main__':main()
