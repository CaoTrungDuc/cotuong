import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping, type CanvasTexture } from 'three';
import { RED, type PieceType, type Side } from '../../engine/types';
import { HAN_FONT, canvasTexture } from '../materials';
import type { Face } from './actor';

const CELL = 256;

/** Chữ Hán theo PLAN: hai bên dùng chữ khác nhau. */
export const GLYPHS: Record<PieceType, [red: string, black: string]> = {
  1: ['帥', '將'], 2: ['仕', '士'], 3: ['相', '象'], 4: ['傌', '馬'], 5: ['俥', '車'], 6: ['炮', '砲'], 7: ['兵', '卒'],
};

/** Bảng chữ: 7 cột theo loại quân, hàng trên là Đỏ, hàng dưới là Đen. */
export function createGlyphSheet(): CanvasTexture {
  return canvasTexture(7 * CELL, 2 * CELL, (ctx) => {
    for (const side of [0, 1] as Side[]) for (let type = 1 as PieceType; type <= 7; type++) {
      ctx.save();
      ctx.translate((type - 1) * CELL, side * CELL);
      drawGlyph(ctx, GLYPHS[type][side], side);
      ctx.restore();
    }
  });
}

function drawGlyph(ctx: CanvasRenderingContext2D, glyph: string, side: Side): void {
  const [paper, ink] = side === RED ? ['#fff3d6', '#c81e22'] : ['#1b2342', '#ffe7ad'];
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, CELL, CELL);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(128, 128, 114, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = ink;
  ctx.lineWidth = 3;
  ctx.font = `176px "${HAN_FONT}"`;
  ctx.textAlign = 'center';
  const box = ctx.measureText(glyph);
  const y = 128 + (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2;
  ctx.fillText(glyph, 128, y);
  ctx.strokeText(glyph, 128, y);
}

/** Tượng không đổi nét mặt, nên cảm xúc là ký hiệu truyện tranh nổi trên đầu. */
export function createEmote(face: Exclude<Face, 'normal'>): CanvasTexture {
  return canvasTexture(CELL, CELL, (ctx) => {
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.translate(128, 128);
    const paint = (fill: string, line: number) => {
      ctx.lineWidth = line;
      ctx.strokeStyle = '#2a1230';
      ctx.stroke();
      ctx.fillStyle = fill;
      ctx.fill();
    };
    if (face === 'fierce') {
      // Gân nổi: bốn cung quay lưng vào nhau
      for (const [width, color] of [[54, '#2a1230'], [30, '#ff3b30']] as const) {
        ctx.lineWidth = width;
        ctx.strokeStyle = color;
        for (let i = 0; i < 4; i++) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath();
          ctx.moveTo(26, 88);
          ctx.quadraticCurveTo(28, 28, 88, 26);
          ctx.stroke();
        }
      }
    } else if (face === 'panic') {
      for (const [x, y, s, turn] of [[-62, 14, 0.8, -0.5], [4, -14, 1.1, 0], [68, 18, 0.8, 0.5]] as const) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(turn);
        ctx.scale(s, s);
        ctx.beginPath();
        ctx.moveTo(0, -78);
        ctx.bezierCurveTo(18, -30, 36, -6, 36, 22);
        ctx.arc(0, 22, 36, 0, Math.PI);
        ctx.bezierCurveTo(-36, -6, -18, -30, 0, -78);
        paint('#7fe3ff', 18);
        ctx.restore();
      }
    } else if (face === 'dizzy') {
      for (const [x, y, r] of [[-74, 16, 42], [0, -34, 50], [76, 16, 42]] as const) {
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
          const d = i % 2 ? r * 0.5 : r;
          ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
        }
        ctx.closePath();
        paint('#ffd43b', 18);
      }
    } else {
      // Đắc ý: lấp lánh
      for (const [x, y, r] of [[-20, 14, 88], [74, -62, 44]] as const) {
        ctx.beginPath();
        ctx.moveTo(x, y - r);
        for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) ctx.quadraticCurveTo(x, y, x + dx * r, y + dy * r);
        paint('#fff6b0', 20);
      }
    }
  });
}

