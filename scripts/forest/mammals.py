"""Furred woodland mammals. X points forward, Z upward and +Y to the left.

The sculpted surfaces, markings, guard hairs and joint pivots share the same
local coordinates. No per-frame mesh generation is needed in the browser.
"""
from functools import lru_cache
from math import cos, floor, pi, sin, sqrt, tau
from random import Random

from shapes import anchor, ball, mesh, part, rod


DEER = {
    'FallowDeer': ('#a97243', '#8d4926', '#fff2da'),
    'RedDeer': ('#9a5932', '#503e32', '#d4b78d'),
    'RoeDeer': ('#ac6937', '#815031', '#f4dfbb'),
    'CapraIbex': ('#8a6a55', '#49382e', '#bc9e7f'),
    'RupicapraRupicapra': ('#564334', '#292322', '#eed9af'),
}
BOARS = {
    'WildBoar': ('#6e5844', '#372e26', '#a98d6f'),
    'WildBoarFemale': ('#746660', '#3d3534', '#9b8b80'),
    'Squeaker': ('#bd803d', '#52351f', '#ffe09c'),
    'SqueakerEdge': ('#ad794c', '#432e26', '#ffdc91'),
}
HUNTERS = {
    'RedFox': ('#bb5725', '#332725', '#e6dbc7'),
    'Wolf': ('#a59277', '#4b423d', '#f4dfbd'),
    'Lynx': ('#bc925c', '#453124', '#e6dbc7'),
    'EuropeanWildcat': ('#a69278', '#433b39', '#e2cdac'),
    'BeechMarten': ('#815637', '#452e26', '#fff6e2'),
    'EuropeanPolecat': ('#967452', '#302120', '#fff2d2'),
    'Raccoon': ('#918575', '#282426', '#fff3da'),
    'EuropeanBadger': ('#88847d', '#241f20', '#fff4e1'),
}
SMALL = {
    'EuropeanHare': ('#a58056', '#493d35', '#eadfc8'),
    'LepusTimidus': ('#b6a998', '#514641', '#edeae2'),
    'RedSquirrel': ('#a74b21', '#743121', '#ffedd0'),
    'EuropeanFatDormouse': ('#918478', '#493c34', '#f3e5cb'),
    'EuropeanWaterVole': ('#885a3c', '#50362a', '#bd926a'),
    'MarmotaMarmota': ('#aa8252', '#56473d', '#e8c487'),
    'Mole': ('#49454b', '#302f37', '#8b8185'),
    'Hedgehog': ('#845f43', '#432d20', '#dcc092'),
}
HEAVY = {
    'EuropeanBison': ('#815333', '#432c22', '#bc8760'),
    'BrownBear': ('#815333', '#4e3425', '#b2855b'),
}
PALETTES = {**DEER, **BOARS, **HUNTERS, **SMALL, **HEAVY}
KEYS = tuple(PALETTES)
INK = '#1d191b'
PINK = '#ae776c'
BONE = '#f4dfbc'
SIDES = (-1, 1)
CATS = ('Lynx', 'EuropeanWildcat')
HARES = ('EuropeanHare', 'LepusTimidus')
PIGLETS = ('Squeaker', 'SqueakerEdge')


def limb(prefix, side, pivot):
    part(prefix + ('L' if side > 0 else 'R'), pivot)


@lru_cache(None)
def rgb(color):
    return bytes.fromhex(color[1:])


def blend(a, b, t):
    if t <= 0:
        return a
    if t >= 1:
        return b
    return '#' + bytes(round(x+(y-x)*t) for x, y in zip(rgb(a), rgb(b))).hex()


def add(a, b, scale=1):
    return tuple(x + y*scale for x, y in zip(a, b))


def unit(a):
    length = sqrt(sum(x*x for x in a))
    return tuple(x/length for x in a)


def cross(a, b):
    x, y, z = a
    i, j, k = b
    return (y*k-z*j, z*i-x*k, x*j-y*i)


def interpolate(path, t):
    """Sample a Catmull-Rom spline through the given landmarks."""
    k = min(floor(t), len(path)-2)
    u = t-k
    p, a, b, q = path[max(0, k-1)], path[k], path[k+1], path[min(len(path)-1, k+2)]
    return tuple(x + 0.5*u*(y-w + u*(2*w-5*x+4*y-z + u*(3*x-3*y+z-w)))
                 for w, x, y, z in zip(p, a, b, q))


def shell(points, colors, sides, uv=None):
    """Cap and stitch a list of equal-sized rings into a closed surface."""
    faces = [tuple(reversed(range(sides))), tuple(range(len(points)-sides, len(points)))]
    for n in range(0, len(points)-sides, sides):
        for i in range(sides):
            a, b = n+i, n+(i+1) % sides
            faces.append((a, b, b+sides, a+sides))
    mesh(points, faces, colors, uv=uv)


def strand(root, flow, normal, length, tint, rng, lift=0.19):
    """A curved guard hair with a narrow, shaded root and a fine trailing tip.

    The first pair of vertices sits below the coat. Roll and deflection vary
    independently so neighbouring hairs break the silhouette at different angles.
    """
    across = unit(cross(normal, flow))
    axis = unit(add(flow, across, rng.uniform(-0.15, 0.15)))
    width = length*rng.uniform(0.025, 0.066)
    edge = add(across, normal, rng.uniform(-0.44, 0.44))
    rise = lift*rng.uniform(0.62, 1.46)
    start = add(root, normal, -length*0.058)
    middle = add(add(root, axis, length*0.47), normal, length*rise*0.8)
    end = add(add(root, axis, length), normal, length*rise)
    shade = blend(tint, INK, rng.uniform(0.015, 0.16))
    tip = blend(tint, BONE if rng.random() < 0.67 else INK, rng.uniform(0.05, 0.23))
    mesh([add(start, edge, -width), add(start, edge, width),
          add(middle, edge, -width*0.65), add(middle, edge, width*0.65), end],
         [(0, 2, 1), (1, 2, 3), (2, 4, 3)], [shade, shade, tint, tint, tip])


