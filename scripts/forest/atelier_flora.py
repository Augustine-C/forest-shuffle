"""Painted woodland companions. Coordinates face -Y, with Z up.

Woody models use roughly a thousand units to the leader. Understory plants
retain their botanical profiles in the smaller units used in flora.py.
"""
from math import cos, pi, sin, sqrt, tau
from random import Random

import flora
import shapes
from atelier_tree import (GREEN, WOOD, between, blade, cluster, limb, moss,
                          offset, paint, root_verge, spray)
from shapes import anchor, ball, mesh, part, rod


KEYS = tuple(k for k in flora.KEYS if k not in ('Beech', 'Birch', 'Sycamore'))

# Eleven pigment values, from reflected skylight to sunlit tips.
CROWNS = {
    'Oak': ('#302327','#462929','#5d3127','#723c24','#8a4b24','#9e5928',
            '#b66e30','#cd873b','#df9d49','#f6bc65','#ffdb8b'),
    'Linden': ('#152f22','#213f26','#305425','#426624','#5d7920','#799127',
               '#97a926','#bac336','#d6d645','#f0df61','#ffef99'),
    'HorseChestnut': ('#402624','#5d3022','#803e1b','#9c491c','#b45b1d','#cc701d',
                      '#d9891d','#eba029','#fcba3b','#ffd25f','#ffe697'),
    'SilverFir': ('#10282d','#153735','#17463f','#1b514b','#24675b','#317d71',
                  '#43968b','#64aa9c','#8dc3ae','#b4d9b8','#e5edc6'),
    'DouglasFir': ('#142332','#192e39','#1b3842','#274952','#2b535d','#356572',
                   '#477f87','#659694','#84b4a7','#a9c8ae','#dbdeb8'),
    'LarixDecidua': ('#482c1a','#633819','#7e4813','#925b17','#ad711d','#be8b1c',
                     '#daa026','#e8b431','#fac946','#ffdd68','#ffee9e'),
    'PinusCembra': ('#132927','#213522','#23452a','#32532e','#44652e','#587c36',
                    '#749242','#99ab46','#b5be5b','#d7d973','#f9e49b'),
    'CommonHazel': ('#1b3420','#234124','#305226','#466429','#5a782d','#748c2c',
                    '#889933','#a5b43b','#c3c34c','#dbd570','#fee7a8'),
    'Blackthorn': ('#182e27','#1d402b','#294d2e','#355b2e','#456e34','#568733',
                   '#729c42','#93b653','#b0c858','#cdd975','#edeba6'),
    'Sambucus': ('#103025','#183d2e','#234c33','#345e3b','#426e3d','#508443',
                 '#62944b','#80af53','#a5c56c','#ccda84','#f0e797'),
    'Sapling': GREEN,
}

RUSSET = ('#281d23','#402328','#522d29','#673625','#77402b','#8c5131',
          '#995e35','#b47640','#c99051','#e6ae63','#ffce85')
CHARCOAL = ('#1c1c26','#2b2226','#352932','#483437','#5a4440','#705148',
            '#865e4a','#986f51','#b58861','#d29f74','#deb98a')


def foundation(key, rng, path, width, wood):
    """Raise fluted roots into a tapering, curved leader."""
    limb(rng,path,25 if width>55 else 17,4,twist=1.86 if key=='Oak' else .92,wood=wood)
    radius = 73+width*1.55
    for j in range(9):
        a = j*tau/9+rng.uniform(-.22,.27)
        reach = radius*rng.uniform(.82,1.32)
        r = width*rng.uniform(.41,.69)
        bend = rng.uniform(-.37,.41)
        sweep = [(*offset((0,0,0),a+bend*t,reach*d,h),r*w)
                 for t,d,h,w in [(0,.04,2.18*width,.48),(.3,.22,1.1*width,1),
                                  (.6,.46,.51*width,.79),(.97,.73,.17*width,.44),
                                  (.64,1,1,.1)]]
        ribs = limb(rng,sweep,12,3,twist=.76,root=True,wood=wood)
        if width >= 55 and sin(a)<-.38:
            moss(ribs,a)
    root_verge(key,radius)


