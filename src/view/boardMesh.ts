import { Group, Mesh, PlaneGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { COLS, ROWS } from '../engine/types';
import { BOARD_HALF_X, BOARD_HALF_Z } from './layout';
import { HAN_FONT, canvasTexture, toon } from './materials';

const SCALE = 144; // pixel trên một đơn vị bàn cờ
const LINE = '#6b3a1f';

export function createBoardMesh(): Group {
  const group = new Group();
  const width = BOARD_HALF_X * 2;
  const depth = BOARD_HALF_Z * 2;

  const slab = new Mesh(new RoundedBoxGeometry(width + 0.3, 0.6, depth + 0.3, 4, 0.14), toon('#b56a35'));
  slab.position.y = -0.31;
  slab.receiveShadow = true;

  const face = new Mesh(new PlaneGeometry(width, depth), toon('#ffffff', drawFace(width, depth)));
  face.rotation.x = -Math.PI / 2;
  face.receiveShadow = true;

  group.add(slab, face);
  return group;
}

function drawFace(width: number, depth: number) {
  return canvasTexture(Math.round(width * SCALE), Math.round(depth * SCALE), (ctx) => {
    const x = (col: number) => (col - (COLS - 1) / 2 + width / 2) * SCALE;
    const y = (row: number) => (row - (ROWS - 1) / 2 + depth / 2) * SCALE;
    const line = (c1: number, r1: number, c2: number, r2: number) => {
      ctx.beginPath();
      ctx.moveTo(x(c1), y(r1));
      ctx.lineTo(x(c2), y(r2));
      ctx.stroke();
    };

    ctx.fillStyle = '#f3c983';
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    // Vân gỗ rất nhẹ
    ctx.strokeStyle = 'rgba(176, 108, 48, 0.13)';
    ctx.lineWidth = 5;
    for (let i = 0; i < 26; i++) {
      const top = ((i + 0.5) / 26) * ctx.canvas.height;
      ctx.beginPath();
      ctx.moveTo(0, top);
      ctx.bezierCurveTo(ctx.canvas.width * 0.3, top + 26 * Math.sin(i), ctx.canvas.width * 0.7, top - 26 * Math.cos(i * 1.7), ctx.canvas.width, top);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(224, 102, 60, 0.22)';
    ctx.fillRect(x(3), y(7), 2 * SCALE, 2 * SCALE);
    ctx.fillStyle = 'rgba(38, 122, 128, 0.22)';
    ctx.fillRect(x(3), y(0), 2 * SCALE, 2 * SCALE);
    ctx.fillStyle = '#8fd0cf';
    ctx.fillRect(x(0), y(4), 8 * SCALE, SCALE);

    ctx.strokeStyle = LINE;
    ctx.lineCap = 'round';
    ctx.lineWidth = 5;
    for (let row = 0; row < ROWS; row++) line(0, row, 8, row);
    for (let col = 0; col < COLS; col++) {
      line(col, 0, col, 4);
      line(col, 5, col, 9);
    }
    line(0, 4, 0, 5);
    line(8, 4, 8, 5);
    for (const top of [0, 7]) {
      line(3, top, 5, top + 2);
      line(5, top, 3, top + 2);
    }
    ctx.lineWidth = 10;
    ctx.strokeRect(x(0) - 18, y(0) - 18, 8 * SCALE + 36, 9 * SCALE + 36);

    // Dấu góc ở chỗ Pháo và Tốt
    ctx.lineWidth = 5;
    const marks = [[1, 2], [7, 2], [1, 7], [7, 7], ...[0, 2, 4, 6, 8].flatMap((c) => [[c, 3], [c, 6]])] as [number, number][];
    for (const [col, row] of marks) {
      for (const sx of [-1, 1]) {
        if (col + sx < 0 || col + sx >= COLS) continue;
        for (const sy of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(x(col) + sx * 12, y(row) + sy * 34);
          ctx.lineTo(x(col) + sx * 12, y(row) + sy * 12);
          ctx.lineTo(x(col) + sx * 34, y(row) + sy * 12);
          ctx.stroke();
        }
      }
    }

    ctx.fillStyle = '#1f6a70';
    ctx.font = `${SCALE * 0.72}px "${HAN_FONT}"`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    [['楚', 1.5], ['河', 2.5], ['漢', 5.5], ['界', 6.5]].forEach(([ch, col]) =>
      ctx.fillText(ch as string, x(col as number), y(4.5) + 4),
    );
  });
}
