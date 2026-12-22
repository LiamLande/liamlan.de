"""Grows the trees. Boughs are drawn needle by needle into one sheet; each tree is a trunk plus a few hundred cards that use it,
and trees far away are flat pictures baked from the very same cards. Writes boughs.webp, trees.webp and trees.bin."""
import json,numpy as np
from PIL import Image
S=512; CELLS=dict(sprA=(0,0,1),sprB=(1,0,1),curt=(2,0,1),pineA=(0,1,1),pineB=(1,1,1),birA=(2,1,1),birB=(3,1,1),bspr=(3,0,.25),bpine=(3.25,0,.25),bbir=(3.5,0,.25),dead=(3.75,0,.25))
unit=lambda v:v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9)
rot=lambda a:np.array([np.cos(a),np.sin(a)])
enc=lambda c:(np.clip(c,0,1)**(1/2.2)*255+.5).astype(np.uint8)
def bleed(rgb,al):
    """Spreads colour outwards into the clear parts, so edges keep their colour in the smaller mipmaps."""
    f=(al>.35).astype(np.float32)[...,None]; acc=rgb*f
    for r in (1,2,4,8,16,32,64):
        sh=lambda a:sum(np.roll(a,(dy*r,dx*r),(0,1)) for dy in(-1,0,1) for dx in(-1,0,1))
        s,n=sh(acc*(f>0)),sh(f); m=(f==0)&(n>0); acc=np.where(m,s/np.maximum(n,1e-6),acc); f=np.where(m,1,f)
    return acc
class Sheet:
    """Collects points in the unit square (x along the bough, y up), then splats them front over back."""
    def __init__(s): s.p=[];s.z=[];s.c=[]
    def line(s,a,b,za,zb,ca,cb,w,q=.0011):
        a,b=np.atleast_2d(a),np.atleast_2d(b); n=len(a); L=np.linalg.norm(b-a,axis=1); k=np.maximum(2,np.ceil(L/q*(1 if n>9999 else 3.5))).astype(int); i=np.repeat(np.arange(n),k); t=RNG.random(len(i))
        side=unit(np.c_[-(b-a)[:,1],(b-a)[:,0]]); w=np.broadcast_to(w,(n,)); za=np.broadcast_to(za,(n,)); zb=np.broadcast_to(zb,(n,)); ca=np.broadcast_to(ca,(n,3)); cb=np.broadcast_to(cb,(n,3)); T=t[:,None]
        for o in np.arange(-.5,.51,min(1,q/max(w.max(),1e-9))) if w.max()>q else [0]:
            s.p.append(a[i]+(b-a)[i]*T+side[i]*(o*w[i])[:,None]); s.z.append(za[i]+(zb-za)[i]*t); s.c.append(ca[i]+(cb-ca)[i]*T)
    def draw(s,w=S,h=S,ss=3):
        p=np.concatenate(s.p);z=np.concatenate(s.z);c=np.concatenate(s.c); u=(p[:,0]*w*ss).astype(int); v=((1-p[:,1])*h*ss).astype(int); ok=(u>=4*ss)&(u<(w-4)*ss)&(v>=4*ss)&(v<(h-4)*ss)
        k=(v*w*ss+u)[ok]; o=np.argsort(z[ok],kind='stable'); im=np.zeros((h*w*ss*ss,4),np.float32); im[k[o],:3]=c[ok][o]; im[k[o],3]=1; im=im.reshape(h,ss,w,ss,4).mean((1,3)); return im[...,:3]/np.maximum(im[...,3:],1e-4),im[...,3]
