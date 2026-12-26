"""Silver birch and autumn sycamore framing the painted clearing."""
from math import cos, sin, atan2, tau
from random import Random

from atelier_tree import WOOD, between, cluster, limb, offset, root_verge, spray
from shapes import anchor, mesh, part


SILVER = ('#4d4140','#6f6258','#938674','#b0a590','#bab6a6','#d4cbb7',
          '#e1d3ba','#ebd7b4','#fae2ba','#f9e8cb','#fff1d3')
BIRCH = ('#1e4435','#29503b','#3c633b','#5b7436','#808c38','#999e39',
         '#bbae36','#dec545','#efd455','#ffdf69','#ffec9c')
AUTUMN = ('#472828','#67302a','#833729','#a53d26','#be4520','#d34c1f',
          '#e7611e','#fa7922','#ff9025','#ffae37','#ffd067')


def lenticels(rng, rings):
    """Broken transverse marks following the surface of the birch."""
    for _ in range(172):
        row = rng.randrange(1,len(rings)-1)
        a,b = rings[row:row+2]
        k = rng.randrange(len(a))
        start = rng.random()*.7
        length = rng.uniform(1.1,3.7)
        height = rng.uniform(.075,.275)
        patch = []
        for t,w in [(0,0),(.33,1),(.8,.73),(1,0)]:
            u = k+length*t
            j = int(u)
            for v in ([0,w] if w else [0]):
                corners = [between(a[i%len(a)],b[i%len(b)],start+.1*t+height*v) for i in (j,j+1)]
                x,y,z = between(*corners,u-j)
                patch.append((x+1.75*cos(tau*u/len(a)),y+1.75*sin(tau*u/len(a)),z))
        mesh(patch,[(0,1,2),(2,1,3,4),(4,3,5)],rng.choice(WOOD[:4]))


