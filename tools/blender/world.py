"""
Dựng sân đá, bàn, cây và vịnh núi đá vôi. `build()` trả về các nhóm vật thể;
bake.py dùng chúng để nướng ánh sáng rồi xuất cho game. Trục y hướng ra xa người chơi.
"""
import math
import random

import bpy
import numpy as np
from mathutils import Vector

from kit import (ASSETS, SUN, add_sun, block, boulder, curve, fbm, lathe, mat, material, mesh, noise, reset, rgb, sheet, sky, smooth, tube)

GROUND, WATER = -1.0, -14.0
TERRACE = (8.7, 9.2)  # nửa bề rộng, nửa chiều sâu
BOARD = (5.12, 5.62)
PINE, PEACH, SHRUB, BAMBOO = range(4)

cards = []  # (4 góc, ô ảnh, pháp tuyến tán, độ che)


def card(at, normal, size, tile, crown, shade):
    n = Vector(normal).normalized()
    a = n.orthogonal().normalized()
    spin = random.uniform(0, 2 * math.pi)
    u = a * math.cos(spin) + n.cross(a) * math.sin(spin)
    v = n.cross(u)
    s = size / 2
    cards.append(([Vector(at) + (u * x + v * y) * s for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))], tile, Vector(crown).normalized(), shade))


def tuft(at, radius, count, size, tile, flat=0.45, lift=0.9):
    """Tán lá: các tấm lá rải trên nửa trên một khối bầu dục, trong tối ngoài sáng."""
    for i in range(count):
        t = random.uniform(0, 2 * math.pi)
        h = random.uniform(-0.35, 1)
        r = math.sqrt(max(0, 1 - h * h)) * random.uniform(0.55, 1)
        d = Vector((math.cos(t) * r, math.sin(t) * r, h))
        p = Vector(at) + Vector((d.x * radius, d.y * radius, d.z * radius * flat))
        n = Vector((d.x, d.y, lift + max(0, h))) + Vector((random.uniform(-.35, .35), random.uniform(-.35, .35), 0))
        card(p, n, size * random.uniform(0.8, 1.2), tile, d + Vector((0, 0, 0.5)), 0.5 + 0.5 * smooth(-0.35, 0.8, h))


def pine_tree(x, y, z, s=1.0, lean=1.0):
    pts = [(0, 0, -0.2, .34), (.1 * lean, .05, .5, .27), (.55 * lean, .1, 1.3, .22), (.25 * lean, 0, 2.2, .18), (-.45 * lean, -.1, 2.9, .14), (-.35 * lean, 0, 3.7, .09), (0, 0, 4.2, .04)]
    p, r = curve([(a * s, b * s, c * s, d * s) for a, b, c, d in pts], 34)
    tube('pine', p + (x, y, z), r, 'bark', 14, 0.35, 3)
    for k, (dx, dy, dz, size) in ((9, (-1.35, -.35, .25, 1.0)), (13, (1.4, -.1, .2, .95)), (17, (.4, 1.2, .3, .85)), (20, (-1.55, .2, .25, .95)), (23, (.9, -.75, .3, .8)), (27, (-.7, .9, .25, .75)), (33, (0, 0, .1, .85))):
        a = p[k]
        end = a + np.array([dx, dy, dz]) * s
        if dx or dy:
            q, w = curve([(*a, r[k] * .55), (*(a * .5 + end * .5 + (0, 0, .12 * s)), .07 * s), (*end, .03 * s)], 10)
            tube('bough', q + (x, y, z), w, 'bark', 8, 0.3, k)
        tuft(end + (x, y, z + .05 * s), size * s, 26, 1.15 * s, PINE, .32, 2.2)


