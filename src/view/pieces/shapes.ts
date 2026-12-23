import {
  BoxGeometry, CatmullRomCurve3, CircleGeometry, ConeGeometry, CylinderGeometry, LatheGeometry, SphereGeometry,
  TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RED, type PieceType, type Side } from '../../engine/types';
import { glyphCell } from './atlas';
import { Sculptor } from './sculptor';

export const DISC_RADIUS = 0.45;
export const DISC_HEIGHT = 0.16;

interface Colors {
  main: string;
  dark: string;
  trim: string;
  cloth: string;
  skin: string;
  hair: string;
  wood: string;
  metal: string;
  fur: string;
}
/** Đỏ mặc sáng, Đen mặc tối; khác nhau cả độ sáng chứ không chỉ màu. */
const COLORS: Record<Side, Colors> = {
  0: { main: '#ec4436', dark: '#b3231f', trim: '#ffc83d', cloth: '#fff1d6', skin: '#ffd8b4', hair: '#6b3a2a', wood: '#d98a48', metal: '#ffd36b', fur: '#ffe9cf' },
  1: { main: '#34406e', dark: '#222a4c', trim: '#3fd0c0', cloth: '#7f8fc4', skin: '#f0c49c', hair: '#20202e', wood: '#5b4a6b', metal: '#8fa3c8', fur: '#7c86ab' },
};

const ball = new SphereGeometry(1, 20, 14);
const cube = new RoundedBoxGeometry(1, 1, 1, 2, 0.12);
const plank = new BoxGeometry(1, 1, 1);
const rod = new CylinderGeometry(1, 1, 1, 16);
const cone = new ConeGeometry(1, 1, 20);
const ring = (tube: number) => new TorusGeometry(1, tube, 8, 22);
/** Miếng cầu ở mặt trước, hơi ngửa lên để máy quay từ trên cao vẫn thấy mặt. */
const facePatch = (up = 0.42, spread = 1.5) =>
  new SphereGeometry(1.02, 14, 12, Math.PI / 2 - spread / 2, spread, Math.PI / 2 - up - spread / 2, spread);
const lathe = (points: [number, number][], segments = 24) => new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), segments);
const tube = (points: [number, number, number][], radius: number) =>
  new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), 14, radius, 8);

/** Độ ngả của nòng pháo so với phương thẳng đứng. */
const BARREL = 1.2;

