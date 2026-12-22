"""Turns the downloaded source files into the small files in public/scene. Reads downloads from R below; ph/ holds Poly Haven (CC0) models, textures and HDRs, *.npz the Geonorge heights."""
import sys,numpy as np; sys.path.insert(0,__file__.rsplit('/',1)[0]); import hdr
from PIL import Image
R='/home/user/work/ref/'; O=__file__.rsplit('/',3)[0]+'/public/scene/'; rng=np.random.default_rng(7); only=sys.argv[1:]
want=lambda n: not only or n in only
enc=lambda c:(np.clip(c,0,1)**(1/2.2)*255+.5).astype(np.uint8)
if want('sky'):
    a=hdr.read(R+'ph/soil_4k.hdr')[:1080]; g=a.mean(2,keepdims=True); a=(g+(a-g)*.45)/np.median(g[300:1000]); up=(1023.5-np.arange(1080))[:,None,None]/1024*90 # degrees above the horizon
    def blur(x,s):
        k=np.exp(-.5*(np.arange(-3*s,3*s+1)/s)**2); k/=k.sum(); x=np.pad(x,((3*s,3*s),(0,0)),'edge'); f=lambda v,n:np.fft.irfft(np.fft.rfft(v,axis=n)*np.fft.rfft(np.r_[k[3*s:],np.zeros(v.shape[n]-len(k)),k[:3*s]])[(slice(None),None) if n==0 else (None,slice(None))],v.shape[n],axis=n)
        return f(f(x,0)[3*s:-3*s],1)
    # Deepen the cloud layers, cool the shadows, and let the overcast thin out to a pale band above the hills.
    l=np.log(np.maximum(g[...,0]/np.median(g[300:1000]),.05)); wide=blur(l,150); mid=blur(l,24); m=(wide*.9+(mid-wide)*2.1+(l-mid)*1.5)[...,None]; a=a*np.exp(m-l[...,None])*np.interp(up,[0,12,35,90],[1.0,.97,.86,.72])
    t=np.clip(a.mean(2,keepdims=True),0,1); a=a*(np.array([.88,.98,1.13])*(1-t)+np.array([.97,1,1.05])*t)
    band=np.exp(-(np.maximum(up-2.5,0)/4.5)**2); a=a*(1-.62*band)+np.array([1.02,1.06,1.11])*.62*band*np.clip(.8+.25*np.exp(wide[...,None]),.8,1.15)
    a=np.where(a>1.5,1.5+(a-1.5)*.5,a); print('sky pct',np.percentile(a,[1,50,95,99.9,100]),'horizon',a[985:1015].mean((0,1))); Image.fromarray(enc(a/3.2)).save(O+'sky.webp',quality=90,method=6)
if want('trees'):
    A=np.zeros((2048,2048,4),np.uint8); meta=[]
    G={0:(1.5,.62),1:(1.55,.62),2:(1.7,.7),3:(1.7,.7),4:(1.9,.8),5:(1.5,.62),6:(1.75,.75),7:(1.8,.8)}
    for i in range(8):
        d=np.load(R+f'ph/imp/{i}.npz'); c=d['rgb'].astype(np.float32); l=c.mean(2,keepdims=True); gain,sat=G[i]; c=(l+(c-l)*sat)*gain*np.array([.95,1,1.06]); x,y=i%4*512,i//4*1024
        A[y:y+1024,x:x+512,:3]=enc(c); al=np.clip(d['a'].astype(np.float32)*1.25,0,1); al[:,:3]=al[:,-3:]=0; al[:3]=0; A[y:y+1024,x:x+512,3]=al*255; meta.append([round(float(d['w']),2),round(float(d['h']),2)])
    im=Image.fromarray(A); im.save(O+'trees.webp',quality=82,alpha_quality=85,method=6,exact=True); print('trees',meta)
