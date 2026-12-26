"""Seeded botanical meshes, with Z up and branches facing the viewer along -Y."""
from math import cos, sin, tau, pi, sqrt
from random import Random

from shapes import anchor, ball, mesh, part, rod


def offset(p, a, distance, rise=0):
    return p[0] + distance * cos(a), p[1] + distance * sin(a), p[2] + rise


def mix(a, b, t):
    return tuple(x + t * (y - x) for x, y in zip(a, b))


def cross(a, b):
    x, y, z = a
    u, v, w = b
    return y*w - z*v, z*u - x*w, x*v - y*u


def unit(v):
    scale = sqrt(sum(x*x for x in v))
    return tuple(x / scale for x in v)


def surface(rows, colors, closed=True, uv=None):
    """Join equal-length cross sections, preserving the colors at every sample."""
    count = len(rows[0])
    faces = []
    for i in range(len(rows) - 1):
        for j in range(count if closed else count - 1):
            a = count * i + j
            b = count * i + (j + 1) % count
            faces.append((a, b, b + count, a + count))
    mesh([p for row in rows for p in row], faces, colors, uv=uv)


def spline(path, radii, steps):
    """Round the crooks of a limb, retaining its exact junctions and anchors."""
    points, widths = [], []
    for i in range(len(path) - 1):
        p, a, b, q = path[max(0,i-1)], path[i], path[i+1], path[min(i+2,len(path)-1)]
        for j in range(steps):
            t = j / steps
            f = t*t*(3-2*t)
            points.append(tuple(x + (y-x)*f + .5*t*(1-t)*((1-t)*(y-u)+t*(x-v))
                                for u,x,y,v in zip(p,a,b,q)))
            widths.append(radii[i] + t*(radii[i+1]-radii[i]))
    return points + [path[-1]], widths + [radii[-1]]


def branch(path, radii, palette, sides=7, steps=1, weather=None):
    """Parallel transport the bark profile along a curved centerline."""
    if steps > 1:
        path, radii = spline(path, radii, steps)
    woody = palette in (BARK, PALE, BIRCH, THORN)
    rows, colors, uv = [], [], []
    distance = 0
    for i, (p, radius) in enumerate(zip(path, radii)):
        before, after = path[max(0, i - 1)], path[min(i + 1, len(path) - 1)]
        tangent = unit(tuple(y - x for x, y in zip(before, after)))
        if i == 0:
            right = (0, 1, 0) if abs(tangent[0]) > .9 else (1, 0, 0)
        else:
            distance += sqrt(sum((x-y)**2 for x,y in zip(before,p)))
        up = unit(cross(tangent, right))
        right = cross(up, tangent)
        row = []
        for j in range(sides):
            a = j*tau/sides
            grain = sin(11*a + 1.12*sin(2*a+distance*3.8)) + .61*sin(17*a+distance*2.5)
            grain += .36*sin(25*a + 1.6*sin(distance*5.7))
            r = radius * (1 + (.026 if palette == PALE else .046)*grain + .035*sin(a*4+distance))
            if weather:
                # Deep longitudinal fluting fades from each buttress into the trunk.
                r *= 1 + .17*(1+sin(7*a+distance*2.1))*max(0,1-distance/.49)**2
            row.append(tuple(c + r * (cos(a)*x + sin(a)*y) for c,x,y in zip(p,right,up)))
            shade = .72*grain + .27*sin(a*5 + distance*3.8) + .32*sin(a*33+distance*19)
            color = palette[0 if shade < -.74 else 2 if shade > .89 else 1]
            if weather and distance < .41 and sin(5*a + distance*16) > distance*3:
                color = '#5b5933' if shade < 0 else '#788040'
            colors.append(color)
            uv.append((2+j/sides, distance))
        rows.append(row)
    # Keep smooth normals across the seam. The exporter unwraps the final face.
    surface(rows, colors, uv=uv if woody else None)
    mesh(rows[-1], [tuple(range(sides))], palette[2])
    if weather:
        bark_marks(weather, rows, palette)


def bark_marks(rng, rows, bark):
    """Drape irregular lenticels, fissures and patches of lichen on the actual ridges."""
    sides = len(rows[0])
    birch = bark == BIRCH

    def point(column, height):
        x, z = column % sides, min(len(rows)-1.001, max(.001, height))
        j, i = int(x), int(z)
        p = mix(rows[i][j], rows[i][(j+1) % sides], x-j)
        q = mix(rows[i+1][j], rows[i+1][(j+1) % sides], x-j)
        return offset(mix(p, q, z-i), x*tau/sides, .0021)

    for i in range(190):
        x = rng.random()*sides
        z = rng.uniform(1, len(rows)*.73)
        length = rng.uniform(.79, 5.2)
        width = rng.uniform(.06, .26)
        color = rng.choice(('#493836','#60554b','#877360') if birch else bark)
        if i % 8 == 0 and z < len(rows)*.42:
            color = rng.choice(('#637042','#939968','#a1a67a','#766e4b'))
            width *= 3.2
            length *= .61
        stripe = []
        for k in range(6):
            t = k/5
            r = (.12 + sin(pi*t))*width*rng.uniform(.55,1.31)
            if birch:
                stripe.append([point(x+t*length*1.32, z+r*side) for side in (-1,1)])
                z += rng.uniform(-.075,.075)
            else:
                stripe.append([point(x+r*side, z+t*length) for side in (-1,1)])
                x += rng.uniform(-.28,.28)
        surface(stripe, color, False)


