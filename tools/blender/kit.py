"""Đồ nghề dựng cảnh: node vật liệu viết gọn, khối tiện, ống, và cấu hình Cycles. Trục z hướng lên."""
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).parent))
from noise import fbm, noise, smooth  # noqa: F401

ROOT = Path(__file__).parents[2]
ASSETS = ROOT / 'src' / 'assets'
SUN = Vector((-0.62, -0.30, 0.66)).normalized()  # hướng về mặt trời, khớp SUN trong src/view/scene.ts


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 5
    scene.view_settings.view_transform = 'Standard'
    return scene


def rgb(code):
    c = [int(code[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c) + (1.0,)


class Shader:
    """Viết cây node bằng lời gọi hàm. Mỗi hàm trả về ổ ra để cắm tiếp."""

    def __init__(self, tree):
        self.t = tree
        self.t.nodes.clear()

    def node(self, kind, inputs=(), out=0, **props):
        n = self.t.nodes.new(kind)
        for k, v in props.items():
            setattr(n, k, v)
        for k, v in dict(inputs).items():
            s = n.inputs[k]
            if isinstance(v, bpy.types.NodeSocket):
                self.t.links.new(v, s)
            else:
                s.default_value = v
        return n.outputs[out] if n.outputs else None

    def position(self):
        return self.node('ShaderNodeNewGeometry', out='Position')

    def up(self):
        return self.split(self.node('ShaderNodeNewGeometry', out='Normal'))[2]

    def split(self, v):
        s = self.node('ShaderNodeSeparateXYZ', {0: v})
        return s.node.outputs[0], s.node.outputs[1], s.node.outputs[2]

    def scaled(self, v, scale):
        return self.node('ShaderNodeVectorMath', {0: v, 1: scale}, operation='MULTIPLY')

    def noise(self, v, scale=1.0, detail=5.0, distortion=0.0, rough=0.55):
        return self.node('ShaderNodeTexNoise', {'Vector': v, 'Scale': scale, 'Detail': detail, 'Distortion': distortion, 'Roughness': rough})

    def cells(self, v, scale=1.0, feature='F1'):
        return self.node('ShaderNodeTexVoronoi', {'Vector': v, 'Scale': scale}, feature=feature)

    def math(self, op, a, b=0.0, c=0.0):
        return self.node('ShaderNodeMath', {0: a, 1: b, 2: c}, operation=op)

    def step(self, a, b, x):
        n = self.node('ShaderNodeMapRange', {'Value': x, 'From Min': a, 'From Max': b}, interpolation_type='SMOOTHSTEP')
        return n

    def mix(self, a, b, f, blend='MIX'):
        return self.node('ShaderNodeMix', {0: f, 6: a, 7: b}, out=2, data_type='RGBA', blend_type=blend)

    def bump(self, h, strength=0.5, distance=0.05):
        return self.node('ShaderNodeBump', {'Height': h, 'Strength': strength, 'Distance': distance})

    def surface(self, color, rough=0.8, normal=None, metal=0.0, emit=None, alpha=None):
        i = {'Base Color': color, 'Roughness': rough, 'Metallic': metal}
        if normal:
            i['Normal'] = normal
        if emit:
            i['Emission Color'], i['Emission Strength'] = emit
        if alpha:
            i['Alpha'] = alpha
        self.node('ShaderNodeOutputMaterial', {0: self.node('ShaderNodeBsdfPrincipled', i)})


def material(name, build):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    build(Shader(m.node_tree))
    return m


# ---------- vật liệu ----------
def _stone(light, dark, moss):
    def build(s):
        p = s.position()
        grain = s.noise(p, 9, 8, rough=0.7)
        stain = s.noise(s.scaled(p, (1, 1, 0.35)), 1.6, 5, 0.6)
        c = s.mix(rgb(dark), rgb(light), s.step(0.3, 0.72, s.math('ADD', s.math('MULTIPLY', grain, 0.45), s.math('MULTIPLY', stain, 0.55))))
        green = s.math('MULTIPLY', s.step(0.52, 0.66, s.noise(p, 2.6, 7)), s.math('MULTIPLY', s.step(0.2, 0.95, s.up()), moss))
        c = s.mix(c, s.mix(rgb('#4f5f2a'), rgb('#82893f'), s.noise(p, 22, 4)), green)
        s.surface(c, 0.88, s.bump(s.noise(p, 14, 9, rough=0.72), 0.55, 0.05))
    return build


def _cliff(s):
    p = s.position()
    streak = s.noise(s.scaled(p, (1, 1, 0.16)), 0.62, 8, 0.8, 0.62)
    c = s.mix(rgb('#5b594f'), rgb('#c9c1ab'), s.step(0.32, 0.68, streak))
    c = s.mix(c, rgb('#8c6b4a'), s.math('MULTIPLY', s.step(0.55, 0.75, s.noise(p, 0.23, 5)), 0.5))
    leaf = s.mix(rgb('#20361a'), rgb('#6f8a3a'), s.step(0.25, 0.8, s.noise(p, 2.1, 8, rough=0.7)))
    cover = s.math('ADD', s.math('MULTIPLY', s.up(), 0.75), s.math('MULTIPLY', s.math('SUBTRACT', s.noise(p, 0.55, 7), 0.5), 1.9))
    cover = s.step(0.2, 0.42, cover)
    h = s.math('ADD', s.math('MULTIPLY', streak, 0.8), s.math('MULTIPLY', s.math('MULTIPLY', s.noise(p, 2.4, 6), cover), 1.4))
    # Dải đá ngấm nước sẫm màu sát mặt vịnh
    dry = s.step(-13.1, -11.6, s.math('ADD', s.split(p)[2], s.math('MULTIPLY', s.noise(p, 0.7, 4), 1.2)))
    c = s.mix(rgb('#34332c'), c, dry)
    s.surface(s.mix(c, leaf, cover), 0.95, s.bump(h, 1.0, 0.7))


def _wood(light, dark, rough=0.5):
    def build(s):
        p = s.position()
        g = s.noise(s.scaled(p, (3, 3, 22)), 1.2, 6, 1.5)
        s.surface(s.mix(rgb(dark), rgb(light), s.step(0.3, 0.7, g)), rough, s.bump(g, 0.25, 0.02))
    return build


def _bark(s):
    p = s.position()
    crack = s.node('ShaderNodeTexVoronoi', {'Vector': s.scaled(p, (1, 1, 0.45)), 'Scale': 8.0}, feature='DISTANCE_TO_EDGE')
    c = s.mix(rgb('#2a1c15'), rgb('#8a6a50'), s.step(0.0, 0.25, crack))
    c = s.mix(c, rgb('#6e7a45'), s.math('MULTIPLY', s.step(0.55, 0.7, s.noise(p, 3, 5)), 0.55))
    s.surface(c, 0.95, s.bump(s.step(0, 0.3, crack), 0.9, 0.05))


def _glaze(color, dark):
    def build(s):
        p = s.position()
        s.surface(s.mix(rgb(dark), rgb(color), s.step(0.35, 0.65, s.noise(p, 3, 4))), 0.25)
    return build


def _soil(s):
    p = s.position()
    n = s.noise(p, 6, 8, rough=0.75)
    c = s.mix(rgb('#30241a'), rgb('#6b5236'), s.step(0.35, 0.7, n))
    moss = s.mix(rgb('#33451b'), rgb('#7d8f3e'), s.step(0.3, 0.7, s.noise(p, 17, 6)))
    s.surface(s.mix(c, moss, s.step(0.4, 0.52, s.noise(p, 0.9, 6))), 0.97, s.bump(n, 0.9, 0.08))


BUILDS = {
    'stone': _stone('#c9bfa9', '#7c7567', 0.55), 'carved': _stone('#d8cfba', '#8f8776', 0.3), 'rock': _stone('#a49b8d', '#4f4a45', 0.9),
    'cliff': _cliff, 'bark': _bark, 'soil': _soil,
    'lacquer': _wood('#a5281d', '#6b1410', 0.35), 'walnut': _wood('#7a4a2b', '#38200f'),
    'celadon': _glaze('#9fc4b0', '#6d9a88'), 'blueware': _glaze('#e8ecec', '#2f4f96'), 'clay': _glaze('#8c4a2f', '#5a2a1c'),
    'lamp': lambda s: s.surface(rgb('#ffcf87'), 0.8, emit=(rgb('#ff9a3c'), 5.0)),
}


def mat(name):
    return bpy.data.materials.get(name) or material(name, BUILDS[name])


# ---------- khối ----------
def mesh(name, verts, faces, m, smooth_faces=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(int(i) for i in f) for f in faces])
    me.materials.append(mat(m) if isinstance(m, str) else m)
    me.polygons.foreach_set('use_smooth', [smooth_faces] * len(me.polygons))
    me.update()
    if smooth_faces:
        me.set_sharp_from_angle(angle=math.radians(48))
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def sheet(rows, cols, wrap):
    faces = []
    for i in range(rows - 1):
        for j in range(cols if wrap else cols - 1):
            k = (j + 1) % cols
            faces.append((i * cols + j, i * cols + k, (i + 1) * cols + k, (i + 1) * cols + j))
    return faces


def lathe(name, profile, at, m, seg=24, sides=None, smooth_faces=True, turn=0.0):
    """Khối tiện từ biên dạng [bán kính, cao]. `sides`: số cạnh nếu là lăng trụ."""
    n = sides or seg
    a = np.arange(n) * 2 * math.pi / n + turn
    verts = [(at[0] + r * math.cos(t), at[1] + r * math.sin(t), at[2] + z) for r, z in profile for t in a]
    faces = sheet(len(profile), n, True)
    faces.append(tuple(range(n))[::-1])
    faces.append(tuple(range((len(profile) - 1) * n, len(profile) * n)))
    return mesh(name, verts, faces, m, smooth_faces and not sides)


def tube(name, points, radii, m, seg=10, rough=0.0, seed=0):
    """Thân cây: ống uốn theo các điểm, mặt sần theo nhiễu."""
    pts = [Vector(p) for p in points]
    verts = []
    side = Vector((1, 0.2, 0.1))
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        side = (side - d * side.dot(d)).normalized()
        up = d.cross(side)
        for j in range(seg):
            t = j * 2 * math.pi / seg
            o = side * math.cos(t) + up * math.sin(t)
            q = p + o * radii[i]
            verts.append(q + o * radii[i] * rough * float(noise(q.x * 5, q.y * 5, q.z * 3, seed)))
    faces = sheet(len(pts), seg, True)
    faces.append(tuple(range(seg))[::-1])
    faces.append(tuple(range((len(pts) - 1) * seg, len(pts) * seg)))
    return mesh(name, verts, faces, m)


def curve(points, n):
    """Catmull-Rom qua các điểm điều khiển (x, y, z, bán kính)."""
    p = np.array(points, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for u in np.linspace(0, len(points) - 1 - 1e-6, n):
        i = int(u)
        t = u - i
        a, b, c, d = p[i:i + 4]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out = np.array(out)
    return out[:, :3], np.maximum(out[:, 3], 0.004)


def block(name, size, at, m, bevel=0.03, turn=0.0):
    x, y, z = (s / 2 for s in size)
    v = [(a * x, b * y, c * z) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    o = mesh(name, v, f, m, False)
    o.matrix_world = Matrix.Translation(at) @ Matrix.Rotation(turn, 4, 'Z')
    if bevel:
        b = o.modifiers.new('b', 'BEVEL')
        b.width, b.segments = bevel, 2
    return o


def boulder(name, at, r, seed, m='rock', squash=0.7, detail=4):
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=1)
    v = np.array([q.co for q in bm.verts])
    k = 1 + 0.45 * fbm(v[:, 0] * 1.1 + seed, v[:, 1] * 1.1, v[:, 2] * 1.1, 4, seed)
    ridge = 0.12 * np.abs(noise(v[:, 0] * 2.3, v[:, 1] * 2.3 + seed, v[:, 2] * 4, seed + 3))
    v = v * (k - ridge)[:, None] * r * np.array([1, 1, squash]) + np.array(at)
    faces = [[q.index for q in f.verts] for f in bm.faces]
    bm.free()
    return mesh(name, v, faces, m)


def add_sun(strength=4.2):
    light = bpy.data.lights.new('sun', 'SUN')
    light.energy, light.angle, light.color = strength, 0.03, (1.0, 0.80, 0.58)
    o = bpy.data.objects.new('sun', light)
    o.rotation_euler = SUN.to_track_quat('Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(o)
    return o


def sky(strength=1.0):
    """Trời cuối chiều: xanh trên cao, đào ở chân trời, mây tích sáng về phía mặt trời."""
    world = bpy.data.worlds.new('sky')
    bpy.context.scene.world = world
    world.use_nodes = True
    s = Shader(world.node_tree)
    d = s.node('ShaderNodeTexCoord', out='Generated')
    x, y, z = s.split(d)
    height = s.math('MAXIMUM', z, 0.0)
    base = s.mix(rgb('#ffd9ad'), rgb('#9fc3dc'), s.step(0.0, 0.28, height))
    base = s.mix(base, rgb('#3f78b8'), s.step(0.15, 0.95, height))
    toward = s.math('MAXIMUM', s.node('ShaderNodeVectorMath', {0: d, 1: tuple(SUN)}, out='Value', operation='DOT_PRODUCT'), 0.0)
    base = s.mix(base, rgb('#ffe2b0'), s.math('MULTIPLY', s.math('POWER', toward, 5.0), 0.75))
    # Mây chiếu lên một mặt phẳng trên cao, xa thì dẹt dần
    flat = s.node('ShaderNodeCombineXYZ', {0: s.math('DIVIDE', x, s.math('ADD', height, 0.16)), 1: s.math('DIVIDE', y, s.math('ADD', height, 0.16)), 2: 0.0})
    n = s.noise(flat, 0.85, 9, 0.5, 0.56)
    shift = s.node('ShaderNodeVectorMath', {0: flat, 1: (-0.10, -0.05, 0)}, operation='ADD')
    lit = s.math('SUBTRACT', n, s.noise(shift, 0.85, 9, 0.5, 0.56))
    cloud = s.math('MULTIPLY', s.step(0.49, 0.66, n), s.step(0.01, 0.1, z))
    tone = s.mix(rgb('#b9a3ad'), rgb('#fff3de'), s.step(-0.07, 0.06, lit))
    s.node('ShaderNodeOutputWorld', {0: s.node('ShaderNodeBackground', {0: s.mix(base, tone, s.math('MULTIPLY', cloud, 0.92)), 1: strength})})


def camera(eye, look, fov, scene):
    cam = bpy.data.cameras.new('cam')
    cam.angle = fov
    cam.clip_end = 2000
    o = bpy.data.objects.new('cam', cam)
    o.location = eye
    o.rotation_euler = (Vector(look) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(o)
    scene.camera = o
    return o


def render(scene, path, w, h, samples):
    r = scene.render
    r.resolution_x, r.resolution_y, r.filepath = w, h, str(path)
    scene.cycles.samples = samples
    bpy.ops.render.render(write_still=True)
