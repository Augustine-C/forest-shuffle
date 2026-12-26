"""Painted inhabitants of the grove, in the same drawing space as mammals.py.

The shoulder and hindquarter are part of the skin, with the pose changing at
the lower edge of each muscle. Broad facets of ochre, slate and chestnut carry
the markings. Small folded locks are reserved for breaks in the silhouette.
"""
from math import cos, sin, tau, sqrt, pi
from random import Random
from mathutils import Vector

from shapes import anchor, ball, mesh, part, rod
import mammals as anatomy
from mammals import BOARS, CATS, DEER, HARES, HEAVY, PIGLETS, SIDES
from atelier_mammals import INK, CREAM, bone, mix, plane, rings, soften, stroke, sweep


# Midtone, shadow and light for each species. Shadows stay violet-brown on
# grey coats and red-brown on tawny animals, even on the shaded side.
PAINT = {
    'RoeDeer': ('#ba5f22','#71351d','#ffe4b1'),
    'FallowDeer': ('#bf6c2a','#7b3b1d','#ffefc6'),
    'CapraIbex': ('#987050','#493432','#e3b989'),
    'RupicapraRupicapra': ('#694331','#251b21','#ffe1aa'),
    'WildBoar': ('#77462a','#322026','#c28850'),
    'WildBoarFemale': ('#83614c','#382a2a','#d8a96e'),
    'Squeaker': ('#d78425','#753510','#ffe090'),
    'SqueakerEdge': ('#b76a29','#4e2819','#ffd189'),
    'Wolf': ('#987857','#3e3433','#fff0cb'),
    'Lynx': ('#d98730','#43201b','#ffebc7'),
    'EuropeanWildcat': ('#aa8152','#3b2a26','#f9ddaf'),
    'BeechMarten': ('#844321','#392123','#fff1cb'),
    'EuropeanPolecat': ('#ad7042','#281922','#ffdfa6'),
    'Raccoon': ('#928171','#1f1a22','#fff3d9'),
    'EuropeanBadger': ('#887974','#241d24','#fff2d2'),
    'EuropeanHare': ('#bb7436','#50301f','#ffe3ad'),
    'LepusTimidus': ('#b9a18b','#49362f','#fff6df'),
    'RedSquirrel': ('#c74712','#702317','#ffdfa0'),
    'EuropeanFatDormouse': ('#967864','#402a24','#fff0cf'),
    'EuropeanWaterVole': ('#934c26','#4b2720','#e2a664'),
    'MarmotaMarmota': ('#ad7033','#4a3026','#f0bc75'),
    'Mole': ('#4c4044','#241d29','#a38b79'),
    'Hedgehog': ('#996236','#41251e','#ffdea1'),
    'EuropeanBison': ('#80421e','#351f1c','#b97b3f'),
    'BrownBear': ('#86461e','#51291b','#d89550'),
}
KEYS = tuple(PAINT)
SQUIRREL = 'RedSquirrel'
PINK = '#d78268'
SITTING = (*HARES, SQUIRREL)
TINY = ('Mole','Hedgehog','EuropeanFatDormouse','EuropeanWaterVole','MarmotaMarmota')


def tube(path, color, n=12, feather=0, bib=None):
    """Coat the swept volume with elongated, slightly twisting highlights."""
    sections = []
    for i,(x,y,z,r) in enumerate(path):
        pigment = color(i/(len(path)-1)) if callable(color) else color
        sections.append((x,y,z,r,r,pigment))
    sections = soften(sections)
    if len(sections) < 13:
        sections = soften(sections)

    def paint(i,j,v,c):
        u = v.normalized()
        grain = .63*cos(2.1*j+.46*i)+.37*sin(j*4.2-i*.21)
        if bib:
            c = mix(c,bib,(u.x*.71-u.z*.81-.16+grain*.1)*2.9)
        c = mix(c,'#ffc15e' if grain>0 else INK,abs(grain)*feather*.23)
        return plane(c,u.z*.74-u.x*.34,grain)

    rows = sweep(sections,n,paint)
    if not feather or bib:
        return
    # Three strokes in each group, at unequal lengths and spacing. Their
    # outside edges touch the surface and the centre ridge carries the light.
    for side in SIDES:
        for j,span,slant in ((-.18,.59,.7),(.19,.68,-.81),(.41,.43,-.14)):
            origin = int((len(rows)-1)*(.32+j*.54))
            end = min(len(rows)-1,origin+round((len(rows)-1)*span))
            if end-origin < 2:
                continue
            pts, cols, faces = [], [], []
            for i in range(origin,end+1):
                x,y,z,r,_,pigment = sections[i]
                t = (i-origin)/(end-origin)
                width = .024+.92*sin(t*pi)**.74
                for edge in (-1,0,1):
                    angle = n*j*.55+edge*width+.4*sin(3*t)+slant*t
                    a = (angle if side > 0 else n/2-angle)%n
                    p = rows[i][int(a)].lerp(rows[i][(int(a)+1)%n],a-int(a))
                    pts.append(p+(p-Vector((x,y,z)))*(.005+.058*width*(1-abs(edge))*feather))
                    c = paint(i,int(a),p-Vector((x,y,z)),pigment)
                    cols.append(mix(c, '#ffb647' if j>0 else INK, (.19-.05*edge)*width))
                if i>origin:
                    for k in (len(pts)-3,len(pts)-2):
                        faces.append((k-3,k-2,k+1,k))
            mesh(pts,faces,cols)


