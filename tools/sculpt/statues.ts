import {
  above, ball, below, blend, both, box, cut, drum, ellipsoid, grow, limb, mirror, move, path, ring, spin, turned, union, wave,
  type Sdf, type V3,
} from './sdf.ts';

/** Vai trò màu: mỗi phe có bảng màu riêng, dùng chung hình khối. */
export const ROLE = { body: 0, cloth: 1, trim: 2, skin: 3, dark: 4, base: 5 } as const;
/** Hoa văn khắc bằng shader. */
export const PATTERN = { none: 0, scale: 1, meander: 2, brocade: 3, plank: 4, hair: 5, cloud: 6, glyph: 7 } as const;

export interface Part {
  sdf: Sdf;
  role: keyof typeof ROLE;
  pattern?: keyof typeof PATTERN;
  /** Toạ độ hoa văn, 1 đơn vị là một ô. `wrap`: chu kỳ của u khi vòng quanh trục. */
  uv?: (x: number, y: number, z: number) => [number, number];
  wrap?: number;
  /** Tỉ lệ tam giác giữ lại so với mặc định. */
  detail?: number;
}

const around = (count: number, height: number, cx = 0, cz = 0) => ({
  uv: (x: number, y: number, z: number): [number, number] => [(Math.atan2(x - cx, z - cz) / (2 * Math.PI)) * count, y / height],
  wrap: count,
});
const flat = (size: number, a: 0 | 1 | 2 = 0, b: 0 | 1 | 2 = 1) => ({
  uv: (...p: [number, number, number]): [number, number] => [p[a] / size, p[b] / size],
});
const { abs, atan2, cos, hypot, max, sin } = Math;

/** Nếp vải: sóng dọc quanh thân, sâu dần về gấu áo. */
const folds = (count: number, depth: number, top: number, bottom: number): Sdf => (x, y, z) => {
  const t = Math.min(1, max(0, (top - y) / (top - bottom)));
  return depth * t * sin(atan2(x, z) * count + 2 * t);
};

/** Đầu người: hốc mắt, gò má, mũi, môi. Gốc ở giữa đầu, cao chừng 0,3. */
function head(at: V3, s = 1, tilt = -0.3): (f: Sdf) => Sdf {
  return (f) => move(spin((x, y, z) => f(x / s, y / s, z / s) * s, [tilt, 0, 0]), at);
}
const faceShape: Sdf = (() => {
  const skull = blend(0.05, ellipsoid([0, 0.02, -0.01], [0.112, 0.125, 0.115]), ellipsoid([0, -0.06, 0.025], [0.08, 0.075, 0.08]));
  const sockets = mirror(ellipsoid([0.045, 0.012, 0.118], [0.032, 0.02, 0.026]));
  const features = blend(
    0.018,
    cut(skull, sockets, 0.02),
    limb([0, 0.02, 0.108], [0, -0.035, 0.132], 0.012, 0.019),
    mirror(ellipsoid([0.058, -0.03, 0.082], [0.028, 0.022, 0.025])),
    mirror(limb([0.018, 0.034, 0.114], [0.078, 0.05, 0.085], 0.011, 0.008)),
    limb([-0.02, -0.075, 0.098], [0.02, -0.075, 0.098], 0.011),
  );
  return blend(0.006, features, mirror(ellipsoid([0.045, 0.01, 0.094], [0.024, 0.014, 0.017])), mirror(ellipsoid([0.116, 0, -0.005], [0.018, 0.036, 0.025])));
})();
const pupils: Sdf = mirror(ellipsoid([0.045, 0.008, 0.11], [0.014, 0.011, 0.009]));
const brows: Sdf = mirror(limb([0.018, 0.038, 0.123], [0.084, 0.064, 0.09], 0.012, 0.008));
const beard = (length: number): Sdf => blend(
  0.02,
  mirror(limb([0.012, -0.058, 0.118], [0.065, -0.1, 0.085], 0.012, 0.007)),
  mirror(limb([0.08, -0.03, 0.05], [0.045, -0.1, 0.08], 0.016, 0.03)),
  limb([0, -0.105, 0.085], [0, -0.105 - length, 0.115], 0.042, 0.008),
);

