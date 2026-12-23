"""
Mặt bàn cờ: gỗ vàng, nét khắc, cung ghép gỗ màu, sông đổ nhựa màu ngọc, viền gỗ mun khảm đồng.
Ghi ra ba ảnh: màu, pháp tuyến, và (độ thoáng, độ nhám, độ kim loại).
"""
import io, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from fontTools.ttLib import TTFont

sys.path.insert(0, str(Path(__file__).parent))
from noise import fbm, noise, smooth

ASSETS = Path(__file__).parents[2] / 'src' / 'assets'
PPU = 200  # điểm ảnh trên một đơn vị bàn cờ
HALF_X, HALF_Z, FRAME = 4.62, 5.12, 0.5  # khớp src/view/layout.ts
W, H = round((HALF_X + FRAME) * 2 * PPU), round((HALF_Z + FRAME) * 2 * PPU)
RIVER = 0.36
SS = 2  # vẽ nét ở cỡ gấp đôi rồi thu nhỏ cho mịn

X, Z = np.meshgrid((np.arange(W) + 0.5) / PPU - W / PPU / 2, (np.arange(H) + 0.5) / PPU - H / PPU / 2)


def ink(paint):
    """Vẽ mặt nạ bằng đơn vị bàn cờ, trả về mảng 0 đến 1."""
    image = Image.new('L', (W * SS, H * SS), 0)
    draw = ImageDraw.Draw(image)
    k = PPU * SS
    to = lambda p: ((p[0] + W / PPU / 2) * k, (p[1] + H / PPU / 2) * k)

    def line(points, width):
        pts = [to(p) for p in points]
        draw.line(pts, fill=255, width=round(width * k), joint='curve')
        r = width * k / 2
        for px, py in pts:
            draw.ellipse([px - r, py - r, px + r, py + r], fill=255)

    paint(line, draw, to, k)
    return np.asarray(image.resize((W, H), Image.LANCZOS), dtype=np.float32) / 255


def blur(a, r):
    from PIL import ImageFilter
    return np.asarray(Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r * PPU)), dtype=np.float32) / 255


def lerp(a, b, t):
    return a + (b - a) * t[..., None]


