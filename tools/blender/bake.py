"""
Nướng ánh sáng của cảnh nền rồi xuất cho game. Cần `pip install bpy pillow fonttools brotli`.
  python tools/blender/board_face.py && python tools/blender/foliage.py && python tools/blender/bake.py
Mỗi phần có thể chạy riêng: python bake.py props | hill | karst | light | env | sky | mesh
"""
import base64
import json
import math
import subprocess
import sys

import bpy
import numpy as np
from PIL import Image

import world
from kit import ASSETS, SUN, camera, material, mesh, render, rgb
from noise import fbm, noise, smooth

RANGE = 2.0  # ảnh lưu độ sáng tới mức này, khớp BAKE_RANGE trong src/view/world.ts


def encode(a, name, quality=84, span=RANGE):
    a = np.clip(a / span, 0, 1)
    a = np.where(a <= .0031308, a * 12.92, 1.055 * np.power(a, 1 / 2.4) - .055)
    Image.fromarray((a * 255 + .5).astype(np.uint8)).save(ASSETS / f'{name}.webp', quality=quality, method=6)


def pixels(image):
    w, h = image.size
    a = np.empty(w * h * 4, np.float32)
    image.pixels.foreach_get(a)
    return a.reshape(h, w, 4)[::-1, :, :3]


def join(objects, drop_large=False):
    """Áp modifier rồi gộp thành một lưới. Bỏ các mặt lớn luôn bị che (đáy bàn, mặt dưới gạch)."""
    bpy.ops.object.select_all(action='DESELECT')
    graph = bpy.context.evaluated_depsgraph_get()
    for o in objects:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(graph), preserve_all_data_layers=True, depsgraph=graph)
        o.modifiers.clear()
        o.data = me
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if drop_large:
        import bmesh
        bm = bmesh.new()
        bm.from_mesh(o.data)
        ground = world.GROUND + .002
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)  # trước khi khoét, lúc các khối còn kín
        dead = [f for f in bm.faces if f.calc_area() > 20 or all(v.co.z < ground + .02 for v in f.verts) and f.normal.z < -.9]
        bmesh.ops.delete(bm, geom=dead, context='FACES')
        bm.to_mesh(o.data)
        bm.free()
    return o


def bake(scene, o, w, h, samples, kind='COMBINED', margin=10):
    image = bpy.data.images.new('bake', w, h, float_buffer=True)
    for slot in o.material_slots:
        tree = slot.material.node_tree
        n = tree.nodes.new('ShaderNodeTexImage')
        n.image = image
        tree.nodes.active = n
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    scene.cycles.samples = samples
    scene.cycles.max_bounces = 3
    b = scene.render.bake
    b.margin = margin
    b.use_pass_direct = b.use_pass_indirect = b.use_pass_diffuse = b.use_pass_emit = True
    b.use_pass_glossy = b.use_pass_transmission = False
    b.use_pass_color = kind == 'COMBINED'
    bpy.ops.object.bake(type=kind)
    return pixels(image)


def unwrap_props(o):
    for layer in list(o.data.uv_layers):
        o.data.uv_layers.remove(layer)
    o.data.uv_layers.new(name='bake')
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.0015, area_weight=0)
    bpy.ops.object.mode_set(mode='OBJECT')


# ---------- xuất lưới ----------
def pack(o, colour=None):
    """Đỉnh gộp theo (vị trí, uv). Trục của Three.js: x, z, -y."""
    me = o.data
    me.calc_loop_triangles()
    loops, tris = len(me.loops), len(me.loop_triangles)
    vi, uv, t, co = np.empty(loops, np.int64), np.empty(loops * 2), np.empty(tris * 3, np.int64), np.empty(len(me.vertices) * 3)
    me.loops.foreach_get('vertex_index', vi)
    me.uv_layers.active.data.foreach_get('uv', uv)
    me.loop_triangles.foreach_get('loops', t)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)[:, [0, 2, 1]] * (1, 1, -1)
    span = float(np.abs(co).max())
    uv = np.round(np.clip(uv.reshape(-1, 2), 0, 1) * 65535).astype(np.int64)
    key, first, back = np.unique(np.column_stack([vi, uv]), axis=0, return_index=True, return_inverse=True)
    b64 = lambda a: base64.b64encode(a.tobytes()).decode()
    index = back.ravel()[t]
    out = {
        'span': span,
        'position': b64(np.round(co[key[:, 0]] / span * 32767).astype('<i2')),
        'uv': b64(key[:, 1:].astype('<u2')),
        'index': b64(index.astype('<u4' if len(key) > 65535 else '<u2')),
        'wide': len(key) > 65535,
    }
    if colour is not None:
        out['color'] = b64(np.round(np.clip(colour[key[:, 0]], 0, 1) * 255).astype(np.uint8))
    print(f'{o.name}: {len(key)} đỉnh, {tris} tam giác')
    return out


