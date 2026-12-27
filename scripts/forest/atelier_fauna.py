"""Gouache variants of the forest wildlife, retaining the game rigs.

The bullfinch has its own study in atelier_bird. Other animals share the
anatomical layouts and attachment points from wildlife, with a different set
of forms, colour planes and brushwork for this edition.
"""
from functools import lru_cache
from importlib.util import module_from_spec
from math import cos, pi, sin, tau
from mathutils import Euler, Vector

import atelier_bird
import atelier_plumage
import shapes
import wildlife


KEYS = tuple(key for key in wildlife.KEYS if key != 'Bullfinch')
SIDES = (-1, 1)
HONEY = '#ffc675'
SHADE = '#2a2135'
IVORY = '#fff2ce'
INK = '#101728'

# Pigments chosen to leave a cool edge to the sunlit colours.
PIGMENTS = {
    '#84b83c': '#83b731', '#413129': '#242132', '#96704a': '#a26a38',
    '#141721': '#141932', '#ffcb14': '#ffbc13', '#506482': '#406986',
    '#fa8125': '#ff7223', '#c1cddd': '#bee1db', '#3f4931': '#535c36',
    '#5e5630': '#777443', '#4a482f': '#465039', '#cbae5f': '#ffcf62',
    '#763037': '#923234', '#a43c1e': '#c0471d', '#29233e': '#28214b',
    '#6eac36': '#69ac41',
    '#8a3625': '#ab4427', '#d78c78': '#db7958',
    '#201d29': '#191628', '#141422': '#10121d', '#fffaf1': '#fff5dd',
}


@lru_cache(None)
def blend(first, second, amount):
    def channel(i):
        a = int(first[i:i+2], 16)
        b = int(second[i:i+2], 16)
        return round(a+(b-a)*amount)
    return '#' + ''.join(f'{channel(i):02x}' for i in (1, 3, 5))


def light(pigment, amount):
    if amount < 0:
        return blend(pigment, SHADE, round(min(.43, -amount), 2))
    return blend(pigment, HONEY, round(min(.48, amount), 2))


def dab(points, color, strength=.16):
    """A tapered paint stroke, with a thin lit edge and a shaded tail."""
    shapes.mesh(points, [(5, j, (j+1)%5) for j in range(5)],
                [light(color, k*strength) for k in (.94, .63, -.36, -.74, -.48, .18)])


def rounded(center, radii, color, rotation=(0, 0, 0), detail=1):
    """Sculpt the broad volumes from offset rings instead of sphere stacks."""
    col = PIGMENTS.get(color, color)
    if detail < 2 or max(radii) < .114:
        shapes.ball(center, radii, col, rotation)
        return
    o, frame = Vector(center), Euler(rotation).to_matrix()
    x, y, z = radii

    def ring(level, u, v):
        h, w = level
        local = Vector((u*x*w, v*y*w, z*h))
        influence = h*.65-u*w*.29
        wash = .25 if influence > .66 else .093 if influence > .22 else -.038 if influence > -.17 else -.255
        return o + frame @ local, light(col, wash)

    atelier_bird.shell([(-.997, .064), (-.809, .578), (-.462, .894), (-.112, .991),
                        (.244, .981), (.592, .819), (.863, .517), (.993, .11)], 15, ring)


