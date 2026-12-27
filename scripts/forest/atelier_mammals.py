"""Painted stag and fox for the sunlit grove.

Each animal has its own silhouette, drawn in longitudinal sections. Anatomical
forms carry broad warm/cool planes of colour, with a few raised brush strokes
along the grain. +X is forward, +Z up. Coordinates are in drawing units and
normalised jointly with bone pivots by shapes.finish.
"""
from math import cos, sin, tau, sqrt
from random import Random
from mathutils import Vector
from shapes import ball, mesh, part

KEYS = ('RedDeer', 'RedFox')
SIDES = (-1, 1)
INK = '#211a21'
CREAM = '#ffedc8'


def mix(a, b, t):
    t = max(0, min(1, t))
    return '#' + bytes(round(x+(y-x)*t) for x,y in zip(
        bytes.fromhex(a[1:]), bytes.fromhex(b[1:]))).hex()


def bone(name, side, pivot):
    part(name+('L' if side > 0 else 'R'), pivot)


def rings(rows, colors):
    n = len(rows[0])
    faces = [tuple(reversed(range(n))), tuple(range(n*(len(rows)-1), n*len(rows)))]
    for i in range(len(rows)-1):
        for j in range(n):
            a = i*n+j
            b = i*n+(j+1)%n
            faces.append((a,b,b+n,a+n))
    mesh([v for row in rows for v in row], faces, colors)


def plane(color, up, seed):
    # Honey light washes over the spine. Reflected earth light warms
    # the undersides while the turning surfaces shade towards plum.
    c = mix(color, '#311e29', max(0, .27-up)*.37)
    c = mix(c, '#ffb348', max(0, up-.46)*.59)
    c = mix(c, '#ffe491', max(0, up-.86)*2.92)
    return mix(c, '#ffdda3' if seed > 0 else '#32222a', abs(seed)*.091)


def sweep(path, n=10, paint=None):
    """Sections (x,y,z,half-width,half-depth,pigment) along a curved spine."""
    rows, colors = [], []
    centers = [Vector(row[:3]) for row in path]
    guide = Vector((0,1,0))
    for i, (x,y,z,w,d,c) in enumerate(path):
        tangent = (centers[min(i+1,len(path)-1)]-centers[max(0,i-1)]).normalized()
        normal = tangent.cross(guide).normalized()
        guide = normal.cross(tangent).normalized()
        row = []
        for j in range(n):
            a = tau*j/n
            v = guide*cos(a)*w+normal*sin(a)*d
            row.append(centers[i]+v)
            if paint:
                colors.append(paint(i,j,v,c))
            else:
                u = v.normalized()
                colors.append(plane(c, u.z*.72-u.x*.32, sin(i*2.71+j*3.3)))
        rows.append(row)
    rings(rows, colors)
    return rows


def soften(path):
    """Halve the arc between landmarks, leaving painted rings at each joint."""
    refined = []
    for i,(a,b) in enumerate(zip(path,path[1:])):
        p,q = path[max(0,i-1)],path[min(i+2,len(path)-1)]
        middle = tuple((9*(u+v)-x-y)/16 for x,u,v,y in zip(p[:5],a,b,q))
        refined.extend((a, (*middle,mix(a[5],b[5],.5))))
    return [*refined,path[-1]]


def stroke(p, q, r, width, thickness, color, normal):
    """Swept, folded lock. A broken edge and a tinted ridge catch the light."""
    p,q,r,normal = map(Vector,(p,q,r,normal))
    across = normal.cross(r-p).normalized()
    vertices = [p, q+across*width, q+normal*thickness, q-across*width*.84, r,
                q-normal*thickness]
    mesh(vertices, [(0,1,2),(0,2,3),(1,4,2),(2,4,3),
                    (0,5,1),(0,3,5),(1,5,4),(3,4,5)],
         [color, mix(color,INK,.12), mix(color,'#ffd67d',.14),
          color, mix(color,INK,.19), color])


def section(profile, x):
    for a,b in zip(profile,profile[1:]):
        if x <= b[0]:
            u = (x-a[0])/(b[0]-a[0])
            return tuple(i+(j-i)*u for i,j in zip(a[1:4],b[1:4]))
    return profile[-1][1:4]


def surface(profile, x, z, side, lift=0):
    lo, hi, w = section(profile,x)
    u = (2*z-lo-hi)/(hi-lo)
    return Vector((x,side*(w*sqrt(max(.001,1-u*u))+lift),z))


