"""The sunlit beech. Model space faces -Y, with Z up and about 1000 units to the crown."""
from math import cos, sin, pi, tau, sqrt
from random import Random

from shapes import anchor, mesh, part

# Cool reflected light in the recesses, warm ochre and lemon facing the break in the canopy.
WOOD = ('#2a2627','#352b28','#40332c','#4d3c31','#5c4939','#715844','#856446',
        '#a87b4c','#c49558','#dfae67','#f4c97a')
GREEN = ('#102e23','#153927','#204529','#31572a','#486627','#637b23','#889325',
         '#c1b731','#dfc744','#f6d957','#ffe681')
MOSS = ('#43471b','#626825','#81902b','#a5a835','#c3b83e','#ebd36b')
LICHEN = ('#7e795e','#96916e','#b5ac89','#d1c599')


def paint(ramp, value):
    return ramp[min(len(ramp)-1, max(0, round(value)))]


def offset(p, a, d, z=0):
    return p[0]+cos(a)*d, p[1]+sin(a)*d, p[2]+z


def between(p, q, t):
    return tuple(x+(y-x)*t for x,y in zip(p,q))


def cross(p, q):
    a,b,c = p
    x,y,z = q
    return b*z-c*y, c*x-a*z, a*y-b*x


def unit(p):
    r = sqrt(sum(x*x for x in p))
    return tuple(x/r for x in p)


def refine(path, steps):
    """Interpolate position and radius through the drawn outline of a bough."""
    result = []
    for i in range(len(path)-1):
        pts = (path[max(0,i-1)],path[i],path[i+1],path[min(len(path)-1,i+2)])
        for k in range(steps):
            t = k / steps
            result.append(tuple(a+(b-a)*t*t*(3-2*t)+.5*t*(1-t)*((1-t)*(b-u)+t*(a-v))
                                for u,a,b,v in zip(*pts)))
    return result + [path[-1]]


def limb(rng, path, sides=9, steps=2, twist=.39, root=False, wood=WOOD):
    """Flute the wood in spiralling bands. Each plane has an independent brush color."""
    rings, shades = [], []
    line = refine(path, steps)
    phase = rng.random()*tau
    for i,p in enumerate(line):
        t = i/(len(line)-1)
        before,after = line[max(0,i-1)],line[min(i+1,len(line)-1)]
        axis = unit(tuple(after[j]-before[j] for j in range(3)))
        if i == 0:
            across = (1,0,0) if abs(axis[0]) < .92 else (0,1,0)
        up = unit(cross(axis,across))
        across = cross(up,axis)
        ring, color = [], []
        for k in range(sides):
            a = tau*k/sides
            theta = a + twist*(t + .11*sin(7*t+phase))
            wave = sin(5*a+phase) + .52*sin(9*a-t*6) + .36*sin(17*a+t*5)
            r = p[3]*(1+.083*wave+rng.uniform(-.043,.043))
            normal = tuple(cos(theta)*x+sin(theta)*y for x,y in zip(across,up))
            q = tuple(p[j] + normal[j]*r for j in range(3))
            if root or path[0][2] == 0:
                # Bury the toe, including the thin secondaries. The whole
                # mesh is normalized to its lowest point at export.
                sink = 25*t**3 if root else 0
                q = (q[0],q[1],max(0,q[2]-sink))
            ring.append(q)
            # A gold rim on the sunward side, then cool reflected light on the shaded face.
            nx,ny,nz = normal
            sun = max(0, -.93*nx-.32*ny+.52*nz)
            shade = 2.28 + 6.3*sun**2 + 1.38*wave + rng.uniform(-.62,.62)
            shade -= min(1.25,max(0,(p[2]-320)/180))
            color.append(shade)
        rings.append(ring)
        shades.append(color)

    # Share the ring normals across each fluted limb. The second UV band
    # unwraps bark along its actual path, including the horizontal perch.
    points, faces, paintwork, uv = [], [], [], []
    distance = 0
    for i,row in enumerate(rings):
        if i:
            distance += sqrt(sum((line[i][d]-line[i-1][d])**2 for d in range(3)))
        for k,point in enumerate(row):
            points.append(point)
            uv.append((2+k/sides, distance/1000))
            paintwork.append(paint(wood,shades[i][k]))
            if i:
                b = i*sides
                j = (k+1)%sides
                faces.append((b+k-sides,b+j-sides,b+j,b+k))
    mesh(points, faces, paintwork, uv)
    mesh(rings[-1], [tuple(range(sides))], wood[4])
    if sides >= 13:
        grain(rings,line,shades,wood)
    return rings