def roost(rng, key, origin, thickness, reach, height, wood, foliage=True):
    """The bird needs a level landing. Each lower fork has a bat roost below it."""
    x,y,z = origin
    # Smaller hosts carry a proportionally larger bird. Bring its landing
    # forward and out from under the low catkins and needles.
    front = -296 if key in flora.SHRUBS or key=='Sapling' else -243 if key in EVERGREENS else -158
    end = (reach,front,height)
    elbow = (reach*.66,front*.72,height-6)
    joint = (x+thickness*.68,-44,z+.68*(height-z))
    path = [(*origin,thickness*.73),(*joint,thickness*.61),
            (reach*.48,front*.54,height-17,18),(*elbow,14),
            (reach*.87,front+9,height-4,11),(*end,10),
            (reach+41,front-5,height+7,7),(reach+79,front+5,height+39,3)]
    limb(rng,path,13,3,twist=.93,wood=wood)
    anchor('perch',offset(end,0,0,10))
    anchor('batR',offset(elbow,0,0,-14))
    branch = (-142,-56,height+77)
    limb(rng,[(*origin,thickness*.59),(x-27,-21,height+28,thickness*.42),
              (-85,-44,height+63,15),(*branch,10),(-178,-63,height+117,3)],11,3,wood=wood)
    anchor('batL',offset(branch,0,0,-10))
    if foliage:
        spray(rng,path[-1][:3],-.32,34,3.53,5,CROWNS[key])
        spray(rng,(-178,-63,height+117),-2.67,45,6.8,6,CROWNS[key])
    return path[-1][:3],(-178,-63,height+117)


def fan(rng, key, p, a, size, value):
    """The conspicuous terminal groups distinguish the three broadleaf trees."""
    palette = CROWNS[key]
    if key == 'HorseChestnut':
        # Five long leaflets arise from the same petiole.
        for j in range(-2,3):
            length = size*(1-.149*abs(j))
            blade(p,a+.57*j,length,.234*length,length*(-.38+.09*j),
                  value+rng.uniform(-.67,.63),palette,.24*j)
    elif key == 'Linden':
        # Broad shoulders and a narrow, drawn-out tip.
        for j in range(-2,3):
            angle = a+.87*j
            length = size*rng.uniform(.69,1.04)
            blade(offset(p,a,length*.15),angle,length,length*.59,
                  -length*rng.uniform(.43,.89),value+.44*j,palette,rng.uniform(-.5,.55))
    else:
        # Alternating rounded lobes on either side of a folded oak leaf.
        for j in range(-2,4):
            angle = a+.76*j
            length = size*rng.uniform(.68,1.12)
            width = length*.41
            row = rng.randrange(16)
            points = [p]
            colors = [paint(palette,value-1.53)]
            uv = [(0,row+.5)]
            faces = []
            for t,w in ((.13,.44),(.21,.71),(.27,.52),(.39,.96),(.47,.61),
                        (.57,1),(.67,.7),(.77,.89),(.84,.5),(.92,.45)):
                n = len(points)
                spine = offset(p,angle,t*length,width*(.53*sin(t*pi)-1.18*t))
                for side in (-1,0,1):
                    d = w*side
                    points.append(offset(spine,angle+pi/2,d*width,(-.31*abs(d)+.11*d*j)*width))
                    colors.append(paint(palette,value+t+.52*side-.74*abs(d)))
                    uv.append((t,row+.5+.31*d))
                for k in (n,n+1):
                    faces.append((0,k,k+1) if n==1 else (k-3,k,k+1,k-2))
            points.append(offset(p,angle,length,-1.18*width))
            colors.append(paint(palette,value+.81))
            uv.append((1,row+.5))
            faces.extend([(n,n+3,n+1),(n+1,n+3,n+2)])
            mesh(points,faces,colors,uv)