def loft(profile, tint, n=20):
    """Sections (x, lower contour, upper contour, demi-breadth, pigment)."""
    rows, colors = [], []
    for i, (x,lo,hi,w,c) in enumerate(profile):
        row = []
        for j in range(n):
            a = tau*j/n
            up = sin(a)
            z = .5*(lo+hi+(hi-lo)*up)
            row.append((x,w*cos(a),z))
            colors.append(tint(i,x,z,up,c,sin(i*2.3+3.7*j)))
        rows.append(row)
    rings(rows, colors)


def daub(profile, side, x, z, length, breadth, color):
    # Keep the stroke flush against the tapered volume. A broken diagonal
    # highlight rather than needle-shaped tufts suggests the direction of fur.
    verts, cols, faces = [], [], []
    widths = (.02,.81,1,.61,.02)
    for i,w in enumerate(widths):
        t = i/(len(widths)-1)
        for j in (-1,0,1):
            dx = x-length*t
            dz = z-length*(.25*t+.31*t*t)+j*w*breadth
            verts.append(surface(profile,dx,dz,side,.11+.36*w-.15*abs(j)))
            cols.append(mix(color,'#ffac42' if j>0 else '#542a1a',.081*abs(j)))
        if i:
            for k in (i*3,i*3+1):
                faces.append((k-3,k-2,k+1,k))
    mesh(verts,faces,cols)


def leg_path(stag, rear, side):
    """Knee, hock, fetlock and toe landmarks beneath the moving shoulder."""
    near = side == -1
    if stag:
        if rear:
            x, y = -74, 18
            k = -86 if near else -68
            h = -106 if near else -77
            f = -119 if near else -56
            path = [(x-4 if near else x+3,107,15.8,18.4),(k,97,12,14),
                    ((k+h)/2,87,9,10.3),(h,77,7.5,8),
                    (h-.8,71,6.2,6.4),((h+f)/2,44,4.6,4.8),
                    (f,19,4.7,5),(f-.5,14,5.2,6.3),(f+2,8,4.7,4.8)]
        else:
            x, y = 37, 18
            k = 29 if near else 46
            h = 23 if near else 59
            f = 16 if near else 70
            path = [(x-5 if near else x+4,108,14.6,16.9),(k,98,10.7,12.5),
                    ((k+h)/2,82,7.7,8.9),(h,66,6.6,7.2),
                    (h,59,6,6.4),((h+f)/2,40,4.5,4.6),
                    (f,19,4.6,4.6),(f-.5,13,5.2,5.8),(f+2,8,4.5,4.7)]
    else:
        if rear:
            x,y = -20,10.7
            k = -12 if near else -29
            h = -23 if near else -49
            f = -15 if near else -53
            path = [(x+3 if near else x-3,65,9.6,13),(k,54,7.8,9),
                    ((k+h)/2,44,5.6,6.5),(h,33,4.8,5.3),
                    (h,28,4,4.6),((h+f)/2,16,3.2,3.4),(f,5,3.6,4)]
        else:
            x,y = 48,10.4
            k = 56 if near else 40
            f = 69 if near else 37
            path = [(x+4 if near else x-4,61,8.7,9.7),(k,52,7,7.4),(k,44,5.2,5.6),
                    ((k+f)/2,29,4.1,4.4),(f-1,16,3.6,3.8),
                    (f,9,4,4.2),(f+1.5,5,4.2,4.3)]
    return y*side, f, path