def build(key):
    birch = key == 'Birch'
    rng = Random('edge-of-clearing-'+key)
    wood, leaves = (SILVER,BIRCH) if birch else (WOOD,AUTUMN)
    def branch(path, sides=9, root=False):
        return limb(rng,path,sides,3,twist=.18 if birch else .51,root=root,wood=wood)

    if birch:
        trunk = [(0,0,0,57),(4,0,47,31),(21,6,208,24),(30,4,336,19),
                 (19,11,467,16),(-17,18,607,12),(-8,20,713,11),(-55,9,873,6),(-91,4,951,2)]
    else:
        trunk = [(0,0,0,103),(6,0,74,65),(22,3,236,47),(13,0,338,45),
                 (-9,8,461,34),(19,12,594,29),(65,6,729,23),(48,11,858,12),(102,11,952,4)]
    rings = branch(trunk,22)
    if birch:
        lenticels(rng,rings)
    for i in range(9):
        a = i*tau/9+rng.uniform(-.2,.2)
        r = rng.uniform(98,155)*(1 if birch else 1.45)
        branch([(4,0,86,21 if birch else 39),(*offset((0,0,0),a,r*.31,29),17 if birch else 28),
                (*offset((0,0,0),a+.17,r*.68,13),13),(*offset((0,0,0),a+.3,r,3),2)],9,True)

    root_verge(key,127 if birch else 181)

    # The accessible bough and underside roosts stay on the static body.
    anchor('trunk',(20,-18 if birch else -43,229))
    perch = (171,-138,418) if birch else (97,-116,248)
    x,y,z = perch
    branch([trunk[3 if birch else 2],(x*.61,y*.39,z-38,13 if birch else 21),
            (x-37,y+7,z,11),(x,y,z,10),(x+75,y-13,z+26,5),(x+97,y-4,z+66,2)])
    anchor('perch',(x,y,z+10))
    spray(rng,(x+97,y-4,z+66),-.45,36,4,5,leaves)
    if birch:
        fringe = Random(147)
        spray(fringe,(x+97,y-4,z+66),-.8,53,3.6,6,leaves)
        spray(fringe,(x+75,y-13,z+26),.6,43,3.1,5,leaves)
    for i,(end,name) in enumerate([((-143,-28,426),'batL'),((133,26,449),'batR')]):
        a,b,h = end
        branch([trunk[3],(a*.51,b-12,h-59,13),(*end,10),(a*1.3,b-14,h+73,4)])
        anchor(name,(a,b,h-10))
        spray(rng,(a*1.3,b-14,h+73),-2.91+i*2.55,50,6-i*3,6,leaves)

    # Fork origin in the trunk, terminal leaf mass and its half-width.
    # Birch opens into long fine arches. The maple carries broad lateral fans.
    tips = [
        (4,-196,-73,561,98),(4,-253,54,628,104),(4,-78,171,564,93),
        (4,261,14,603,111),(4,181,-114,625,91),(5,98,166,673,108),
        (5,-153,-127,721,95),(5,-232,14,807,83),(5,87,-150,754,97),
        (6,177,23,772,101),(6,-124,114,823,104),(6,-11,-49,827,123),
        (7,44,112,861,90),(7,-83,-87,917,93),(7,-87,19,956,75),
    ] if birch else [
        (3,-204,114,471,122),(3,183,62,479,134),(4,-121,-136,541,123),
        (4,-252,-21,616,134),(4,274,12,607,116),(4,194,-171,579,118),
        (5,79,192,586,144),(5,-175,173,684,114),(5,76,-172,670,137),
        (5,-221,-119,727,94),(5,279,117,742,116),(5,232,-82,745,105),
        (6,-79,-118,796,148),(6,-131,109,848,109),(6,151,119,817,138),
        (6,111,-141,837,123),(7,5,31,892,141),(7,105,-23,941,89),
    ]
    for fork,x,y,z,w in tips:
        # Lateral branches fit a narrower profile than the central beech.
        x *= .84 if birch else .88
        w *= .79 if birch else .83
        origin = trunk[fork]
        end = (x,y,z)
        a = atan2(y,x)
        elbow = offset(between(origin,end,.47),a+.91,39,-7 if birch else 9)
        mid = offset(between(elbow,end,.63),a-.82,17,24)
        part()
        branch([origin[:3]+(10 if birch else 22,),(*elbow,9 if birch else 15),(*mid,7),(*end,3)])
        if z>765:
            part('crown',trunk[6][:3])
        else:
            part('tipL' if x<0 else 'tipR',trunk[4][:3])
        value = 4.37-.011*x+.003*(z-650)+rng.uniform(-.93,.85)
        cluster(rng,end,(w,w*.88,w*(.71 if birch else .51)),value,leaves,18)
        # Repeat the dominant hue in smaller, projecting groups, while
        # leaving open pockets along the underside of the lower boughs.
        for j in range(3):
            direction = a+(j-1)*1.3
            bud = offset(mid,direction,.77*w,rng.uniform(-13,46))
            branch([(*mid,4),(*bud,1)],5)
            spray(rng,bud,direction,w*.66,value+.73,6,leaves)
    # Infill is sparse and deliberately off centre. Show the sweep of each
    # bough against the sky and leave a window over the animal perch.
    if birch:
        accents = [((-143,-28,426),(-155,-80,472),68,7),
                   ((133,26,449),(205,36,514),66,3),
                   ((19,11,467),(49,-37,546),60,5),
                   ((-17,18,607),(-100,-78,667),62,7),
                   ((-8,20,713),(128,85,676),54,5),
                   ((-55,9,873),(-104,4,976),55,7)]
    else:
        accents = [((-143,-28,426),(-127,-115,430),54,6),
                   ((133,26,449),(187,126,461),62,3),
                   ((-9,8,461),(-96,73,584),74,4),
                   ((19,12,594),(-88,-164,649),74,7),
                   ((65,6,729),(149,-41,731),69,4),
                   ((48,11,858),(-87,-22,933),78,6)]
    for base,bud,w,tone in accents:
        part()
        branch([(*base,6),(*between(base,bud,.47),4),(*bud,2)],6)
        part('crown' if bud[2]>740 else 'tipL' if bud[0]<0 else 'tipR')
        cluster(rng,bud,(w,w*.88,w*.65),tone,leaves,10)
    if birch:
        # Fine pendant sprays hanging from the low arched arms.
        for base,bud,angle,tone in [
            ((-143,-28,426),(-197,-42,446),-2.41,7.91),
            ((-143,-28,426),(-111,-62,462),-1.79,5.1),
            ((133,26,449),(175,-20,450),-.79,3.95),
            ((19,11,467),(-59,3,494),-2.67,6.3),
            ((30,4,336),(-28,31,426),2.9,5.65)
        ]:
            part()
            fork = offset(between(base,bud,.59),angle,5,13)
            branch([(*base,5),(*fork,3),(*bud,1)],6)
            part('tipL' if bud[0]<0 else 'tipR')
            spray(rng,bud,angle,42,tone,6,leaves)
            spray(rng,fork,angle+1.2,28,tone-1.5,5,leaves)
    part()