/** Đế tiện tròn hai tầng, giữa là dải hồi văn. */
export const PEDESTAL: Part[] = [
  { sdf: turned([[0.43, 0], [0.45, 0.012], [0.45, 0.04], [0.425, 0.052], [0.425, 0.128], [0.445, 0.138], [0.445, 0.162], [0.43, 0.178], [0.37, 0.18]]), role: 'base', detail: 1.2 },
  { sdf: both(drum([0, 0.09, 0], 0.4275, 0.04, 0.002), (x, _y, z) => 0.41 - hypot(x, z)), role: 'base', pattern: 'meander', uv: (x, y, z) => [(atan2(x, z) / (2 * Math.PI)) * 34, (y - 0.052) / 0.076], wrap: 34, detail: 1.2 },
  { sdf: union(ring([0, 0.046, 0], 0.435, 0.012), ring([0, 0.134, 0], 0.435, 0.01)), role: 'trim', detail: 1.3 },
];

type Statue = { turn: number; shift: V3; parts: Part[] };

function general(): Part[] {
  const at: V3 = [0, 0.72, 0.03];
  const put = head(at, 1.02, -0.42);
  const torso = blend(0.05, ellipsoid([0, 0.42, -0.02], [0.17, 0.19, 0.13]), ellipsoid([0, 0.52, -0.01], [0.19, 0.09, 0.115]));
  const legs = mirror(blend(0.04, limb([0.09, 0.27, 0], [0.135, 0.265, 0.2], 0.085, 0.072), limb([0.135, 0.26, 0.2], [0.14, 0.05, 0.215], 0.065, 0.045)));
  const arms = mirror(blend(0.03, limb([0.2, 0.5, 0], [0.245, 0.37, 0.1], 0.062, 0.052), limb([0.245, 0.37, 0.1], [0.03, 0.4, 0.285], 0.05, 0.036)));
  const back = both(box([0, 0.5, -0.19], [0.27, 0.42, 0.035], 0.02), (x, y) => hypot(x, y - 0.52) - 0.4);
  return [
    // Ngai
    { sdf: union(box([0, 0.13, -0.03], [0.25, 0.13, 0.17], 0.015), back), role: 'cloth', pattern: 'cloud', ...flat(0.11) },
    { sdf: union(
      both(box([0, 0.5, -0.185], [0.3, 0.45, 0.024], 0.012), (x, y) => abs(hypot(x, y - 0.52) - 0.4) - 0.022),
      mirror(union(limb([0.26, 0.31, -0.18], [0.29, 0.33, 0.14], 0.025), ball([0.29, 0.335, 0.15], 0.043), limb([0.275, 0, 0.12], [0.285, 0.31, 0.13], 0.024))),
      box([0, 0.02, -0.03], [0.275, 0.022, 0.19], 0.01), ball([0, 0.95, -0.18], 0.05), mirror(ball([0.23, 0.86, -0.18], 0.032)),
    ), role: 'trim' },
    { sdf: blend(0.03, torso, arms), role: 'body', pattern: 'scale', ...around(26, 0.036), detail: 1.2 },
    { sdf: wave(blend(0.04, grow(legs, 0.008), ellipsoid([0, 0.24, 0.06], [0.17, 0.075, 0.13])), (x, y) => 0.006 * sin(x * 70 + y * 20)), role: 'cloth' },
    { sdf: mirror(blend(0.03, ellipsoid([0.215, 0.545, -0.005], [0.085, 0.055, 0.09]), ellipsoid([0.24, 0.49, 0], [0.075, 0.05, 0.085]))), role: 'trim', pattern: 'scale', ...flat(0.035) },
    { sdf: union(spin(ring([0, 0, 0], 0.16, 0.022, 0.9), [0.05, 0, 0]), ball([0, 0, 0.145], 0.04)), role: 'trim', ...{} },
    { sdf: mirror(blend(0.03, ellipsoid([0.145, 0.035, 0.25], [0.05, 0.036, 0.08]), limb([0.14, 0.06, 0.215], [0.14, 0.14, 0.21], 0.055))), role: 'dark' },
    // Kiếm chống giữa hai tay
    { sdf: box([0, 0.2, 0.3], [0.024, 0.18, 0.009], 0.005), role: 'body' },
    { sdf: union(box([0, 0.385, 0.3], [0.07, 0.014, 0.02], 0.008), limb([0, 0.39, 0.3], [0, 0.48, 0.3], 0.014), ball([0, 0.49, 0.3], 0.025)), role: 'trim' },
    { sdf: mirror(ellipsoid([0.022, 0.43, 0.3], [0.036, 0.03, 0.036])), role: 'skin' },
    { sdf: put(faceShape), role: 'skin', detail: 1.6 },
    { sdf: put(union(pupils, brows)), role: 'dark' },
    { sdf: put(beard(0.19)), role: 'dark', pattern: 'hair', ...flat(0.018) },
    // Mũ trụ có tai che và chùm lông
    { sdf: put(union(
      both(ellipsoid([0, 0.055, -0.015], [0.137, 0.135, 0.137]), (_x, y, z) => Math.min(0.05 - y, z - 0.02)),
      mirror(both(ellipsoid([0.1, -0.02, -0.02], [0.045, 0.12, 0.1]), below(0.06))),
    )), role: 'body', pattern: 'scale', ...flat(0.035) },
    { sdf: put(union(ring([0, 0.062, -0.015], 0.138, 0.016), limb([0, 0.07, 0.125], [0, 0.17, 0.09], 0.02, 0.008), ball([0, 0.082, 0.134], 0.026), limb([0, 0.18, -0.015], [0, 0.23, -0.015], 0.026, 0.014))), role: 'trim' },
    { sdf: put(path([[0, 0.23, -0.015, 0.014], [0, 0.285, -0.04, 0.035], [0, 0.25, -0.13, 0.034], [0, 0.13, -0.19, 0.012]])), role: 'cloth', pattern: 'hair', ...flat(0.018, 0, 2) },
  ].map((p, i) => (i === 5 ? { ...p, sdf: move(p.sdf, [0, 0.31, -0.01]) } : p)) as Part[];
}