def grain(rings,line,shades,wood):
    """Narrow painted splinters run along the twisting facets of the larger limbs."""
    rng = Random(line[0][0]+line[-1][2])
    sides = len(rings[0])
    for k in range(sides):
        for i in range(1, len(line)-2):
            if rng.random() > .54 or line[i][3] < 14:
                continue
            tint = shades[i][k] + rng.choice((-3,-2,1,2))
            j = (k+1)%sides
            t = rng.uniform(.16,.56)
            path = []
            for h,w in [(i-1,0),(i,rng.uniform(.2,.66)),(i+1,.22),(i+2,0)]:
                left, right = rings[h][k],rings[h][j]
                # Lift the paint just above each flute even over curved roots.
                outward = 1 + min(.055,1.3/line[h][3])
                path.append(between(line[h],between(left,right,t),outward))
                if w:
                    path.append(between(line[h],between(left,right,t+w),outward))
            mesh(path, [(0,2,1),(1,2,3),(2,4,3),(3,4,5)], paint(wood,tint))


def bark_patch(rng, center, width, height, color, tilt=.18):
    """A flake of lichen or moss. The front-facing fan sits just above the wood."""
    x,y,z = center
    rim = []
    for k in range(7):
        a = tau*k/7
        r = rng.uniform(.79,1.26)
        u,v = cos(a)*width*r, sin(a)*height*r
        rim.append((x+u+tilt*v,y-.44*u,z+v))
    mesh(rim+[(x,y-1.46,z)], [(k,(k+1)%7,7) for k in range(7)],color)


def moss(rings, angle):
    """Broken paint daubs cling to the rising faces of the flared roots."""
    rng = Random(angle)
    for i, row in enumerate(rings[3:-1],3):
        # Choose the exposed crest of the root as it rolls towards the soil.
        crest = max(range(len(row)), key=lambda k: row[k][2]-.75*row[k][1])
        for j in range(-2,3):
            if rng.random() < (.75 if abs(j)>1 else .39):
                continue
            k = (crest+j)%len(row)
            l = (k+1)%len(row)
            a,b,c,d = row[k],row[l],rings[i+1][l],rings[i+1][k]
            def surface(x,y):
                p = between(between(a,b,x),between(d,c,x),y)
                return p[0]-1,p[1]-1.5,p[2]+2
            value = rng.uniform(.5,3.3) - abs(j)*.45
            verts = [surface(.45+.46*cos(tau*k/9)+.14*sin(i+k*2.8),
                             .5+.65*sin(tau*k/9+.3)+.12*cos(k*3.7)) for k in range(9)]
            mesh(verts+[surface(.45,.45)],[(k,(k+1)%9,9) for k in range(9)],
                 [paint(MOSS,value+v) for v in (-.6,-.3,.1,.4,.1,-.5,-.7,-.4,-.6,.43)])
            for _ in range(rng.randint(1,4)):
                u = rng.random()
                p = surface(u,rng.random())
                bark_patch(rng,(p[0],p[1]-1,p[2]+2),rng.uniform(2,6),rng.uniform(2,6),
                           paint(MOSS,value+rng.uniform(-.4,1.65)))