def leaf_light():
    """Độ sáng từng tấm lá: nắng theo hướng tán, trong tán thì tối. Chia đôi để chứa được phần sáng hơn 1."""
    warm, cool = np.array([1.15, .98, .74]), np.array([.40, .47, .56])
    rows = []
    for _, tile, crown, shade in world.cards:
        sun = max(0, crown.dot(SUN) * .6 + .4)
        rows += [(warm * sun * shade + cool * (.6 + .4 * crown.z)) * (.55 + .45 * shade) * (1.12 if tile == world.PEACH else 1) / 2] * 4
    return np.array(rows)


def paving_tile():
    """Ô gạch đá 4x4 mét, lặp được, có sẵn bóng ở mạch và rêu."""
    n, size = 1024, 4.0
    x, y = np.meshgrid((np.arange(n) + .5) / n * size, (np.arange(n) + .5) / n * size)
    row = np.floor(y).astype(int)
    shift = np.array([0, .7, .25, 1.1])[row]
    along = (x + shift) % size
    edges = np.array([[0, 1.45, 2.6, 4], [0, 1.2, 2.75, 4], [0, 1.6, 2.7, 4], [0, 1.3, 2.5, 4]])[row]
    k = (along[..., None] >= edges[..., 1:3]).sum(-1)
    left, right = np.take_along_axis(edges, k[..., None], 2)[..., 0], np.take_along_axis(edges, k[..., None] + 1, 2)[..., 0]
    sid = row * 7 + k
    u, v = along - left, y - row
    chip = .012 * fbm(u * 7 + sid * 3, v * 7, sid, 4, 3)
    gap = np.minimum(np.minimum(u, right - left - u), np.minimum(v, 1 - v)) + chip
    grain = fbm(u * 9 + sid * 5.3, v * 9, sid * 1.7, 6, 1, .62)
    stain = fbm(u * 1.4 + sid * 2.1, v * 1.4, sid, 4, 7)
    tone = noise(sid * 3.7, 1.2, 0, 5)
    base = np.array([.50, .455, .385]) * (1 + .16 * tone + .2 * grain + .22 * stain)[..., None]
    h = .5 * grain + 1.4 * smooth(.0, .05, gap)
    gy, gx = np.gradient(h, size / n)
    base = base * np.clip(1 + .022 * (gx + .5 * gy), .6, 1.4)[..., None]  # nắng xiên từ trái
    joint = 1 - smooth(.012, .03, gap)
    moss = np.array([.13, .15, .045]) * (1 + .5 * grain)[..., None]
    dirt = np.array([.13, .11, .085])
    mossy = smooth(-.1, .3, fbm(np.sin(x * math.pi / 2) * 1.3, np.cos(x * math.pi / 2) * 1.3 + np.sin(y * math.pi / 2) * 1.5, np.cos(y * math.pi / 2) * 1.5, 4, 14))
    return base * (1 - joint)[..., None] + (dirt * (1 - mossy)[..., None] + moss * mossy[..., None]) * joint[..., None]


# ---------- các phần ----------
def haze(name, near, far, tint):
    """Vật liệu chìm dần vào sương theo khoảng cách."""
    def build(s):
        p = s.position()
        d = s.node('ShaderNodeVectorMath', {0: p}, out='Value', operation='LENGTH')
        up = s.up()
        c = s.mix(rgb('#8d8b83'), rgb('#4d6440'), s.step(.1, .5, s.math('ADD', up, s.math('SUBTRACT', s.noise(p, .06, 7), .5))))
        lit = s.node('ShaderNodeBsdfDiffuse', {0: c if name == 'ridge' else rgb('#2c7f7c')})
        fog = s.node('ShaderNodeEmission', {0: rgb(tint), 1: 1.0})
        s.node('ShaderNodeOutputMaterial', {0: s.node('ShaderNodeMixShader', {0: s.step(near, far, d), 1: lit, 2: fog})})
    return material(name, build)