def brush(key,path,color,feather=0):
    part('tail',path[0][:3])
    tube(path,color,20 if key==SQUIRREL else 16,feather)
    part()


class Portrait(anatomy.Head):
    """A painted skull using the original head transform and ear pivots."""
    def skull(self):
        k = self.key
        self.fur,self.dark,self.light = PAINT[k]
        c,d,h = self.fur,self.dark,self.light
        wide = k in (*BOARS,*HEAVY)
        w = .172 if wide else .069 if k in ('Mole','Hedgehog') else .109
        n = self.length
        tall = .307 if k in (*DEER,'Wolf') else .338
        breadth = .261 if k in DEER else .327 if k in CATS else .309
        path = [(-.338,-.044,.065,.066),(-.245,.002,.221,.245),
                (-.111,0,breadth*.95,tall*.94),(.055,-.005,breadth,tall),
                (.147,-.019,breadth*.93,tall*.9),(.226,-.043,breadth*.769,tall*.748),
                (.226+(n-.226)*.58,-.089,w*1.32,w*1.37),
                (n,-.144,w,w*1.06),(n+.033,-.127,w*.5,w*.69)]
        if k in (*HARES,'EuropeanWaterVole','EuropeanFatDormouse'):
            path[6] = (.226+(n-.226)*.52,-.093,.18,.188)
        self.profile = path
        size = 28
        self.eye_t = 4.02 if k in (*HARES,*DEER) else 4.68 if k in (*CATS,'Wolf') else 4.34
        xeye = anatomy.interpolate(path,self.eye_t)[0]
        rows, colors = [], []
        for i in range(25):
            x,z,w,r = anatomy.interpolate(path,i/3)
            row = []
            for j in range(size):
                a = tau*j/size
                u = sin(a)
                level = z+r*u
                tint = mix(c,h,(-u-.31)*2.31)
                if k in ('Raccoon','EuropeanPolecat'):
                    mask = .34-abs(u-.23+.05*sin(11*x))
                    tint = mix(h,c,(u-.6)*4)
                    tint = mix(tint,d,min((.355-x)*17,mask*15))
                elif k in ('EuropeanBadger','RupicapraRupicapra'):
                    tint = mix(h,d,(.298-abs(u-.51+1.19*x))*11)
                elif k in BOARS:
                    tint = mix(c,d,.11+x*.7)
                elif k == 'EuropeanBison':
                    tint = mix(d,c,x*.81)
                elif k == 'BrownBear':
                    tint = mix(c,h,(x-.18)*4)
                elif k == 'Hedgehog':
                    tint = mix(h,d,.28+x*.88)
                elif k == 'MarmotaMarmota':
                    tint = mix(tint,d,(u+.12)*1.14)
                elif k in CATS:
                    tint = mix(tint,d,(cos(15*cos(a)+sin(13*x))-.54)*2.6 if u>.48 else 0)
                elif k == 'Wolf':
                    tint = mix(tint,d,(u-.16)*1.53)
                    tint = mix(tint,h,(-level-.013)*10)
                if k in (*HARES,*DEER,*CATS,'Wolf',SQUIRREL):
                    dist = ((x-xeye)/.137)**2 + ((level-.064)/.099)**2
                    tint = mix(tint,h,(1.36-dist)*.53)
                    tint = mix(tint,d,(.36-dist)*1.61)
                row.append(self.point((x,w*cos(a),level)))
                colors.append(plane(tint,u*.86,.65*cos(i*1.27+j*2.18)))
            rows.append(row)
        rings(rows,colors)
        if k in (*CATS,'Wolf',*HARES,SQUIRREL,'EuropeanBison','MarmotaMarmota'):
            length = .245 if k=='Lynx' else .183 if k=='Wolf' else .117
            for side in SIDES:
                for i in range(3):
                    x = .093-i*.089
                    z = -.018-.034*i
                    tone = h if k in (*CATS,'Wolf') else mix(c,d,i*.12)
                    stroke(self.point((x,.23*side,z+.08)),
                           self.point((x-.056,.303*side,z-.022)),
                           self.point((x-.14,(.313+.023*i)*side,z-length)),
                           .078*self.scale,.042*self.scale,tone,(0,side,0))

    def eyes(self):
        k = self.key
        width = .026 if k=='Mole' else .067 if k in (*HARES,SQUIRREL,'EuropeanFatDormouse') else .053
        height = width*(.94 if k in (*SITTING,*TINY) else .72)
        gold = '#e49b26' if k in (*CATS,'Wolf') else '#a25721'
        for side in SIDES:
            def socket(u,v,r):
                x,z,w,h = anatomy.interpolate(self.profile,self.eye_t+u*width/.081)
                top = .057+height*(v-u*.1)
                bulge = .005+width*.3*(1-r*r)
                return (x,side*(w*sqrt(max(.001,1-((top-z)/h)**2))+bulge),top)

            pts, cols, faces = [self.point(socket(0,0,0))], [INK], []
            n = 20
            for i,r in enumerate((.31,.52,.68,.8,.93,1,1.12)):
                for j in range(n):
                    a = tau*j/n
                    u = cos(a)*r
                    v = sin(a)*r*(1-abs(cos(a))*(.38 if k in CATS else .15))
                    pts.append(self.point(socket(u,v,r)))
                    c = mix('#17121a',gold,((u*(1.78 if k in CATS else 1))**2+v*v-.21)*6)
                    c = mix(c,INK,.28+v*.72+(r-.71)*2.85)
                    if i==6:
                        c = mix(self.dark,'#d88338',.29 if v<0 else 0)
                    cols.append(c)
                    b = 1+i*n+j
                    e = 1+i*n+(j+1)%n
                    face = (0,b,e) if not i else (b-n,b,e,e-n)
                    faces.append(face if side<0 else face[::-1])
            mesh(pts,faces,cols)
            self.spot(socket(.13,.31,.28),(width*.142,)*3,'#fff9df')

    def nose(self):
        k = self.key
        pig = k in BOARS
        color = PINK if k in (*PIGLETS,'Mole','EuropeanFatDormouse',*CATS) else '#281b21'
        r = .169 if pig else .129 if k in HEAVY else .091 if k in DEER else .06
        x = self.length
        self.spot((x+.023,0,-.116),(.047,r,r*(.81 if pig else .67)),color,-.11)
        for side in SIDES:
            self.spot((x+.06,side*r*.41,-.114),(.013,r*.22,r*.186),'#160f14')
            if not pig:
                self.sweep([(x-.118,side*.114,-.187,.002),(x-.058,side*.102,-.192,.007),
                            (x+.012,side*r*.66,-.171,.003)],'#583123',sides=5)
            if k in ('EuropeanWaterVole','EuropeanPolecat','Hedgehog',*CATS):
                for i in range(3):
                    self.sweep([(x-.065,.087*side,-.15,.004),(x-.096,.194*side,-.144,.0028),
                                (x-.205+i*.061,side*.37,-.204+.047*i,.001)],CREAM,sides=4)

    def sweep(self,path,color,sides=10,steps=4):
        # Apply the head transform to tusks, horns and whiskers alike.
        tube([(*self.point((x,y,z)),r*self.scale) for x,y,z,r in path],color,sides)

    def ears(self):
        if self.key not in SITTING:
            super().ears()
            return
        squirrel = self.key == SQUIRREL
        for side in SIDES:
            base = (-.087,.158*side,.203)
            bone('ear',side,self.point(base))
            high = .34 if squirrel else .926 if self.key=='EuropeanHare' else .689
            back = .093-side*.058 if squirrel else .292-side*.217
            rows,cols = [],[]
            for i in range(15):
                t = i/14
                width = (.125 if squirrel else .12)*sin((.17+.828*t)*pi)**.6
                if squirrel:
                    width *= 1-.66*t
                row = []
                for j in range(16):
                    a = tau*j/16
                    q = sin(a)
                    x = -back*t + width*(.28*cos(a)+.67*q*q)
                    y = side*(.139*t+q*width)
                    p = anatomy.add(base,(x,y,t*high))
                    row.append(self.point(p))
                    c = self.dark if t>.82 else self.fur
                    if cos(a)>.47 and .04<t<.89:
                        c = mix(self.dark,'#f19e68',t*.68+abs(q)*.54)
                    elif abs(q)>.85 and t<.84:
                        c = mix(self.light,self.fur,.19)
                    cols.append(c)
                rows.append(row)
            rings(rows,cols)
            if squirrel:
                self.sweep([(-.087-back*.73,side*.259,.445,.045),
                            (-.087-back,side*.297,.532,.031),
                            (-.181-back,side*.331,.685,.003)],self.dark,sides=7)
        part('head')