def blade(base, angle, length, width, rise, colors, outline, roll=0):
    """A two-sided, folded leaf with its midrib raised above the margin."""
    tip = offset(base, angle, length, rise)
    ridge = offset(base, angle, .46 * length, .50 * rise + .49 * width)
    rim = [base]
    uv = [(.5, 0)]
    for sign in (-1, 1):
        for t, w in (outline if sign < 0 else reversed(outline)):
            p = offset(base, angle, t * length, rise * t + sin(pi*t) * .21 * width)
            rim.append(offset(p, angle + pi/2, sign*w*width, sign*roll*w*width + .065*width*sin(9*t+sign)))
            uv.append((.5 + .48*sign*w, t))
        if sign < 0:
            rim.append(tip)
            uv.append((.5, 1))
    n = len(rim)
    mesh(rim + [ridge], [(i, (i + 1) % n, n) for i in range(n)],
         [colors[0]] + [colors[1]] * (n - 1) + [colors[2]], uv=uv + [(.5, .46)])


OVAL = ((.31, .93), (.69, .85))
HEART = ((.12, 1), (.56, .89))
POINTED = ((.29, .76), (.5, 1), (.78, .59))
OAK = ((.19, .79), (.32, .52), (.46, 1), (.59, .63), (.72, .92))
MAPLE = ((.17, .94), (.33, .62), (.60, 1.04), (.65, .41))
BARK = ('#342823', '#564232', '#84644a')
THORN = ('#302023', '#493437', '#70534b')
PALE = ('#756e63', '#91897b', '#a49c8d')
BIRCH = ('#b3a38f', '#eddfcd', '#fff6e5')
SHOOT = ('#355428', '#739435', '#b3c354')


def trunk(key, rng, height, radius, bark):
    """A fluted buttress, exposed root forks and a gently wandering centerline."""
    for i in range(8):
        a = tau*i/8 + rng.uniform(-.29,.29)
        reach = radius*rng.uniform(2.53,4.54)
        heel = offset((0,0,radius*rng.uniform(1.64,2.36)), a, radius*.65)
        knee = offset((0,0,radius*.52), a+.12, radius*1.44)
        fork = offset((0,0,.043), a+rng.uniform(-.14,.14), reach*.69)
        end = offset(fork, a+rng.uniform(-.58,.58), reach*.31, -.043)
        # The top of each buttress starts inside the trunk and tapers into it.
        buried = offset(heel,a+pi,radius*.27,radius*.85)
        branch([buried,heel,knee,fork,end], [radius*.07,radius*.49,radius*.51,radius*.21,.007], bark, 10, 3)
        branch([fork, offset(fork, a+1, .129, -.025), offset(end, a+1.28, .18)],
               [radius*.16,.012,.004], bark, 6, 2)
    path, sizes = [], []
    for i in range(23):
        t = i / 22
        path.append((radius*(.39*sin(t*6) + t*.52), radius*.26*sin(t*8), t*height))
        sizes.append(radius * (1 - .84*t + .52*(1-t)**19 + .037*sin(t*29)))
    branch(path, sizes, bark, 45, 3, weather=rng)
    return path


def roost(origin, width, bark, size=1, key=None):
    """Forked static limbs curl toward exact contact points for birds and bats."""
    x, y, z = origin
    rng = Random(width + z)
    if key in BROADLEAVES:
        foliage, shape, ratio = BROADLEAVES[key][4:]
    else:
        foliage, shape, ratio = SHRUBS.get(key, SHOOT), OVAL, .32
    elbow = (x + .12*width, y - width*.49, z + .23*size)
    seat = (x + .40*width, y - width, z + .36*size)
    lip = offset(seat, .04, .24*width)
    branch([origin, offset(origin,-1.30,.22*width,.132*size), elbow,
            offset(seat,pi,.19*width), seat, lip, offset(lip,-.25,.19*width,.117*size)],
           [v*size for v in (.103,.072,.051,.042,.049,.033,.008)], bark, 13, 3)
    anchor('perch', offset(seat, 0, 0, .049*size))
    # A fork beyond the perch breaks up the straight edge without covering the feet.
    stub = offset(lip, -.25, .19*width, .117*size)
    branch([lip, offset(stub, 1, .04, -.068*size), offset(stub, 1.4, .083, -.039*size)],
           [.014*size, .009*size, .003*size], bark, 6)
    for side, label in [(-1,'batL'), (1,'batR')]:
        joint = (x + .37*width*side, y - .20*width, z + (.18+.074*side)*size)
        end = (x + (.76+.09*side)*width*side, y - .42*width, z + (.34-.12*side)*size)
        crook = offset(mix(joint,end,.57), 1.52, .065*width, .059*side*size)
        tip = offset(end, .28, .21*width*side, .053)
        branch([origin,joint,crook,end,tip], [.083*size,.046*size,.034*size,.036*size,.008*size],
               bark, 12, 3)
        anchor(label, offset(end, 0, 0, -.036*size))
        for base in (joint, crook, tip):
            a = rng.uniform(.18,1.79)
            if side < 0:
                a = pi-a
            spur = offset(base, a, rng.uniform(.11,.31)*width, rng.uniform(.09,.32)*size)
            branch([base,mix(base,spur,.35),spur], [.022*size,.016*size,.004], bark, 6)
            for j in range(3):
                p = mix(base,spur,.44+j*.28)
                if key in CONIFERS:
                    needles(key, rng, p, a+1.73*j, rng.uniform(.11,.19), CONIFERS[key][-1][:3])
                    continue
                q = offset(p, a+1.73*j, .14*size, rng.uniform(-.03,.12)*size)
                rod(p, q, .007*size, .002, bark[1], 4)
                for k in range(6):
                    length = rng.uniform(.064,.127)*size
                    tone = rng.randint(0, min(1, len(foliage)-3))
                    blade(mix(p,q,k*.2), 2.4*k+a, length, length*ratio,
                          rng.uniform(-.06,.059)*size, foliage[tone:tone+3], shape, rng.uniform(-.85,.85))