def peach_tree(x, y, z, s=1.0):
    p, r = curve([(0, 0, -.2, .3 * s), (-.12 * s, 0, .5 * s, .22 * s), (.12 * s, .05, 1.2 * s, .18 * s), (.05 * s, 0, 1.7 * s, .15 * s)], 16)
    tube('peach', p + (x, y, z), r, 'bark', 12, 0.4, 9)
    top = p[-1]
    for i in range(8):
        a = i * 2 * math.pi / 8 + random.uniform(-.25, .25)
        reach, rise = random.uniform(1.0, 1.7) * s, random.uniform(.7, 1.9) * s
        end = top + np.array([math.cos(a) * reach, math.sin(a) * reach, rise])
        mid = top * .45 + end * .55 + np.array([0, 0, -.18 * s])
        q, w = curve([(*(p[-3 - i % 4]), .11 * s), (*mid, .07 * s), (*end, .025 * s)], 12)
        tube('bough', q + (x, y, z), w, 'bark', 8, 0.35, i)
        tuft(end + (x, y, z), .75 * s, 17, 1.05 * s, PEACH, .75, .7)
        tuft(q[7] + (x, y, z + .15), .5 * s, 7, .85 * s, PEACH, .7, .7)
    tuft(top + (x, y, z + 1.7 * s), .9 * s, 16, 1.1 * s, PEACH, .7, .9)


def bamboo_grove(x, y, z, count, spread):
    for i in range(count):
        a, d = random.uniform(0, 6.28), math.sqrt(random.random()) * spread
        bx, by, h = x + math.cos(a) * d, y + math.sin(a) * d * 1.5, random.uniform(4.2, 6.2)
        lean = Vector((random.uniform(-.5, .5), random.uniform(-.5, .5), 0))
        pts = [(bx + lean.x * t * t, by + lean.y * t * t, z + h * t) for t in np.linspace(0, 1, 15)]
        # Lóng trúc: thắt ở đốt
        rows, radii = [], []
        for k, p in enumerate(pts):
            rows += [(p[0], p[1], p[2] - .02), p]
            radii += [.055 * (1 - .5 * k / 15), .066 * (1 - .5 * k / 15)]
        tube('cane', rows, radii, 'cane', 7)
        for k in range(6, 15):
            for _ in range(2):
                b = random.uniform(0, 6.28)
                card(Vector(pts[k]) + Vector((math.cos(b) * .4, math.sin(b) * .4, 0)), (math.cos(b) * .5, math.sin(b) * .5, 1.1), 1.25, BAMBOO, (math.cos(b), math.sin(b), .6), .55 + .45 * k / 14)


def unwrap(o, rows, cols, u, v, w, h):
    """Trải lưới hàng x cột thành một ô chữ nhật trên ảnh, chừa mép."""
    m = .006
    at = [(u + m * w + c / (cols - 1) * w * (1 - 2 * m), v + m * h + r / (rows - 1) * h * (1 - 2 * m)) for r in range(rows) for c in range(cols)]
    loops = np.empty(len(o.data.loops), int)
    o.data.loops.foreach_get('vertex_index', loops)
    o.data.uv_layers.new(name='bake').data.foreach_set('uv', np.array(at)[loops].ravel())


def lantern(x, y, s=1.0):
    z = GROUND
    P = lambda prof: [(r * s, h * s) for r, h in prof]
    lathe('lamp-foot', P([(.42, 0), (.42, .12), (.34, .18), (.2, .26), (.15, .34), (.14, .82), (.2, .9), (.33, 1.0), (.36, 1.08), (.3, 1.1)]), (x, y, z), 'carved', sides=8)
    lathe('lamp-glow', P([(.18, 1.1), (.18, 1.46)]), (x, y, z), 'lamp', sides=6)
    for i in range(6):
        a = i * math.pi / 3
        block('lamp-post', (.07 * s, .07 * s, .38 * s), (x + math.cos(a) * .23 * s, y + math.sin(a) * .23 * s, z + 1.28 * s), 'carved', .01, a)
    # Mái sáu góc vểnh
    verts, n, rows = [], 36, [(.5, 1.47, .1), (.52, 1.53, .13), (.36, 1.62, .04), (.2, 1.75, .01), (.09, 1.86, 0), (.07, 1.94, 0), (.11, 2.0, 0), (.08, 2.09, 0), (.01, 2.17, 0)]
    for r, h, lift in rows:
        for j in range(n):
            a = j * 2 * math.pi / n
            c = max(0, math.cos(6 * a)) ** 3
            verts.append((x + math.cos(a) * r * s * (1 + .12 * c * lift * 8), y + math.sin(a) * r * s * (1 + .12 * c * lift * 8), z + (h + lift * c) * s))
    mesh('lamp-roof', verts, sheet(len(rows), n, True) + [tuple(range(n))[::-1]], 'carved')