def trunk(stag):
    # Each shoulder spans four sections. Its underside opens into the leg,
    # sharing the boundary vertices, so there is no cut across the thigh.
    if stag:
        profile = [(-111,130,156,6,'#be5c27'),
                   (-104,119,166,22,'#a94d20'),(-91,114,175,31,'#a4481b'),
                   (-75,112,182,35,'#b95c29'),(-58,112,182,33,'#a94f23'),
                   (-44,110,181,30,'#a45122'),(-30,108,180,29,'#a24a20'),
                   (-10,104,181,31,'#b05024'),(2,102,183,33,'#b95421'),
                   (11,102,186,34,'#a44a22'),(24,102,191,36,'#a24920'),
                   (37,103,194,37,'#a25224'),(51,108,194,33,'#893f1b'),
                   (64,117,186,27,'#6e351c'),(74,131,179,19,'#583021'),
                   (81,144,168,9,'#4a2a21')]
    else:
        profile = [(-44,79,89,5,'#a94117'),
                   (-39,71,97,14,'#b54913'),(-30,67,102,18,'#ca5116'),
                   (-20,65,104,20,'#d05519'),(-10,68,104,19,'#e75e1c'),
                   (-2,70,103,17,'#dc591a'),(7,67,101,16,'#d55215'),
                   (16,63,101,16,'#d44b12'),(25,61,103,17,'#c94715'),
                   (32,60,104,17,'#cd5119'),(40,60,107,19,'#d24c11'),
                   (48,60,110,20,'#d95416'),(56,61,112,19,'#cb4a11'),
                   (64,65,111,17,'#c94b13'),(71,71,106,11,'#c75216'),
                   (75,81,100,5,'#c35915')]

    # Walk the rim of each opening clockwise in the section grid.
    perimeter = [(4,0),(4,1),(4,2),(4,3),(4,4),(3,4),(2,4),(1,4),
                 (0,4),(0,3),(0,2),(0,1),(0,0),(1,0),(2,0),(3,0)]
    openings = {}
    omit, holes = set(), set()
    for side in SIDES:
        for rear,first in ((True,1),(False,9)):
            j0 = 13 if side < 0 else 19
            holes.update((i,j) for i in range(first,first+4) for j in range(j0,j0+4))
            omit.update((i,j) for i in range(first+1,first+4) for j in range(j0+1,j0+4))
            openings[side,rear] = [(first+i,j0+j) for i,j in perimeter]

    index, verts, cols, faces = {}, [], [], []
    for i,(x,lo,hi,w,c) in enumerate(profile):
        for j in range(24):
            if (i,j) in omit:
                continue
            a = tau*j/24
            up = sin(a)
            index[i,j] = len(verts)
            verts.append((x,w*cos(a),.5*(lo+hi+(hi-lo)*up)))
            pigment = plane(c,up,sin(i*1.52+j*3.6))
            if up < -.51 and 4 <= i <= 10:
                pigment = mix(pigment,'#e8af70' if stag else '#f9d397',(-up-.51)*1.81)
                pigment = mix(pigment,'#543020',(-up-.84)*2.7)
            cols.append(pigment)
    for i in range(len(profile)-1):
        for j in range(24):
            if (i,j) not in holes:
                k = (j+1)%24
                faces.append((index[i,j],index[i,k],index[i+1,k],index[i+1,j]))
    for i in (0,len(profile)-1):
        faces.append(tuple(index[i,j] for j in range(24)))

    # Bridge each rim to the leg pivot. The outer haunch carries a warm
    # plane, pulled down towards the knee, while the inside stays in shade.
    pivots = {}
    for (side,rear),rim in openings.items():
        y,f,path = leg_path(stag,rear,side)
        x,z,w,d = path[0]
        top = [index[p] for p in rim]
        ring = []
        for j,k in enumerate(top):
            a = tau*(j-2)/16
            root = Vector(verts[k])
            knee = Vector((x+d*cos(a),y+w*sin(a),z))
            bulge = max(0,side*sin(a))
            pos = root.lerp(knee,.53)
            pos.y += side*bulge*(3.5 if stag else 1.82)
            pos.z += 3.6 if stag else 1.7
            ring.append(len(verts))
            verts.append(pos)
            tint = '#90401c' if stag else '#b94412'
            cols.append(mix(tint,'#3c2123',.18-.11*bulge+.08*sin(j*1.8)))
        for j in range(16):
            faces.append((top[j-1],top[j],ring[j],ring[j-1]))
        pivots[side,rear] = (ring,path,y,f)
    mesh(verts,faces,cols)

    # shapes.mesh uses indices relative to the new block. Earlier vertices
    # are addressed by negative offsets, keeping the leg and body watertight
    # while assigning each ring to its own bone.
    offset = len(verts)
    for (side,rear),(rim,path,y,f) in pivots.items():
        x,z,w,d = path[0]
        bone('legB' if rear else 'legF',side,(x,y,z))
        rows = []
        for i,(xx,zz,ww,dd) in enumerate(path):
            if stag:
                c = mix('#8d401b','#492923',i/7.2)
            else:
                c = mix('#bb4817','#242028',(52-zz)/16)
            if side > 0:
                c = mix(c,'#301f24',min(.24,i*.095))
            rows.append((xx,y,zz,ww,dd,c))
        points, colors, faces = [], [], []
        prev = [k-offset for k in rim]
        for i,(xx,yy,zz,ww,dd,c) in enumerate(soften(rows)):
            row = []
            for j in range(16):
                a = tau*(j-2)/16
                row.append(len(points))
                points.append((xx+dd*cos(a),yy+ww*sin(a),zz))
                color = plane(c,-cos(a)*.51,sin(j*2.11+i*.6))
                colors.append(mix(color,'#ffba54',max(0,-cos(a)-.83)*1.85))
            faces.extend((prev[j-1],prev[j],row[j],row[j-1]) for j in range(16))
            prev = row
        faces.append(tuple(prev))
        mesh(points,faces,colors)
        offset += len(points)

    for (side,rear),(_,path,y,foot) in pivots.items():
        part(('legB' if rear else 'legF')+('L' if side > 0 else 'R'))
        if stag:
            for s in SIDES:
                yy = y+s*2.96
                sweep([(foot+2,yy,11,2.5,4,'#59342a'),(foot+4,yy,8,3,6,'#372227'),
                       (foot+6,yy,3,3.2,7,'#211c22'),(foot+6,yy,.2,3.2,7.4,'#211a22')],8)
        else:
            ball((foot+4,y,4.3),(8.2,5.2,4.2),'#241c23')
            for j in (-1,0,1):
                ball((foot+9-abs(j),y+j*3.2,2.8),(4.1,2.1,2.8),'#29222a')
    part()
    rng = Random(81)
    for side in SIDES:
        for _ in range(11):
            x = rng.uniform(-60,30) if stag else rng.uniform(-12,48)
            b,t,w = section(profile,x)
            z = b+(t-b)*rng.uniform(.47,.85)
            length = rng.uniform(17,30) if stag else rng.uniform(8,18)
            color = rng.choice(('#b65923','#90411d','#aa5123','#bc5924') if stag else
                               ('#cc4c13','#ba420d','#d95814','#db6018'))
            daub(profile,side,x,z,length,length*.15,color)