def curve(path, color, sides=10, steps=4, hairs=0, mane=False):
    """Sweep a tapering tube along a 3D path of (x,y,z,radius) samples."""
    points, colors = [], []
    count = steps*(len(path)-1)
    samples = [interpolate(path, i/steps) for i in range(count+1)]
    guide = (0, 1, 0)
    rng = Random(32)
    for i, (x, y, z, r) in enumerate(samples):
        center = (x, y, z)
        direction = unit(add(samples[min(i+1, count)][:3], samples[max(0, i-1)][:3], -1))
        if abs(sum(a*b for a, b in zip(guide, direction))) > 0.985:
            guide = (0, 0, 1) if abs(direction[2]) < 0.9 else (1, 0, 0)
        normal = unit(cross(direction, guide))
        guide = cross(normal, direction)
        tint = color(i/count) if callable(color) else color
        for j in range(sides):
            a = tau*j/sides
            radial = add(tuple(cos(a)*v for v in guide), normal, sin(a))
            points.append(add(center, radial, max(0.001, r)))
            shade = blend(tint, INK, max(0, -radial[2])*0.11)
            colors.append(shade)
            if hairs and r > 0.049 and rng.random() < hairs:
                # Necks grow from shoulder to chin, tails from rump to tip.
                flow = tuple(-v if mane else v for v in direction)
                for _ in range(5):
                    angle = a + rng.uniform(-0.52, 0.52)*tau/sides
                    outward = add(tuple(cos(angle)*v for v in guide), normal, sin(angle))
                    base = add(add(center, outward, r), flow, rng.uniform(-0.016, 0.016))
                    length = min(r*0.96, 0.176)*rng.uniform(0.44, 1)
                    strand(base, flow, outward, length, shade, rng, 0.26)
    shell(points, colors, sides)


def coat(key, path):
    """Shape the ribcage, waist and haunches with elliptical cross sections.

    Markings follow the same parametric surface as the loft, including across
    the shoulders and rump. Each section gives x, height, width and depth.
    """
    fur, dark, light = PALETTES[key]
    rng = Random(key)
    sides, steps = 40, 7
    points, colors = [], []
    uv = []
    hairy = key in (*HEAVY, 'WildBoar', 'WildBoarFemale', 'Wolf', 'Raccoon', 'CapraIbex')
    for row in range((len(path)-1)*steps+1):
        x, z, w, h = interpolate(path, row/steps)
        before = interpolate(path, max(0, (row-1)/steps))
        after = interpolate(path, min(len(path)-1, (row+1)/steps))
        dx, dz, dw, dh = add(before, after, -1)
        for j in range(sides):
            uv.append(((x-path[0][0])/(path[-1][0]-path[0][0]), j/sides))
            a = tau*j/sides
            y, up = cos(a), sin(a)
            p = (x, w*y, z+h*up)
            points.append(p)
            under = dark if key in (*BOARS, *HEAVY, 'EuropeanBadger', 'EuropeanPolecat') else light
            tint = blend(fur, under, (-up-0.44)*2.1)
            tint = blend(tint, dark, (up-0.48)*(1.43 if key == 'Wolf' else 0.61))
            # Longer dark guard hairs along the spine, warmer flanks and
            # patches of pale undercoat above the belly.
            mottle = (sin(8*x+3*up)+cos(17*x-7*up)+sin(11*a+4*x))/3
            tint = blend(tint, dark, max(0, mottle)*0.18)
            tint = blend(tint, light, max(0, -mottle)*0.14)
            if key in HARES or key == 'MarmotaMarmota':
                tint = blend(tint, dark, (0.1+up)*rng.uniform(0.07, 0.55))
            if key == 'RedFox':
                tint = blend(tint, '#643b28', (0.18-abs(x-0.44+0.3*up))*1.68)
                tint = blend(tint, '#df8845', max(0, 0.5-abs(up))*0.71)
            if key == 'RedDeer':
                tint = blend(tint, dark, (x-0.25)*1.5)
            if key in PIGLETS:
                wave = cos(13*(up+0.07*sin(6*x)))
                if -0.39 < up < 0.99:
                    tint = blend(dark, light, 0.34+wave*0.92)
            elif key == 'EuropeanWildcat':
                stripe = sin(30*x+1.9*sin(5*up))
                tint = blend(tint, dark, (stripe-0.47)*2.3 if up > -0.39 else 0)
                tint = blend(tint, dark, (up-0.953)*38)
            elif key == 'EuropeanPolecat':
                tint = blend(tint, dark, (abs(x)-0.23)*1.8)
            elif key == 'Hedgehog':
                tint = blend(tint, dark, (up+0.31)*2)
            if key == 'FallowDeer':
                tint = blend(tint, light, 1.2-abs(up+0.319)*9)
            colors.append(blend(tint, BONE if rng.random() < 0.55 else INK, rng.random()*0.12))
            if row < 2 or row > (len(path)-1)*steps-2 or up < -0.89:
                continue
            if key == 'Hedgehog' and up > -0.34:
                if (row + j) % 3 == 1:
                    continue
                root = (x, y*(w-0.019), z+(h-0.019)*up)
                angle = a+rng.uniform(-0.1, 0.1)
                length = rng.uniform(0.121, 0.209)
                tip = add(root, (-0.53+rng.uniform(-0.26, 0.2), cos(angle), sin(angle)), length)
                mid = add(root, add(tip, root, -1), 0.68)
                rod(root, mid, 0.031, 0.018, rng.choice([dark, fur, '#645140']), 4)
                rod(mid, tip, 0.018, 0, rng.choice([light, BONE, '#b49a76']), 4)
            elif key != 'Hedgehog':
                # The longitudinal tangent follows the changing height and
                # width of the animal. On the flanks the grain also falls down.
                tangent = unit((dx, y*dw, dz+up*dh))
                down = unit((0, w*up, -h*y))
                normal = unit(cross(down, tangent))
                drop = 1.6 if key == 'EuropeanBison' and x > 0.12 else 0.54
                flow = add(tangent, down, y*drop)
                for _ in range(3):
                    base = add(add(p, down, w*rng.uniform(-0.077, 0.077)),
                               tangent, rng.uniform(-0.018, 0.018))
                    length = rng.uniform(0.052, 0.121) * (1.27 if hairy else 0.8)
                    color = blend(tint, rng.choice([dark, light]),
                                  rng.random()*(0.56 if key in HARES else 0.25))
                    strand(base, flow, normal, length, color, rng)
    shell(points, colors, sides, uv)
    if key in ('FallowDeer', 'Lynx'):
        for side in SIDES:
            for row in range(4):
                for i in range(8):
                    x, z, w, h = interpolate(path, 1.55+i*0.367+rng.uniform(-0.11, 0.11))
                    angle = -0.23+row*0.41+rng.uniform(-0.1, 0.1)
                    r = rng.uniform(0.019, 0.043)
                    ball((x, side*w*cos(angle), z+h*sin(angle)), (1.29*r, 0.012, r),
                         light if key == 'FallowDeer' else dark, (angle*side, 0, 0))