def root_verge(key, radius):
    """Tufts and leaf litter belong to the tree, so they follow its scale and pose."""
    rng = Random('forest-floor-'+key)
    deep = ('#203524','#344627','#465322','#6b7628','#8b9027','#c3ad35','#ebcd4b','#ffe177')
    copper = ('#513528','#7f4324','#ad5320','#d07926','#f59935','#f9be4a')
    # A low broken bank over the tapering toes. Its rim returns to the
    # soil between each pair of roots, with no vertical edge at ground level.
    soil = Random('moss-'+key)
    for i in range(34):
        a = i*2.4
        p = offset((0,0,0),a,radius*soil.uniform(.48,1.01))
        long = soil.uniform(36,79)
        wide = soil.uniform(26,54)
        h = soil.uniform(7,19)
        shade = 1.8-1.2*cos(a)+soil.uniform(-.5,.58)
        points, faces, tones = [(*p[:2],h)], [], [paint(deep,shade+.28)]
        for row,scale in enumerate((.59,1)):
            for j in range(11):
                u = tau*j/11
                d = scale*soil.uniform(.81,1.16)
                xy = offset(offset(p,a,d*long*cos(u)),a+pi/2,d*wide*sin(u))
                # Leave the front resident slot flat under the mushroom stems.
                top = min(h,max(0, .4*(261+xy[1]))) if abs(xy[0])<78 else h
                points.append((*xy[:2],top*soil.uniform(.51,.92) if not row else 0))
                tones.append(paint(deep,shade+soil.uniform(-.91,.75)-1.17*row))
                k, nxt = j+1, (j+1)%11+1
                faces.append((k,k+11,nxt+11,nxt) if row else (0,k,nxt))
        mesh(points,faces,tones)
    # Break the ground line in short groups with clear spaces between them.
    # The tallest fronds sit behind the roots. Keep the mushroom slot clear.
    patches = []
    for i in range(23):
        a = i*2.4 + rng.uniform(-.15,.15)
        near = sin(a)<-.52
        x,y,_ = offset((0,0,0),a,radius*rng.uniform(.62,1.09))
        size = rng.uniform(15,33) if near else rng.uniform(21,52)
        value = 2.8-1.72*cos(a)+rng.uniform(-.7,.9)
        patches.append((x,y,size,value))
    if key == 'Beech':
        # Yellow-green strokes sweep from the lit root to the mushrooms.
        patches += [(-243,-99,39,4.8),(-187,-160,31,5.2),(-150,-211,23,5.6),
                    (-110,-244,34,4.7),(-76,-281,27,5.1),(-64,-303,16,4.6),
                    (-26,-283,19,3.3),(29,-270,26,2.7),(63,-271,28,2.4),
                    (113,-235,27,3.6),(136,-199,38,2.4),(175,-94,31,2.2)]
    for x,y,size,value in patches:
        a = x*.03+y*.04
        for j in range(rng.randint(3,6)):
            base = offset((x,y,0),rng.random()*tau,rng.uniform(2,43))
            if abs(base[0])<51 and base[1]<-273:
                continue
            for k in range(rng.randint(4,7)):
                # Sweep a broad, curved brush shape out of a dark contact point.
                angle = k*2.4+a
                h = size*rng.uniform(.29,1.05)
                reach = size*rng.uniform(.27,1.17)
                w = rng.uniform(.085,.256)*size
                middle = offset(base,angle,reach*.47,h*.73)
                shoulder = offset(base,angle,reach*.77,h*.96)
                level = value+rng.uniform(-1.15,1.55)
                stroke = [base,offset(middle,angle+1.57,w),offset(shoulder,angle+1.57,.64*w),
                          offset(base,angle,reach,h),offset(shoulder,angle-1.57,.51*w),
                          offset(middle,angle-1.57,.82*w),middle]
                mesh(stroke,[(b,(b+1)%6,6) for b in range(6)],
                     [paint(deep,level+v) for v in (-4,-.7,.36,1.4,.78,-.36,-1.41)])
        # Warm fallen leaves beneath the sycamore, mossy strokes elsewhere.
        for j in range(rng.randint(7,15)):
            base = offset((x,y,0),rng.random()*tau,rng.uniform(7,122 if key=='Sycamore' else 77))
            angle = a+rng.uniform(-1,1)
            w = rng.uniform(4,14 if key=='Sycamore' else 9)
            middle = offset(base,angle,1.3*w,rng.uniform(2,4))
            palette = copper if key=='Sycamore' and rng.random()<.81 else deep
            level = (3.2 if palette is copper else value-.46)+rng.uniform(-1.5,1.5)
            rim = [offset(offset(base,angle,u*w,h),angle+pi/2,v*w) for u,v,h in
                   ((0,0,0),(.74,.62,1),(1.44,1,2),(2.1,.79,1),(3.19,.21,0),
                    (2.16,-.54,1),(1.4,-.81,2),(.49,-.45,0))]
            mesh(rim+[middle],[(b,(b+1)%8,8) for b in range(8)],
                 [paint(palette,level+v) for v in (-2,-.5,.42,.1,-.7,-.3,-.34,-.8,.58)])


