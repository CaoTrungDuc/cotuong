"""
Phần Blender của `npm run sculpt`.
  unwrap: trải uv từng tượng và tính độ thoáng bằng Cycles.
  pack:   xếp ảnh của 7 quân thành statue-normal.webp và statue-shade.webp (độ thoáng, độ lồi lõm).
"""
import json
import math
import subprocess
import sys

import numpy as np
from PIL import Image

CELL = 1024
PLAIN = 3  # số khối đầu tiên thuộc phần đế, xem `all` trong bake.ts
folder, stage = sys.argv[1:3]


def unwrap(kind):
    import bpy
    from kit import mesh, reset, material
    scene = reset()
    parts = json.load(open(f'{folder}/{kind}.json'))
    verts, faces = [], []
    for part in parts:
        base = len(verts)
        p = np.array(part['points']).reshape(-1, 3)
        verts += [(x, -z, y) for x, y, z in p]  # trục y của game hướng lên
        faces += [tuple(base + i for i in f) for f in np.array(part['faces'], int).reshape(-1, 3)]
    o = mesh('statue', verts, faces, material('plain', lambda s: s.surface((1, 1, 1, 1))))
    assert len(o.data.polygons) == len(faces)
    o.data.uv_layers.new(name='detail')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.003, area_weight=0)
    bpy.ops.object.mode_set(mode='OBJECT')
    # Đế tròn chỉ cần ít điểm ảnh, thu nhỏ rồi xếp lại để nhường chỗ cho tượng
    uv = np.empty(len(o.data.loops) * 2, np.float32)
    o.data.uv_layers.active.data.foreach_get('uv', uv)
    base = sum(len(p['faces']) for p in parts[:PLAIN])
    uv[:base * 2] *= .3
    o.data.uv_layers.active.data.foreach_set('uv', uv)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=False, margin=.003)
    bpy.ops.object.mode_set(mode='OBJECT')
    o.data.uv_layers.active.data.foreach_get('uv', uv)
    uv.tofile(f'{folder}/{kind}.uv')

    # Mặt bàn che ánh sáng từ dưới lên
    mesh('floor', [(-3, -3, 0), (3, -3, 0), (3, 3, 0), (-3, 3, 0)], [(0, 1, 2, 3)], 'soil')
    image = bpy.data.images.new('ao', CELL, CELL)
    tree = o.material_slots[0].material.node_tree
    node = tree.nodes.new('ShaderNodeTexImage')
    node.image = image
    tree.nodes.active = node
    world = bpy.data.worlds.new('w')
    scene.world = world
    world.light_settings.distance = .45
    scene.cycles.samples = 48
    scene.render.bake.margin = 6
    bpy.ops.object.bake(type='AO')
    a = np.empty(CELL * CELL * 4, np.float32)
    image.pixels.foreach_get(a)
    np.save(f'{folder}/{kind}.ao.npy', (a.reshape(CELL, CELL, 4)[..., 0] * 255).astype(np.uint8))
    print(f'quân {kind}: trải {len(faces)} mặt')


def spread(a, known):
    """Loang màu ra khe giữa các mảnh uv để mipmap không lem."""
    a, w = a.astype(float) * known[..., None], known.astype(float)
    out, seen = a.copy(), w.copy()
    for r in (1, 1, 2, 4, 8, 16):
        for ax in (0, 1):
            out = out + np.roll(out, r, ax) + np.roll(out, -r, ax)
            seen = seen + np.roll(seen, r, ax) + np.roll(seen, -r, ax)
        top = np.maximum(seen, 1e-9)[..., None]
        fill = out / top
        out, seen = np.where(known[..., None], a, fill), np.where(known, 1.0, np.minimum(seen, 1))
    return out


def pack():
    from kit import ASSETS
    normal = np.full((CELL * 2, CELL * 4, 3), 128, np.uint8)
    shade = np.full((CELL * 2, CELL * 4, 3), 128, np.uint8)
    for i in range(7):
        s = (slice(i // 4 * CELL, (i // 4 + 1) * CELL), slice(i % 4 * CELL, (i % 4 + 1) * CELL))
        a = np.fromfile(f'{folder}/{i + 1}.rgba', np.uint8).reshape(CELL, CELL, 4)
        ao = np.load(f'{folder}/{i + 1}.ao.npy')
        a = spread(a, a[..., 3] > 0)
        normal[s] = a[..., :3].clip(0, 255)
        shade[s] = np.dstack([ao, a[..., 3], ao * 0 + 128]).clip(0, 255)
    # Hàng 0 của ảnh là v = 1 trong WebGL (flipY), nên lật lại
    Image.fromarray(normal[::-1]).save(ASSETS / 'statue-normal.webp', quality=88, method=6)
    Image.fromarray(shade[::-1]).resize((CELL * 2, CELL)).save(ASSETS / 'statue-shade.webp', quality=84, method=6)


if stage == 'unwrap':
    for kind in range(1, 8):
        subprocess.run([sys.executable, __file__, folder, f'one{kind}'], check=True)
elif stage.startswith('one'):
    unwrap(int(stage[3:]))
else:
    pack()
