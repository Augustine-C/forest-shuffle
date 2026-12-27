"""Painted bullfinch. +X points to the bill, +Z toward the crown."""

from math import cos, floor, sin, tau
from mathutils import Vector

from shapes import anchor, ball, mesh, part, rod


KEYS = ('Bullfinch',)
SIDES = (-1, 1)


def tint(color, value):
    return '#' + ''.join(f'{min(255, round(int(color[i:i+2], 16)*value)):02x}'
                         for i in (1, 3, 5))


def shell(rows, steps, make):
    """Close a series of cross sections with gently staggered edges."""
    vertices, paint, faces = [], [], []
    for i, row in enumerate(rows):
        for j in range(steps):
            a = (j + .13*sin(i*1.54))*tau/steps
            pos, color = make(row, cos(a), sin(a))
            vertices.append(pos)
            paint.append(color)
            if i:
                k = i*steps + j
                n = i*steps + (j+1) % steps
                faces.append((k-steps, n-steps, n, k))
    faces.extend([tuple(reversed(range(steps))), tuple(range(len(vertices)-steps, len(vertices)))])
    mesh(vertices, faces, paint)


def eye(center, radius, iris, facing):
    """Continuous socket, iris and cornea. The lower iris picks up warm bounce."""
    n = Vector((cos(facing), sin(facing), 0))
    side = Vector((-n.y, n.x, 0))
    up = Vector((0, 0, 1))
    c = Vector(center)
    def lens(row, u, v):
        depth, size, color = row
        pos = c + radius*(n*depth + side*u*size + up*(.924*v*size))
        return pos, tint(color, 1-.25*v if color == iris else 1+.24*v)
    shell([(-.48, .93, '#41333a'), (.02, 1.19, '#543528'), (.22, 1.11, '#a47750'),
           (.28, 1, '#171727'), (.34, .92, iris), (.48, .692, iris),
           (.51, .636, '#0e1018'), (.605, .39, '#172034'), (.633, .13, '#131622')], 14, lens)
    ball(c + radius*(n*.583 - side*.24 + up*.282), (.165*radius,)*3, '#fff8df', detail=0)
    ball(c + radius*(n*.51 + side*.28 - up*.445), (.082*radius,)*3, '#ac9176', detail=0)


def torso():
    # Each horizontal section gives the height, back and breast silhouettes,
    # half breadth and the colours of the mantle, flank and breast.
    profiles = [
        (10, -13, 5, 6, '#efb472', '#dd824f', '#a63a2c'),
        (13, -28, 15, 12, '#f1c993', '#df7641', '#bc3727'),
        (18, -45, 25, 18, '#ffe2b1', '#d24e33', '#cf3927'),
        (26, -61, 33, 22, '#fff0cd', '#d34332', '#e1432c'),
        (35, -54, 38, 25, '#ead5b8', '#d73929', '#ed472c'),
        (46, -41, 40, 27, '#9298a1', '#e23c27', '#f65535'),
        (57, -29, 39, 26, '#88919b', '#fa5735', '#ff6641'),
        (67, -18, 36, 23, '#929699', '#ff663e', '#ff5b35'),
        (75, -4, 32, 18, '#9da4a4', '#fa6134', '#d53f2d'),
        (80, 2, 26, 13, '#878884', '#fa542d', '#a73723'),
        (82, 8, 21, 8, '#666675', '#cb3520', '#9b3622'),
    ]

    def surface(row, u, v):
        z, left, right, width, back, flank, breast = row
        x = (right+left + u*(right-left))*.5
        y = width*v*(1+.13*u)
        color = back if u < -.46 else flank if u < .5 else breast
        return Vector((x, y, z)), color

    shell(profiles, 22, surface)

    # Broad, swept blocks of vermilion, coral and ochre wrap the breast.
    # The same silhouette drives both the surface and its individual strokes.
    def place(level, angle, lift):
        i = floor(level)
        a, b = [surface(row, cos(angle), sin(angle))[0] for row in profiles[i:i+2]]
        return a.lerp(b, level-i) + Vector((cos(angle)*lift, sin(angle)*lift, 0))

    # Vary the lengths and spacing in clusters. The quiet coral between them
    # is as important as the light cuts under the throat and at the flank.
    accents = (
        (7.4, .83, .81, .12, .19, '#ff8352'),
        (7.1, 1.07, 1.26, .16, .28, '#fa5429'),
        (6.7, 1.23, 1.33, .09, .24, '#ee4b28'),
        (6.8, .64, .93, .084, .17, '#ff7444'),
        (6.2, .54, 1.22, .06, .14, '#ff945c'),
        (5.2, .93, 1.61, .15, .31, '#ed3827'),
        (4.3, 1.24, 1.49, .145, .42, '#c83226'),
        (4.2, 1.07, .81, .074, .31, '#df3325'),
        (3.7, .81, 1.04, .056, .21, '#f4522d'),
        (3.1, 1.03, 1.01, .19, .4, '#d23c29'),
        (2.6, 1.32, .74, .108, .38, '#da5f35'),
        (2.4, 1.69, .77, .165, .29, '#ee9f58'),
        (2.24, 1.8, .59, .077, .38, '#ffc884'),
    )
    for sign in SIDES:
        for level, angle, length, width, sweep, pigment in accents:
            pts = [place(level+t*length, sign*(angle-t*sweep+u*width), lift)
                   for t, u, lift in ((.71, 0, -.18), (.25, -.82, .52), (-.29, -.61, .88),
                                      (-.85, .32, .12), (.21, .91, .47), (0, 0, 1.07))]
            mesh(pts, [(5, k, (k+1)%5) for k in range(5)],
                 [tint(pigment, t) for t in (1.05, 1.09, 1.03, .91, .95, 1.02)])


