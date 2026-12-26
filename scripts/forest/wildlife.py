"""Wildlife in Blender coordinates. +X forward, +Z up, wingL on +Y.

The shoulders pivot about X. Birds, bats and insects share this convention
even when the wing is folded. The hanging bat is already upside down.
"""
from math import cos, sin, tau, sqrt
from mathutils import Euler, Vector

from shapes import ball, rod, mesh, part, anchor


INK = '#201d29'
CREAM = '#fff0c9'
WHITE = '#fffaf1'
GOLD = '#ffb334'
CHESTNUT = '#894735'

# Back, breast, wing, cap, wing stripe, bill.
BIRDS = {
    'Bullfinch': ('#84919c', '#d35a51', '#18212c', '#161922', '#e3e2da', '#27242a'),
    'Chaffinch': ('#96714a', '#df8b63', '#453c38', '#75899b', WHITE, '#efd5ac'),
    'EurasianJay': ('#bb8566', '#f2c396', '#26283a', '#efd6b9', '#42a4ed', INK),
    'Goshawk': ('#525b6d', '#ece3ce', '#626e7e', '#3f4450', '#a7b1b7', GOLD),
    'GreatSpottedWoodpecker': (INK, WHITE, INK, '#de322d', WHITE, '#635953'),
    'AquilaChrysaetos': ('#603824', '#885130', '#462723', '#ca8840', '#945e39', GOLD),
    'CorvusCorax': ('#252638', '#35364a', '#161828', '#232433', '#41506e', '#14151b'),
    'GypaetusBarbatus': ('#423939', '#f39142', '#32323c', '#ffe5ad', '#786b64', '#808484'),
    'TetraoUrogallus': ('#333639', '#167573', '#6d4835', '#34353d', WHITE, CREAM),
    'EurasianMagpie': ('#171c34', WHITE, '#104760', '#1e1b31', WHITE, INK),
    'CommonNightingale': ('#9e5336', '#f9d7a2', '#a2633d', '#b97850', '#d5976b', '#624230'),
}

OWLS = {
    'TawnyOwl': ('#774e36', '#bc9060', '#b79168', '#493122'),
    'BarnOwl': ('#b38352', '#f3dcb7', '#fff7ea', '#35281f'),
}



SOAR = {'AquilaChrysaetos', 'GypaetusBarbatus', 'CorvusCorax'}
PECKER = 'GreatSpottedWoodpecker'
GROUSE = 'TetraoUrogallus'
BLACK = '#141422'
SIDES = (-1, 1)


def limb(name, side, pivot):
    part(name + ('L' if side == 1 else 'R'), pivot)


def shade(color, factor):
    return '#' + ''.join(f'{min(255, int(int(color[i:i + 2], 16) * factor)):02x}'
                         for i in (1, 3, 5))


def strand(path, radii, col, sides=7):
    for i in range(len(path) - 1):
        rod(path[i], path[i + 1], radii[i], radii[i + 1], col, sides)


def eye(center, size, iris, facing=0, slit=False):
    x, y, z = center
    c, s = cos(facing), sin(facing)
    ball(center, (size,) * 3, iris, detail=2)
    ball((x + size * .47 * c, y + size * .47 * s, z),
         (size * .71, size * .82, size * (.29 if slit else .81)), BLACK, (0, 0, facing))
    ball((x + size * c, y + size * s, z + size * .29), (size * .155,) * 3, WHITE)


def bird_eye(center, radius, iris, facing):
    """Set the dark cornea inside a fine orbital rim, under the brow."""
    n = Vector((cos(facing), sin(facing), 0))
    c = Vector(center)
    for depth, size, color in ((0, 1.18, '#48382d'), (.16, 1, iris), (.34, .71, '#0c1015')):
        ball(c + n*depth*radius, (.32*radius, size*radius, size*radius*.93),
             color, (0, 0, facing), detail=2)
    ball(c + n*.613*radius + Vector((0, 0, radius*.24)), (.105*radius,)*3, '#ebf7f9')


def plumage(center, radii, rotation, color, rows=12, density=34, sector=None, pattern=None):
    """Stagger successive tracts of body feathers over a curved skin.

    The base is buried in the skin. Each vane bends away from its neighbours
    towards a rounded tip, with a raised shaft and shaded overlapping edges.
    """
    origin = Vector(center)
    frame = Euler(rotation).to_matrix()
    rx, ry, rz = radii
    for row in range(rows):
        lat = 1.47 - 2.68*row/rows
        count = max(8, round(density*cos(lat-.14)))
        for j in range(count):
            seed = row*12.33 + j*7.61
            longitude = tau*(j+.5*(row%2)+.073*sin(seed))/count
            if sector is not None and cos(longitude-sector) < -.12:
                continue
            base = lat + .039*sin(seed*3)
            length = (4.65+.44*cos(seed*2))/rows
            tone = .967 + .066*sin(seed) + .045*cos(seed*4)
            ink = color
            if pattern == 'mottle':
                tone += .22*sin(seed*1.51)
            if pattern == 'barn' and sin(seed*1.752) > .31:
                ink = '#79776b'
            verts, paint, uv = [], [], []
            for k, (t, width, lift) in enumerate(((0, .37, -.006), (.42, .68, .007),
                                                   (.76, .612, .014), (1, .117, .018))):
                for side in (-1, 0, 1):
                    a = longitude + tau*side*width/count + t*(.048*sin(seed)+.09*sin(longitude))
                    b = base - t*length + .017*abs(side)
                    r = (lift-.005*abs(side))*(.87+.23*cos(seed))
                    pos = Vector(((rx+r)*cos(a)*cos(b), (ry+r)*sin(a)*cos(b), (rz+r)*sin(b)))
                    verts.append(origin + frame @ pos)
                    uv.append((.5+.5*side, t))
                    value = tone*(.87+.159*t+.074*(1-abs(side)))
                    if pattern in ('barn', 'mottle') and k == 3 and sin(seed*3) > .29:
                        value = 1.58
                    if pattern == 'barred' and k == 2:
                        value = .41
                    if pattern == 'streaked' and side == 0 and k > 0:
                        value = .38+.13*sin(seed)
                    if pattern == 'spotted' and side == 0 and k == 2 and cos(seed*4) > .48:
                        value = .24
                    paint.append(shade(ink, value))
            mesh(verts, [(i, i+3, i+4, i+1) for i in (0, 1, 3, 4, 6, 7)], paint, uv=uv)


