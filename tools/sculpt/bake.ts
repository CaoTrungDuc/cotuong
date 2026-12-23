/**
 * Nặn 7 tượng quân cờ rồi ghi ra src/assets/statues.json.
 * Dữ liệu nhị phân bọc base64 trong JSON, vì nhiều nơi đăng trang không phát file .bin.
 * Chạy lại sau khi sửa statues.ts: npm run sculpt
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { move, spin, union, drum, type Sdf } from './sdf.ts';
import { polygonise, simplify } from './mesh.ts';
import { MEDAL, PATTERN, PEDESTAL, ROLE, STATUES, type Part } from './statues.ts';

const GRID = 0.0085;
/** Số tam giác giữ lại trên mỗi đơn vị diện tích tương đối. */
const DENSITY = 0.058;
/** Trùng thứ tự đọc trong src/view/pieces/statue.ts. */
const STRIDE = 16;
const STAND = { base: 0, statue: 1, top: 2 };

const folder = `${tmpdir()}/co-tuong-sculpt`;
const only = Number(process.argv[2]);
if (only) bakeOne(only);
else {
  mkdirSync(folder, { recursive: true });
  // Mỗi quân một tiến trình cho nhanh
  await Promise.all([1, 2, 3, 4, 5, 6, 7].map((type) => new Promise<void>((done, fail) => {
    spawn(process.execPath, [fileURLToPath(import.meta.url), String(type)], { stdio: 'inherit' }).on('exit', (code) => (code ? fail(new Error(`quân ${type} lỗi`)) : done()));
  })));
  const files = [1, 2, 3, 4, 5, 6, 7].map((type) => readFileSync(`${folder}/${type}.bin`));
  writeFileSync(new URL('../../src/assets/statues.json', import.meta.url), JSON.stringify({ data: Buffer.concat(files).toString('base64') }));
}