# Relative widths, heights, offsets and number of terminals in each crown whorl.
# Heavy oak forks lean away from the central split. The linden narrows upwards,
# while the chestnut forms a broad dome with a short leader.
BROAD = {
    'Oak': (
        [(0,0,0,139),(-11,4,64,101),(-18,6,181,81),(1,2,299,78),
         (43,8,426,72),(26,13,531,62),(-41,27,647,41),(-101,9,759,29),
         (-74,24,855,17),(-98,33,951,6)],
        [(5,367,536,128,1.57),(6,292,681,147,.33),(6,248,824,136,2.12),(3,115,918,121,1.2)]),
    'Linden': (
        [(0,0,0,101),(-6,6,64,65),(6,2,181,52),(13,0,299,47),
         (11,7,426,42),(-11,17,531,36),(-18,22,647,29),(3,17,759,21),
         (27,11,855,17),(12,16,967,4)],
        [(7,290,485,111,.42),(6,264,603,117,1.11),(5,183,752,109,.22),(4,99,873,103,2.22),(1,21,957,74,0)]),
    'HorseChestnut': (
        [(0,0,0,124),(3,1,64,78),(16,5,181,63),(14,3,299,60),
         (-16,9,426,56),(-28,17,531,45),(-9,14,647,38),(51,5,759,28),
         (75,18,855,15),(87,12,942,4)],
        [(6,263,474,111,.21),(6,289,618,124,1.46),(6,243,754,127,2.17),(4,139,889,118,.88),(1,34,937,98,0)]),
}


def broadleaf(key, rng):
    trunk, whorls = BROAD[key]
    width = trunk[2][3]
    oak = key=='Oak'
    wood = CHARCOAL if oak else WOOD
    foundation(key,rng,trunk,width,wood)
    anchor('trunk',offset(trunk[2],-pi/2,width))
    roost(rng,key,trunk[2][:3],width,281 if oak else 238,296 if oak else 266,wood)
    for tier,(number,reach,z,w,phase) in enumerate(whorls):
        for i in range(number):
            a = tau*i/number+phase+rng.uniform(-.26,.22)
            root = trunk[3+tier+(i%2)]
            radius = reach*rng.uniform(.87,1.09)
            height = z+rng.uniform(-41,34)
            if sin(a)<-.25 and cos(a)>.31 and height<540:
                height += 87
            tip = offset((0,0,height),a,radius)
            # Kinks at the forks and a rising, then drooping shoulder.
            joint = offset(between(root,tip,.37),a+1.61,rng.uniform(-44,48),32)
            crook = offset(between(root,tip,.71),a-1.3,42 if oak else 14,55 if key=='Linden' else 6)
            r = min(root[3]*.81,42 if oak else 29)
            limb(rng,[(*root[:3],r),(*joint,r*.74),(*crook,r*.39),(*tip,3)],
                 13 if oak else 10,3,twist=.84,wood=wood)
            part('crown' if height>772 else 'tipL' if tip[0]<0 else 'tipR',
                 trunk[6 if height>772 else 4][:3])
            light = 4.44-.0086*tip[0]+.004*(height-600)+rng.uniform(-.86,.86)
            cluster(rng,tip,(w,w*.94,w*(.72 if oak else .91)),light,CROWNS[key],13)
            for j in range(3):
                angle = a+(-1.23,.15,1.18)[j]
                bud = offset(tip,angle,w*.81,rng.uniform(-39,33))
                limb(rng,[(*crook,6),(*between(crook,bud,.65),3),(*bud,1.4)],6,wood=wood)
                fan(rng,key,bud,angle,w*rng.uniform(.52,.78),light+.51)
            part()


# Number of whorls, bottom tier height, lower radius, droop and terminal lift.
EVERGREENS = {
    'SilverFir': (9,377,296,-.14,.12),
    'DouglasFir': (10,369,274,-.41,.21),
    'LarixDecidua': (8,394,327,-.29,.18),
    'PinusCembra': (7,405,242,.18,.36),
}