# Height at the hip, breadth, depth, shoulder rise, forward depth ratio,
# paw radius, head centre (x,z), head scale, muzzle length.
FIGURE = {
    'RoeDeer': (1.29,.317,.372,.038,1.12,.114,1.029,2.121,.764,.607),
    'FallowDeer': (1.26,.363,.408,.051,1.14,.124,1.061,2.076,.802,.628),
    'CapraIbex': (1.051,.389,.45,.073,1.07,.143,1.039,1.597,.884,.583),
    'RupicapraRupicapra': (1.15,.322,.391,.056,1.12,.123,1.009,1.848,.767,.598),
    'WildBoar': (.883,.476,.474,.114,1.142,.149,1.036,.824,1.312,.669),
    'WildBoarFemale': (.847,.454,.433,.101,1.124,.136,1.002,.768,1.207,.682),
    'Squeaker': (.784,.394,.375,.067,1.06,.123,.979,.829,1.109,.541),
    'SqueakerEdge': (.823,.373,.363,.063,1.102,.115,.976,.851,1.066,.56),
    'Wolf': (.997,.348,.381,.058,1.167,.128,1.056,1.367,.972,.649),
    'Lynx': (1.036,.331,.361,.017,1.06,.132,.982,1.411,1.013,.361),
    'EuropeanWildcat': (.832,.293,.321,.033,1.1,.117,.973,1.123,.927,.358),
    'BeechMarten': (.512,.228,.253,.016,1.027,.09,1.063,.759,.789,.465),
    'EuropeanPolecat': (.46,.238,.234,.012,1.071,.091,1.039,.617,.756,.44),
    'Raccoon': (.647,.377,.386,-.03,1.01,.123,.987,.758,.954,.471),
    'EuropeanBadger': (.586,.393,.38,-.014,1.021,.138,1.019,.617,.899,.637),
    'EuropeanFatDormouse': (.43,.345,.349,.016,.92,.097,.874,.484,.827,.426),
    'EuropeanWaterVole': (.434,.329,.327,.013,.88,.09,.873,.421,.814,.401),
    'MarmotaMarmota': (.551,.428,.454,.14,1.04,.128,.809,.889,1.056,.419),
    'Mole': (.386,.334,.314,.009,.88,.132,.817,.409,.849,.665),
    'Hedgehog': (.487,.393,.422,.013,.922,.091,.794,.447,.807,.608),
    'EuropeanBison': (1.017,.542,.531,.211,1.475,.173,1.202,1.051,1.341,.523),
    'BrownBear': (1.051,.531,.537,.149,1.236,.191,1.233,1.142,1.191,.597),
}