def rgb(code):
    """Mã màu sRGB sang tuyến tính."""
    c = np.array([int(code[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def wood(x, z, light, dark, seed, rings=4.2):
    """Thớ gỗ chạy dọc trục x: vòng năm bị uốn, thớ mịn, lỗ mạch. Trả về màu và độ gồ ghề."""
    bend = fbm(x * 0.22, z * 0.9, seed * 3.1, 4, seed) * 0.9
    ring = (z + bend) * rings + 0.5 * fbm(x * 0.5, z * 4, seed, 3, seed + 5)
    saw = ring - np.floor(ring)
    late = smooth(0.35, 0.95, saw) * (1 - smooth(0.95, 1.0, saw))
    fibre = fbm(x * 3.5, z * 95, seed, 3, seed + 9)
    pores = smooth(0.42, 0.72, noise(x * 9, z * 150, seed, seed + 21)) * (0.35 + 0.65 * late)
    cloud = fbm(x * 0.6, z * 0.6, seed, 3, seed + 31)
    t = np.clip(0.27 * late + 0.13 * fibre + 0.24 * cloud + 0.27, 0, 1)
    colour = lerp(rgb(light), rgb(dark), t) * (1 - 0.45 * pores)[..., None]
    return colour, -0.5 * pores - 0.12 * late + 0.1 * fibre


# Mặt chơi: các tấm ván dài ghép dọc theo chiều ngang bàn
board = np.floor((Z + 6) / 0.86).astype(int)
field = np.zeros((H, W, 3))
rough_h = np.zeros((H, W))
for i in np.unique(board):
    m = board == i
    rows = np.where(m.any(axis=1))[0]
    s = slice(rows[0], rows[-1] + 1)
    c, g = wood(X[s] + i * 7.3, Z[s] + i * 2.17, '#d9a566', '#93592b', 40 + i)
    field[s] = c * (0.92 + 0.13 * noise(i * 1.7, 0.3, 0, 4))
    rough_h[s] = g
seam = np.abs(((Z + 6) / 0.86) % 1 - 0.5) > 0.5 - 0.006
field[seam] *= 0.45

# Hai cung ghép gỗ khác màu, có chỉ viền
palace = (np.abs(X) < 1) & (np.abs(Z) > 2.5) & (np.abs(Z) < 4.5)
for sign, light, dark in ((1, '#a84a30', '#5e1f16'), (-1, '#4f6f73', '#1d3338')):
    c, _ = wood(Z * 1.0 + 20 * sign, X + 3 * sign, light, dark, 60 + sign)
    m = palace & (Z * sign > 0)
    field[m] = c[m]

# Nét khắc của bàn cờ
def grid(line, *_):
    w = 0.037
    for r in range(10):
        line([(-4, r - 4.5), (4, r - 4.5)], w)
    for c in range(9):
        for a, b in ((-4.5, -0.5), (0.5, 4.5)):
            line([(c - 4, a), (c - 4, b)], w)
    for a in (-4.5, 2.5):
        line([(-1, a), (1, a + 2)], w)
        line([(1, a), (-1, a + 2)], w)
    for c, r in [(1, 2), (7, 2), (1, 7), (7, 7)] + [(c, r) for c in range(0, 9, 2) for r in (3, 6)]:
        for sx in (-1, 1):
            if not 0 <= c + sx <= 8:
                continue
            for sz in (-1, 1):
                x, z = c - 4 + sx * 0.085, r - 4.5 + sz * 0.085
                line([(x, z + sz * 0.17), (x, z), (x + sx * 0.17, z)], 0.022)


def border(line, *_):
    x, z = 4.24, 4.74
    line([(-x, -z), (x, -z), (x, z), (-x, z), (-x, -z)], 0.055)


lines, edge = ink(grid), ink(border)
river = 1 - smooth(RIVER - 0.006, RIVER + 0.006, np.abs(Z) + 0.035 * fbm(X * 0.8, np.sign(Z) * 3, 0, 4, 77))
inside = (np.abs(X) < HALF_X) & (np.abs(Z) < HALF_Z)
river = river * inside
lines, edge = lines * (1 - river), edge * (1 - river)

# Sông nhựa: ngọc bích trong, xoáy sáng và bọt mịn
warp = fbm(X * 0.9, Z * 2.2, 1.3, 4, 90)
swirl = fbm(X * 1.1 + warp * 1.7, Z * 3.2 + warp * 2.1, 5, 5, 95)
veil = smooth(0.16, 0.02, np.abs(swirl - 0.05)) * 0.55
depth = smooth(0, RIVER, RIVER - np.abs(Z))
resin = lerp(np.broadcast_to(rgb('#1b8f8f'), (H, W, 3)), rgb('#05444f'), np.clip(depth + 0.25 * swirl, 0, 1))

# Chữ khảm đồng trên sông
font_file = TTFont(ASSETS / 'co-tuong-han.woff2')
font_file.flavor = None
buffer = io.BytesIO()
font_file.save(buffer)


def names(_line, draw, to, k):
    font = ImageFont.truetype(io.BytesIO(buffer.getvalue()), round(0.56 * k))
    for ch, x in (('楚', -2.65), ('河', -1.55), ('漢', 1.55), ('界', 2.65)):
        draw.text(to((x, 0)), ch, font=font, fill=255, anchor='mm')


glyph = ink(names)
# Quanh chữ thì vân lặng đi và nước sẫm lại, chữ mới nổi
calm = np.clip(blur(glyph, 0.09) * 2.4, 0, 1)
resin = lerp(resin, rgb('#04343e'), calm * 0.8)
resin = lerp(resin, rgb('#a8efe2'), veil * 0.5 * (1 - calm))
halo = np.clip(blur(glyph, 0.018) * 3, 0, 1)
resin = lerp(resin, rgb('#021a20'), halo * 0.85)
# Nẹp đồng mảnh hai bờ sông
bank = np.exp(-((np.abs(Z) + 0.035 * fbm(X * 0.8, np.sign(Z) * 3, 0, 4, 77) - RIVER) / 0.014) ** 2) * inside

# Viền gỗ mun, dải hồi văn khảm đồng và chỉ đồng hai bên
frame_x, frame_z = np.abs(X) - HALF_X, np.abs(Z) - HALF_Z
frame = smooth(-0.004, 0.004, np.maximum(frame_x, frame_z))
c1, g1 = wood(X, Z + 9, '#5a2c1c', '#210d09', 71, 9)
c2, g2 = wood(Z, X + 5, '#5a2c1c', '#210d09', 72, 9)
upright = (frame_x > frame_z)
ebony = np.where(upright[..., None], c2, c1)
grain_f = np.where(upright, g2, g1)


def meander(line, *_):
    key = [(0, 0), (0, 1), (0.8, 1), (0.8, 0.28), (0.36, 0.28), (0.36, 0.64), (0.56, 0.64)]
    size, w = 0.2, 0.024
    for half, along in ((HALF_X, HALF_Z), (HALF_Z, HALF_X)):
        n = int((along * 2 - 0.1) / size)
        for s in (-1, 1):
            for i in range(n):
                u0 = -n * size / 2 + i * size
                pts = [(u0 + u * size, s * (half + 0.15 + v * size)) for u, v in key]
                foot = [(u0, s * (half + 0.15)), (u0 + size, s * (half + 0.15))]
                for p in (pts, foot):
                    line([(b, a) for a, b in p] if along == HALF_Z else p, w)
    for d in (0.06, 0.44):
        x, z = HALF_X + d, HALF_Z + d
        line([(-x, -z), (x, -z), (x, z), (-x, z), (-x, -z)], 0.022)
    # Bông sen vuông ở bốn góc
    for sx in (-1, 1):
        for sz in (-1, 1):
            cx, cz = sx * (HALF_X + 0.25), sz * (HALF_Z + 0.25)
            for r in (0.13, 0.05):
                line([(cx + np.cos(a) * r * (1 + 0.25 * np.cos(4 * a)), cz + np.sin(a) * r * (1 + 0.25 * np.cos(4 * a))) for a in np.linspace(0, 2 * np.pi, 49)], 0.02)


brass = ink(meander)

# Ghép lại
colour = field * (1 - 0.5 * blur(lines, 0.02))[..., None]
colour = lerp(colour, rgb('#1d0c06'), np.maximum(lines, edge) * 0.9)
colour = lerp(colour, resin, river)
gold = np.broadcast_to(rgb('#f0cf86'), (H, W, 3)) * (0.86 + 0.2 * noise(X * 14, Z * 14, 0, 8))[..., None]
metal = np.maximum(np.maximum(brass * frame, glyph * river), smooth(0.35, 0.6, bank))
colour = lerp(colour, ebony, frame)
colour = lerp(colour, gold, metal)

height = 0.004 * rough_h * (1 - river) * (1 - frame) + 0.004 * grain_f * frame
height = height - 0.02 * blur(np.maximum(lines, edge), 0.004) + 0.006 * blur(metal, 0.004)
height = height - 0.03 * blur(river, 0.012) - 0.02 * np.exp(-(np.maximum(frame_x, frame_z) / 0.018) ** 2)
height = height + 0.0012 * fbm(X * 3, Z * 3, 0, 3, 12) * river
gz, gx = np.gradient(height * PPU)
normal = np.stack([-gx, gz, np.ones_like(gx)], -1)  # +y của ảnh pháp tuyến hướng lên trên ảnh
normal /= np.linalg.norm(normal, axis=-1, keepdims=True)

wear = fbm(X * 1.3, Z * 1.3, 2, 4, 55)
rough = 0.36 + 0.09 * wear - 0.12 * rough_h + 0.2 * np.maximum(lines, edge)
rough = rough * (1 - frame) + (0.3 + 0.05 * wear - 0.1 * grain_f) * frame
rough = rough * (1 - river) + 0.1 * river
rough = rough * (1 - metal) + (0.3 + 0.08 * wear) * metal
open_ = 1 - 0.5 * blur(np.maximum(lines, edge), 0.012) - 0.35 * np.exp(-(np.maximum(frame_x, frame_z) / 0.05) ** 2)


def srgb(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)


def save(a, name, quality):
    Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(ASSETS / f'{name}.webp', quality=quality, method=6)


save(srgb(colour), 'board-color', 86)
save(normal * 0.5 + 0.5, 'board-normal', 88)
# Chữ trên sông chỉ hơi ánh kim, để từ góc nào cũng sáng màu đồng chứ không phản chiếu trời xám
save(np.stack([open_, rough, metal * (1 - 0.65 * glyph * river)], -1), 'board-orm', 80)