def paw(center, r, fur, claws=False, toes=4):
    x, y, z = center
    ball(center, (1.11*r, 0.78*r, 0.54*r), fur, detail=2)
    for i in range(toes):
        k = (i - (toes-1)/2)/toes
        toe = (x+r*(0.91-k*k*0.88), y+r*k*1.53, z-r*0.157)
        ball(toe, (0.51*r, 0.94*r/toes, r*0.383), fur)
        if claws:
            end = add(toe, (0.82, 0.24*k, -0.25), r)
            rod(toe, end, 0.11*r, 0, '#ccb59a', 6)


def legs(key, rear, front, height, spacing, r):
    fur, dark, light = PALETTES[key]
    hoof = key in (*DEER, *BOARS, 'EuropeanBison')
    for side in SIDES:
        for x, back in ((rear, True), (front, False)):
            y = side*spacing
            stride = side*height*(0.118 if back else -0.118)
            hip = (x, y, height)
            limb('legB' if back else 'legF', side, hip)
            upper = r*(1.57 if back else 1.26)
            knee = x+stride*0.35 + (0.121 if back else -0.052)*height
            hock = x+stride - (0.101 if back else -0.01)*height
            foot = x+stride
            lower = dark if key in (*BOARS, *HEAVY, *DEER, 'RedFox', 'BeechMarten',
                                     'EuropeanPolecat', 'EuropeanBadger') else fur
            width = r*(0.39 if hoof else 0.58)
            curve([(*hip, upper), ((x+knee)/2, y, height*0.82, upper*0.934),
                   (knee, y, height*0.64, r*0.881), ((knee+hock)/2, y, height*0.48, width*1.27),
                   (hock, y, height*0.35, width*1.19), ((hock+foot)/2, y, height*0.227, width),
                   (foot, y, r*0.57, width*1.19)], lambda t: blend(fur, lower, (t-0.35)*2.1), 12)
            ball(hip, (upper*1.16, upper, upper*1.42), fur, detail=2)
            if hoof:
                for sign in SIDES:
                    ball((foot+r*0.233, y+sign*r*0.256, r*0.395), (0.729*r, 0.262*r, r*0.4),
                         '#302723', (0, 0.109, sign*0.067))
                    rod((foot-r*0.28, y+sign*r*0.228, r*1.213),
                        (foot-r*0.65, y+sign*r*0.271, r*0.746), r*0.14, 0, '#493831')
            else:
                bare = key in ('Raccoon', 'EuropeanBadger', 'EuropeanPolecat', 'BrownBear')
                paw((foot+r*0.282, y, r*0.54), r, light if key in CATS else lower, bare, 5 if bare else 4)
                if key in CATS:
                    for i in range(3):
                        t = i*0.16
                        px = knee*(1-t)-0.017+hock*t
                        ball((px, y+side*r*(0.82-i*0.04), height*(0.65-t*0.34)),
                             (0.046, 0.012, 0.026), dark)
    part()