def brush_tail(stag):
    if stag:
        part('tail',(-103,0,157))
        sweep([(-99,0,161,6,7,'#dd7624'),(-109,0,156,8,6,'#ffb653'),
               (-114,0,148,7,5,'#ffb750'),(-116,0,138,5,4,'#ffcb78'),
               (-113,0,126,.5,.6,'#e59840')])
    else:
        part('tail',(-35,0,88))
        path = [(-28,0,89,7,8,'#b94512'),(-42,0,86,10,11,'#d85516'),
                (-59,-1,77,13,15,'#be4915'),(-74,-3,63,17,19,'#b64213'),
                (-88,-3,47,19,22,'#b24317'),(-101,-1,36,19,21,'#ae4014'),
                (-114,2,29,17,18,'#c55a21'),(-126,5,23,13,14,'#e0a464'),
                (-137,7,18,8,9,'#f0ccaa'),(-145,9,14,3.7,5,'#ffedcf'),
                (-150,10,12,.28,.38,'#fbddaa')]

        def paint(i,j,v,c):
            u = v.normalized()
            grain = .72*sin(j*2.23+i*.27)+.28*cos(j*1.76-i*.17)
            c = mix(c,'#e57021' if grain > 0 else '#5f281c',.27*abs(grain))
            c = plane(c,u.z,grain)
            edge = (i-10.65+1.37*grain)*.92
            return mix(c,mix('#fce9ca','#deb78d',max(0,-u.z)*.71),edge)

        sweep(soften(path),24,paint)
        # Make the white tail tip a fan of unequal tufts. Readable from
        # either side, including when the tail rolls away from the body.
        for i in range(7):
            a = tau*i/7
            up = Vector((-.29*sin(a),cos(a),sin(a)))
            start = Vector((-107,1,35))
            middle = Vector((-126,5,23))
            end = Vector((-144-4*sin(3*i),9,15))
            stroke(start+up*10,middle+up*13,end+up*(7+2*cos(i)),
                   3.9,1.6,mix('#f0cb95',CREAM,.47+.43*sin(i*2.9)),up)
        for side in SIDES:
            # Long primary plumes, split into fine points just above the tip.
            for p,q,r,w,c in [
                ((-49,6,83),(-79,15,68),(-104,15,48),3.5,'#d2631f'),
                ((-62,7,74),(-85,17,53),(-112,13,37),4.1,'#c35515'),
                ((-73,6,59),(-90,17,40),(-112,10,28),3.6,'#943715'),
                ((-94,7,55),(-108,17,41),(-129,12,23),4.2,'#c4571c'),
                ((-97,7,32),(-106,15,24),(-131,10,13),3.9,'#f3d7b4'),
                ((-114,8,35),(-128,13,26),(-147,4,14),3.2,'#fde8ce')]:
                def bend(v):
                    x,y,z = v
                    return x,side*y+max(-2,(-x-99)*.2),z
                stroke(bend(p),bend(q),bend(r),w,1.2,c,(0,side,0))
    part()