def balustrade():
    hx, hy = TERRACE[0] - .3, TERRACE[1] - .3
    runs = [((-hx, hy), (hx, hy), 7), ((-hx, -hy), (-hx, hy), 7), ((hx, -hy), (hx, hy), 7)]
    seen = set()
    for (ax, ay), (bx, by), n in runs:
        for i in range(n + 1):
            px, py = ax + (bx - ax) * i / n, ay + (by - ay) * i / n
            if (round(px, 2), round(py, 2)) not in seen:
                seen.add((round(px, 2), round(py, 2)))
                block('post', (.34, .34, 1.0), (px, py, GROUND + .5), 'carved', .035)
                lathe('bud', [(.19, 0), (.2, .05), (.11, .09), (.12, .13), (.2, .22), (.19, .33), (.1, .45), (.01, .54)], (px, py, GROUND + 1.0), 'carved', 12)
            if i == n:
                continue
            qx, qy = ax + (bx - ax) * (i + 1) / n, ay + (by - ay) * (i + 1) / n
            length, turn = math.hypot(qx - px, qy - py), math.atan2(qy - py, qx - px)
            cx, cy = (px + qx) / 2, (py + qy) / 2
            block('rail', (length, .22, .13), (cx, cy, GROUND + .84), 'carved', .03, turn)
            block('sill', (length, .24, .14), (cx, cy, GROUND + .12), 'carved', .03, turn)
            block('panel', (length - .3, .09, .36), (cx, cy, GROUND + .36), 'carved', .02, turn)
            for t in (-.32, 0, .32):
                block('knob', (.16, .13, .24), (cx + math.cos(turn) * t * length, cy + math.sin(turn) * t * length, GROUND + .67), 'carved', .04, turn)


def table():
    """Thân bàn: mặt dày, thắt eo, diềm lượn và bốn chân quỳ. Mặt trên do board-*.webp lo."""
    x, y = BOARD
    block('slab', (x * 2, y * 2, .3), (0, 0, -.156), 'ebony', .025)
    block('waist', (x * 2 - .5, y * 2 - .5, .16), (0, 0, -.37), 'ebony', .01)
    block('brass', (x * 2 - .46, y * 2 - .46, .035), (0, 0, -.37), 'brass', .005)
    block('apron', (x * 2 - .12, y * 2 - .12, .2), (0, 0, -.54), 'ebony', .05)
    for sx in (-1, 1):
        for sy in (-1, 1):
            at = Vector((sx * (x - .42), sy * (y - .42), 0))
            out = Vector((sx, sy, 0)).normalized()
            p, r = curve([(*(at + out * .1).xy, -.5, .34), (*(at + out * .2).xy, -.68, .29), (*(at + out * .08).xy, -.86, .19), (*(at + out * .24).xy, GROUND + .03, .22)], 14)
            tube('leg', p, r, 'ebony', 16)