def bole(rng):
    # A continuous S from the root flare into the leader, heavier on the left
    # below the perch and pulled to the right at the first high fork.
    path = [(-26,0,0,144),(-22,4,49,110),(-14,7,113,87),
            (-5,6,181,78),(4,5,245,76),(20,7,319,74),
            (32,3,405,71),(30,0,480,75),(17,3,553,64),
            (6,16,644,52),(-10,21,728,44),(-6,25,824,26),(13,40,930,8)]
    rings = limb(rng,path,31,3,twist=2.24)
    anchor('trunk', (5,-72,227))

    # Sweeping buttresses splay out around the tree, with the two front roots
    # framing the mushrooms. The taper continues under the soil at their tips.
    for a, length, width, start in [
        (-2.92,304,51,277),(-2.34,270,58,216),(-1.93,175,32,147),
        (-1.11,245,45,240),(-.52,203,39,167),(-.15,261,41,222),
        (.62,222,37,183),(1.29,194,36,135),(2.05,227,47,193),(2.6,204,38,206),
    ]:
        bend = rng.uniform(-.31,.31)
        knots = [(0, .035, 1, .42),(.18,.145,.72,.75),(.58,.31,.38,1),
                 (.95,.51,.16,.74),(.74,.77,.065,.48),(.29,1,0,.12)]
        points = [(*offset((.13*start*z-21,0,start*z), a+bend*u, length*r), width*w)
                  for u,r,z,w in knots]
        ribs = limb(rng,points,13,3,twist=.73,root=True)
        toe = points[-3]
        end = offset(points[-1],a+1.4,48,-21)
        limb(rng,[toe[:3]+(width*.47,), (*offset(toe,a+.59,53,-23),width*.33),
                  (*end,5)],7,3,root=True)
        if a < -2 or a == -.52:
            moss(ribs, a)
    for i in range(43):
        row = rings[rng.choice((7,8,9,11,12,13))]
        p = min(row,key=lambda q:q[1]+.53*q[0])
        p = offset(p, -pi/2, 2)
        bark_patch(rng,(p[0]+rng.uniform(-9,11),p[1]-2,p[2]+rng.uniform(-13,15)),
                   rng.uniform(2,7),rng.uniform(3,10),rng.choice(LICHEN))


def blade(p, a, length, width, rise, value, colors=GREEN, roll=0):
    """Sweep a curved midrib, with offset lobes and a rolled, tapering blade.

    U runs from petiole to tip. Integer V selects a brush profile. Its
    fraction measures distance across the midrib, even during animation.
    """
    phase = p[0]*.38 + p[1]*.56 + p[2]*.15 + a*3.14
    row = int(phase*13.7) % 16
    bend = .43*sin(phase)
    arch = .39 + .27*cos(phase*1.4)
    twist = .36*sin(phase*1.91)
    shoulder = .14*cos(phase*.69)
    # The real margin carries the large curves. The shader cuts smaller
    # scallops inside it, allowing the short, interior leaves fewer rows.
    if length > 59:
        profile = [(.09,.55),(.27,.9),(.465,1),(.58,.94),(.72,.88),(.87,.56),(.955,.26)]
    elif length > 40:
        profile = [(.125,.62),(.34,.97),(.56,1),(.795,.77),(.92,.40)]
    else:
        profile = [(.17,.77),(.49,1.08),(.81,.80),(.92,.38)]
    vertices, faces, tones, uv = [p], [], [paint(colors,value-1.7)], [(0,row+.5)]
    for i,(t,w) in enumerate(profile):
        base = len(vertices)
        for side in (-1,0,1):
            # Stagger the notches. Vary the arch along both margins to avoid
            # a rigid central fold or a flat triangle at the tip.
            u = t + (shoulder+.043*side*sin(phase+3*t))*sin(pi*t)
            v = side*w*(1+.13*side*cos(phase+5*t)+.061*sin(13*u+phase))
            curve = bend*sin(u*pi*.86) + .20*twist*u
            lift = arch*sin(pi*u) - .26*v*v + v*(roll+twist*(u*2-1))
            spine = offset(p,a,length*u,rise*u+width*lift)
            vertices.append(offset(spine,a+pi/2,width*(curve+v)))
            uv.append((t,row+.5+.42*side*w))
            tone = -.98 + 1.44*u + .26*v + .21*sin(phase+u*5+v)
            tones.append(paint(colors,value+tone))
        for k in (base,base+1):
            faces.append((0,k,k+1) if not i else (k-3,k,k+1,k-2))
    tip = offset(p,a,length,rise)
    vertices.append(offset(tip,a+pi/2,width*(bend*sin(.86*pi)+.20*twist)))
    uv.append((1,row+.5))
    tones.append(paint(colors,value+.86))
    faces.extend([(base,base+3,base+1),(base+1,base+3,base+2)])
    mesh(vertices,faces,tones,uv)