if want('waves'):
    n=512; k=np.fft.fftfreq(n,1/n); kx,ky=np.meshgrid(k,k); m=np.hypot(kx,ky); m[0,0]=1; ang=np.arctan2(ky,kx)
    # Short wind ripples, mostly travelling one way, with a wide spread of directions.
    S=np.exp(-(5/m)**2)*m**-3.7*np.exp(-(m/90)**2)*(.07+np.cos(ang)**4); H=np.fft.ifft2(np.sqrt(S)*(rng.normal(size=(n,n))+1j*rng.normal(size=(n,n))))
    h=H.real; F=np.fft.fft2(h); sx=np.fft.ifft2(1j*kx*F).real; sy=np.fft.ifft2(1j*ky*F).real; s=np.stack([sx/sx.std(),sy/sx.std(),h/h.std()],2)
    Image.fromarray(np.clip(127.5+s*36,0,255).astype(np.uint8)).save(O+'waves.webp',quality=92,method=6)
if want('mats'):
    def tex(n,m,s=1024): return np.asarray(Image.open(f'{R}ph/t/{n}_{m}_2k.jpg').convert('RGB').resize((s,s),3),np.float32)/255
    def put(a,name,q=82): Image.fromarray((np.clip(a,0,1)*255+.5).astype(np.uint8)).save(O+name,quality=q,method=6)
    def col(src,name,target,contrast=1.,sat=1.,s=1024):
        c=tex(src,'d',s)**2.2; l=c.mean(2,keepdims=True); c=l+(c-l)*sat; c=c/c.mean((0,1)); c=1+(c-1)*contrast; t=(np.array(target)/255)**2.2
        put(np.clip(c*t,0,1)**(1/2.2),name+'.webp')
    for src,name,t,k,sa in [('weathered_planks','redwall',(138,54,46),.75,.25),('planks_brown_10','redsiding',(130,50,43),.8,.25),('asphalt_04','asphalt',(92,90,88),1.5,1),('forrest_ground_01','grass',(92,104,52),1.1,1.15),('gravel_floor_02','gravel',(118,114,110),1.3,1),('wood_planks_grey','deck',(134,130,122),.9,1)]:
        col(src,name,t,k,sa); put(tex(src,'n',1024),name+'_n.webp',85)