function advisor(): Part[] {
  const put = head([0, 0.8, 0.02], 1.02, -0.36);
  const robe = turned([[0.25, 0], [0.255, 0.02], [0.2, 0.22], [0.155, 0.42], [0.165, 0.54], [0.12, 0.64], [0.06, 0.68]], 0.82);
  const sleeves = mirror(blend(0.05,
    limb([0.14, 0.58, 0], [0.225, 0.42, 0.06], 0.06, 0.062),
    limb([0.225, 0.42, 0.06], [0.05, 0.45, 0.2], 0.062, 0.058),
    ellipsoid([0.13, 0.3, 0.16], [0.068, 0.17, 0.052])));
  return [
    { sdf: wave(blend(0.035, robe, sleeves), (x, y, z) => folds(13, 0.012, 0.5, 0)(x, y, z) + (abs(x) > 0.05 ? 0.003 * sin(y * 60 + x * 40) : 0)), role: 'cloth', detail: 1.5 },
    // Vạt trước thêu, đai lưng, cổ áo
    { sdf: both(grow(robe, 0.014), box([0, 0.19, 0.2], [0.052, 0.185, 0.2], 0.005)), role: 'body', pattern: 'brocade', ...flat(0.05) },
    { sdf: union(both(grow(robe, 0.016), box([0, 0.42, 0], [0.3, 0.026, 0.3], 0.005)), both(grow(robe, 0.012), (_x, y) => abs(y - 0.022) - 0.02)), role: 'trim', pattern: 'meander', ...around(26, 0.045) },
    { sdf: both(grow(robe, 0.013), (x, y) => max(abs(abs(x) - (y - 0.5) * 0.55) - 0.016, 0.5 - y)), role: 'body' },
    // Hốt ngà cầm hai tay
    { sdf: spin(box([0, 0.55, 0.255], [0.034, 0.15, 0.01], 0.008), [-0.18, 0, 0], [0, 0.45, 0.25]), role: 'body' },
    { sdf: mirror(ellipsoid([0.03, 0.455, 0.255], [0.034, 0.036, 0.034])), role: 'skin' },
    { sdf: mirror(ellipsoid([0.09, 0.02, 0.2], [0.05, 0.028, 0.07])), role: 'dark' },
    { sdf: put(faceShape), role: 'skin', detail: 1.6 },
    { sdf: put(union(pupils, brows)), role: 'dark' },
    { sdf: put(beard(0.27)), role: 'body', pattern: 'hair', ...flat(0.018) },
    // Mũ cánh chuồn
    { sdf: put(union(
      both(ellipsoid([0, 0.05, -0.02], [0.128, 0.11, 0.128]), above(0.05)), drum([0, 0.085, -0.02], 0.126, 0.035),
      blend(0.02, box([0, 0.16, -0.06], [0.085, 0.07, 0.06], 0.025), box([0, 0.12, -0.02], [0.095, 0.03, 0.09], 0.02)),
      mirror(spin(ellipsoid([0.255, 0.1, -0.09], [0.125, 0.036, 0.01]), [0, 0, 0.12], [0.13, 0.1, -0.09])),
    )), role: 'dark', detail: 1.2 },
    { sdf: put(union(ring([0, 0.058, -0.02], 0.128, 0.011), ball([0, 0.095, 0.105], 0.02))), role: 'trim' },
  ];
}

