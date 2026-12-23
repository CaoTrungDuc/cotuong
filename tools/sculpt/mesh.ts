import type { Sdf } from './sdf.ts';

export interface Mesh { points: number[]; faces: number[] }

/** Lưới bề mặt (surface nets) từ hàm khoảng cách. */
export function polygonise(sdf: Sdf, h: number): Mesh {
  // Dò thô để biết khối nằm ở đâu, khỏi tính cả không gian
  const block = 6;
  const range = { min: [-0.62, -0.04, -0.62], n: [Math.ceil(1.24 / h / block), Math.ceil(1.24 / h / block), Math.ceil(1.24 / h / block)] } as const;
  const [nx, ny, nz] = range.n.map((n) => n * block) as [number, number, number];
  const X = nx + 1, Y = ny + 1;
  const values = new Map<number, number>();
  const at = (i: number, j: number, k: number) => {
    const id = i + X * (j + Y * k);
    let v = values.get(id);
    if (v === undefined) values.set(id, (v = sdf(range.min[0]! + i * h, range.min[1]! + j * h, range.min[2]! + k * h)));
    return v;
  };
  const points: number[] = [];
  const faces: number[] = [];
  const index = new Map<number, number>();
  const cells: [number, number, number][] = [];
  const reach = block * h * 0.87 * 2.2; // chừa lề vì sdf chỉ gần đúng
  for (let bk = 0; bk < range.n[2]; bk++) for (let bj = 0; bj < range.n[1]; bj++) for (let bi = 0; bi < range.n[0]; bi++) {
    const mid = (b: number, m: number) => m + (b + 0.5) * block * h;
    if (Math.abs(sdf(mid(bi, range.min[0]!), mid(bj, range.min[1]!), mid(bk, range.min[2]!))) > reach) continue;
    for (let k = bk * block; k < (bk + 1) * block; k++) for (let j = bj * block; j < (bj + 1) * block; j++) for (let i = bi * block; i < (bi + 1) * block; i++) {
      let sx = 0, sy = 0, sz = 0, n = 0;
      const c = [0, 1, 2, 3, 4, 5, 6, 7].map((q) => at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2)));
      if (c.every((v) => v < 0) || c.every((v) => v >= 0)) continue;
      for (const [a, b] of EDGES) {
        if ((c[a]! < 0) === (c[b]! < 0)) continue;
        const t = c[a]! / (c[a]! - c[b]!);
        sx += (a & 1) + t * ((b & 1) - (a & 1));
        sy += ((a >> 1) & 1) + t * (((b >> 1) & 1) - ((a >> 1) & 1));
        sz += (a >> 2) + t * ((b >> 2) - (a >> 2));
        n++;
      }
      index.set(i + X * (j + Y * k), points.length / 3);
      points.push(range.min[0]! + (i + sx / n) * h, range.min[1]! + (j + sy / n) * h, range.min[2]! + (k + sz / n) * h);
      cells.push([i, j, k]);
    }
  }
  const quad = (a?: number, b?: number, c?: number, d?: number, flip = false) => {
    if (a === undefined || b === undefined || c === undefined || d === undefined) return;
    if (!flip) faces.push(a, c, b, a, d, c);
    else faces.push(a, b, c, a, c, d);
  };
  for (const [i, j, k] of cells) {
    const s = at(i, j, k) < 0;
    const v = (a: number, b: number, c: number) => index.get(a + X * (b + Y * c));
    if (s !== at(i + 1, j, k) < 0) quad(v(i, j, k), v(i, j - 1, k), v(i, j - 1, k - 1), v(i, j, k - 1), s);
    if (s !== at(i, j + 1, k) < 0) quad(v(i, j, k), v(i, j, k - 1), v(i - 1, j, k - 1), v(i - 1, j, k), s);
    if (s !== at(i, j, k + 1) < 0) quad(v(i, j, k), v(i - 1, j, k), v(i - 1, j - 1, k), v(i, j - 1, k), s);
  }
  return { points, faces };
}
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]] as const;

