"""Bird details in local Blender coordinates, +X forward, +Z dorsal.

A silhouette feather is a creased, double-sided strip. Leave the closed shells
for body volumes and the stacked coverts of the folded wing.
"""
from math import cos, sin, pi
from mathutils import Vector

from shapes import ball, mesh, part, rod
from atelier_bird import eye, shell, tint


INK = '#171727'
IVORY = '#fff0c8'
SIDES = (-1, 1)


def feather(root, tip, width, normal, color, sweep=0, finger=False):
    """One curved rachis, shaded trailing vane and narrower sunlit vane."""
    a, b = Vector(root), Vector(tip)
    side = (b-a).cross(Vector(normal)).normalized()
    up = side.cross(b-a).normalized()
    points, faces, paint = [], [], []
    for t, r in ((0, .19), (.36, .91), (.68, 1), (.91, .48 if finger else .81), (1, .08)):
        arch = sin(t*pi)
        center = a.lerp(b, t) + width*arch*(up*.21 + side*sweep)
        for u, height, tone in ((-.78, -.04, .75), (0, .14, 1.19), (1, .018, .91)):
            points.append(center + (side*u + up*height)*r*width)
            paint.append(tint(color, tone*(.83+.17*arch+.09*t)))
        if t:
            i = len(points)-6
            faces.extend([(i, i+1, i+4, i+3), (i+1, i+2, i+5, i+4)])
    mesh(points, faces, paint)


# Length, half breadth, upper bill depth and droop vary independently.
BILLS = {
    'Chaffinch': (.429, .075, .078, .027),
    'EurasianJay': (.502, .07, .062, .041),
    'GreatSpottedWoodpecker': (.609, .055, .046, -.001),
    'CorvusCorax': (.601, .091, .102, .075),
    'EurasianMagpie': (.535, .065, .061, .049),
    'CommonNightingale': (.498, .038, .041, .025),
}
HOOKS = {'Goshawk', 'AquilaChrysaetos', 'GypaetusBarbatus'}
PECKER = 'GreatSpottedWoodpecker'


def mandibles(key, point, base):
    """Sculpt upper culmen and shorter lower jaw around a dark gape."""
    def section(row, u, v):
        x, width, lo, hi, color = row
        return point(x, width*u, lo+(hi-lo)*(.5+.5*v)), tint(color, .92+.23*v+.05*u)
    if key in BILLS:
        length, width, depth, drop = BILLS[key]
        upper, lower = [], []
        for t, breadth, height in ((0, .79, .84), (.23, 1, 1), (.58, .72, .79),
                                   (.81, .395, .51), (1, .054, .046)):
            x = .183+t*(length-.183)
            edge = -.039-drop*t*t
            upper.append((x, width*breadth, edge, edge+depth*height, base))
            lower.append((x-.016*t, width*breadth*.94, edge-.667*depth*height,
                          edge-.004*height, tint(base, 1.17)))
        nostril = .183+.234*(length-.183), width*.93, .5*depth-.039-.06*drop
    else:
        tip = IVORY if key == 'TetraoUrogallus' else '#302a31'
        upper = [(.172, .093, -.049, .078, base), (.253, .1, -.042, .081, base),
                 (.291, .087, -.04, .066, base), (.318, .078, -.037, .059, tip),
                 (.362, .06, -.047, .035, tip), (.391, .046, -.088, .004, tip),
                 (.391, .023, -.128, -.059, tip), (.352, .004, -.161, -.148, INK)]
        lower = [(.174, .074, -.095, -.047, base), (.267, .078, -.101, -.048, tip),
                 (.348, .04, -.073, -.047, tip), (.36, .006, -.064, -.057, tip)]
        nostril = .266, .094, .013
    shell(upper, 12, section)
    shell(lower, 10, section)
    for s in SIDES:
        x, y, z = nostril
        ball(point(x, s*y, z), (.017, .007, .009), '#17121a', (0, .21, 0))
        for i, (a, b) in enumerate(zip(upper, upper[1:])):
            if a[0] >= .35 and key not in BILLS:
                break
            rod(point(a[0], s*a[1]*.41, a[2]), point(b[0], s*b[1]*.41, b[2]),
                .006, .005 if i < len(upper)-2 else .001, '#100f1b', 4)