def needle(p, a, length, width, rise, value, palette, row):
    """A single tapering stroke, with a lifted spine and a light-catching edge."""
    elbow = offset(p,a,length*.59,rise*.47+width*.87)
    mesh([p,offset(elbow,a+pi/2,width),offset(p,a,length,rise),
          offset(elbow,a-pi/2,width),offset(elbow,0,0,width*.21)],
         [(j,(j+1)%4,4) for j in range(4)],
         [paint(palette,value+d) for d in (-1.8,-.1,1.5,.83,.4)],
         [(u,row+.5+v) for u,v in ((0,0),(.59,.17),(1,0),(.59,-.17),(.59,0))])


def tuft(key, rng, start, angle, reach, rise, level):
    palette = CROWNS[key]
    pine = key=='PinusCembra'
    larch = key=='LarixDecidua'
    size = reach*(.67 if pine else .41 if larch else .61)
    # A dark dash holds together the individual flicks of the brush.
    needle(start,angle,reach,reach*(.18 if larch else .31),rise,level-1.47,palette,3)
    if not pine and not larch:
        # Broken bands of cool shade under the flattened fan of needles.
        for side in (-1,1):
            needle(start,angle+side*.52,reach*.94,reach*.23,rise-9,level-1.84,palette,5)
    for i in range(16):
        t = i/16
        p = offset(start,angle,reach*t,rise*t)
        side = 1 if i%2 else -1
        upward = (.48 if pine else .23 if larch else .05)+rng.uniform(-.12,.41)
        length = size*rng.uniform(.67,1.16)*(1-.31*t)
        a = angle+side*(1.16-.75*t)+rng.uniform(-.35,.35)
        if larch:
            # Needles radiate in small rosettes on the larch short shoots.
            p = offset(start,angle,reach*(i//4)*.295,rise*(i//4)*.295)
            a = angle+1.47*i
        width = length*(.122 if larch else .153 if pine else .223)
        needle(p,a,length,width,upward*length+rise*.18,
               level+1.8*t+rng.uniform(-1.21,.63),palette,i)


def conifer(key, rng):
    tiers, base, spread, sag, lift = EVERGREENS[key]
    pine = key=='PinusCembra'
    larch = key=='LarixDecidua'
    wood = RUSSET if larch or key=='DouglasFir' else WOOD
    width = 57 if pine else 36 if larch else 43
    path = [(0,0,0,width*1.91),(0,3,76,width*1.23)]
    for i in range(11):
        x = (28 if pine else 9)*sin(i*.93)
        path.append((x,6*cos(i),161+81*i,width*(1-.086*i)))
    foundation(key,rng,path,width,wood)
    anchor('trunk',offset(path[3],-pi/2,path[3][3]))
    low = 190 if key=='DouglasFir' else 217 if key=='SilverFir' else 243
    right,left = roost(rng,key,path[2][:3],width,218,low,wood,False)
    tuft(key,rng,right,-.17,56,15,4.3)
    tuft(key,rng,left,-2.76,69,16,5.6)
    for i in range(tiers):
        t = i/tiers
        branches = (7 if larch else 9)-int(3*t)
        h = base+(987-base)*t
        k = int((h-161)/81)+2
        start = between(path[k],path[k+1],(h-path[k][2])/81)
        for j in range(branches):
            a = i*2.4+tau*j/branches+rng.uniform(-.19,.17)
            # Preserve the sunny opening over the bird's head.
            facing = sin(a)<-.14 and cos(a)>.36 and i<2
            radius = spread*(1-t)**(.47 if pine else .81)*rng.uniform(.82,1.11)
            if facing:
                radius *= .49
            origin = offset(start,0,0,rng.uniform(-14,11))
            rise = sag*radius+19*t+(61 if facing else 0)
            if i==0 and key=='DouglasFir':
                rise += 41
            elbow = offset(origin,a-.13,radius*.51,rise*.79)
            end = offset(origin,a,radius,rise+lift*radius)
            tip = offset(end,a+.2,radius*.08,10+23*t)
            r = (18 if pine else 12)*(1-.72*t)
            limb(rng,[(*origin,r),(*elbow,r*.59),(*end,3),(*tip,1)],7,2,wood=wood)
            part('crown' if t>.57 else 'tipL' if cos(a)<0 else 'tipR',
                 path[9 if t>.57 else 5][:3])
            value = 3.37-1.67*cos(a)+t*1.38+rng.uniform(-.67,.92)
            # Paired branchlets sweep outward from a curved spinal branch.
            for m in range(10):
                f=.08+.095*m
                p = between(origin,elbow,f*2) if f<.5 else between(elbow,end,(f-.5)*2)
                angle = a+(-1)**m*(1.18-.60*f)+rng.uniform(-.19,.19)
                length = (radius*.41+22)*(1-.39*f)*rng.uniform(.81,1.07)
                height = length*(rng.uniform(-.39,-.14) if key=='DouglasFir' else
                                  rng.uniform(.23,.68) if pine else rng.uniform(-.18,.15))
                tuft(key,rng,p,angle,length,height,value+.87*f)
            tuft(key,rng,end,a,(radius*.19+22),10+12*t,value+.97)
            if i in (3,4,5) and j%3==0:
                # Upright fir cones, pendant Douglas cones and short round pine cones.
                u = between(elbow,end,.57)
                sign = -1 if key=='DouglasFir' else 1
                s = 9 if larch else 15
                for n in range(4):
                    q = offset(u,a,s*n*.09,sign*s*(.26+.57*n))
                    d = s*(.66+.36*sin((n+.3)*.79))
                    ball(q,(d,d,.73*s),RUSSET[n+2])
            part()
    part('crown',path[9][:3])
    for j in range(11):
        tuft(key,rng,path[-1][:3],j*2.4,33-j,36+j*2.8,5.4)
    part()


def petals(rng, p, radius, tint):
    for k in range(5):
        a = k*tau/5+rng.uniform(-.12,.12)
        r = radius*rng.uniform(.86,1.06)
        mid = offset(p,a,.7*r,.22*r)
        mesh([p,offset(mid,a+pi/2,.43*r),offset(p,a,r,.31*r),offset(mid,a-pi/2,.43*r),mid],
             [(j,(j+1)%4,4) for j in range(4)],['#dfac5c',tint,'#fffce9','#f4e7cb',tint])
    rod(p,offset(p,0,0,radius*.41),radius*.26,radius*.2,'#efb544',6)


def flourish(key, rng, p, a):
    if key=='CommonHazel':
        for i in (-1,1):
            q = offset(p,a+pi/2,i*13,-12)
            rod(p,q,3,2,'#ac7f37')
            for j in range(8):
                b = offset(q,a+.34*i,4*cos(j*.51),-12)
                rod(q,b,10+2*sin(j*.99),7.1,'#ddb040' if j%2 else '#bf8528')
                q = b
    elif key=='Blackthorn':
        petals(rng,p,34,'#fff8ec')
        for j in range(4):
            q = offset(p,j*2.4,26,19)
            rod(p,q,2,1,'#835034')
            ball(q,(9,8,12),'#fff3dc')
    else:
        for j in range(15):
            q = offset(p,j*2.4,18*sqrt(j),58-j*.56)
            rod(p,q,2,1,'#869141',5)
            petals(rng,q,14,'#fff8bf')


def shrub(key,rng):
    wood = CHARCOAL if key=='Blackthorn' else WOOD
    leaves = CROWNS[key]
    trunk = [(0,0,0,92),(4,5,71,57),(7,6,145,47),(14,0,259,37),
             (-22,13,394,35),(-32,28,539,29),(12,17,704,21),(53,37,921,8)]
    foundation(key,rng,trunk,51,wood)
    anchor('trunk',(14,-37,259))
    roost(rng,key,trunk[2][:3],43,351 if key=='CommonHazel' else 268,225,wood)
    for i in range(14):
        a = i*2.4
        radius = (459-i*23)*(.83 if key=='Sambucus' else 1)
        if sin(a)<-.51:
            radius *= .68
        start = trunk[1+i//3][:3]
        height = 455+34*i+rng.uniform(-42,35)
        if cos(a)>.24:
            height = max(641,height)
            if sin(a)<0 and i<4:
                a = .17
        tip = offset((0,0,height),a,radius)
        elbow = offset(between(start,tip,.49),a+1.04,54,32)
        if tip[0]>100:
            elbow = (elbow[0]*.51,elbow[1],elbow[2]+59)
        limb(rng,[(*start,27),(*elbow,14),(*tip,5)],10,3,wood=wood)
        part('crown' if i>9 else 'tipL' if tip[0]<0 else 'tipR',trunk[4][:3])
        level = 4.7-.006*tip[0]+rng.uniform(-.68,.57)
        cluster(rng,tip,(109,99,91 if key=='CommonHazel' else 68),level,leaves,12)
        for j in range(5):
            b = a+j*2.4
            source = between(elbow,tip,.24+.18*j)
            bud = offset(source,b,122,rng.uniform(12,84))
            limb(rng,[(*source,6),(*bud,1.6)],6,wood=wood)
            for k in range(5):
                q = between(source,bud,.2*(k+1))
                angle = b+(-1)**k*1.3
                if key=='Blackthorn':
                    rod(q,offset(q,angle,26,45),4,0,wood[0],5)
                length = 59 if key=='Blackthorn' else 91
                blade(q,angle,length,length*(.51 if key=='CommonHazel' else .29),
                      rng.uniform(-33,43),level+rng.uniform(-1,1),leaves)
            if j%2 or key=='Blackthorn':
                flourish(key,rng,bud,b)
        part()


def sapling(rng):
    path = [(0,0,0,47),(16,0,137,32),(-9,5,239,28),(-26,3,414,23),
            (1,18,531,21),(39,11,673,15),(41,1,883,9)]
    foundation('Sapling',rng,path,27,GREEN)
    anchor('trunk',(-9,-23,239))
    right,left = roost(rng,'Sapling',path[2][:3],22,201,312,GREEN,False)
    # The landing twigs carry smaller terminal buds.
    for p,a in [(right,-.4),(left,-2.76)]:
        for j in range(3):
            blade(p,a+j*.88,59,21,32-j*13,5+j,GREEN)
    for i in range(6):
        p = path[4+i//2][:3]
        a = (.18,3.42,-1.54,1.15,-.22,2.81)[i]
        q = offset(p,a,111-9*i,44)
        limb(rng,[(*p,11),(*q,6)],8,wood=GREEN)
        part('tipR' if i==0 else 'tipL' if i==1 else 'crown',path[4][:3])
        size = 353-24*i
        blade(q,a,size,size*.46,(-41,27,61,12,88,106)[i],5.5+.44*i,GREEN,roll=.27*cos(a))
        part()


def floor_tufts(key, rng):
    """Short curved strokes of moss, with the dark underpainting at soil level."""
    alpine = key in ('LeontopodiumNivale','Gentiana')
    greens = ('#273131','#314634','#436042','#66855f','#a9c17d','#e2de8f') if alpine else (
        '#202d21','#384622','#556424','#7c8427','#a7a734','#e1cb57')
    width = .72 if key in flora.MUSHROOMS or key=='Moss' else .46
    for k in range(19):
        a = k*2.4
        p = offset((0,0,0),a,width*rng.uniform(.21,1))
        r = rng.uniform(.08,.176)
        points = [offset(p,0,0,r*.31)]
        for j in range(10):
            b = tau*j/10
            points.append(offset(p,b,r*rng.uniform(.65,1.24)))
        mesh(points,[(0,1+j,1+(j+1)%10) for j in range(10)],
             [paint(greens,2.3-p[0])]+[paint(greens,rng.uniform(0,1.71)) for _ in range(10)])
        for j in range(7):
            b = a+j*2.4
            q = offset(p,b,.57*r)
            length = rng.uniform(.06,.16)
            mid = offset(q,b,length*.48,length*.66)
            far = offset(q,b,length,length*.85)
            value = rng.uniform(1.81,3.74)-p[0]
            mesh([q,offset(mid,b+pi/2,length*.24),far,offset(mid,b-pi/2,length*.15),mid],
                 [(0,1,4),(1,2,4),(2,3,4),(3,0,4)],
                 [paint(greens,value+d) for d in (-2.6,-.51,1.4,.67,-.91)],
                 [(0,.5),(.51,.31),(1,.5),(.51,.69),(.5,.5)])


def wash(hex_color, level, gold=0):
    rgb = [int(hex_color[i:i+2],16) for i in (1,3,5)]
    return '#' + ''.join(f'{min(255,max(0,round(v*level+warm*gold))):02x}'
                         for v,warm in zip(rgb,(18,9,-12)))


def mushrooms(key,rng):
    """Use the species profiles, but break each cap into brush-shaped facets."""
    radius, stalk, profile = flora.MUSHROOMS[key]
    fluted = key in ('Chanterelle','CraterellusCornucopiodes')
    fly = key=='FlyAgaric'
    for k,(x,y,s) in enumerate(((0,.21,1),(-.53,-.24,.64),(.519,-.34,.45))):
        def point(r,z,a=0):
            wave = (.156 if fluted else .036)*r*(sin(5*a+k)+.64*sin(3*a)+.29*sin(9*a))
            center = (x+.26*x*z*s, y+s*.06*sin(3.3*z), s*(z+wave))
            return offset(center,a,s*(r+.77*wave))

        h = .311 if fluted else profile[0][1]-.051
        start = point(0,h)
        # Fluted longitudinal strokes continue down the stem, warm against
        # the shaded underside and cool on the side nearest the ground.
        rows, colors = [], []
        for i,w in enumerate((1,1.09,1.04,.96,.86,.77,.75,.84)):
            row = []
            for j in range(24):
                a = tau*j/24
                r = radius*w*(1+.071*sin(7*a+i*.32))
                row.append(offset(point(0,h*i/7),a,r*s))
                light = .81+.17*sin(i*.53)-.18*cos(a)+.11*sin(a*7+i*.32)
                colors.append(wash(stalk,light,.63-cos(a)))
            rows.append(row)
        flora.surface(rows,colors)
        if fly or key=='ParasolMushroom':
            skirt = [[point(r,z+.015*cos(11*tau*j/36),tau*j/36) for j in range(36)]
                     for r,z in ((.072,h-.026),(.116,h-.09),(.198,h-.19),(.203,h-.17))]
            flora.surface(skirt,[wash('#fff0d4',.83-.16*cos(j*tau/36)+.08*sin(j*1.33))
                                  for j in range(144)])
        part(('crown','tipL','tipR')[k],start)
        rings = [(radius*.77,h,stalk),*profile]
        rows,colors = [],[]
        for i,(r,z,color) in enumerate(rings):
            row = []
            for j in range(54):
                a = tau*j/54
                row.append(point(r,z,a))
                sun = max(0,-cos(a)*.88-sin(a)*.34)
                grain = .083*sin(16*a+.87*i)+.066*sin(7*a-.33*i)
                level = .72+.41*sun+.16*z+grain
                colors.append(wash(color,level,sun-.29))
            rows.append(row)
        flora.surface(rows,colors)
        mesh(rows[-1],[tuple(range(54))],profile[-1][2])
        if key!='PennyBun':
            for j in range(41):
                a = j*tau/41
                gill = [point(r,z,a) for r,z,_ in rings[:5 if fluted else 3]]
                for p,q in zip(gill,gill[1:]):
                    rod(p,q,s*.008,s*.004,wash(profile[1][2],.82-.25*cos(a)),4)
        # Pigment dashes follow the local slope of the dome or funnel.
        for j in range(92):
            i = rng.randrange(2,len(profile)-1)
            r1,z1,c1 = profile[i]
            r2,z2,_ = profile[i+1]
            a = j*2.4
            t = rng.uniform(.14,.84)
            r,z = r1+(r2-r1)*t,z1+(z2-z1)*t
            if (fly or key=='ParasolMushroom') and j<37:
                fleck = '#fff8e4' if fly else '#8d553b'
                d = s*rng.uniform(.017,.037)
                pos = point(r,z,a)
                ball(pos,(d,d*.8,d*.5),fleck,(0,.78-(i-2)*.17,a))
            else:
                thick = rng.uniform(.009,.026)
                normal = .009/sqrt((z2-z1)**2+(r2-r1)**2)
                verts = [point(r+(r2-r1)*u+normal*(z2-z1),
                               z+(z2-z1)*u-normal*(r2-r1),a+v*thick/max(.13,r))
                         for u,v in ((-.26,0),(-.04,1),(.38,.23),(.06,-.68))]
                color = wash(c1,rng.choice((.61,1.19))-.22*cos(a),.61)
                mesh(verts,[(0,1,2),(0,2,3)],color)
        part()


def herbs(key,rng):
    """Retain the distinctive calyces, fern pinnae and individual berry seeds."""
    first = len(shapes._vertices)
    flora.build(key)
    # The botanical source describes leaves across then along the blade.
    # Convert just this plant's samples to the stem-first painted UV layout.
    for i in range(first,len(shapes._vertices)):
        x,y,z = shapes._vertices[i]
        uv = shapes._uvs[i]
        if uv is not None:
            across,t = uv
            shapes._uvs[i] = (t,.5+.71*(across-.5))
        red,green,blue,alpha = shapes._colors[i]
        stroke = .089*sin(22*x-11*y+9*z)+.054*cos(31*z+23*x)
        sunlight = min(1,max(0,.41-.55*x-.19*y+.17*z))
        value = .73+.39*sunlight+stroke
        tone = (red*value+.085*sunlight,green*value+.027*sunlight,blue*value+.046*(1-sunlight))
        shapes._colors[i] = (*[min(1,max(0,v)) for v in tone],alpha)
    # Sweep long basal leaves out beneath the open flower stems.
    if key not in ('Moss','TreeFerns'):
        palette = ('#283e39','#466349','#82996b') if key=='LeontopodiumNivale' else (
            '#263e25','#547327','#aaba47')
        for j in range(14):
            a = j*2.4
            sz = rng.uniform(.218,.426)
            p = offset((0,0,.014),a,.072)
            profile = ((.18,.59),(.31,.81),(.58,1),(.67,.84),(.84,.56))
            flora.blade(p,a,sz,sz*.28,sz*rng.uniform(.24,.78),palette,profile,.24*sin(j))
    if key in ('Blackberries','WildStrawberries','VacciniumMyrtillus'):
        # Small broken ivory glints along the lit cheek of each fruit.
        part('crown')
        for i in range(5):
            if i==3 and key!='VacciniumMyrtillus':
                continue
            a = .35+2.4*i
            end = offset((0,0,.61+.16*sin(i*2.48)),a,.58,-.101)
            if key=='VacciniumMyrtillus':
                for k in range(3):
                    q = offset(end,tau*k/3,.129,-.146)
                    ball(offset(q,-2.37,.096,.059),(.028,.012,.011),'#babeea',(.24,0,-.76))
            if key=='Blackberries':
                for k in range(1,17,4):
                    q = offset(end,2.4*k,.10-.062*(k/18)**4,-.041-k*.013)
                    ball(offset(q,-2.34,.062,.034),(.021,.009,.013),'#b996ab',(.3,0,-.5))
        part()


def build(key):
    rng = Random('atelier-woodland-'+key)
    if key in BROAD:
        broadleaf(key,rng)
    elif key in EVERGREENS:
        conifer(key,rng)
    elif key in flora.SHRUBS:
        shrub(key,rng)
    elif key=='Sapling':
        sapling(rng)
    elif key in KEYS:
        floor_tufts(key,rng)
        if key in flora.MUSHROOMS:
            mushrooms(key,rng)
        else:
            herbs(key,rng)
    else:
        raise ValueError(f'Unknown woodland model: {key}')