class Head:
    """A shared skull with species-specific proportions and surface markings."""
    def __init__(self, key, x, z, scale, length, yaw=-0.31):
        self.x, self.z, self.scale, self.length, self.yaw = x, z, scale, length, yaw
        self.key = key
        self.fur, self.dark, self.light = PALETTES[key]
        self.pivot = self.point((-0.183, 0, -0.085))
        part('head', self.pivot)
        self.skull()
        self.eyes()
        self.nose()
        if key != 'Mole':
            self.ears()

    def point(self, p):
        x, y, z = (v*self.scale for v in p)
        c, s = cos(self.yaw), sin(self.yaw)
        return self.x+x*c-y*s, y*c+x*s, self.z+z

    def spot(self, p, size, color, tilt=0, roll=0, detail=1):
        ball(self.point(p), tuple(v*self.scale for v in size), color, (roll, tilt, self.yaw), detail)

    def sweep(self, path, color, **kwargs):
        curve([(*self.point((x, y, z)), r*self.scale) for x, y, z, r in path], color, **kwargs)

    def spike(self, start, end, r, s, color):
        rod(self.point(start), self.point(end), r*self.scale, s*self.scale, color)

    def skull(self):
        key, fur, dark, light = self.key, self.fur, self.dark, self.light
        wide = key in (*BOARS, *HEAVY)
        end_w = 0.164 if wide else 0.081 if key in ('Mole', 'Hedgehog') else 0.114
        nose = self.length
        path = [(-0.365, -0.041, 0.02, 0.027), (-0.278, 0.005, 0.177, 0.211),
                (-0.121, 0, 0.291, 0.309), (0.063, -0.005, 0.316, 0.324),
                (0.169, -0.014, 0.284, 0.292), (0.237, -0.041, 0.234, 0.218),
                (0.26+(nose-0.26)*0.54, -0.112, end_w*1.26, end_w*1.19),
                (nose, -0.14, end_w, end_w*0.98), (nose+0.047, -0.136, end_w*0.38, end_w*0.53)]
        if key in DEER:
            path[2:6] = [(-0.121, 0, 0.266, 0.293), (0.063, -0.005, 0.27, 0.303),
                         (0.169, -0.015, 0.239, 0.266), (0.237, -0.043, 0.211, 0.221)]
            path[6] = (0.461, -0.088, 0.156, 0.166)
        elif key in ('Wolf', 'RedFox'):
            path[2:6] = [(-0.121, -0.011, 0.299, 0.293), (0.063, -0.015, 0.304, 0.286),
                         (0.169, -0.028, 0.268, 0.259), (0.237, -0.043, 0.209, 0.198)]
        elif key in HARES:
            path[5:7] = [(0.237, -0.036, 0.238, 0.257), (0.382, -0.084, 0.177, 0.196)]
        self.profile = path
        self.eye_center = 4.06 if key in (*DEER, *HARES) else 4.68 if key in (*CATS, 'Wolf', 'RedFox') else 4.31
        eye_x = interpolate(path, self.eye_center)[0]
        rng = Random(key)
        points, colors = [], []
        for row in range(33):
            x, z, w, h = interpolate(path, row/4)
            for i in range(32):
                angle = tau*i/32
                y, up = cos(angle), sin(angle)
                color = blend(fur, light, (-up-0.37)*2.31)
                if key in ('EuropeanBadger', 'RupicapraRupicapra', 'EuropeanPolecat', 'Raccoon'):
                    color = light if key != 'EuropeanPolecat' else dark
                    if key in ('Raccoon', 'EuropeanPolecat'):
                        color = blend(color, light, (-up+0.75)*3.9)
                        color = blend(color, fur, (up-0.58)*5)
                        band = abs(up-0.184+0.061*sin(13*x))-0.336
                        color = blend(color, dark, min(-band*17, (0.335-x)*18))
                    else:
                        color = blend(light, dark, (0.26-abs(up-0.51+1.186*x))*11)
                if key == 'MarmotaMarmota':
                    color = blend(color, '#51463e', (up+0.28)*0.92)
                if key == 'Hedgehog':
                    color = blend(light, dark, x*0.94)
                if key == 'EuropeanBison':
                    color = dark
                if key == 'BrownBear':
                    color = blend(fur, light, (x-0.18)*3.7)
                if key in CATS and up > 0.397:
                    color = blend(color, dark, (cos(y*18+sin(x*13))-0.59)*2.85)
                if key == 'Wolf':
                    color = blend(color, dark, (up-0.32)*0.941)
                if key in BOARS:
                    color = blend(fur, dark, x*0.78)
                elevation = z+up*h
                distance = ((x-eye_x)/0.114)**2 + ((elevation-0.059)/0.082)**2
                if key in (*DEER, *HARES, *CATS, 'Wolf', 'RedFox'):
                    if key == 'RedFox':
                        color = blend(color, light, (-0.02-elevation+0.064*cos(7*x))*12)
                        color = blend(color, dark, max(0, (0.07-abs(elevation-0.05+0.75*(x-eye_x)))*12)
                                      * min(1,max(0, (x-0.18)*11)))
                    if key in HARES:
                        color = blend(color, dark, rng.random()*max(0, up)*0.39)
                    if key == 'RedDeer':
                        color = blend(color, dark, 0.25+up*0.19)
                        color = blend(color, light, (x-0.32)*1.1)
                    color = blend(color, light, max(0, 1.42-distance)* (0.76 if key in HARES else 0.35))
                    color = blend(color, dark, max(0, 0.47-distance)*1.98)
                color = blend(color, BONE if rng.random() > 0.5 else INK, rng.random()*0.071)
                p = (x, y*w, elevation)
                if 3 <= row <= 19 and distance > 1.15 and up > -0.81:
                    # Fine facial hairs sweep from muzzle toward ears and down
                    # the ruff, leaving the eyelids free to catch the light.
                    for _ in range(2):
                        flow = (-1, y*0.32, up*0.19-0.28)
                        length = rng.uniform(0.032, 0.072)
                        if key in (*CATS, 'Wolf', 'RedFox') and -0.73 < up < 0.41:
                            length *= 2.15 if key == 'Lynx' else 1.69
                            flow = (-1, y*0.51, up*0.18-0.62)
                        root = add(p, (0, -up, y), rng.uniform(-0.023, 0.023))
                        strand(self.point(root), add(self.point(flow), self.point((0,0,0)), -1),
                               unit(add(self.point((0,y,up)), self.point((0,0,0)), -1)),
                               length*self.scale, color, rng, 0.16)
                points.append(self.point(p))
                colors.append(color)
        shell(points, colors, 32)

    def eyes(self):
        key = self.key
        feline = key in (*CATS, 'RedFox')
        rounded = key in (*HARES, 'EuropeanFatDormouse', 'RedSquirrel', 'EuropeanWaterVole')
        iris = '#aa813d' if key in (*CATS, 'Wolf') else '#92582b' if key == 'RedFox' else '#66432b'
        width = 0.021 if key == 'Mole' else 0.056 if rounded or feline else 0.052
        height = width*(0.85 if rounded else 0.62)
        for side in SIDES:
            # Trace the eyelid over the actual skull cross sections. The rim
            # sits flush against the face, with a slight dome over the iris.
            def socket(u, v, r):
                x, z, w, h = interpolate(self.profile, self.eye_center+u*width/0.075)
                level = 0.059+v*height-u*(0.003 if rounded else 0.011)
                depth = w*sqrt(max(0.001, 1-((level-z)/h)**2))
                return (x, side*(depth+0.004+width*0.23*(1-r*r)), level)

            points, colors = [self.point(socket(0, 0, 0))], ['#110f0e']
            faces = []
            count = 28
            for ring, r in enumerate((0.23, 0.38, 0.51, 0.62, 0.71, 0.82, 0.91, 1.0)):
                for j in range(count):
                    a = tau*j/count
                    u, v = cos(a)*r, sin(a)*r*(1-abs(cos(a))*(0.12 if rounded else 0.39))
                    pupil = (u*(2.27 if feline else 1.03))**2+(0.81*v)**2
                    color = blend('#110f0e', iris, (pupil-(0.19 if feline else 0.291))*17)
                    color = blend(color, '#201915', (r-0.68)*6)
                    color = blend(color, INK, v*0.77)
                    if ring == 7:
                        color = blend(self.dark, '#352925', 0.64)
                    points.append(self.point(socket(u, v, r)))
                    colors.append(color)
                    k, m = ring*count+j+1, ring*count+(j+1)%count+1
                    face = (0,k,m) if not ring else (k-count,k,m,m-count)
                    faces.append(face if side < 0 else tuple(reversed(face)))
            mesh(points, faces, colors)
            self.spot(socket(-0.15, 0.31, 0.35), (width*0.079,)*3, '#e7decf')

    def nose(self):
        key, length = self.key, self.length
        pig = key in BOARS
        pink = key in (*CATS, *PIGLETS, 'EuropeanFatDormouse', 'Mole')
        radius = 0.161 if pig else 0.125 if key in HEAVY else 0.095 if key in DEER else 0.057 if key in HARES else 0.068
        color = PINK if pink else '#2d2523'
        self.spot((length+0.028, 0, -0.114), (0.051, radius, radius*(0.81 if pig else 0.66)), color, detail=2)
        for side in SIDES:
            self.spot((length+0.071, side*radius*0.42, -0.114),
                      (0.011, radius*0.244, radius*0.238), '#130f0d')
            if not pig:
                lip = self.light if key not in HEAVY else self.fur
                self.spot((length-0.058, side*0.066, -0.183), (0.099, 0.063, 0.057), lip, 0.151)
                if key not in DEER:
                    for j in range(4):
                        start = (length-0.084+j*0.018, side*0.131, -0.176+j*0.008)
                        mid = (length-0.09, side*0.263, -0.206+j*0.018)
                        end = (length-0.17+j*0.042, side*(0.366+j*0.029), -0.271+j*0.042)
                        self.sweep([(*start, 0.0026), (*mid, 0.0016), (*end, 0.0006)], '#c9b89d',
                                   sides=4, steps=2)
        if not pig:
            self.spot((length-0.079, 0, -0.237), (0.117, 0.097, 0.023), INK, 0.12)
            self.spot((length-0.108, 0, -0.251), (0.123, 0.099, 0.049), self.light, 0.12)

    def ears(self):
        """Sculpt cupped pinnae with a rolled rim and darker outer backs."""
        key = self.key
        for side in SIDES:
            base = (-0.091, side*0.183, 0.203)
            limb('ear', side, self.point(base))
            if key in HARES:
                height, spread, back, width = (0.966 if key == 'EuropeanHare' else 0.716), 0.141, 0.233+side*0.148, 0.124
            elif key in DEER:
                height, spread, back, width = 0.273+side*0.019, 0.398, 0.144+side*0.041, 0.117
            elif key in BOARS:
                # A piglet's open ear is thinner and more upright. The
                # adults carry a heavier ear swept out over the nape.
                height, spread, back, width = ((.277, .188, .051+side*.048, .158)
                                                if key in PIGLETS else (.218, .259, .16+side*.062, .167))
            elif key in (*CATS, 'RedFox', 'Wolf', 'RedSquirrel'):
                height, spread, back, width = 0.362, 0.152, 0.104+side*0.029, 0.146
            else:
                height, spread, back, width = 0.212, 0.139, 0.047, 0.128
                if key in ('Hedgehog', 'EuropeanWaterVole', 'MarmotaMarmota'):
                    height *= 0.68
                    width *= 0.73
                elif key in ('Raccoon', 'EuropeanFatDormouse', 'BeechMarten'):
                    height, spread, width = .237, .172, .151
                elif key == 'BrownBear':
                    height, spread, width = .19, .119, .144
            pointed = key in (*CATS, *BOARS, *DEER, 'RedFox', 'Wolf', 'RedSquirrel')
            tint = self.dark if key in ('RedFox', 'Raccoon', *CATS, 'EuropeanBadger') else self.fur
            inner = blend(PINK, self.light, 0.45) if key not in (*BOARS, *HEAVY) else self.dark
            if key in PIGLETS:
                inner = '#f3a371'
            norm = sqrt(height*height+spread*spread)
            pts, colors = [], []
            for row in range(11):
                u = row/10
                w = width*(sin(pi*(0.209+0.789*u))**0.574)*(1-0.723*u if pointed else 1)
                for i in range(16):
                    angle = tau*i/16
                    q = sin(angle)
                    x = -back*u + w*(0.379*cos(angle)+0.664*q*q)
                    y = spread*u + q*w*height/norm
                    z = height*u - q*w*spread/norm
                    pts.append(self.point(add(base, (x, side*y, z))))
                    outer = self.dark if key in HARES and u > 0.827 else tint
                    lining = blend(self.dark, inner, 0.23+0.6*u)
                    lining = blend(lining, self.light, max(0, abs(q)-0.46)*1.6)
                    rim = min((cos(angle)-0.26)*4, u*7, (0.92-u)*11)
                    colors.append(blend(outer, lining, rim))
            shell(pts, colors, 16)
            if key in ('Lynx', 'RedSquirrel'):
                for i in range(9):
                    a = add(base, (-back, spread*side, height), 0.814)
                    b = add(base, (-back-0.106+i*0.012, side*(spread+0.029), height+0.168+0.028*cos(i)))
                    self.spike(a, b, 0.016, 0, INK if key == 'Lynx' else self.dark)
        part('head', self.pivot)


