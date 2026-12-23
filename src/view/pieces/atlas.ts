import type { CanvasTexture } from 'three';
import { RED, type PieceType, type Side } from '../../engine/types';
import { HAN_FONT, canvasTexture } from '../materials';
import { FACES, type Face } from './actor';

const GRID = 8;
const CELL = 256;
export type Cell = readonly [u: number, v: number, size: number];

/** Chữ Hán theo PLAN: hai bên dùng chữ khác nhau. */
export const GLYPHS: Record<PieceType, [red: string, black: string]> = {
  1: ['帥', '將'], 2: ['仕', '士'], 3: ['相', '象'], 4: ['傌', '馬'], 5: ['俥', '車'], 6: ['炮', '砲'], 7: ['兵', '卒'],
};

const cell = (index: number): Cell => {
  const pad = 6 / (GRID * CELL);
  const size = 1 / GRID;
  return [(index % GRID) * size + pad, 1 - (Math.floor(index / GRID) + 1) * size + pad, size - 2 * pad];
};
// Ô 0 trắng tinh cho phần tô màu theo đỉnh, 14 ô chữ, rồi 35 ô mặt.
export const WHITE_CELL = cell(0);
export const glyphCell = (type: PieceType, side: Side): Cell => cell(1 + (type - 1) * 2 + side);
export const faceCell = (type: PieceType, face: Face): Cell => cell(15 + (type - 1) * FACES.length + FACES.indexOf(face));

/** Mọi chữ và mặt nằm chung một texture để mỗi quân chỉ tốn một lệnh vẽ. */
export function createAtlas(): CanvasTexture {
  return canvasTexture(GRID * CELL, GRID * CELL, (ctx) => {
    const at = (index: number, draw: () => void) => {
      ctx.save();
      ctx.translate((index % GRID) * CELL, Math.floor(index / GRID) * CELL);
      ctx.beginPath();
      ctx.rect(0, 0, CELL, CELL);
      ctx.clip();
      draw();
      ctx.restore();
    };
    at(0, () => {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, CELL, CELL);
    });
    for (let type = 1 as PieceType; type <= 7; type++) {
      for (const side of [0, 1] as Side[]) at(1 + (type - 1) * 2 + side, () => drawGlyph(ctx, GLYPHS[type][side], side));
      FACES.forEach((face, i) => at(15 + (type - 1) * FACES.length + i, () => drawFace(ctx, type, face)));
    }
  });
}

function drawGlyph(ctx: CanvasRenderingContext2D, glyph: string, side: Side): void {
  const [paper, ink] = side === RED ? ['#fff3d6', '#c81e22'] : ['#26304f', '#ffe7ad'];
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, CELL, CELL);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(128, 128, 112, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = ink;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3;
  ctx.font = `172px "${HAN_FONT}"`;
  ctx.textAlign = 'center';
  const box = ctx.measureText(glyph);
  const y = 128 + (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2;
  ctx.fillText(glyph, 128, y);
  ctx.strokeText(glyph, 128, y);
}

const INK = '#2a1c2b';

function drawFace(ctx: CanvasRenderingContext2D, type: PieceType, face: Face): void {
  const animal = type === 3 || type === 4;
  const machine = type === 5 || type === 6;
  const gap = machine ? 58 : animal ? 62 : 48; // nửa khoảng cách hai mắt
  const eyeY = animal || machine ? 128 : 112;
  const r = machine ? 40 : 30;
  ctx.lineCap = ctx.lineJoin = 'round';

  for (const s of [-1, 1]) {
    const x = 128 + s * gap;
    ctx.fillStyle = INK;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 11;
    const oval = (rx: number, ry: number, color: string, dx = 0, dy = 0) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x + dx, eyeY + dy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    const path = (...points: [number, number][]) => {
      ctx.beginPath();
      points.forEach(([px, py], i) => (i ? ctx.lineTo(x + px, eyeY + py) : ctx.moveTo(x + px, eyeY + py)));
      ctx.stroke();
    };
    const arc = (up: boolean) => {
      ctx.beginPath();
      ctx.arc(x, eyeY + (up ? 12 : -10), r * 0.8, up ? Math.PI * 1.1 : Math.PI * 0.1, up ? Math.PI * 1.9 : Math.PI * 0.9);
      ctx.stroke();
    };

    if (face === 'dizzy') {
      if (machine) oval(r + 7, r + 7, '#fff');
      ctx.lineWidth = 8;
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 5; a += 0.2) {
        const d = (a / (Math.PI * 5)) * (r + 2);
        ctx.lineTo(x + Math.cos(a) * d * s, eyeY + Math.sin(a) * d);
      }
      ctx.stroke();
    } else if (face === 'smug') {
      arc(true);
    } else if (face === 'panic') {
      oval(r + 8, r + 12, INK);
      oval(r + 1, r + 5, '#fff');
      oval(8, 9, INK);
    } else if (type === 2 && face === 'normal') {
      path([-r, 0], [r, 0]); // Sĩ lúc nào cũng nheo mắt
    } else if (type === 3 && face === 'normal') {
      arc(false); // Tượng ngủ gật
    } else {
      if (machine) {
        oval(r + 9, r + 9, INK);
        oval(r + 2, r + 2, '#fff');
        oval(r * 0.62, r * 0.7, INK, 0, 3);
      } else {
        oval(r * 0.72, r * 1.05, INK);
      }
      oval(r * 0.26, r * 0.32, '#fff', -r * 0.2, -r * 0.35);
      if (face === 'fierce') {
        ctx.lineWidth = 15;
        path([-s * r * 1.05, -r * 0.75], [s * r * 1.15, -r * 1.75]);
      }
    }
    if (!animal && !machine) {
      ctx.fillStyle = 'rgb(255 122 110)';
      ctx.beginPath();
      ctx.ellipse(128 + s * 84, eyeY + 42, 17, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (type === 3 || type === 1) return; // vòi hoặc râu che miệng
  const mouthY = type === 4 ? 0 : machine ? 206 : 172;
  if (!mouthY) return;
  ctx.strokeStyle = INK;
  ctx.fillStyle = '#8e2232';
  ctx.lineWidth = 9;
  ctx.beginPath();
  if (face === 'panic' || face === 'fierce') {
    ctx.ellipse(128, mouthY + 6, face === 'panic' ? 17 : 26, face === 'panic' ? 22 : 15, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (face === 'dizzy') {
    ctx.moveTo(98, mouthY);
    ctx.bezierCurveTo(112, mouthY - 18, 122, mouthY + 18, 134, mouthY);
    ctx.bezierCurveTo(142, mouthY - 12, 150, mouthY + 10, 158, mouthY);
  } else {
    const wide = face === 'smug' ? 28 : 16;
    ctx.arc(128, mouthY - 10, wide, Math.PI * 0.15, Math.PI * 0.85);
  }
  ctx.stroke();
}