# Basal radius, height, spread, bark, shadow-to-sunlit foliage, leaf shape, half-width.
BROADLEAVES = {
    'Oak': (.177, 3.44, 1.20, BARK, ('#4f301f', '#724224', '#955e30', '#ae7945', '#d69f56', '#efc685'), OAK, .38),
    'Linden': (.13, 3.57, 1.05, BARK, ('#29481d', '#466c1d', '#769522', '#9bb622', '#c1cc3d', '#e6df71'), HEART, .49),
    'Beech': (.129, 3.62, 1.01, PALE, ('#124629', '#1d6733', '#35883b', '#55a539', '#88bf4a', '#bbd95a'), OVAL, .37),
    'Birch': (.087, 3.85, .80, BIRCH, ('#345822', '#4f882c', '#70ab31', '#92c345', '#b9d555', '#dcdf74'), HEART, .42),
    'Sycamore': (.15, 3.52, 1.11, BARK, ('#6c1e23', '#95202b', '#c72c29', '#e24728', '#f67838', '#ffba5a'), MAPLE, .53),
    'HorseChestnut': (.149, 3.36, .99, BARK, ('#573016', '#82451c', '#ae5a14', '#d78b1a', '#eca633', '#ffce68'), OVAL, .26),
}


def spray(key, rng, start, a, length, rise, colors, shade, shape, ratio, leaves):
    end = offset(start, a, length, rise)
    rod(start, end, .009, .0022, '#715032', 4)
    for i in range(leaves):
        t = .034 + .966 * ((i + rng.uniform(.14, 1)) / leaves)
        p = mix(start, end, t)
        angle = a + 2.4 * i + rng.uniform(-.64, .64)
        size = rng.uniform(.081, .161) * (.76 if key == 'Birch' else 1)
        dz = rng.uniform(-.83, .59) - (.53 if key == 'Birch' else 0)
        tone = min(3, max(0, int(shade + t + .41*dz + rng.uniform(-.84, .91))))
        palette = colors[tone:tone + 3]
        if key == 'HorseChestnut':
            for j in range(-2, 3):
                blade(p, angle + .51 * j, size * (1 - .16 * abs(j)), size * ratio,
                      dz * size, palette, shape, j * .18)
        else:
            blade(p, angle, size, ratio * size, dz * size, palette, shape, rng.uniform(-.81, .81))


def broadleaf(key, rng):
    radius, height, width, bark, colors, shape, ratio = BROADLEAVES[key]
    path = trunk(key, rng, height, radius, bark)
    anchor('trunk', offset(path[6], -pi/2, .78 * radius))
    roost(path[5], max(.97, width), bark, key=key)
    # Each scaffold splits into four lateral shoots, then into five fine sprays.
    for i in range(21):
        a = 2.4 * i + rng.uniform(-.23, .23)
        t = i / 21
        h = 7 + round(14 * t)
        origin = path[h]
        if i < 7 and sin(a) < -.51:
            a = -.17 if cos(a) > 0 else pi + .12
        spread = 1 - t ** (1.2 if key in ('Linden', 'Birch') else 2.5) * .85
        reach = width * spread * rng.uniform(.81, 1.08)
        rise = rng.uniform(.25, .64) * (1 - .53 * t)
        if key == 'Birch':
            rise += .19
        if key == 'Oak':
            rise *= rng.uniform(.58,1.08)
        bend = .58 if key == 'Oak' else .28
        first = offset(origin, a + rng.uniform(-bend, bend), reach*.36, rise*.52)
        second = offset(first, a + rng.uniform(-bend, bend), reach*.31, rise*.14)
        end = offset(second, a, reach * .33, rise * .34)
        r = radius * (.46 - .30 * t)
        collar = offset(mix(origin, first, .34), a+pi/2, .015, .027)
        knuckle = offset(mix(first, second, .49), a+pi/2, rng.uniform(-.061,.061), rng.uniform(-.057,.043))
        branch([origin, collar, first, knuckle, second, end],
               [r*1.38, r, r*.74, r*.64, r*.52, .009], bark, 10, 2)
        # Sway only the finer wood. Stagger branch groups across the crown.
        group = 'crown' if i > 10 else 'tipL' if cos(a) < 0 else 'tipR'
        part(group, path[15 if group == 'crown' else 9])
        for j in range(4):
            start = [first, second, second, end][j]
            da = a + [-1.04, 1.19, -.91, .12][j] + rng.uniform(-.35, .35)
            length = rng.uniform(.19, .35) * (1 - .40 * t)
            twig = offset(start, da, length, rng.uniform(.09, .29))
            waist = mix(start, twig, .5)
            branch([start, waist, twig], [.024-.012*t,.013,.006], bark, 6)
            shade = 1.91 * t + rng.uniform(-.25, .58)
            palette = SHOOT + ('#83a940', '#a4be57', '#c8d166') if key == 'Sycamore' and rng.random() < .1 else colors
            for k in range(5):
                p = mix(start, twig, .22 + k * .19)
                droop = key == 'Birch' and k < 4
                dz = rng.uniform(-.50, -.20) if droop else rng.uniform(-.134, .225)
                count = 10 if key == 'Oak' else 12 if key == 'Sycamore' else 4 if key == 'HorseChestnut' else 20
                spray(key, rng, p, da + 2.4 * k, rng.uniform(.13, .265), dz,
                      palette, shade, shape, ratio, count)
        part()