def vane(start, end, width, normal, color, thickness=.25, quill=False):
    """A cambered, tapered feather with darker edges and a pale rachis."""
    a, b, n = map(Vector, (start, end, normal))
    across = (b-a).cross(n).normalized()
    up = across.cross(b-a).normalized()
    vertices, faces, paint, uv = [], [], [], []
    for i, (t, r) in enumerate(((0, .21), (.24, .7), (.58, 1), (.846, .93), (.973, .55), (1, .117))):
        center = a.lerp(b, t) + up * (.28 * width * sin(t*tau/2))
        for j in range(8):
            u, v = cos(j*tau/8), sin(j*tau/8)
            vertices.append(center + (across*u + up*v*thickness)*r*width)
            uv.append((.5+.5*u, t))
            paint.append(shade(color, .76 + .35*abs(v) + .09*t))
            if i:
                k, l = len(vertices)-1, i*8 + (j+1)%8
                faces.append((k-8, l-8, l, k))
    faces.extend([tuple(reversed(range(8))), tuple(range(40, 48))])
    mesh(vertices, faces, paint, uv=uv)
    if quill:
        strand([a, a.lerp(b, .53) + up*width*(.28+thickness), b],
               [.058*width, .041*width, .008*width], shade(color, 1.45), 5)


def bird_feet(key, s):
    raptor = key in OWLS or key in SOAR or key == 'Goshawk'
    y = s*.13
    color = '#daa043' if raptor and key != 'CorvusCorax' else '#5e4336'
    w = .034 if raptor else .019
    start, elbow, foot = (0, y, .383), (-.085, y, .178), (0, y, .077)
    if key == PECKER:
        start, elbow, foot = (.094, y, .67), (.27, y, .55), (.47, y, .637)
    elif key in SOAR:
        start, elbow, foot = (-.071, y, .427), (-.216, y, .282), (-.385, y, .277)
    limb('legB', s, start)
    strand([start, elbow, foot], [w*1.64, w, w*.84], color)
    ball(elbow, (w*1.22,)*3, color)
    for j in range(4):
        dx, dy = ((.138, -.057), (.182, 0), (.125, .064), (-.101, 0))[j]
        x, _, z = foot
        if key == PECKER:
            dz = dx * (-1 if j == 2 else 1)
            knuckle, tip = (.5, y+dy, z+dz), (.531, y+dy, z+dz)
        elif key in SOAR:
            knuckle, tip = (x+.051, y+dy, z-.044), (x+.023, y+dy, z-.087)
        else:
            knuckle, tip = (x+dx, y+dy, .051), (x+dx*.92, y+dy, 0)
        rod(foot, knuckle, w*.88, w*.55, color)
        rod(knuckle, tip, w*.58, 0, BLACK)


def flight_wing(key, s):
    back, _, wing, _, stripe, _ = BIRDS[key]
    stretch = 1.2 if key == 'GypaetusBarbatus' else 1
    def p(x, y, z):
        return (x, y*s*stretch, .54 + y*.13 + z)
    limb('wing', s, p(.15, .159, .025))
    ball(p(.102, .818, .025), (.237, .804*stretch, .096), back, (.131*s, 0, -.04*s), detail=2)
    plumage(p(.102, .818, .025), (.096, .804*stretch, .237),
            (.131*s, 1.57, -.04*s), back, 9, 30, sector=3.14)
    # Broad secondaries meet splayed and separated primary tips.
    for i in range(11):
        y = .247 + i*.114
        vane(p(.16, y, 0), p(-.661+.11*cos(i*.57), y+.202, -.054),
             .108, (0, 0, 1), stripe, quill=True)
    for i in range(9):
        a = i*.224
        vane(p(.151, 1.33-.048*i, 0), p(.13-.974*sin(a), 1.485+.973*cos(a), .084),
             .093, (0, 0, 1), wing, .135, quill=True)
    for i in range(14):
        y = .183 + i*.107
        vane(p(.248, y, .01), p(-.361+.23*(i/13)**3, y+.146, .062),
             .102, (0, 0, 1), back if i%3 else shade(back, 1.24), thickness=.48)
        vane(p(.184, y, -.058), p(-.336, y+.08, -.103), .101, (0, 0, -1), back)


def folded_wing(key, s):
    back, _, wing, _, stripe, _ = BIRDS[key]
    shoulder = (.147, s*.255, .79)
    limb('wing', s, shoulder)
    ball((-.104, s*.252, .722), (.423, .141, .207), shade(back, .83), (0, -.355, 0), detail=2)
    for j in range(8):
        start = (.136, s*(.268+.031*sin(j*.49)), .912-j*.038)
        end = (-.794+j*.044, s*(.117+j*.032), .499-j*.015)
        primary = '#22787c' if key == 'EurasianMagpie' and j < 5 else wing
        vane(start, end, .069, (0, s, 0), shade(primary, 1+j*.049), quill=True)
    for row in range(2):
        for j in range(7):
            origin = (.167-row*.125, s*.314, .877-j*.042)
            end = (-.197-row*.191, s*(.314+.084*sin(j*.44)), .775-j*.041-row*.053)
            color = wing if row else back
            if key == 'EurasianJay' and j > 2 and row == 0:
                color = stripe
            elif key in ('Bullfinch', 'Chaffinch', 'EurasianMagpie') and row == 1:
                color = stripe
            elif key == GROUSE:
                color = wing
            vane(origin, end, .057, (0, s, 0), color, .2)
    plumage((-.104, s*.252, .722), (.207, .141, .423), (0, 1.216, 0),
            wing if key == GROUSE else back, 11, 29, sector=s*1.57)
    if key == 'EurasianJay':
        for j in range(5):
            vane((.093-.058*j, s*.384, .727-.014*j), (.142-.067*j, s*.378, .545-.01*j),
                 .018, (0, s, 0), BLACK)
    if key == 'Chaffinch':
        vane((.07, s*.387, .838), (-.148, s*.417, .636), .044, (0, s, 0), WHITE)
    if key == GROUSE:
        ball((.161, s*.315, .84), (.071, .043, .075), WHITE)


def tail(key, col):
    part('tail', (-.327, 0, .526))
    if key == GROUSE:
        for i in range(-8, 9):
            a = i*.172
            tip = (-.763-.171*cos(a), .858*sin(a), .795+.836*cos(a))
            vane((-.322, 0, .523), tip, .116, (-1, 0, 0), '#262837', quill=True)
            ball((tip[0]+.041, tip[1]*.857, tip[2]-.126), (.044, .039, .03), CREAM)
        return
    length = {'EurasianMagpie': 1.06, 'CommonNightingale': .728, 'GypaetusBarbatus': .928,
              'CorvusCorax': .739, 'AquilaChrysaetos': .71}.get(key, .602)
    if key == 'CommonNightingale':
        col = '#b85b31'
    for j in range(-4, 5):
        y = j*(.086 if key in SOAR else .034)
        x = -.456 - length + abs(j)*(.013 if key == 'AquilaChrysaetos' else .05)
        z = .555 if key in SOAR else .38
        vane((-.292, .334*y, .543), (x, y, z-.009*abs(j)), .086, (0, 0, 1), col, quill=True)


