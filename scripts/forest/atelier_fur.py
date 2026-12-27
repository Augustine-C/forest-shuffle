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
    if key in TRUNK:
        shift = rump_shift(key)
        path = [(x+shift,y,z,r) for x,y,z,r in path]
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
        w = .162 if wide else .063 if k in ('Mole','Hedgehog') else .109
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
        elif k in CATS:
            # Push the orbital plane forward and keep the chin below the nose.
            path[5:8] = [(.251,-.038,.229,.247),(.305,-.097,.163,.171),
                         (n,-.144,.121,.108)]
        elif k in BOARS:
            # A long, sloping wedge runs from the crest down to the snout.
            path[:3] = [(-.495,.041,.118,.113),(-.314,.039,.239,.269),
                        (-.127,.023,.314,.312)]
            path[6] = (n-.119,-.099,.174,.17)
        elif k=='BrownBear':
            path[5:7] = [(.227,-.041,.225,.219),(.403,-.097,.189,.167)]
        self.profile = path
        size = 24
        self.eye_t = 4.02 if k in (*HARES,*DEER) else 4.89 if k in (*CATS,'Wolf') else 4.34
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
                    tint = mix(c,d,.16+x*.63-.22*u)
                    tint = mix(tint,h,(u-.43)*(.77 if k in PIGLETS else .37))
                elif k == 'EuropeanBison':
                    tint = mix(d,c,x*.81)
                elif k == 'BrownBear':
                    tint = mix(c,h,(x-.214-.061*u)*3.35)
                elif k == 'Hedgehog':
                    tint = mix(h,d,.28+x*.88)
                elif k == 'MarmotaMarmota':
                    tint = mix(tint,d,(u+.12)*1.14)
                elif k in CATS:
                    tint = mix(tint,d,(cos(15*cos(a)+sin(13*x))-.54)*2.6 if u>.48 else 0)
                    tint = mix(tint,h,(x-.22)*14 if u<.16 else 0)
                    tint = mix(tint,d,(.083-abs(level-.33*x+.014))*10 if x<.19 else 0)
                elif k=='EuropeanFatDormouse':
                    tint = mix(tint,d,(.178-abs(u-.216))*6.7)
                elif k in HARES:
                    tint = mix(tint,h,(x-.283)*3.4 if u<.13 else 0)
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
        if k in (*CATS,'Wolf','EuropeanBison','MarmotaMarmota'):
            length = .244 if k in ('Lynx','EuropeanBison') else .131
            for side in SIDES:
                for i in range(6):
                    x = .165-i*.052
                    z = .018-.032*sin(i*.71)
                    tone = mix(c,h,.74-.07*i) if k in (*CATS,'Wolf') else mix(c,d,.15+i*.12)
                    tip = length*(.91+.15*sin(2.8*i))
                    stroke(self.point((x,.184*side,z+.045)),
                           self.point((x-.098,.288*side,z-.041)),
                           self.point((x-.221,(.289+tip*.42)*side,z-.04-tip)),
                           .096*self.scale,.048*self.scale,tone,(0,side,0))

    def eyes(self):
        k = self.key
        width = .021 if k=='Mole' else .066 if k in (*HARES,SQUIRREL,'EuropeanFatDormouse') else .057
        height = width*(.88 if k in (*SITTING,*TINY,*CATS) else .75)
        gold = '#e49b26' if k in (*CATS,'Wolf') else '#a25721'
        for side in SIDES:
            def socket(u,v,r):
                x,z,w,h = anatomy.interpolate(self.profile,self.eye_t+u*width/(.072 if k in CATS else .083))
                top = .057+height*(v-u*(.23 if k in CATS else .1))
                bulge = .007+width*.31*(1-r*r)
                return (x,side*(w*sqrt(max(.001,1-((top-z)/h)**2))+bulge),top)

            pts, cols, faces = [self.point(socket(0,0,0))], [INK], []
            n = 16
            for i,r in enumerate((.31,.52,.68,.8,.93,1,1.12)):
                for j in range(n):
                    a = tau*j/n
                    u = cos(a)*r
                    v = sin(a)*r*(1-abs(cos(a))*(.38 if k in CATS else .15))
                    pts.append(self.point(socket(u,v,r)))
                    c = mix('#151119',gold,((u*(1.56 if k in CATS else 1))**2+v*v-.29)*5)
                    c = mix(c,INK,.28+v*.72+(r-.71)*2.85)
                    if i==6:
                        c = mix(self.dark,'#d88338',.29 if v<0 else 0)
                    cols.append(c)
                    b = 1+i*n+j
                    e = 1+i*n+(j+1)%n
                    face = (0,b,e) if not i else (b-n,b,e,e-n)
                    faces.append(face if side<0 else face[::-1])
            mesh(pts,faces,cols)
            self.spot(socket(.16,.31,.32),(width*.176,)*3,'#fff9df',detail=0)

    def nose(self):
        k = self.key
        pig = k in BOARS
        color = PINK if k in (*PIGLETS,'Mole','EuropeanFatDormouse',*CATS) else '#281b21'
        r = .17 if pig else .142 if k in HEAVY else .103 if k in (*DEER,'Wolf') else .068
        x = self.length
        # A broad top plane and a tapered base catch separate values. Boars
        # have a flatter, striated disc, with nostrils set into the front face.
        rows,colors = [],[]
        for dx,w in ((-.027,.68),(.017,1),(.054,.94),(.071,.69),(.073,.11)):
            row = []
            for j in range(12):
                a = tau*j/12
                u = sin(a)
                y = r*w*cos(a)*(1+(.048 if pig else .29)*u)
                z = -.108+r*w*u*(.83 if pig else .72)
                row.append(self.point((x+dx,y,z)))
                colors.append(mix(color,'#eda57e' if pig else '#af8780',(.36*u-.06)*w))
            rows.append(row)
        rings(rows,colors)
        for side in SIDES:
            self.spot((x+.07,side*r*.45,-.109),(.009,r*.19,r*(.256 if pig else .156)),'#160f14',roll=-side*.44)
            if not pig:
                # Follow the actual muzzle instead of using a fixed width.
                mouth = []
                for t,depth,thick in ((5.63,-.44,.002),(6.25,-.56,.008),(6.84,-.48,.007),(7.38,-.28,.002)):
                    xx,z,w,h = anatomy.interpolate(self.profile,t)
                    mouth.append((xx,side*(w*sqrt(1-depth*depth)+.002),z+depth*h,thick))
                self.sweep(mouth,'#542929',sides=4)
            if k in ('EuropeanWaterVole','EuropeanPolecat','Hedgehog',*CATS,
                     'EuropeanFatDormouse',*HARES,SQUIRREL,'BeechMarten'):
                for i in range(3):
                    self.sweep([(x-.052,.07*side,-.13,.006),(x-.078,.205*side,-.164+.024*i,.004),
                                (x-.225+i*.046,side*(.438-.035*i),-.244+.082*i,.0009)],CREAM,sides=3)

    def sweep(self,path,color,sides=10,steps=4):
        # Apply the head transform to tusks, horns and whiskers alike.
        path = [(*self.point((x,y,z)),r*self.scale) for x,y,z,r in path]
        if sides<=4:
            sweep([(*p,r,r,color) for *p,r in path],sides)
        else:
            tube(path,color,sides)

    def ears(self):
        if self.key not in SITTING:
            super().ears()
            return
        squirrel = self.key == SQUIRREL
        for side in SIDES:
            base = (-.087,.158*side,.203)
            bone('ear',side,self.point(base))
            high = .34 if squirrel else .926 if self.key=='EuropeanHare' else .689
            back = .093-side*.058 if squirrel else .334-side*.299
            rows,cols = [],[]
            for i in range(15):
                t = i/14
                breadth = .142 if self.key=='LepusTimidus' else .123
                width = breadth*sin((.17+.828*t)*pi)**.6
                if squirrel:
                    width *= 1-.66*t
                row = []
                for j in range(16):
                    a = tau*j/16
                    q = sin(a)
                    x = -back*t + width*(.28*cos(a)+.67*q*q)+.055*sin(pi*t)
                    y = side*(.139*t+q*width+.063*sin(pi*t))
                    p = anatomy.add(base,(x,y,t*high))
                    row.append(self.point(p))
                    c = '#30212b' if t>.82 else self.fur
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
    'WildBoar': (.941,.478,.516,.101,1.123,.149,1.013,.848,1.258,.669),
    'WildBoarFemale': (.899,.445,.471,.085,1.114,.136,.997,.806,1.189,.682),
    'Squeaker': (.831,.418,.428,.012,.984,.119,.953,.899,1.173,.468),
    'SqueakerEdge': (.861,.416,.403,.01,.997,.117,.971,.924,1.132,.496),
    'Wolf': (1.089,.361,.418,.085,1.182,.14,1.092,1.501,1.041,.614),
    'Lynx': (1.092,.364,.381,-.045,1.065,.153,.955,1.389,.979,.367),
    'EuropeanWildcat': (.871,.313,.337,.008,1.083,.121,.967,1.134,.927,.364),
    'BeechMarten': (.599,.249,.263,.036,1.079,.09,1.063,.823,.839,.465),
    'EuropeanPolecat': (.531,.25,.254,-.019,1.021,.091,1.024,.674,.786,.44),
    'Raccoon': (.74,.413,.429,-.076,.977,.117,.942,.781,1.031,.471),
    'EuropeanBadger': (.662,.421,.398,-.049,.996,.132,.986,.623,.94,.644),
    'EuropeanFatDormouse': (.471,.356,.359,.009,.942,.097,.843,.56,.894,.416),
    'EuropeanWaterVole': (.457,.378,.359,-.018,.887,.09,.843,.462,.889,.39),
    'MarmotaMarmota': (.628,.481,.487,.145,1.011,.128,.805,1.059,1.04,.419),
    'Mole': (.404,.345,.317,-.024,.941,.136,.817,.376,.849,.671),
    'Hedgehog': (.513,.413,.45,-.063,.858,.091,.791,.396,.807,.617),
    'EuropeanBison': (1.112,.536,.563,.188,1.32,.177,1.129,1.128,1.375,.549),
    'BrownBear': (1.171,.579,.621,.086,1.116,.212,1.163,1.342,1.223,.607),
}