def coat(key,x,u):
    c,d,h = PAINT[key]
    grain = .54*sin(12*x-9*u)+.46*sin(9*x-16*u+.72)
    if key in PIGLETS and -.52 < u < .95:
        wiggle = .041*sin(x*5.6+u*3)
        band = cos(12.4*(u+wiggle))
        c = mix(c,d,.12-band*.92)
        c = mix(c,h,.04+band*(.95 if key=='Squeaker' else .61))
    elif key == 'Wolf':
        c = mix(c,d,(u+.03+grain*.11)*1.37)
    elif key == 'EuropeanPolecat':
        c = mix(c,d,(abs(x)-.17)*1.43)
    elif key == 'EuropeanWildcat':
        band = cos(x*24+2.6*sin(u*4))
        c = mix(c,d,(band-.36)*1.82 if u>-.38 else 0)
        c = mix(c,d,(u-.93)*20)
    elif key == 'EuropeanBison':
        c = mix(c,d,(x+.13)*1.24)
    elif key == 'Hedgehog':
        c = mix(c,d,(u+.44)*2.36)
    elif key == 'FallowDeer':
        c = mix(c,h,1-abs(u+.26)*8)
    else:
        c = mix(c,d,(u-.59)*.68)
    if key not in (*HEAVY,*BOARS,'EuropeanPolecat','EuropeanBadger'):
        c = mix(c,h,(-u-.51)*2.7)
    return plane(c,u*.94,grain*1.47)


def marking(center,across,up,tint):
    # A flat spot on the coat follows its local tangent. Unequal arcs keep
    # the pale deer spots and dark lynx rosettes from reading as rivets.
    pts = [center]
    for i in range(10):
        a = tau*i/10
        pts.append(center+across*(cos(a)+.13*sin(2*a))+up*sin(a))
    mesh(pts,[(0,i+1,(i+1)%10+1) for i in range(10)],tint)


