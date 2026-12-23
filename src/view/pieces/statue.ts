import { BufferAttribute, BufferGeometry } from 'three';
import statuesUrl from '../../assets/statues.json?url';
import type { PieceType } from '../../engine/types';

/** Kích thước đế, khớp với PEDESTAL trong tools/sculpt/statues.ts. */
export const DISC_RADIUS = 0.45;
export const DISC_HEIGHT = 0.18;

const STRIDE = 16;
const GLYPH = 7;
let statues: BufferGeometry[] = [];

/** Tải lưới 7 tượng do `npm run sculpt` nặn sẵn. Gọi trước createPieceFactory. */
export async function loadStatues(): Promise<void> {
  const response = await fetch(statuesUrl);
  if (!response.ok) throw new Error(`Không tải được quân cờ (${response.status})`);
  const { data } = (await response.json()) as { data: string };
  const view = new DataView(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer);
  statues = [];
  for (let offset = 0; offset < view.byteLength; ) {
    const count = view.getUint32(offset, true);
    const indices = view.getUint32(offset + 4, true);
    offset += 8;
    const position = new Float32Array(count * 3);
    const normal = new Int8Array(count * 4);
    const uv = new Float32Array(count * 2);
    const shade = new Uint8Array(count * 4); // hoa văn, màu, phần thân, độ thoáng
    for (let i = 0; i < count; i++, offset += STRIDE) {
      for (let a = 0; a < 3; a++) {
        position[i * 3 + a] = (view.getInt16(offset + a * 2, true) / 32767) * 2;
        normal[i * 4 + a] = view.getInt8(offset + 8 + a);
      }
      const code = view.getUint8(offset + 6);
      const pattern = code >> 4;
      shade.set([pattern, code & 15, view.getUint8(offset + 7), view.getUint8(offset + 11)], i * 4);
      const u = view.getInt16(offset + 12, true) / 256;
      uv[i * 2] = pattern === GLYPH ? (statues.length + u) / 7 : u;
      uv[i * 2 + 1] = view.getInt16(offset + 14, true) / 256;
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(position, 3));
    geometry.setAttribute('normal', new BufferAttribute(normal, 4, true));
    geometry.setAttribute('uv', new BufferAttribute(uv, 2));
    geometry.setAttribute('shade', new BufferAttribute(shade, 4));
    geometry.setIndex(new BufferAttribute(new Uint16Array(view.buffer.slice(offset, offset + indices * 2)), 1));
    offset += (indices + (indices % 2)) * 2;
    statues.push(geometry);
  }
}

export const statueOf = (type: PieceType): BufferGeometry => statues[type - 1]!;