def antlers(head):
    for side in SIDES:
        def branch(points, color=None):
            if color is None:
                end = 0.93 if points[-1][-1] < 0.01 else 0.17
                color = lambda t: blend('#614632', '#d1ba93', end*t**2.6)
            head.sweep([(x, side*y, z, r) for x, y, z, r in points], color, sides=9, steps=4)

        key = head.key
        base = (-0.039, 0.131, 0.235, 0.079)
        if key == 'CapraIbex':
            path = []
            for j in range(29):
                t = j/28
                a = t*2.11
                r = (0.169 if j % 2 else 0.139)*(1-t**1.65)+0.003
                path.append((-0.039-1.16*(1-cos(a)), 0.131+0.538*t, 0.235+1.369*sin(a), r))
            branch(path, lambda t: blend('#716054', '#2c2726', t))
        elif key == 'RupicapraRupicapra':
            branch([base, (-0.067, 0.198, 0.67, 0.047), (-0.113, 0.229, 1.03, 0.034),
                    (-0.213, 0.247, 1.12, 0.027), (-0.327, 0.258, 0.966, 0.002)], INK)
        elif key == 'RoeDeer':
            branch([base, (-0.101, 0.211, 0.512, 0.063), (-0.127, 0.306, 0.871, 0.054),
                    (-0.193, 0.339, 1.211, 0.002)])
            branch([(-0.112, 0.246, 0.67, 0.037), (0.064, 0.279, 0.789, 0.002)])
            branch([(-0.127, 0.306, 0.871, 0.039), (-0.389, 0.373, 1.041, 0.002)])
        elif key == 'FallowDeer':
            branch([base, (-0.083, 0.241, 0.453, 0.061), (-0.341, 0.502, 0.734, 0.069),
                    (-0.573, 0.681, 1.191, 0.08)], '#9b7957')
            branch([(-0.083, 0.241, 0.453, 0.054), (0.123, 0.318, 0.495, 0.031),
                    (0.207, 0.32, 0.609, 0.002)], '#9b7957')
            head.spot((-0.661, 0.696*side, 1.221), (0.317, 0.071, 0.582),
                      '#c1a47e', -0.374, -0.329*side, 2)
            for i in range(5):
                x = -0.49-i*0.137
                branch([(x, 0.77, 1.49, 0.081), (x-0.069, 0.831, 1.681, 0.048),
                        (x+0.018-i*0.059, 0.891, 1.846+0.083*sin(i), 0.003)], '#c1a47e')
        else:
            branch([base, (-0.173, 0.238, 0.527, 0.074), (-0.596, 0.517, 0.779, 0.066),
                    (-1.026, 0.644, 1.038, 0.051), (-1.526, 0.628, 1.119, 0.037),
                    (-1.79, 0.63, 1.316, 0.002)])
            for x, y, z, reach, lift in [(-0.121, 0.203, 0.451, 0.341, 0.359),
                                        (-0.386, 0.386, 0.653, 0.13, 0.526),
                                        (-0.751, 0.573, 0.872, 0.125, 0.612),
                                        (-1.026, 0.644, 1.038, 0.032, 0.55),
                                        (-1.413, 0.628, 1.107, -0.067, 0.44)]:
                branch([(x, y, z, 0.049), (x+reach*0.31-0.04, y+0.055, z+lift*0.49, 0.039),
                        (x+reach, y+0.056, z+lift, 0.002)])