type Relief = (u: number, v: number) => number;
const TILE = 128;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Nét chạm nổi quanh một đường gấp khúc. */
const strokes = (lines: [number, number][][], width: number): Relief => (u, v) => {
  let d = 1;
  for (const line of lines) for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1]!, [bx, by] = line[i]!;
    const ex = bx - ax, ey = by - ay;
    const t = Math.min(1, Math.max(0, ((u - ax) * ex + (v - ay) * ey) / (ex * ex + ey * ey)));
    d = Math.min(d, Math.hypot(u - ax - ex * t, v - ay - ey * t));
  }
  return 1 - smooth(width * 0.55, width, d);
};
const spiral = (cx: number, cy: number, r: number, from: number, turns: number): [number, number][] =>
  Array.from({ length: 29 }, (_, i) => {
    const t = i / 28;
    const a = from + t * turns * 2 * Math.PI;
    return [cx + Math.cos(a) * r * (1 - t * 0.85), cy + Math.sin(a) * r * (1 - t * 0.85)];
  });

/** Độ nổi của từng hoa văn, cùng thứ tự với PATTERN trong tools/sculpt/statues.ts (bỏ số 0). */
const RELIEFS: Relief[] = [
  // Vảy giáp so le, mép dưới bo tròn
  (u, v) => {
    const leaf = (x: number, y: number) => {
      const dx = Math.abs(((x % 1) + 1) % 1 - 0.5) * 2;
      const edge = 0.12 + 0.3 * dx ** 3;
      return smooth(edge - 0.06, edge + 0.1, y) * (1 - smooth(0.86, 1, dx)) * (1 - 0.5 * y);
    };
    const y = (v * 2) % 1;
    return leaf(u * 2 + (v < 0.5 ? 0 : 0.5), y);
  },
  strokes([[[-0.1, 0.1], [0.12, 0.1], [0.12, 0.88], [0.86, 0.88], [0.86, 0.3], [0.38, 0.3], [0.38, 0.62], [0.62, 0.62]], [[0.12, 0.1], [1.1, 0.1]]], 0.085),
  // Gấm: ô trám và hoa giữa ô
  (u, v) => {
    const line = Math.min(Math.abs(Math.abs(u - 0.5) + Math.abs(v - 0.5) - 0.5));
    const r = Math.hypot(u - 0.5, v - 0.5);
    const petal = 0.17 + 0.07 * Math.cos(4 * Math.atan2(v - 0.5, u - 0.5));
    return Math.max(1 - smooth(0.03, 0.075, line), 1 - smooth(petal - 0.05, petal, r));
  },
  (u) => smooth(0.02, 0.16, Math.min(u, 1 - u)),
  (u) => 0.5 + 0.5 * Math.cos(u * 2 * Math.PI),
  strokes([spiral(0.3, 0.6, 0.24, 0, 1.6), spiral(0.74, 0.32, 0.19, Math.PI, 1.5), [[0.54, 0.6], [0.72, 0.72], [0.95, 0.66]], [[0.06, 0.2], [0.24, 0.16], [0.5, 0.28]]], 0.055),
];

/** Mỗi hoa văn một lớp, lặp vô hạn và tự mờ dần khi ở xa nhờ mipmap. */
export function createReliefTexture(): DataArrayTexture {
  const data = new Uint8Array(TILE * TILE * RELIEFS.length);
  RELIEFS.forEach((relief, layer) => {
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      data[layer * TILE * TILE + y * TILE + x] = 255 * relief((x + 0.5) / TILE, (y + 0.5) / TILE);
    }
  });
  const texture = new DataArrayTexture(data, TILE, TILE, RELIEFS.length);
  texture.format = RedFormat;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