# Height, maximum radius, whorls, angle of the lower limbs, needle palette.
CONIFERS = {
    'SilverFir': (3.69, 1.00, 9, -.14, ('#11343a', '#19515a', '#266f71', '#409589', '#79b8ab')),
    'DouglasFir': (4.06, .90, 10, -.31, ('#162f34', '#244352', '#335d68', '#4a807c', '#81aaa0')),
    'LarixDecidua': (3.88, 1.03, 8, -.08, ('#7d461c', '#b06c17', '#d99a26', '#edbd3c', '#ffdd69')),
    'PinusCembra': (3.34, .87, 8, .21, ('#1e351d', '#2f5021', '#4b702c', '#6e9539', '#a6b94c')),
}


def needles(key, rng, base, a, size, colors):
    """Flat sprays on firs, starry larch tufts and ascending pine bundles."""
    pine = key == 'PinusCembra'
    star = pine or key == 'LarixDecidua'
    top = offset(base, a, size * (.44 if pine else 1), size * (1.34 if pine else .18))
    points, faces, shades = [], [], []
    for j in range(26):
        t = j / 26
        root = mix(base, top, t)
        da = a + (2.4*j if star else (-1)**j * (1.1 - t*.57)) + rng.uniform(-.17,.17)
        length = size * rng.uniform(.39, .68) * (1 - t*.35)
        dz = length * (rng.uniform(.34, 1.38) if star else rng.uniform(-.36, .45))
        tip = offset(root, da, length, dz)
        width = size * (.041 if star else .053) * rng.uniform(.73,1.24)
        points.extend([offset(root, da + pi/2, -width), offset(root, da + pi/2, width), tip])
        faces.append((3*j, 3*j+2, 3*j+1))
        shades.extend([colors[0], colors[1], colors[2]])
    mesh(points, faces, shades)
    rod(base, top, .008, .003, colors[1], 3)


def conifer(key, rng):
    height, width, tiers, slope, colors = CONIFERS[key]
    path = trunk(key, rng, height, .119, BARK)
    anchor('trunk', offset(path[5], -pi/2, .095))
    roost(path[5], width, BARK, key=key)
    pine = key == 'PinusCembra'
    for i in range(tiers):
        t = i / tiers
        for j in range(7):
            a = j * tau / 7 + i * 2.4 + rng.uniform(-.23, .23)
            if i < 4 and sin(a) < -.63:
                continue
            # Irregular spacing within each year's whorl, anchored to the trunk.
            h = 6 + 16*t + .58*sin(3.7*j + i*1.61)
            tier = mix(path[int(h)], path[int(h)+1], h % 1)
            reach = width * rng.uniform(.82, 1.11) * (1 - t**(1.6 if pine else 1) * .89)
            rise = reach * (slope + rng.uniform(-.14,.14)) + t * .225
            elbow = offset(tier, a + rng.uniform(-.18, .18), reach * .6, .72 * rise)
            tip = offset(elbow, a, .4 * reach, .28 * rise + .104)
            branch([tier, elbow, tip], [.057-.035*t, .022, .005], BARK, 7, 3)
            group = 'crown' if t > .62 else 'tipL' if cos(a) < 0 else 'tipR'
            part(group, path[15 if group == 'crown' else 9])
            for k in range(9):
                f = .18 + .82 * k / 8
                p = mix(tier, elbow, f/.6) if f < .6 else mix(elbow, tip, (f - .6)/.4)
                da = a + (-1)**k * rng.uniform(.65, 1.4)
                side = (.39 - .21 * f) * reach
                end = offset(p, da, side, side * slope + rng.uniform(-.06, .13))
                rod(p, end, .012, .003, '#745237', 4)
                shade = min(2, int(1.7 * t + 1.26 * rng.random()))
                for m in range(3):
                    size = (.23 - t*.10) * rng.uniform(.77, 1.17)
                    if key == 'LarixDecidua':
                        size *= .69
                    needles(key, rng, mix(p, end, m * .5), da + .84 * (m - 1), size, colors[shade:shade+3])
            part()
    part('crown', path[15])
    for i in range(17):
        needles(key, rng, mix(path[-3], path[-1], i/16), i * 2.4, .13, colors[2:])
    part()