def ruff(stag):
    if stag:
        path = [(27,0,139,29,31,'#803c1b'),(43,0,147,34,39,'#733b22'),
                (57,0,162,33,36,'#5c3523'),(67,0,181,29,32,'#603624'),
                (71,0,201,24,25,'#734025'),(72,0,216,18,20,'#a24e26'),
                (75,0,229,14,14,'#a0511e')]
    else:
        path = [(48,0,78,15,18,'#c34c13'),(56,0,85,18,20,'#c64b14'),
                (63,0,94,18,21,'#d45116'),(66,0,102,17,18,'#d85316'),
                (69,0,113,13,15,'#e05913'),(71,0,118,10,12,'#ce4611')]

    def paint(i,j,v,c):
        u = v.normalized()
        # Keep the throat continuous. Long variations in value run along
        # the volume, bending towards the brisket as the coat grows out.
        grain = .61*sin(j*2.3-i*.36)+.39*sin(j*3.3+i*.44)
        c = plane(c,u.z*.6-u.x*.55,grain*.86)
        if stag:
            c = mix(c,'#382424',u.x*.58)
            c = mix(c,'#99421d',(.5-u.x)*max(0, .99-i/11))
            return mix(c,'#b7612c' if grain>0 else '#291c21',abs(grain)*.21)
        cream = mix('#fff2d3','#e3bc8f',.13+.14*grain)
        return mix(c,cream,(u.x-.1+grain*.04)*3.7)

    sections = soften(soften(path))
    rows = sweep(sections,32,paint)

    def lay(side, start, arc, run, turn, radius, pigment, lift):
        """Lay a tapered ribbon directly over the moving neck surface.

        The centre line runs down the sweep. The edges follow the tangents of
        each cross section rather than forming a pile of separate wedges.
        """
        verts, colors, faces = [], [], []
        for i,width in enumerate((.04,.58,.92,1,.83,.69,.38,.23,.015)):
            t = i/8
            row = max(0,min(len(rows)-1.0001,start-t*run))
            a = int(row)
            b = a+1
            center = Vector(sections[a][:3]).lerp(Vector(sections[b][:3]),row-a)
            for j in (-1,0,1):
                angle = arc+turn*t+.21*sin(4*t)+width*radius*j
                angle = (angle if side>0 else 16-angle)%32
                k = int(angle)
                m = (k+1)%32
                here = rows[a][k].lerp(rows[a][m],angle-k)
                there = rows[b][k].lerp(rows[b][m],angle-k)
                pos = here.lerp(there,row-a)
                outward = (pos-center).normalized()
                # Sink the edges into the throat, leaving a fine raised
                # centre line and one projecting point at the very end.
                ridge = .76*t*t+.42*width
                level = .13+lift*ridge*(1-abs(j)*min(.98, width*4))
                verts.append(pos+outward*level)
                tone = mix(pigment,'#e39d4f' if j>0 else '#331d1f',.083*abs(j))
                colors.append(mix(tone,'#47251b',t*.092))
            if i:
                for k in (3*i,3*i+1):
                    face = (k-3,k-2,k+1,k)
                    faces.append(face if side>0 else face[::-1])
        mesh(verts,faces,colors)

    for side in SIDES:
        if stag:
            # Break the straight ridge behind the ear and lead its gloss
            # into the longer locks below the withers.
            for i in range(6):
                z = 219-i*4
                x = 56-i*1.9
                stroke((x+5,side*8,z),(x-.9,side*12,z-4),
                       (x-11+2*sin(i*4),side*11,z-8-3*cos(i)),3.4,1.5,
                       mix('#73371e','#da8632',.42+.32*sin(i)),(-1,side*.38,.48))
            # A sparse, broken contour against the light.
            stroke((82,side*6,210),(94,side*7,198),(101,side*7,184),
                   4.4,1.9,'#563120',(1,side*.4,0))
            stroke((87,side*8,192),(98,side*10,177),(95,side*11,159),
                   4.7,1.77,'#4a291c',(1,side*.6,0))
            stroke((80,side*10,171),(91,side*11,158),(84,side*12,142),
                   4.1,1.73,'#55301c',(1,side*.56,0))
            # Group locks by the changes in direction beneath the jaw, through
            # the mane, and across the shoulder. A few project into the light.
            for values in [
                (20,-7.5,6,-.63,.89,'#673a22',4.8),
                (18,-6.3,8,.76,1.15,'#58301e',3.1),
                (15,-7.4,8,.34,.75,'#47251c',4.4),
                (13,-5.2,6,-.66,.72,'#57301e',2.5),
                (18,-4.9,7,-.5,.61,'#83462a',1.4),
                (16,-3.3,8,-1.0,1.17,'#60301c',1.55),
                (19,-2,6,-1.29,.74,'#864d27',1.3),
                (14,-1.7,8,-1.27,.87,'#733b1e',1.4),
                (10,-.49,6,-.6,.64,'#66361f',1.21),
                (19,.43,8,-.54,.76,'#96532a',1),
                (16,.86,9,.29,1.07,'#763820',1.55),
                (20,2.64,8,-.41,.82,'#9f5426',1.6),
                (16,4,9,.9,.72,'#af5c27',2.7),
                (19,6.7,9,.27,.8,'#da7f2d',3.4)]:
                lay(side,*values)
        else:
            for i in range(5):
                y = side*(1.8+2.58*i)
                stroke((75,y*.6,101),(82-i*.67,y,88),(77-2.8*i,y,62+3*i+2*cos(i)),
                       3.3,1.16,mix('#f3ce93',CREAM,.5+.47*cos(i*4)),(1,side*.5,0))
            for values in [
                (16,-7.1,9,.46,1.22,'#ffedcc',2.4),
                (13,-5.8,10,-.94,1.12,'#fff4d9',2.4),
                (16,-4.6,8,-.66,1.04,'#ffe6bd',1.7),
                (15,-3.5,10,-.41,.69,'#fff0cf',1.2),
                (12,-2.25,8,-.31,.82,'#e9b580',1.2),
                (14,-.52,7,-.99,.92,'#c64e10',1.22),
                (16,2.4,8,-1.05,.82,'#ed731c',1.4),
                (15,4.4,7,.54,1,'#d86319',1.7)]:
                lay(side,*values)


