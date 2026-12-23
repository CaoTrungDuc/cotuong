"""Nhiễu mượt bằng numpy, dùng chung cho vân gỗ, đá và địa hình."""
import numpy as np


def _hash(ix, iy, iz, seed):
    h = (ix * 374761393 + iy * 668265263 + iz * 2147483647 + seed * 1274126177) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFF) / 65535.0


def noise(x, y, z=0.0, seed=0):
    """Nhiễu giá trị 3 chiều, kết quả từ -1 tới 1."""
    x, y, z = np.broadcast_arrays(*(np.asarray(v, dtype=np.float64) for v in (x, y, z)))
    ix, iy, iz = (np.floor(v).astype(np.int64) for v in (x, y, z))
    fx, fy, fz = x - ix, y - iy, z - iz
    fx, fy, fz = (f * f * f * (f * (f * 6 - 15) + 10) for f in (fx, fy, fz))
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (fx if dx else 1 - fx) * (fy if dy else 1 - fy) * (fz if dz else 1 - fz)
                out = out + w * _hash(ix + dx, iy + dy, iz + dz, seed)
    return out * 2 - 1


def fbm(x, y, z=0.0, octaves=5, seed=0, gain=0.5):
    total, amp, norm = 0, 1.0, 0
    for i in range(octaves):
        f = 2.03 ** i
        total = total + amp * noise(np.asarray(x) * f, np.asarray(y) * f, np.asarray(z) * f, seed + i * 17)
        norm += amp
        amp *= gain
    return total / norm


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