def head(key, center, palette):
    """A joined cheek, throat, forehead and nape instead of superposed globes."""
    back, breast, _, cap, _, bill = palette
    part('head', center)
    def p(x, y, z):
        return Vector(center) + Vector((x, y, z))
    jay = key == 'EurasianJay'
    pecker = key == PECKER
    grouse = key == 'TetraoUrogallus'
    hawk = key == 'Goshawk'
    eagle = key == 'AquilaChrysaetos'
    vulture = key == 'GypaetusBarbatus'
    raven = key == 'CorvusCorax'
    nightingale = key == 'CommonNightingale'
    cheek = {'Chaffinch': '#f59060', PECKER: '#fff6d8', 'EurasianJay': '#e7bb8c',
             'Goshawk': '#9ca2a5', 'AquilaChrysaetos': '#91532b',
             'CommonNightingale': '#d18c50'}.get(key, cap)
    chin = cheek if key in ('EurasianMagpie', 'CorvusCorax') else breast
    if pecker:
        cap = '#181b2a'
    elif hawk:
        chin = '#f3dbb5'
    elif vulture:
        chin = '#edaa57'

    def hood(row, u, v):
        z, x, length, width, color = row
        if u < -.56 and z < .03:
            color = back if not eagle else '#c48845'
        if pecker and z >= .199:
            color = '#df3327'
        return p(x+u*length, v*width, z+.022*max(0, -u)*v*v), tint(color, .96-.085*u+.31*z)

    shell([(-.263, -.079, .136, .124, chin), (-.174, -.019, .195, .168, chin),
           (-.097, .006, .227, .196, cheek), (-.028, 0, .235, .21, cheek),
           (.044, -.002, .25, .215, cheek), (.092, -.016, .244, .211, cap),
           (.156, -.022, .208, .191, cap), (.199, -.021, .163, .139, cap),
           (.228, -.026, .097, .088, cap), (.238, -.028, .042, .037, cap)], 22, hood)
    mandibles(key, p, bill)

    for s in SIDES:
        def mark(a, b, width, color):
            feather(p(a[0], a[1]*s, a[2]), p(b[0], b[1]*s, b[2]), width, (0, s, .28), color, s*.174)
        if jay or pecker:
            mark((.206, .122, -.032), (.069, .213, -.072), .04, INK)
            mark((.116, .195, -.061), (-.042, .205, -.115), .039, INK)
            mark((.055, .211, -.091), (-.136, .17, -.195), .034, INK)
        if pecker or vulture or hawk:
            mark((.196, .128, .046), (.012, .231, .028), .049, INK)
            mark((.064, .225, .033), (-.147, .196, .005), .043, INK)
            mark((-.059, .22, .014), (-.226, .101, -.012), .029, INK)
        if key in HOOKS or grouse:
            brow = '#de3329' if grouse else '#764520' if eagle else '#fff4d1'
            ridge = [(.204, .099, .062), (.139, .177, .083), (.057, .212, .108),
                     (-.029, .217, .119), (-.122, .179, .138), (-.166, .157, .147)]
            pts = [p(x, (y-.011*abs(v))*s, z+v*w)
                   for (x, y, z), w in zip(ridge, (.014, .022, .027, .024, .018, .003))
                   for v in (-1, 0, 1)]
            mesh(pts, [(i, i+1, i+4, i+3) for i in range(15) if i%3 != 2],
                 [tint(brow, f) for f in (.72, 1.18, 1)*len(ridge)])
        if pecker:
            mark((.119, .173, .155), (-.158, .162, .177), .023, '#e53527')
        if jay:
            for i in range(4):
                mark((.112, .117+.02*i, .186-.022*i), (-.182, .117+.022*i, .201-.029*i),
                     .011, '#755142')
        if eagle or raven:
            for i in range(5):
                mark((-.03, .204-.012*i, .115-i*.039),
                     (-.318+.018*i, .107+.021*i, .058-.059*i), .039,
                     tint('#db9145' if eagle else '#364458', 1.06-.09*i))
        if nightingale or key == 'Chaffinch':
            mark((.159, .17, .075), (-.064, .21, .071), .017, '#f3cc93' if nightingale else '#405878')
            mark((.073, .204, -.01), (-.095, .189, -.044), .03, tint(cheek, 1.12))
        iris = '#91d9f5' if jay else '#ecac37' if key in HOOKS else '#664639'
        eye(p(.106, .196*s, .04), .036 if key in HOOKS or nightingale else .031, iris, 1.096*s)

    if jay:
        for i in range(-3, 4):
            y = .038*i
            feather(p(.118, y, .211-.005*i*i), p(-.161, y, .259-.004*i*i),
                    .012, (0, 0, 1), '#332c36')
    if vulture or grouse or raven:
        for i in range(-4, 5):
            feather(p(.183, i*.023, -.086), p(.193-.014*abs(i), i*.03, -.332+.021*abs(i)),
                    .031, (1, 0, .08), '#20202b' if not raven else '#292d42', .18*sin(i*2))