def furniture():
    # Lư đồng ba chân ở cuối sân
    lathe('urn', [(.18, .4), (.42, .5), (.56, .72), (.55, .92), (.42, 1.02), (.42, 1.08), (.52, 1.14), (.52, 1.19), (.44, 1.2), (.4, 1.1), (.05, 1.06)], (0, 7.5, GROUND), 'bronze', 32)
    for i in range(3):
        a = i * 2.094 + math.pi / 2
        p, r = curve([(math.cos(a) * .3, math.sin(a) * .3, .56, .13), (math.cos(a) * .46, math.sin(a) * .46, .3, .1), (math.cos(a) * .42, math.sin(a) * .42, 0, .08)], 8)
        tube('urn-leg', p + (0, 7.5, GROUND), r, 'bronze', 10)
    for sx in (-1, 1):
        p, r = curve([(sx * .5, 0, .95, .05), (sx * .74, 0, 1.12, .05), (sx * .72, 0, 1.4, .05), (sx * .5, 0, 1.42, .045), (sx * .46, 0, 1.18, .05)], 14)
        tube('urn-ear', p + (0, 7.5, GROUND), r, 'bronze', 8)
    lathe('urn-base', [(.72, 0), (.72, .07), (.64, .1)], (0, 7.5, GROUND - .02), 'carved', sides=8)

    # Bàn trà bên phải
    tx, ty = 7.0, .4
    block('tea-top', (1.5, 2.3, .09), (tx, ty, GROUND + .78), 'walnut', .03)
    for sx in (-1, 1):
        for sy in (-1, 1):
            block('tea-leg', (.11, .11, .76), (tx + sx * .6, ty + sy * 1.0, GROUND + .38), 'walnut', .02)
    block('tray', (.95, 1.35, .05), (tx, ty + .1, GROUND + .85), 'lacquer', .02)
    pot = (tx + .05, ty + .35, GROUND + .87)
    lathe('pot', [(.1, 0), (.2, .03), (.27, .13), (.25, .25), (.14, .33), (.15, .345), (.08, .38), (.03, .4), (.045, .44), (.01, .47)], pot, 'clay', 28)
    p, r = curve([(.22, 0, .1, .05), (.36, 0, .17, .035), (.42, 0, .3, .025)], 8)
    tube('spout', p + pot, r, 'clay', 8)
    p, r = curve([(-.2, 0, .26, .025), (-.38, 0, .27, .025), (-.38, 0, .11, .025), (-.24, 0, .08, .025)], 12)
    tube('handle', p + pot, r, 'clay', 8)
    for cx, cy in ((.25, -.2), (-.12, -.28), (.1, -.45), (-.28, -.02)):
        lathe('cup', [(.05, 0), (.06, .02), (.095, .11), (.085, .11), (.05, .03)], (tx + cx, ty + cy, GROUND + .875), 'blueware', 16)

    # Chậu cảnh và đôn sứ
    for x, y, m, s in ((-7.0, .9, 'celadon', 1.0), (-7.1, -5.9, 'clay', 1.05), (7.1, -5.9, 'clay', 1.05), (-2.9, 7.7, 'celadon', .8), (2.9, 7.7, 'celadon', .8)):
        lathe('planter', [(r * s, h * s) for r, h in ((.36, 0), (.4, .06), (.52, .3), (.6, .6), (.68, .68), (.68, .75), (.6, .75), (.57, .68))], (x, y, GROUND), m, 36)
        lathe('mould', [(.58 * s, .66 * s), (.3 * s, .72 * s), (.02, .74 * s)], (x, y, GROUND), 'soil', 20)
    pine_tree(-7.0, .9, GROUND + .75, .42)
    tuft((-7.1, -5.9, GROUND + 1.2), .72, 24, .95, SHRUB, .8)
    tuft((7.1, -5.9, GROUND + 1.2), .72, 24, .95, SHRUB, .8)
    tuft((-2.9, 7.7, GROUND + .95), .55, 16, .8, SHRUB, .7)
    tuft((2.9, 7.7, GROUND + .95), .55, 16, .8, SHRUB, .7)
    for x, y in ((6.9, 2.6), (6.9, -1.8)):
        lathe('stool', [(.3, 0), (.34, .02), (.34, .09), (.31, .11), (.42, .27), (.45, .4), (.42, .53), (.31, .69), (.34, .71), (.34, .78), (.32, .8), (.28, .8), (.27, .78), (.02, .78)], (x, y, GROUND), 'celadon', 32)


def garden():
    for s, x in ((-1, -7.0), (1, 7.0)):
        y = 7.35
        rim = [(1.45, 0), (1.45, .2), (1.36, .26), (1.22, .26), (1.2, .12)]
        lathe('bed', rim, (x, y, GROUND - .02), 'carved', 40)
        lathe('bed-soil', [(1.24, .15), (.7, .27), (.02, .32)], (x, y, GROUND), 'soil', 32)
        for i in range(5):
            a = i * 1.3 + (1 if s > 0 else 2.2)
            boulder('pebble', (x + math.cos(a) * .85, y + math.sin(a) * .85, GROUND + .28), random.uniform(.16, .34), i + 10 * s, squash=.75, detail=3)
        for i in range(5):
            a = i * 1.27 + .6
            tuft((x + math.cos(a) * .95, y + math.sin(a) * .95, GROUND + .33), .26, 5, .5, SHRUB, .7)
    peach_tree(-7.0, 7.35, GROUND + .2, 1.12)
    pine_tree(7.0, 7.35, GROUND + .2, .92, -1)
    lantern(-4.75, 7.45, .82)
    lantern(4.75, 7.45, .82)
    lantern(-6.9, -2.4, .9)
    lantern(6.9, -3.7, .9)


def terrace():
    x, y = TERRACE
    block('curb', (x * 2 + .1, y * 2 + .1, .5), (0, 0, GROUND - .262), 'stone', .06)
    # Bậc thang phía trước
    for i in range(6):
        block('step', (4.4, .5, .24), (0, -y - .25 - i * .42, GROUND - .13 - i * .2), 'stone', .03)