def face(stag):
    if stag:
        profile = [(52,219,235,6,'#723423'),(59,211,245,14,'#a65024'),
                   (69,207,249,18,'#b65929'),(78,207,247,18.3,'#c26931'),
                   (84,208,243,16.3,'#bc602a'),(90,210,238,13,'#c66a2b'),
                   (99,211,234,10,'#cb7030'),(109,212,231,9.3,'#d17837'),
                   (116,216,229,8,'#c76c2e'),(120,221,227,4,'#9b4e24')]
        eye_x, eye_z, width, height = 82,232,4.91,3.96
        nose = (118.7,0,224.8)
    else:
        profile = [(53,110,122,6,'#b83e14'),(60,102,129,12,'#cd4713'),
                   (69,99,133,15.5,'#d84f13'),(76,102,134,15,'#e55c16'),
                   (83,105,131,13,'#eb6016'),(89,107,126,10,'#e96318'),
                   (95,108,121,7.9,'#e96b1b'),(103,109,119,6,'#df6015'),
                   (110,111,118,4,'#d7500e'),(112,114,116,2,'#90301a')]
        eye_x, eye_z, width, height = 86,121,3.64,2.65
        nose = (110.3,0,116)

    def paint(i,x,z,up,c,seed):
        c = plane(c,up,seed)
        if stag:
            c = mix(c,'#ffd089',max(0,1-abs(x-110)*.067)*max(0,.54-up))
            return mix(c,'#713c24',(-up-.63)*1.63)
        boundary = 113.8+1.2*cos((x-76)*.16)-max(0,76-x)*.55
        return mix(c,'#fff0d4',(boundary-z)*.73+.4)

    loft(profile,paint,28)
    for side in SIDES:
        def point(x,z,lift=0):
            return surface(profile,x,z,side,lift)

        # Almond lids with a copper lower rim, a near-black pupil and a
        # single sharp reflection. The ring follows the muzzle in depth.
        pts = [point(eye_x,eye_z,2.07 if stag else 1.47)]
        cols = [INK]
        faces = []
        n = 16
        for i,r in enumerate((.36,.54,.72,.86,1,1.13,1.34)):
            for j in range(n):
                a = tau*j/n
                u = r*cos(a)
                v = r*sin(a)*(1-(.14 if stag else .27)*abs(cos(a)))-u*(.09 if stag else .2)
                lift = .29+height*.39*max(0,1-r*r)
                pts.append(point(eye_x+u*width,eye_z+v*height,lift))
                if i < 2:
                    # A horizontal pupil on the stag and a narrower vertical
                    # pupil on the fox, painted into the cornea itself.
                    pupil = v*v*2.21+u*u if stag else u*u*2.49+v*v
                    c = mix('#161118','#af6024',min((pupil-.28)*4,.65-v*.67))
                elif i == 2:
                    c = mix('#bf6a21','#30191b',.33+v*.8)
                elif i <= 4:
                    c = '#22141a'
                elif i == 5:
                    c = '#592d1d' if v > 0 else '#bb7435'
                else:
                    c = '#af5022' if stag else '#d74a0d'
                cols.append(c)
                k = 1+i*n+j
                m = 1+i*n+(j+1)%n
                faces.append((0,k,m) if i == 0 else (k-n,k,m,m-n))
        mesh(pts,faces if side < 0 else [f[::-1] for f in faces],cols)
        shine = .8 if stag else .62
        ball(point(eye_x+width*.12,eye_z+height*.29,2.05 if stag else 1.63),
             (shine,shine*.85,shine), '#fffbe4')
        normal = (0,side,0)
        stroke(point(eye_x-width*1.82,eye_z+height*.63),
               point(eye_x-width*.39,eye_z+height*1.46,.5),
               point(eye_x+width*1.23,eye_z+height*.75),
               height*.35,.61,'#e5984d' if stag else '#ff962e',normal)
        if stag:
            stroke(point(73,225,.1),point(84,222,.7),point(96,223,.2),2.7,.71,
                   '#cb7235',normal)
            stroke(point(85,231,.2),point(89,229,.58),point(96,226,.1),1.16,.49,
                   '#72381c',normal)
            stroke(point(96,218,.1),point(104,219,.67),point(114,220,.2),1.93,.62,
                   '#ecc288',normal)
            mouth = [(102,218.4),(106,217.9),(111,217.6),(115,218.2)]
        else:
            # The warm cheek and cool, lighter lower edge interleave.
            for p,q,r,w,c in [
                    ((89,114),(77,112),(62,17,101),3.9,'#f8e5c8'),
                    ((82,111),(70,109),(59,17,97),3.2,'#f3d6ad'),
                    ((85,117),(73,115),(56,17,103),3.2,'#d64b0a'),
                    ((78,119),(70,117),(54,16,110),2.9,'#bd3d0e')]:
                stroke(point(*p),point(*q,1.17),(r[0],side*r[1],r[2]),w,1.03,c,normal)
            stroke(point(87,120,.19),point(91,118.8,.57),point(96,117,.12),
                   .88,.36,'#7a321a',normal)
            for i in range(4):
                root = point(103-i*1.62,115.1-.51*i)
                sweep([(*root,.236,.236,'#65422a'),
                       (98-i*.78,side*10,115.8-i*.73,.154,.154,'#ecbd87'),
                       (92+i*.69,side*(17.3-i*.4),117-i*2.27,.036,.036,CREAM)],4)
            mouth = [(94,114.4),(99,113.8),(105,113.4),(109,113.6)]
        sweep([(*point(x,z,.24),.51 if i else .12,.51 if i else .1,'#44221d')
               for i,(x,z) in enumerate(mouth)],7)

    x,y,z = nose
    scale = 1.07 if stag else .72
    ball(nose,(5.5*scale,7.4*scale,4.3*scale),INK,(0,-.21,0))
    for side in SIDES:
        ball((x+2.94*scale,side*4.86*scale,z+.41*scale),
             (1.57*scale,1.77*scale,1.08*scale),'#0f1016')
        ball((x+1.4*scale,side*3.5*scale,z+3.44*scale),
             (1.7*scale,1.31*scale,.58*scale),'#8d6252')