const CHARACTERS: Record<PieceType, (s: Sculptor, c: Colors) => void> = {
  // Tướng: bụng tròn, mũ cao, áo choàng, râu dài
  1(s, c) {
    s.character(0, [0, 0, -0.1])
      .add(lathe([[0.34, 0], [0.33, 0.1], [0.24, 0.34], [0.14, 0.44]]), c.dark, { at: [0, 0.14, -0.05], sway: 0.15 })
      .add(ball, c.main, { at: [0, 0.32, 0.03], scale: [0.25, 0.22, 0.22] })
      .add(ring(0.16), c.trim, { at: [0, 0.31, 0.03], turn: [Math.PI / 2, 0, 0], scale: [0.245, 0.215, 0.24] })
      .add(ball, c.trim, { at: [-0.24, 0.44, 0], scale: [0.1, 0.07, 0.1] })
      .add(ball, c.trim, { at: [0.24, 0.44, 0], scale: [0.1, 0.07, 0.1] })
      .add(ball, c.skin, { at: [0, 0.62, 0.02], scale: [0.21, 0.19, 0.19] })
      .decal(facePatch(), 'face', { at: [0, 0.62, 0.02], scale: [0.21, 0.19, 0.19] })
      .add(cone, c.hair, { at: [0, 0.49, 0.22], turn: [Math.PI - 0.35, 0, 0], scale: [0.1, 0.22, 0.05], sway: 0.4 })
      .add(ball, c.hair, { at: [-0.06, 0.575, 0.2], turn: [0, 0, 0.5], scale: [0.065, 0.024, 0.03] })
      .add(ball, c.hair, { at: [0.06, 0.575, 0.2], turn: [0, 0, -0.5], scale: [0.065, 0.024, 0.03] })
      .add(rod, c.trim, { at: [0, 0.79, -0.04], turn: [-0.2, 0, 0], scale: [0.17, 0.055, 0.16] })
      .add(lathe([[0.13, 0], [0.14, 0.12], [0.17, 0.2], [0.1, 0.22], [0, 0.22]], 6), c.main, { at: [0, 0.8, -0.05], turn: [-0.2, 0, 0] })
      .add(ball, c.trim, { at: [0, 1.04, -0.1], scale: 0.045 });
  },
  // Sĩ: gầy, mũ cánh chuồn, cầm quạt
  2(s, c) {
    s.character(0, [0, 0, -0.1])
      .add(lathe([[0.2, 0], [0.17, 0.06], [0.1, 0.36], [0.07, 0.42]]), c.cloth, { at: [0, 0.14, 0] })
      .add(plank, c.main, { at: [0, 0.34, 0.085], turn: [-0.2, 0, 0], scale: [0.06, 0.36, 0.03] })
      .add(ball, c.cloth, { at: [-0.14, 0.38, 0.04], turn: [0, 0, -0.6], scale: [0.06, 0.13, 0.06] })
      .add(ball, c.skin, { at: [0, 0.66, 0.01], scale: [0.18, 0.18, 0.17] })
      .decal(facePatch(), 'face', { at: [0, 0.66, 0.01], scale: [0.18, 0.18, 0.17] })
      .add(rod, c.dark, { at: [0, 0.81, -0.02], scale: [0.16, 0.08, 0.15] })
      .add(cube, c.dark, { at: [0, 0.9, -0.05], scale: [0.2, 0.14, 0.14] })
      .add(ball, c.dark, { at: [-0.29, 0.83, -0.06], turn: [0, 0, 0.12], scale: [0.17, 0.045, 0.02], sway: 0.35 })
      .add(ball, c.dark, { at: [0.29, 0.83, -0.06], turn: [0, 0, -0.12], scale: [0.17, 0.045, 0.02], sway: 0.35 })
      .add(ball, c.trim, { at: [0, 0.84, 0.13], scale: 0.032 })
      .add(new CylinderGeometry(1, 1, 1, 16, 1, false, -1.1, 2.2), c.trim, { at: [0.25, 0.36, 0.1], turn: [Math.PI / 2 - 0.4, 0, Math.PI], scale: [0.2, 0.025, 0.24], sway: 0.5 })
      .add(ball, c.skin, { at: [0.22, 0.37, 0.09], scale: 0.045 });
  },
  // Tượng: voi con mập, tai to
  3(s, c) {
    s.character(0, [0, 0, -0.08])
      .add(ball, c.fur, { at: [0, 0.32, -0.08], scale: [0.27, 0.22, 0.25] })
      .add(ball, c.main, { at: [0, 0.4, -0.12], scale: [0.25, 0.17, 0.2] })
      .add(ball, c.fur, { at: [0, 0.6, 0.04], scale: [0.24, 0.22, 0.21] })
      .decal(facePatch(0.34), 'face', { at: [0, 0.6, 0.04], scale: [0.24, 0.22, 0.21] })
      .add(ball, c.fur, { at: [-0.32, 0.62, -0.02], turn: [0, 0.35, 0.15], scale: [0.18, 0.21, 0.045], sway: 0.7 })
      .add(ball, c.fur, { at: [0.32, 0.62, -0.02], turn: [0, -0.35, -0.15], scale: [0.18, 0.21, 0.045], sway: 0.7 })
      .add(ball, '#ff9e94', { at: [-0.32, 0.61, 0.02], turn: [0, 0.35, 0.15], scale: [0.12, 0.15, 0.035], sway: 0.7 })
      .add(ball, '#ff9e94', { at: [0.32, 0.61, 0.02], turn: [0, -0.35, -0.15], scale: [0.12, 0.15, 0.035], sway: 0.7 })
      .add(tube([[0, 0.56, 0.2], [0.03, 0.51, 0.3], [0.12, 0.51, 0.34], [0.19, 0.58, 0.32], [0.18, 0.66, 0.29]], 0.048), c.fur, { sway: 0.3 })
      .add(cone, '#fffaf0', { at: [-0.12, 0.44, 0.23], turn: [2.3, 0, 0.2], scale: [0.03, 0.13, 0.03] })
      .add(cone, '#fffaf0', { at: [0.12, 0.44, 0.23], turn: [2.3, 0, -0.2], scale: [0.03, 0.13, 0.03] })
      .add(ball, c.trim, { at: [0, 0.81, 0.0], scale: [0.12, 0.04, 0.12] })
      .add(ball, c.main, { at: [0, 0.86, 0.0], scale: 0.045 });
  },
  // Mã: ngựa chibi, bờm dựng
  4(s, c) {
    s.character(0.62, [0.02, 0, -0.08]);
    for (const [x, z] of [[-0.1, -0.14], [0.1, -0.14], [-0.1, 0.1], [0.1, 0.1]] as const) {
      s.add(rod, c.fur, { at: [x, 0.22, z], scale: [0.05, 0.18, 0.05] });
    }
    s.add(ball, c.fur, { at: [0, 0.37, -0.03], scale: [0.17, 0.15, 0.24] })
      .add(ball, c.main, { at: [0, 0.42, -0.04], scale: [0.175, 0.12, 0.14] })
      .add(rod, c.fur, { at: [0, 0.52, 0.12], turn: [0.35, 0, 0], scale: [0.09, 0.26, 0.1] })
      .add(ball, c.fur, { at: [0, 0.72, 0.14], scale: [0.165, 0.165, 0.17] })
      .decal(facePatch(0.42, 1.75), 'face', { at: [0, 0.72, 0.14], scale: [0.165, 0.165, 0.17] })
      .add(ball, c.cloth, { at: [0, 0.64, 0.3], scale: [0.115, 0.095, 0.12] })
      .add(ball, c.dark, { at: [-0.045, 0.665, 0.405], scale: 0.018 })
      .add(ball, c.dark, { at: [0.045, 0.665, 0.405], scale: 0.018 })
      .add(cone, c.fur, { at: [-0.1, 0.92, 0.08], turn: [-0.1, 0, 0.25], scale: [0.045, 0.15, 0.035], sway: 0.4 })
      .add(cone, c.fur, { at: [0.1, 0.92, 0.08], turn: [-0.1, 0, -0.25], scale: [0.045, 0.15, 0.035], sway: 0.4 });
    for (const [i, [y, z]] of ([[0.92, 0.12], [0.88, 0.0], [0.78, -0.06], [0.66, -0.06], [0.55, -0.08]] as const).entries()) {
      s.add(cone, c.main, { at: [0, y, z], turn: [-0.25 - i * 0.3, 0, 0], scale: [0.05, 0.2, 0.09], sway: 0.6 });
    }
    s.add(ball, c.main, { at: [0, 0.38, -0.3], turn: [0.7, 0, 0], scale: [0.055, 0.17, 0.055], sway: 1 });
  },
  // Xe: chiến xa hai bánh có mặt, có lọng
  5(s, c) {
    s.character(0, [0, 0, -0.08])
      .add(cube, c.main, { at: [0, 0.45, 0], scale: [0.42, 0.4, 0.36] })
      .add(cube, c.trim, { at: [0, 0.65, -0.02], scale: [0.45, 0.05, 0.36] })
      .decal(new CircleGeometry(1, 24), 'face', { at: [0, 0.49, 0.196], turn: [-0.12, 0, 0], scale: 0.2 })
      .add(cube, c.dark, { at: [0, 0.27, 0.17], scale: [0.36, 0.06, 0.06] })
      .add(rod, c.wood, { at: [0, 0.78, -0.15], scale: [0.022, 0.3, 0.022] })
      .add(cone, c.main, { at: [0, 0.96, -0.15], scale: [0.23, 0.12, 0.23], sway: 0.15 })
      .add(ring(0.09), c.trim, { at: [0, 0.91, -0.15], turn: [Math.PI / 2, 0, 0], scale: [0.22, 0.22, 0.22], sway: 0.15 })
      .add(ball, c.trim, { at: [0, 1.03, -0.15], scale: 0.035 });
    for (const x of [-0.27, 0.27]) {
      s.add(ring(0.17), c.wood, { at: [x, 0.34, 0], turn: [0, Math.PI / 2, 0], scale: [0.19, 0.19, 0.22] })
        .add(plank, c.wood, { at: [x, 0.34, 0], scale: [0.035, 0.36, 0.045] })
        .add(plank, c.wood, { at: [x, 0.34, 0], scale: [0.035, 0.045, 0.36] })
        .add(ball, c.trim, { at: [x, 0.34, 0], scale: [0.05, 0.055, 0.055] });
    }
  },
  // Pháo: khẩu pháo lùn, mắt trên nòng
  6(s, c) {
    s.character(-0.5, [0, 0, -0.12])
      .add(cube, c.wood, { at: [0, 0.25, -0.02], scale: [0.26, 0.12, 0.44] })
      .add(lathe([[0, -0.3], [0.14, -0.28], [0.2, -0.14], [0.185, 0.1], [0.165, 0.24], [0.2, 0.27], [0.2, 0.35], [0.12, 0.35], [0.11, 0.2], [0, 0.2]]), c.main, { at: [0, 0.48, 0.02], turn: [BARREL, 0, 0] })
      .add(ring(0.13), c.trim, { at: [0, 0.48 + 0.31 * Math.cos(BARREL), 0.02 + 0.31 * Math.sin(BARREL)], turn: [BARREL - Math.PI / 2, 0, 0], scale: 0.19 })
      .add(ring(0.12), c.trim, { at: [0, 0.48 - 0.14 * Math.cos(BARREL), 0.02 - 0.14 * Math.sin(BARREL)], turn: [BARREL - Math.PI / 2, 0, 0], scale: 0.2 })
      .add(new CircleGeometry(0.12, 20), '#2a1c2b', { at: [0, 0.48 + 0.24 * Math.cos(BARREL), 0.02 + 0.24 * Math.sin(BARREL)], turn: [BARREL - Math.PI / 2, 0, 0] })
      .decal(facePatch(1.0, 1.7), 'face', { at: [0, 0.5, 0.05], scale: 0.262 })
      .add(tube([[0, 0.36, -0.2], [0, 0.46, -0.28], [0.04, 0.55, -0.3]], 0.016), c.cloth, { sway: 0.6 })
      .add(ball, '#ffb02e', { at: [0.05, 0.58, -0.3], scale: 0.04, sway: 0.6 });
    for (const x of [-0.2, 0.2]) {
      s.add(rod, c.wood, { at: [x, 0.3, 0.02], turn: [0, 0, Math.PI / 2], scale: [0.16, 0.07, 0.16] })
        .add(rod, c.trim, { at: [x, 0.3, 0.02], turn: [0, 0, Math.PI / 2], scale: [0.065, 0.1, 0.065] });
    }
  },
  // Tốt: lính nhỏ, nón rộng, giáo ngắn
  7(s, c) {
    s.character(0, [0, 0, -0.08])
      .add(lathe([[0.16, 0], [0.17, 0.05], [0.12, 0.24], [0.08, 0.28]]), c.main, { at: [0, 0.14, 0] })
      .add(ring(0.2), c.trim, { at: [0, 0.27, 0], turn: [Math.PI / 2, 0, 0], scale: [0.135, 0.135, 0.14] })
      .add(ball, c.skin, { at: [0, 0.52, 0.02], scale: [0.18, 0.165, 0.165] })
      .decal(facePatch(0.36), 'face', { at: [0, 0.52, 0.02], scale: [0.18, 0.165, 0.165] })
      .add(lathe([[0, 0.02], [0.32, -0.04], [0.33, -0.02], [0.1, 0.11], [0, 0.17]]), c.trim, { at: [0, 0.65, -0.08], turn: [-0.55, 0, 0] })
      .add(ball, c.main, { at: [0, 0.8, -0.17], scale: 0.04 })
      .add(rod, c.wood, { at: [0.24, 0.44, 0.04], turn: [0, 0, -0.08], scale: [0.018, 0.6, 0.018], sway: 0.2 })
      .add(cone, c.metal, { at: [0.265, 0.79, 0.04], turn: [0, 0, -0.08], scale: [0.045, 0.15, 0.03], sway: 0.2 })
      .add(ball, c.main, { at: [0.258, 0.71, 0.04], scale: [0.04, 0.03, 0.04], sway: 0.2 })
      .add(ball, c.skin, { at: [0.215, 0.36, 0.05], scale: 0.045 })
      .add(ball, c.skin, { at: [-0.17, 0.33, 0.05], scale: 0.045 });
  },
};