def leaf(base, angle, length, width, rise, colors=SHOOT, teeth=0, veins=False):
    """Curved lamina with veins, a folded ridge and optional serrations."""
    rows, paint = [], []
    count = 2*teeth if teeth else 12
    for i in range(count + 1):
        t = i / count
        arc = sin(pi*t)
        center = offset(base, angle, length*t, rise*t + width*arc*.82)
        w = width * (.025 + arc**.77) * (.8 if teeth and i % 2 == 0 else 1)
        row = []
        for j in range(-4, 5):
            p = offset(center, angle+pi/2, w*j/4, -width * arc * abs(j)*.084)
            row.append(offset(p, angle, .134*arc*length*abs(j)/4))
            paint.append(colors[2 if j == 0 else 0 if i % 3 == 1 and abs(j) < 4 else 1])
        rows.append(row)
    surface(rows, paint, False, [(u/8, t/count) for t in range(count+1) for u in range(9)])
    if veins:
        for i in range(1, count - 1):
            rod(rows[i][4], rows[i+1][4], .006, .006, colors[2], 5)
            if i % 2 == 0:
                for side in (1, 7):
                    rod(rows[i][4], rows[i+1][side], .004, .001, colors[2], 5)


def sapling(rng):
    stem = [(0, 0, 0), (.041, 0, .36), (.026, .02, .57), (-.03, 0, .82), (.04, .02, 1.19)]
    branch(stem, [.044, .034, .032, .025, .014], SHOOT, 16)
    anchor('trunk', (.026, -.014, .57))
    roost(stem[2], .55, SHOOT, .43)
    for i, a in enumerate([.21, pi+.23, 1.24, 3.79, -.54, 2.11]):
        start = stem[2 + i//2]
        end = offset(start, a, .20 - .018*i, .102)
        rod(start, end, .019, .011, '#91b53c')
        part(('tipR', 'tipL', 'crown')[min(i, 2)], start if i < 2 else stem[3])
        leaf(end, a, .58-.06*i, .21-.022*i, .14-.051*i if i < 3 else .117,
             ('#568837', '#91c942', '#e0ec77'), veins=True)
        part()
    for i in range(6):
        angle = i*2.4
        blade((0, 0, 0), angle, .23, .047, rng.uniform(.14, .29), SHOOT, OVAL)


def flower(p, size, color, petals=5):
    for i in range(petals):
        blade(p, i*tau/petals, size, size*.40, size*.22,
              ('#e1bd8d', color, '#fffaf0'), ((.27,.66),(.68,1),(.91,.71)))
    ball(offset(p, 0, 0, .17*size), (.29*size, .29*size, .23*size), '#eeb542')


SHRUBS = {
    'CommonHazel': ('#345122', '#54772a', '#799733', '#a4b745', '#c6cb68'),
    'Blackthorn': ('#26412a', '#425f26', '#5a8539', '#8cb049', '#b7c85f'),
    'Sambucus': ('#244028', '#3c6234', '#5a8140', '#739a43', '#a0be69'),
}


def shrub(key, rng):
    bark = BARK if key != 'Blackthorn' else THORN
    path = trunk(key, rng, 1.54, .076, bark)
    anchor('trunk', offset(path[7], -pi/2, .059))
    roost(path[8], .99, bark, .63, key)
    for i in range(12):
        a = i * 2.4
        spread = .92 - .049*i
        if sin(a) < -.6:
            spread *= .53
        base = path[2 + i]
        elbow = offset(base, a, spread*.46, rng.uniform(.27,.43))
        tip = offset(elbow, a+.17, spread*.54, .38)
        branch([base, elbow, tip], [.047, .029, .011], bark)
        part('crown' if i > 8 else 'tipL' if cos(a) < 0 else 'tipR', path[9])
        for j in range(5):
            angle = a + 2.4*j
            p = mix(elbow, tip, j*.25)
            q = offset(p, angle, .28, rng.uniform(.019,.25))
            rod(p, q, .016, .004, bark[1])
            for k in range(6):
                start = mix(p, q, (k+1)/6)
                da = angle + 2.4*k
                if key == 'Blackthorn':
                    rod(start, offset(start, da, .079, .114), .009, 0, bark[0], 5)
                for m in range(4):
                    blade(start, da + m * 1.67, .154 if key == 'Blackthorn' else .192,
                          .089 if key == 'CommonHazel' else .057, rng.uniform(-.072,.129),
                          SHRUBS[key][k//2:k//2+3], HEART if key == 'CommonHazel' else POINTED)
            if key == 'Blackthorn':
                flower(q, .085, '#fff6ec')
                ball(offset(q, 0, 0, .049), (.024,.024,.032), '#f8eedc')
            elif key == 'Sambucus' and j % 2 == 1:
                # Small cream flowers across a branching, flat-topped corymb.
                for k in range(13):
                    end = offset(q, 2.4*k, .043*sqrt(k), .16-.002*k)
                    rod(q, end, .005, .002, '#7a923a', 4)
                    for m in range(3):
                        blade(end, 2.094*m, .052, .024, .019,
                              ('#e4bf66','#fff9d5','#fffef1'), OVAL)
            elif key == 'CommonHazel' and j in (1,4):
                for sign in (-1, 1):
                    p = offset(q, a, .06*sign, -.045)
                    rod(q, p, .009, .006, '#97823e')
                    for k in range(5):
                        p2 = offset(p, -a, .014, -.044)
                        rod(p, p2, .037, .025, '#d9ab42' if k%2 else '#c89732')
                        p = p2
        part()


def berries(key):
    strawberry = key == 'WildStrawberries'
    for i in range(5):
        a = .35 + 2.4*i
        joint = offset((0, 0, .61 + .16*sin(i*2.48)), a, .29)
        end = offset(joint, a, .29, -.101)
        branch([(0, 0, 0), joint, end], [.025,.015,.008], SHOOT)
        part('crown', (0, 0, .18))
        leaf(joint, a + 1.37, .36, .148, .03, SHOOT, 6)
        leaf(joint, a - 1.22, .33, .126, .084, SHOOT, 6)
        for j in range(6):
            blade(end, 1.047*j, .124, .042, -.035, SHOOT, OVAL)
        if i == 3 and key != 'VacciniumMyrtillus':
            flower(end, .212, '#fff9f0')
        elif strawberry:
            rows, colors = [], []
            for r, z in [(.011,0),(.125,.03),(.153,.095),(.126,.195),(.073,.256),(.01,.29)]:
                rows.append([offset(end, tau*j/18, r, -z) for j in range(18)])
                colors.extend(['#eb2426' if z < .18 else '#b90f20'] * 18)
            surface(rows, colors)
            for j in range(11):
                z = .036 + .017*j
                r = .145 - 1.9*(z-.096)**2
                ball(offset(end, j*2.4, r, -z), (.013,.013,.024), '#ffd051')
        elif key == 'Blackberries':
            for j in range(19):
                p = offset(end, 2.4*j, .10-.062*(j/18)**4, -.041-j*.013)
                color = '#ab2333' if i == 2 else ('#1f172d', '#3a2341', '#50264b')[j%3]
                ball(p, (.072,)*3, color)
        else:
            for j in range(3):
                angle = tau*j/3
                p = offset(end, angle, .129, -.146)
                rod(end, p, .009, .005, '#678433')
                ball(p, (.115,)*3, '#394990' if j%2 else '#5565ad', detail=2)
                ball(offset(p, angle, .103, .024), (.021,.045,.045), '#222c60', (0,0,angle))
        part()


def fern():
    for i in range(9):
        a = i*2.4
        length = 1.2-.088*i
        prev = (0, 0, 0)
        for j in range(14):
            t = (j+1)/14
            tip = offset((0, 0, 0), a, length*t, t*(1.93-1.56*t+.138*i))
            if j == 2:
                part('crown', (0, 0, .22))
            rod(prev, tip, .022-.0013*j, .021-.0013*j, '#83a739', 5)
            if j > 1:
                for side in (-1, 1):
                    da = a + side*(1.49-.66*t)
                    size = .39*(1-t**1.8)+.046
                    blade(tip, da, size, .033, .055, SHOOT, POINTED)
                    for k in range(4):
                        point = offset(tip, da, size*k/6, .055*k/6)
                        blade(point, da + (-1)**k*.62, .43*size, .024, .063-.01*k,
                              ('#23572a', '#459a36', '#89be36'), OVAL)
            prev = tip
        part()


def moss(rng):
    for i in range(19):
        a = i*2.4
        r = rng.uniform(.207, .307)
        h = r*(1-i/39)
        p = offset((0, 0, h*.82), a, .143*sqrt(i))
        ball(p, (r,r,h), '#496e24')
        for k in range(9):
            q = offset(p, k*2.4, .058*sqrt(k), h*(1-.041*k))
            for j in range(6):
                blade(q, j*tau/6+k, .085, .019, .089, ('#557826','#9abb38','#cddf54'), ((.37,1),))
        if i % 2 == 0:
            part('crown', (0, 0, .27))
            elbow = offset(p, a, .084, .42)
            end = offset(elbow, a+.6, .086, .079)
            branch([p, elbow, end], [.012,.009,.006], ('#71391c','#ad6523','#d1a037'))
            ball(end, (.077,.029,.033), '#e49d32', (0,.35,a))
            part()


def alpine(key):
    gentian = key == 'Gentiana'
    for i in range(4):
        a = 2.4*i
        tip = offset((0, 0, .51+.12*i), a, .48-.123*i)
        rod((0, 0, 0), tip, .033, .017, '#658431')
        part('crown', (0, 0, .18))
        for j in range(6):
            base = tuple(v*(j+1)*.127 for v in tip)
            blade(base, a+2.4*j, .356-.031*j, .067, .14, SHOOT if gentian else
                  ('#3e6048','#70a274','#add796'), POINTED)
        if gentian:
            rows, colors = [], []
            for r, z, color in [(.046,0,'#689553'),(.094,.12,'#342594'),(.13,.34,'#4430cb'),
                                (.19,.41,'#6352eb'),(.16,.418,'#8073fb'),(.104,.33,'#37248d'),
                                (.06,.13,'#272775')]:
                rows.append([offset(tip, j*tau/25, r, z) for j in range(25)])
                colors.extend([color]*25)
            surface(rows, colors)
            for j in range(5):
                angle = tau*j/5
                blade(offset(tip, angle, .132, .37), angle, .129, .102, .18,
                      ('#282180','#4435ba','#837bff'), POINTED)
                stamen = offset(tip, angle, .044, .415)
                rod(tip, stamen, .012, .006, '#cab9f9')
                ball(stamen, (.018,)*3, '#fff6cd')
        else:
            for j in range(13):
                blade(tip, 2.4*j, .36-.013*j, .072, .047+.009*j,
                      ('#9da571','#efeede','#fffef4'), POINTED)
            for j in range(7):
                p = offset(tip, j*tau/6, .082 if j else 0, .091)
                ball(p, (.045,)*3, '#dfb755')
                for k in range(5):
                    blade(p, tau*k/5, .044, .021, .025, ('#abb06c','#ebe1bd','#faf3dc'), OVAL)
        part()


def spire(key):
    nettle = key == 'Urtica'
    for i in range(3):
        a = 2.4*i
        base = offset((0, 0, 0), a, .145)
        height = 1.98-.26*i
        tip = offset(base, a, .34, height)
        rod(base, tip, .028, .012, '#769445')
        part('crown', (0, 0, .17))
        for j in range(9):
            t = .087+.107*j
            p = mix(base, tip, t)
            angle = a + 2.4*j
            if nettle or j < 2:
                size = .59-.36*t
                for side in (0, pi):
                    leaf(p, angle+side, size, size*.36, size*t*.58, ('#164733','#277646','#70ae57'),
                         5 if nettle else 0)
            else:
                s = .17-.081*t
                rows, colors = [], []
                for f, radius, color in [(0,.16,'#588320'), (.53,.54,'#b42177'), (1,.81,'#e456ac'),
                                         (1.43,.94,'#f28acc'), (1.42,.79,'#ffb2e7'), (.76,.41,'#86195d')]:
                    row = []
                    for k in range(15):
                        theta = tau*k/15
                        p1 = offset(p, angle, s*(f+.24*cos(theta)*radius), s*(.29-f))
                        row.append(offset(p1, angle+pi/2, s*radius*sin(theta), s*radius*cos(theta)))
                    rows.append(row)
                    colors.extend([color]*15)
                surface(rows, colors)
                rod(p, offset(p, angle, 0, .33*s), .012, .023, '#508334')
        part()


# Revolved profiles travel out under each cap and back to the apex or funnel.
MUSHROOMS = {
    'FlyAgaric': (.135, '#fff0d1', [(.27,.58,'#ffdb9a'),(.55,.61,'#fff2ce'),(.562,.66,'#b81419'),
                                    (.53,.76,'#dd1e1c'),(.42,.89,'#e52519'),(.26,.975,'#fc3717'),
                                    (.115,1.01,'#fe4727'),(.01,1.02,'#ff6540')]),
    'PennyBun': (.231, '#f2cd9c', [(.38,.48,'#eec479'),(.554,.50,'#ffdea3'),(.595,.57,'#c47e4a'),
                                    (.59,.70,'#803d22'),(.53,.81,'#8d432e'),(.41,.91,'#9e4a31'),
                                    (.26,.98,'#aa5a35'),(.13,1.01,'#ba6b43'),(.01,1.02,'#c07245')]),
    'ParasolMushroom': (.074, '#c39a6e', [(.39,.94,'#ffdec1'),(.71,.90,'#ffe7c9'),(.70,.962,'#b17f62'),
                                          (.555,1.04,'#edcbb6'),(.36,1.099,'#f0c3a4'),(.21,1.126,'#ebbea8'),
                                          (.12,1.19,'#a26d50'),(.01,1.205,'#946245')]),
    'Chanterelle': (.119, '#ffbe35', [(.157,.45,'#ffcd3a'),(.24,.602,'#ffb81d'),(.432,.739,'#ffb229'),
                                      (.518,.772,'#ffb42b'),(.51,.824,'#ffcd33'),(.393,.837,'#ffdb53'),
                                      (.24,.76,'#fcb518'),(.125,.651,'#e3880a'),(.01,.545,'#b76a0a')]),
    'CraterellusCornucopiodes': (.118, '#705c57', [(.142,.53,'#7b6a65'),(.189,.732,'#685753'),(.292,.899,'#584b47'),
                                                   (.46,.937,'#514240'),(.461,1.02,'#453739'),(.392,1.065,'#493c3b'),
                                                   (.28,1.018,'#372d2e'),(.182,.831,'#251d21'),(.103,.533,'#1b191c'),
                                                   (.01,.392,'#140f13')]),
}


def mushrooms(key):
    radius, stalk, profile = MUSHROOMS[key]
    fluted = key in ('Chanterelle','CraterellusCornucopiodes')
    for k, (x, y, scale) in enumerate([(0, .21, 1), (-.53, -.24, .64), (.519, -.34, .45)]):
        def point(r, z, a=0):
            wave = (.145 if fluted else .024) * r * (sin(5*a+k) + .57*sin(3*a) + .25*sin(8*a))
            center = (x + x*.26*z*scale, y + scale*.06*sin(3.3*z), scale*(z+wave))
            return offset(center, a, scale*(r+wave*.77))

        h = .311 if fluted else profile[0][1]-.051
        start = point(0, h)
        branch([point(0, h*i/7) for i in range(8)],
               [radius*scale*r for r in (1,1.09,1.04,.96,.86,.77,.75,.84)],
               ('#c39058', stalk, '#fff1cb') if not fluted else (profile[0][2], stalk, profile[1][2]), 22)
        if key in ('FlyAgaric','ParasolMushroom'):
            rows = [[point(r,z,tau*j/28) for j in range(28)] for r,z in
                    [(.072,h-.026),(.116,h-.09),(.198,h-.19),(.203,h-.17)]]
            surface(rows, '#fff0d4')
        part(('crown','tipL','tipR')[k], start)
        slices = 42
        rows, colors = [], []
        rings = [(radius*.77,h,stalk)] + profile
        for r,z,color in rings:
            rows.append([point(r,z,tau*i/slices) for i in range(slices)])
            colors.extend([color]*slices)
        surface(rows, colors)
        mesh(rows[-1], [tuple(range(slices))], profile[-1][2])
        if key != 'PennyBun':
            # Radiating ridges follow the wavy undersurface of the funnel.
            for j in range(38):
                a = tau*j/38
                rib = [point(r,z,a) for r,z,_ in rings[:5 if fluted else 3]]
                for p,q in zip(rib,rib[1:]):
                    rod(p, q, scale*.007, scale*.005, profile[1][2], 4)
        if key in ('FlyAgaric','ParasolMushroom'):
            for j in range(36):
                r1,z1,_ = profile[2+j%5]
                r2,z2,_ = profile[3+j%5]
                f = .17+.61*(.5+.5*sin(j*.72))
                r = r1*(1-f)+r2*f
                z = z1*(1-f)+z2*f
                s = scale*(.023+.012*sin(j*1.37))
                color = '#fff8e8' if key == 'FlyAgaric' else '#946246'
                p = point(r, z, j*2.4)
                rod(p, offset(p, 0, 0, s*.81), s*1.35, s*.48, color, 6)
        part()


KEYS = (*BROADLEAVES, *CONIFERS, *SHRUBS, *MUSHROOMS, 'Sapling', 'Blackberries',
        'WildStrawberries', 'VacciniumMyrtillus', 'TreeFerns', 'Moss', 'Gentiana',
        'LeontopodiumNivale', 'Digitalis', 'Urtica')


def build(key):
    rng = Random(key)
    if key in BROADLEAVES:
        broadleaf(key, rng)
    elif key in CONIFERS:
        conifer(key, rng)
    elif key in SHRUBS:
        shrub(key, rng)
    elif key in MUSHROOMS:
        mushrooms(key)
    elif key == 'Sapling':
        sapling(rng)
    elif key in ('Blackberries', 'WildStrawberries', 'VacciniumMyrtillus'):
        berries(key)
    elif key == 'TreeFerns':
        fern()
    elif key == 'Moss':
        moss(rng)
    elif key in ('Gentiana', 'LeontopodiumNivale'):
        alpine(key)
    elif key in ('Digitalis', 'Urtica'):
        spire(key)
    else:
        raise ValueError(f'Unknown botanical model: {key}')


def grove(key):
    """Distant trees use loose sprays of folded leaves or combs of needles."""
    rng = Random(key + ' grove')
    fir = key in CONIFERS
    colors = CONIFERS[key][-1] if fir else BROADLEAVES[key][4]
    bark = BARK if fir else BROADLEAVES[key][3]
    radius = .022 if key == 'Birch' else .029
    path = [(.018*sin(i*.58), .014*sin(i*.83), i/13) for i in range(13)]
    branch(path, [radius*(1-.057*i+.52*(i==0)) for i in range(13)], bark, 9)
    count = 31 if fir else 21
    for i in range(count):
        t = i / count
        a = i*2.4+rng.uniform(-.35,.35)
        height = 2 + t*9.95
        start = mix(path[int(height)], path[int(height)+1], height%1)
        spread = .288*(1-t)**.68 if fir else .234*(1-.78*t**2.2)
        reach = spread*rng.uniform(.74,1.18)
        rise = .095 - t*.042 if not fir else CONIFERS[key][3]*reach+.048*t
        elbow = offset(start, a+rng.uniform(-.26,.26), reach*.54, rise*.43)
        end = offset(elbow, a, reach*.46, rise*.57+.015)
        branch([start, elbow, end], [.012-.006*t,.007,.002], bark, 4)
        for j in range(4):
            angle = a + (-1)**j * rng.uniform(.68,1.45)
            base = mix(elbow, end, j*.302)
            length = (.018+reach*.31)*rng.uniform(.83,1.29)
            tilt = rng.uniform(-.08,.018) if key == 'Birch' else rng.uniform(-.036,.071)
            tip = offset(base, angle, length, tilt)
            rod(base,tip,.004,.001,bark[1],3)
            shade = min(len(colors)-3,int(rng.uniform(0,1.85)+1.5*t))
            palette = colors[shade:shade+3]
            if fir:
                # Each secondary branch fans into a ragged set of drooping tips.
                points, faces, paint = [], [], []
                for k in range(19):
                    u = k/19
                    p = mix(base,tip,u)
                    da = angle + (-1)**k * rng.uniform(.43,1.51)*(1-.5*u)
                    d = (.025+.55*length)*rng.uniform(.72,1.25)*(1-.28*u)
                    q = offset(p, da, d, d*rng.uniform(-.56,.39))
                    points.extend([offset(p,da+pi/2,-d*.16),offset(p,da+pi/2,d*.16),q])
                    faces.append((k*3,k*3+2,k*3+1))
                    paint.extend(palette)
                mesh(points, faces, paint)
            else:
                # Stagger the fans and vary their pitch to break up the silhouette.
                for k in range(8):
                    p = mix(base, tip, k/7)
                    da = a+k*2.4+rng.uniform(-.32,.32)
                    d = rng.uniform(.048,.097)
                    dz = d*rng.uniform(-.91,.26) if key == 'Birch' else d*rng.uniform(-.69,.88)
                    blade(p, da, d, d*.43, dz, palette, ((.40,1),), rng.uniform(-1.23,1.23))
