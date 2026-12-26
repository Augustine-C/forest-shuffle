"""Geometry, vertex paint and local skeletal attachments for the species library."""
from functools import lru_cache
from math import tau, sin, cos
import bpy
import bmesh
from mathutils import Euler, Vector

_vertices, _faces, _colors, _groups, _uvs = [], [], [], [], []
_pivots, _anchors = {}, {}
_current = 'body'


def part(name='body', pivot=None):
    global _current
    _current = name
    if pivot is not None:
        _pivots[name] = Vector(pivot)


def anchor(name, position):
    _anchors[name] = Vector(position)


@lru_cache(None)
def _srgb(color):
    return (*[int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)], 1.0)


def mesh(vertices, faces, hex_color, uv=None):
    offset = len(_vertices)
    _vertices.extend(tuple(v) for v in vertices)
    count = len(_vertices) - offset
    if uv is not None and len(uv) != count:
        raise ValueError('Need one UV per vertex')
    _uvs.extend(uv if uv is not None else [None] * count)
    if isinstance(hex_color, str):
        _colors.extend([_srgb(hex_color)] * count)
    else:
        if len(hex_color) != count:
            raise ValueError('Need one color per vertex')
        _colors.extend(_srgb(c) for c in hex_color)
    _groups.extend([_current] * count)
    _faces.extend(tuple(offset + i for i in face) for face in faces)


@lru_cache(None)
def _sphere(detail):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=detail+1, radius=1)
    bm.verts.index_update()
    points = [v.co.copy() for v in bm.verts]
    faces = [tuple(v.index for v in face.verts) for face in bm.faces]
    bm.free()
    return points, faces


def ball(center_xyz, radii_xyz, hex_color, rotation=(0, 0, 0), detail=1):
    points, faces = _sphere(detail)
    transform = Euler(rotation).to_matrix()
    center, scale = Vector(center_xyz), Vector(radii_xyz)
    mesh([center + transform @ (p * scale) for p in points], faces, hex_color)


def rod(start_xyz, end_xyz, radius_start, radius_end, hex_color, sides=7):
    start, end = Vector(start_xyz), Vector(end_xyz)
    axis = (end - start).normalized()
    if not axis.length:
        return
    x = axis.orthogonal().normalized()
    y = axis.cross(x)
    ring = [x * cos(i * tau / sides) + y * sin(i * tau / sides) for i in range(sides)]
    vertices, faces = [], []
    rings = []
    for origin, radius in ((start, radius_start), (end, radius_end)):
        points = [origin + v * radius for v in ring] if radius else [origin]
        rings.append(list(range(len(vertices), len(vertices) + len(points))))
        vertices.extend(points)
    a, b = rings
    if radius_start:
        faces.append(a[::-1])
    if radius_end:
        faces.append(b)
    for i in range(sides):
        face = list(dict.fromkeys((a[(i-1) % len(a)], a[i % len(a)], b[i % len(b)], b[(i-1) % len(b)])))
        if len(face) >= 3:
            faces.append(face)
    mesh(vertices, faces, hex_color)


def cone(center_xyz, radius, height, hex_color, sides=7):
    x, y, z = center_xyz
    rod((x, y, z-height/2), (x, y, z+height/2), radius, 0, hex_color, sides)


def finish(key, coat_keys=()):
    geo = bpy.data.meshes.new(key)
    bottom = Vector(tuple(min(coords) for coords in zip(*_vertices)))
    top = Vector(tuple(max(coords) for coords in zip(*_vertices)))
    origin = (bottom + top) * .5
    origin.z = bottom.z
    span = max(top-bottom)
    geo.from_pydata([(Vector(p)-origin)/span for p in _vertices], [], _faces)
    if geo.validate() or not geo.polygons:
        raise ValueError(f'Invalid geometry for {key}')
    # Orient the connected surfaces of custom parts consistently.
    bm = bmesh.new()
    bm.from_mesh(geo)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(geo)
    bm.free()
    geo.polygons.foreach_set('use_smooth', [True]*len(geo.polygons))
    # Store local coordinates per feather, leaf, branch and coat panel, with
    # -1 reserved for unwrapped details. glTF flips V on export.
    if any(p is not None for p in _uvs):
        layer = geo.uv_layers.new(name='Surface', do_init=False)
        coords = [_uvs[loop.vertex_index] or (-1,-1) for loop in geo.loops]
        for face in geo.polygons:
            first = face.loop_start
            points = coords[first:first+face.loop_total]
            if points[0][0] < 0:
                continue
            axis = 0 if points[0][0] >= 2 else 1 if key in coat_keys else None
            if axis is not None and max(v[axis] for v in points)-min(v[axis] for v in points) > .6:
                for i,(u,v) in enumerate(points):
                    if axis==0 and u<2.5:
                        coords[first+i] = (u+1,v)
                    if axis==1 and v<.5:
                        coords[first+i] = (u,v+1)
        layer.uv.foreach_set('vector',[value for u,v in coords for value in (u,1-v)])
    colors = geo.color_attributes.new(name='Color', type='BYTE_COLOR', domain='POINT')
    for point, color in zip(colors.data, _colors):
        point.color_srgb = color
    obj = bpy.data.objects.new(key, geo)
    bpy.context.collection.objects.link(obj)
    groups = {}
    for i, group in enumerate(_groups):
        groups.setdefault(group, []).append(i)
    for name, indices in groups.items():
        obj.vertex_groups.new(name=name).add(indices, 1, 'REPLACE')
    pivots = {name: (p-origin)/span for name, p in _pivots.items()}
    info = {}
    for name, p in _anchors.items():
        x, y, z = (p-origin)/span
        info[name] = [x,z,-y]
    info['height'] = (top.z-bottom.z)/span
    _groups.clear()
    _pivots.clear()
    _anchors.clear()
    part()
    _uvs.clear()
    _vertices.clear()
    _colors.clear()
    _faces.clear()
    return obj, pivots, info