def feet(key, s, flying, owl):
    """Opposing toes converge below the grip plane. Keep the existing anchors."""
    raptor = (owl or flying or key == 'Goshawk') and key != 'CorvusCorax'
    color = '#da9335' if raptor else '#784a3e' if key in ('Chaffinch', 'CommonNightingale') else '#4e3b3c'
    w = .031 if raptor else .019
    # Stagger the tarsi along the bough so they read as two feet in profile.
    x, y = .045*s, s*(.071 if not owl else .127)
    start, heel, foot = (x, y, .347), (x-.079, y, .168), (x, y, .073)
    if key == PECKER:
        start, heel, foot = (.104, y, .672), (.27, y, .55), (.48, y, .637+.042*s)
    elif flying:
        start, heel, foot = (-.071, y, .427), (-.216, y, .298), (-.385, y, .293)
    part('legBL' if s == 1 else 'legBR', start)
    rod(start, heel, w*1.49, w, color)
    rod(heel, foot, w, w*.94, color)
    ball(heel, (1.22*w,)*3, color, detail=0)
    for j, (reach, spread) in enumerate(((.124, -.065), (.156, .008), (.117, .065), (-.099, 0))):
        x, y, z = foot
        dy = s*spread
        if key == PECKER:
            dz = reach*(-1 if j == 2 else 1)
            tip = (.514, y+dy, z+dz)
            path = (foot, (.464, y+dy*.58, z+.46*dz), (.481, y+dy, z+.917*dz), tip)
        elif flying:
            path = (foot, (x+.51*reach, y+dy*.67, z-.019),
                    (x+.434*reach, y+dy, .217), (x+.139*reach, y+dy, .196))
        else:
            if owl and j == 2:
                reach *= -.79
            if key == 'TetraoUrogallus':
                path = (foot, (x+.56*reach, y+dy*.48, .033), (x+reach, y+dy, .017),
                        (x+1.11*reach, y+dy, 0))
            else:
                # A perching bird folds its distal phalanx below the contact
                # point. Give the outer toes enough lateral reach to wrap bark.
                dy += .056*s*(1 if reach>0 else -1) if not owl else 0
                path = (foot, (x+.46*reach, y+dy*.5, .057), (x+reach*.89, y+dy, .032),
                        (x+.752*reach, y+dy*.83, 0))
        widths = (w*.89, w*.659, w*.467, 0)
        for i in range(3):
            rod(path[i], path[i+1], widths[i], widths[i+1], color if i<2 else INK, 5)


