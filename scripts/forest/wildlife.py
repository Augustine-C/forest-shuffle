"""Wildlife in Blender coordinates. +X forward, +Z up, wingL on +Y.

The shoulders pivot about X. Birds, bats and insects share this convention
even when the wing is folded. The hanging bat is already upside down.
"""
from math import cos, sin, tau, sqrt
from mathutils import Euler, Vector

import atelier_plumage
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
    # Single domed eye. Keeping the iris and pupil on the same connected
    # surface prevents mobile simplification from burying a smaller sphere.
    o = Vector(center)
    n = Vector((cos(facing), sin(facing), 0))
    side = Vector((-n.y,n.x,0))
    up = Vector((0,0,1))
    sx, sy = (.84,.28) if slit else (.81,.83)
    sections = [(-.5,.61,.61,INK),(.06,1,1,INK),(.36,.98,.98,iris),
                (.76,sx+.084,sy+.086,iris),(.84,sx,sy,BLACK),(1.02,.29,.16,BLACK)]
    vertices, colors, faces = [], [], []
    count = 12
    for i, (d,x,y,col) in enumerate(sections):
        for j in range(count):
            a = j*tau/count
            vertices.append(o+(n*d+side*(x*cos(a))+up*(y*sin(a)))*size)
            colors.append(shade(col, 1-.25*sin(a)))
            k = i*count+j
            m = i*count+(j+1)%count
            if i:
                faces.append((k-count,m-count,m,k))
    faces += [tuple(reversed(range(count))),tuple(range(len(vertices)-count,len(vertices)))]
    mesh(vertices,faces,colors)
    ball(o+size*(n*.987+up*.235-side*.131), (size*.201,)*3, WHITE)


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
        atelier_plumage.tail_fan()
        return
    length = {'EurasianMagpie': 1.06, 'CommonNightingale': .728, 'GypaetusBarbatus': .928,
              'CorvusCorax': .739, 'AquilaChrysaetos': .71}.get(key, .602)
    if key == 'CommonNightingale':
        col = '#b74722'
    for j in range(-4, 5):
        y = j*(.086 if key in SOAR else .034)
        x = -.456 - length + abs(j)*(.013 if key == 'AquilaChrysaetos' else .05)
        z = .555 if key in SOAR else .38
        if key == 'EurasianMagpie':
            z += .146
            x += .027*abs(j)
        if key == 'CommonNightingale':
            z += .069
        if key == 'CorvusCorax':
            x -= .046*(4-abs(j))
        color = '#206976' if key == 'EurasianMagpie' and abs(j) < 2 else col
        vane((-.292, .334*y, .543), (x, y, z-.009*abs(j)), .086,
             (0, 0, 1), shade(color, 1.12-.047*abs(j)), quill=True)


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
        atelier_plumage.feet(PECKER, s, False, False)
        limb('wing', s, (.052, s*.219, 1.075))
        ball((-.033, s*.193, .752), (.231, .145, .344), BLACK, detail=2)
        plumage((-.033, s*.193, .752), (.231, .145, .344), (0, 0, 0), INK, sector=s*1.57)
        for j in range(7):
            vane((.138-.044*j, s*.244, 1.013), (.124-.044*j, s*.197, .252+.018*j),
                 .058, (0, s, 0), INK, quill=True)
        ball((-.062, s*.294, .849), (.118, .057, .181), WHITE, detail=2)
        for j in range(5):
            for i in range(2):
                x, y, z = .104-.061*j, .282+.044*sin(.737*j)-.06*i, .59-.016*j-.135*i
                atelier_plumage.feather((x, y*s, z+.032), (x-.018, s*y, z-.026),
                                        .021, (0, s, 0), WHITE)
        vane((.013, .201*s, 1.196), (.202, s*.282, .849), .05, (0, s, 0), WHITE)
    atelier_plumage.head(PECKER, (.14, 0, 1.315), BIRDS[PECKER])