def quadruped(key):
    z,w,h,rise,swell,paw,*_ = FIGURE[key]
    c,d,light = PAINT[key]
    hoof = key in (*DEER,*BOARS,'EuropeanBison')
    grooves = 32
    # The perimeter of each socket supplies the upper edge of the moving leg.
    # Both sides share the same orientation around the lateral axis.
    rim = [(4,0),(4,1),(4,2),(4,3),(4,4),(3,4),(2,4),(1,4),
           (0,4),(0,3),(0,2),(0,1),(0,0),(1,0),(2,0),(3,0)]
    holes, omit, sockets = set(),set(),{}
    for side in SIDES:
        for rear,first in ((True,2),(False,14)):
            j0 = 18 if side<0 else 26
            holes.update((i,j) for i in range(first,first+4) for j in range(j0,j0+4))
            omit.update((i,j) for i in range(first+1,first+4) for j in range(j0+1,j0+4))
            sockets[side,rear] = [(first+i,j0+j) for i,j in rim]
    profile = [(-1.035,z,.04*w,.16*h),(-.968,z,.53*w,.627*h),(-.866,z,.81*w,.858*h),
               (-.65,z,w,h),(-.39,z+.009,w*.97,h*.957),(-.17,z,w*.92,h*.914),
               (.092,z+rise*.4,w*.974,h*.973),(.356,z+rise*.88,w,h*swell*.964),
               (.537,z+rise,w,h*swell),(.764,z+rise,.813*w,h*swell*.81),
               (.923,z+rise,.155*w,h*.258)]
    samples = [anatomy.interpolate(profile,i*.5) for i in range(21)]
    idx,pts,colors,faces = {},[],[],[]
    for i,(x,b,r,s) in enumerate(samples):
        for j in range(grooves):
            if (i,j) in omit:
                continue
            a = tau*j/grooves
            idx[i,j] = len(pts)
            pts.append(Vector((x,r*cos(a),b+s*sin(a))))
            colors.append(coat(key,x,sin(a)))
    for i in range(20):
        for j in range(grooves):
            if (i,j) not in holes:
                m = (j+1)%grooves
                faces.append((idx[i,j],idx[i,m],idx[i+1,m],idx[i+1,j]))
    for i in (0,20):
        faces.append(tuple(idx[i,j] for j in range(grooves)))

    legs = {}
    for (side,rear),opening in sockets.items():
        index = 4 if rear else 16
        x,center,breadth,depth = samples[index]
        y = side*breadth*.516
        height = max(center-depth*.885,paw*1.36)
        radius = min(paw*(1.43 if rear else 1.26),breadth*.472)
        top = [idx[p] for p in opening]
        collar = []
        for j,k in enumerate(top):
            a = tau*(j-2)/16
            q = Vector((x+radius*1.13*cos(a),y+radius*sin(a),height))
            p = pts[k].lerp(q,.54)
            p.y += side*max(0,side*sin(a))*breadth*.075
            p.z += depth*.096
            collar.append(len(pts))
            pts.append(p)
            colors.append(mix(c,d,.215+.107*sin(j*2.38)))
        faces.extend((top[j-1],top[j],collar[j],collar[j-1]) for j in range(16))
        legs[side,rear] = (collar,x,y,height,radius)
    mesh(pts,faces,colors)

    # Relative vertex indices into the immediately preceding body mesh weld
    # the joint rings while each new block receives its own animated bone.
    offset = len(pts)
    feet = []
    for (side,rear),(opening,x,y,height,radius) in legs.items():
        name = ('legB' if rear else 'legF') + ('L' if side>0 else 'R')
        part(name,(x,y,height))
        stride = side*height*(.181 if rear else -.161)
        foot = x+stride
        if key=='Mole':
            y *= 1.48 if rear else 2.34
            foot += .045
        knee = x+stride*.34+height*(.092 if rear else -.051)
        heel = x+stride*.82-height*(.111 if rear else .015)
        lower = d if key in (*BOARS,*HEAVY,*DEER,'BeechMarten','EuropeanBadger','EuropeanPolecat','Raccoon') else c
        rr = paw*(.409 if hoof else .63)
        ground = paw*.58
        rows = [(x,y,height,radius,radius*1.13,c),
                (knee,y,height*.81+ground*.19,radius*.74,radius*.875,mix(c,lower,.32)),
                ((knee+heel)*.5,y,height*.601+ground*.399,rr*1.36,rr*1.54,mix(c,lower,.59)),
                (heel,y,height*.37+ground*.63,rr*1.21,rr*1.26,lower),
                ((heel+foot)*.5,y,height*.18+ground*.82,rr,rr,lower),
                (foot,y,ground,rr*1.18,rr*1.21,lower)]
        prev = [k-offset for k in opening]
        verts,cols,panels = [],[],[]
        for i,(px,py,pz,r,s,tint) in enumerate(soften(rows)):
            ring = []
            for j in range(16):
                a = tau*(j-2)/16
                ring.append(len(verts))
                verts.append((px+s*cos(a),py+r*sin(a),pz))
                tone = plane(tint,-cos(a)*.44,sin(j*1.7+i*.55))
                if key in CATS and i<6 and cos(j*1.7+i*2)>.58:
                    tone = mix(tone,d,.66)
                cols.append(tone)
            panels.extend((prev[j-1],prev[j],ring[j],ring[j-1]) for j in range(16))
            prev = ring
        panels.append(tuple(prev))
        mesh(verts,panels,cols)
        offset += len(verts)
        feet.append((name,foot,y,lower,rear))

    for name,x,y,lower,rear in feet:
        part(name)
        if hoof:
            for s in SIDES:
                yy = y+s*paw*.254
                sweep([(x,yy,paw*.819,paw*.233,paw*.398,'#56301e'),
                       (x+paw*.19,yy,paw*.561,paw*.266,paw*.55,'#342124'),
                       (x+paw*.361,yy,paw*.11,paw*.27,paw*.651,INK),
                       (x+paw*.331,yy,paw*.063,paw*.262,paw*.625,INK)],8)
        elif key=='Mole':
            ball((x,y,.093),(.15,.115 if rear else .184,.091),PINK)
            for i in range(-2,3):
                q = (x+.17-.01*i*i,y+.068*i,.061)
                rod((x,y,.091),q,.039,.031,PINK)
                rod(q,anatomy.add(q,(.12,.016*i,-.056)),.028,0,CREAM)
        else:
            claws = key in ('EuropeanBadger','EuropeanPolecat','BrownBear','Raccoon')
            anatomy.paw((x+paw*.22,y,paw*.54),paw,light if key in CATS else lower,claws,5 if claws else 4)
    part()
    mantle(key,samples)