# Distance from rump to shoulder and lift of the flank above the pelvis.
# The foreleg socket stays under the withers. Shortening the rear sections
# changes the stride as well as the proportions of the rib cage.
TRUNK = {
    'Squeaker': (.691,.17), 'SqueakerEdge': (.746,.141),
    'EuropeanFatDormouse': (.768,.22), 'EuropeanWaterVole': (.807,.16),
    'MarmotaMarmota': (.921,.186), 'Hedgehog': (.897,.205),
    'Mole': (.978,.045), 'Raccoon': (.913,.148),
    'EuropeanBadger': (1,.076), 'BeechMarten': (1,.162),
    'EuropeanPolecat': (1,.112), 'EuropeanWildcat': (.965,.09),
    'Lynx': (.929,.085), 'Wolf': (1,.071),
}


def rump_shift(key):
    return (1-TRUNK[key][0])*(1.035+.537)


def paw_arch(center,r,fur,claws=False,toes=4):
    """One rounded arch with scalloped knuckles and a continuous flat sole."""
    x,y,z = center
    rows,colors = [],[]
    for forward,radius,lift in [(-.89,.35,.43),(-.53,.79,.53),(-.13,.99,.59),
                                 (.38,1,.44),(.79,.981,.381),(1.12,.899,.35),(1.31,.68,.245)]:
        row = []
        for i in range(4*toes):
            a = tau*i/(4*toes)
            lateral,up = cos(a),sin(a)
            crest = .5-.5*cos(tau*toes*(.5+.5*lateral))
            weight = max(0,forward-.45)
            dx = forward+weight*(.18*crest-.36*lateral*lateral)
            dz = lift*up+.084*weight*crest
            row.append((x+r*dx,y+r*.813*radius*lateral,z+r*max(-.54,dz+lift-.54)))
            tint = mix(fur,INK,.16-.34*up+weight*(1-crest)*.46)
            colors.append(mix(tint,'#f7c072',.18*up*crest))
        rows.append(row)
    rings(rows,colors)
    if claws:
        for i in range(toes):
            v = (i+.5)*2/toes-1
            p = (x+r*(1.078-.222*v*v),y+r*v*.65,z-r*.283)
            rod(p,anatomy.add(p,(.65,.113*v,-.226),r),r*.102,0,'#d3ba9b',5)