RNG=np.random.default_rng(3)
def needles(sh,a,b,z,gap,ln,ang,c0,c1,w=.0016,jit=.5):
    """Needles on both sides of the twigs a..b."""
    L=np.linalg.norm(b-a,axis=1); k=np.maximum(2,np.ceil(L/gap)).astype(int); i=np.repeat(np.arange(len(a)),k); t=RNG.random(len(i)); d=unit(b-a)[i]; n=np.c_[-d[:,1],d[:,0]]; s=np.where(RNG.random(len(i))<.5,-1,1)
    A=ang*(1+jit*(RNG.random(len(i))-.5)); q=a[i]+(b-a)[i]*t[:,None]; e=q+(d*np.cos(A)[:,None]+n*(np.sin(A)*s)[:,None])*(ln*(.6+.5*RNG.random(len(i))))[:,None]
    v=(.65+.7*RNG.random(len(i)))[:,None]*(.75+.45*t[:,None]); zz=np.broadcast_to(z,(len(a),))[i]+RNG.random(len(i))*.03; sh.line(q,e,zz,zz+.01,c0*v,c1*v,w)
BARK=np.array([.085,.062,.045]); SP0=np.array([.028,.046,.022]); SP1=np.array([.06,.092,.036])
def spruce_spray(droop):
    sh=Sheet(); A=[];B=[];Z=[]
    ax=lambda t:np.c_[.01+.95*t,.5+.03*np.sin(t*5)*(1-t)] if not droop else np.c_[.01+.95*t,.93-.12*t**2]
    n=30 if not droop else 34; ts=np.sort(RNG.random(n)*.93+.04)
    for j,t in enumerate(ts):
        if RNG.random()<.1: continue
        p=ax(np.array([t]))[0]
        for s in ([1,-1] if not droop else [-1]):
            L=(.44*(1-t)**.75+.05)*RNG.uniform(.65,1.05)*(1 if t>.12 else .6) if not droop else (.62*(1-t)**.5+.1)*RNG.uniform(.45,1.)
            a=s*RNG.uniform(.75,1.05) if not droop else -RNG.uniform(1.2,1.65); d=rot(a); q=p+d*L; A.append(p);B.append(q);Z.append(.1+RNG.random()*.2)
            m=int(L/.034)
            for i in range(1,m):
                f=i/m; pp=p+(q-p)*f
                for s2 in (1,-1):
                    if RNG.random()<.15: continue
                    l2=(.5*(1-f)*L+.02)*RNG.uniform(.4,.75)
                    a2=a+s2*RNG.uniform(.55,.9)*(1 if not droop else .6); A.append(pp);B.append(pp+rot(a2)*min(l2,.15));Z.append(RNG.random()*.3)
    t=np.linspace(0,1,24); m=ax(t); A=np.r_[np.array(A),m[:-1]];B=np.r_[np.array(B),m[1:]];Z=np.r_[np.array(Z),np.full(23,.3)]
    sh.line(A,B,Z-.01,Z-.01,BARK*.7,SP0*1.2,.0028); sh.line(m[:-1],m[1:],.02,.02,BARK*.8,BARK*.8,.008)
    sh2=(.55+1.5*Z)[:,None]; needles(sh,A,B,Z,.0011,.0155,.8,SP0,SP1); return sh.draw()
def pine_pad():
    sh=Sheet(); T=[]
    def grow(p,a,L,z,dep):
        q=p+rot(a)*L; sh.line(p,q,z-.02,z-.02,np.array([.13,.075,.04]),np.array([.09,.07,.035]),.004+.004*dep)
        if dep==0: T.append((p+(q-p)*.35,q,z)); return
        for i in range(RNG.integers(4,6)): f=RNG.uniform(.3,1); grow(p+(q-p)*f,a*.6+RNG.uniform(-.95,1.05),L*RNG.uniform(.5,.78),z+RNG.uniform(-.1,.1),dep-1)
    grow(np.array([.02,.3]),.22,.4,.5,3); T=[x for x in T if .07<x[1][0]<.93 and .07<x[1][1]<.93]
    c0,c1=np.array([.03,.044,.024]),np.array([.075,.098,.05])
    for p,q,z in T:
        v=.55+.75*np.clip(q[1]*.9+z*.4-.15,0,1); n=230; k=RNG.random(n)**.7; o=p+(q-p)*k[:,None]; a=np.arctan2(*(q-p)[::-1])+RNG.uniform(-1.25,1.25,n); e=o+np.c_[np.cos(a),np.sin(a)]*(RNG.uniform(.6,1,n)*.046)[:,None]
        w=(.65+.7*RNG.random(n))[:,None]*v; zz=z+RNG.random(n)*.05; sh.line(o,e,zz,zz,c0*w,c1*w,.0017)
    return sh.draw()