/** Giảm lưới bằng sai số bậc hai (Garland-Heckbert), gộp cạnh rẻ nhất trước. */
export function simplify({ points, faces }: Mesh, target: number, maxError: number): Mesh {
  const count = points.length / 3;
  const quadrics = new Float64Array(count * 10);
  const facesOf: Set<number>[] = Array.from({ length: count }, () => new Set());
  const alive = new Uint8Array(faces.length / 3).fill(1);
  const normal = (a: number, b: number, c: number): [number, number, number, number] => {
    const ux = points[b * 3]! - points[a * 3]!, uy = points[b * 3 + 1]! - points[a * 3 + 1]!, uz = points[b * 3 + 2]! - points[a * 3 + 2]!;
    const vx = points[c * 3]! - points[a * 3]!, vy = points[c * 3 + 1]! - points[a * 3 + 1]!, vz = points[c * 3 + 2]! - points[a * 3 + 2]!;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    const l = Math.hypot(x, y, z) || 1e-12;
    return [x / l, y / l, z / l, l];
  };
  for (let f = 0; f < alive.length; f++) {
    const tri = [faces[f * 3]!, faces[f * 3 + 1]!, faces[f * 3 + 2]!] as const;
    const [a, b, c] = normal(...tri);
    const d = -(a * points[tri[0] * 3]! + b * points[tri[0] * 3 + 1]! + c * points[tri[0] * 3 + 2]!);
    const q = [a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d];
    for (const v of tri) {
      facesOf[v]!.add(f);
      for (let i = 0; i < 10; i++) quadrics[v * 10 + i]! += q[i]!;
    }
  }
  const cost = (a: number, b: number, x: number, y: number, z: number) => {
    const q = (i: number) => quadrics[a * 10 + i]! + quadrics[b * 10 + i]!;
    return q(0) * x * x + 2 * q(1) * x * y + 2 * q(2) * x * z + 2 * q(3) * x + q(4) * y * y + 2 * q(5) * y * z + 2 * q(6) * y + q(7) * z * z + 2 * q(8) * z + q(9);
  };
  const stamp = new Uint32Array(count);
  type Item = { c: number; a: number; b: number; p: [number, number, number]; s: number };
  const heap: Item[] = [];
  const push = (item: Item) => {
    let i = heap.push(item) - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p]!.c <= item.c) break;
      heap[i] = heap[p]!;
      i = p;
    }
    heap[i] = item;
  };
  const pop = () => {
    const top = heap[0]!;
    const last = heap.pop()!;
    if (heap.length) {
      let i = 0;
      for (;;) {
        let c = i * 2 + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && heap[c + 1]!.c < heap[c]!.c) c++;
        if (heap[c]!.c >= last.c) break;
        heap[i] = heap[c]!;
        i = c;
      }
      heap[i] = last;
    }
    return top;
  };
  const consider = (a: number, b: number) => {
    const A = [points[a * 3]!, points[a * 3 + 1]!, points[a * 3 + 2]!] as [number, number, number];
    const B = [points[b * 3]!, points[b * 3 + 1]!, points[b * 3 + 2]!] as [number, number, number];
    const M = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2] as [number, number, number];
    let p = M;
    let best = cost(a, b, ...M);
    for (const t of [A, B]) {
      const c = cost(a, b, ...t);
      if (c < best) [best, p] = [c, t];
    }
    // Phạt nhẹ cạnh dài để tam giác đều đặn
    push({ c: Math.max(0, best) + 1e-6 * Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]) ** 2, a, b, p, s: stamp[a]! + stamp[b]! });
  };
  for (let f = 0; f < alive.length; f++) for (let e = 0; e < 3; e++) {
    const a = faces[f * 3 + e]!, b = faces[f * 3 + ((e + 1) % 3)]!;
    if (a < b) consider(a, b);
  }
  let left = alive.length;
  const dead = new Uint8Array(count);
  while (left > target && heap.length) {
    const { c, a, b, p, s } = pop();
    if (dead[a] || dead[b] || s !== stamp[a]! + stamp[b]!) continue;
    if (c > maxError) break;
    // Không gộp nếu làm lật mặt hoặc rách lưới
    const shared = [...facesOf[a]!].filter((f) => facesOf[b]!.has(f));
    if (shared.length !== 2) continue;
    const ringOf = (v: number) => new Set([...facesOf[v]!].flatMap((f) => [faces[f * 3]!, faces[f * 3 + 1]!, faces[f * 3 + 2]!]));
    const ringA = ringOf(a);
    if ([...ringOf(b)].filter((v) => ringA.has(v)).length !== 4) continue;
    const flips = [a, b].some((v) =>
      [...facesOf[v]!].some((f) => {
        if (shared.includes(f)) return false;
        const tri = [faces[f * 3]!, faces[f * 3 + 1]!, faces[f * 3 + 2]!] as [number, number, number];
        const n0 = normal(...tri);
        const keep = points.slice(v * 3, v * 3 + 3);
        points[v * 3] = p[0]; points[v * 3 + 1] = p[1]; points[v * 3 + 2] = p[2];
        const n1 = normal(...tri);
        points[v * 3] = keep[0]!; points[v * 3 + 1] = keep[1]!; points[v * 3 + 2] = keep[2]!;
        return n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2] < 0.3;
      }));
    if (flips) continue;
    points[a * 3] = p[0]; points[a * 3 + 1] = p[1]; points[a * 3 + 2] = p[2];
    for (let i = 0; i < 10; i++) quadrics[a * 10 + i]! += quadrics[b * 10 + i]!;
    for (const f of facesOf[b]!) {
      if (shared.includes(f)) {
        alive[f] = 0;
        left--;
        for (let e = 0; e < 3; e++) facesOf[faces[f * 3 + e]!]!.delete(f);
      } else {
        for (let e = 0; e < 3; e++) if (faces[f * 3 + e] === b) faces[f * 3 + e] = a;
        facesOf[a]!.add(f);
      }
    }
    dead[b] = 1;
    stamp[a]!++;
    for (const v of ringOf(a)) if (v !== a) consider(a, v);
  }
  const remap = new Map<number, number>();
  const out: Mesh = { points: [], faces: [] };
  for (let f = 0; f < alive.length; f++) {
    if (!alive[f]) continue;
    for (let e = 0; e < 3; e++) {
      const v = faces[f * 3 + e]!;
      if (!remap.has(v)) {
        remap.set(v, out.points.length / 3);
        out.points.push(points[v * 3]!, points[v * 3 + 1]!, points[v * 3 + 2]!);
      }
      out.faces.push(remap.get(v)!);
    }
  }
  return out;
}
