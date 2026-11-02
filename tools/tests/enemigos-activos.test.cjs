// Valida los recursos hostiles originales que carga el motor, sin necesitar GPU.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const raiz=path.resolve(__dirname,'../../CondorTactico/wwwroot/assets/modelos');
const modelos=[
    ['Enemigo_Ligero','ligero',6.4,8],['Enemigo_Ataque','ataque',7.4,8.3],['Enemigo_Pesado','pesado',8.2,8.6],
    ['Jefe_Interceptor','interceptor',18,16],['Valkiria_Boss','fortaleza',20,20],['Jefe_Orbital','orbital',24,22],
];
function glb(nombre){
    const bytes=fs.readFileSync(path.join(raiz,nombre+'.glb'));
    assert.equal(bytes.readUInt32LE(0),0x46546c67);assert.equal(bytes.readUInt32LE(4),2);assert.equal(bytes.readUInt32LE(8),bytes.length);
    const longitud=bytes.readUInt32LE(12);assert.equal(bytes.readUInt32LE(16),0x4e4f534a);
    const datos=JSON.parse(bytes.subarray(20,20+longitud).toString());assert.equal(bytes.readUInt32LE(24+longitud),0x004e4942);
    return {bytes,datos,bin:bytes.subarray(28+longitud)};
}
function accessor(g,bin,id){
    const a=g.accessors[id],v=g.bufferViews[a.bufferView],n={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type];
    const tam={5121:1,5123:2,5125:4,5126:4}[a.componentType],lectura={5121:'readUInt8',5123:'readUInt16LE',5125:'readUInt32LE',5126:'readFloatLE'}[a.componentType];
    assert(!a.sparse&&v.buffer===0&&n&&tam&&lectura);
    const inicio=(v.byteOffset||0)+(a.byteOffset||0),paso=v.byteStride||n*tam;
    assert(inicio+(a.count-1)*paso+n*tam<=bin.length);
    return Array.from({length:a.count},(_,i)=>Array.from({length:n},(_,j)=>bin[lectura](inicio+i*paso+j*tam)));
}
function proyectar(triangulos,ancho,largo){
    const pixels=new Uint8Array(80*80),escala=72/Math.max(ancho,largo);
    for(const [a,b,c]of triangulos){
        const den=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2]);if(Math.abs(den)<1e-10)continue;
        const x0=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0])*escala+40)),x1=Math.min(79,Math.ceil(Math.max(a[0],b[0],c[0])*escala+40));
        const z0=Math.max(0,Math.floor(Math.min(a[2],b[2],c[2])*escala+40)),z1=Math.min(79,Math.ceil(Math.max(a[2],b[2],c[2])*escala+40));
        for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
            const px=(x+.5-40)/escala,pz=(z+.5-40)/escala;
            const u=((b[2]-c[2])*(px-c[0])+(c[0]-b[0])*(pz-c[2]))/den,v=((c[2]-a[2])*(px-c[0])+(a[0]-c[0])*(pz-c[2]))/den;
            if(u>=-1e-7&&v>=-1e-7&&u+v<=1+1e-7)pixels[z*80+x]=1;
        }
    }return pixels;
}

test('tres drones y tres capitales hostiles tienen identidad mecánica propia, PBR y geometría acotada',()=>{
    const hashes=new Set(),siluetas=[];
    for(const[nombre,familia,ancho,largo]of modelos){
        const{bytes,datos:g,bin}=glb(nombre),boss=largo>=16;
        assert(bytes.length<3*1024*1024,nombre+': menos de3MiB');
        assert(g.buffers.every(b=>!b.uri));assert(g.images.length>=3&&g.images.every(i=>!i.uri&&i.bufferView!==undefined));
        assert(g.materials.length<=10,nombre+': agrupación por material');
        assert(g.materials.every(m=>/^(Hostil_|Emision_|Luz_)/.test(m.name)),nombre+': materiales exclusivos de facción, sin pintura ni cabina del jugador');
        const casco=g.materials.find(m=>m.name==='Hostil_Blindaje_Obsidiana');
        assert(casco?.pbrMetallicRoughness.baseColorTexture&&casco.pbrMetallicRoughness.metallicRoughnessTexture&&casco.normalTexture,nombre+': albedo/ORM/normal');
        const sensor=g.materials.find(m=>m.name==='Luz_Sensor_Carmesi');
        assert(sensor?.emissiveFactor[0]>.3&&sensor.emissiveFactor[1]<.1,nombre+': sensor rojo identificable');
        assert(g.nodes.filter(n=>n.mesh!==undefined).every(n=>n.extras?.familia===familia&&n.extras.modeloOriginal===true));
        const hash=crypto.createHash('sha256'),min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity],triangulos=[];
        let primitivas=0;
        for(const mesh of g.meshes)for(const p of mesh.primitives){
            primitivas++;assert(p.mode===undefined||p.mode===4);
            const pos=accessor(g,bin,p.attributes.POSITION),normal=accessor(g,bin,p.attributes.NORMAL),indices=accessor(g,bin,p.indices).flat();
            assert.equal(pos.length,normal.length);assert.equal(indices.length%3,0);
            for(const v of pos)for(let i=0;i<3;i++){assert(Number.isFinite(v[i]));min[i]=Math.min(min[i],v[i]);max[i]=Math.max(max[i],v[i]);}
            normal.forEach(v=>assert(v.every(Number.isFinite)&&Math.abs(Math.hypot(...v)-1)<.025));
            assert(indices.every(i=>Number.isInteger(i)&&i>=0&&i<pos.length));
            if(p.attributes.TEXCOORD_0!==undefined)assert(accessor(g,bin,p.attributes.TEXCOORD_0).every(v=>v.every(Number.isFinite)));
            hash.update(JSON.stringify(pos));for(let i=0;i<indices.length;i+=3)triangulos.push(indices.slice(i,i+3).map(j=>pos[j]));
        }
        assert(primitivas<=10,nombre+': hasta10drawcalls');
        assert(triangulos.length>=1000&&triangulos.length<=(boss?25000:15000),nombre+': presupuesto de triángulos '+triangulos.length);
        assert(Math.abs(max[0]-min[0]-ancho)<.3,nombre+': envergadura contratada');
        assert(Math.abs(max[2]-min[2]-largo)<.5,nombre+': longitud contratada');
        assert(max[1]-min[1]>.6&&max[1]-min[1]<(boss?7:3),nombre+': altura/vertical coherentes');
        const identidad=hash.digest('hex');assert(!hashes.has(identidad),nombre+': geometría propia');hashes.add(identidad);
        siluetas.push({nombre,pixels:proyectar(triangulos,ancho,largo)});
    }
    for(let i=0;i<siluetas.length;i++)for(let j=i+1;j<siluetas.length;j++){
        let inter=0,union=0;for(let k=0;k<6400;k++){inter+=siluetas[i].pixels[k]&&siluetas[j].pixels[k]?1:0;union+=siluetas[i].pixels[k]||siluetas[j].pixels[k]?1:0;}
        assert(inter/union<.9,`${siluetas[i].nombre}/${siluetas[j].nombre}: siluetas mecánicas distinguibles sin depender del color (${(inter/union).toFixed(3)})`);
    }
});