def spray(rng, center, a, size, tone, count=7, palette=GREEN):
    """Alternate broad terminal leaves with the smaller, rolled side shoots."""
    phase = center[0]*.216+center[1]*.382+center[2]*.13
    spread = 3.32+.85*sin(phase)
    droop = .37+.22*cos(phase*1.43)
    slope = .25*sin(phase*1.7)
    for k in range(count):
        w = (k-(count-1)/2) / count
        angle = a+spread*w+rng.uniform(-.205,.205)
        d = size*rng.uniform(.68,1.27)*(1-.46*abs(w))
        reach = .45*(.5-abs(w))+.053*sin(phase+k*1.9)
        p = offset(center,a,size*reach,size*(w*slope+.044*sin(phase+2*k)))
        width = rng.uniform(.26,.49)
        rise = slope*w-droop+rng.uniform(-.29,.18)
        blade(p,angle,d,d*width,d*rise,tone+rng.uniform(-.92,.76),
              colors=palette,roll=rng.uniform(-.7,.7))


def perch(rng):
    """Leave an opening between the upper boughs and the bullfinch's landing branch."""
    path = [(-14,8,99,42),(14,-12,194,58),(62,-43,256,39),(116,-71,301,28),
            (177,-102,322,21),(225,-121,315,16),(256,-132,319,14),
            (304,-140,327,12),(322,-142,331,10),(339,-143,349,7),
            (372,-134,356,4),(410,-128,359,1)]
    limb(rng,path,15,3,twist=.78)
    # Bark continues from the upper root towards the base of the perch,
    # forming the raised collar on the near side of the fork.
    limb(Random(231),[(13,-32,84,29),(24,-51,157,31),(34,-56,212,28),
                      (57,-64,248,21),(91,-78,279,15),(138,-86,314,7)],13,3,twist=1.37)
    anchor('perch',(304,-140,339))
    anchor('batR',(177,-102,301))
    limb(rng,[(174,-101,321,8),(165,-94,344,5),(139,-87,361,3),(125,-91,373,1)],7)
    limb(rng,[(338,-143,348,5),(360,-142,369,3),(376,-143,380,1)],7)
    spray(rng,(124,-91,373),-2.75,34,3.2,6)
    spray(rng,(141,-88,367),-.48,28,2.1,5)
    spray(rng,(374,-143,379),-.31,21,3.2,4)
    spray(rng,(402,-129,359),-.42,31,2.4,6)


def shade(p):
    x,y,z = p
    # Sunny tips fade into the cool, dark core. Small light wells break the
    # transition up at different heights on the crown.
    return 3.04 + 3.35*max(-.35,-x/326) + (z-550)*.001 + y*.0013 + .95*sin(x*.017+z*.028)