def flight_wing(key, s, palette):
    """Overlap remiges at the wrist and fan apart only at the outer primaries."""
    back, _, wing, _, _, _ = palette
    vulture = key == 'GypaetusBarbatus'
    raven = key == 'CorvusCorax'
    stretch = 1.207 if vulture else 1
    chord = .866 if vulture else .913 if raven else 1
    glint = '#625d62' if vulture else '#435572' if raven else '#95552f'
    def p(x, y, z):
        return (x*chord, y*s*stretch, .546 + .119*y + .046*sin(3*y) + z)
    part('wingL' if s > 0 else 'wingR', p(.159, .159, .025))

    def section(row, u, v):
        y, leading, trailing, depth = row
        x = (leading+trailing + u*(leading-trailing))*.5
        return p(x, y, depth*(.17+v)), tint(back, .96+.206*v+.09*u)
    shell([(.115, .351, -.341, .079), (.378, .262, -.469, .1),
           (.836, .291, -.376, .094), (1.218, .365, -.281, .077),
           (1.401, .294, -.184, .06), (1.842, .126, -.128, .027)], 10, section)

    for i in range(12):
        y = .162 + i*.103
        feather(p(.082, y, .042), p(-.719+.105*cos(i*.397), y+.157, -.056),
                .118, (0, 0, 1), tint(wing, .92+.22*sin(i*2.6)), .16*s)
    for i in range(9):
        a = i*.212
        span = 1.537+.891*cos(a)+.104*sin(3*a)
        x = .126-(.904 if vulture else .987)*sin(a)
        feather(p(.179, 1.293-.043*i, 0), p(x, span, .074+.066*cos(a*3)),
                .136 if i>4 else .091, (0, 0, 1), tint(wing, 1.27-.05*i+.118*cos(i*3.12)),
                -.64*s, finger=True)
    for i in range(15):
        y = .167+i*.102
        t = i/14
        feather(p(.243, y, .062), p(-.474+.29*t**3, y+.206, .038),
                .125, (0, 0, 1), glint if i%4 == 1 else tint(back, .96+.22*cos(2*i)), .34*s)
        feather(p(.224, y, -.051), p(-.37+.178*t**2, y+.133, -.093),
                .106, (0, 0, -1), glint if vulture or i%3 == 1 else back)
        if i < 13:
            feather(p(.214, y, .081), p(-.146, y+.107, .118-.045*t),
                    .091, (0, 0, 1), tint(glint, .96+.21*sin(i*2.3)))