def bird(key):
    if key == PECKER:
        woodpecker()
        return
    back, breast, wing, _, _, _ = BIRDS[key]
    flying = key in SOAR
    grouse = key == GROUSE
    end = (.581, 0, .653) if flying else (.407, 0, 1.348) if grouse else (.332, 0, 1.021)
    if not flying and not grouse:
        atelier_plumage.perched_body(key, BIRDS[key])
    else:
        pitch = -.051 if flying else -.368
        angle = (0, -.084 if flying else -.598, 0)
        ball((0, 0, .63), (.563, .323, .351), back, (0, pitch, 0), detail=2)
        ball((.176, 0, .559), (.412, .31, .328), breast, angle, detail=2)
        plumage((0, 0, .63), (.351, .323, .563), (0, 1.571+pitch, 0), back, 16, 43)
        plumage((.176, 0, .559), (.412, .31, .328), angle, breast, 16, 46, sector=0)
    if grouse:
        ball((.306, 0, 1.046), (.221, .214, .478), back, (0, -.273, 0), detail=2)
        plumage((.306, 0, 1.046), (.221, .214, .478), (0, -.273, 0), back, 13, 29)
    tail(key, wing)
    for s in SIDES:
        atelier_plumage.feet(key, s, flying, False)
        if flying:
            atelier_plumage.flight_wing(key, s, BIRDS[key])
        else:
            folded_wing(key, s)
    atelier_plumage.head(key, end, BIRDS[key])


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
        atelier_plumage.feet(key, s, False, True)
        limb('wing', s, (0, s*.281, .878))
        for row in range(3):
            for j in range(5):
                x = .164-.089*j-row*.034
                y = .448-.017*(j-2)**2-.012*abs(row-1)
                z = .87-.135*row-.021*j
                base = '#898485' if barn and (j+row)%3 == 0 else back
                atelier_plumage.feather((x, (y-.047)*s, z), (x-.149, (y-.026)*s, z-.212),
                                         .064, (0, s, 0), shade(base, 1.11-.078*row+.13*sin(j*1.79)))
                if (j+row)%2:
                    atelier_plumage.feather((x-.052, s*y, z-.087), (x-.104, s*y, z-.128),
                                             .019, (0, s, 0), '#e1b580' if barn else '#c8935e')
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
        atelier_plumage.owl_disk(barn, s, face, back, iris)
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
        elbow = (-.084, s*.464, .386)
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
    # The finger fan attaches at the wrist. Carry the plagiopatagium
    # all the way back to the ankle, closing the gap behind the elbow.
    faces = [(0,1,2), (1,0,3), (1,3,2)] if flying or hanging else [(0,1,2), (1,3,2)]
    if flying:
        # The inward scallop separates fingers, never the ankle and torso.
        mesh([root, tips[-1], (-.28, s*.026, .271)], [(0,1,2)], membrane)
    mesh([root, elbow, wrist, tips[-1]], faces,
         [shade(membrane, k) for k in (1.17, .79, 1.25, .94)])
    for tip in tips:
        rod(wrist, tip, .019, .008, rib)
    # Bow each section of membrane between the fingers, with darker edges.
    for a, b in zip(tips, tips[1:]):
        vertices, faces, paint = [], [], []
        for i in range(8):
            for j in range(9):
                t = j/8
                scallop = .079 if flying else .111
                fraction = (.015+i*.985/7)*(1-scallop*sin(t*tau/2))
                pos = Vector(wrist).lerp(Vector(a).lerp(Vector(b), t), fraction)
                pos[2 if flying else 1] += .055*sin(fraction*tau/2)*sin(t*tau/2)*(1 if flying else s)
                vertices.append(pos)
                fold = .101*sin(t*tau*2+fraction*1.3)
                paint.append(shade(membrane, .803+.438*sin(t*tau/2)+fold))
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
    short = key == 'BarbastelleBat'
    muzzle = .213 if short else .264
    ball(p(muzzle-.086, 0, -.029), (.098, .131, .082), membrane, detail=2)
    if short:
        # Broad ear bases joined over an upturned muzzle.
        ball(p(.068, 0, .169), (.061, .152, .054), rib)
        ball(p(.191, 0, .006), (.044, .091, .054), '#5d4850')
    if hanging:
        ball(p(.222, 0, .017), (.061, .118, .095), '#cd806f', detail=2)
        vane(p(.244, 0, .029), p(.235, 0, .147), .048, (1, 0, 0), '#eba28a')
    for s in SIDES:
        if hanging:
            ridge = [p(.265, s*.032, .067), p(.273, s*.084, .029),
                     p(.271, s*.077, -.032), p(.259, s*.03, -.053)]
            strand(ridge, [.013, .021, .014, .007], '#ffb997', 6)
        ball(p(muzzle+.006, s*.043, .011 if short else -.013), (.023, .019, .017), BLACK)
        for i in range(3):
            vane(p(.132, s*.139, .006-.021*i), p(.021, s*.231, -.024-.037*i),
                 .028, (0, s, 0), shade(fur, 1.15-.085*i))
        eye(p(.151, s*.135, .041), .04, '#b07139', s*.735)
        if key == 'Bechsteinsbat':
            vane(p(.154, s*.1, -.085), p(-.048, s*.155, -.115), .046,
                 (0,s,-.52), '#f1b987')
        for j in range(3):
            rod(p(muzzle-.024, s*.06, -.037), p(muzzle+.008+j*.022, s*.214, -.076+.046*j),
                .003, .001, CREAM, 5)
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
        long_ear = key == 'BrownLongEaredBat'
        vane(p(.126, s*y, .083), p(.119, s*(y+.064), .119+height*(.635 if long_ear else .47)),
             .029 if long_ear else .042, (1, 0, 0), shade(rib, 1.43))
        if long_ear or key == 'Bechsteinsbat':
            for j in range(5 if long_ear else 3):
                t = .37+.107*j
                # Short, curved folds stop halfway across the conch.
                x = .13-.101*t
                z = .104+height*t
                strand([p(x,s*(y+.156),z), p(x-.031,s*(y+.109),z-.018),
                        p(x-.052,s*(y+.062),z-.012)], [.007,.009,.002], '#995644', 5)