function elephant(): Part[] {
  const trunk = path([[0, 0.55, 0.24, 0.085], [0, 0.42, 0.33, 0.07], [0, 0.33, 0.38, 0.056], [0.03, 0.31, 0.44, 0.046], [0.08, 0.38, 0.475, 0.04], [0.1, 0.46, 0.46, 0.042]], 0.03);
  const barrel = blend(0.08, ellipsoid([0, 0.4, -0.12], [0.225, 0.23, 0.29]), ellipsoid([0, 0.45, 0.02], [0.2, 0.2, 0.2]));
  const leg = (x: number, z: number, f: number) => blend(0.03, limb([x, 0.32, z], [x * 1.03, 0.06, z + f], 0.092, 0.072), ellipsoid([x * 1.03, 0.028, z + f + 0.01], [0.085, 0.035, 0.09]));
  const skull = blend(0.06, ellipsoid([0, 0.6, 0.17], [0.155, 0.16, 0.15]), mirror(ellipsoid([0.06, 0.7, 0.15], [0.075, 0.065, 0.08])));
  const saddle = both(grow(barrel, 0.017), (x, y, z) => max(abs(z + 0.13) - 0.155, 0.34 - y));
  return [
    { sdf: wave(blend(0.05, barrel, mirror(leg(0.13, 0.03, 0.03)), mirror(leg(0.13, -0.27, 0)), skull, trunk, limb([0, 0.5, -0.4], [0.03, 0.2, -0.43], 0.022, 0.014)),
      (_x, y, z) => (z > 0.31 ? 0.004 * sin(hypot(y - 0.75, z) * 110) : 0)), role: 'body', detail: 2 },
    { sdf: mirror(spin(blend(0.03, ellipsoid([0.235, 0.57, 0.09], [0.125, 0.155, 0.02]), ellipsoid([0.2, 0.47, 0.1], [0.075, 0.1, 0.018])), [0, 0.5, 0.1], [0.13, 0.6, 0.1])), role: 'body', pattern: 'cloud', ...flat(0.1), detail: 1.2 },
    { sdf: saddle, role: 'cloth', pattern: 'brocade', uv: (x, y, z) => [z / 0.07, atan2(x, y - 0.3) * 4], detail: 1.2 },
    { sdf: union(both(grow(barrel, 0.026), (_x, y, z) => max(abs(abs(z + 0.13) - 0.15) - 0.014, 0.33 - y)), both(grow(barrel, 0.026), (_x, y, z) => max(abs(y - 0.345) - 0.014, abs(z + 0.13) - 0.16))), role: 'trim' },
    { sdf: union(...[-0.24, -0.17, -0.1, -0.03].map((z) => mirror((x: number, y: number, w: number) => ellipsoid([0.222, 0.3, z], [0.014, 0.032, 0.014])(x, y, w)))), role: 'trim', detail: 0.8 },
    // Trán: tấm che thêu, ngọc
    { sdf: both(grow(skull, 0.013), (x, y, z) => max(abs(x) - (y - 0.55) * 0.55, 0.12 - z, 0.56 - y)), role: 'cloth', pattern: 'cloud', ...flat(0.08) },
    { sdf: union(both(grow(skull, 0.02), (x, y, z) => max(abs(abs(x) - (y - 0.55) * 0.55) - 0.011, 0.1 - z, 0.55 - y)), ball([0, 0.7, 0.315], 0.026)), role: 'trim' },
    { sdf: mirror(path([[0.075, 0.48, 0.28, 0.028], [0.1, 0.38, 0.37, 0.023], [0.1, 0.38, 0.46, 0.008]])), role: 'skin' },
    { sdf: mirror(path([[0.075, 0.48, 0.28, 0.034], [0.085, 0.445, 0.31, 0.033]])), role: 'trim' },
    { sdf: mirror(ellipsoid([0.118, 0.59, 0.275], [0.017, 0.02, 0.014])), role: 'dark' },
    // Bành voi: đệm gấm, tay vịn
    { sdf: ellipsoid([0, 0.645, -0.14], [0.12, 0.05, 0.125]), role: 'cloth', pattern: 'plank', ...flat(0.04) },
    { sdf: union(ring([0, 0.645, -0.14], 0.122, 0.02), limb([-0.09, 0.66, -0.24], [0.09, 0.66, -0.24], 0.022), mirror(ball([0.105, 0.68, -0.235], 0.032))), role: 'trim' },
  ];
}