def beard(head, length):
    rng = Random(head.key)
    for _ in range(142):
        x, y = rng.uniform(0.18, 0.335), rng.uniform(-0.128, 0.128)
        head.spike((x, y, -0.205), (x-0.079, y*1.26, -0.223-length*rng.uniform(0.55, 1.07)),
                   0.017, 0, blend(head.dark, head.fur, rng.random()*0.543))


def tail(path, color, hairs=0.0):
    part('tail', path[0][:3])
    curve(path, color, sides=14, steps=6, hairs=hairs)
    part()


def cervid(key):
    fur, dark, cream = DEER[key]
    goat = key in ('CapraIbex', 'RupicapraRupicapra')
    z = 1.063 if goat else 1.257
    coat(key, [(-1.04, z+0.069, 0.025, 0.082), (-0.962, z, 0.207, 0.286),
               (-0.687, z, 0.381, 0.439), (-0.287, z+0.038, 0.341, 0.367),
               (0.14, z-0.019, 0.362, 0.422), (0.517, z, 0.353, 0.467),
               (0.746, z+0.007, 0.255, 0.36), (0.838, z+0.039, 0.052, 0.137)])
    legs(key, -0.687, 0.544, z*0.897, 0.193, 0.137 if goat else 0.116)
    ball((-0.968, 0, z+0.108), (0.104, 0.199, 0.24), cream, detail=2)
    tail([(-0.932, 0, z+0.28, 0.071), (-1.081, 0, z+0.195, 0.078),
          (-1.106, 0, z+(0.114 if key == 'RoeDeer' else -0.062), 0.019)], dark, 0.36)
    rise = 0.473 if key == 'CapraIbex' else 0.713 if goat else 0.85
    neck = dark if key in ('RedDeer', 'RupicapraRupicapra') else fur
    stag = key == 'RedDeer'
    curve([(0.45, 0, z, 0.366), (0.641, 0, z+rise*0.33, 0.344 if stag else 0.308),
           (0.821, 0, z+rise*0.77, 0.245 if stag else 0.207), (0.935, 0, z+rise, 0.164)],
          lambda t: blend(fur, neck, t*2.13), 17, 9, 0.91 if key in ('RedDeer', 'CapraIbex') else 0.12, mane=True)
    if key != 'RedDeer':
        curve([(0.777, 0, z+0.042, 0.097), (0.903, 0, z+rise*0.491, 0.067),
               (1.042, 0, z+rise-0.039, 0.087)], cream, 9, 6)
    head = Head(key, 1.043, z+rise, 0.764, 0.667 if stag else 0.628, -0.535 if key == 'RoeDeer' else -0.226)
    if key == 'CapraIbex':
        beard(head, 0.33)
    antlers(head)


def boar(key):
    fur, dark, light = BOARS[key]
    small = key in PIGLETS
    height = 0.827 if small else 0.918
    depth = 0.363 if small else 0.491
    coat(key, [(-1.011, height, 0.043, 0.084), (-0.93, height, depth*0.53, depth*0.791),
               (-0.621, height, depth*0.928, depth), (-0.166, height, depth*0.94, depth),
               (0.229, height, depth, depth*1.093), (0.563, height+0.018, depth*0.962, depth*1.172),
               (0.778, height, depth*0.81, depth*0.932), (0.92, height, 0.134, 0.153)])
    legs(key, -0.616, 0.535, height*0.79, depth*0.49, 0.115 if small else 0.146)
    tail([(-0.922, 0, height+0.16, 0.039), (-1.153, 0.058, height, 0.023),
          (-1.16, 0.061, height-0.25, 0.015), (-1.211, 0.042, height-0.345, 0.032)], dark)
    if not small:
        for i in range(228):
            x = 0.622-i*0.00475
            rod((x, 0, height+0.449), (x-0.217, 0.038*sin(i), height+0.662-i*0.00062+0.023*sin(i*1.37)),
                0.011, 0, blend(dark, fur, 0.56+0.343*cos(i)))
    head = Head(key, 0.974, height-(0 if small else 0.115), 1.097 if small else 1.332,
                0.57 if small else 0.719, -0.237 if key != 'SqueakerEdge' else -0.409)
    if key == 'WildBoar':
        for side in SIDES:
            head.sweep([(0.347, side*0.143, -0.239, 0.057), (0.474, side*0.213, -0.187, 0.046),
                        (0.525, side*0.243, -0.063, 0.022), (0.49, side*0.262, 0.038, 0.002)], BONE)