function bakeOne(type: number): void {
  const { turn, shift, parts } = STATUES[type]!;
  const pose = (f: Sdf): Sdf => move(spin(f, [0, turn, 0]), shift);
  const c = Math.cos(turn), s = Math.sin(turn);
  /** Toạ độ hoa văn tính theo tượng trước khi xoay. */
  const local = (x: number, y: number, z: number): [number, number, number] => {
    x -= shift[0]; y -= shift[1]; z -= shift[2];
    return [c * x - s * z, y, s * x + c * z];
  };
  const medalRim = move(spin(union(drum([0, 0, 0], MEDAL.radius + 0.02, 0.022, 0.012)), [Math.PI / 2 + MEDAL.tilt, 0, 0]), MEDAL.at);
  const all: { part: Part; sdf: Sdf; stand: number; own: boolean }[] = [
    ...PEDESTAL.map((part) => ({ part, sdf: part.sdf, stand: STAND.base, own: false })),
    { part: { sdf: medalRim, role: 'trim' }, sdf: medalRim, stand: STAND.statue, own: false },
    ...parts.map((part) => ({ part, sdf: pose(part.sdf), stand: STAND.statue, own: true })),
  ];
  const whole = union(...all.map((p) => p.sdf));

  const vertices: number[][] = [];
  const indices: number[] = [];
  const lookup = new Map<string, number>();
  const vertex = (data: number[]) => {
    const key = data.join();
    let i = lookup.get(key);
    if (i === undefined) lookup.set(key, (i = vertices.push(data) - 1));
    return i;
  };
  const occlusion = (x: number, y: number, z: number, n: number[]) => {
    let dark = 0;
    for (const [d, w] of [[0.02, 1.1], [0.05, 0.9], [0.1, 0.7], [0.18, 0.4]] as const) {
      dark += w * Math.max(0, d - whole(x + n[0]! * d, y + n[1]! * d, z + n[2]! * d)) / d;
    }
    return Math.max(0, 1 - dark / 2.6);
  };

  for (const { part, sdf, stand, own } of all) {
    const mesh = polygonise(sdf, GRID);
    const target = Math.round((mesh.faces.length / 3) * DENSITY * (part.detail ?? 1));
    const { points, faces } = simplify(mesh, target, 1);
    const others = all.filter((o) => o.sdf !== sdf).map((o) => o.sdf);
    const hidden = Array.from({ length: points.length / 3 }, (_, i) => others.some((f) => f(points[i * 3]!, points[i * 3 + 1]!, points[i * 3 + 2]!) < -0.012));
    const shade = Array.from({ length: points.length / 3 }, (_, i) => {
      const [x, y, z] = [points[i * 3]!, points[i * 3 + 1]!, points[i * 3 + 2]!];
      const e = 0.003;
      const n = [sdf(x + e, y, z) - sdf(x - e, y, z), sdf(x, y + e, z) - sdf(x, y - e, z), sdf(x, y, z + e) - sdf(x, y, z - e)];
      const l = Math.hypot(...n) || 1;
      const unit = n.map((v) => v / l);
      return [...unit, occlusion(x, y, z, unit)];
    });
    for (let f = 0; f < faces.length; f += 3) {
      const tri = [faces[f]!, faces[f + 1]!, faces[f + 2]!];
      if (tri.every((v) => hidden[v])) continue; // nằm lọt trong khối khác
      const uvs = tri.map((v) => {
        const p = [points[v * 3]!, points[v * 3 + 1]!, points[v * 3 + 2]!] as [number, number, number];
        return part.uv ? part.uv(...(own ? local(...p) : p)) : [0, 0];
      });
      // Tam giác vắt qua chỗ nối vòng: kéo về cùng một phía
      if (part.wrap && Math.max(...uvs.map((q) => q[0]!)) - Math.min(...uvs.map((q) => q[0]!)) > part.wrap / 2) {
        for (const q of uvs) if (q[0]! < 0) q[0]! += part.wrap;
      }
      tri.forEach((v, i) => indices.push(vertex([
        ...points.slice(v * 3, v * 3 + 3), ...shade[v]!, ...uvs[i]!, ROLE[part.role], PATTERN[part.pattern ?? 'none'], stand,
      ].map((q) => Math.round(q * 1e5) / 1e5))));
    }
  }

  // Hai miếng chữ Hán: huy hiệu nghiêng và mặt đế khi nhìn từ trên
  for (const [stand, radius, tilt, at] of [[STAND.statue, MEDAL.radius, MEDAL.tilt, MEDAL.at], [STAND.top, 0.385, -Math.PI / 2, [0, 0.184, 0]]] as const) {
    const up = [Math.cos(tilt), Math.sin(tilt)], n = [0, -Math.sin(tilt), Math.cos(tilt)];
    const lift = stand === STAND.statue ? 0.0235 : 0;
    const put = (a: number, b: number) => vertex([at[0] + a * radius, at[1] + b * radius * up[0]! + n[1]! * lift, at[2] + b * radius * up[1]! + n[2]! * lift, ...n, 1, (a + 1) / 2, (b + 1) / 2, ROLE.skin, PATTERN.glyph, stand]);
    for (let i = 0; i < 28; i++) {
      const [p, q] = [i, i + 1].map((k) => (k / 28) * 2 * Math.PI) as [number, number];
      indices.push(put(0, 0), put(Math.cos(p), Math.sin(p)), put(Math.cos(q), Math.sin(q)));
    }
  }

  const height = Math.max(...vertices.map((v) => v[1]!));
  const out = Buffer.alloc(8 + vertices.length * STRIDE + indices.length * 2 + ((indices.length % 2) * 2));
  out.writeUInt32LE(vertices.length, 0);
  out.writeUInt32LE(indices.length, 4);
  vertices.forEach((v, i) => {
    const o = 8 + i * STRIDE;
    for (let a = 0; a < 3; a++) out.writeInt16LE(Math.round((v[a]! / 2) * 32767), o + a * 2);
    out.writeUInt8((v[10]! << 4) | v[9]!, o + 6); // 4 bit cao: hoa văn, 4 bit thấp: màu
    out.writeUInt8(v[11]!, o + 7);
    for (let a = 0; a < 3; a++) out.writeInt8(Math.round(v[3 + a]! * 127), o + 8 + a);
    out.writeUInt8(Math.round(v[6]! * 255), o + 11);
    for (let a = 0; a < 2; a++) out.writeInt16LE(Math.round(v[7 + a]! * 256), o + 12 + a * 2);
  });
  indices.forEach((v, i) => out.writeUInt16LE(v, 8 + vertices.length * STRIDE + i * 2));
  writeFileSync(`${folder}/${type}.bin`, out);
  console.log(`quân ${type}: ${vertices.length} đỉnh, ${indices.length / 3} tam giác, cao ${height.toFixed(2)}, ${(out.length / 1024).toFixed(0)} KB`);
}