/** Mái chùa bốn góc, mép cong vểnh. */
function roof([cx, cy, cz]: V3, half: number, height: number): Sdf {
  return (x, y, z) => {
    x = abs(x - cx); y -= cy; z = abs(z - cz);
    const m = max(x, z);
    const corner = Math.min(x, z) / half;
    const lift = 0.3 * height * corner ** 3 * (m / half);
    const t = Math.min(1, m / half);
    const top = height * (1 - t) ** 1.6 + lift + 0.012;
    return max((y - top) * 0.55, lift - 0.012 - y, m - half);
  };
}

function horse(): Part[] {
  const body = blend(0.07, ellipsoid([0, 0.42, -0.1], [0.135, 0.15, 0.17]), ellipsoid([0, 0.55, 0.06], [0.13, 0.17, 0.13]), ellipsoid([0, 0.34, -0.16], [0.14, 0.14, 0.13]));
  const neck = blend(0.05, limb([0, 0.62, 0.09], [0, 0.86, 0.14], 0.1, 0.066));
  const skull = blend(0.035, ellipsoid([0, 0.91, 0.17], [0.066, 0.075, 0.08]), limb([0, 0.89, 0.2], [0, 0.78, 0.32], 0.056, 0.042), ellipsoid([0, 0.765, 0.335], [0.046, 0.042, 0.042]));
  const hind = mirror(blend(0.035, ellipsoid([0.1, 0.3, -0.13], [0.07, 0.12, 0.1]), limb([0.115, 0.24, -0.07], [0.12, 0.15, -0.15], 0.055, 0.032), limb([0.12, 0.15, -0.15], [0.12, 0.04, -0.09], 0.032, 0.03)));
  const fore = (s: number, lift: number) => blend(0.025, limb([s * 0.085, 0.52, 0.12], [s * 0.1, 0.44 + lift, 0.29], 0.058, 0.036), limb([s * 0.1, 0.44 + lift, 0.29], [s * 0.1, 0.31 + lift, 0.26], 0.035, 0.026));
  const mane = (x: number, y: number, z: number) => 0.012 * sin((y * 1.2 - z) * 75);
  const chest = blend(0.05, body, neck);
  return [
    { sdf: blend(0.03, body, neck, skull, hind, fore(1, 0.06), fore(-1, -0.02), mirror(spin(ellipsoid([0.042, 1.0, 0.14], [0.02, 0.052, 0.014]), [0, 0.4, -0.15], [0.04, 0.95, 0.14]))), role: 'body', detail: 2 },
    { sdf: wave(union(
      path([[0, 1.0, 0.17, 0.02], [0, 0.97, 0.08, 0.036], [0, 0.85, 0.045, 0.045], [0, 0.7, 0.0, 0.04], [0, 0.62, -0.04, 0.018]]),
      path([[0, 1.0, 0.17, 0.022], [0, 0.95, 0.24, 0.018]]),
      path([[0, 0.38, -0.27, 0.035], [0, 0.4, -0.36, 0.05], [0.02, 0.22, -0.4, 0.055], [0.03, 0.06, -0.36, 0.02]])), mane), role: 'cloth', pattern: 'hair', uv: (x, y, z) => [(y * 0.6 - z) / 0.02, x / 0.03], detail: 1.6 },
    { sdf: union(mirror(limb([0.12, 0.035, -0.08], [0.12, 0.0, -0.07], 0.04, 0.05)), limb([0.1, 0.36, 0.26], [0.1, 0.325, 0.245], 0.034, 0.042), limb([-0.1, 0.28, 0.26], [-0.1, 0.245, 0.245], 0.034, 0.042), mirror(ellipsoid([0.05, 0.895, 0.215], [0.014, 0.017, 0.016])), mirror(ellipsoid([0.026, 0.775, 0.368], [0.01, 0.012, 0.012]))), role: 'dark' },
    // Yên, giáp ngực, dây cương
    { sdf: both(grow(body, 0.018), (_x, y, z) => max(abs(z + 0.08 + (y - 0.45) * 0.35) - 0.095, 0.3 - y)), role: 'cloth', pattern: 'brocade', uv: (x, y, z) => [z / 0.06, atan2(x, y - 0.3) * 4] },
    { sdf: union(both(grow(body, 0.026), (_x, y, z) => max(abs(abs(z + 0.08 + (y - 0.45) * 0.35) - 0.092) - 0.012, 0.29 - y)), blend(0.02, ellipsoid([0, 0.61, -0.1], [0.085, 0.03, 0.09]), ellipsoid([0, 0.655, -0.03], [0.045, 0.035, 0.02]))), role: 'trim' },
    { sdf: both(grow(chest, 0.018), (x, y, z) => max(abs(y - 0.6 + z * 0.9 - 0.02) - 0.045, 0.02 - z)), role: 'cloth', pattern: 'scale', ...flat(0.03) },
    { sdf: union(both(grow(chest, 0.026), (_x, y, z) => max(abs(abs(y - 0.6 + z * 0.9 - 0.02) - 0.045) - 0.01, -0.02 - z)), ball([0, 0.53, 0.225], 0.034),
      both(grow(skull, 0.01), (_x, y, z) => Math.min(abs((z - 0.3) - (y - 0.8) * 0.9) - 0.01, abs((z - 0.2) - (y - 0.9) * 0.9) - 0.01)), ball([0, 0.955, 0.235], 0.022)), role: 'trim' },
  ];
}