def bird_head(key, center):
    _, breast, _, cap, _, bill = BIRDS[key]
    hooked = key in ('AquilaChrysaetos', 'Goshawk', 'GypaetusBarbatus')
    part('head', center)
    def p(x, y, z):
        return tuple(a+b for a, b in zip(center, (x, y, z)))
    cheek = breast if key in ('Chaffinch', 'Bullfinch', 'CommonNightingale') else cap
    if key == PECKER:
        cheek, cap = WHITE, '#22232b'
    ball(center, (.247, .207, .223), cheek, detail=2)
    plumage(center, (.247, .207, .223), (0, 0, 0), cheek, 11, 30)
    ball(p(-.016, 0, .064), (.249, .214, .178), cap, detail=2)
    plumage(p(-.016, 0, .064), (.178, .214, .249), (0, 1.571, 0),
            cap, 10, 31, sector=3.14)
    if key == PECKER:
        ball(p(-.019, 0, .192), (.194, .135, .067), '#b62c29', detail=2)
        plumage(p(-.019, 0, .192), (.067, .135, .194), (0, 1.571, 0),
                '#b92e28', 9, 23, sector=3.14)
    if key == 'Bullfinch':
        ball(p(.169, 0, -.035), (.093, .144, .096), cap, detail=2)
    if key == 'EurasianJay':
        for j in range(-3, 4):
            vane(p(.111, .035*j, .195), p(-.151, .035*j, .241-.011*abs(j)), .009, (0, 0, 1), '#413636')
    for s in SIDES:
        if hooked or key in (PECKER, 'EurasianJay', 'EurasianMagpie'):
            rod(p(-.096, s*.186, .012), p(.207, s*.106, .01), .042, .03, INK)
        if key == 'EurasianJay' or key == PECKER:
            vane(p(.182, s*.139, -.031), p(-.115, s*.169, -.129), .042, (0, s, 0), INK)
        if key == GROUSE or hooked:
            ball(p(.118, s*.163, .096), (.109, .051, .025), '#ae2923' if key == GROUSE else CREAM,
                 (0, .195, -s*.377))
        iris = '#e39d31' if hooked else '#94c4df' if key == 'EurasianJay' else '#644638'
        bird_eye(p(.115, s*.189, .048), .034 if hooked else .028, iris, s*1.19)
    if hooked or key == GROUSE:
        ball(p(.246, 0, -.009), (.103, .091, .078), bill)
        strand([p(.261, 0, .004), p(.366, 0, -.033), p(.394, 0, -.082), p(.362, 0, -.148)],
               [.073, .057, .035, .003], CREAM if key == GROUSE else INK)
        if key == 'GypaetusBarbatus' or key == GROUSE:
            for i in range(-3, 4):
                vane(p(.21, i*.019, -.096), p(.218, i*.031, -.291+.014*abs(i)), .027, (1, 0, 0), INK)
    else:
        tip = {PECKER: .607, 'EurasianMagpie': .555, 'CorvusCorax': .591,
               'CommonNightingale': .49, 'Bullfinch': .361}.get(key, .45)
        width = .044 if key in (PECKER, 'CommonNightingale') else .073
        mid = .226+.425*(tip-.226)
        strand([p(.204, 0, -.016), p(mid, 0, -.018), p(tip, 0, -.059)],
               [width, width*.681, .004], bill, 12)
        rod(p(.196, 0, -.072), p(tip-.012, 0, -.063), .62*width, .005, shade(bill, 1.3), 10)
    for s in SIDES:
        ball(p(.271, .036*s, .006), (.013, .006, .006), BLACK)


def woodpecker():
    ball((.055, 0, .794), (.319, .276, .544), INK, (0, -.22, 0), detail=2)
    ball((.221, 0, .824), (.203, .266, .485), CREAM, (0, -.192, 0), detail=2)
    ball((.142, 0, .408), (.203, .196, .209), '#d32d2a', detail=2)
    plumage((.055, 0, .794), (.319, .276, .544), (0, -.22, 0), INK, 14, 34)
    plumage((.221, 0, .824), (.203, .266, .485), (0, -.192, 0), CREAM, sector=0)
    plumage((.142, 0, .408), (.203, .196, .209), (0, 0, 0), '#c42a28', 9, 22)
    part('tail', (.046, 0, .488))
    for i in range(-3, 4):
        vane((-.057, .047*i, .631), (.426, .034*i, .021+.018*abs(i)), .043, (-1, 0, 0), INK, quill=True)
    for s in SIDES:
        bird_feet(PECKER, s)
        limb('wing', s, (.052, s*.219, 1.075))
        ball((-.033, s*.193, .752), (.231, .145, .344), BLACK, detail=2)
        plumage((-.033, s*.193, .752), (.231, .145, .344), (0, 0, 0), INK, sector=s*1.57)
        for j in range(7):
            vane((.138-.044*j, s*.244, 1.013), (.124-.044*j, s*.197, .252+.018*j),
                 .058, (0, s, 0), INK, quill=True)
        ball((-.062, s*.294, .849), (.118, .057, .181), WHITE, detail=2)
        for j in range(5):
            ball((.114-.067*j, s*(.306-.013*j), .631-.022*j), (.028, .026, .037), WHITE)
        vane((.013, .201*s, 1.196), (.202, s*.282, .849), .05, (0, s, 0), WHITE)
    bird_head(PECKER, (.14, 0, 1.315))


def bird(key):
    if key == PECKER:
        woodpecker()
        return
    back, breast, wing, _, _, _ = BIRDS[key]
    flying = key in SOAR
    grouse = key == GROUSE
    end = (.581, 0, .653) if flying else (.407, 0, 1.348) if grouse else (.332, 0, 1.021)
    ball((0, 0, .63), (.563, .323, .351), back, (0, -.051 if flying else -.368, 0), detail=2)
    ball((.176, 0, .559), (.412, .31, .328), breast, (0, -.084 if flying else -.598, 0), detail=2)
    if grouse:
        ball((.306, 0, 1.046), (.221, .214, .478), back, (0, -.273, 0), detail=2)
    # Slope the contour feathers from shoulder toward rump.
    plumage((0, 0, .63), (.351, .323, .563), (0, 1.52 if flying else 1.203, 0),
            back, 16, 43)
    plumage((.176, 0, .559), (.412, .31, .328), (0, -.084 if flying else -.598, 0),
            breast, 16, 46, sector=0, pattern='barred' if key == 'Goshawk' else None)
    if grouse:
        plumage((.306, 0, 1.046), (.221, .214, .478), (0, -.273, 0), back, 13, 29)
    elif not flying:
        ball((.263, 0, .843), (.246, .221, .246), breast, detail=2)
        plumage((.263, 0, .843), (.246, .221, .246), (0, -.36, 0), breast, 10, 29)
    if key == 'Bullfinch':
        ball((-.31, 0, .478), (.18, .224, .163), WHITE)
    tail(key, wing)
    for s in SIDES:
        bird_feet(key, s)
        if flying:
            flight_wing(key, s)
        else:
            folded_wing(key, s)
    bird_head(key, end)


