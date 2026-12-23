/** Hàm khoảng cách có dấu: âm ở trong khối, dương ở ngoài. */
export type Sdf = (x: number, y: number, z: number) => number;
export type V3 = readonly [number, number, number];

const { abs, cos, hypot, max, min, sin, sqrt } = Math;
const clamp = (t: number, a = 0, b = 1) => min(b, max(a, t));

export const ellipsoid = ([cx, cy, cz]: V3, [rx, ry, rz]: V3): Sdf => (x, y, z) => {
  x -= cx; y -= cy; z -= cz;
  const k0 = hypot(x / rx, y / ry, z / rz);
  if (k0 < 1e-6) return -min(rx, ry, rz);
  return (k0 * (k0 - 1)) / hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz));
};
export const ball = (c: V3, r: number): Sdf => (x, y, z) => hypot(x - c[0], y - c[1], z - c[2]) - r;

/** Khúc xương thuôn từ a (bán kính ra) tới b (bán kính rb). */
export const limb = (a: V3, b: V3, ra: number, rb = ra): Sdf => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const l2 = bx * bx + by * by + bz * bz;
  return (x, y, z) => {
    x -= a[0]; y -= a[1]; z -= a[2];
    const t = clamp((x * bx + y * by + z * bz) / l2);
    return hypot(x - bx * t, y - by * t, z - bz * t) - (ra + (rb - ra) * t);
  };
};
/** Chuỗi khúc xương: vòi, đuôi, dải lụa. Mỗi điểm là [x, y, z, bán kính]. */
export const path = (points: readonly (readonly [number, number, number, number])[], k = 0.02): Sdf =>
  blend(k, ...points.slice(1).map((p, i) => limb([points[i]![0], points[i]![1], points[i]![2]], [p[0], p[1], p[2]], points[i]![3], p[3])));

export const box = ([cx, cy, cz]: V3, [hx, hy, hz]: V3, round = 0.01): Sdf => (x, y, z) => {
  const qx = abs(x - cx) - hx + round, qy = abs(y - cy) - hy + round, qz = abs(z - cz) - hz + round;
  return hypot(max(qx, 0), max(qy, 0), max(qz, 0)) + min(max(qx, qy, qz), 0) - round;
};
/** Trụ đứng. */
export const drum = ([cx, cy, cz]: V3, r: number, h: number, round = 0.008): Sdf => (x, y, z) => {
  const dr = hypot(x - cx, z - cz) - r + round, dy = abs(y - cy) - h + round;
  return min(max(dr, dy), 0) + hypot(max(dr, 0), max(dy, 0)) - round;
};
export const ring = ([cx, cy, cz]: V3, r: number, tube: number, flatten = 1): Sdf => (x, y, z) =>
  (hypot(hypot(x - cx, z - cz) - r, (y - cy) / flatten) - tube) * min(1, flatten);

/** Khối tiện tròn (có thể bẹt theo z) từ biên dạng [bán kính, cao], đi từ dưới lên. */
export const turned = (profile: readonly (readonly [number, number])[], flat = 1): Sdf => {
  const pts = [[0, profile[0]![1]], ...profile, [0, profile.at(-1)![1]]] as [number, number][];
  return (x, y, z) => {
    const r = hypot(x, z / flat);
    let d = Infinity;
    let inside = false;
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i]!, [bx, by] = pts[(i + 1) % pts.length]!;
      const ex = bx - ax, ey = by - ay, l = ex * ex + ey * ey;
      if ((ay > y) !== (by > y) && r < ax + ((y - ay) / (by - ay)) * ex) inside = !inside;
      if (ax === 0 && bx === 0) continue;
      const t = l ? clamp(((r - ax) * ex + (y - ay) * ey) / l) : 0;
      d = min(d, hypot(r - ax - ex * t, y - ay - ey * t));
    }
    return (inside ? -d : d) * min(1, flat);
  };
};

const smin = (a: number, b: number, k: number) => {
  const h = max(k - abs(a - b), 0) / k;
  return min(a, b) - h * h * k * 0.25;
};
export const blend = (k: number, ...parts: Sdf[]): Sdf => (x, y, z) => {
  let d = parts[0]!(x, y, z);
  for (let i = 1; i < parts.length; i++) d = smin(d, parts[i]!(x, y, z), k);
  return d;
};
export const union = (...parts: Sdf[]): Sdf => (x, y, z) => {
  let d = Infinity;
  for (const part of parts) d = min(d, part(x, y, z));
  return d;
};
export const cut = (a: Sdf, b: Sdf, k = 0.01): Sdf => (x, y, z) => -smin(-a(x, y, z), b(x, y, z), k);
export const both = (a: Sdf, b: Sdf): Sdf => (x, y, z) => max(a(x, y, z), b(x, y, z));
/** Vỏ dày t quanh mặt khối. */
export const shell = (a: Sdf, t: number): Sdf => (x, y, z) => abs(a(x, y, z)) - t;
export const grow = (a: Sdf, r: number): Sdf => (x, y, z) => a(x, y, z) - r;
export const mirror = (a: Sdf): Sdf => (x, y, z) => a(abs(x), y, z);
export const move = (a: Sdf, [mx, my, mz]: V3): Sdf => (x, y, z) => a(x - mx, y - my, z - mz);
export const wave = (a: Sdf, f: Sdf): Sdf => (x, y, z) => (a(x, y, z) - f(x, y, z)) * 0.75;
/** Xoay quanh một điểm: ngang (y) trước, rồi ngửa (x), rồi nghiêng (z). */
export const spin = (a: Sdf, [ax, ay, az]: V3, [px, py, pz]: V3 = [0, 0, 0]): Sdf => {
  const cx = cos(ax), sx = sin(ax), cy = cos(ay), sy = sin(ay), cz = cos(az), sz = sin(az);
  return (x, y, z) => {
    x -= px; y -= py; z -= pz;
    let t = cy * x - sy * z; z = sy * x + cy * z; x = t;
    t = cx * y + sx * z; z = -sx * y + cx * z; y = t;
    t = cz * x + sz * y; y = -sz * x + cz * y; x = t;
    return a(x + px, y + py, z + pz);
  };
};
export const above = (h: number): Sdf => (_x, y) => h - y;
export const below = (h: number): Sdf => (_x, y) => y - h;
export const len2 = (x: number, y: number) => sqrt(x * x + y * y);
