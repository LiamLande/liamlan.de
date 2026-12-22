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
if want('trees'): import trees; trees.build(O)
if want('waves'):
    n=512; k=np.fft.fftfreq(n,1/n); kx,ky=np.meshgrid(k,k); m=np.hypot(kx,ky); m[0,0]=1; ang=np.arctan2(ky,kx)
    # Short wind ripples, mostly travelling one way, with a wide spread of directions.
    S=np.exp(-(5/m)**2)*m**-3.7*np.exp(-(m/90)**2)*(.07+np.cos(ang)**4); H=np.fft.ifft2(np.sqrt(S)*(rng.normal(size=(n,n))+1j*rng.normal(size=(n,n))))
    h=H.real; F=np.fft.fft2(h); sx=np.fft.ifft2(1j*kx*F).real; sy=np.fft.ifft2(1j*ky*F).real; s=np.stack([sx/sx.std(),sy/sx.std(),h/h.std()],2)
    Image.fromarray(np.clip(127.5+s*36,0,255).astype(np.uint8)).save(O+'waves.webp',quality=92,method=6)
if want('mats') or want('wood'):
    def tex(n,m,s=1024): return np.asarray(Image.open(f'{R}ph/t/{n}_{m}_2k.jpg').convert('RGB').resize((s,s),3),np.float32)/255
    def put(a,name,q=82): Image.fromarray((np.clip(a,0,1)*255+.5).astype(np.uint8)).save(O+name,quality=q,method=6)
    def col(src,name,target,contrast=1.,sat=1.,s=1024):
        c=tex(src,'d',s)**2.2; l=c.mean(2,keepdims=True); c=l+(c-l)*sat; c=c/c.mean((0,1)); c=1+(c-1)*contrast; t=(np.array(target)/255)**2.2
        put(np.clip(c*t,0,1)**(1/2.2),name+'.webp')
if want('mats'):
    for src,name,t,k,sa in [('weathered_planks','redwall',(138,54,46),.75,.25),('planks_brown_10','redsiding',(130,50,43),.8,.25),('asphalt_04','asphalt',(92,90,88),1.5,1),('leafy_grass','grass',(98,104,54),1.,.8),('gravel_floor_02','gravel',(118,114,110),1.3,1),('wood_planks_grey','deck',(134,130,122),.9,1)]:
        col(src,name,t,k,sa); put(tex(src,'n',1024),name+'_n.webp',85)
if want('mats') or want('wood'):
    # Inside the boathouse: unpainted boards, plywood and the worn floor.
    for src,name,t,k,sa,s in [('brown_planks_09','board',(138,124,108),.9,.7,1024),('plywood','ply',(178,156,126),.85,.5,768),('concrete_floor_worn_001','floor',(112,106,97),1.8,1,768)]:
        col(src,name,t,k,sa,s); put(tex(src,'n',s),name+'_n.webp',80)