def butterfly(key):
    ground, border, spot, accent = BUTTERFLIES[key]
    # Wing pitch, forewing sweep, and hindwing reach. Keep enough clearance
    # for the existing arrival clip at its highest upstroke.
    angle, sweep, reach = {
        'CamberwellBeauty': (.346, -.06, 1.08), 'LargeTortoiseshell': (.483, .047, .95),
        'PeacockButterfly': (.368, .08, 1.07), 'PurpleEmperor': (.414, .145, 1),
        'SilverWashedFritillary': (.285, .03, 1.13), 'ParnassiusPhoebus': (.461, -.091, 1.13),
        'MapButterfly': (.872, .084, .937),
    }[key]
    part('tail', (-.091, 0, .195))
    for i in range(7):
        r = .094-.006*i
        ball((-.095-.078*i, 0, .193), (.089, r, r), shade(INK if key == 'CamberwellBeauty' else border, .816+i*.034))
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
            x = x + sweep*y*y if x > 0 else x*reach
            return (x, s*(y*cos(angle)-z*sin(angle)), .213+y*sin(angle)+z*cos(angle))

        def brush(x0, y0, x1, y1, w, color, lift):
            # Broad and narrow ends let the vein fade out towards the margin.
            dx, dy = x1-x0, y1-y0
            scale = w / sqrt(dx*dx+dy*dy)
            vertices = [p(x0+t*dx+v*dy*scale, y0+t*dy-v*dx*scale, lift)
                        for t, v in [(0,0), (.27,1), (.73,.52), (1,0), (.32,-.83)]]
            mesh(vertices, [(0,1,4),(1,2,4),(2,3,4)], color)

        limb('wing', s, p(.096, .048))
        for outline, cx, cy, dz in ((fore, .45, .785, .017), (hind, -.348, .612, 0)):
            # The forewing and hindwing meet at a dark crease. Leave the
            # cream edging of the mourning cloak on the outer margin only.
            under = '#938658' if key == 'SilverWashedFritillary' and cx<0 else shade(ground, .74)
            for scale, color, z in ((1, border, 0), (.87, ground, .005), (.869, under, -.005)):
                points = [p(cx, cy, dz+z)]
                colors = [shade(color, .61)]
                for i, (x, y) in enumerate(outline):
                    rim = scale
                    if key == 'CamberwellBeauty' and (i < 2 or i+1 == len(outline)):
                        rim = 1
                    elif key == 'ParnassiusPhoebus':
                        rim = .94 if scale<1 else 1
                    points.append(p(cx+(x-cx)*rim, cy+(y-cy)*rim, dz+z))
                    colors.append(shade(color, .96+.104*cos(i*2.64)))
                mesh(points, [(0, i+1, (i+1)%len(outline)+1) for i in range(len(outline))], colors)
            for i, (x, y) in enumerate(outline[2:-1]):
                color = CREAM if key == 'MapButterfly' else shade(ground, .613)
                width = .017 if key=='SilverWashedFritillary' and cx>0 and i%3==0 else .009
                brush(.088, .081, x*.965, y*.965, width, color, dz+.009)
                if key == 'SilverWashedFritillary' and cx<0 and i%3==1:
                    brush(.52*x, .52*y, x*.86, y*.86, .027, CREAM, dz-.009)
                if key == 'CamberwellBeauty':
                    brush(x*.8, y*.8, x*.94, y*.94, .024, '#28172f', dz+.01)
            if key == 'MapButterfly':
                line = [p(x*.717, y*.718, dz) for x, y in outline[1:]]
                strand(line, [.01]*len(line), CREAM, 5)

        def mark(x, y, r, color, z=0, stretch=1):
            # Mirror the pigment through the membrane for a readable underside.
            base = .017 if x > 0 else 0
            # Flat double-faced washes replace thick cylinders. Both the vein
            # and the colour spot share the same species-specific sweep.
            for face in SIDES:
                lift = base+face*(.013+.49*z)
                angles = [tau*j/10 for j in range(10)]
                tint = color if face>0 else shade(color, .8)
                points = [p(x, y, lift)]
                for a in angles:
                    d = r*(1+.082*sin(a*3+x*7))
                    points.append(p(x+stretch*d*cos(a), y+d*sin(a), lift))
                mesh(points, [(0, i+1, (i+1)%10+1) for i in range(10)],
                     [tint]+[shade(tint, .884+.146*cos(a)) for a in angles])
        if key == 'ParnassiusPhoebus':
            for x, y, r in ((.722, .772, .084), (.683, 1.073, .067), (.38, .607, .064),
                          (.415, .925, .054), (.308, 1.108, .033)):
                mark(x, y, r, INK)
            for x, y in ((-.488, .679), (-.208, .348)):
                mark(x, y, .119, INK)
                mark(x, y, .093, spot, .009)
                mark(x+.011, y, .048, WHITE, .015)
        elif key == 'PeacockButterfly':
            for i in range(4):
                x = .42+.118*i
                brush(x, .49+.132*i, x-.23, .6+.137*i, .042, '#3e1b24', .029)
            for x, y in ((.666, 1.114), (-.503, .776)):
                for j, (r, c) in enumerate(((.212, accent), (.178, INK), (.136, spot), (.086, '#2c2852'))):
                    mark(x, y, r, c, j*.012)
                mark(x+.037, y-.041, .044, WHITE, .045)
                mark(x-.092, y+.058, .019, CREAM, .045)
            for j in range(3):
                mark(.391+.127*j, .309+.151*j, .055, INK, stretch=1.55)
        elif key in ('MapButterfly', 'PurpleEmperor'):
            for x, y in ((.734, .822), (.498, .744), (.375, .727), (.239, .658), (-.126, .728),
                        (-.219, .582), (-.286, .463), (-.371, .342)):
                mark(x, y, .069, spot, stretch=.751)
            for x, y in ((.683, 1.215), (.474, 1.151), (.298, 1.106)):
                mark(x, y, .046, spot)
            if key == 'PurpleEmperor':
                for a, b, c, d in ((-.076,.77,-.25,.57),(-.223,.583,-.41,.298),(.201,.663,.454,.734)):
                    brush(a, b, c, d, .072, spot, .012 if a<0 else .029)
            else:
                for j in range(4):
                    x = -.641+.348*j
                    y = .791+.073*cos(3*j)
                    brush(x, y, x+.22, y-.104, .015, CREAM, .012 if x<0 else .029)
            mark(-.451, .853, .108, accent)
            mark(-.451, .853, .066, INK, .01)
        else:
            for x, y in ((.835, 1.239), (.673, 1.207), (.516, 1.184), (.358, 1.135), (.19, 1.048),
                        (-.156, .927), (-.339, .903), (-.524, .898), (-.658, .821), (-.734, .661)):
                mark(x, y, .056, spot, stretch=.715)
            if key != 'CamberwellBeauty':
                for x, y in ((.63, .694), (.417, .565), (.291, .816), (-.293, .662), (-.476, .514), (-.611, .597)):
                    mark(x, y, .071, INK, stretch=1.327)
                if key == 'LargeTortoiseshell':
                    for x,y in ((.864,.954),(.623,.627),(.415,.343)):
                        brush(x,y,x-.212,y+.112,.064,INK,.032)
                        brush(x-.046,y+.074,x-.189,y+.174,.026,accent,.034)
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
                radius = .031+.032*sin(i*2.35+s*.38)**2
                ball((x, y, z), (radius, radius*.91, radius*.72), shade(skin, .67+.53*sin(i)**2))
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
            count = 4 if front else 5
            for j in range(count):
                spread = j-(count-1)*.5
                toe = (hand[0]+.237-.029*spread**2, hand[1]+s*spread*.084, .03)
                rod(hand, toe, .031, .018, skin)
                ball(toe, (.043, .036, .024) if green else (.031, .028, .019), skin)
    part('head', (.162, 0, .421))
    ball((.355, 0, .364), (.41, .375, .166), CREAM, detail=2)
    ball((.322, 0, .468), (.439, .398, .214), skin, detail=2)
    for s in SIDES:
        # Follow the aperture over the rounded jaws and angle the brow
        # forward to carry the eyes into the head silhouette.
        strand([(.749,0,.413),(.733,.101*s,.412),(.656,.232*s,.403),(.55,.321*s,.403),
                (.401,.374*s,.407),(.239,.362*s,.419)], [.007,.008,.009,.009,.012,.003], '#5c4c2d' if green else '#64432b', 5)
        ball((.39, .239*s, .581), (.161, .149, .148), skin, detail=2)
        eye((.465, .314*s, .65), .083, '#e2bd55' if green else '#da7f37', .706*s, True)
        ball((.689, s*.107, .552), (.019, .014, .013), spots)
        strand([(.521,s*.288,.653),(.458,s*.294,.703),(.36,s*.281,.714),
                (.249,s*.254,.618)], [.011,.031,.023,.009], shade(skin,1.12), 6)
        if green:
            strand([(.488,.333*s,.546),(.341,.389*s,.483),(.114,.386*s,.407),
                    (-.232,.377*s,.336)], [.031,.044,.049,.022], spots)
            strand([(.45,.349*s,.496),(.337,.39*s,.431),(.109,.387*s,.355),
                    (-.231,.376*s,.309)], [.008,.014,.012,.004], '#e9ec8e', 5)
            # Tympanum set in the stripe immediately behind the eye.
            ball((.26,.392*s,.456), (.048,.012,.044), '#776334')
        else:
            ball((.169, .333*s, .55), (.164, .089, .079), shade(skin, 1.134), (0,-.28,0))
            for i in range(5):
                ball((.076+i*.047, .408*s, .534+.043*sin(i*.54)), (.019,.014,.024), '#794b35')


