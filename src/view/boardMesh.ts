import {
  BoxGeometry, CylinderGeometry, Group, Matrix4, Mesh, PlaneGeometry, ShaderMaterial,
  type BufferGeometry, type ColorRepresentation, type IUniform, type Object3D,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { COLS, ROWS } from '../engine/types';
import { mergeColored } from './colored';
import { BOARD_HALF_X, BOARD_HALF_Z } from './layout';
import { HAN_FONT, canvasTexture, toon } from './materials';

const SCALE = 144; // pixel trên một đơn vị bàn cờ
/** Nửa bề rộng lòng sông. Mặt gỗ dừng ở đây, bên dưới là nước. */
const RIVER_HALF = 0.32;
const WATER_Y = -0.13;

export function createBoardMesh(time: IUniform<number>): Object3D {
  const group = new Group();
  const width = BOARD_HALF_X * 2;
  const half = BOARD_HALF_Z - RIVER_HALF; // chiều sâu mỗi nửa bàn
  const texture = drawFace(width, BOARD_HALF_Z * 2);
  const faceMaterial = toon('#ffffff', texture);

  for (const side of [-1, 1]) {
    // Mỗi nửa bàn lấy phần texture của mình
    const face = new PlaneGeometry(width, half);
    const uv = face.attributes.uv!;
    for (let i = 0; i < uv.count; i++) {
      const z = side < 0 ? BOARD_HALF_Z - (1 - uv.getY(i)) * half : -RIVER_HALF - (1 - uv.getY(i)) * half;
      uv.setY(i, (z + BOARD_HALF_Z) / (BOARD_HALF_Z * 2));
    }
    const mesh = new Mesh(face, faceMaterial);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(0, 0, side * (RIVER_HALF + half / 2));
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  const wood: [BufferGeometry, ColorRepresentation][] = [];
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string, round = 0.05) =>
    wood.push([new RoundedBoxGeometry(w, h, d, 2, round).applyMatrix4(new Matrix4().makeTranslation(x, y, z)), color]);
  const frame = 0.28;
  for (const s of [-1, 1]) {
    wood.push([new BoxGeometry(width, 0.4, half).translate(0, -0.202, s * (RIVER_HALF + half / 2)), '#9a5a30']);
    // Khung sơn mài, mỗi trại một màu
    const lacquer = s > 0 ? '#c0342c' : '#33416f';
    const trim = s > 0 ? '#ffc83d' : '#3fd0c0';
    box(width + frame * 2, 0.62, frame, 0, -0.24, s * (BOARD_HALF_Z + frame / 2), lacquer);
    for (const x of [-1, 1]) {
      box(frame, 0.62, half + 0.06, x * (BOARD_HALF_X + frame / 2), -0.24, s * (RIVER_HALF + half / 2 + 0.03), lacquer);
      box(0.46, 0.74, 0.46, x * (BOARD_HALF_X + frame / 2), -0.22, s * (BOARD_HALF_Z + frame / 2), trim, 0.1);
      wood.push([new CylinderGeometry(0.12, 0.16, 0.12, 16).translate(x * (BOARD_HALF_X + frame / 2), 0.2, s * (BOARD_HALF_Z + frame / 2)), lacquer]);
      // Trụ cầu hai bên cửa sông
      box(0.38, 0.7, 0.22, x * (BOARD_HALF_X + frame / 2), -0.2, s * (RIVER_HALF + 0.12), trim, 0.08);
    }
  }
  box(width + frame * 2 + 0.5, 0.3, (BOARD_HALF_Z + frame) * 2 + 0.5, 0, -0.62, 0, '#5b3a52', 0.12);
  const body = new Mesh(mergeColored(wood), toon('#ffffff'));
  body.material.vertexColors = true;
  body.receiveShadow = true;
  body.castShadow = true;
  group.add(body, createRiver(time), createRiverNames());
  return group;
}

/** Đường nước nhìn ngang: qua bàn cờ, đổ xuống cỏ, chảy tới mép đảo rồi thành thác. */
const FLOW = [[-5.25, WATER_Y], [5.25, WATER_Y], [5.5, -0.3], [5.62, -0.7], [8.6, -0.7], [8.95, -1.1], [9.2, -2.4], [9.3, -8]] as const;

function createRiver(time: IUniform<number>): Mesh {
  const geometry = new PlaneGeometry(1, RIVER_HALF * 2, FLOW.length - 1, 1).rotateX(-Math.PI / 2);
  const position = geometry.attributes.position!;
  const uv = geometry.attributes.uv!;
  let length = 0;
  FLOW.forEach(([x, y], i) => {
    if (i > 0) length += Math.hypot(x - FLOW[i - 1]![0], y - FLOW[i - 1]![1]);
    for (const k of [i, i + FLOW.length]) {
      position.setX(k, x);
      position.setY(k, y);
      uv.setX(k, length);
    }
  });
  const material = new ShaderMaterial({
    uniforms: { uTime: time },
    vertexShader: `varying vec2 vPos; varying float vFall;
      void main() {
        vPos = vec2(uv.x, uv.y * ${(RIVER_HALF * 2).toFixed(2)});
        vFall = -position.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `uniform float uTime; varying vec2 vPos; varying float vFall;
      void main() {
        vec2 p = vPos;
        float wave = sin(p.x * 2.3 - uTime * 1.6 + sin(p.y * 9.0 + uTime) * 0.7)
                   + sin(p.x * 5.1 - uTime * 2.7 - p.y * 11.0) * 0.6;
        vec3 color = mix(vec3(0.07, 0.36, 0.55), vec3(0.12, 0.55, 0.70), step(-0.2, wave));
        color = mix(color, vec3(0.36, 0.83, 0.86), step(1.05, wave));
        color = mix(color, vec3(0.93, 1.0, 0.98), step(1.46, wave));
        float bank = min(p.y, ${(RIVER_HALF * 2).toFixed(2)} - p.y);
        color = mix(vec3(0.80, 0.97, 0.96), color, step(0.035 + 0.018 * sin(p.x * 6.0 - uTime * 2.0), bank));
        float foam = smoothstep(0.75, 1.6, vFall) * step(0.1, sin(p.y * 34.0 + sin(p.x * 3.0 - uTime * 7.0)) + 0.5);
        gl_FragColor = vec4(mix(color, vec3(0.9, 0.99, 1.0), foam * 0.6), 1.0 - smoothstep(2.0, 6.0, vFall));
        #include <colorspace_fragment>
      }`,
    transparent: true,
  });
  return new Mesh(geometry, material);
}

/** 楚河 漢界 nổi trên mặt nước. */
function createRiverNames(): Mesh {
  const texture = canvasTexture(2048, 176, (ctx) => {
    ctx.font = `132px "${HAN_FONT}"`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 16;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0d3a5c';
    ctx.fillStyle = '#fff3cf';
    [['楚', 420], ['河', 680], ['漢', 1368], ['界', 1628]].forEach(([ch, x]) => {
      ctx.strokeText(ch as string, x as number, 94);
      ctx.fillText(ch as string, x as number, 94);
    });
  });
  const material = toon('#ffffff', texture);
  material.transparent = true;
  const mesh = new Mesh(new PlaneGeometry(7, 0.6), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = WATER_Y + 0.02;
  mesh.renderOrder = 1;
  return mesh;
}

function drawFace(width: number, depth: number) {
  return canvasTexture(Math.round(width * SCALE), Math.round(depth * SCALE), (ctx) => {
    const { width: W, height: H } = ctx.canvas;
    const x = (col: number) => (col - (COLS - 1) / 2 + width / 2) * SCALE;
    const y = (row: number) => (row - (ROWS - 1) / 2 + depth / 2) * SCALE;

    // Ván ghép, mỗi tấm đậm nhạt khác nhau
    const tones = ['#e0a062', '#d99657', '#e4a86b', '#dc9b5c'];
    const planks = 12;
    for (let i = 0; i < planks; i++) {
      const top = (i / planks) * H;
      ctx.fillStyle = tones[(i * 7) % tones.length]!;
      ctx.fillRect(0, top, W, H / planks + 1);
      ctx.strokeStyle = 'rgb(150 86 44 / 0.28)';
      ctx.lineWidth = 3;
      for (let k = 1; k < 4; k++) {
        const gy = top + (k / 4) * (H / planks);
        const wobble = 10 * Math.sin(i * 2.3 + k * 1.7);
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.bezierCurveTo(W * 0.3, gy + wobble, W * 0.65, gy - wobble * 1.3, W, gy + wobble * 0.5);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgb(120 62 34 / 0.45)';
      ctx.fillRect(0, top - 2, W, 4);
    }

    const palace = (top: number, fill: string) => {
      ctx.fillStyle = fill;
      ctx.fillRect(x(3), y(top), 2 * SCALE, 2 * SCALE);
    };
    palace(7, 'rgb(206 52 42 / 0.42)');
    palace(0, 'rgb(44 66 122 / 0.46)');

    // Nét khắc: vệt sáng lệch xuống dưới nét tối
    const engrave = (draw: () => void, line: number) => {
      ctx.lineCap = ctx.lineJoin = 'round';
      for (const [color, shift, extra] of [['rgb(255 226 170 / 0.75)', 4, 1], ['#5a2c1e', 0, 0]] as const) {
        ctx.save();
        ctx.translate(shift * 0.5, shift);
        ctx.strokeStyle = color;
        ctx.lineWidth = line + extra;
        draw();
        ctx.restore();
      }
    };
    const line = (c1: number, r1: number, c2: number, r2: number) => {
      ctx.beginPath();
      ctx.moveTo(x(c1), y(r1));
      ctx.lineTo(x(c2), y(r2));
      ctx.stroke();
    };
    engrave(() => {
      for (let row = 0; row < ROWS; row++) line(0, row, 8, row);
      for (let col = 0; col < COLS; col++) {
        line(col, 0, col, 4);
        line(col, 5, col, 9);
      }
      for (const top of [0, 7]) {
        line(3, top, 5, top + 2);
        line(5, top, 3, top + 2);
      }
    }, 6);
    engrave(() => ctx.strokeRect(x(0) - 24, y(0) - 24, 8 * SCALE + 48, 9 * SCALE + 48), 12);

    // Dấu góc ở chỗ Pháo và Tốt
    const marks = [[1, 2], [7, 2], [1, 7], [7, 7], ...[0, 2, 4, 6, 8].flatMap((c) => [[c, 3], [c, 6]])] as [number, number][];
    engrave(() => {
      for (const [col, row] of marks) {
        for (const sx of [-1, 1]) {
          if (col + sx < 0 || col + sx >= COLS) continue;
          for (const sy of [-1, 1]) {
            ctx.beginPath();
            ctx.moveTo(x(col) + sx * 14, y(row) + sy * 40);
            ctx.lineTo(x(col) + sx * 14, y(row) + sy * 14);
            ctx.lineTo(x(col) + sx * 40, y(row) + sy * 14);
            ctx.stroke();
          }
        }
      }
    }, 5);

    // Hoa văn mây ở bốn góc bàn
    engrave(() => {
      for (const [cx, sx] of [[34, 1], [W - 34, -1]] as const) {
        for (const [cy, sy] of [[34, 1], [H - 34, -1]] as const) {
          ctx.beginPath();
          ctx.moveTo(cx, cy + sy * 70);
          ctx.lineTo(cx, cy);
          ctx.lineTo(cx + sx * 70, cy);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(cx + sx * 24, cy + sy * 24, 11, 0, Math.PI * 1.6);
          ctx.stroke();
        }
      }
    }, 6);
  });
}