def birch_spray():
    sh=Sheet(); P=[]
    def twig(p,a,L,z,dep):
        n=9; pts=[p]
        for i in range(n): a+=RNG.uniform(-.05,.05)-.05*np.cos(a); pts.append(pts[-1]+rot(a)*L/n)
        pts=np.array(pts); sh.line(pts[:-1],pts[1:],z-.03,z-.03,np.array([.05,.03,.025]),np.array([.05,.03,.025]),.0022+.0022*dep)
        for i in range(1,n+1):
            if dep and RNG.random()<.95: twig(pts[i],a+RNG.choice([-1,1])*RNG.uniform(.4,.9),L*RNG.uniform(.35,.6),z+RNG.uniform(-.1,.1),dep-1)
            for _ in range(3 if dep<2 else 2): P.append((pts[i]+RNG.normal(0,.012,2),z+RNG.uniform(-.04,.06)))
    twig(np.array([.02,.72]),.12,.85,.5,2)
    for p,z in P:
        if not(.04<p[0]<.96 and .04<p[1]<.96): continue
        a=RNG.uniform(-2.6,-.5); l=RNG.uniform(.0095,.0145); w=l*RNG.uniform(.35,.8); r=np.sqrt(RNG.random(420)); th=RNG.random(420)*6.283; x=r*np.cos(th); y=r*np.sin(th)*(1-.45*x)
        d=rot(a); o=p+np.outer(x*l,d)+np.outer(y*w,[-d[1],d[0]]); v=RNG.uniform(.5,1.35)*(.7+.5*z); c=np.array([.092,.125,.036])*v*(1+.25*RNG.normal(0,1,3)*[1,.4,.5]); sh.p.append(o); sh.z.append(np.full(420,z)); sh.c.append(np.broadcast_to(np.abs(c),(420,3))*(1-.25*(np.abs(y)<.08))[:,None])
    return sh.draw()
def noise1(w,h,fx,fy):
    g=RNG.random((fy+2,fx)); y=np.linspace(0,fy,h,endpoint=False); x=np.linspace(0,fx,w,endpoint=False); i,j=y.astype(int),x.astype(int); u,v=(y-i)[:,None],(x-j)[None]; u=u*u*(3-2*u); v=v*v*(3-2*v); J=(j+1)%fx
    return (g[i][:,j]*(1-v)+g[i][:,J]*v)*(1-u)+(g[i+1][:,j]*(1-v)+g[i+1][:,J]*v)*u
def bark(kind):
    w,h=S//4,S; n=noise1(w,h,16,60)*.5+noise1(w,h,40,120)*.5; y=np.linspace(1,0,h)[:,None,None]
    if kind=='spr': c=np.array([.085,.068,.055])*(.45+1.1*n[...,None])
    if kind=='pine': k=np.clip((y-.3)*3+(noise1(w,h,5,9)[...,None]-.5),0,1); c=(np.array([.1,.068,.05])*(1-k)+np.array([.215,.112,.06])*k)*(.45+1.1*n[...,None])
    if kind=='bir':
        d=(noise1(w,h,4,110)>.68)*1.*(noise1(w,h,7,40)>.4); k=np.clip(1.25-y*7+noise1(w,h,8,20)[...,None]*.6,0,1); c=np.array([.42,.4,.36])*(.75+.4*n[...,None])*(1-.85*d[...,None]); c=c*(1-k)+np.array([.055,.048,.042])*(.5+n[...,None])*k
    return c.astype(np.float32),np.ones((h,w),np.float32)