def face():
    part('head', (13, 0, 72))
    # The cap dips below the bill to a black bib, leaving a bright cheek.
    def cap(row, u, v):
        z, x, r, width, color, dip = row
        throat = max(0, u)**4
        return (x+u*r, v*width, z-dip*throat), tint(color, .973-.093*u)

    shell([
        (72, 18, 14, 12, '#1b141c', 5),
        (79, 17, 19.4, 17, '#16141e', 9),
        (82, 17, 20, 18, '#111522', 2),
        (88, 16.6, 18.5, 16.8, '#19202e', 0),
        (93, 16.3, 15, 14.8, '#212c3b', 0),
        (97, 16, 9, 9, '#374054', 0),
        (98.4, 15.6, 3, 3.2, '#535365', 0),
    ], 22, cap)

    for s in SIDES:
        # Bright cheek breaks the cap's lower edge, tapering behind the eye.
        mesh([(-2, 12*s, 78), (4, 17*s, 80.5), (12, 18*s, 80.4),
              (22, 17.7*s, 77.4), (27, 16.2*s, 73), (19, 20*s, 68),
              (6, 20*s, 68), (10, 20.5*s, 75)],
             [(7, j, (j+1)%7) for j in range(7)],
             ['#f68e50', '#f98a52', '#ff8040', '#d9572e', '#b93624',
              '#ef552c', '#ec5d30', '#f97041'])
        eye((20, s*17.75, 84.27), 3.11, '#814e32', 1.39*s)
        for j in range(3):
            plume((22-j*2, s*(16.84-.16*j), 88+j*.93),
                  (5-j*.7, s*(14.78-j*.44), 86+j*1.62),
                  .85+j*.245, .35, ('#1e2d41', '#2a354a', '#44495e')[j], (0, s, .42))

    # A deep seed-cracking upper bill curves down over the shorter lower one.
    def mandible(row, u, v):
        x, z, ry, rz, color = row
        return (x, u*ry, z+v*rz), tint(color, .94+.34*v)
    shell([(30, 83, 6, 5, '#171724'), (35, 83, 6.2, 4.45, '#323447'),
           (39, 82.1, 5, 3.4, '#424356'), (43, 80.4, 2.9, 2, '#232332'),
           (44.7, 78.4, .45, .54, '#12111c')], 12, mandible)
    shell([(30, 76, 6.3, 3.6, '#13131b'), (35, 76.3, 5.6, 2.66, '#25212a'),
           (40, 77.32, 3.5, 1.2, '#41303a'), (43, 77.93, .85, .4, '#18141a')],
          12, mandible)
    for s in SIDES:
        ball((35.85, 5.36*s, 84.4), (1.57, .55, .73), '#0a0f19', (0, .23, -.16*s))
        rod((32.84, 6.02*s, 79), (42.5, s*2.52, 78.31), .44, .16, '#090913')


def plume(start, tip, breadth, thickness, color, normal=(0, 0, 1)):
    """Sculpt a folded feather with unequal vanes separated by a light ridge."""
    a, b = Vector(start), Vector(tip)
    direction = (b-a).normalized()
    side = direction.cross(Vector(normal)).normalized()
    lift = side.cross(direction)
    rows = [(0, .2), (.34, .88), (.63, 1), (.89, .75), (1, .116)]

    def edge(row, u, v):
        t, w = row
        bent = a.lerp(b, t) + lift*(sin(t*3.14159)*thickness*.72)
        pos = bent + (side*(u*breadth*(1+.11*u))+lift*(v*thickness))*w
        return pos, tint(color, .87+.19*v-.127*t+.085*u)
    shell(rows, 8, edge)


def tail():
    part('tail', (-39, 0, 28))
    for i in range(-4, 5):
        length = 101-abs(i)*.88
        plume((-29, i*2, 35), (-length, i*3.17, 4.6+.39*abs(i)), 3.52, 2.49,
              '#222534' if abs(i) < 4 else '#444152')
    for i in range(-3, 4):
        plume((-28, i*2.64, 33), (-57+abs(i), i*2.53, 21), 4.8, 2.46,
              '#fbe7bd' if i%2 else '#e3caab')


