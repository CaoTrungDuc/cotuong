"""Bốn cụm lá render sẵn (nền trong suốt) để dán lên các tấm lá trong game: tùng, đào, bụi, trúc."""
import math
import random

import bpy
import numpy as np
from mathutils import Matrix, Vector
from PIL import Image

from kit import ASSETS, camera, curve, material, mesh, reset, rgb, tube

random.seed(5)


def leaves(name, items, shape, dark, light, translucent=0.35):
    """items: (vị trí, hướng, pháp tuyến, cỡ). shape: đa giác của một lá, trục y dọc lá."""
    verts, faces, tint = [], [], []
    for at, along, face, size in items:
        along = along.normalized()
        side = along.cross(face).normalized()
        up = side.cross(along)
        base = len(verts)
        k = random.random()
        for x, y, z in shape:
            verts.append(at + (side * x + along * y + up * z) * size)
            tint.append(k)
        faces.append(tuple(range(base, base + len(shape))))

    def build(s):
        a = s.node('ShaderNodeAttribute', attribute_name='tint', out='Fac')
        c = s.mix(rgb(dark), rgb(light), a)
        d = s.node('ShaderNodeBsdfPrincipled', {'Base Color': c, 'Roughness': 0.55})
        t = s.node('ShaderNodeBsdfTranslucent', {0: c})
        s.node('ShaderNodeOutputMaterial', {0: s.node('ShaderNodeMixShader', {0: translucent, 1: d, 2: t})})

    o = mesh(name, verts, faces, material(name, build), False)
    o.data.attributes.new('tint', 'FLOAT', 'POINT').data.foreach_set('value', tint)


def away(spread=1.0):
    return Vector((random.uniform(-1, 1), random.uniform(-1, 1), random.uniform(-1, 1) * spread)).normalized()


def twigs(count, reach, seed, droop=0.0):
    """Cành con toả từ tâm, trả về các điểm dọc cành."""
    random.seed(seed)
    spots = []
    for i in range(count):
        a = i * 2 * math.pi / count + random.uniform(-0.3, 0.3)
        r = reach * random.uniform(0.75, 1)
        end = Vector((math.cos(a) * r, math.sin(a) * r, random.uniform(-0.1, 0.25) - droop))
        mid = end * 0.5 + Vector((random.uniform(-0.1, 0.1), random.uniform(-0.1, 0.1), 0.1))
        pts, rad = curve([(0, 0, 0, 0.022), (*mid, 0.014), (*end, 0.005)], 9)
        tube('twig', pts, rad, 'bark', 6)
        spots += [(Vector(p), (Vector(pts[min(k + 1, 8)]) - Vector(pts[k - 1])).normalized()) for k, p in enumerate(pts) if k > 1]
    return spots


def pine():
    needle = [(-0.012, 0, 0), (0.012, 0, 0), (0.002, 1, 0)]
    items = []
    for p, d in twigs(11, 0.86, 3):
        for _ in range(120):
            along = (away(0.8) + d * 0.7 + Vector((0, 0, 0.35))).normalized()
            items.append((p + away() * 0.05, along, away(), random.uniform(0.13, 0.21)))
    leaves('needle', items, needle, '#1d3a1c', '#7fa045', 0.2)


def peach():
    petal = [(0, 0, 0), (0.42, 0.35, 0.1), (0.5, 0.75, 0.22), (0.18, 1, 0.3), (-0.18, 1, 0.3), (-0.5, 0.75, 0.22), (-0.42, 0.35, 0.1)]
    petals, hearts, young = [], [], []
    for p, d in twigs(9, 0.86, 8):
        for _ in range(9):
            face = (away() + Vector((0, 0, 0.9))).normalized()
            at = p + away() * 0.11
            side = face.orthogonal().normalized()
            size = random.uniform(0.055, 0.085)
            for k in range(5):
                petals.append((at, Matrix.Rotation(k * 2 * math.pi / 5, 3, face) @ side, face, size))
            hearts += [(at + face * 0.012, Matrix.Rotation(k * 1.05, 3, face) @ side, face, size * 0.4) for k in range(6)]
        young.append((p, (d + away() * 0.6), away(), 0.13))
    leaves('petal', petals, petal, '#e0668a', '#ffd3dd', 0.45)
    leaves('heart', hearts, [(-0.12, 0, 0), (0.12, 0, 0), (0.12, 1, 0.8), (-0.12, 1, 0.8)], '#a81f3f', '#ffd35e', 0)
    leaves('young', young, [(0, 0, 0), (0.16, 0.4, 0.05), (0, 1, 0), (-0.16, 0.4, 0.05)], '#6f8a2c', '#a9b955')


LEAF = [(0, 0, 0), (0.2, 0.25, 0.04), (0.24, 0.5, 0.05), (0.13, 0.8, 0.03), (0, 1, 0), (-0.13, 0.8, 0.03), (-0.24, 0.5, 0.05), (-0.2, 0.25, 0.04)]


def shrub():
    items = []
    for p, d in twigs(12, 0.84, 13):
        items += [(p + away() * 0.05, d * 0.5 + away(), away() + Vector((0, 0, 1.2)), random.uniform(0.13, 0.22)) for _ in range(13)]
    leaves('shrub', items, LEAF, '#1f3d17', '#8aa03c')


def bamboo():
    items = []
    for p, d in twigs(10, 0.72, 21, 0.1):
        items += [(p + away() * 0.03, d * 0.9 + away() * 0.75, away() + Vector((0, 0, 1.4)), random.uniform(0.24, 0.36)) for _ in range(7)]
    leaves('bamboo', items, [(x * 0.42, y, z) for x, y, z in LEAF], '#3f6a24', '#b9c55a')


tiles = []
for i, grow in enumerate((pine, peach, shrub, bamboo)):
    scene = reset()
    grow()
    scene.render.film_transparent = True
    scene.render.image_settings.color_mode = 'RGBA'
    from kit import add_sun, sky
    add_sun(2.6)
    sky(1.0)
    cam = camera((0, 0, 5), (0, 0, 0), 0.5, scene)
    cam.data.type, cam.data.ortho_scale = 'ORTHO', 2.0
    render_to = f'/tmp/co-tuong-leaf-{i}.png'
    from kit import render
    render(scene, render_to, 512, 512, 48)
    tiles.append(Image.open(render_to).convert('RGBA'))

sheet = Image.new('RGBA', (1024, 1024))
for i, tile in enumerate(tiles):
    a = np.asarray(tile).astype(float)
    # Loang màu lá ra vùng trong suốt để mép lá không viền đen khi thu nhỏ
    colour, weight = a[..., :3] * (a[..., 3:] / 255), a[..., 3:] / 255
    fill, seen = colour.copy(), weight.copy()
    for r in (1, 2, 4, 8, 16, 32):
        for ax in (0, 1):
            fill += np.roll(fill, r, ax) + np.roll(fill, -r, ax)
            seen += np.roll(seen, r, ax) + np.roll(seen, -r, ax)
    spread = fill / np.maximum(seen, 1e-6)
    out = np.dstack([np.where(weight > 0.5, a[..., :3], spread), a[..., 3]]).clip(0, 255).astype(np.uint8)
    sheet.paste(Image.fromarray(out, 'RGBA'), (i % 2 * 512, i // 2 * 512))
sheet.save(ASSETS / 'leaves.webp', quality=86, exact=True, method=6)