def mantle(key,samples):
    c,d,h = PAINT[key]
    rng = Random(key)
    for side in SIDES:
        if key in ('FallowDeer','Lynx'):
            for i in range(4,16):
                x,z,r,s = samples[i]
                for j in range(4):
                    if rng.random() < .28:
                        continue
                    a = -.091+j*.332+rng.uniform(-.071,.071)
                    w = rng.uniform(.018,.039)
                    p = Vector((x,side*(r+.005)*cos(a),z+(s+.005)*sin(a)))
                    q = Vector((0,-side*sin(a),cos(a)))
                    marking(p,Vector((w*1.23,0,0)),q*w,h if key=='FallowDeer' else d)
        if key=='Hedgehog':
            for i in range(1,20):
                x,z,r,s = samples[i]
                for j in range(9):
                    a = -.26+j*.216+rng.uniform(-.124,.124)
                    root = Vector((x+rng.uniform(-.043,.043),side*r*cos(a),z+s*sin(a)))
                    out = Vector((rng.uniform(-.95,-.54),side*cos(a),sin(a)))
                    length = rng.uniform(.12,.195)
                    mid = root+out*length*.68
                    rod(root-out*.04,mid,.053,.024,rng.choice((d,c,'#704630')),5)
                    rod(mid,root+out*length,.024,0,rng.choice((h,'#d79951','#f4d7ac')),5)
            continue
        # Sweep the upper flank towards the rump. A dark crest, rump patch
        # or longer shoulder mantle is added only on the species that has it.
        for i in range(5,18):
            x,z,r,s = samples[i]
            a = rng.uniform(.07,1.24)
            out = Vector((0,side*cos(a),sin(a)))
            p = Vector((x,side*r*cos(a),z+s*sin(a)))
            if key in (*HEAVY,'Wolf') and x>.2:
                flow = Vector((-.41,.55*side*sin(a),-.91))
                length = rng.uniform(.26,.41)
            else:
                flow = Vector((-.8,.21*side*sin(a),-.39))
                length = rng.uniform(.12,.279)
            tint = coat(key,x,sin(a))
            stroke(p-out*.023,p+flow*length*.51+out*.005,p+flow*length+out*.009,
                   length*.184,length*.057,tint,out)
    if key in ('WildBoar','WildBoarFemale'):
        for i in range(9,19):
            x,z,r,s = samples[i]
            stroke((x,0,z+s-.107),(x-.037,0,z+s-.026),(x-.142,0,z+s+rng.uniform(.018,.062)),
                   .072,.052,mix(c,d,rng.random()*.77),(0,0,1))


