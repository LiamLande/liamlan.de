"""Bakes a real tree model into a lit picture, by splatting its triangles as points. Soft overcast light."""
import json,sys,numpy as np
from PIL import Image
CT={5121:np.uint8,5123:np.uint16,5125:np.uint32,5126:np.float32}; NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
rng=np.random.default_rng(1)
def load(a,node):
    d=f'/home/user/work/ref/ph/m/{a}/'; g=json.load(open(d+a+'.gltf')); buf=np.memmap(d+g['buffers'][0]['uri'],np.uint8,'r')
    def acc(i):
        x=g['accessors'][i]; b=g['bufferViews'][x['bufferView']]; o=b.get('byteOffset',0)+x.get('byteOffset',0); n=x['count']*NC[x['type']]
        return np.frombuffer(buf[o:o+n*np.dtype(CT[x['componentType']]).itemsize].tobytes(),CT[x['componentType']]).reshape(-1,NC[x['type']])
    n=next(n for n in g['nodes'] if n.get('name')==node); P=[];N=[];C=[]
    for pr in g['meshes'][n['mesh']]['primitives']:
        idx=acc(pr['indices']).reshape(-1,3); v=acc(pr['attributes']['POSITION']); vn=acc(pr['attributes']['NORMAL']); uk=[k for k in sorted(pr['attributes']) if k.startswith('TEXCOORD')]; uv=acc(pr['attributes'][uk[0]]) if uk else np.full((len(v),2),.5,np.float32)
        m=g['materials'][pr['material']]; t=m['pbrMetallicRoughness']['baseColorTexture']; tr=t.get('extensions',{}).get('KHR_texture_transform',{})
        im=np.asarray(Image.open(d+g['images'][g['textures'][t['index']]['source']]['uri']).convert('RGB'),np.float32)/255
        a0,b0,c0=v[idx[:,0]],v[idx[:,1]],v[idx[:,2]]; ar=np.linalg.norm(np.cross(b0-a0,c0-a0),axis=1)/2
        k=np.maximum(1,np.minimum(400,np.ceil(ar/SP**2*1.6))).astype(int); w=np.repeat(np.arange(len(idx)),k)
        r=rng.random((len(w),2),np.float32); f=r.sum(1)>1; r[f]=1-r[f]
        if (k==1).all(): r[:]=1/3
        r3=np.c_[1-r.sum(1),r]; mix=lambda q:(q[idx[w]]*r3[...,None]).sum(1)
        P.append(mix(v)); N.append(mix(vn)); u=mix(uv)*np.array(tr.get('scale',[1,1]))+np.array(tr.get('offset',[0,0]))
        C.append(im[(u[:,1]%1*im.shape[0]).astype(int)%im.shape[0],(u[:,0]%1*im.shape[1]).astype(int)%im.shape[1]]**2.2)
    P,N,C=np.concatenate(P).astype(np.float32),np.concatenate(N).astype(np.float32),np.concatenate(C).astype(np.float32)
    return P,N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-6),C
def bake(a,node,out,H=1024,W=512,ss=2):
    global SP
    top=max(json.load(open(f'/home/user/work/ref/ph/m/{a}/{a}.gltf'))['accessors'][p['attributes']['POSITION']]['max'][1] for n in json.load(open(f'/home/user/work/ref/ph/m/{a}/{a}.gltf'))['nodes'] if n.get('name')==node for p in json.load(open(f'/home/user/work/ref/ph/m/{a}/{a}.gltf'))['meshes'][n['mesh']]['primitives'])
    SP=top/(H*ss)
    P,N,C=load(a,node); L=np.zeros(len(P),np.float32); T=0; cell=top/420
    for i in range(36):
        z=(i+.5)/36; t=i*2.39996; s=(1-z*z)**.5; d=np.array([s*np.cos(t),z,s*np.sin(t)],np.float32)
        x=np.cross([0,1,0],d); x/=np.linalg.norm(x); y=np.cross(d,x)
        u=((P@x)/cell).astype(int); v=((P@y)/cell).astype(int); u-=u.min(); v-=v.min(); q=P@d; k=u*(v.max()+1)+v
        zb=np.full(k.max()+1,-1e9,np.float32); np.maximum.at(zb,k,q)
        vis=np.exp(-np.maximum(0,zb[k]-q-cell*2)/(top*.035)); w=(1+2*z)/3; T+=w*.5
        L+=vis*w*(.35+.65*np.abs(N@d))*.75
    L/=T
    h,w=H*ss,W*ss; half=max(np.percentile(np.abs(P[:,0]),99.97),top*.02)*1.03
    u=((P[:,0]/half*.5+.5)*w).astype(int); v=((1-P[:,1]/top*.995)*h).astype(int); ok=(u>=0)&(u<w)&(v>=0)&(v<h)
    u,v,q,c=u[ok],v[ok],P[ok,2],(C*L[:,None])[ok]; o=np.argsort(q,kind='stable'); k=(v*w+u)[o]
    img=np.zeros((h*w,4),np.float32); img[k,:3]=c[o]; img[k,3]=1
    img=img.reshape(h,w,4).reshape(H,ss,W,ss,4).mean((1,3)); al=img[...,3:]; rgb=img[...,:3]/np.maximum(al,1e-4)
    # bleed colour outwards so edges do not go dark in the mipmaps
    f=(al>.02).astype(np.float32); acc=rgb*f; 
    for r in (1,2,4,8,16,32,64):
        s=sum(np.roll(acc,(dy*r,dx*r),(0,1)) for dy in(-1,0,1) for dx in(-1,0,1)); n=sum(np.roll(f,(dy*r,dx*r),(0,1)) for dy in(-1,0,1) for dx in(-1,0,1))
        m=(f==0)&(n>0); acc=np.where(m,s/np.maximum(n,1e-6),acc); f=np.where(m,1,f)
    np.savez_compressed(out,rgb=acc.astype(np.float16),a=al[...,0].astype(np.float16),w=2*half,h=top); print(node,len(P),round(2*half,2),round(top,2),acc[al[...,0]>.5].mean(0))
if __name__=='__main__': bake(sys.argv[1],sys.argv[2],sys.argv[3])