if want('land'):
    near=np.load(R+'site.npz'); mid=np.load(R+'mid.npz'); far=np.load(R+'dem.npz') # 10, 25 and 110 m between points
    def fields(d):
        z=d['z']; t=d['t']; w=((t=='InnsjøRegulert')|((t=='None')&(abs(z-150)<.6))).astype(float); return z,w,(t=='Skog').astype(float),(t=='DyrketMark').astype(float)
    def samp(d,f,e,n):
        s=len(d['z']); x=np.clip((e-d['e0'])/d['step'],0,s-1.001); y=np.clip((n-d['n0'])/d['step'],0,s-1.001); i,j=x.astype(int),y.astype(int); u,v=x-i,y-j
        return [(q[j,i]*(1-u)+q[j,i+1]*u)*(1-v)+(q[j+1,i]*(1-u)+q[j+1,i+1]*u)*v for q in f]
    # The real boathouse on the east shore, facing Tronoya. The dock points a little north of west.
    E0,N0=577651,7030629; f=np.array([-.965,.262]); left=np.array([-f[1],f[0]])
    ff,fm,fn=fields(far),fields(mid),fields(near)
    noise=lambda x,z,s:np.sin(x/s+1.3*np.sin(z/s*.7))*np.cos(z/s*1.1+np.sin(x/s*.6))
    def ground(x,z):
        e=E0+f[0]*z+left[0]*x; n=N0+f[1]*z+left[1]*x; v=samp(far,ff,e,n)
        for d,fd in ((mid,fm),(near,fn)):
            m=(len(d['z'])-1)*d['step']; k=np.clip(np.minimum.reduce([e-d['e0'],n-d['n0'],d['e0']+m-e,d['n0']+m-n])/150,0,1); v=[p*k+q*(1-k) for p,q in zip(samp(d,fd,e,n),v)]
        h,w,s,g=v
        h=(h-150)*1.15+(.5-w)*3
        # The yard, its bank and the open water in front of it are set by hand.
        bank=13+1.3*noise(x+9,x*0+3,17)+np.maximum(0,np.abs(x)-45)*-.02; yard=np.where(z<bank-2.2,0,np.maximum(-3,-(z-bank+2.2)*.27)); yard=np.where((np.abs(x)>17)&(z<bank-2.2),.12*np.minimum(4,np.abs(x)-17)+.12*noise(x,z,5),yard)
        r=np.clip((np.hypot(x/1.25,(z+4))-46)/34,0,1); r=r*r*(3-2*r); h=yard*(1-r)+h*r; s=s*(r>.55); g=g*(r>.9)
        lane=(np.abs(x-5)<14)&(z>16)&(z<330); h=np.where(lane,np.minimum(h,-2.5),h); return h,s,g
    N=257; u=np.linspace(-1,1,N); ax=np.sign(u)*(np.abs(u)*70+np.abs(u)**3.2*1530); X,Z=np.meshgrid(ax,ax); h,s,g=ground(X,Z+120*0)
    print('lane',np.round(ground(np.full(8,5.),np.linspace(5,330,8))[0],1),'behind',np.round(ground(np.zeros(6),np.linspace(-10,-400,6))[0],1))
    q=np.clip((h+10)/400*65535,0,65535).astype('<u2'); mask=np.stack([(s*255).astype(np.uint8),(g*255).astype(np.uint8)],2)
    T=[]
    def scatter(n,rmax,rmin,kind,keep):
        a=rng.random(n)*6.2832; r=np.sqrt(rng.random(n)*(rmax**2-rmin**2)+rmin**2); x,z=r*np.cos(a),r*np.sin(a); H,S,G=ground(x,z); m=keep(H,S,G,x,z); T.append(np.c_[x[m],H[m],z[m],kind(m.sum(),H[m],x[m],z[m])])
    def conif(n,H,x,z):
        sp=rng.choice([0,5,2,3,1,4],n,p=[.16,.07,.4,.27,.04,.06]); ht=np.where(np.isin(sp,[2,3]),rng.uniform(8,19,n),rng.uniform(13,20,n)); lf=rng.random(n)<np.clip(.55-H/45,.06,.5); return np.c_[np.where(lf,6,sp),np.where(lf,rng.uniform(5,10,n),ht)]
    island=lambda x,z:(x>18)&(x<115)&(z>75)&(z<135)
    def pines(n,H,x,z): sp=rng.choice([4,7,0,2],n,p=[.55,.2,.15,.1]); return np.c_[sp,np.where(sp==7,rng.uniform(7,11,n),rng.uniform(12,18,n))]
    clear=lambda x,z:(np.abs(x)>19)|(z<-19)
    scatter(60000,1100,330,conif,lambda H,S,G,x,z:(H>.6)&(S>.45))
    scatter(34000,330,24,conif,lambda H,S,G,x,z:(H>.7)&(S>.4)&clear(x,z)&~island(x,z))
    scatter(9000,210,40,pines,lambda H,S,G,x,z:(H>.35)&island(x,z)&(rng.random(len(x))<.5))
    shrub=lambda n,H,x,z:np.c_[np.full(n,6),rng.uniform(2.2,5.5,n)]
    scatter(60000,900,45,shrub,lambda H,S,G,x,z:(H>.1)&(H<1.6)&(rng.random(len(x))<.5))
    edge=lambda n,H,x,z:np.c_[rng.choice([6,2,3],n,p=[.6,.2,.2]),rng.uniform(1.6,5,n)]
    scatter(5200,95,20,edge,lambda H,S,G,x,z:(H>.05)&(z<-14)&(rng.random(len(x))<np.where(S>.4,.55,np.where(z<-19,.35,0))))
    t=np.concatenate(T).astype('<f4'); t=t[np.argsort(-np.hypot(t[:,0],t[:,2]-30))]; print('trees',len(t),[int((t[:,3]==i).sum()) for i in range(8)])
    lim=np.array([1600,300,1600,8,24],float)
    p=np.c_[np.round(t[:,0]/1600*32767),np.round(t[:,1]*50),np.round(t[:,2]/1600*32767),t[:,3]*2+(rng.random(len(t))<.5),np.round(t[:,4]*100)].astype('<i2')
    open(O+'land.bin','wb').write(q.tobytes()+mask.tobytes()+p.tobytes())
    im=np.clip(120+h*2,0,255); im=np.stack([im]*3,2); im[h<-.6]=[40,90,200]; I=Image.fromarray(im.astype(np.uint8)[::-1,::-1]); I.resize((771,771),0).save(R+'grid.png')