def hunter(key):
    fur, dark, light = HUNTERS[key]
    long = key in ('BeechMarten', 'EuropeanPolecat')
    standing = key in (*CATS, 'RedFox', 'Wolf')
    z = 0.977 if standing else 0.479 if long else 0.586
    d = 0.379 if key in ('EuropeanBadger', 'Raccoon', 'Wolf') else 0.221 if long else 0.297
    coat(key, [(-0.989, z, 0.021, 0.099), (-0.888, z, d*0.671, d*0.86),
               (-0.661, z, d, d*1.132), (-0.299, z+0.038, d*0.912, d*0.964),
               (0.112, z, d, d*1.12), (0.483, z, d, d*1.293),
               (0.696, z+0.019, d*0.766, d*0.991), (0.835, z, 0.046, 0.101)])
    legs(key, -0.641, 0.522, z*0.916, d*0.519, d*(0.419 if standing else 0.389))
    rise = 0.356 if standing else 0.163 if long else 0.079
    curve([(0.42, 0, z, d), (0.71, 0, z+rise*0.65, d*0.932), (0.96, 0, z+rise, d*0.73)],
          fur, 16, 9, 0.83 if key in ('Wolf', 'RedFox', 'Lynx') else 0.18, mane=True)
    if key != 'EuropeanBadger':
        ball((0.736, 0, z+rise*0.136), (0.141, d*0.68, d*1.036), light, (0, 0.369, 0), 2)
    head = Head(key, 1.023, z+rise, 0.942 if standing else 0.839,
                0.623 if key in ('Wolf', 'RedFox', 'EuropeanBadger') else 0.373 if key in CATS else 0.479,
                -0.597 if key in ('Lynx', 'EuropeanPolecat', 'Raccoon') else -0.337)
    if key == 'RedFox':
        tail([(-0.821, 0, z+0.107, 0.105), (-1.206, 0.055, 0.723, 0.187),
              (-1.583, 0.066, 0.503, 0.243), (-1.964, 0, 0.491, 0.202), (-2.492, -0.171, 0.748, 0.01)],
             lambda t: blend(blend(fur, '#71442d', t*0.91), light, (t-0.706)*10), 0.986)
    elif key == 'Wolf':
        tail([(-0.807, 0, z+0.121, 0.134), (-1.201, 0.042, 0.76, 0.216),
              (-1.462, 0.104, 0.418, 0.163), (-1.868, 0.061, 0.254, 0.018)],
             lambda t: blend(fur, dark, t*t), 0.762)
    elif key in ('Lynx', 'EuropeanBadger'):
        tail([(-0.827, 0, z+0.119, 0.117), (-1.107, 0.013, z+0.045, 0.109),
              (-1.201, 0.054, z-0.121, 0.048)], lambda t: blend(fur, dark, (t-0.578)*7), 0.512)
    elif key in ('Raccoon', 'EuropeanWildcat'):
        r = 0.177 if key == 'Raccoon' else 0.117
        tail([(-0.837, 0, z+0.119, r*0.761), (-1.16, 0.07, z-0.056, r),
              (-1.417, 0.091, z-0.243, r), (-1.772, -0.031, z-0.297, r*0.97),
              (-2.023, -0.121, z-0.156, r*0.891), (-2.08, -0.137, z-0.093, 0.021)],
             lambda t: dark if t > 0.844 or cos(9*pi*t) < 0 else fur, 0.39)
    else:
        tail([(-0.838, 0, z+0.084, 0.089), (-1.31, 0.091, 0.341, 0.128),
              (-1.681, 0.141, 0.216, 0.111), (-2.011, 0.171, 0.264, 0.027)],
             lambda t: blend(fur, dark, t*1.24), 0.572)


def heavy(key):
    bison = key == 'EuropeanBison'
    fur, dark, light = HEAVY[key]
    coat(key, [(-1.173, 0.932, 0.06, 0.123), (-1.046, 0.953, 0.343, 0.462),
               (-0.711, 0.968, 0.496, 0.552), (-0.292, 0.94, 0.517, 0.55),
               (0.159, 1.031, 0.583, 0.67), (0.543, 1.134, 0.608, 0.828 if bison else 0.72),
               (0.848, 1.187, 0.479, 0.588), (1.043, 1.128, 0.158, 0.244)])
    legs(key, -0.703, 0.588, 0.831, 0.32, 0.186 if bison else 0.241)
    if bison:
        tail([(-1.023, 0, 1.203, 0.051), (-1.271, 0, 0.981, 0.037),
              (-1.331, 0.016, 0.536, 0.031), (-1.419, 0.034, 0.354, 0.081)], dark, 0.84)
        # The longer shoulder coat drapes down the sides of the forelegs.
        rng = Random(key)
        for side in SIDES:
            for _ in range(460):
                x = rng.uniform(0.24, 0.88)
                a = rng.uniform(-0.76, 0.93)
                p = (x, side*(0.595-1.1*(x-0.49)**2)*cos(a), 1.12+0.69*sin(a))
                strand(p, (-0.29, side*sin(a), -cos(a)), (0, side*cos(a), sin(a)),
                       rng.uniform(0.13, 0.297), blend(dark, fur, rng.random()*0.72), rng, 0.28)
        head = Head(key, 1.237, 1.059, 1.32, 0.521)
        beard(head, 0.418)
        for side in SIDES:
            head.sweep([(-0.041, side*0.21, 0.103, 0.102), (-0.022, side*0.379, 0.136, 0.081),
                        (0.019, side*0.507, 0.248, 0.048), (0.109, side*0.519, 0.514, 0.003)],
                       lambda t: blend('#a09789', INK, t*t), sides=13)
    else:
        tail([(-1.09, 0, 1.183, 0.084), (-1.19, 0, 1.146, 0.078), (-1.216, 0, 1.068, 0.022)], fur, 0.391)
        curve([(0.691, 0, 1.239, 0.44), (0.99, 0, 1.191, 0.377), (1.246, 0, 1.112, 0.307)],
              fur, 18, 10, 0.742, mane=True)
        Head(key, 1.247, 1.119, 1.161, 0.594)