def hill():
    n, rows = 150, 44
    a = np.linspace(0, 2 * math.pi, n)
    verts = []
    for i in range(rows):
        t = i / (rows - 1)
        # Từ mép sân toả ra thành sườn đồi, rồi vách dựng xuống nước
        box = 1 / np.maximum(np.abs(np.cos(a)) / (TERRACE[0] - .3), np.abs(np.sin(a)) / (TERRACE[1] - .3))
        far = 19 + 5 * fbm(np.cos(a) * 1.3, np.sin(a) * 1.3, 2, 4, 6)
        r = box + (far - box) * t ** .9
        x, y = np.cos(a) * r, np.sin(a) * r
        z = GROUND - .55 - 2.6 * smooth(0, .5, t) - 11.5 * smooth(.42, 1, t) + 1.5 * fbm(x * .3, y * .3, 0, 5, 8) * smooth(0, .25, t)
        verts += list(zip(x, y, z))
    o = mesh('hill', verts, [f[::-1] for f in sheet(rows, n, False)], 'cliff')
    unwrap(o, rows, n, 0, 0, 1, 1)
    # Bụi rậm phủ sườn
    for _ in range(150):
        b, d = random.uniform(0, 6.283), random.uniform(.7, 5.5)
        edge = 1 / max(abs(math.cos(b)) / TERRACE[0], abs(math.sin(b)) / TERRACE[1])
        x, y = math.cos(b) * (edge + d), math.sin(b) * (edge + d)
        z = GROUND - .5 - 2.6 * float(smooth(0, .5, d / 11))
        tuft((x, y, z), random.uniform(.7, 1.2), 7, random.uniform(1.5, 2.2), SHRUB, .6, .8)
    bamboo_grove(-11.3, 2.5, GROUND - 1.4, 24, 1.5)
    bamboo_grove(11.6, 4.5, GROUND - 1.4, 22, 1.5)
    pine_tree(-12.2, -5, GROUND - 1.6, 1.1)
    peach_tree(12.0, -3.5, GROUND - 1.6, 1.3)
    pine_tree(11.4, 11.5, GROUND - 2.6, 1.2, -1)
    pine_tree(-11.0, 12, GROUND - 2.6, 1.15)


KARSTS = [(-17, 34, 5.5, 17), (-30, 45, 8, 24), (4, 47, 6, 15), (17, 38, 5, 19), (31, 52, 9, 26), (-5, 70, 8, 23), (-46, 22, 8, 21), (44, 20, 7.5, 22),
          (30, 22, 4, 13), (-29, 15, 3.6, 12), (-38, -8, 6, 17), (40, -12, 6.5, 18), (-52, 66, 11, 30), (57, 74, 12, 31), (19, 92, 11, 27)]