def ear(stag,side):
    if stag:
        base = Vector((65,side*10,236))
        length = Vector((-23-side*2,side*26,18+side*2))
        face = Vector((.78,side*.63,.17)).normalized()
        size = 10.1
    else:
        base = Vector((68,side*9,124))
        length = Vector((-5-side*4,side*10,29+side))
        face = Vector((.71,side*.71,0)).normalized()
        size = 9.3
    bone('ear',side,base)
    across = length.cross(face).normalized()
    rows, colors = [], []
    for t,w in [(0,.47),(.24,.97),(.35,1),(.56,.84),(.77,.56),(.88,.33),(.975,.145),(1,.035)]:
        row = []
        center = base+length*t+face*(2*sin(t*3.14))
        for i in range(16):
            a = tau*i/16
            u,v = cos(a),sin(a)
            row.append(center+across*(size*u*w)+face*(size*w*(.37*v+.46*u*u)))
            color = '#653622' if stag else '#2d1b23'
            if v > .64:
                color = '#623223' if stag else '#722d1b'
                if t > .32 and t < .8 and v > .8:
                    color = '#d58a47' if stag else '#ffbb5f'
            elif v > -.21 and v < .34:
                color = '#ee973b' if stag else '#f7861f'
            if t > .87 and not stag:
                color = INK
            colors.append(color)
        rows.append(row)
    rings(rows,colors)