def cluster(rng, p, size, light, palette=GREEN, count=None):
    """Build a volume of leaf shadow, with overlapping sprays growing out of its skin."""
    rx,ry,rz = size
    def contour(v):
        # Lean each tier independently. The crest is swept to the left.
        x,y,z = v
        skew = .067*sin(.009*y+z*.021)
        return .948*x+skew*y,.965*y+19,z+skew*(x-p[0])
    phase = rng.random()*tau
    lean = rng.uniform(-.25,.25)
    def surface(a,h,r=1):
        taper = sqrt(1-h*h)
        d = taper * r * (1+.105*sin(4*a+phase+2*h)+.065*sin(7*a-3*h))
        x = d*cos(a)
        y = d*sin(a)
        return contour((p[0]+rx*x,p[1]+ry*y,p[2]+rz*(h+x*lean+.10*d*sin(3*a+phase))))

    # Interlocking facets recede behind the leaves, darkening the underside.
    rings = []
    n = 13
    for i,h in enumerate((-.84,-.39,.18,.65,.91)):
        ring = []
        for j in range(n):
            a = tau*j/n+.245*i
            rim = rng.uniform(-.065,.065)
            width = rng.uniform(.88,1.04)
            if palette is not GREEN:
                # Keep the small crowns' underpainting inside the leaf tips.
                width *= .64
                rim += max(0,-h)*.53
            ring.append(surface(a,h+rim,width))
        rings.append(ring)
    pts, faces, colors = [], [], []
    for i in range(4):
        for j in range(n):
            k = (j+1)%n
            a = tau*j/n+.245*i
            brightness = light - 3.76 + .65*i - .66*cos(a) + rng.uniform(-.52,.52)
            start = len(pts)
            pts.extend((rings[i][j], rings[i][k], rings[i+1][k], rings[i+1][j]))
            colors.extend(paint(palette,brightness+s) for s in (-.28,-.65,.73,.31))
            faces.extend([(start,start+1,start+2),(start,start+2,start+3)])
    mesh(pts,faces,colors)
    for i in (0,4):
        center = surface(0,1 if i else (-1 if palette is GREEN else -.44))
        mesh(rings[i]+[center],
             [(j,(j+1)%n,n) if i else ((j+1)%n,j,n) for j in range(n)],
             paint(palette,light-3.76+i*.87))
    # Golden-angle placement gives broad interleaved fans without concentric bands.
    if count is None:
        count = 16 + round((rx-70)*.15) + (2 if p[1]<0 else 0)
    for j in range(count):
        a = phase+j*2.39996 + rng.uniform(-.22,.22)
        h = -.56+1.55*j/count + rng.uniform(-.068,.06)
        start = surface(a,h,.88)
        length = min(84, .56*rx + 14)*rng.uniform(.72,1.15)
        if h < 0:
            length *= .82
        value = light + 1.78*h - .57*cos(a) - .37*sin(a) + rng.uniform(-.94,.72)
        spray(rng,start,a+rng.uniform(-.36,.36),length,value,rng.randint(4,6),palette)
    if palette is not GREEN:
        # Downward-facing sprays tuck the dark wash behind irregular tips,
        # especially when looking up into the flatter maple branches.
        fringe = Random(phase)
        for j in range(7):
            a = phase+tau*j/7
            start = surface(a,-.43,.41)
            spray(fringe,start,a,rx*.58,light-1.25-.9*cos(a),4,palette)


# Draw the trunk flares into the fork well below each union. The two low
# boughs curl up and away, making windows for the stag and bullfinch.
SCAFFOLDS = [
    [(28,2,287,49),(9,-9,382,50),(-34,-19,446,34),(-92,-27,481,25),(-161,-16,500,16),(-227,1,537,11),(-310,-28,554,6),(-364,-18,567,2)],
    [(-91,-27,479,20),(-136,-65,527,15),(-151,-98,574,11),(-180,-152,594,4)],
    [(12,13,251,44),(39,19,349,51),(78,15,413,30),(124,19,454,22),(183,35,479,17),(223,55,533,12),(306,64,554,5)],
    [(183,35,479,15),(242,-12,510,11),(316,-64,521,7),(362,-92,551,3)],
    [(25,9,401,43),(14,-23,500,47),(-34,-44,553,33),(-103,-67,579,24),(-164,-82,601,17),(-231,-138,646,11),(-329,-141,651,4)],
    [(-126,-76,589,18),(-176,-62,639,14),(-198,-50,683,8),(-273,-51,714,3)],
    [(21,7,359,39),(50,-11,445,46),(73,-25,519,36),(128,-51,572,24),(201,-54,601,19),(260,-86,633,12),(308,-146,651,8),(367,-98,686,5),(433,-69,706,2)],
    [(134,-51,575,19),(171,-109,598,13),(211,-166,618,9),(242,-217,616,3)],
    [(23,23,431,43),(-31,74,514,32),(-114,111,555,22),(-147,174,594,13),(-245,205,641,3)],
    [(21,17,474,37),(80,55,554,32),(155,139,582,22),(243,194,641,9),(296,212,678,3)],
    [(13,12,525,41),(-39,4,659,32),(-104,-28,700,24),(-178,-32,735,18),(-243,-15,794,9),(-304,-31,811,3)],
    [(9,17,547,36),(65,5,635,30),(121,21,684,25),(187,26,715,19),(260,2,773,10),(334,4,783,3)],
    [(-6,19,652,28),(-2,-52,720,23),(-18,-120,756,17),(-48,-215,761,11),(-50,-287,775,4)],
    [(-2,17,799,20),(-58,11,875,16),(-79,-56,931,9),(-114,-77,972,3)],
    [(2,13,610,34),(-4,79,684,28),(31,139,718,19),(63,217,738,13),(89,302,779,6)],
    [(-8,20,678,27),(-67,49,762,23),(-133,95,803,18),(-188,162,839,10),(-197,229,850,5)],
    [(-8,17,711,33),(51,3,782,26),(105,-61,812,18),(141,-123,830,11),(172,-196,857,5)],
    [(-9,22,755,29),(-66,8,810,21),(-124,-55,850,13),(-173,-100,881,8),(-222,-124,901,5)],
    [(-4,28,790,23),(47,56,854,20),(114,104,891,14),(154,146,922,8),(179,202,933,4)],
]