def shell():
    ball((0, 0, .358), (.671, .52, .36), '#322d25', detail=2)
    ball((0, 0, .322), (.707, .552, .139), '#a08345', detail=2)
    # Project the edges of adjacent scutes onto the same ellipsoid. Narrow
    # strips of the base dome show through as the dark seams of the carapace.
    def dome(x, y, lift):
        h = .36*sqrt(max(0, 1-(x/.671)**2-(y/.52)**2))
        return (x,y,.358+h+lift)

    for i in range(22):
        a = tau*i/22
        x,y = .641*cos(a), .497*sin(a)
        ball((x,y,.363), (.074,.094,.048), '#695a36', (0,0,a))
    for j in (-1, 0, 1):
        for i in range(4 if j else 5):
            x = (i-(1.5 if j else 2))*.23
            y = .283*j
            # The vertebral row has five plates and the costal rows interlock
            # with their angled edges, tapering near the neck and tail.
            rim = [(0,-.188),(.113,-.094),(.113,.094),(0,.188),(-.113,.094),(-.113,-.094)]
            points, paint = [dome(x,y,.041)], ['#858039']
            faces = []
            for n, (scale, lift, col) in enumerate(((.47,.036,'#565731'),(.85,.025,'#8a7c3e'),(1,.009,'#403921'))):
                for u,v in rim:
                    px, py = x+u*scale, y+v*scale
                    k = max(1, sqrt((px/.648)**2+(py/.506)**2))
                    points.append(dome(px/k,py/k,lift))
                    paint.append(shade(col, 1+.116*sin(9*u+12*v+i)))
                for m in range(6):
                    a,b = 1+6*n+m, 1+6*n+(m+1)%6
                    faces.append((0,a,b) if not n else (a-6,b-6,b,a))
            mesh(points, faces, paint)
            for end in (2,4,6):
                tx,ty,_ = points[end]
                tip = dome(tx,ty,.048)
                base = dome(x+(tx-x)*.33,y+(ty-y)*.33,.047)
                rod(base,tip,.008,.002,'#edc460',5)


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
                # Broken paired patches follow the spine and spill down the
                # sides. Avoid a uniform row of raised yellow discs.
                for side in SIDES:
                    if (i==3 and side>0) or (i==6 and side<0):
                        continue
                    q = .5+.5*cos(i*1.738+side*1.045)
                    y = side*(.063+.051*q)
                    ball((x+.029*sin(i+side), y, z-.016-.019*q),
                         (.062+.046*q,.067-.023*q,.024), dots,
                         (-side*(.231+.24*q),x*.41,.88*sin(i+side)))
            else:
                for half in (0,1):
                    x0 = x+(half-.5)*.061
                    crest = z+.044+.017*sin(i*1.7+half)-.026*(x/.55)**2
                    mesh([(x0-.031,0,z-.046), (x0+.031,0,z-.046),
                          (x0+.031,0,crest-.006), (x0-.031,0,crest+.008)], [(0,1,2,3)],
                         [skin,skin,dots if half else INK,dots if half else INK])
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
        if fire:
            for i, (x, y, z) in enumerate(path[1:-1]):
                r = .113-i*.025
                ball((x, y, z), (r*.419, r*1.13, r*1.09), dots, (0, 0, -.39))
        else:
            vertices, paint, faces = [], [], []
            for i, (x,y,z) in enumerate(path):
                fin = (.161,.18,.209,.184,.095,.008)[i]
                vertices += [(x,y,z+fin),(x,y,z),(x,y,z-fin*.68)]
                paint += ['#aed0d4','#324057','#eb7c37']
                if i:
                    k = i*3
                    faces.extend([(k-3,k-2,k+1,k),(k-2,k-1,k+2,k+1)])
            mesh(vertices,faces,paint)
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
        if turtle:
            # Receding gold dashes across the temples and throat.
            for j in range(3):
                rod((.82,.151*s,.444-.052*j),(.68,.144*s,.398-.059*j),.013,.004,dots,5)
        else:
            strand([(.686,.158*s,.327),(.916,.183*s,.342),(1.058,.08*s,.336),
                    (1.085,0,.336)], [.001,.009,.006,.004], INK, 5)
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
            count = 5 if turtle or i<0 else 4
            for j in range(count):
                spread = j-(count-1)*.5
                tip = (foot[0]+spread*.064+.064, foot[1]+s*(.147-.012*spread**2), .021)
                rod(foot, tip, .032, .017, skin)
                rod(tip, (tip[0]+.023, tip[1]+s*.037, .018), .016, 0, dots if turtle else skin)