def owl(key):
    back, breast, face, iris = OWLS[key]
    barn = key == 'BarnOwl'
    ball((0, 0, .644), (.378, .407, .535), back, detail=2)
    ball((.142, 0, .58), (.327, .37, .457), breast, detail=2)
    plumage((0, 0, .644), (.378, .407, .535), (0, 0, 0), back, 15, 45, sector=3.14,
            pattern='barn' if barn else 'mottle')
    plumage((.142, 0, .58), (.327, .37, .457), (0, 0, 0), breast, 17, 52, sector=0,
            pattern='spotted' if barn else 'streaked')
    part('tail', (-.198, 0, .58))
    for i in range(-3, 4):
        vane((-.264, .033*i, .643), (-.549, .054*i, .151), .064, (-1, 0, 0), back, quill=True)
    for s in SIDES:
        bird_feet(key, s)
        limb('wing', s, (0, s*.281, .878))
        ball((-.081, s*.325, .584), (.281, .123, .414), back, (0, .398, 0), detail=2)
        for j in range(9):
            x = .158-j*.058
            vane((x, .37*s, .819), (x-.161, s*.28, .091+.009*abs(4-j)),
                 .063, (0, s, 0), shade(back, .97-j*.029), quill=True)
        plumage((-.081, s*.325, .584), (.281, .123, .414), (0, .398, 0),
                back, 15, 35, sector=s*1.57, pattern='barn' if barn else 'mottle')
    part('head', (.089, 0, 1.032))
    ball((.089, 0, 1.105), (.373, .42, .361), back, detail=2)
    plumage((.089, 0, 1.105), (.373, .42, .361), (0, 0, 0), back, 16, 46, pattern='mottle')
    for s in SIDES:
        # Curved rows of short feathers radiate out from the recessed orbits.
        tilt = .465 if barn else .12
        ball((.336, .153*s, 1.127), (.135, .231, .294), shade(back, .7),
             (-s*tilt, 0, 0), detail=2)
        ball((.362, .147*s, 1.127), (.12, .213, .277), face, (-s*tilt, 0, 0), detail=2)
        for j in range(46):
            a = -.65+j*.094
            pts, uv, paint = [], [], []
            for k in range(6):
                t = k/5
                r = .192+t*(.778+.035*sin(3.12*j))
                for u in (-1, 0, 1):
                    angle = a+u*(.026 if k==5 else .073)
                    x = .36+.13*sqrt(1-r*r)+.008*t-.004*abs(u)
                    y = .147+r*(.212*sin(angle)+.148*cos(angle)*tilt)
                    z = 1.127+r*(.268*cos(angle)-.121*sin(angle)*tilt)
                    pts.append((x, s*y, z))
                    uv.append((.5+.5*u, t))
                    paint.append(shade(face, .83+.185*sin(t*2.67)+.084*sin(j*2.61)-.034*abs(u)))
            mesh(pts, [(i, i+1, i+4, i+3) for i in range(15) if i%3 != 2], paint, uv=uv)
        bird_eye((.485, .153*s, 1.151), .058 if barn else .069, iris, .223*s)
        for j in range(5):
            vane((.48, .041*s, 1.182+.011*j), (.452, s*(.209+.014*j), 1.258+.009*j),
                 .018, (1, 0, 0), shade(face, 1.082-.044*j))
    strand([(.462, 0, 1.12), (.517, 0, 1.048), (.513, 0, .976)],
           [.042, .033, .003], '#ba965f' if barn else '#94794f')


# Body, membrane, rib, ear height and ear width.
BATS = {
    'BarbastelleBat': ('#4a4550', '#3f344e', '#756274', .27, .16),
    'Bechsteinsbat': ('#b77744', '#754839', '#9e6b52', .41, .134),
    'BrownLongEaredBat': ('#996137', '#604039', '#ac7852', .56, .127),
    'GreaterHorseshoeBat': ('#b17a55', '#774854', '#c58670', .272, .1),
    'HypsugoSavii': ('#d6a576', '#443344', '#97654e', .21, .102),
    'CommonPipistrelle': ('#823e26', '#51303b', '#ab5d41', .193, .09),
}

# Wing ground, margin and two colours for eyespots / stripes.
BUTTERFLIES = {
    'CamberwellBeauty': ('#482134', '#ffdb72', '#699fff', '#37213a'),
    'LargeTortoiseshell': ('#fa8326', '#402739', '#61abdb', '#fff6ae'),
    'PeacockButterfly': ('#d6351e', '#602e26', '#67c6ff', GOLD),
    'PurpleEmperor': ('#6d36bc', '#332252', WHITE, '#f28936'),
    'SilverWashedFritillary': ('#ff9b13', '#593427', '#ffdd78', '#51402c'),
    'ParnassiusPhoebus': ('#fff5d9', '#58565d', '#f53523', INK),
    'MapButterfly': ('#8a3625', '#432034', CREAM, '#eda238'),
}



def bat_wing(key, s):
    body, membrane, rib, _, _ = BATS[key]
    flying = key == 'CommonPipistrelle'
    hanging = key == 'GreaterHorseshoeBat'
    if flying:
        root = (.165, s*.083, .284)
        elbow = (-.135, s*.562, .386)
        wrist = (.423, s*.971, .584)
        tips = [(.092, s*1.884, .762), (-.413, s*1.37, .64), (-.61, s*.8, .493), (-.52, s*.139, .244)]
    elif hanging:
        root = (.046, .157*s, .512)
        elbow = (-.079, .279*s, .781)
        wrist = (.136, .294*s, .93)
        tips = [(.141, .25*s, .168), (-.016, .323*s, .22), (-.164, .251*s, .41), (-.21, .087*s, .715)]
    else:
        root = (.18, s*.123, .248)
        elbow = (-.25, s*.266, .276)
        wrist = (.44, s*.353, .072)
        tips = [(-.651, s*.297, .113), (-.54, s*.334, .246), (-.475, s*.228, .321), (-.381, s*.119, .177)]
    limb('wing', s, root)
    strand([root, elbow, wrist], [.068, .037, .027], rib)
    ball(elbow, (.046,)*3, body)
    ball(wrist, (.039,)*3, rib)
    wx, wy, wz = wrist
    strand([wrist, (wx+.057, wy, wz+.041), (wx+.122, wy, wz+.022)], [.026, .013, .002], rib)
    mesh([root, elbow, wrist, tips[-1]], [(0, 1, 2), (1, 0, 3)], membrane)
    for tip in tips:
        rod(wrist, tip, .019, .008, rib)
    # Bow each section of membrane between the fingers, with darker edges.
    for a, b in zip(tips, tips[1:]):
        vertices, faces, paint = [], [], []
        for i in range(8):
            for j in range(9):
                t = j/8
                fraction = (.015+i*.985/7)*(1-.143*sin(t*tau/2))
                pos = Vector(wrist).lerp(Vector(a).lerp(Vector(b), t), fraction)
                pos[2 if flying else 1] += .055*sin(fraction*tau/2)*sin(t*tau/2)*(1 if flying else s)
                vertices.append(pos)
                paint.append(shade(membrane, .803+.438*sin(t*tau/2)))
                k = len(vertices)-1
                if i and j:
                    faces.append((k-10, k-9, k, k-1))
        mesh(vertices, faces, paint)