# Each group follows a different fork. Several branch tips reach well beyond
# the neighbouring foliage. Leave the two lower unions visible from the glade.
# Centre, three radii and a local shift along the green paint ramp.
CROWN = [
    # A low sunlit arm and a higher spray set back behind it.
    (-302,-28,558,86,85,47,-.94),(-230,-54,559,73,84,56,.18),
    (-177,-147,579,65,71,48,.81),(-137,56,569,59,111,72,-1.2),
    (-353,-143,676,87,86,49,.10),(-267,-167,647,79,96,58,-.88),
    (-273,77,640,103,103,64,-.65),(-216,234,613,91,86,63,-1.33),
    (-96,165,656,129,121,121,-1.36),(-125,-55,688,84,81,94,-1.5),
    # A recessed front fork gives a glimpse into the centre of the tree.
    (-88,-242,733,101,109,73,.44),(-32,-317,782,86,76,67,.53),
    (-235,-191,788,105,92,65,.16),(-332,-56,822,118,112,54,.57),
    (-175,-3,797,113,130,111,-.8),(-288,179,760,94,84,55,.34),
    # Three staggered steps on the cool side. A gap above the perch
    # separates the lowest spray from the long reach of the next branch.
    (336,-52,544,78,87,48,-.61),(239,47,547,82,99,55,-1.23),
    (187,150,607,121,112,69,-.46),(323,193,663,100,86,61,.18),
    (363,-106,691,96,101,55,-.28),(237,-163,631,82,110,74,.4),
    (132,-153,645,76,82,53,.97),(156,9,712,112,112,107,-1.04),
    (245,-290,714,72,71,58,-.3),(113,-227,775,103,105,84,-.62),
    (223,-111,796,85,104,91,.46),(319,64,792,84,100,52,.12),
    # Back of the tree projects in three-quarter view.
    (217,238,795,90,122,101,-.61),(67,321,715,115,102,67,.1),
    (-117,283,796,93,111,68,.23),(54,88,745,134,149,125,-.99),
    # A high, windward leader, a dip, then a shorter secondary crown.
    (-64,-31,816,128,141,98,-.27),(56,-112,836,96,107,77,.23),
    (-136,-168,891,119,122,72,-.36),(159,-207,854,97,84,65,-.41),
    (-231,-66,912,98,101,61,.53),(-202,189,856,118,95,66,-.31),
    (44,257,878,110,103,65,.5),(204,129,927,108,83,46,.53),
    (119,-17,877,81,99,69,.16),(-58,101,910,117,102,72,-.69),
    (-107,-66,963,104,96,54,.83),
]