def seated(key):
    """The tucked hind legs form one mass with the curved back at rest."""
    c,d,h = PAINT[key]
    squirrel = key==SQUIRREL
    x,z = (.315,1.239) if squirrel else (.622,1.094)
    profile = [(-.921,.471,.081,.119),(-.79,.46,.238,.361),
               (-.563,.489,.367,.449),(-.289,.55,.396,.445),
               (-.056,.628,.327,.36),(.131,.717,.276,.327),
               (x-.092,z-.301,.241,.278),(x+.058,z-.201,.187,.186),
               (x+.134,z-.146,.09,.113)]
    rows,colors = [],[]
    for i in range(25):
        xx,zz,w,r = anatomy.interpolate(profile,i/3)
        row = []
        for j in range(24):
            a = tau*j/24
            u = sin(a)
            row.append((xx,w*cos(a),zz+r*u))
            tint = coat(key,xx,u)
            if i>13:
                tint = mix(tint,h,(-u-.16)*1.5)
            colors.append(tint)
        rows.append(row)
    rings(rows,colors)
    tube([(x-.253,0,z-.376,.134),(x-.164,0,z-.279,.229),
          (x-.1,0,z-.164,.221),(x-.033,0,z-.056,.171)],c,20,.78,h)
    for side in SIDES:
        y = side*.225
        bone('legB',side,(-.5,y,.526))
        haunch = [(-.717,y*.86,.593,.058,.104,c),(-.558,y,.561,.176,.228,c),
                  (-.352,y,.494,.217,.255,c),(-.181,y,.369,.199,.209,c),
                  (-.134,y,.263,.129,.117,mix(c,d,.26))]
        sweep(soften(haunch),16)
        tube([(-.195,y,.319,.126),(-.426,y,.203,.113),(-.611,y,.105,.084)],c)
        sweep([(-.653,y,.104,.063,.065,mix(c,d,.13)),(-.502,y,.097,.098,.083,c),
               (-.196,y,.075,.091,.07,mix(c,h,.53)),(.053,y,.059,.088,.055,h),
               (.138,y,.046,.057,.031,h)],12)
        for j in range(-1,2):
            ball((.129-.021*abs(j),y+j*.042,.035),(.066,.031,.034),h)
        root = (x-.209,y*.78,z-.32)
        bone('legF',side,root)
        if squirrel:
            wrist = (x+.147,y*.48,.819)
            tube([(*root,.109),(x-.167,y*.91,.679,.096),
                  (x+.019,y*.613,.786,.079),(*wrist,.057)],c)
            anatomy.paw(wrist,.067,c,True)
        else:
            wrist = (x+.031+side*.054,y*.82,.07)
            tube([(*root,.104),(x-.113,y*.89,.495,.089),
                  (x-.036+side*.032,y*.849,.273,.061),(*wrist,.058)],
                 lambda t: mix(c,h,t*t))
            anatomy.paw(wrist,.112,mix(c,h,.73))
    if squirrel:
        anchor('contact',(-.173,0,0))
        # Broad convex plume with a recurved end and a split orange rim.
        path = [(-.628,0,.369,.099),(-.969,0,.544,.134),
                (-1.178,.034,.837,.179),(-1.181,.062,1.217,.213),
                (-1.084,.094,1.572,.243),(-1.181,.093,1.849,.264),
                (-1.469,.071,1.938,.232),(-1.738,.021,1.821,.167),
                (-1.875,-.064,1.596,.108),(-1.88,-.1,1.421,.011)]
        brush(key,path,lambda t: mix(d,'#e46319',sin(pi*t)**.69),1)
        part('tail')
        for side in SIDES:
            for p,q,r in [((-1.15,.103,.88),(-1.314,.116,1.21),(-1.237,.157,1.52)),
                          ((-1.1,.134,1.64),(-1.25,.24,1.914),(-1.51,.216,1.98)),
                          ((-1.56,.129,1.93),(-1.785,.119,1.827),(-1.964,.066,1.606))]:
                stroke(*[(a,b*side,e) for a,b,e in (p,q,r)],.062,.025,'#dd5813',(0,side,0))
    else:
        brush(key,[(-.739,0,.556,.112),(-.896,0,.498,.146),
                   (-1.012,0,.42,.088),(-1.059,0,.389,.024)],h,.75)
    Portrait(key,x,z,.787 if squirrel else .826,.426 if squirrel else .505,-.27)


def plume(key):
    c,d,h = PAINT[key]
    z = FIGURE[key][0]
    if key in DEER:
        ball((-.941,0,z+.086),(.099,.177,.237),h,detail=2)
        brush(key,[(-.904,0,z+.26,.053),(-1.064,0,z+.233,.071),
                   (-1.114,0,z+(.125 if key=='RoeDeer' else -.069),.01)],d,.47)
    elif key in BOARS:
        brush(key,[(-.94,0,z+.161,.037),(-1.122,.029,z,.021),
                   (-1.175,.055,z-.164,.018),(-1.233,.017,z-.289,.04)],d)
    elif key in ('Raccoon','EuropeanWildcat'):
        t = .16 if key=='Raccoon' else .124
        part('tail',(-.881,0,z+.167))
        rows = []
        for i in range(34):
            u = i/33
            radius = t*(.93+.06*sin(pi*u))*(1-max(0,(u-.939)*14.45))
            color = d if cos(u*pi*9)<0 or u>.87 else mix(c,h,.36)
            rows.append((-.881-1.343*u,.136*sin(u*3.55),
                         z+.167-.485*sin(2.22*u),radius,radius,color))
        sweep(rows,16)
        part()
    elif key=='Wolf':
        brush(key,[(-.811,0,z+.181,.126),(-1.164,.057,.862,.169),
                   (-1.489,.141,.516,.202),(-1.862,.151,.29,.147),
                   (-2.071,.064,.206,.023)],lambda t:mix(c,d,t*t),.94)
    elif key in ('Lynx','EuropeanBadger','BrownBear'):
        brush(key,[(-.896,0,z+.164,.068),(-1.123,0,z+.048,.101),
                   (-1.217,.042,z-.124,.042)],lambda t:mix(c,d,(t-.64)*6),.45)
    elif key=='EuropeanBison':
        brush(key,[(-.883,0,z+.21,.04),(-1.223,0,z-.017,.039),
                   (-1.312,.061,.63,.033),(-1.438,.058,.331,.093)],d,.68)
    elif key=='Hedgehog':
        brush(key,[(-.879,0,.343,.064),(-1.071,0,.249,.022)],c)
    elif key=='EuropeanFatDormouse':
        anchor('contact',(-.109,0,0))
        brush(key,[(-.831,0,.453,.093),(-1.193,.055,.412,.13),
                   (-1.61,.123,.528,.158),(-1.966,.196,.378,.063),
                   (-2.104,.156,.234,.015)],lambda t: mix(c,d,t*.847),.97)
    elif key in ('Mole','EuropeanWaterVole'):
        length = .39 if key=='Mole' else 1.105
        brush(key,[(-.877,0,.346,.059),(-.95-length*.27,.077,.152,.042),
                   (-.95-length*.738,.18,.091,.022),(-.95-length,.164,.164,.011)],d)
    else:
        long = key in ('BeechMarten','EuropeanPolecat')
        radius = .128 if long else .101
        brush(key,[(-.848,0,z+.097,.085),(-1.203,.017,z-.079,radius),
                   (-1.64,.087,.215,radius*.84),(-2.011 if long else -1.828,.153,.161,.037)],
              lambda t: mix(c,d,.37+.62*t),.84)