def karst(i, x, y, r, h):
    """Đảo đá vôi: vách dựng, ngấn nước lõm, đỉnh tròn mọc cây. Chỉ dựng nửa quay về phía sân."""
    n, rows = 54, 42
    a = math.atan2(-y, -x) + np.linspace(-2.05, 2.05, n)
    blunt, taper = 3.2 + 2.4 * (i * .618 % 1), .04 + .2 * (i * .382 % 1)
    lean = np.array([math.cos(i * 2.4), math.sin(i * 2.4)]) * .16 * r
    verts = []
    for k in range(rows):
        t = 1 - (1 - k / (rows - 1)) ** 1.6
        body = (1 - t ** blunt) ** .55 * (1 - taper * t)
        # Ngấn nước lõm vào, rồi các bậc thềm so le theo tầng đá
        body *= .82 + .18 * smooth(.02, .09, t)
        # Lấy nhiễu theo vị trí trong khối, không theo hướng, để đỉnh không túm thành nếp
        cx, cy = np.cos(a), np.sin(a)
        px, py, pz = cx * body + i * 5, cy * body, t * h / r
        ledge = np.abs(((t * 5 + .8 * fbm(cx * 1.4 + i, cy * 1.4, 0, 2, i + 30)) % 1) - .5) * 2
        lobes = 1 + .42 * fbm(px * 1.3, py * 1.3, pz * .9, 3, i) + .3 * fbm(px * 3.2, py * 3.2, pz * 1.5, 4, i + 50)
        lobes -= .2 * (1 - np.abs(noise(px * 4.5, py * 4.5, pz * .7, i + 70))) ** 4 + .07 * (1 - ledge) ** 2 * smooth(.08, .2, t)
        rr = r * body * lobes
        tall = h * (1 + .5 * fbm(cx * body * 1.6 + i * 2, cy * body * 1.6, 0, 3, i + 9) * smooth(.35, 1, t))
        verts += list(zip(x + cx * rr + lean[0] * t * t, y + cy * rr * .85 + lean[1] * t * t, WATER - .6 + t * tall))
    o = mesh('karst', verts, sheet(rows, n, False), 'cliff')
    unwrap(o, rows, n, i % 4 / 4, i // 4 / 4, .25, .25)
    return o


def paving():
    """Mặt sân, toạ độ ảnh lát theo mét để dùng chung một ô gạch lặp lại."""
    x, y = TERRACE
    me = bpy.data.meshes.new('ground')
    me.from_pydata([(-x, -y, GROUND), (x, -y, GROUND), (x, y, GROUND), (-x, y, GROUND)], [], [(0, 1, 2, 3)])
    uv = me.uv_layers.new(name='light')
    uv.data.foreach_set('uv', [0, 0, 1, 0, 1, 1, 0, 1])

    def look(s):
        p = s.position()
        s.surface(s.mix(rgb('#7f786b'), rgb('#b3a994'), s.noise(p, 1.2, 6)), .9)
    me.materials.append(material('paving', look))
    o = bpy.data.objects.new('ground', me)
    bpy.context.scene.collection.objects.link(o)
    return o


def extra_materials():
    material('ebony', lambda s: s.surface(s.mix(rgb('#1f0c08'), rgb('#5a2a1a'), s.step(.35, .7, s.noise(s.scaled(s.position(), (1.2, 1.2, 14)), 1.5, 6, 1.2))), .3))
    material('brass', lambda s: s.surface(rgb('#d9a441'), .45, metal=.35))
    material('bronze', lambda s: s.surface(s.mix(rgb('#4a3a22'), rgb('#4f8a78'), s.step(.45, .68, s.noise(s.position(), 4, 7))), .5, metal=.2))
    material('cane', lambda s: s.surface(s.mix(rgb('#5f7f34'), rgb('#a9b45a'), s.noise(s.position(), 1.5, 3)), .5))


def leaf_mesh():
    verts, uvs = [], []
    for quad, tile, _, _ in cards:
        u, v = tile % 2 * .5, .5 - tile // 2 * .5
        verts += [tuple(q) for q in quad]
        uvs += [u + .004, v + .004, u + .496, v + .004, u + .496, v + .496, u + .004, v + .496]
    me = bpy.data.meshes.new('leaves')
    me.from_pydata(verts, [], [tuple(range(i, i + 4)) for i in range(0, len(verts), 4)])
    me.uv_layers.new(name='uv').data.foreach_set('uv', uvs)

    def look(s):
        t = s.node('ShaderNodeTexImage', image=bpy.data.images.load(str(ASSETS / 'leaves.webp')))
        c = s.node('ShaderNodeBsdfTranslucent', {0: t})
        d = s.node('ShaderNodeBsdfDiffuse', {0: t})
        lit = s.node('ShaderNodeMixShader', {0: .35, 1: d, 2: c})
        clear = s.node('ShaderNodeBsdfTransparent')
        s.node('ShaderNodeOutputMaterial', {0: s.node('ShaderNodeMixShader', {0: t.node.outputs['Alpha'], 1: clear, 2: lit})})
    me.materials.append(material('leaves', look))
    o = bpy.data.objects.new('leaves', me)
    bpy.context.scene.collection.objects.link(o)
    return o


def build():
    random.seed(11)
    scene = reset()
    extra_materials()
    add_sun()
    sky(1.0)
    groups = {}

    def group(name, *makers):
        before = set(bpy.data.objects)
        for make in makers:
            make()
        groups[name] = [o for o in bpy.data.objects if o not in before]

    group('props', table, balustrade, furniture, garden, terrace)
    group('land', hill)
    group('karst', lambda: [karst(i, *k) for i, k in enumerate(KARSTS)])
    group('ground', paving)
    group('leaves', leaf_mesh)
    return scene, groups
