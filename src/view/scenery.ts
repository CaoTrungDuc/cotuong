import {
  BoxGeometry, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, PlaneGeometry,
  Quaternion, ShaderMaterial, SphereGeometry, Vector3,
  type BufferGeometry, type ColorRepresentation, type IUniform, type Object3D,
} from 'three';
import { mergeColored } from './colored';
import { toon } from './materials';

type Part = [BufferGeometry, ColorRepresentation];
const GROUND = -0.75;

/** Số ngẫu nhiên cố định, để lần nào mở cảnh cũng giống nhau. */
function randomizer(seed: number): (min: number, max: number) => number {
  return (min, max) => {
    seed = (seed * 48271) % 2147483647;
    return min + (seed / 2147483647) * (max - min);
  };
}

/** Đảo nổi, hai trại, đảo nhỏ và biển mây lúc chạng vạng. Tất cả gộp lại còn vài lệnh vẽ. */
export function createScenery(time: IUniform<number>): Object3D {
  const group = new Group();
  const near: Part[] = [];
  island(near, 0, GROUND, 0, 8.4, 9.4, 11);
  meadow(near);
  camp(near, 1);
  camp(near, -1);

  const far: Part[] = [];
  const random = randomizer(77);
  for (const [x, y, z, size] of [
    [-11, -5, -9, 1.7], [10.5, -6, -11, 2.1], [-3, -9, -17, 1.9], [12.5, -4.5, 1, 1.5], [-13, -7, 3, 2], [7, -10, 13, 1.8], [-8, -9, 13, 1.7],
  ] as const) {
    island(far, x, y, z, size, size * 0.85, Math.round(x * 13 + 200));
    far.push(...tree(x + random(-0.4, 0.4), y, z - size * 0.2, size * 0.75, z % 2 ? '#ff9ec4' : '#ffb26b'));
    if (size > 1.75) far.push(...pagoda(x - size * 0.35, y, z + size * 0.15, size * 0.42));
  }

  const nearMesh = new Mesh(mergeColored(near), toon('#ffffff'));
  nearMesh.material.vertexColors = true;
  nearMesh.receiveShadow = true;
  const farMesh = new Mesh(mergeColored(far), nearMesh.material);
  group.add(nearMesh, farMesh, clouds(random), cloudSea(time));
  return group;
}

/** Tảng đá treo lơ lửng: mặt cỏ phẳng, bên dưới nhọn dần. */
function island(parts: Part[], x: number, y: number, z: number, rx: number, rz: number, seed: number): void {
  const random = randomizer(seed);
  const wobble = Array.from({ length: 18 }, () => random(0.9, 1.08));
  const shape = (geometry: BufferGeometry, squash: (y: number) => number) => {
    const p = geometry.attributes.position!;
    for (let i = 0; i < p.count; i++) {
      const angle = Math.atan2(p.getZ(i), p.getX(i));
      const k = wobble[Math.round(((angle + Math.PI) / (2 * Math.PI)) * 18) % 18]! * squash(p.getY(i));
      p.setXYZ(i, p.getX(i) * rx * k, p.getY(i), p.getZ(i) * rz * k);
    }
    const flat = geometry.toNonIndexed();
    flat.computeVertexNormals();
    return flat;
  };
  const depth = (rx + rz) * 0.45;
  const grass = shape(new CylinderGeometry(1, 0.97, 0.3, 18), () => 1).translate(x, y - 0.15, z);
  const soil = shape(new CylinderGeometry(0.96, 0.9, 0.5, 18), () => 1).translate(x, y - 0.5, z);
  const rock = shape(new CylinderGeometry(0.9, 0.12, depth, 18, 4), (h) => 0.85 + 0.2 * Math.sin(h * 2.2 + seed)).translate(x, y - 0.7 - depth / 2, z);
  parts.push([grass, '#5fae7a'], [soil, '#a8694f'], [rock, '#7b5a86']);
}