def shoulders(key):
    c,d,h = PAINT[key]
    z,w,_,rise,_,_,x,level,scale,muzzle = FIGURE[key]
    if key in DEER:
        neck = d if key=='RupicapraRupicapra' else mix(c,d,.31)
        tube([(.406,0,z,.215),(.639,0,z+(level-z)*.376,.289),
              (.826,0,z+(level-z)*.806,.216),(.983,0,level,.147)],
             neck,20,.85,h if key!='RupicapraRupicapra' else None)
    elif key not in TINY or key=='MarmotaMarmota':
        b = d if key=='EuropeanBison' else c
        bib = h if key in (*CATS,'BeechMarten','Wolf','EuropeanPolecat') else None
        tube([(.43,0,z+rise,w*.741),(.71,0,(z+rise)*.526+level*.474,w*.922),
              (x,0,level,scale*.226)],b,18,.92,bib)

    yaw = -.511 if key in ('RoeDeer','Lynx','SqueakerEdge','Raccoon','EuropeanPolecat') else -.284
    head = Portrait(key,x,level,scale,muzzle,yaw)
    if key=='FallowDeer':
        # Flattened palm fans out from a continuous stem. The rear points
        # spread further apart and pick up more light than the brow tine.
        for side in SIDES:
            head.sweep([(-.039,side*.131,.235,.088),(-.117,side*.27,.476,.072),
                        (-.346,side*.479,.728,.067),(-.557,side*.632,.981,.093)],
                       lambda t:mix('#724020','#b97d3e',t))
            head.sweep([(-.11,side*.25,.452,.046),(.098,side*.302,.537,.031),
                        (.154,side*.324,.696,.003)],'#b27c43')
            palm = []
            for xx,y,z,width in [(-.413,.555,.801,.067),(-.569,.64,.957,.169),
                                 (-.711,.718,1.206,.316),(-.82,.773,1.453,.331),
                                 (-.844,.809,1.517,.295)]:
                palm.append((*head.point((xx,side*y,z)),.059*scale,width*scale,
                             mix('#9d6330','#dda55e',(z-.8)*1.08)))
            sweep(soften(palm),14)
            for i in range(5):
                xx = -.537-i*.141
                head.sweep([(xx,side*.772,1.408,.081),
                            (xx-.047,side*.861,1.56,.057),
                            (xx+.05-i*.072,side*.91,1.817+.118*sin(i),.003)],
                           lambda t: mix('#ce8f4e','#ffdfa2',t*t))
    elif key in DEER:
        anatomy.antlers(head)
    if key=='WildBoar':
        for side in SIDES:
            head.sweep([(.304,side*.116,-.224,.051),(.422,side*.213,-.191,.049),
                        (.476,side*.259,-.071,.024),(.433,side*.262,.032,.004)],CREAM)
    if key=='EuropeanBison':
        for side in SIDES:
            head.sweep([(-.04,side*.221,.099,.101),(-.021,side*.376,.132,.08),
                        (.019,side*.509,.246,.048),(.127,side*.537,.54,.003)],
                       lambda t:mix('#e7bc84',INK,t*t),sides=12)
    if key in ('CapraIbex','EuropeanBison'):
        for i in (-1,0,1):
            y = i*.087
            head.sweep([(.222,y,-.184,.098),(.187,y,-.289,.082),
                        (.131,y*1.32,-(.563 if key=='EuropeanBison' else .488)+abs(i)*.07,.009)],
                       mix(d,c,abs(i)*.22))


def build(key):
    if key not in PAINT:
        raise KeyError(key)
    part()
    if key in SITTING:
        seated(key)
    else:
        quadruped(key)
        plume(key)
        shoulders(key)
    part()