def sitting(key):
    fur, dark, light = SMALL[key]
    squirrel = key == 'RedSquirrel'
    # The crouched hares carry most of their weight on flexed rear legs.
    z = 1.166 if squirrel else 1.026
    x = 0.29 if squirrel else 0.543
    coat(key, [(-0.863, 0.524, 0.076, 0.102), (-0.754, 0.521, 0.251, 0.339),
               (-0.501, 0.553, 0.397, 0.452), (-0.182, 0.59, 0.379, 0.416),
               (0.093, 0.693, 0.327, 0.391), (x+0.016, z-0.26, 0.237, 0.279),
               (x+0.13, z-0.129, 0.082, 0.128)])
    curve([(x-0.173, 0, z-0.35, 0.278), (x-0.108, 0, z-0.165, 0.227),
           (x, 0, z-0.014, 0.159)], fur, 16, 7, 0.62, mane=True)
    for side in SIDES:
        y = side*0.255
        hip = (-0.483, y, 0.541)
        limb('legB', side, hip)
        # The haunch moves independently of the ribcage. Carry the flecked
        # coat across its exposed side, following the curve down to the heel.
        ball((-0.401, y, 0.41), (0.377, 0.164, 0.339), fur, detail=2)
        rng = Random(key+str(side))
        for _ in range(1230):
            a = rng.uniform(0, tau)
            out = rng.uniform(0.05, 1)
            radius = sqrt(1-out*out)
            dx, dy, dz = radius*cos(a), side*out, radius*sin(a)
            base = (-0.401+0.377*dx, y+0.164*dy, 0.41+0.339*dz)
            normal = unit((dx/0.377, dy/0.164, dz/0.339))
            axis = (-0.49, 0, -0.87)
            tangent = add(axis, normal, -sum(v*w for v,w in zip(axis, normal)))
            tint = blend(fur, rng.choice([dark, light]), rng.uniform(0.04, 0.46))
            strand(base, tangent, normal, rng.uniform(0.052, 0.104), tint, rng, 0.14)
        curve([(*hip, 0.16), (-0.121, y, 0.354, 0.147), (-0.548, y, 0.11, 0.084)], fur)
        ball((-0.239, y, 0.089), (0.367, 0.092, 0.081), light, detail=2)
        paw((0.052, y, 0.071), 0.129, light)
        shoulder = (x-0.217, y*0.81, z-0.351)
        limb('legF', side, shoulder)
        if squirrel:
            wrist = (x+0.219, y*0.46, 0.727)
            curve([(*shoulder, 0.126), (x-0.171, y, 0.546, 0.098), (*wrist, 0.063)], fur)
            paw(wrist, 0.073, fur, True)
        else:
            wrist = (x+0.023, y*0.813, 0.079)
            curve([(*shoulder, 0.121), (x-0.124, y*0.952, 0.421, 0.094), (*wrist, 0.06)],
                  lambda t: blend(fur, light, t*t))
            paw(wrist, 0.128, blend(fur, light, 0.71))
    if squirrel:
        anchor('contact', (-0.173, 0, 0))
        tail([(-0.562, 0, 0.391, 0.095), (-0.874, 0.01, 0.726, 0.131),
              (-0.954, 0.051, 1.169, 0.178), (-1.132, 0.082, 1.652, 0.228),
              (-1.49, 0.069, 1.776, 0.245), (-1.825, 0.007, 1.477, 0.231),
              (-1.972, -0.106, 1.016, 0.04)], lambda t: blend(dark, fur, sin(pi*t)), 0.976)
    else:
        tail([(-0.71, 0, 0.531, 0.091), (-0.876, 0, 0.47, 0.133),
              (-0.968, 0, 0.377, 0.043)], light, 0.38)
    Head(key, x, z, 0.876 if squirrel else 0.841, 0.411 if squirrel else 0.495)


def small_mammal(key):
    fur, dark, light = SMALL[key]
    mole = key == 'Mole'
    spiny = key == 'Hedgehog'
    marmot = key == 'MarmotaMarmota'
    height = 0.528 if marmot else 0.466 if spiny else 0.378
    d = height*0.873
    coat(key, [(-0.988, height, 0.042, 0.09), (-0.89, height, 0.181, d*0.712),
               (-0.68, height, d, d*0.936), (-0.343, height, d*1.101, d),
               (0.162, height, d*1.041, d*0.98), (0.431, height, d*0.858, d*0.861),
               (0.667, height, d*0.472, d*0.49)])
    if not mole:
        legs(key, -0.633, 0.389, height*0.82, d*0.536, 0.123 if marmot else 0.096)
    else:
        for side in SIDES:
            for x, back in ((-0.591, True), (0.274, False)):
                root = (x, side*0.173, 0.324)
                limb('legB' if back else 'legF', side, root)
                y = side*(0.223 if back else 0.399)
                p = (x+0.035, y, 0.111)
                rod(root, p, 0.131, 0.091, fur)
                ball(p, (0.148, 0.121 if back else 0.172, 0.111), PINK, detail=2)
                for i in range(5):
                    k = i-2
                    end = (x+0.225-0.013*k*k, y+side*k*0.071, 0.059)
                    rod(p, end, 0.041, 0.026, PINK)
                    rod(end, add(end, (0.114, side*k*0.023, -0.054)), 0.024, 0, BONE)
    if spiny:
        tail([(-0.86, 0, 0.332, 0.058), (-1.011, 0, 0.265, 0.016)], fur)
    elif marmot:
        tail([(-0.853, 0, 0.488, 0.078), (-1.19, 0.022, 0.241, 0.103),
              (-1.64, 0.071, 0.137, 0.062)], dark, 0.52)
    elif key == 'EuropeanFatDormouse':
        anchor('contact', (-0.109, 0, 0))
        tail([(-0.879, 0, 0.426, 0.081), (-1.257, 0.054, 0.391, 0.142),
              (-1.606, 0.181, 0.496, 0.108), (-1.993, 0.231, 0.347, 0.021)], dark, 0.731)
    else:
        length = 0.424 if mole else 1.208
        tail([(-0.851, 0, 0.357, 0.057), (-0.912-length*0.33, 0.09, 0.177, 0.042),
              (-0.912-length*0.73, 0.183, 0.102, 0.026), (-0.912-length, 0.164, 0.158, 0.007)], dark)
    z = height+(0.27 if marmot else -0.043 if spiny else 0.038)
    if marmot:
        part()
        curve([(0.289, 0, height, 0.376), (0.421, 0, height+0.169, 0.331),
               (0.637, 0, z, 0.203)], fur, 16, 8, 0.774, mane=True)
    Head(key, 0.647, z, 1.033 if marmot else 0.847, 0.658 if mole or spiny else 0.429)


def build(key):
    part()
    if key in DEER:
        cervid(key)
    elif key in BOARS:
        boar(key)
    elif key in HUNTERS:
        hunter(key)
    elif key in HEAVY:
        heavy(key)
    elif key in (*HARES, 'RedSquirrel'):
        sitting(key)
    elif key in SMALL:
        small_mammal(key)
    else:
        raise KeyError(key)
    part()