/** Mảng cỏ đậm nhạt, hoa dại, bụi cây, và mấy tảng đá chỗ nước đổ ra. */
function meadow(parts: Part[]): void {
  const random = randomizer(4242);
  const spot = (): [number, number] => {
    for (;;) {
      const x = random(-7.6, 7.6);
      const z = random(-8.6, 8.6);
      const onBoard = Math.abs(x) < 5.6 && Math.abs(z) < 6.1;
      if (!onBoard && Math.abs(z) > 0.8 && (x / 7.4) ** 2 + (z / 8.4) ** 2 < 1) return [x, z];
    }
  };
  for (let i = 0; i < 26; i++) {
    const [x, z] = spot();
    const r = random(0.35, 0.95);
    parts.push([new CylinderGeometry(r, r, 0.01, 14).scale(1, 1, 0.7).translate(x, GROUND + 0.004 + i * 0.0006, z), i % 2 ? '#4f9d6e' : '#74c088']);
  }
  for (let i = 0; i < 60; i++) {
    const [x, z] = spot();
    parts.push([new IcosahedronGeometry(random(0.05, 0.08), 0).translate(x, GROUND + 0.06, z), ['#fff3d6', '#ffc83d', '#ff9ec4'][i % 3]!]);
  }
  for (let i = 0; i < 12; i++) {
    const [x, z] = spot();
    parts.push([new IcosahedronGeometry(random(0.18, 0.3), 1).scale(1.2, 0.8, 1).translate(x, GROUND + 0.1, z), '#3f8a63']);
  }
  for (const [x, z, r] of [[-5.5, -0.4, 0.3], [-5.6, 0.32, 0.36], [-5.75, -0.05, 0.42], [5.7, -0.55, 0.24], [5.75, 0.55, 0.28], [7.2, -0.5, 0.2], [8, 0.5, 0.22]] as const) {
    parts.push([new IcosahedronGeometry(r, 0).translate(x, GROUND + r * 0.7, z), '#8a7196']);
  }
}

function tree(x: number, y: number, z: number, size: number, leaf: string): Part[] {
  const parts: Part[] = [[new CylinderGeometry(0.06, 0.1, 0.8, 7).scale(size, size, size).translate(x, y + 0.4 * size, z), '#6b4058']];
  for (const [dx, dy, dz, r] of [[0, 1.05, 0, 0.42], [-0.32, 0.85, 0.1, 0.3], [0.33, 0.88, 0.05, 0.32], [0.05, 0.8, 0.3, 0.28]] as const) {
    parts.push([new IcosahedronGeometry(r * size, 1).translate(x + dx * size, y + dy * size, z + dz * size), leaf]);
  }
  return parts;
}

function pagoda(x: number, y: number, z: number, size: number): Part[] {
  const parts: Part[] = [];
  for (let i = 0; i < 3; i++) {
    const w = 1 - i * 0.22;
    parts.push(
      [new BoxGeometry(w * 0.7, 0.5, w * 0.7).scale(size, size, size).translate(x, y + (0.25 + i * 0.75) * size, z), '#fff0d8'],
      [new ConeGeometry(w * 0.82, 0.36, 4).rotateY(Math.PI / 4).scale(size, size, size).translate(x, y + (0.66 + i * 0.75) * size, z), '#d2453d'],
    );
  }
  return parts;
}

/** Trại của mỗi bên: lều, cờ, trống, đèn lồng. `s`: 1 là Đỏ ở phía gần, -1 là Đen ở phía xa. */
function camp(parts: Part[], s: 1 | -1): void {
  const [main, trim, leaf] = s > 0 ? ['#d63a31', '#ffc83d', '#ffb26b'] : ['#33416f', '#3fd0c0', '#a58be0'];
  const add = (geometry: BufferGeometry, x: number, y: number, z: number, color: string) =>
    parts.push([geometry.translate(x, GROUND + y, z * s), color]);

  for (const x of [-2.9, 2.9]) {
    add(new CylinderGeometry(0.62, 0.66, 0.42, 12), x, 0.21, 7.3, '#fff0d8');
    // Mái lều sọc: mỗi múi một màu
    for (let i = 0; i < 12; i++) {
      add(new ConeGeometry(0.82, 0.62, 1, 1, true, (i * Math.PI) / 6, Math.PI / 6), x, 0.72, 7.3, i % 2 ? main : trim);
    }
    add(new SphereGeometry(0.09, 10, 8), x, 1.05, 7.3, trim);
  }
  for (const x of [-4.7, -1.2, 1.2, 4.7]) {
    const z = Math.abs(x) > 4 ? 6.6 : 7;
    add(new CylinderGeometry(0.035, 0.035, 1.5, 6), x, 0.75, z, '#6b4058');
    add(new BoxGeometry(0.5, 0.66, 0.03), x + 0.27, 1.12, z, main);
    add(new BoxGeometry(0.5, 0.1, 0.04), x + 0.27, 0.8, z, trim);
    add(new SphereGeometry(0.06, 8, 6), x, 1.53, z, trim);
  }
  // Trống trận
  add(new CylinderGeometry(0.36, 0.36, 0.4, 14).rotateX(Math.PI / 2), 0, 0.46, 7.2, main);
  add(new CylinderGeometry(0.3, 0.3, 0.44, 14).rotateX(Math.PI / 2), 0, 0.46, 7.2, '#fff0d8');
  for (const x of [-6.4, 6.4]) {
    parts.push(...tree(x, GROUND, 4.4 * s, 1.15, leaf), ...tree(x * 1.04, GROUND, 1.9 * s, 0.85, leaf));
    add(new CylinderGeometry(0.04, 0.05, 1, 6), x * 0.93, 0.5, 3.1, '#6b4058');
    add(new SphereGeometry(0.17, 10, 8).scale(1, 1.15, 1), x * 0.93, 1.08, 3.1, '#ffd36b');
  }
}