def folded_wing(s):
    part('wingL' if s > 0 else 'wingR', (3, 19*s, 59))
    # Pinions sweep back from the wrist to meet the dark tail.
    for j in range(6):
        plume((-4-j*.47, s*(22+j*.61), 58-j*2.7),
              (-73+4.23*j, s*(11+j*2.07), 23.7+j*.61),
              4.83, 1.68, ('#485062', '#232636', '#393846', '#191927', '#121727', '#22202e')[j],
              (0, s, .42))

    def saddle(row, u, v):
        z, left, right, inner, outer, color = row
        x = (left+right+(right-left)*u)*.5
        y = (inner+outer+(outer-inner)*v)*.5
        return (x, s*y, z), tint(color, .988-.128*u)

    shell([
        (26, -54, -45, 11, 22, '#121522'),
        (32, -53, -26, 12, 27, '#171a26'),
        (39, -49, -13, 14, 29, '#252330'),
        (45, -43, -4, 16, 31, '#1f222e'),
        (51, -36, 3, 17, 32, '#293043'),
        (57, -31, 7, 17, 31, '#60697c'),
        (66, -21, 9, 13, 27, '#7b8897'),
        (73, -10, 7, 10, 22, '#b2ad9d'),
        (76, -3, 2, 13, 18, '#ceb891'),
    ], 18, saddle)

    # An ivory band follows the convex wing, breaking into three darker tips.
    ribbon = [(-36.4, 26.6, 48.4), (-33, 29.9, 50.6), (-21, 31.8, 47.1),
              (-12, 30.7, 43.1), (-18, 30.1, 40.6), (-25, 29.4, 38.2),
              (-28, 29, 39.7), (-32, 28.7, 40), (-36, 28.5, 43), (-26, 32, 44.9)]
    mesh([(x, s*y, z) for x, y, z in ribbon],
         [(9, i, (i+1)%9) for i in range(9)],
         ['#f9ecd5', '#fff4dc', '#faf0dd', '#c4c2be', '#aba9ae',
          '#bdb9b1', '#f4e2c3', '#d5cec3', '#fde7cb', '#fff1da'])
    for j, color in enumerate(('#fff3d4', '#e9dec9', '#d9cfc7')):
        plume((-30+j*6, s*(30.6+j*.5), 47-j),
              (-35+j*5, s*28.8, 42-j*2.36), 2.49, .59, color, (0, s, .27))

    # Shadowed primary tips emerge from under the broken wing bar.
    for j in range(4):
        plume((-17-4*j, s*(30.2-.85*j), 39.3+j*1.34),
              (-50-j*4.2, s*(19.9-j*1.81), 26-j*.31), 2.54, .81,
              ('#555468', '#1b1c29', '#40475a', '#24243b')[j], (0, s, .27))

    # Broad facets flow over the shoulder, ending in a tapered point.
    for origin, end, width, color in (
        ((1, 17, 74), (-36, 21, 52), 4.9, '#c7b589'),
        ((3, 19, 72), (-34, 26, 53), 6.1, '#979d9c'),
        ((3, 23, 68), (-27, 30, 52), 5.1, '#828e9f'),
        ((4, 26, 64), (-16, 31, 53), 3.6, '#67758a'),
        ((-6, 24, 68), (-25, 29, 58), 1.75, '#a8adaf'),
        ((-5, 28, 62), (-18, 31, 55), 1.62, '#79899d'),
        ((0, 19, 73), (-24, 25, 62), 1.07, '#ffd697'),
    ):
        plume((origin[0], s*origin[1], origin[2]), (end[0], s*end[1], end[2]),
              width, 1.39, color, (0, s, .28))


def foot(s):
    # Three forward digits and a reversed hallux curl around the same bough.
    # Offsetting the near foot along the branch keeps the toes legible in profile.
    x, y = s*10-1, s*6.7
    thigh = (x-4, y, 17)
    heel = (x-8, y, 11.8)
    ankle = (x, y, .44+s*1.35)
    part('legBL' if s > 0 else 'legBR', thigh)
    rod(thigh, heel, 2.32, 1.33, '#4b3330')
    rod(heel, ankle, 1.25, 1.06, '#382530')
    ball(heel, (1.51, 1.48, 1.61), '#54362f')
    for digit, offset in enumerate((-3.2, 0, 3.31, -4.9)):
        reach = (5.2, 6.7, 4.9, -3.7)[digit]
        outer = y+s*(7 if digit != 3 else -7.7)
        slope = 1.35*s
        path = [ankle, (x+offset+reach*.36, y*.59+outer*.41, slope-.73),
                (x+offset+reach*.81, outer*.91, slope-3.36),
                (x+offset+reach, outer, slope-7.19),
                (x+offset+reach*.82, outer*.82, slope-9.38)]
        widths = (1.18, 1.04, .82, .537, .037)
        for i in range(4):
            rod(path[i], path[i+1], widths[i], widths[i+1], '#40272a' if i < 2 else '#18151d')
            if i < 2:
                ball(path[i+1], (widths[i+1]*1.04,)*3, '#543333', detail=0)


def build(key):
    if key != 'Bullfinch':
        raise ValueError(key)
    part()
    torso()
    face()
    tail()
    for s in SIDES:
        folded_wing(s)
        foot(s)
    anchor('contact', (0, 0, 0))
    part()