def coat(key,x,u):
    c,d,h = PAINT[key]
    grain = .54*sin(12*x-9*u)+.46*sin(9*x-16*u+.72)
    if key in PIGLETS and -.52 < u < .95:
        wiggle = .064*sin(x*5.6+u*3)+.047*sin(13*x+2*u)
        band = cos((11 if key=='Squeaker' else 13.4)*(u+wiggle))
        ink = max(0,min(1,(.74-x)*4,(x+.67)*7))
        c = mix(c,d,(.12-band*(.67 if key=='Squeaker' else 1))*ink)
        c = mix(c,h,(.04+band*(.95 if key=='Squeaker' else .51))*ink)
    elif key == 'Wolf':
        c = mix(c,d,(u+.03+grain*.11)*1.37)
    elif key == 'EuropeanPolecat':
        c = mix(c,d,(abs(x)-.17)*1.43)
    elif key == 'EuropeanWildcat':
        band = cos(x*24+2.6*sin(u*4))
        c = mix(c,d,(band-.36)*1.82 if u>-.38 else 0)
        c = mix(c,d,(u-.93)*20)
    elif key == 'EuropeanBison':
        c = mix(c,d,(x+.37)*1.53+.18*grain)
    elif key == 'RupicapraRupicapra':
        c = mix(c,d,(x-.27)*2.4+.17*grain)
    elif key == 'CapraIbex':
        c = mix(c,d,(u-.48)*1.14)
    elif key == 'Raccoon':
        c = mix(c,d,(u-.32)*.71+.13*grain)
    elif key == 'EuropeanBadger':
        c = mix(c,d,(-u+.21)*1.78)
    elif key == 'Mole':
        c = mix(c,'#8583a2',(.52*u+.11*grain))
    elif key == 'Hedgehog':
        c = mix(c,d,(u+.44)*2.36)
    elif key == 'FallowDeer':
        c = mix(c,h,1-abs(u+.201)*7)
        c = mix(c,d,(u-.902)*9)
    elif key=='RoeDeer':
        c = mix(c,h,(-x-.82+.07*u)*5)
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
    length,arch = TRUNK.get(key,(1,0))
    def flank(x):
        return .537+(x-.537)*length
    lean = key in (*DEER,*CATS,'Wolf','BeechMarten','EuropeanPolecat')
    tuck = .159 if lean else .032
    profile = [(flank(-1.035),z,.04*w,.16*h),(flank(-.941),z,.674*w,.69*h),
               (flank(-.729),z,w,h),(flank(-.539),z+.012,w*.97,h*.96),
               (flank(-.355),z+h*(tuck+arch*.68),w*(.93-tuck),h*(.934-tuck+arch*.39)),
               (flank(-.151),z+h*(.69*tuck+arch),w*.94,h*(.962-tuck*.74+arch*.19)),
               (flank(.092),z+rise*.45+h*arch*.76,w*1.019,h*1.019),
               (flank(.34),z+rise*.88+h*arch*.32,w*1.04,h*swell*.991),
               (.537,z+rise,w,h*swell),(.764,z+rise,.83*w,h*swell*.81),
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
        height = max(center-depth*.837,paw*1.55)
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
        # Contrapposto keeps all four planted feet readable at the game camera.
        stride = side*max(height,.33)*(.217 if rear else -.239)
        foot = x+stride+(-.049 if rear else .038)
        if key=='Mole':
            y *= 1.48 if rear else 2.34
            foot += .045
        knee = x+stride*.29+height*(.093 if rear else -.072)
        heel = x+stride*.77-height*(.137 if rear else .002)
        lower = d if key in (*BOARS,*HEAVY,*DEER,'BeechMarten','EuropeanBadger','EuropeanPolecat','Raccoon') else c
        rr = paw*(.409 if hoof else .63)
        ground = paw*.58
        rows = [(x,y,height,radius,radius*1.13,c),
                (knee,y,height*.79+ground*.21,radius*.824,radius*.957,mix(c,lower,.32)),
                ((knee+heel)*.5,y,height*.601+ground*.399,rr*1.47,rr*1.76,mix(c,lower,.59)),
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
                if key=='EuropeanBison' and not rear:
                    tone = mix(d,tone,i*.126)
                if key=='EuropeanBadger':
                    tone = mix(d,tone,.36-i*.11)
                if key in CATS:
                    tone = mix(tone,light,(i-7)*.17)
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
            spread = .045 if rear else .073
            ball((x,y,.093),(.139,.12 if rear else .184,.091),PINK)
            for i in range(-2,3):
                q = (x+.17-.01*i*i,y+spread*i,.061)
                rod((x,y,.091),q,.039,.031,PINK)
                rod(q,anatomy.add(q,(.064 if rear else .144,.014*i,-.056)),.028,0,CREAM)
        else:
            claws = key in ('EuropeanBadger','EuropeanPolecat','BrownBear','Raccoon')
            tint = mix(c,light,.61) if key in CATS else lower
            paw_arch((x+paw*.22,y,paw*.54),paw,tint,claws,5 if claws else 4)
    part()
    mantle(key,samples)


def mantle(key,samples):
    c,d,h = PAINT[key]
    rng = Random(key)
    # Lay a bent ribbon *on* the changing rib cage. Earlier straight
    # locks stood off the smaller animals and looked like isolated flecks.
    def ribbon(start,angle,run,drop,breadth,tint):
        vertices,colors,faces = [],[],[]
        for i,w in enumerate((.03,.71,1,.58,.025)):
            t = i*.25
            x,z,r,s = anatomy.interpolate(samples,start-run*t)
            for rim in (-1,1):
                a = angle+rim*w*breadth-drop*t*(.73+.27*t)
                vertices.append((x,side*(r+.004)*cos(a),z+(s+.004)*sin(a)))
                base = coat(key,x,sin(a))
                colors.append(mix(base,tint,(.15+.46*w)*(.81+.14*rim)))
            if i:
                faces.append((i*2-2,i*2-1,i*2+1,i*2))
        mesh(vertices,faces,colors)

    for side in SIDES:
        if key in ('FallowDeer','Lynx'):
            for i in range(4,16):
                for j in range(4):
                    if rng.random() < .27:
                        continue
                    # Separate irregular rows of small cream ovals from
                    # the broader, scattered dark patches on the lynx.
                    deer = key=='FallowDeer'
                    u = i+rng.uniform(-.42,.42)
                    x,z,r,s = anatomy.interpolate(samples,u)
                    a = -.043+j*.321+rng.uniform(-.05 if deer else -.136,.05 if deer else .136)
                    w = rng.uniform(.016,.037) if deer else rng.uniform(.014,.046)
                    p = Vector((x,side*(r+.004)*cos(a),z+(s+.004)*sin(a)))
                    q = Vector((0,-side*sin(a),cos(a)))
                    slope = rng.uniform(-.24,.24)
                    marking(p,Vector((w*(1.19 if deer else .91),0,0))+q*w*slope,
                            q*w,mix(c,h if deer else d,rng.uniform(.73,1)))
        if key=='Hedgehog':
            for i in range(1,20):
                for j in range(9):
                    x,z,r,s = anatomy.interpolate(samples,i+rng.uniform(-.38,.38))
                    a = -.26+j*.216+rng.uniform(-.101,.101)
                    root = Vector((x,side*r*cos(a),z+s*sin(a)))
                    out = Vector((rng.uniform(-1.21,-.73),side*cos(a),sin(a)))
                    length = rng.uniform(.12,.183)
                    # One banded four-sided spine replaces two capped rods.
                    cross = out.cross(Vector((1,0,0))).normalized()
                    blade = out.cross(cross).normalized()
                    axes = [cross,blade,-cross,-blade]
                    tip = root+out*length
                    vertices = [root-out*.048+axis*.058 for axis in axes]
                    vertices += [root.lerp(tip,.76)+axis*.017 for axis in axes]
                    vertices.append(tip)
                    tint = rng.choice((d,c,'#704630'))
                    colors = [d,tint,c,tint]+[mix(tint,rng.choice((h,'#d79951','#f4d7ac')),.58)]*4+[h]
                    faces = [(k,(k+1)%4,(k+1)%4+4,k+4) for k in range(4)]
                    faces.extend((k+4,(k+1)%4+4,8) for k in range(4))
                    mesh(vertices,faces,colors)
            continue

        for i in range(6,19):
            a = rng.uniform(.12,1.28)
            run = rng.uniform(1.7,3.21)
            drop = rng.uniform(.21,.49) if i>11 else rng.uniform(.03,.27)
            tint = mix(d,c,.33) if rng.random()<.41 else mix(c,h,.54)
            ribbon(i,a,run,drop,rng.uniform(.045,.112),tint)
            if i%3==0:
                ribbon(i+.39,a+.149,run*.74,drop*.82,.037,mix(c,h,.43))
        # Overlap strokes where the mane turns down the shoulder. Their
        # normals follow the rib cage even at grazing camera angles.
        if key in (*HEAVY,'Wolf'):
            for _ in range(11):
                start = rng.uniform(12.17,17.4)
                a = rng.uniform(.47,1.37)
                tone = mix(coat(key,samples[int(start)][0],sin(a)),d,rng.uniform(.11,.52))
                ribbon(start,a,rng.uniform(.91,2.19),rng.uniform(.44,.81),
                       rng.uniform(.051,.151),tone)
    if key in ('WildBoar','WildBoarFemale','EuropeanBison','Wolf'):
        # Break the continuous crest in a few places only. Sample the back
        # at each endpoint so the stroke cannot stick out like a spike.
        for _ in range(11):
            i = rng.uniform(9,17.6)
            y = rng.uniform(-.044,.044)
            run = rng.uniform(.78,1.59)
            lift = rng.uniform(.012,.042)
            def ridge(u,dz):
                x,z,_,s = anatomy.interpolate(samples,i-u*run)
                return (x,y,z+s+dz)
            stroke(ridge(0,-.071),ridge(.51,-.002),ridge(1,lift),
                   .047,.021,mix(c,d,rng.random()*.77),(0,0,1))


def seated(key):
    """The tucked hind legs form one mass with the curved back at rest."""
    c,d,h = PAINT[key]
    squirrel = key==SQUIRREL
    x,z = (.267,1.319) if squirrel else (.493,1.087) if key=='LepusTimidus' else (.652,1.171)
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
    for side in SIDES:
        for i in range(7,18):
            # Combed guard hairs follow the rise behind the shoulders.
            angle = .37+.71*sin(i*7.168)**2
            xx,zz,w,r = anatomy.interpolate(profile,i/3)
            p = Vector((xx,side*w*cos(angle),zz+r*sin(angle)))
            out = Vector((0,side*cos(angle),sin(angle)))
            run = Vector((-.152,.025*side,-.026 if i<13 else -.139))
            tint = mix(c,h,.17+.21*cos(i*2.6))
            stroke(p-out*.064,p+run*.42-out*.009,p+run,.03,.014,tint,out)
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
            wrist = (x+.103,y*.388,.938+side*.028)
            tube([(*root,.109),(x-.146,y*.91,.739,.096),
                  (x+.049,y*.613,.876,.079),(*wrist,.057)],c)
            paw_arch(wrist,.067,c,True)
        else:
            wrist = (x+.031+side*.072,y*.82,.061)
            tube([(*root,.104),(x-.113,y*.89,.495,.089),
                  (x-.036+side*.032,y*.849,.273,.061),(*wrist,.058)],
                 lambda t: mix(c,h,t*t))
            paw_arch(wrist,.112,mix(c,h,.73))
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
        # Angle the strokes along the changing tangent of the plume. Flat
        # ribbons stay flush even where the outer curve turns downward.
        for side in SIDES:
            for i in range(2,8):
                pts,colors,faces = [],[],[]
                for j,breadth in enumerate((.01,.19,.25,.13,.01)):
                    t = j*.25
                    u = i-.76+t*1.37
                    px,py,pz,r = anatomy.interpolate(path,u)
                    center = Vector((px,py,pz))
                    along = Vector(anatomy.interpolate(path,u+.02)[:3])-center
                    across = Vector((along.z,0,-along.x)).normalized()
                    for edge in (-1,1):
                        a = .39*sin(i*2.17)+.29*t+edge*breadth
                        q = center+across*(sin(a)*r)
                        q.y += side*cos(a)*(r+.005)
                        pts.append(q)
                        colors.append(mix(c,'#ffaf46',.16+breadth*(1+.33*edge)))
                    if j:
                        faces.append((2*j-2,2*j-1,2*j+1,2*j))
                mesh(pts,faces,colors)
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
        base = -.881+rump_shift(key)
        part('tail',(base,0,z+.167))
        rows = []
        for i in range(34):
            u = i/33
            radius = t*(.93+.06*sin(pi*u))*(1-max(0,(u-.939)*14.45))
            color = d if cos(u*pi*9)<0 or u>.87 else mix(c,h,.36)
            rows.append((base-1.343*u,.136*sin(u*3.55),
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
        anchor('contact',(.049,0,0))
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
        # Taper into the skull gradually. Keep the nape inside its rear
        # section even as the head rotates away from the player.
        tube([(.37,0,z+rise,w*.764),(.588,0,(z+rise)*.78+level*.22,w*.984),
              (.762,0,(z+rise)*.428+level*.572,w*.846),
              (x,0,level,scale*.184)],b,18,.69,bib)
        if key in ('Wolf','BeechMarten','Lynx','EuropeanBison'):
            for side in SIDES:
                for i in range(4):
                    y = w*(.09+.12*i)*side
                    a = Vector((x-.168,y*.82,level-.049))
                    mid = Vector((x-.138,y,level-.269*scale))
                    tip = .48 if key=='EuropeanBison' else .439 if key=='Wolf' else .371
                    end = Vector((x-.221-.027*i,y*1.23,level-scale*(tip+.041*sin(i*4))))
                    color = mix(d,c,.29) if key=='EuropeanBison' else mix(h,c,.12+.14*i)
                    stroke(a,mid,end,w*.22,w*.063,color,(1,side*.5,0))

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
        for i in range(-3,4):
            y = i*.044
            length = (.57 if key=='EuropeanBison' else .481)-abs(i)*.034
            stroke(head.point((.212,y,-.141)),head.point((.182,y*1.22,-.312)),
                   head.point((.066+.051*cos(i*3),y*1.21,-length-.031*sin(i*2.6))),
                   .068*scale,.048*scale,mix(d,c,.21+.183*cos(i*2)),(1,0,0))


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
