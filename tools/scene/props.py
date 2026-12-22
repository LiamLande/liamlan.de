"""Packs small Poly Haven (CC0) models into one mesh file and one texture, so that everything lying around the boathouse is a few draw calls.
props.bin: uint32 header length, JSON header, then int16 positions, int8 normals, uint16 uvs (all vertices), uint16 indices."""
import json,numpy as np,meshoptimizer as mo
from PIL import Image
M='/home/user/work/ref/ph/m/'; O=__file__.rsplit('/',3)[0]+'/public/scene/'
# model, tile size, triangles kept, node filter, colour change
grey=lambda c,k=1.:c.mean(2,keepdims=True)*k*np.ones(3)
def lamp(c): return np.clip(grey(c)*np.array([.12,.13,.13])*1.5,0,1)          # black enamel instead of orange
def red(c): l=c.mean(2,keepdims=True); return np.where(c[...,:1]>c[...,2:]*1.8,l*np.array([1.25,.27,.2]),c)
def pump(c): c=c.copy(); s=len(c); c[int(.5*s):int(.94*s),int(.17*s):int(.62*s)]=.09; return c
P=[('life_jacket',512,1500,'',red),('wooden_ladder',512,1300,'',None),('metal_trash_can',512,1700,'!rust',lambda c:c*1.5),('desk_lamp_arm_01',256,2600,'',lamp),
 ('tire_pump',256,1700,'',pump),('bench_vice_01',256,1500,'',None),('metal_toolbox',256,1900,'',None),('garden_hose_wall_mounted_01',256,2600,'',None),
 ('plastic_jerrycan',256,1200,'',None),('wall_clock',256,1100,'!glass',None),('handsaw_wood',256,700,'',None),('hand_truck',256,2600,'',None),
 ('plastic_broom',256,2000,'!bristles',None),('plastic_crate_01',256,3200,'',None),('lifebuoy',256,1500,'',None),('rubber_boots',256,1900,'dirt',None),
 ('Drill_01',256,900,'',None),('combination_wrench',128,450,'',None),('adjustable_wrench',128,700,'',None),('cross_pein_hammer',128,500,'',None),('screwdrivers_02',128,500,'',None)]
W,H=2048,1024; atlas=np.zeros((H,W,3),np.float32); orm=np.zeros((H,W,3),np.float32); used=np.zeros((H//128,W//128),bool)
def spot(n):
    k=n//128
    for x in range(0,W//128-k+1,k):
        for y in range(0,H//128-k+1,k):
            if not used[y:y+k,x:x+k].any(): used[y:y+k,x:x+k]=True; return x*128,y*128
def rot(q,v): u=np.array(q[:3]); return v+2*np.cross(u,np.cross(u,v)+q[3]*v)
T={5123:np.uint16,5125:np.uint32,5126:np.float32}; head={}; V=[[],[],[]]; I=[]; nv=ni=0
for name,size,keep,flt,recolour in P:
    d=M+name+'/'; g=json.load(open(d+name+'.gltf')); raw=open(d+g['buffers'][0]['uri'],'rb').read()
    def acc(i):
        a=g['accessors'][i]; b=g['bufferViews'][a['bufferView']]; n={'SCALAR':1,'VEC2':2,'VEC3':3}[a['type']]
        return np.frombuffer(raw,T[a['componentType']],a['count']*n,b.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,n)
    pos,nor,uv,idx,mat,c=[],[],[],[],None,0
    for nd in g['nodes']:
        if 'mesh' not in nd: continue
        for pr in g['meshes'][nd['mesh']]['primitives']:
            m=g['materials'][pr['material']]; tag=nd['name']+m['name']
            if (flt[1:] in tag if flt.startswith('!') else flt not in tag) or m['name'].endswith('_light') or 'metal_trash_can_lid'==nd['name']: continue
            p,q,t=(acc(pr['attributes'][k]) for k in('POSITION','NORMAL','TEXCOORD_0'))
            if 'rotation' in nd: p,q=rot(nd['rotation'],p),rot(nd['rotation'],q)
            pos.append(p+np.array(nd.get('translation',[0,0,0]))); nor.append(q); uv.append(t); idx.append(acc(pr['indices']).ravel().astype(np.uint32)+c); c+=len(p); mat=mat or m
    pos,nor,uv,idx=np.concatenate(pos).astype(np.float32),np.concatenate(nor).astype(np.float32),np.concatenate(uv),np.concatenate(idx)
    pos-=(pos.min(0)+pos.max(0))/2; pos[:,1]-=pos[:,1].min()       # stands on y = 0, centred
    out=np.zeros_like(idx); n=mo.simplify(out,idx,pos,target_index_count=keep*3,target_error=.03); idx=out[:n]
    if n>keep*3.6: out=np.zeros_like(idx); n=mo.simplify_sloppy(out,idx,pos,target_index_count=keep*3,target_error=.02) or n; idx=out[:n] if out.any() else idx
    u,idx=np.unique(idx,return_inverse=True); pos,nor,uv=pos[u],nor[u],uv[u]
    def tex(key,ref):
        i=g['images'][g['textures'][ref['index']]['source']]['uri']; return np.asarray(Image.open(d+i).convert('RGB').resize((size,size),3),np.float32)/255
    r=mat['pbrMetallicRoughness']; col=tex('d',r['baseColorTexture']); a=tex('r',r['metallicRoughnessTexture'])
    if recolour: col=recolour(col)
    x,y=spot(size); atlas[y:y+size,x:x+size]=col*(.35+.65*a[...,:1]); orm[y:y+size,x:x+size]=a
    s=float(abs(pos).max()); f=np.clip(uv%1.0001,.002,.998)
    V[0].append(np.round(pos/s*32767).astype('<i2')); V[1].append(np.round(nor*127).astype('i1')); V[2].append(np.round((f*size+[x,y])/[W,H]*65535).astype('<u2')); I.append(idx.astype('<u2'))
    head[name]=[nv,len(u),ni,len(idx),round(s,4)]; print(name,len(u),len(idx)//3,'size',np.round(np.ptp(pos,axis=0),2)); nv+=len(u); ni+=len(idx)
h=json.dumps({'nv':nv,'ni':ni,'at':head},separators=(',',':')).encode(); h+=b' '*(-len(h)%4)
q=[np.concatenate(v).tobytes() for v in V]; b=len(h).to_bytes(4,'little')+h+q[0]+q[2]+np.concatenate(I).tobytes()+q[1]
open(O+'props.bin','wb').write(b); print('bin',len(b),'free',(~used).sum())
im=lambda a:Image.fromarray((np.clip(a,0,1)*255+.5).astype(np.uint8))
im(atlas).save(O+'props.webp',quality=80,method=6); im(orm).resize((1024,512),1).save(O+'props_r.webp',quality=75,method=6)
