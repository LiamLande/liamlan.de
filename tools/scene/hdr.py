import numpy as np
def read(p):
    b=open(p,'rb').read(); i=b.index(b'\n\n')+2; j=b.index(b'\n',i); _,h,_,w=b[i:j].split(); h,w=int(h),int(w); d=np.frombuffer(b,np.uint8,offset=j+1)
    out=np.zeros((h,w,4),np.uint8); k=0; d=d.tobytes()
    for y in range(h):
        assert d[k]==2 and d[k+1]==2; k+=4
        for c in range(4):
            x=0
            while x<w:
                n=d[k]; k+=1
                if n>128: n-=128; out[y,x:x+n,c]=d[k]; k+=1
                else: out[y,x:x+n,c]=np.frombuffer(d,np.uint8,n,k); k+=n
                x+=n
    return (out[...,:3].astype(np.float32)+.5)*np.ldexp(1.0,out[...,3].astype(int)-136)[...,None].astype(np.float32)