def antler(side):
    # The beams turn out from the forehead, flatten, and sweep backwards.
    # Narrow cream tips and a sunlit bevel pick out the forked crown.
    def beam(values):
        path = [(x,side*y,z,r,r*1.04,mix('#62301a','#f6c581',max(0,1-r/3.6)))
                for x,y,z,r in values]
        def tint(i,j,v,c):
            u = v.normalized()
            return mix(mix(c,'#3c241e',max(0,.18-u.z)*.56),
                       '#ffd06e',max(0,u.z*.84-u.x*.44-.28)*1.32)
        sweep(soften(path),8,tint)

    # The beam lifts above the ear and rolls out to a three-point crown.
    # A slight difference in the forks keeps the two sides readable in profile.
    skew = 3*side
    # Dark pedicle and pale, knobbly coronet where the beam meets the skull.
    ridge = []
    for center,radius in [((75,side*9,243),6.4), ((73,side*11,247),8.25),
                          ((72,side*12,249),6.2)]:
        radius_vec = Vector((.84,.52*side,0))*radius
        axis = Vector((-.47,side*.73,.76)).normalized()
        height_vec = axis.cross(radius_vec)
        ridge.append([Vector(center)+(cos(a)*radius_vec+sin(a)*height_vec)*(1+.076*sin(7*a))
                      for a in (tau*j/16 for j in range(16))])
    rings(ridge,['#6b311f']*16+['#c28c58','#916134']*8+['#65432a']*16)
    beam([(75,8,242,6.1),(70,14,251,6.7),(62,22,257,6),
          (51,29,260,5.1),(38,37,262,4.6),(26,45,266,4.4),
          (13,52,271,4.86),(-1,56,274,4.7),(-17,58,273,4.34),
          (-28,58,275,3.21),(-37,56,281,2.86),(-43,54,291,2.12),
          (-45+skew,53,301,.31)])
    beam([(70,14,251,4.31),(78,17,255,3.66),(86,19,262,3.2),
          (90,22,270,2.35),(91,24,279,1.23),(90+skew*.4,26,284,.27)])
    beam([(51,29,260,4.4),(46,32,265,3.87),(43,36,273,3.23),
          (40,39,283,2.54),(35,41,294+skew,1.55),(31,42,299+skew,.21)])
    beam([(13,52,271,4.45),(6,55,277,3.9),(2,59,284,3.35),
          (-1,63,296,2.84),(-4,64,307,1.57),(-8+skew,64,315,.26)])
    beam([(-15,58,273,4.35),(-21,63,279,3.63),(-24,68,287,2.53),
          (-25,71,297,1.47),(-26,72,304+skew,.3)])
    beam([(-22,58,274,3.18),(-32,64,273,2.84),(-44,68,276,2.41),
          (-51,69,282,1.55),(-55,69,290,.24)])


def build(key):
    if key not in KEYS:
        raise KeyError(key)
    stag = key == 'RedDeer'
    part()
    trunk(stag)
    brush_tail(stag)
    ruff(stag)
    part('head',(67,0,216) if stag else (67,0,109))
    face(stag)
    for side in SIDES:
        if stag:
            antler(side)
        ear(stag,side)
        part('head')
    part()