BUGS = ('StagBeetle', 'WoodAnt', 'Beehive', 'VioletCarpenterBee', 'Gnat',
        'Mosquito', 'Fireflies', 'GreatGreenBushCricket')



def swarm():
    # Taper the nest at the bottom and top. Two independently rigged bees
    # hover around the entrance with a third clinging to the lower lip.
    # One continuous comb wall, with a staggered profile on each tier.
    ring = 26
    verts, faces, paint = [], [], []
    for i, r in enumerate((.24,.363,.404,.454,.48,.47,.443,.389,.304,.213,.091)):
        for phase, size, value in ((-.46,.907,.72),(.05,1,1.03),(.32,.973,1.2)):
            for j in range(ring):
                a = tau*j/ring
                radius = (r+.018*sin(a*3+i*.58)+.008*cos(a*8-i*.26))*size
                z = .409+.104*(i+phase)+.031*cos(a*2+i*.77)+.014*sin(5*a)
                verts.append((radius*cos(a), radius*sin(a), z))
                paint.append(shade('#ca8a42', value+.083*cos(a*4+i*.68)))
                k = len(verts)-1
                if k>=ring:
                    m = k-j+(j+1)%ring
                    faces.append((k-ring,m-ring,m,k))
    faces += [tuple(reversed(range(ring))),tuple(range(len(verts)-ring, len(verts)))]
    mesh(verts,faces,paint)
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
            rod((x+.141,y+.038*s,z+.052),(x+.192,y+.067*s,z+.114),.011,.003,INK,5)
            ball((x+.148,y+.058*s,z+.021), (.011,)*3, CREAM)
            ball((x-.061, y+.079*s, z+.081), (.126, .046, .022), CREAM, (0, .372, -s*.655))
            for j in range(3):
                rod((x+.059, y, z), (x+.082-.071*j, y+s*.072, z-.126), .009, .005, INK, 5)