function wheel(x: number, y: number, z: number, r: number, spokes: number): { rim: Sdf; hub: Sdf } {
  // Bánh nằm trong mặt phẳng yz
  const lay = (f: Sdf): Sdf => (px, py, pz) => f(py - y, px - x, pz - z);
  const bars: Sdf = (a, h, b) => {
    const step = (2 * Math.PI) / spokes;
    const angle = atan2(b, a);
    const near = angle - Math.round(angle / step) * step;
    const d = hypot(a, b);
    return max(hypot(sin(near) * d, h) - 0.012, d - r, -cos(near) * d);
  };
  return { rim: lay(union(bars, both(drum([0, 0, 0], r, 0.026, 0.008), (a, _h, b) => r - 0.036 - hypot(a, b)))), hub: lay(union(drum([0, 0, 0], 0.045, 0.045, 0.015), ring([0, 0, 0], r, 0.011))) };
}

function chariot(): Part[] {
  const w = wheel(0.275, 0.2, -0.02, 0.19, 10);
  const win = mirror(box([0.075, 0.5, 0.18], [0.048, 0.07, 0.05], 0.01));
  return [
    { sdf: cut(union(box([0, 0.42, -0.02], [0.2, 0.26, 0.19], 0.012)), union(win, box([0.2, 0.5, -0.02], [0.03, 0.07, 0.1], 0.01), box([-0.2, 0.5, -0.02], [0.03, 0.07, 0.1], 0.01)), 0.004), role: 'cloth', pattern: 'cloud', uv: (x, y, z) => [(abs(x) > 0.19 ? z : x) / 0.11, y / 0.11], detail: 1.2 },
    { sdf: union(
      ...[-1, 1].flatMap((a) => [-1, 1].map((b) => limb([a * 0.2, 0.14, -0.02 + b * 0.19], [a * 0.2, 0.72, -0.02 + b * 0.19], 0.022))),
      box([0, 0.16, -0.02], [0.225, 0.02, 0.215], 0.008), box([0, 0.36, -0.02], [0.212, 0.014, 0.202], 0.006), box([0, 0.665, -0.02], [0.225, 0.02, 0.215], 0.008),
      box([0, 0.5, 0.165], [0.008, 0.08, 0.012], 0.003), mirror(box([0.075, 0.5, 0.16], [0.006, 0.07, 0.008], 0.002)),
    ), role: 'trim' },
    { sdf: box([0, 0.5, -0.02], [0.17, 0.12, 0.165], 0.005), role: 'dark', detail: 0.4 },
    { sdf: union(roof([0, 0.7, -0.02], 0.29, 0.15), roof([0, 0.87, -0.02], 0.16, 0.13)), role: 'body', pattern: 'plank', uv: (x, _y, z) => [(abs(x) > abs(z + 0.02) ? z : x) / 0.036, 0], detail: 1.5 },
    { sdf: union(limb([0, 0.96, -0.02], [0, 1.03, -0.02], 0.022, 0.012), ball([0, 1.045, -0.02], 0.028),
      ...[-1, 1].flatMap((a) => [-1, 1].map((b) => ball([a * 0.285, 0.775, -0.02 + b * 0.285], 0.022)))), role: 'trim' },
    { sdf: box([0, 0.77, -0.02], [0.1, 0.1, 0.1], 0.005), role: 'cloth', detail: 0.5 },
    { sdf: mirror(w.rim), role: 'body', detail: 1.6 },
    { sdf: mirror(w.hub), role: 'trim', detail: 1.2 },
    // Càng xe và mũi húc hình thú
    { sdf: union(mirror(path([[0.12, 0.13, 0.1, 0.024], [0.12, 0.12, 0.26, 0.022], [0.12, 0.18, 0.33, 0.02]])), limb([-0.15, 0.17, 0.32], [0.15, 0.17, 0.32], 0.02)), role: 'dark' },
  ];
}