def panorama(scene, eye, path, w, samples):
    cam = camera(eye, (eye[0] + 1, eye[1], eye[2]), 1, scene)
    cam.data.type = 'PANO'
    cam.data.panorama_type = 'EQUIRECTANGULAR'
    scene.view_settings.view_transform = 'Raw'
    scene.render.image_settings.file_format = 'OPEN_EXR'
    render(scene, path, w, w // 2, samples)
    return pixels(bpy.data.images.load(path))


def run(part):
    scene, groups = world.build()
    if part == 'props':
        o = join(groups['props'], True)
        unwrap_props(o)
        encode(bake(scene, o, 2048, 2048, 56), 'bake-props')
        with open('/tmp/co-tuong-props.json', 'w') as f:
            json.dump(pack(o), f)
    if part == 'hill':
        encode(bake(scene, bpy.data.objects['hill'], 2048, 512, 64), 'bake-hill')
    if part == 'karst':
        rock = join(groups['karst'])
        encode(bake(scene, rock, 2048, 2048, 28), 'bake-karst')
    if part == 'light':
        encode(bake(scene, groups['ground'][0], 832, 880, 64, 'DIFFUSE'), 'light-ground', 80, 4)
        for o in groups['ground']:
            o.hide_render = True
        w = world.WATER
        sea = mesh('sea', [(-100, -50, w), (100, -50, w), (100, 150, w), (-100, 150, w)], [(0, 1, 2, 3)], 'soil')
        sea.data.uv_layers.new(name='bake').data.foreach_set('uv', [0, 0, 1, 0, 1, 1, 0, 1])
        encode(bake(scene, sea, 512, 512, 32, 'DIFFUSE'), 'light-sea', 72, 4)
        encode(paving_tile(), 'paving', 82, 1)
    if part == 'env':
        # Mặt bàn hắt màu gỗ lên quân cờ
        x, y = world.BOARD
        mesh('face', [(-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0)], [(0, 1, 2, 3)], material('honey', lambda s: s.surface(rgb('#b9824a'), 1.0)))
        encode(panorama(scene, (0, 0, 1.4), '/tmp/co-tuong-env.exr', 512, 128), 'env', 90, 4)
    if part == 'sky':
        for g in groups.values():
            for o in g:
                bpy.data.objects.remove(o)
        ridge, sea = haze('ridge', 60, 520, '#f2cfae'), haze('far-sea', 90, 560, '#f6d3b0')
        rng = np.random.default_rng(4)
        for i in range(34):
            a, d = i * 2 * math.pi / 34 + rng.uniform(-.08, .08), rng.uniform(170, 430)
            r = rng.uniform(13, 30) * (.6 + d / 400)
            world.karst(i, math.cos(a) * d, math.sin(a) * d, r, r * rng.uniform(1.6, 2.6)).data.materials[0] = ridge
        w = world.WATER
        mesh('far', [(-3000, -3000, w), (3000, -3000, w), (3000, 3000, w), (-3000, 3000, w)], [(0, 1, 2, 3)], sea)
        encode(panorama(scene, (0, 0, 4), '/tmp/co-tuong-sky.exr', 4096, 24), 'sky', 82)
    if part == 'mesh':
        out = {'leaves': pack(groups['leaves'][0], leaf_light()), 'hill': pack(bpy.data.objects['hill']), 'karst': pack(join(groups['karst']))}
        shrubs = [o for o in groups['land'] if o.name != 'hill']
        o = join(shrubs)
        out['wood'] = pack_plain(o)
        with open('/tmp/co-tuong-props.json') as f:
            out['props'] = json.load(f)
        (ASSETS / 'world.json').write_text(json.dumps(out))


def pack_plain(o):
    """Thân cây ngoài sân: màu gần đúng theo đỉnh, không cần ảnh riêng."""
    me = o.data
    if not me.uv_layers:
        me.uv_layers.new(name='bake')
    n = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('normal', n)
    co = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', co)
    n, co = n.reshape(-1, 3), co.reshape(-1, 3)
    cane = np.zeros(len(me.vertices), bool)
    for p in me.polygons:
        if o.material_slots[p.material_index].name == 'cane':
            cane[list(p.vertices)] = True
    light = np.clip(n @ np.array(SUN), 0, 1)[:, None] * (1.3, 1.05, .76) * .6 + np.array([.26, .3, .36])
    base = np.where(cane[:, None], (.34, .42, .10), (.20, .135, .095)) * (1 + .35 * noise(co[:, 0] * 6, co[:, 1] * 6, co[:, 2] * 3))[:, None]
    return pack(o, base * light)


if len(sys.argv) > 1:
    for name in sys.argv[1:]:
        run(name)
else:
    for name in ('props', 'hill', 'karst', 'light', 'env', 'sky', 'mesh'):
        subprocess.run([sys.executable, __file__, name], check=True)
