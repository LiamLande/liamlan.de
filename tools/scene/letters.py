"""Outlines of the boathouse sign as polygons (Inter Bold, SIL Open Font License). Units: cap height = 1."""
import json
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
F=TTFont('/usr/share/fonts/opentype/inter/Inter-Bold.otf'); S=F.getGlyphSet(); C=F.getBestCmap(); cap=F['OS/2'].sCapHeight
out={}
for ch in sorted(set('TRONDHJEMSROKLUB')):
    p=DecomposingRecordingPen(S); S[C[ord(ch)]].draw(p); cs=[]; at=None
    for op,a in p.value:
        if op=='moveTo': cs.append([a[0]]); at=a[0]
        elif op=='lineTo': cs[-1].append(a[0]); at=a[0]
        elif op=='curveTo':
            for i in range(1,6): t=i/5; u=1-t; cs[-1].append(tuple(u**3*at[k]+3*u*u*t*a[0][k]+3*u*t*t*a[1][k]+t**3*a[2][k] for k in(0,1)))
            at=a[2]
    area=lambda c:sum(c[i-1][0]*c[i][1]-c[i][0]*c[i-1][1] for i in range(len(c)))
    cs=[c[:-1] if c[0]==c[-1] else c for c in cs]; cs.sort(key=lambda c:-abs(area(c)))   # outline first, then holes
    out[ch]=[round(S[C[ord(ch)]].width/cap,3)]+[[round(v/cap,3) for q in c for v in q] for c in cs]
json.dump(out,open(__file__.rsplit('/',3)[0]+'/src/game/letters.json','w'),separators=(',',':'))