const AIM = 0.42;
function cannon(): Part[] {
  const aim = (f: Sdf): Sdf => spin(f, [-AIM, 0, 0], [0, 0.46, 0]);
  // Nòng tiện theo trục z
  const tubeShape = turned([[0.09, -0.36], [0.135, -0.33], [0.15, -0.2], [0.128, 0.02], [0.112, 0.28], [0.128, 0.31], [0.14, 0.36], [0.13, 0.39]]);
  const lay = (f: Sdf): Sdf => (x, y, z) => f(x, z, y - 0.46);
  const w = wheel(0.215, 0.185, -0.03, 0.18, 8);
  return [
    { sdf: aim(cut(lay(tubeShape), lay(limb([0, 0.24, 0], [0, 0.5, 0], 0.083)), 0.012)), role: 'body', detail: 1.6 },
    { sdf: aim(lay(union(ring([0, -0.32, 0], 0.128, 0.02), ring([0, -0.19, 0], 0.148, 0.013), ring([0, 0.03, 0], 0.128, 0.014), ring([0, 0.3, 0], 0.125, 0.014), ring([0, 0.375, 0], 0.13, 0.02), limb([0, -0.36, 0], [0, -0.42, 0], 0.03, 0.022), ball([0, -0.44, 0], 0.04)))), role: 'trim', detail: 1.3 },
    { sdf: aim(lay(both(turned([[0.158, -0.175], [0.137, 0.012]]), (x) => abs(x) - 1))), role: 'cloth', pattern: 'meander', uv: (x, y) => [atan2(x, y - 0.5) * 3, 0.5], detail: 1 },
    // Quai hình rồng trên lưng nòng
    { sdf: aim(union(path([[0, 0.585, -0.1, 0.018], [0, 0.645, -0.07, 0.02], [0, 0.645, 0.0, 0.022], [0, 0.59, 0.045, 0.026]]), mirror(limb([0.012, 0.66, 0], [0.035, 0.69, -0.05], 0.009, 0.004)))), role: 'trim' },
    { sdf: aim(lay(limb([0, 0.25, 0], [0, 0.255, 0], 0.084))), role: 'dark', detail: 0.5 },
    // Giá gỗ
    { sdf: union(mirror(both(box([0.14, 0.27, -0.03], [0.026, 0.17, 0.24], 0.012), (_x, y, z) => y - 0.42 - z * 0.35)), box([0, 0.14, -0.03], [0.15, 0.03, 0.2], 0.01), limb([0, 0.13, -0.15], [0, 0.03, -0.36], 0.04, 0.03)), role: 'cloth', pattern: 'plank', ...flat(0.05, 2, 1) },
    { sdf: union(mirror(limb([0.13, 0.43, 0], [0.185, 0.43, 0], 0.034)), mirror(union(ball([0.17, 0.3, 0.14], 0.015), ball([0.17, 0.27, -0.2], 0.015))), limb([-0.2, 0.185, -0.03], [0.2, 0.185, -0.03], 0.024)), role: 'trim' },
    { sdf: mirror(w.rim), role: 'body', detail: 1.6 },
    { sdf: mirror(w.hub), role: 'trim', detail: 1.2 },
  ];
}