def bat(key):
    fur, membrane, rib, height, width = BATS[key]
    hanging = key == 'GreaterHorseshoeBat'
    flying = key == 'CommonPipistrelle'
    soot = key in ('BarbastelleBat', 'HypsugoSavii')
    direction = -1 if hanging else 1
    head = (.113, 0, .308) if hanging else (.337, 0, .298)
    ball((0, 0, .647 if hanging else .292),
         (.262, .24, .414) if hanging else (.457, .246, .236), fur, detail=2)
    ball((.073, 0, .609) if hanging else (.036, 0, .217),
         (.229, .218, .321) if hanging else (.342, .216, .152), shade(fur, 1.38), detail=2)
    for s in SIDES:
        start = (-.069, s*.119, .933) if hanging else (-.256, s*.158, .238)
        toe = (0, s*.082, 1.251) if hanging else (-.525, s*.166, .252 if flying else .071)
        limb('legB', s, start)
        rod(start, toe, .053, .025, rib)
        for i in range(-2, 3):
            x, y, z = toe
            strand([toe, (x+.041, y+i*.018, z+.056*direction*-1), (x+.085, y+i*.018, z)],
                   [.013, .01, .002], INK)
        bat_wing(key, s)
    part('tail', (-.24, 0, .241) if not hanging else (0, 0, .821))
    if hanging:
        mesh([(-.042, .148, .872), (-.042, -.148, .872), (-.019, 0, 1.198)], [(0, 1, 2)], membrane)
    else:
        z = .252 if flying else .091
        mesh([(-.27, 0, .25), (-.498, .161, z), (-.498, -.161, z), (-.658, 0, z)],
             [(0, 1, 2), (2, 1, 3)], membrane)
        rod((-.27, 0, .25), (-.658, 0, z), .027, .013, rib)
    part('head', head)
    def p(x, y, z):
        return (head[0]+x, y, head[2]+z*direction)
    ball(head, (.215, .211, .197), shade(fur, .67) if soot else fur, detail=2)
    ball(p(.178, 0, -.029), (.098, .131, .082), membrane, detail=2)
    if hanging:
        ball(p(.222, 0, .017), (.061, .118, .095), '#cd806f', detail=2)
        vane(p(.244, 0, .029), p(.235, 0, .147), .048, (1, 0, 0), '#eba28a')
    for s in SIDES:
        ball(p(.264, s*.043, -.013), (.023, .019, .017), BLACK)
        for i in range(3):
            vane(p(.132, s*.139, .006-.021*i), p(.021, s*.231, -.024-.037*i),
                 .028, (0, s, 0), shade(fur, 1.15-.085*i))
        eye(p(.151, s*.135, .041), .037, '#b07139', s*.735)
        for j in range(3):
            rod(p(.24, s*.06, -.037), p(.272+j*.022, s*.214, -.076+.046*j), .003, .001, CREAM)
    # Fluted, hollow pinnae with a separate tragus near each ear canal.
    for s in SIDES:
        y = .071 if key == 'BarbastelleBat' else .119
        root = p(.026, s*y, .104)
        limb('ear', s, root)
        for scale, lift, color in ((1, 0, rib), (.793, .023, '#d78c78' if not soot else '#895858')):
            points = [p(.015+lift, s*(y+.058), .104+height*.41)]
            for j in range(24):
                a = j*tau/24
                t = .5+.5*cos(a)
                points.append(p(.116+lift-.101*t, s*(y+t*.121+width*scale*sin(a)*(.999-.24*t)),
                                .104+(.486+scale*(t-.486))*height))
            mesh(points, [(0, i+1, (i+1)%24+1) for i in range(24)], color)
        vane(p(.126, s*y, .083), p(.119, s*(y+.064), .119+height*.47), .042, (1, 0, 0), shade(rib, 1.43))