def dead():
    sh=Sheet(); c=np.array([.1,.085,.07])
    def tw(p,a,L,d):
        q=p+rot(a)*L; sh.line(p,q,.1,.1,c,c*1.2,.012*(d+1)/3)
        if d: [tw(p+(q-p)*RNG.uniform(.25,.95),a+RNG.choice([-1,1])*RNG.uniform(.4,.9),L*RNG.uniform(.25,.5),d-1) for _ in range(7)]
    tw(np.array([.5,.02]),1.57,.9,2); return sh.draw(S//4,S)
def sheet(out):
    A=np.zeros((2*S,4*S,4),np.float32); D=dict(sprA=spruce_spray(0),sprB=spruce_spray(0),curt=spruce_spray(1),pineA=pine_pad(),pineB=pine_pad(),birA=birch_spray(),birB=birch_spray(),bspr=bark('spr'),bpine=bark('pine'),bbir=bark('bir'),dead=dead())
    for k,(c,a) in D.items():
        x,y,w=CELLS[k]; x=int(x*S); a=np.clip(a*1.12,0,1); A[y*S:y*S+S,x:x+int(w*S),:3]=bleed(c,a); A[y*S:y*S+S,x:x+int(w*S),3]=a
    im=np.dstack([enc(A[...,:3]),(A[...,3]*255).astype(np.uint8)]); Image.fromarray(im).save(out,quality=80,alpha_quality=80,method=6,exact=True); return A

# ---- Trees made of cards. y is up, sizes in metres ------------------------
class Tree:
    def __init__(s,seed): s.v=[];s.uv=[];s.sh=[];s.f=[];s.r=np.random.default_rng(seed)
    def strip(s,pts,half,cell,shade,flip=0,u=(0,1),v=(0,1)):
        """A ribbon along pts, half its width to each side, showing one cell of the sheet lengthwise."""
        x,y,w=CELLS[cell]; b=len(s.v); n=len(pts); e=.012
        for i in range(n):
            t=e+(1-2*e)*(u[0]+(u[1]-u[0])*i/(n-1))
            for k in (0,1): s.v.append(pts[i]+half[i]*(1 if k else -1)); q=v[0]+(v[1]-v[0])*(1-k if flip else k); s.uv.append(((x+t*w)/4,(y+1-(e+(1-2*e)*q))/2)); s.sh.append(shade[i])
        for i in range(n-1): j=b+i*2; s.f+=[(j,j+2,j+1),(j+1,j+2,j+3)]
    def tube(s,pts,rad,cell,shade,k=6,v0=0,v1=1):
        x,y,w=CELLS[cell]; b=len(s.v); n=len(pts); d=unit(pts[-1]-pts[0]); e1=unit(np.cross(d,[.3,.2,1.])); e2=np.cross(d,e1)
        for i in range(n):
            for j in range(k+1): a=j/k*6.283; s.v.append(pts[i]+(e1*np.cos(a)+e2*np.sin(a))*rad[i]); s.uv.append(((x+w*(.03+.94*j/k))/4,(y+1-(.01+.98*(v0+(v1-v0)*i/(n-1))))/2)); s.sh.append(shade[i])
        for i in range(n-1):
            for j in range(k): p=b+i*(k+1)+j; s.f+=[(p,p+1,p+k+1),(p+1,p+k+2,p+k+1)]
    def done(s): s.v,s.uv,s.sh,s.f=map(np.array,(s.v,s.uv,s.sh,s.f)); return s
UP=np.array([0,1.,0])
def spruce(seed,H,R,low,ragged=0.):
    T=Tree(seed); r=T.r; lean=r.normal(0,.012,2); mid=lambda y:np.array([lean[0]*y,y,lean[1]*y]); T.tube([mid(0),mid(H*.03),mid(H*.45),mid(H*.97)],[H*.012,H*.008,H*.005,.012],'bspr',[.24,.2,.18,.3])
    y=low*H; side=r.random()*6.28; az=r.random()*6
    while y<H*.985:
        t=(y-low*H)/(H*(1-low)); L0=R*(1-t)**.82*(1 if t>.1 else .8+2*t)+.12; n=5 if t<.86 else 4
        for i in range(n):
            az+=6.283/n+r.normal(0,.3); g=r.random()
            if g<ragged*.35+.04: continue
            L=L0*r.uniform(.6,1.15)*(1+.18*np.cos(az-side))*(1-ragged*.4*r.random()); el=np.interp(t,[0,.35,.8,1],[-.42,-.2,.3,.95])+r.normal(0,.13); d=np.array([np.cos(az),0,np.sin(az)]); s=np.cross(d,UP)
            o=mid(y+r.uniform(-.5,.5)*H*(.045*(1-t)+.012)); p=[o+d*L*q*np.cos(el)+UP*L*(np.sin(el)*q+(.16*q**3-.1*q*(1-q)*4*.5)*(1-t*.6)) for q in (0,.5,1)]
            lit=(.62+.38*t)*r.uniform(.85,1.12); sh=np.array([.3,.68,1.])*lit; w=L*.5*r.uniform(.85,1.1) if L>.8 else L*.6; roll=r.normal(0,.28); hw=(s*np.cos(roll)+UP*np.sin(roll))*w
            T.strip(p,[hw]*3,r.choice(['sprA','sprB']),sh,r.random()<.5)
            if t<.94: dn=UP*-.5*np.clip(L*.7,.35,1.2); T.strip([q+dn*.86 for q in p],[-dn]*3,'curt',sh*.74,0)
        y+=H*(.026*(1-t)+.0125)*r.uniform(.7,1.3)
    for a in (0,1.57): d=np.array([np.cos(a),0,np.sin(a)]); T.strip([mid(H*.95),mid(H*1.005)],[d*.13]*2,'sprB',[.8,1.])
    for i in range(int(low*70)): a=r.random()*6.28; d=np.array([np.cos(a),r.uniform(-.35,.05),np.sin(a)]); o=mid(r.uniform(.06,low+.05)*H); l=r.uniform(.5,1.2); T.strip([o,o+d*l],[UP*l*.13]*2,'dead',[.45,.6])
    return T.done()
def pine(seed,H,R,low):
    T=Tree(seed); r=T.r; k=r.normal(0,.022,2); bend=lambda y:np.array([k[0]*y+.25*np.sin(y*.3+seed),y,k[1]*y+.2*np.sin(y*.36+2*seed)])-np.array([.25*np.sin(seed),0,.2*np.sin(2*seed)])*(1-y/H); ys=np.linspace(0,H*.96,6); T.tube([bend(y) for y in ys],H*np.array([.0125,.0095,.0085,.007,.005,.002]),'bpine',[.6,.8,.9,.9,.75,.5],7)
    az=r.random()*6; n=int(H*1.5)
    for i in range(n):
        t=(i+r.random()*.8)/n; y=H*(low+(.97-low)*t**.85); az+=2.4+r.normal(0,.5); L=R*(np.sin(np.clip(t*.86+.2,0,1)*3.0)**.7*.8+.22)*r.uniform(.6,1.15); el=np.interp(t,[0,.4,1],[.02,.3,1.])+r.normal(0,.12); d=np.array([np.cos(az),0,np.sin(az)]); o=bend(y)
        q=lambda f:o+d*L*f*np.cos(el)+UP*L*(np.sin(el)*f+.18*f*f-.08*f); T.tube([q(0),q(.5),q(.95)],[H*.0042,H*.0026,.012],'bpine',[.5,.6,.6],3,.55,.95)
        for j in range(7 if L>1.2 else 4):
            f=[1.,.78,.6,.92,.7,.5,.85][j]*r.uniform(.92,1.04); a=az+r.normal(0,.75)*(j>0); e=r.uniform(-.05,.35); dd=np.array([np.cos(a)*np.cos(e),np.sin(e),np.sin(a)*np.cos(e)]); sz=r.uniform(1.1,1.7)*(.75+.12*R); c=q(f); base=c-dd*sz*.55; lit=(.55+.45*t)*r.uniform(.82,1.1)
            for roll in (r.uniform(.05,.5),r.uniform(1.1,1.7)):
                s=np.cross(dd,UP); s=unit(s); hw=(s*np.cos(roll)+unit(np.cross(s,dd))*np.sin(roll))*sz*.5; T.strip([base,base+dd*sz],[hw]*2,r.choice(['pineA','pineB']),np.array([.62,1.])*lit*(1 if roll>1 else .88),0)
    return T.done()
def birch(seed,H,R,low,stems=1):
    T=Tree(seed); r=T.r
    for st in range(stems):
        a0=r.random()*6.28; out=(0 if stems==1 else r.uniform(.12,.42)); h=H*(1 if st==0 else r.uniform(.6,.95)); k=np.array([np.cos(a0),0,np.sin(a0)])*(out+.02); bend=lambda y:k*(y*.7+y*y/h*.5)*(1 if stems>1 else .8)+UP*y*(1-out*.3)+np.array([.12*np.sin(y*.9+seed+st),0,.1*np.sin(y*.7+st)])*min(1,y/2)
        T.tube([bend(y) for y in np.linspace(0,h*.95,5)],h*np.array([.0105,.008,.0062,.004,.001])*(1 if stems==1 else .8),'bbir' if stems==1 else 'bspr',[.6,.85,.85,.7,.6],5 if stems==1 else 3)
        n=int(h*2.1) if stems==1 else int(h*2.6)+2; az=r.random()*6
        for i in range(n):
            t=(i+r.random())/n; y=h*(low+(.97-low)*t); az+=2.4+r.normal(0,.4); L=R*(np.sin(np.clip(t*.8+.16,0,1)*3.05)**.8+.15)*r.uniform(.65,1.15)*(1 if stems==1 else .6); el=np.interp(t,[0,1],[.65,1.15]); d=np.array([np.cos(az),0,np.sin(az)]); o=bend(y); q=lambda f:o+d*L*f*np.cos(el)*1.25+UP*L*(np.sin(el)*f-.25*f*f)
            if stems==1: T.tube([q(0),q(.5),q(1)],[h*.0033,h*.002,.006],'bspr',[.5,.5,.5],3)
            for j in range(9 if stems==1 else 4):
                f=r.uniform(.2,1.1); a=az+r.normal(0,.8); e=r.uniform(-.75,.25); dd=np.array([np.cos(a)*np.cos(e),np.sin(e),np.sin(a)*np.cos(e)]); sz=r.uniform(.8,1.35)*(1 if stems==1 else .8); base=q(f)-dd*sz*.25; lit=(.6+.4*t)*(.72+.35*f)*r.uniform(.8,1.12); roll=r.uniform(-1.,1.)
                s=unit(np.cross(dd,UP)); hw=(s*np.cos(roll)+unit(np.cross(s,dd))*np.sin(roll))*sz*.5; T.strip([base,base+dd*sz],[hw]*2,r.choice(['birA','birB']),np.array([.7,1.])*lit,r.random()<.5)
    return T.done()
SORTS=[spruce(1,18,2.15,.05),spruce(2,20,2.05,.1,.3),spruce(3,15,2.1,.03),spruce(4,19,1.75,.2,.9),spruce(5,9,1.6,.01),pine(11,15,3.,.45),pine(12,17,2.7,.55),pine(13,12,3.1,.33),birch(21,12,2.6,.24),birch(22,9.5,2.1,.15),birch(31,3.6,1.5,.08,6),birch(32,2.6,1.4,.06,8)]
CW,CH,COLS=256,512,8
def picture(T,A,turn):
    """One tree seen from the side, points sampled on its cards and sorted by depth. Same colours as the cards get in the game."""
    ss=2; c,s=np.cos(turn),np.sin(turn); V=np.c_[T.v[:,0]*c+T.v[:,2]*s,T.v[:,1],-T.v[:,0]*s+T.v[:,2]*c]; h=T.v[:,1].max()*1.012; half=np.abs(np.r_[T.v[:,0],T.v[:,2]]); half=np.percentile(np.hypot(T.v[:,0],T.v[:,2]),99.)*1.02
    W,HH=CW*ss,CH*ss; px=min(h/HH,2*half/W); a,b,d=(V[T.f[:,i]] for i in range(3)); ar=np.linalg.norm(np.cross(b-a,d-a),axis=1)/2; k=np.ceil(ar/px**2*2.2).astype(int)+1; w=np.repeat(np.arange(len(k)),k); r=RNG.random((len(w),2)); f=r.sum(1)>1; r[f]=1-r[f]; B=np.c_[1-r.sum(1),r]; F=T.f[w]
    mix=lambda q:sum(q[F[:,i]]*(B[:,i:i+1] if q.ndim>1 else B[:,i]) for i in range(3)); P=mix(V); uv=mix(T.uv); sh=mix(T.sh); t=A[np.clip((uv[:,1]*A.shape[0]).astype(int),0,A.shape[0]-1),np.clip((uv[:,0]*A.shape[1]).astype(int),0,A.shape[1]-1)]; ok=t[:,3]>.5
    u=((P[:,0]/half*.5+.5)*W).astype(int); v=((1-P[:,1]/h)*HH).astype(int); ok&=(u>=4)&(u<W-4)&(v>=3)&(v<HH); o=np.argsort(P[ok,2],kind='stable'); im=np.zeros((HH*W,4),np.float32); K=(v*W+u)[ok][o]; im[K,:3]=(t[ok,:3]*sh[ok,None])[o]; im[K,3]=1
    im=im.reshape(CH,ss,CW,ss,4).mean((1,3)); return bleed(im[...,:3]/np.maximum(im[...,3:],1e-4),im[...,3]),im[...,3],2*half,h
def build(O):
    A=sheet(O+'boughs.webp'); n=len(SORTS); I=np.zeros((3*CH,COLS*CW,4),np.float32); sizes=[]; head=[]; body=b''
    for i,T in enumerate(SORTS):
        for view in (0,1): k=i*2+view; c,a,w,h=picture(T,A,view*1.9); y,x=k//COLS*CH,k%COLS*CW; I[y:y+CH,x:x+CW,:3]=c; I[y:y+CH,x:x+CW,3]=np.clip(a*1.08,0,1)
        sizes.append([round(float(w),2),round(float(h),2)]); m=float(np.abs(T.v).max()); v=np.zeros(len(T.v),[('p','<i2',3),('s','<u2'),('uv','<u2',2)]); v['p']=np.round(T.v/m*32767); v['s']=np.clip(T.sh/1.25,0,1)*65535; v['uv']=np.round(T.uv*65535); f=T.f.astype('<u2').tobytes(); f+=b'\0'*(-len(f)%4); head.append(dict(v=len(v),i=int(T.f.size),m=round(m,3))); body+=v.tobytes()+f
    Image.fromarray(np.dstack([enc(I[...,:3]),(I[...,3]*255).astype(np.uint8)])).save(O+'trees.webp',quality=78,alpha_quality=80,method=6,exact=True)
    h=json.dumps(dict(sizes=sizes,sorts=head)).encode(); h+=b' '*(-(len(h)+4)%4); open(O+'trees.bin','wb').write(np.array([len(h)],'<u4').tobytes()+h+body); print('trees',sizes,[len(T.f) for T in SORTS],len(body))
