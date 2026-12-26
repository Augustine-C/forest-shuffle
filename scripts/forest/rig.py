"""Build an armature and reusable, additive-free animation clips per organism."""
from math import sin, cos, pi, tau
import bpy
from mathutils import Vector

def attach(obj, pivots, key):
    data = bpy.data.armatures.new(key)
    rig = bpy.data.objects.new(key+'Rig', data)
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    # Bones point along Blender Y so authored XYZ rotations match the model axes.
    for name, pos in {'body': Vector((0,0,0)), **pivots}.items():
        bone = data.edit_bones.new(name)
        bone.head = pos
        bone.tail = pos + Vector((0,.065,0))
    for b in data.edit_bones:
        if b.name != 'body':
            parent = 'head' if b.name.startswith('ear') and 'head' in pivots else 'body'
            b.parent = data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    obj.parent = rig
    obj.modifiers.new('Skeleton', 'ARMATURE').object = rig
    for group in obj.vertex_groups:
        if group.name not in data.bones:
            raise ValueError(f'{key} missing pivot {group.name}')
    rig.show_in_front = False
    for bone in rig.pose.bones:
        bone.rotation_mode = 'XYZ'
    return rig


def animate(rig, key, tags, painted=False):
    seed = sum(map(ord, key))
    flora = any(tag in tags for tag in ['Tree','Shrub','Mushroom','Plant'])
    flutter = 'Butterfly' in tags or 'Insect' in tags
    owl = key in ['TawnyOwl','BarnOwl']
    actions = rig.animation_data_create()
    for clip, duration in [('arrive', 36), ('idle', 108 + seed%42), ('react', 38)]:
        actions.action = bpy.data.actions.new(key+'_'+clip)
        arrival, reaction = clip == 'arrive', clip == 'react'
        for step in range(33):
            t = step/32
            cycle = t*tau
            bell = sin(pi*t)**2
            glance = sin(cycle)*bell
            stride = sin(cycle*(2+seed%2))*min(1, (1-t)*3)
            for bone in rig.pose.bones:
                name = bone.name
                x = y = z = 0
                scale = (1,1,1)
                sign = 1 if name.endswith('L') else -1
                if name == 'body':
                    if flora and arrival:
                        v = .035 + .965*(1-(1-t)**3) + .055*sin(cycle*1.5)*bell
                        scale = (v**.65, v**.65, v)
                    elif flora:
                        y = sin(cycle)*(.014 if not reaction else .04)
                    else:
                        amount = (.024 if reaction else .012) * sin(cycle*2)
                        scale = (1,1+amount*.65,1+amount)
                elif name.startswith('leg'):
                    if arrival:
                        y = stride * sign * (.34 if 'F' in name else -.31)
                    elif reaction and 'Insect' in tags:
                        y = .11*sign*glance
                elif name == 'head':
                    y = (.28*stride if arrival else .07*glance)
                    z = (.42 if reaction else .22)*glance * (-1 if seed%2 else 1)
                    if owl:
                        z *= 2.1
                        x = .18*bell
                    if key == 'GreatSpottedWoodpecker':
                        y = .33 * sin(cycle*6)*bell
                    if key in ['WildBoar','WildBoarFemale','FallowDeer','RedFox','EuropeanBison','EuropeanBadger']:
                        y += (.34 if reaction else .18)*bell
                    if key in ['RedDeer','Wolf','MarmotaMarmota','CommonNightingale']:
                        y -= .29*bell
                    if key == 'TreeFrog' and reaction:
                        y = -.38*bell
                elif name.startswith('ear'):
                    x = sign * (.29 if reaction else .14)*sin(3*cycle)*bell
                    y = sign * .12 * glance
                elif name == 'tail':
                    z = sin(cycle*2)*(.29 if arrival or reaction else .115)
                    if key in ['RedSquirrel','TetraoUrogallus','RedFox']:
                        y = .21*glance
                elif name.startswith('wing'):
                    if flutter:
                        amplitude = .29 if key == 'MapButterfly' else .075 if key in ['Beehive','StagBeetle','WoodAnt'] else .53
                        x = sign * amplitude * (1 if arrival else .55)*(1-cos(cycle*(7 if arrival else 3)))
                    elif 'Bat' in tags and key != 'CommonPipistrelle':
                        x = sign*.095*glance
                    else:
                        x = sign*(stride*.72 if arrival else .09*glance)
                elif name.startswith('tip') or name == 'crown':
                    x = (.065 if arrival else .035)*sin(cycle*2)*sign
                    y = .045*glance
                if painted:
                    # Keep the perch fixed as the crown sways above the bird.
                    if flora and name == 'body' and not arrival:
                        y = 0
                    if name == 'head' and not arrival:
                        if key == 'RedDeer':
                            y += .22*bell
                        elif key == 'Bullfinch':
                            x = .23*bell
                            z += .42*glance
                    if name.startswith('ear') and not arrival:
                        z += sign*.25*sin(cycle*2 + sign)*bell
                bone.rotation_euler = (x,y,z)
                frame = 1 + round(t*duration)
                bone.keyframe_insert('rotation_euler', frame=frame)
                if name == 'body':
                    bone.scale = scale
                    bone.keyframe_insert('scale', frame=frame)
        action = actions.action
        actions.action = None
        track = actions.nla_tracks.new()
        track.name = clip
        track.strips.new(clip, 1, action)
        track.mute = True