def butterfly(key):
    ground, border, spot, accent = BUTTERFLIES[key]
    angle = .904 if key == 'MapButterfly' else .426
    part('tail', (-.091, 0, .195))
    for i in range(7):
        r = .094-.006*i
        ball((-.095-.078*i, 0, .193), (.089, r, r), shade(border, .816+i*.034))
    part()
    ball((.084, 0, .211), (.218, .101, .112), shade(ground, .57), detail=2)
    part('head', (.292, 0, .231))
    ball((.292, 0, .231), (.104, .111, .115), INK, detail=2)
    for s in SIDES:
        eye((.348, s*.076, .251), .038, '#816749', s*1.04)
        strand([(.373, s*.057, .281), (.602, s*.146, .387), (.837, s*.329, .467)],
               [.011, .009, .012], INK)
        ball((.837, s*.329, .467), (.043, .017, .016), INK, (0, -.153, s*.588))
    fore = [(.115, .044), (.55, .343), (.994, .953), (1.026, 1.234), (.957, 1.414),
          (.887, 1.388), (.751, 1.431), (.672, 1.378), (.516, 1.375), (.413, 1.289),
          (.298, 1.288), (.193, 1.202), (.034, 1.137), (-.122, .784)]
    hind = [(.095, .034), (.176, .923), (-.073, 1.094), (-.225, 1.101), (-.307, 1.046),
          (-.449, 1.097), (-.583, 1.017), (-.691, 1.017), (-.785, .897), (-.886, .811),
          (-.867, .732), (-.902, .619), (-.837, .47), (-.761, .318), (-.502, .139)]
    for s in SIDES:
        for i in range(3):
            if i == 1:
                part()
            else:
                limb('legF' if i == 0 else 'legB', s, (.162-.121*i, s*.071, .176))
            strand([(.18-.095*i, s*.047, .193), (.254-.211*i, s*.157, .142),
                    (.323-.277*i, s*.212, .031), (.393-.277*i, s*.268, .021)],
                   [.017, .013, .009, .004], INK)
        def p(x, y, z=0):
            return (x, s*(y*cos(angle)-z*sin(angle)), .213+y*sin(angle)+z*cos(angle))
        limb('wing', s, p(.096, .048))
        for outline, cx, cy, dz in ((fore, .45, .785, .017), (hind, -.348, .612, 0)):
            for scale, color, z in ((1, border, 0), (.87, ground, .005), (.869, shade(ground, .764), -.005)):
                points = [p(cx, cy, dz+z)]+[p(cx+(x-cx)*scale, cy+(y-cy)*scale, dz+z) for x, y in outline]
                mesh(points, [(0, i+1, (i+1)%len(outline)+1) for i in range(len(outline))],
                     [shade(color, .63)]+[color]*len(outline))
            for i, (x, y) in enumerate(outline[2: -1]):
                mid = (x*.412+.042, y*.521)
                color = CREAM if key == 'MapButterfly' else shade(ground, .613)
                strand([p(.088, .081, dz), p(*mid, dz), p(x, y, dz)],
                       [.011, .008, .006], color, 5)
            if key == 'MapButterfly':
                line = [p(x*.717, y*.718, dz) for x, y in outline[1:]]
                strand(line, [.01]*len(line), CREAM, 5)

        def mark(x, y, r, color, z=0, stretch=1):
            # Mirror the pigment through the membrane for a readable underside.
            base = .017 if x > 0 else 0
            ball(p(x, y, base), (r*stretch, r, .019+z), color, (s*angle, 0, 0))
        if key == 'ParnassiusPhoebus':
            for x, y, r in ((.722, .772, .084), (.683, 1.073, .067), (.38, .607, .064),
                          (.415, .925, .054), (.308, 1.108, .033)):
                mark(x, y, r, INK)
            for x, y in ((-.488, .679), (-.208, .348)):
                mark(x, y, .119, INK)
                mark(x, y, .093, spot, .009)
                mark(x+.011, y, .048, WHITE, .015)
        elif key == 'PeacockButterfly':
            for x, y in ((.666, 1.114), (-.503, .776)):
                for j, (r, c) in enumerate(((.212, accent), (.178, INK), (.136, spot), (.086, '#2c2852'))):
                    mark(x, y, r, c, j*.012)
                mark(x+.037, y-.041, .044, WHITE, .045)
            for j in range(3):
                mark(.391+.127*j, .309+.151*j, .055, INK, stretch=1.55)
        elif key in ('MapButterfly', 'PurpleEmperor'):
            for x, y in ((.734, .822), (.498, .744), (.375, .727), (.239, .658), (-.126, .728),
                        (-.219, .582), (-.286, .463), (-.371, .342)):
                mark(x, y, .069, spot, stretch=.751)
            for x, y in ((.683, 1.215), (.474, 1.151), (.298, 1.106)):
                mark(x, y, .046, spot)
            mark(-.451, .853, .108, accent)
            mark(-.451, .853, .066, INK, .01)
        else:
            for x, y in ((.835, 1.239), (.673, 1.207), (.516, 1.184), (.358, 1.135), (.19, 1.048),
                        (-.156, .927), (-.339, .903), (-.524, .898), (-.658, .821), (-.734, .661)):
                mark(x, y, .056, spot, stretch=.715)
            if key != 'CamberwellBeauty':
                for x, y in ((.63, .694), (.417, .565), (.291, .816), (-.293, .662), (-.476, .514), (-.611, .597)):
                    mark(x, y, .071, INK, stretch=1.327)
                if key == 'SilverWashedFritillary':
                    for i in range(8):
                        mark(.317+.073*i, .928+.106*sin(i*.72), .028, INK)


AMPHIBIANS = ('CommonToad', 'TreeFrog', 'PondTurtle', 'FireSalamander', 'IchthyosauraAlpestris')


def frog(key):
    green = key == 'TreeFrog'
    skin = '#84b83c' if green else '#96704a'
    spots = '#413129' if green else '#6e4e33'
    ball((-.049, 0, .327), (.537, .401, .273), skin, (0, -.205, 0), detail=2)
    ball((.131, 0, .258), (.492, .376, .23), CREAM, (0, -.181, 0), detail=2)
    for s in SIDES:
        if not green:
            for i in range(13):
                x = -.5+i*.052
                y = s*(.061+.16*sin(i*.712)**2)
                z = .327+.203*x+.269*sqrt(max(.02, 1-((x+.049)/.541)**2-(y/.401)**2))
                ball((x, y, z), (.056, .049, .044), shade(skin, .737+.395*sin(i)**2))
        else:
            strand([(-.41, .284*s, .289), (-.216, .372*s, .329), (.129, .354*s, .391)],
                   [.018, .049, .052], spots)
        limb('legB', s, (-.314, .206*s, .253))
        ball((-.248, .359*s, .241), (.369, .176, .172), skin, (0, -.21, 0), detail=2)
        ball((-.334, .486*s, .163), (.271, .096, .084), shade(skin, .857), (0, .189, 0), detail=2)
        vane((-.537, .468*s, .177), (.019, .449*s, .304), .025, (0, s, 0), CREAM)
        rod((-.509, s*.482, .136), (-.124, .546*s, .051), .066, .044, skin)
        limb('legF', s, (.154, s*.275, .348))
        strand([(.154, s*.275, .348), (.121, s*.427, .151), (.362, s*.384, .061)],
               [.09, .069, .052], skin, 10)
        ball((.121, s*.427, .151), (.069,)*3, skin)
        for front in (False, True):
            limb('legF' if front else 'legB', s, None)
            hand = (.362, s*.384, .061) if front else (-.124, .546*s, .051)
            for j in range(4):
                toe = (hand[0]+.193+.058*sin(j*1.04), hand[1]+s*(j-1.5)*.089, .03)
                rod(hand, toe, .031, .018, skin)
                ball(toe, (.043, .036, .024) if green else (.031, .028, .019), skin)
    part('head', (.162, 0, .421))
    ball((.355, 0, .364), (.41, .375, .166), CREAM, detail=2)
    ball((.322, 0, .468), (.439, .398, .214), skin, detail=2)
    for s in SIDES:
        ball((.39, .239*s, .581), (.161, .149, .148), skin, detail=2)
        eye((.467, .304*s, .63), .08, '#e2bd55' if green else '#da7f37', .829*s, True)
        ball((.689, s*.107, .552), (.019, .014, .013), spots)
        strand([(.722, s*.106, .414), (.616, s*.259, .404), (.392, s*.369, .406),
                (.181, s*.334, .394)], [.007, .011, .019, .046], spots)
        if green:
            rod((.477, .328*s, .538), (.127, s*.352, .392), .039, .057, spots)
        else:
            ball((.191, .333*s, .553), (.132, .083, .082), shade(skin, 1.134))