function soldier(): Part[] {
  const put = head([0, 0.69, 0.02], 1.0, -0.38);
  const torso = blend(0.04, turned([[0.185, 0.2], [0.175, 0.24], [0.14, 0.38], [0.155, 0.48], [0.1, 0.55], [0.05, 0.57]], 0.85));
  const skirt = turned([[0.215, 0.14], [0.21, 0.16], [0.15, 0.36], [0.14, 0.38]], 0.88);
  const right = blend(0.03, limb([-0.15, 0.49, 0], [-0.235, 0.38, 0.05], 0.056, 0.046), limb([-0.235, 0.38, 0.05], [-0.25, 0.42, 0.17], 0.044, 0.034));
  const left = blend(0.03, limb([0.15, 0.49, 0], [0.225, 0.37, 0.06], 0.056, 0.046), limb([0.225, 0.37, 0.06], [0.15, 0.34, 0.19], 0.044, 0.034));
  const shield: (f: Sdf) => Sdf = (f) => spin(f, [-0.12, 0.35, 0], [0.13, 0.32, 0.24]);
  const plate = both(ellipsoid([0.15, 0.31, 0.15], [0.155, 0.23, 0.115]), (_x, _y, z) => 0.205 - z);
  return [
    { sdf: blend(0.02, torso, right, left), role: 'body', pattern: 'scale', ...around(24, 0.036), detail: 1.3 },
    { sdf: wave(skirt, folds(9, 0.01, 0.36, 0.14)), role: 'cloth', pattern: 'scale', ...around(26, 0.045), detail: 1.2 },
    { sdf: union(both(grow(torso, 0.014), (_x, y) => abs(y - 0.385) - 0.02), both(grow(skirt, 0.01), (_x, y) => abs(y - 0.15) - 0.014), mirror(ellipsoid([0.17, 0.515, 0], [0.068, 0.04, 0.072]))), role: 'trim' },
    { sdf: mirror(blend(0.03, limb([0.085, 0.2, 0.01], [0.09, 0.05, 0.02], 0.062, 0.05), ellipsoid([0.095, 0.034, 0.06], [0.056, 0.036, 0.09]))), role: 'dark' },
    { sdf: shield(plate), role: 'cloth', pattern: 'cloud', uv: (x, y) => [x / 0.1, y / 0.1], detail: 1 },
    { sdf: shield(union(both(grow(plate, 0.012), (x, y) => 0.88 - hypot((x - 0.15) / 0.155, (y - 0.31) / 0.23)), ellipsoid([0.15, 0.31, 0.262], [0.05, 0.05, 0.026]))), role: 'trim' },
    { sdf: union(ellipsoid([-0.25, 0.43, 0.185], [0.038, 0.034, 0.038])), role: 'skin' },
    { sdf: limb([-0.25, 0.02, 0.19], [-0.25, 0.95, 0.15], 0.0145), role: 'dark' },
    { sdf: move(spin((x, y, z) => max(abs(x) * 0.95 + abs(y - 0.05) * 0.36 - 0.042, abs(z) - 0.012 + abs(x) * 0.15) * 0.8, [-0.04, 0.4, 0]), [-0.25, 0.98, 0.149]), role: 'body' },
    { sdf: union(ring([-0.25, 0.925, 0.151], 0.018, 0.012), wave(limb([-0.25, 0.915, 0.151], [-0.25, 0.83, 0.156], 0.026, 0.036), () => 0)), role: 'cloth', pattern: 'hair', ...flat(0.014) },
    { sdf: put(faceShape), role: 'skin', detail: 1.6 },
    { sdf: put(union(pupils, brows)), role: 'dark' },
    // Mũ chóp nhọn, diềm che gáy
    { sdf: put(wave(turned([[0.142, 0.055], [0.138, 0.09], [0.1, 0.17], [0.03, 0.235], [0.012, 0.26]]), (x, _y, z) => 0.003 * cos(atan2(x, z) * 10))), role: 'body', detail: 1.2 },
    { sdf: put(union(ring([0, 0.06, 0], 0.142, 0.014), ball([0, 0.275, 0], 0.024), limb([0, 0.07, 0.135], [0, 0.13, 0.115], 0.018, 0.006))), role: 'trim' },
    { sdf: put(both(turned([[0.155, -0.12], [0.155, -0.1], [0.135, 0.05]]), (x, y, z) => max(z - 0.035, 0.115 - hypot(x, z)))), role: 'cloth', pattern: 'scale', ...around(24, 0.035) },
  ];
}

export const STATUES: Record<number, Statue> = {
  1: { turn: 0, shift: [0, 0.18, -0.1], parts: general() },
  2: { turn: 0, shift: [0, 0.18, -0.09], parts: advisor() },
  3: { turn: 0.5, shift: [-0.05, 0.18, -0.12], parts: elephant() },
  4: { turn: 0.7, shift: [-0.03, 0.18, -0.08], parts: horse() },
  5: { turn: 0.35, shift: [0, 0.18, -0.1], parts: chariot() },
  6: { turn: -0.6, shift: [0, 0.18, -0.1], parts: cannon() },
  7: { turn: 0, shift: [0, 0.18, -0.12], parts: soldier() },
};
/** Huy hiệu chữ Hán nghiêng trước đế. */
export const MEDAL = { at: [0, 0.305, 0.345] as V3, tilt: -0.85, radius: 0.195 };