if want('marks'):
    # One tile of noise and cracks for the ground: distance to the wide cracks, to the fine web, and soft noise with 32 cells across.
    n=1024; y,x=np.mgrid[0:n,0:n]/n
    def vn(k,seed):
        g=np.random.default_rng(seed).random((k,k)); i,j=(y*k).astype(int),(x*k).astype(int); u,v=y*k-i,x*k-j; u=u*u*(3-2*u); v=v*v*(3-2*v); a=lambda p,q:g[p%k,q%k]; return (a(i,j)*(1-v)+a(i,j+1)*v)*(1-u)+(a(i+1,j)*(1-v)+a(i+1,j+1)*v)*u
    noise=vn(32,1)*.5+vn(64,2)*.3+vn(128,3)*.2
    def web(k,seed,warp):
        q=np.random.default_rng(seed).random((k,k,2)); X=(x+warp*(vn(k*4,seed+1)-.5)+warp*.3*(vn(k*20,seed+2)-.5))*k; Y=(y+warp*(vn(k*4,seed+3)-.5)+warp*.3*(vn(k*20,seed+4)-.5))*k; i,j=np.floor(Y).astype(int),np.floor(X).astype(int)
        P=np.stack([np.stack([j+b+q[(i+a)%k,(j+b)%k,0]-X,i+a+q[(i+a)%k,(j+b)%k,1]-Y],-1) for a in range(-2,3) for b in range(-2,3)]); d=(P**2).sum(-1); m=np.take_along_axis(P,d.argmin(0)[None,...,None].repeat(2,-1),0)[0]
        w=P-m; l=np.linalg.norm(w,axis=-1); return np.where(l>1e-6,(.5*(P+m)*w).sum(-1)/np.maximum(l,1e-6),9).min(0)/k
    # Distances in metres on a 9 m tile, 0..0.15 m and 0..0.03 m.
    out=np.stack([web(4,11,.045)*9/.15,web(26,21,.008)*9/.03,noise],2); Image.fromarray((np.clip(out,0,1)*255+.5).astype(np.uint8)).save(O+'marks.webp',quality=60,method=6)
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
    # Traced from the map cutouts, in metres: the shore from south to north, the island, and the road behind the boathouse.
    SHORE=[(260,-84),(220,-64),(180,-52),(160,-36),(132,-16),(112,-6),(100,0),(84,3),(68,8),(44,15),(30,18.5),(23,18),(18,14.4),(9,13.7),(-9,13.6),(-19,13.4),(-30,9),(-42,7),(-60,9),(-70,15),(-82,18),(-100,18),(-120,24),(-134,32),(-144,44),(-150,60),(-176,64),(-186,76),(-192,100),(-186,124),(-180,148),(-174,188),(-164,224),(-152,264),(-134,290)]
    ISLE=[(92,85),(95,96),(90,105),(76,107),(62,109),(47,107),(35,107),(28,101),(24,93),(22,84),(30,80.5),(42,79),(56,80),(70,82),(84,82)]
    ROAD=[(308,-226),(211,-118),(148,-90),(108,-70),(80,-54),(52,-45),(20,-37),(-20,-28),(-60,-17),(-100,-6),(-140,4),(-172,11),(-192,22),(-206,44),(-211,68),(-211,100),(-206,132),(-196,172),(-180,216),(-164,248),(-144,284),(-113,367),(-24,485)]
    def dist(x,z,P,closed=0):
        """Distance to a line of points, and how far along it the nearest spot is."""
        P=np.array(P,float); Q=np.roll(P,-1,0) if closed else P[1:]; P=P if closed else P[:-1]; best=np.full(x.shape,1e9); at=np.zeros(x.shape)
        for i,(a,b) in enumerate(zip(P,Q)):
            d=b-a; t=np.clip(((x-a[0])*d[0]+(z-a[1])*d[1])/(d@d),0,1); r=np.hypot(x-a[0]-t*d[0],z-a[1]-t*d[1]); at=np.where(r<best,i+t,at); best=np.minimum(best,r)
        return best,at
    def inside(x,z,P):
        c=np.zeros(x.shape,bool)
        for (a,b),(p,q) in zip(P,P[1:]+P[:1]):
            if b!=q: c^=((b>z)!=(q>z))&(x<(p-a)*(z-b)/(q-b)+a)
        return c
    smooth=lambda a,b,v:(lambda t:t*t*(3-2*t))(np.clip((v-a)/(b-a),0,1))
    LAKE=SHORE+[(-134,400),(260,400)]
    def dem(x,z):
        e=E0+f[0]*z+left[0]*x; n=N0+f[1]*z+left[1]*x; v=samp(far,ff,e,n)
        for d,fd in ((mid,fm),(near,fn)):
            m=(len(d['z'])-1)*d['step']; k=np.clip(np.minimum.reduce([e-d['e0'],n-d['n0'],d['e0']+m-e,d['n0']+m-n])/150,0,1); v=[p*k+q*(1-k) for p,q in zip(samp(d,fd,e,n),v)]
        h,w,s,g=v; return (h-150)*1.15+(.5-w)*3,s,g
    rt=np.linspace(0,len(ROAD)-1,400); R0=np.array(ROAD,float); rx,rz=(np.interp(rt,range(len(ROAD)),R0[:,i]) for i in (0,1)); rh=dem(rx,rz)[0]; rh=np.maximum(np.convolve(np.pad(rh,20,'edge'),np.ones(41)/41,'valid'),1.1)
    def ground(x,z):
        """Height, and how much of the spot is forest, field, road or gravel, and shore stones."""
        h,s,g=dem(x,z)
        # Close to the club the traced shoreline is finer than the height data.
        sd=dist(x,z,SHORE)[0]*np.where(inside(x,z,LAKE),-1,1)+.9*noise(x,z,3.1)*(np.abs(x)>19)+.8*noise(x+5,z,7.)*(np.abs(x)>19); k=np.clip(np.minimum.reduce([x+250,250-x,310-z])/50,0,1)
        near=np.where(sd<0,np.maximum(-3,-.6+sd*.2),np.minimum(np.maximum(h,-.15+.1*noise(x,z,6.)),-.6+.34*sd)); h=near*k+h*(1-k)
        i0=dist(x,z,ISLE,1)[0]*np.where(inside(x,z,ISLE),1,-1)+.7*noise(x,z,2.3)+.5*noise(x+4,z,4.7); isle=np.where(i0<0,np.maximum(-3,-.6+i0*.4),-.6+2.9*(1-np.exp(-i0/4.2))+.28*noise(x,z,3.4)*np.clip(i0/3,0,1)); far_=(x>-60)&(x<150)&(z>50)&(z<160)
        h=np.where(far_,np.maximum(isle,-3),h); s=np.where(far_,(i0>1.5)*1.,s); g=np.where(far_,0,g)
        rd,at=dist(x,z,ROAD); hr=np.interp(at,rt,rh); w=1-smooth(3.8,11,rd); h=h*(1-w)+hr*w
        # The yard and its bank are set by hand.
        q=np.hypot(np.maximum(np.abs(x)-19,0),np.maximum.reduce([-14-z,z-16,0*z])); r=smooth(0,13,q)
        yard=np.where(np.abs(x)<2.4,np.where(z<13.2,-.075*np.maximum(0,z-10.2)-.05*smooth(10,10.7,z),-.275-(z-13.2)*1.2),(lambda b:-.2*np.maximum(0,b-10.7)-.35*np.maximum(0,b-13))(z-.75*noise(x+3,0*z,2.2)-.35*noise(x,0*z+1,.8))); yard=np.maximum(-3,yard); h=yard*(1-r)+h*r; s=s*smooth(3,8,q); g=g*smooth(5,12,q)
        boats=[(-18,4),(-38,4),(-57,2),(-52,-4),(-36,-10),(-18,-11)]; k=smooth(-9,1,dist(x,z,boats,1)[0]*np.where(inside(x,z,boats),1,-1))*(q>0); h=h*(1-k)+np.minimum(h,.08+.06*noise(x,z,4.))*k # the level gravel where trailers park
        lane=(x>-12)&(x<19.5)&(z>14.5)&(z<336); h=np.where(lane,np.minimum(h,np.maximum(-3,-1.-(z-14.5)*.9)),h)
        lot=lambda P,r=1.5:smooth(-r,r,dist(x,z,P,1)[0]*np.where(inside(x,z,P),1,-1)+.8*noise(x,z,2.7))
        gravel=np.maximum.reduce([1-smooth(3.6,5.2,rd+.5*noise(x,z,1.9)),lot([(62,-22),(50,-10),(40,-12),(38,-36),(48,-40)]),lot([(-18,3),(-38,3),(-56,2),(-52,-3),(-36,-9),(-18,-9)]),lot([(-56,2),(-52,-2),(-68,-11),(-72,-9)],1.)]); gravel*=(q>0)
        field=lot([(220,-78),(200,-62),(164,-50),(124,-22),(104,-20),(104,-48),(140,-74),(180,-94)],3); g=np.maximum(g*(1-k*smooth(250,205,np.abs(x))*smooth(-130,-80,z)),field); s=s*(1-field)*smooth(16,30,q)*(1-smooth(.1,.5,gravel))
        stones=np.where(far_,(1-smooth(.5,3.5,i0))*(i0>-6),0); return h,s,g,gravel,stones
    N=289; u=np.linspace(-1,1,N); ax=np.sign(u)*(np.abs(u)*70+np.abs(u)**3.2*1530); X,Z=np.meshgrid(ax,ax); h,s,g,v,st=ground(X,Z)
    print('lane',np.round(ground(np.full(8,5.),np.linspace(16,330,8))[0],1),'behind',np.round(ground(np.zeros(6),np.linspace(-10,-400,6))[0],1))
    q=np.clip((h+10)/400*65535,0,65535).astype('<u2'); mask=np.stack([(np.clip(k,0,1)*255).astype(np.uint8) for k in (s,g,v,st)],2)
    # Where the map cutout shows trees: darker than grass, greener than road or roof. mp turns a place into a pixel.
    im=np.asarray(Image.open(R+'map-site.png').convert('RGB')).astype(float); c=lambda k:np.cumsum(np.cumsum(np.pad(k,((9,8),(9,8)),'edge'),0),1); bl=lambda k:(lambda C:(C[16:,16:]-C[:-16,16:]-C[16:,:-16]+C[:-16,:-16])/256)(c(k))
    lum=bl(im.mean(2)); green=bl(im[...,1]-im[...,2]); wood=(((lum<97)&(green>0))|(lum<82)).astype(float)
    def shown(x,z):
        px=892+(f[0]*z+left[0]*x)/.27; py=876-(f[1]*z+left[1]*x)/.27; ok=(px>20)&(px<wood.shape[1]-20)&(py>20)&(py<wood.shape[0]-20); w=wood[np.clip(py,0,wood.shape[0]-1).astype(int),np.clip(px,0,wood.shape[1]-1).astype(int)]; return ok,w>.5
    T=[]; island=lambda x,z:(x>10)&(x<115)&(z>70)&(z<120)
    def scatter(n,rmax,rmin,cell,kind,keep):
        a=rng.random(n)*6.2832; r=np.sqrt(rng.random(n)*(rmax**2-rmin**2)+rmin**2); x,z=r*np.cos(a),r*np.sin(a)
        if cell: _,i=np.unique(np.round(x/cell)*100003+np.round(z/cell),return_index=True); x,z=x[i],z[i] # room to grow
        H,S,G,V,_=ground(x,z); m=keep(H,S,G,x,z)&(V<.25); T.append(np.c_[x[m],H[m],z[m],kind(m.sum(),H[m],x[m],z[m])])
    # Kinds: 0-4 spruce, 5-7 pine, 8-9 birch, 10-11 bush.
    def mixed(n,H,x,z):
        patch=noise(x,z,31)+.6*noise(x+90,z,13); lf=rng.random(n)<np.clip(.42-H/60+.16*patch,.05,.6); pi=rng.random(n)<np.clip(.07+.1*noise(x+200,z,60),.01,.2)
        k=np.where(lf,rng.choice([8,9],n),np.where(pi,rng.choice([5,6,7],n),rng.choice([0,1,2,3,4],n,p=[.29,.27,.2,.14,.1]))); ht=(14.5+3.5*noise(x+50,z,47))*np.exp(rng.normal(0,.24,n)); return np.c_[k,np.where(lf,ht*.68,np.where(k==4,ht*.6,ht))]
    def bank(n,H,x,z): k=rng.choice([8,9,10,11,0,2,5],n,p=[.24,.2,.24,.14,.08,.06,.04]); return np.c_[k,np.where(k>9,rng.uniform(2.2,5.2,n),rng.uniform(7,14,n))]
    def pines(n,H,x,z): k=rng.choice([5,6,7,0,2,4,9],n,p=[.3,.25,.2,.08,.07,.06,.04]); return np.c_[k,rng.uniform(9,15.5,n)*np.where(k==4,.45,np.where(k==9,.6,1))]
    shrub=lambda lo,hi:lambda n,H,x,z:np.c_[rng.choice([10,11],n),rng.uniform(lo,hi,n)]
    gap=lambda x,z:rng.random(len(x))<np.clip(.8+.35*noise(x,z,19),.3,1)
    water=lambda x,z:dist(x,z,SHORE)[0]
    def hedge(n,H,x,z): k=rng.choice([10,11,8,9,0,2,4],n,p=[.3,.26,.14,.12,.06,.06,.06]); return np.c_[k,np.where(k>9,rng.uniform(1.6,4.2,n),np.where(k==4,rng.uniform(3,6,n),rng.uniform(6,12,n)))]
    scatter(9000,60,14,2.3,hedge,lambda H,S,G,x,z:(x>-34)&(x<50)&((z<-17.5)|((x>23)&(z<-9)))&(dist(x,z,ROAD)[0]>5.5)&(z>-34)&(rng.random(len(x))<.75))
    scatter(95000,1100,330,0,mixed,lambda H,S,G,x,z:(H>.6)&(S>.45)&gap(x,z))
    scatter(260000,330,14,2.7,mixed,lambda H,S,G,x,z:(H>.2)&~island(x,z)&gap(x,z)&np.where(shown(x,z)[0],shown(x,z)[1]&(water(x,z)>22)&((z<-16)|(np.abs(x)>21)),(S>.4)&(np.hypot(x,z)>60)))
    scatter(220000,300,14,2.2,bank,lambda H,S,G,x,z:(H>-.45)&~island(x,z)&(water(x,z)<24)&shown(x,z)[0]&shown(x,z)[1]&((z<-16)|(np.abs(x)>20.5)))
    scatter(30000,140,70,2.6,pines,lambda H,S,G,x,z:(H>.35)&island(x,z)&(rng.random(len(x))<.86))
    scatter(30000,140,70,1.7,shrub(.8,2.4),lambda H,S,G,x,z:(H>-.2)&(H<1.6)&island(x,z)&(rng.random(len(x))<.16))
    scatter(75000,900,45,0,shrub(2.2,5.5),lambda H,S,G,x,z:(H>-.35)&(H<1.5)&~island(x,z)&(rng.random(len(x))<.55)&~(shown(x,z)[0]&(np.hypot(x,z)<150)))
    t=np.concatenate(T).astype('<f4'); t=t[np.argsort(-np.hypot(t[:,0],t[:,2]-30))]; r=np.hypot(t[:,0],t[:,2]); print('trees',len(t),'within 60, 100, 200 m',[(r<k).sum() for k in (60,100,200)],'island',island(t[:,0],t[:,2]).sum(),[int((t[:,3]==i).sum()) for i in range(12)])
    p=np.c_[np.round(t[:,0]/1600*32767),np.round(t[:,1]*50),np.round(t[:,2]/1600*32767),t[:,3]*2+(rng.random(len(t))<.5),np.round(t[:,4]*100)].astype('<i2')
    open(O+'land.bin','wb').write(q.tobytes()+mask.tobytes()+p.tobytes())
    if '--check' in only: # a look from above, north to the right
        k=.4; X,Z=np.meshgrid(np.arange(260,-280,-k),np.arange(300,-130,-k)); h,s,g,v,st=ground(X,Z); c=np.where((h<-.6)[...,None],[20,40,90],np.stack([60+h*4+v*90+st*90,90+h*4+v*50+g*60+st*60,50+h*3+v*50+st*50],2)); I=Image.fromarray(np.clip(c,0,255).astype(np.uint8)); from PIL import ImageDraw; D=ImageDraw.Draw(I)
        for x,y,z,kd,ht in t[(np.abs(t[:,0])<270)&(t[:,2]<300)&(t[:,2]>-130)]: D.ellipse([(260-x)/k-3,(300-z)/k-3,(260-x)/k+3,(300-z)/k+3],fill=[(20,60,30),(150,90,40),(200,200,80),(120,170,60)][0 if kd<5 else 1 if kd<8 else 2 if kd<10 else 3])
        I.save(R+'../shots/land/plan.png')