def perched_body(key, palette):
    """One mantle-to-belly loft, with brush marks sampled on its own skin."""
    back, breast, *_ = palette
    slim = key in ('EurasianMagpie', 'CommonNightingale')
    magpie = key == 'EurasianMagpie'
    hawk = key == 'Goshawk'
    profiles = [
        (.196, -.02, .171, .094), (.251, -.145, .311, .182),
        (.327, -.349, .413, .244), (.411, -.501, .477, .292),
        (.484, -.536, .516, .317), (.591, -.545, .554, .333),
        (.693, -.492, .553, .328), (.783, -.312, .527, .302),
        (.863, -.156, .509, .267), (.931, .032, .468, .223),
        (.995, .121, .405, .182), (1.029, .211, .361, .123),
    ]

    def skin(row, u, v):
        z, left, right, width = row
        if slim:
            right -= .038*max(0, 1-abs(z-.55)*2.5)
            left -= .046*max(0, 1-abs(z-.48)*3)
            width *= .94
        mantle = u < -.44+.34*z or magpie and z > .711+.087*u
        color = back if mantle else breast
        value = .753+.37*z-.089*u + .066*sin(7*z+v*3)
        return Vector(((left+right+u*(right-left))*.5, width*v*(1+.085*u), z)), tint(color, value)
    shell(profiles, 26, skin)

    def pos(row, angle, lift):
        i = int(row)
        a, b = [skin(r, cos(angle), sin(angle))[0] for r in profiles[i:i+2]]
        return a.lerp(b, row-i) + Vector((lift*cos(angle), lift*sin(angle), 0))

    if hawk:
        for i in range(8):
            crest = 7.72-i*.814+.053*sin(i*1.53)
            pts = [pos(crest+.296*cos(j*.21)+.052*cos(j*.63+i)+v*(.089+.024*sin(j*.5+i)), j*.101, .008)
                   for j in range(-14, 15) for v in (-1, 1)]
            mesh(pts, [(i, i+1, i+3, i+2) for i in range(0, len(pts)-2, 2)], '#48505e')
    else:
        for s in SIDES:
            for i in range(17):
                row = 2.46+i%4*1.49+.46*sin(i*2.38)
                angle = .32+.73*(i//4)/4+.248*sin(3.4*i)
                sweep = .27+.136*cos(i*.743)
                color = back if magpie and row > 6.41 else breast
                points = [pos(row+t, (angle+u*.16-t*sweep)*s, h) for t, u, h in (
                    (.78, 0, -.007), (.32, .83, .012), (-.41, .66, .009),
                    (-.99, .11, 0), (.015, -.88, .008), (.02, 0, .016))]
                value = .927+.109*sin(i*2.4)
                mesh(points, [(5, j, (j+1)%5) for j in range(5)],
                     [tint(color, value*v) for v in (1, 1.15, 1.01, .81, .94, 1.08)])


def tail_fan():
    """Inlay the arc of pale flecks in the feather surface, on both sides."""
    for i in range(-8, 9):
        angle = i*.172
        root = Vector((-.322, 0, .523))
        tip = Vector((-.763-.171*cos(angle), .858*sin(angle), .795+.836*cos(angle)))
        axis = (tip-root).normalized()
        side = axis.cross(Vector((-1, 0, 0))).normalized()
        up = side.cross(axis)
        spot = .801+.018*cos(i*2.1)
        def flag(row, u, v):
            t, size, mark = row
            color = '#d6c3a1' if mark and abs(u)<.392 else '#282c3c'
            center = root.lerp(tip, t) + up*(.023*sin(pi*t))
            return center + size*(side*(.124*u)+up*(.019*v)), tint(color, .9+.19*abs(v)+.11*u)
        shell([(0, .08, False), (.452, .791, False), (spot-.047, 1, False),
               (spot, 1, True), (spot+.042, 1, False), (.951, .76, False),
               (1, .271, False)], 12, flag)


def owl_disk(barn, s, face, back, iris):
    """Radial feather flow from each socket to a shared, sculpted facial rim."""
    # Each loop runs from the inner brow to the cheek, then the chin.
    rim = ([(0, 1.294), (.088, 1.399), (.207, 1.415), (.322, 1.349),
            (.359, 1.239), (.331, 1.135), (.231, 1.023), (.095, .92), (0, .854)]
           if barn else
           [(0, 1.269), (.092, 1.346), (.218, 1.367), (.32, 1.297),
            (.358, 1.178), (.334, 1.05), (.244, .96), (.111, .941), (0, 1.006)])
    rim.extend([(0, 1.131), rim[0]])
    points, colors, faces = [(.493, .153*s, 1.151)], [tint(face,.62)], []
    rings = ((.21, .75), (.364, 1), (.687, 1.1), (.914, .951),
             (1, .77), (1.03, .686), (1.06, .879))
    steps = 6*(len(rim)-1)
    for j in range(steps+1):
        i = min(j//6, len(rim)-2)
        u = j/6-i
        def interp(index):
            a,b,c,d = (rim[min(len(rim)-1, max(0, k))][index] for k in (i-1,i,i+1,i+2))
            return b + .5*u*(c-a + u*(2*a-5*b+4*c-d + u*(3*(b-c)+d-a)))
        tip_y, tip_z = interp(0), interp(1)
        for k, (t, shade) in enumerate(rings):
            y = .153*(1-t)+tip_y*t
            z = 1.151*(1-t)+tip_z*t
            # Each half converges at the bridge. A faint ridge catches light
            # on every other shaft without overlapping a row of tiny meshes.
            bridge = max(0, 1-y/.092)
            x = .493-(.112-.086*bridge)*t*t + .006*sin(j*2.63)*t
            if k == len(rings)-1:
                x -= .155
            points.append((x, s*y, z))
            # Close the heart below the beak. Tawny keeps a russet rim
            # between the discs, whereas barn owl plumage meets at a seam.
            medial = y < .054 and .91 < z < 1.278 and barn
            color = back if k >= 4 and not medial else face
            tone = .968 if medial and k >= 4 else shade
            colors.append(tint(color, tone*(1+.091*sin(j*2.8)+.041*cos(j*1.31))))
            if j:
                n = len(points)-1
                m = n-len(rings)
                faces.append((0, n, m) if k == 0 else (n-1, n, m, m-1))
    mesh(points, faces, colors)
    eye((.489, .153*s, 1.151), .053 if barn else .063, iris, .223*s)
    for j in range(5):
        feather((.483, .035*s, 1.171+.012*j), (.435, s*(.173+.02*j), 1.258+.01*j),
                .022, (1, 0, 0), tint(face, 1.092-.044*j))