/** Đĩa có chữ Hán to trên mặt, huy hiệu chữ nghiêng phía trước và nhân vật đứng sau huy hiệu. */
export function sculptPiece(type: PieceType, side: Side): Sculptor {
  const [base, rim] = side === RED ? ['#f4d6a0', '#d63a31'] : ['#3b3357', '#3fd0c0'];
  const r = DISC_RADIUS;
  const h = DISC_HEIGHT;
  const s = new Sculptor()
    .add(lathe([[0, 0], [r - 0.03, 0], [r, 0.03], [r, h - 0.05], [r - 0.04, h], [0, h]], 32), base)
    .add(new TorusGeometry(r, 0.022, 6, 32), rim, { at: [0, h * 0.45, 0], turn: [Math.PI / 2, 0, 0] })
    .topView()
    .decal(new CircleGeometry(r - 0.045, 32), glyphCell(type, side), { at: [0, h + 0.003, 0], turn: [-Math.PI / 2, 0, 0] });
  CHARACTERS[type](s, COLORS[side]);

  const tilt = -0.75;
  s.character(0)
    .add(new CylinderGeometry(0.215, 0.215, 0.05, 28), rim, { at: [0, 0.25, 0.29], turn: [tilt + Math.PI / 2, 0, 0] })
    .decal(new CircleGeometry(0.195, 28), glyphCell(type, side), { at: [0, 0.25 + 0.028 * 0.68, 0.29 + 0.028 * 0.73], turn: [tilt, 0, 0] });
  return s;
}