def canopy(rng):
    anchor('batL',(-161,-16,485))
    for path in SCAFFOLDS:
        limb(rng,path,15 if path[0][2]<440 else 10,3,twist=.98)
    for x,y,z,rx,ry,rz,accent in CROWN:
        if z < 800:
            part('tipL' if x < 0 else 'tipR',(-115 if x < 0 else 117,0,581))
        else:
            part('crown',(0,0,785))
        cluster(rng,(x,y,z),(rx,ry,rz),shade((x,y,z))+accent)
    # Give the lower edge a few large, legible groups of leaves in silhouette.
    for joint, end, angle, size, tone in [
        ((-62,-22,458),(-99,-69,439),-2.2,40,5.8),
        ((-133,-67,527),(-191,-137,506),-2.28,65,8.7),
        ((-231,-38,536),(-291,-109,511),-2.83,72,9.4),
        ((-168,-89,601),(-218,-148,564),-2.3,68,6.5),
        ((-292,-141,650),(-343,-225,636),-2.63,81,9.2),
        ((-295,-25,556),(-386,-63,573),-2.79,60,8.6),
        ((-332,-138,651),(-420,-132,685),-2.99,62,8.9),
        ((-282,-47,807),(-453,-86,799),-3.14,62,8.7),
        ((-207,-116,898),(-309,-144,928),-2.64,63,7.6),
        ((-111,-69,964),(-163,-125,986),-2.21,58,7.2),
        ((429,-74,704),(453,-117,718),-.21,61,2.9),
        ((320,14,778),(404,58,803),.54,53,2.1),
        ((191,158,926),(268,108,927),-.43,63,3.6),
        ((95,294,777),(136,385,765),1.67,70,4.2),
        ((-175,166,837),(-234,301,852),2.13,71,5.8),
        ((242,-12,510),(204,-71,497),-2.13,46,3.3),
        ((316,-64,521),(372,-102,508),-.6,55,2.6),
        ((210,-165,619),(147,-236,597),-2.1,78,5.9),
        ((288,-74,525),(332,-166,515),-.24,55,3.4),
        ((315,-67,526),(403,-174,542),-.63,71,2.6),
        ((183,35,479),(145,-9,469),-1.76,47,2.3),
        ((216,-167,622),(151,-239,588),-2.45,70,5.1),
        ((242,-217,616),(241,-243,618),-1.3,62,4.6),
        ((-61,-47,566),(-74,-125,532),-1.76,51,5.1),
        ((-280,-142,650),(-340,-203,719),-2.62,74,9.5),
        ((-165,-103,606),(-112,-235,615),-2.2,82,8.0),
        ((-145,-192,625),(-186,-251,636),-2.9,84,8.7),
    ]:
        part('crown' if joint[2]>800 else 'tipL' if joint[0]<0 else 'tipR')
        fork = offset(between(joint,end,.64),angle,.21*size,9)
        limb(rng,[(*joint,7),(*fork,4),(*end,1.1)],6)
        spray(rng,end,angle,size,tone,6)
        spray(rng,fork,angle+1.8,.62*size,tone-1.62,5)
    # Larger leaves in the shafts of sunlight carry the silhouette in the
    # low-angle view. Tie them back into the nearest shaded fold.
    for p,a,length,tone in [
        ((-305,-118,560),-2.8,69,8.41),((-270,-226,588),-2.3,78,6.84),
        ((-388,-119,662),-2.65,84,9.41),((-371,-206,674),-2.03,63,7.13),
        ((-384,-173,695),-2.93,77,9.81),((-165,-297,742),-2.3,77,6.66),
        ((-100,-361,710),-1.82,91,8.38),((-62,-373,739),-.7,68,6.31),
        ((-319,-213,785),-2.39,74,8.71),((204,-274,604),-2.44,81,5.79),
        ((316,-178,544),-.42,75,3.21),((385,-88,559),-.48,59,3.43),
        ((409,-104,698),-.22,81,3.44),((282,-240,681),-1.17,69,4.1),
        ((-118,-216,899),-2.65,86,8.94),((86,-291,848),-2.2,81,5.7),
    ]:
        part('crown' if p[2]>800 else 'tipL' if p[0]<0 else 'tipR')
        nearest = min(CROWN, key=lambda c: sum((c[i]-p[i])**2 for i in range(3)))
        joint = nearest[:3]
        bud = offset(between(joint,p,.69),a+.67,7,8)
        limb(Random(p[0]),[(*joint,4),(*bud,3),(*p,1.2)],5)
        spray(rng,p,a,length,tone,6)
    # Hide the broad terminal planes in the map and overhead camera.
    part('crown')
    for x,y,z,rx,ry,rz,accent in CROWN:
        if z < 845:
            continue
        value = shade((x,y,z))+accent
        for k in range(7):
            a = k*2.4+z
            p = offset((.945*x+6,y*.96+19,z+rz*1.018),a,rx*.08)
            spray(rng,p,a,rx*.49,value+rng.uniform(-.5,1.3),5)
    part()


def build(key):
    if key != 'Beech':
        raise ValueError(f'Unknown atelier tree: {key}')
    rng = Random('beech-under-gold')
    bole(rng)
    root_verge(key,241)
    perch(rng)
    canopy(rng)