def shell():
    ball((0, 0, .358), (.671, .52, .36), '#322d25', detail=2)
    ball((0, 0, .322), (.707, .552, .139), '#a08345', detail=2)
    # Nested scute rings follow the dome and leave exposed dark seams.
    for i in range(16):
        a = tau*i/16
        ball((.649*cos(a), .503*sin(a), .363), (.081, .119, .063), '#594c2c', (0, 0, a))
    for j in (-1, 0, 1):
        for i in range(4 if j else 5):
            x = (i-(1.5 if j else 2))*.248
            y = .288*j
            z = .358+.355*sqrt(1-(x/.671)**2-(y/.52)**2)
            rot = (-y*1.741, x*1.148, 0)
            ball((x, y, z), (.154, .181, .05), '#5e5630', rot, detail=2)
            ball((x+.018*x, y+.029*y, z+.027), (.117, .142, .039), '#4a482f', rot)
            for n in range(4):
                a = n*1.57
                ball((x+.084*cos(a), y+.094*sin(a), z+.057-.111*x*cos(a)-.174*y*sin(a)),
                     (.019, .011, .009), '#cbae5f', rot)


def amphibian(key):
    if key in ('CommonToad', 'TreeFrog'):
        frog(key)
        return
    turtle = key == 'PondTurtle'
    fire = key == 'FireSalamander'
    skin = '#3f4931' if turtle else '#141721' if fire else '#506482'
    belly = '#d9b655' if turtle else INK if fire else '#fa8125'
    dots = '#e0c358' if turtle else '#ffcb14' if fire else '#c1cddd'
    ball((0, 0, .217), (.639, .443 if turtle else .214, .154), belly, detail=2)
    ball((0, 0, .284), (.674, .228, .167), skin, detail=2)
    if turtle:
        shell()
    else:
        for i in range(9):
            x = (i-4)*.122
            z = .284+.16*sqrt(1-(x/.674)**2)
            if fire:
                ball((x, .061*cos(i*1.5), z), (.083, .108, .034), dots, (0, x*.43, 0))
            else:
                ball((x, 0, z+.019), (.074, .022, .051), dots if i%2 else INK)
            for s in SIDES:
                y = s*.224*sqrt(1-(x/.674)**2)
                ball((x, y, .266), (.069, .019, .057) if not fire else (.043, .022, .037), dots)
                if not fire:
                    ball((x, y*1.045, .272+.013*cos(i)), (.019, .016, .017), INK)
    part('tail', (-.497, 0, .263))
    if turtle:
        rod((-.5, 0, .246), (-.891, .071, .132), .088, .004, skin)
    else:
        path = [(-.441, 0, .284), (-.786, .026, .23), (-1.142, .169, .171),
              (-1.361, .425, .144), (-1.733, .536, .121), (-1.922, .504, .122)]
        strand(path, [.163, .126, .093, .064, .039, .005], skin, 12)
        for i, (x, y, z) in enumerate(path[1: -1]):
            r = .113-i*.025
            ball((x, y, z), (r*.419, r*1.13, r*1.09), dots, (0, 0, -.39))
        if not fire:
            mesh(path+[(-.929, .118, .409), (-1.432, .464, .309)],
                 [(0, 1, 6), (1, 2, 6), (2, 3, 6), (3, 7, 6), (3, 4, 7), (4, 5, 7)], skin)
    part('head', (.442, 0, .294))
    rod((.4, 0, .254), (.806, 0, .374), .138, .119, skin, 12)
    ball((.819, 0, .352), (.266, .193, .142), skin, detail=2)
    ball((.873, 0, .309), (.21, .172, .088), belly, detail=2)
    for s in SIDES:
        eye((.917, s*.139, .422), .047, GOLD if turtle else '#75624a', s*1.04)
        ball((1.037, .064*s, .394), (.016,)*3, BLACK)
        for j in range(4):
            x = .608+.081*j
            ball((x, s*(.13+.061*sin(j*.54)), .356+.036*cos(j)), (.034, .022, .028), dots)
        if fire:
            ball((.741, s*.101, .462), (.106, .055, .029), dots)
    for s in SIDES:
        for i in SIDES:
            start = (i*.367, s*.147, .254)
            limb('legF' if i == 1 else 'legB', s, start)
            knee = (i*.26, s*.488, .163)
            foot = (i*.471, s*.542, .068)
            strand([start, knee, foot], [.106, .093, .056], skin, 10)
            ball(knee, (.092, .091, .093), skin)
            ball(foot, (.103, .077, .06), skin)
            ball((knee[0], knee[1], .239), (.059, .057, .026), dots)
            for j in range(4):
                tip = (foot[0]+(j-1.5)*.066+.064, foot[1]+s*.129, .021)
                rod(foot, tip, .032, .017, skin)
                rod(tip, (tip[0]+.023, tip[1]+s*.037, .018), .016, 0, dots if turtle else skin)


BUGS = ('StagBeetle', 'WoodAnt', 'Beehive', 'VioletCarpenterBee', 'Gnat',
        'Mosquito', 'Fireflies', 'GreatGreenBushCricket')



def swarm():
    # Taper the nest at the bottom and top. Two independently rigged bees
    # hover around the entrance with a third clinging to the lower lip.
    for i, r in enumerate((.29, .363, .404, .454, .48, .47, .443, .389, .304, .213)):
        ball((0, 0, .422+i*.103), (r, r, .119), shade('#c18c50', 1.161-.019*i), detail=2)
    rod((0, 0, 1.267), (0, 0, 1.543), .126, .06, '#996637')
    ball((.25, -.369, .758), (.157, .108, .168), '#90582f', (0, 0, -.938), detail=2)
    ball((.278, -.393, .758), (.136, .096, .144), '#422713', (0, 0, -.938), detail=2)
    for i, (x, y, z) in enumerate(((.594, -.315, .859), (-.564, -.325, 1.085), (.119, -.43, .491))):
        if i < 2:
            limb('wing', SIDES[i], (x, y, z))
        else:
            part()
        ball((x, y, z), (.152, .081, .081), '#de8f1d')
        for j in range(3):
            r = .069+.009*j
            ball((x-.088+.051*j, y, z), (.021, r, r), INK)
        ball((x+.117, y, z), (.074, .075, .072), INK)
        for s in SIDES:
            ball((x-.061, y+.079*s, z+.081), (.126, .046, .022), CREAM, (0, .372, -s*.655))
            for j in range(3):
                rod((x+.059, y, z), (x+.082-.071*j, y+s*.072, z-.126), .009, .005, INK, 5)