function clouds(random: (min: number, max: number) => number): InstancedMesh {
  const puff = mergeColored(
    ([[0, 0, 0, 1], [-0.95, -0.12, 0.1, 0.72], [0.98, -0.1, 0, 0.78], [0.35, 0.36, -0.2, 0.75], [-1.65, -0.26, 0, 0.42], [1.7, -0.24, 0.1, 0.46]] as const)
      .map(([x, y, z, r]) => [new SphereGeometry(r, 16, 10).scale(1, 0.62, 0.8).translate(x, y, z), '#ffffff']),
  );
  const spots: [number, number, number, number][] = [
    [-8.5, -3.2, -7.5, 1.3], [8.6, -3.6, -7, 1.5], [0.5, -5, -13, 1.9], [-6, -6, -14, 1.6], [6.5, -6, -15, 1.7],
    [-9.6, -3, 7.5, 1.4], [9.4, -3.4, 8, 1.5], [0, -4.6, 11.6, 1.7], [-12, -4, -2, 1.7], [12, -5, 5, 1.6],
  ];
  for (let i = 0; i < 16; i++) spots.push([random(-20, 20), random(-13, -9), random(-24, 18), random(1.4, 2.6)]);
  const mesh = new InstancedMesh(puff, toon('#efd9ff'), spots.length);
  spots.forEach(([x, y, z, size], i) =>
    mesh.setMatrixAt(i, new Matrix4().compose(new Vector3(x, y, z), new Quaternion(), new Vector3(size, size, size))),
  );
  return mesh;
}

/** Nền xa nhất: biển mây trôi chậm, sáng ấm về phía mặt trời lặn. */
function cloudSea(time: IUniform<number>): Mesh {
  const material = new ShaderMaterial({
    uniforms: { uTime: time },
    vertexShader: `varying vec2 vPos;
      void main() { vPos = (modelMatrix * vec4(position, 1.0)).xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uTime; varying vec2 vPos;
      float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        vec2 p = vPos * 0.11 + vec2(uTime * 0.02, 0.0);
        float n = noise(p) * 0.55 + noise(p * 2.1 + 7.0) * 0.3 + noise(p * 4.3 + 3.0) * 0.15;
        float glow = smoothstep(26.0, -34.0, vPos.y + vPos.x * 0.35);
        vec3 deep = mix(vec3(0.20, 0.15, 0.42), vec3(0.42, 0.20, 0.50), glow);
        vec3 mid = mix(vec3(0.33, 0.25, 0.58), vec3(0.78, 0.36, 0.55), glow);
        vec3 high = mix(vec3(0.52, 0.42, 0.76), vec3(1.0, 0.62, 0.52), glow);
        vec3 color = mix(deep, mid, smoothstep(0.42, 0.46, n));
        color = mix(color, high, smoothstep(0.58, 0.62, n));
        gl_FragColor = vec4(color, 1.0);
      }`,
    depthWrite: false,
  });
  const mesh = new Mesh(new PlaneGeometry(140, 140).rotateX(-Math.PI / 2), material);
  mesh.position.y = -18;
  mesh.renderOrder = -1;
  return mesh;
}