def plumage(center, radii, rotation, color, rows=12, density=34, sector=None, pattern=None):
    """Follow the curve of the shoulders and throat with groups of long strokes."""
    o, frame = Vector(center), Euler(rotation).to_matrix()
    x, y, z = radii

    def on_skin(a, b, lift):
        return o + frame @ Vector(((x+lift)*cos(a)*cos(b), (y+lift)*sin(a)*cos(b), (z+lift)*sin(b)))

    count = max(6, density//4)
    for j in range(rows//4):
        for i in range(count):
            a = tau*(i+.39*j)/count
            if sector is not None and cos(a-sector) < 0:
                continue
            phase = a*2.73+j*1.93
            b = 1.06-j*.49+.196*cos(phase)
            sweep = .334*sin(a)+.083*cos(phase)
            length = .416+.103*sin(phase)
            pts = [on_skin(a+t*sweep+w, b-t*length, h*min(radii))
                   for t, w, h in ((-.44, 0, -.033), (-.071, -.185, .042), (.546, -.079, .039),
                                   (1, .014, .028), (.146, .124, .017), (.233, 0, .072))]
            value = .113*sin(phase)
            if pattern in ('barn', 'mottle'):
                value += .197*sin(phase*3.41)
            paint = light(color, value)
            if pattern == 'barn' and i%3 == 0:
                paint = '#777c85'
            dab(pts, paint)
            if pattern == 'spotted':
                shapes.ball(pts[5], (.013, .011, .011), '#623d25', detail=0)
            elif pattern == 'streaked':
                # Fork the tawny owl's dark quill into short side bars.
                for t, w, col in ((.77, .118, '#7c482d'), (.55, -.138, '#784127'),
                                  (1, .014, '#503029')):
                    tip = on_skin(a+t*sweep+w, b-t*length, .014)
                    atelier_plumage.feather(pts[5], tip, .013, (1, 0, 0), col)


def vane(start, end, width, normal, color, thickness=.25, quill=False):
    # A continuous ridge in place of individual barbs and filament shafts.
    depth = min(thickness, .22)
    if color == '#6eac36':
        # The cricket's broad hindwing is tucked against its abdomen.
        depth = .47
    atelier_bird.plume(start, end, width, width*depth, color, normal)


def folded_wing(key, s):
    back, _, wing, _, stripe, _ = PALETTE[key]
    wildlife.limb('wing', s, (.147, s*.255, .79))
    normal = (0, s, .18)
    for i in range(6):
        col = '#006679' if key == 'EurasianMagpie' and i < 3 else wing
        atelier_bird.plume((.14, s*.274, .823-i*.032),
                           (-.798+i*.06, s*(.142+i*.034), .378+i*.015),
                           .075, .027, light(col, -.22+i*.042), normal)

    def shoulder(row, u, v):
        z, back_x, front_x, inside, outer, tone = row
        x = (back_x+front_x+u*(front_x-back_x))*.5
        y = (inside+outer+v*(outer-inside))*.5
        return (x, s*y, z), light(tone, -.12*u)

    top = wing if key == wildlife.GROUSE else back
    atelier_bird.shell([
        (.433, -.547, -.415, .148, .252, wing),
        (.512, -.58, -.113, .173, .352, wing),
        (.595, -.505, .086, .198, .403, wing),
        (.69, -.414, .211, .226, .42, light(wing, -.115)),
        (.763, -.294, .264, .212, .399, top),
        (.863, -.169, .237, .144, .347, top),
        (.93, -.048, .132, .144, .241, light(top, .193)),
    ], 15, shoulder)

    if key in ('Chaffinch', 'EurasianMagpie', 'EurasianJay'):
        # Lay a broken wing bar across the shoulder, with the jay’s blue
        # panel and the chaffinch’s second, narrower bar on its upper edge.
        band = [(-.41, .36, .694), (-.32, .405, .714), (-.188, .429, .675),
                (-.04, .421, .639), (-.161, .413, .608), (-.199, .406, .596),
                (-.244, .4, .618), (-.284, .398, .619), (-.344, .388, .654),
                (-.26, .431, .661)]
        shapes.mesh([(x, s*y, z) for x, y, z in band], [(9, i, (i+1)%9) for i in range(9)],
                    [light(stripe, .07-.17*sin(i*2.41)) for i in range(10)])
        if key == 'Chaffinch':
            vane((.163, s*.318, .843), (-.149, s*.429, .716), .039, normal, IVORY)
        if key == 'EurasianJay':
            for j in range(5):
                x = -.313+j*.048
                vane((x, .427*s, .708-.012*j), (x-.021, .424*s, .634-.013*j), .009, normal, INK)
    # Stagger the tips below the coverts to break up the rounded wing mass.
    for j in range(5):
        tone = stripe if key == 'EurasianMagpie' and j >= 2 else wing
        if key == 'CommonNightingale':
            tone = '#c6642e'
        if key == 'Goshawk':
            tone = '#627483'
        atelier_plumage.feather((-.213+j*.086, s*(.419-.009*j), .614+.017*j),
                                 (-.557+j*.08, s*(.262+.027*j), .477+.023*j),
                                 .043, normal, light(tone, .064*sin(2*j)), .31*s)
    if key == wildlife.GROUSE:
        for j in range(3):
            vane((.218, s*.328, .841-.023*j), (.084, s*.416, .759-.017*j),
                 .032, normal, IVORY)
    for j in range(5):
        a = (.127+j*.023, s*(.195+j*.028), .912-j*.033)
        b = (-.349+j*.071, s*(.32+j*.022), .727+j*.004)
        vane(a, b, .068-.006*j, normal, light(top, .291-.093*j))


PALETTE = {
    **wildlife.BIRDS,
    'Chaffinch': ('#ab6134', '#ec7750', '#282530', '#547ca3', IVORY, '#d3a366'),
    'EurasianJay': ('#be7546', '#f3b978', '#202438', '#deb689', '#10abe5', INK),
    'Goshawk': ('#435566', '#f5e3be', '#394353', '#2c3341', '#a6a4a5', '#efa52b'),
    'EurasianMagpie': ('#151a2c', IVORY, '#183465', INK, IVORY, INK),
    'CommonNightingale': ('#b55926', '#f7dfad', '#91391e', '#b25e38', '#d5965d', '#522b24'),
    'TetraoUrogallus': ('#25293a', '#126460', '#97451e', '#242336', IVORY, IVORY),
}


def small_volume(center, radii, color, rotation=(0, 0, 0), detail=1):
    # Tiny toe pads, dots, catches of light and joints never need an entire
    # sphere subdivision, even in the guide. Preserve the larger silhouettes.
    if max(radii) < .054:
        shapes.ball(center, radii, PIGMENTS.get(color, color), rotation, detail=0)
    else:
        rounded(center, radii, color, rotation, detail)


def membrane(vertices, faces, color, uv=None):
    # Fan-shaped membranes have a hub and a scalloped outline. Subdivide
    # each sector once so the lighter wash pools inside the painted edge.
    if len(vertices) in (15, 16) and isinstance(color, list):
        origin = Vector(vertices[0])
        rim = vertices[1:]
        count = len(rim)
        points = [origin]
        paint = [color[0]]
        triangles = []
        for j, v in enumerate(rim):
            pigment = color[j+1]
            halfway = origin.lerp(Vector(v), .56+.145*sin(j*2.31))
            points.extend([halfway, v])
            paint.extend([light(pigment, .056+.142*cos(j*2.81)), light(pigment, -.137+.086*cos(j))])
            a, b = j*2+1, ((j+1)%count)*2+1
            triangles.extend([(0, a, b), (a, a+1, b), (b, a+1, b+1)])
        shapes.mesh(points, triangles, paint)
    elif len(vertices) == 72 and isinstance(color, list):
        # Dusk-coloured bat membranes, warm where they meet the finger bones.
        shapes.mesh(vertices, faces, [light(c, .15*sin(i%9*.88)-.16*(i//9)/7)
                                      for i, c in enumerate(color)])
    elif len(vertices) == 25 and isinstance(color, str):
        shapes.mesh(vertices, faces, [light(color, -.32)] + [
            light(color, .139+.21*cos(i*tau/24)) for i in range(24)])
    else:
        shapes.mesh(vertices, faces, color, uv=uv)


def bat_marks(key):
    fur, membrane_color, rib, height, width = wildlife.BATS[key]
    hanging = key == 'GreaterHorseshoeBat'
    flying = key == 'CommonPipistrelle'
    shapes.part()
    if hanging:
        plumage((.073, 0, .609), (.229, .218, .321), (0, 0, 0),
                light(fur, .36), 12, 29, sector=0)
    else:
        plumage((0, 0, .292), (.236, .246, .457), (0, pi/2, 0), fur, 14, 35, sector=pi)
    # Tapered locks on the shoulder follow the long axis of the body. The
    # underside of a suspended bat faces the player, so reverse the strokes.
    guard = {
        'HypsugoSavii': '#ffcc7a', 'BarbastelleBat': '#aa99a2',
        'BrownLongEaredBat': '#e0a167', 'Bechsteinsbat': '#f6b286',
        'CommonPipistrelle': '#bc622a', 'GreaterHorseshoeBat': '#f7c694',
    }[key]
    for s in SIDES:
        shapes.part()
        for i in range(7):
            phase = i*1.784+s*.717
            x = .229-.062*i+.032*sin(phase)
            y = s*(.017+.146*sin(phase)**2)
            def point(u, v, lift):
                h = max(.01, 1-(u/.457)**2-(v/.246)**2)**.5
                if hanging:
                    return (.073+.229*h+lift,v,.609-.68*u)
                return (u,v,.292+.236*h+lift)
            length = .108+.089*sin(phase)**2
            width = .014+.006*cos(i*2.14)
            pts = [point(x-length*u, y+v*width+s*.04*u, h) for u,v,h in (
                (-.1,0,-.014),(.24,-1,.009),(.67,-.42,.014),
                (1,0,.004),(.39,.94,.009),(.32,0,.017))]
            dab(pts, blend(fur, guard, .38 if i%3 else .59))
        shapes.part('earL' if s > 0 else 'earR')
        base = .071 if key == 'BarbastelleBat' else .119
        sign = -1 if hanging else 1
        ox, oz = (.113, .308) if hanging else (.337, .298)
        # Short strokes on the pinna turn toward its tip.
        rim = []
        for i in range(9):
            a = i*pi/12
            t = .5+.5*cos(a)
            rim.append((ox+.116-.101*t, s*(base+t*.121+width*sin(a)*(.999-.24*t)),
                        oz+sign*(.104+t*height)))
        for i in range(len(rim)-1):
            shapes.rod(rim[i], rim[i+1], .008, .007, light(rib, .33), 5)
        shapes.part('wingL' if s > 0 else 'wingR')
        if flying:
            start, tip = (.423, s*.971, .584), (.092, s*1.884, .762)
        elif hanging:
            start, tip = (.136, .294*s, .93), (.141, .25*s, .168)
        else:
            start, tip = (.44, s*.353, .072), (-.651, s*.297, .113)
        vane(start, tip, .034, (0, s, .8), light(membrane_color, .229))


def terrestrial_marks(key):
    shapes.part()
    if key in ('CommonToad', 'TreeFrog'):
        green = key == 'TreeFrog'
        color = '#91c239' if green else '#b87d4b'
        # The dorsal light is broader between the shoulder blades.
        for s in SIDES:
            vane((.175, s*.089, .622), (-.319, s*.173, .451),
                 .044 if green else .027, (0, s*.31, 1), light(color, .327))
            shapes.part('legBL' if s > 0 else 'legBR')
            vane((-.042, .374*s, .449), (-.509, .419*s, .297), .035,
                 (0, s*.49, 1), light(color, .434))
            shapes.part()
    elif key == 'PondTurtle':
        for j in range(12):
            a = j*tau/12
            c, s = cos(a), sin(a)
            vane((.605*c, .474*s, .391), (.677*c, .529*s, .41),
                 .034, (0, 0, 1), '#dbab52')
    elif key in ('FireSalamander', 'IchthyosauraAlpestris'):
        for s in SIDES:
            for i in range(4):
                x = .36-.229*i
                y = .182-.213*x*x
                vane((x, s*y, .367), (x-.107, s*(y+.01), .331),
                     .019, (0, s, .5), '#ffac14' if key == 'FireSalamander' else '#98bed0')
    elif key not in ('Beehive', 'VioletCarpenterBee'):
        # Painted reflections follow the curved shell or the narrow abdomen.
        shapes.part('tail')
        if key == 'WoodAnt':
            vane((-.421, -.071, .539), (-.633, -.071, .509), .019, (0, 0, 1), '#7d4743')
        elif key == 'StagBeetle':
            for s in SIDES:
                shapes.part('wingL' if s > 0 else 'wingR')
                vane((-.235, .064*s, .568), (-.59, .067*s, .573),
                     .018, (0, 0, 1), '#da7546')
        elif key == 'GreatGreenBushCricket':
            for s in SIDES:
                shapes.part('wingL' if s > 0 else 'wingR')
                vane((.051, s*.109, .469), (-1.17, s*.124, .348), .036, (0, s, .4), '#c4d747')
        elif key == 'Fireflies':
            vane((-.663, .05, .422), (-.868, .068, .378), .043, (0, 0, 1), '#fffcdc')
        elif key in ('Gnat', 'Mosquito'):
            vane((-.255, -.021, .576), (-.924, -.027, .566), .015, (0, 0, 1), '#db9852')


def drawing_tools():
    """Bind the reference poses to this painter without altering the base set.

    Each reference pose calls drawing functions in its own module. A private
    module instance lets both editions run sequentially in a Blender session.
    """
    spec = wildlife.__spec__
    poses = module_from_spec(spec)
    spec.loader.exec_module(poses)
    poses.BIRDS = PALETTE
    poses.plumage = plumage
    poses.vane = vane
    poses.folded_wing = folded_wing
    poses.mesh = membrane
    poses.ball = rounded
    return poses


painted = drawing_tools()


def build(key):
    if key not in KEYS:
        raise ValueError(key)
    painted.ball = rounded if key in wildlife.BIRDS or key in wildlife.OWLS else small_volume
    painted.build(key)
    if key in wildlife.BATS:
        bat_marks(key)
    elif key in wildlife.BUGS or key in wildlife.AMPHIBIANS:
        terrestrial_marks(key)
    shapes.part()