def insect(key):
    if key == 'Beehive':
        swarm()
        return
    beetle = key == 'StagBeetle'
    bee = key == 'VioletCarpenterBee'
    cricket = key == 'GreatGreenBushCricket'
    ant = key == 'WoodAnt'
    firefly = key == 'Fireflies'
    fly = key in ('Gnat', 'Mosquito')
    crane = key == 'Mosquito'
    shell = {'StagBeetle': '#763037', 'WoodAnt': '#a43c1e', 'VioletCarpenterBee': '#29233e',
           'GreatGreenBushCricket': '#6eac36', 'Fireflies': '#533425', 'Gnat': '#65412f',
           'Mosquito': '#b87441'}[key]
    body = shell if cricket or ant or fly else INK
    h = .516 if fly else .343
    r = .102 if fly else .264 if bee or beetle else .144 if ant else .177
    reach = .927 if crane else .766 if fly else .533
    length = .56 if fly or cricket else .419
    ball((.038, 0, h), (.233, r*1.108, r), body, detail=2)
    ball((.11, 0, h+.036), (.124, r*1.071, r*1.011), shade(body, 1.23), detail=2)
    if firefly:
        ball((.1, 0, h+.149), (.182, .175, .055), '#d65122')
    if bee:
        for j in range(20):
            a = j*tau/20
            rod((.05, .24*cos(a), h+.24*sin(a)), (-.071, .311*cos(a), h+.311*sin(a)),
                .026, .004, '#454666')
    part('tail', (-.149, 0, h))
    if ant:
        rod((-.097, 0, h), (-.418, 0, h), .056, .034, shell)
        ball((-.503, 0, h), (.25, .204, .213), BLACK, detail=2)
        ball((-.244, 0, h+.031), (.073, .066, .089), shade(shell, .725), detail=2)
        for i in range(3):
            width = .209*sqrt(1-((i-1)*.397)**2)
            ball((-.503+.099*(i-1), 0, h), (.029, width, width*1.047), '#312839', detail=2)
    else:
        radius = r*.61 if fly else r
        ball((-.141-length*.851, 0, h), (length, radius, radius), shell, detail=2)
        for i in range(7):
            t = (i-3)/4
            width = radius*sqrt(1-t*t)+.012
            ball((-.141-length*(.851+t), 0, h), (.052, width, width), shade(shell, .79+.161*(i%2)))
        if firefly:
            ball((-.749, 0, h-.043), (.214, .154, .143), '#efff6c', detail=2)
    part('head', (.212, 0, h))
    ball((.323, 0, h+.031), (.173, r*.93, r*.898), body, detail=2)
    if fly:
        rod((.426, 0, h), (.977 if not crane else .638, 0, .299), .023, .004, body)
        for s in SIDES:
            ball((.388, s*.044, h-.047), (.061, .036, .04), shade(body, .72))
    for s in SIDES:
        eye((.409, r*.72*s, h+.071), .057 if fly else .062, '#a9542d' if fly else '#7a6248', s*.981)
        if beetle:
            strand([(.43, .173*s, h), (.642, .298*s, .407), (.879, .261*s, .501),
                    (1.043, .122*s, .623), (1.063, .043*s, .676)],
                   [.087, .074, .062, .032, 0], shell, 9)
            for j in range(3):
                rod((.66+.109*j, s*(.278-.02*j), .434+.057*j),
                    (.785+.089*j, s*(.158-.017*j), .503+.051*j), .035, 0, shell)
        if ant:
            rod((.424, s*.068, h-.021), (.591, s*.037, h-.129), .033, 0, shell)
        tip = 1.577 if cricket else .691 if beetle else .812
        strand([(.391, s*r*.397, h+.098), (.463, s*.189, h+.254),
                (.568, s*.244, h+.315), (tip, s*.353, h+.442 if cricket else h+.242)],
               [.014, .013, .009, .005], body)
        ball((tip, s*.353, h+.442 if cricket else h+.242), (.019, .016, .016), body)
    for s in SIDES:
        if not ant:
            limb('wing', s, (.084, s*r*.561, h+r*.674))
            if fly or firefly or bee:
                color = '#4c4ed2' if bee else '#a8c1bc'
                root = (.1, s*r*.472, h+r*.554)
                for j in range(2 if bee else 1):
                    end = (-.893, s*(.834-.316*j), h+r+.174-j*.056)
                    vane(root, end, .168-.044*j, (0, 0, 1), color, .108, True)
                    for k in range(4):
                        branch = Vector(root).lerp(Vector(end), .442+k*.122)
                        branch.z += .051
                        rod(branch, branch+Vector((-.097, .142*s, 0)), .009, .005, shade(color, .573), 5)
            elif beetle:
                ball((-.47, s*.133, h+.133), (.427, .135, .118), shell, detail=2)
                for i in range(4):
                    y = .071+i*.046
                    vane((-.17, s*y, h+.212), (-.787, s*y, h+.208), .012, (0, 0, 1), shade(shell, 1.411))
            elif cricket:
                vane((.162, s*.079, h+.116), (-1.278, .079*s, h-.015), .174, (0, s, 0), shell, .466, True)
                for i in range(10):
                    x = .06-i*.094
                    rod((x, s*.159, h+.096), (x-.15, s*.13, h-.041), .008, .006, '#a5cb74', 5)
        for i in (-1, 0, 1):
            jump = cricket and i == -1
            size = .015 if fly else .029
            start = (.132*i, s*r*.524, h)
            if i:
                limb('legF' if i == 1 else 'legB', s, start)
            else:
                part()
            knee = (.392*i, s*reach*.682, .914 if jump else h+.113)
            foot = (.647*i, s*reach, .042)
            end = (foot[0]+.136, s*(reach+.098), .019)
            strand([start, knee, foot, end], [.096 if jump else size*1.32, size, size*.625, .009], body)
            ball(knee, (size*1.193,)*3, body)
            if jump:
                for j in range(6):
                    pt = Vector(knee).lerp(Vector(foot), .113+j*.121)
                    rod(pt, pt+Vector((-.056, 0, .022)), .012, 0, '#527529', 5)
            else:
                ball(foot, (size*.751,)*3, body)
            if ant or fly:
                rod(end, (end[0]+.072, end[1], .029), .01, .005, BLACK, 5)


_GROUPS = (
    (BIRDS, bird), (OWLS, owl), (BATS, bat), (BUTTERFLIES, butterfly),
    (AMPHIBIANS, amphibian), (BUGS, insect),
)
_BUILDERS = {key: builder for keys, builder in _GROUPS for key in keys}
KEYS = tuple(_BUILDERS)



def build(key):
    _BUILDERS[key](key)
    if key == PECKER:
        anchor('contact', (.506, 0, .637))
    elif key in SOAR:
        anchor('contact', (-.354, 0, .21))
    elif key in BIRDS or key in OWLS:
        anchor('contact', (0, 0, .049))
    elif key == 'GreaterHorseshoeBat':
        anchor('contact', (.046, 0, 1.281))
    elif key == 'Beehive':
        anchor('contact', (0, 0, 1.543))
    elif key in BATS:
        anchor('contact', (0, 0, .052))
    part()