def insect_wing(key, s, root, tip, width):
    # Asymmetric blade with slightly arched ribs. Paint the costal edge and
    # the folded cells into a single surface. No overlapping feather mesh.
    root, tip = Vector(root), Vector(tip)
    axis = (tip-root).normalized()
    across = axis.cross(Vector((0,0,1))).normalized()*s
    bright, mid, deep = {
        'VioletCarpenterBee': ('#9dbafb', '#6151c0', '#282058'),
        'Fireflies': ('#fff0a6', '#cfbd78', '#5b4238'),
        'Mosquito': ('#f2dfac', '#b9b69b', '#6d5949'),
        'Gnat': ('#cfe1de', '#8cabb2', '#39344a'),
    }[key]
    rows = [(0,.09),(.16,.39),(.34,.74),(.54,.97),(.73,1),(.87,.78),(.962,.43),(1,.08)]
    verts, paint, faces = [], [], []
    for i,(t,w) in enumerate(rows):
        for j,k in enumerate((-1,-.54,-.19,.25,.81,1)):
            v = root.lerp(tip,t)+across*(k+.135)*w*width
            v.z += width*w*(.243-.172*k*k)
            verts.append(v)
            paint.append(shade((deep,mid,bright,mid,bright,deep)[j],.903+.105*cos(i*1.293+j)))
            if i and j:
                m = len(verts)-1
                faces.append((m-7,m-6,m,m-1))
    mesh(verts,faces,paint)
    # One structural spar gives the wing an edge in profile, while the
    # other veins remain coloured creases on the same sheet.
    strand(verts[2::6], [.012,.011,.008,.007,.006,.005,.004,.001], deep, 5)
    for i in (2,4,5):
        rod(verts[6*i+2],verts[6*(i+1)+5],.006,.003,deep,5)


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
        for j in range(26):
            a = j*tau/26
            ruff = .302+.034*sin(j*1.72)
            rod((.052,.251*cos(a),h+.235*sin(a)), (-.118+.048*cos(j*2.27),ruff*cos(a),h+ruff*sin(a)),
                .038,.002,'#666990' if j%3==0 else '#35385e', 5)
    part('tail', (-.149, 0, h))
    if ant:
        rod((-.097, 0, h), (-.418, 0, h), .056, .034, shell)
        ball((-.503, 0, h), (.25, .204, .213), BLACK, detail=2)
        ball((-.244, 0, h+.031), (.073, .066, .089), shade(shell, .725), detail=2)
        for i in range(3):
            width = .209*sqrt(1-((i-1)*.397)**2)
            ball((-.503+.099*(i-1), 0, h), (.029, width, width*1.047), '#312839', detail=2)
    else:
        radius = r*.61 if fly else .195 if beetle else r
        ball((-.141-length*.851, 0, h), (length, radius, radius), INK if beetle else shell, detail=2)
        if not beetle:
            for i in range(7):
                t = (i-3)/4
                width = radius*sqrt(1-t*t)+.012
                ball((-.141-length*(.851+t), 0, h), (.052, width, width), shade(shell, .79+.161*(i%2)))
        if firefly:
            ball((-.797, 0, h-.051), (.238, .171, .159), '#cced32', detail=2)
            ball((-.922, 0, h-.058), (.127, .138, .131), '#fffda8', detail=2)
    part('head', (.212, 0, h))
    ball((.323, 0, h+.031), (.173, r*.93, r*.898), body, detail=2)
    if fly:
        rod((.426, 0, h), (.977 if not crane else .638, 0, .299), .023, .004, body)
        for s in SIDES:
            ball((.388, s*.044, h-.047), (.061, .036, .04), shade(body, .72))
    for s in SIDES:
        if bee:
            # The compound eye wraps the temple above a hooked mandible.
            ball((.39,.181*s,h+.058),(.093,.089,.147),'#15172e',(0,-.197,0))
            eye((.4,.193*s,h+.078),.086,'#54608a',s*1.012)
            strand([(.441,.076*s,h-.052),(.498,.073*s,h-.088),(.517,.021*s,h-.118)],
                   [.048,.034,.003], '#382333', 6)
            for j in range(3):
                rod((.462,.041*s,h+.089-j*.039),(.454,.118*s,h+.118-j*.047),
                    .013,.003,'#706181',5)
        else:
            eye((.409, r*.72*s, h+.071), .057 if fly else .062, '#a9542d' if fly else '#7a6248', s*.981)
        if beetle:
            for j in range(3):
                rod((.602+.038*j,s*(.279+.026*j),h+.29-.016*j),
                    (.601+.031*j,s*(.368+.026*j),h+.326-.016*j),.016,.009,body,5)
            strand([(.43, .173*s, h), (.642, .298*s, .407), (.879, .261*s, .501),
                    (1.043, .122*s, .623), (1.063, .043*s, .676)],
                   [.087, .074, .062, .032, 0], shell, 9)
            for j in range(3):
                rod((.66+.109*j, s*(.278-.02*j), .434+.057*j),
                    (.785+.089*j, s*(.158-.017*j), .503+.051*j), .035, 0, shell)
        if ant:
            strand([(.424,s*.068,h-.021),(.537,s*.093,h-.081),(.588,s*.024,h-.124)],
                   [.041,.03,.003], shade(shell,.711))
            for j in range(2):
                rod((.532,s*.081,h-.081),(.542+j*.018,s*.039,h-.089-j*.016),.016,0,body,5)
        if fly:
            # Pale ankle bands and paired balancing knobs are visible even
            # when looking down at a light-coloured wing.
            part()
            rod((-.054,s*.075,h),(-.183,s*.236,h+.031),.009,.006,shell,5)
            ball((-.183,s*.236,h+.031),(.021,.023,.017),CREAM)
            part('head')
        if cricket:
            ball((.406,s*.126,h+.09),(.062,.047,.036),'#dcdf7a')
            rod((.37,s*.135,h+.036),(.413,s*.085,h-.054),.013,.008,'#285827',5)
        tip = 1.577 if cricket else .691 if beetle else .812
        if ant:
            path = [(.391,s*.059,h+.089),(.499,s*.287,h+.297),(.77,s*.314,h+.243),(.83,s*.317,h+.206)]
        else:
            rise = .442 if cricket else .242
            path = [(.391,s*r*.397,h+.098),(.463,s*.189,h+.254),
                    (.568,s*.244,h+.315),(tip,s*.353,h+rise)]
        strand(path, [.014, .013, .009, .005], body)
        ball(path[-1], (.019, .016, .016), body)
    for s in SIDES:
        if not ant:
            limb('wing', s, (.084, s*r*.561, h+r*.674))
            if fly or firefly or bee:
                root = (.1, s*r*.472, h+r*.554)
                reach_x = -.678 if firefly else -.978 if crane else -.893
                sweep = .842 if bee else .531 if crane else .619 if firefly else .746
                for j in range(2 if bee else 1):
                    end = (reach_x+.11*j, s*(sweep-.329*j), h+r+.174-j*.086)
                    breadth = .126 if crane else .163 if fly else .184
                    insect_wing(key,s,root,end,breadth-.045*j)
            elif beetle:
                # Curved, closely paired elytra with striae in the colour
                # field. The upper edges meet along a narrow dark suture.
                vertices, faces, paint = [], [], []
                rows = [(-.088,.142),(-.218,.246),(-.476,.268),(-.686,.241),(-.839,.159),(-.909,.028)]
                for j,(x,width) in enumerate(rows):
                    for k in range(12):
                        a = k*1.731/11
                        y = .006+width*sin(a)
                        z = h+width*(.087+.87*cos(a))-.019*j/5
                        vertices.append((x,y*s,z))
                        paint.append(shade(shell, .58 if not k else 1.28+.188*(k%2)-.042*k))
                        i = len(vertices)-1
                        if j and k:
                            faces.append((i-13,i-12,i,i-1))
                mesh(vertices,faces,paint)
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
            shift = .093*sin(i*2.248+s*1.277)
            knee = (.392*i+shift, s*reach*.682, .914 if jump else h+.113+.374*shift)
            foot = (.647*i+shift, s*(reach-.039*i+.027*s*i), .042)
            end = (foot[0]+(.135 if i>=0 else -.115), foot[1]+s*.098, .019)
            if jump:
                # Thicken the extensor muscle and leave the spiny tibia slim.
                ball((-.276+shift*.56,s*.246,.659), (.104,.079,.316),
                     '#92bd3d',(0,-.437,0),detail=2)
            strand([start, knee, foot, end], [.096 if jump else size*1.32, size, size*.625, .009], body)
            ball(knee, (size*1.193,)*3, body)
            if jump:
                for j in range(6):
                    pt = Vector(knee).lerp(Vector(foot), .113+j*.121)
                    rod(pt, pt+Vector((-.056, 0, .022)), .012, 0, '#527529', 5)
            else:
                ball(foot, (size*.751,)*3, body)
            if ant or fly:
                rod(end,(end[0]+(.072 if i>=0 else -.072),end[1],.029),.01,.005,BLACK,5)
            if fly:
                a,b = Vector(knee),Vector(foot)
                rod(a.lerp(b,.061),a.lerp(b,.134 if crane else .187),.016,.015,CREAM,5)
            elif beetle:
                for j in range(3):
                    a = Vector(knee).lerp(Vector(foot),.41+j*.172)
                    rod(a,a+Vector((.036*i,.045*s,.027)),.018,0,body,5)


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
