import { BufferAttribute, BufferGeometry, NoColorSpace, Texture, TextureLoader } from 'three';
import normalUrl from '../../assets/statue-normal.webp?url';
import shadeUrl from '../../assets/statue-shade.webp?url';
import statuesUrl from '../../assets/statues.json?url';
import type { PieceType } from '../../engine/types';

/** Kích thước đế, khớp với PEDESTAL trong tools/sculpt/statues.ts. */
export const DISC_RADIUS = 0.45;
export const DISC_HEIGHT = 0.18;

const STRIDE = 20;
const GLYPH = 7;
let statues: BufferGeometry[] = [];
/** Ảnh chi tiết của cả 7 tượng: pháp tuyến theo trục của tượng; độ thoáng (r) và độ lồi lõm (g). */
export const statueDetail = { normal: new Texture(), shade: new Texture() };

/** Tải lưới 7 tượng do `npm run sculpt` nặn sẵn. Gọi trước createPieceFactory. */
export async function loadStatues(): Promise<void> {
  const loader = new TextureLoader();
  const images = Promise.all(([['normal', normalUrl], ['shade', shadeUrl]] as const).map(async ([name, url]) => {
    const texture = await loader.loadAsync(url);
    texture.colorSpace = NoColorSpace;
    texture.anisotropy = 4;
    statueDetail[name] = texture;
  }));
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
    const detail = new Uint16Array(count * 2); // chỗ của đỉnh trên ảnh chi tiết của quân này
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
      // Ảnh chi tiết xếp 4 cột 2 hàng, mỗi quân một ô
      detail[i * 2] = ((statues.length % 4) * 65535 + view.getUint16(offset + 16, true)) / 4;
      detail[i * 2 + 1] = (Math.floor(statues.length / 4) * 65535 + view.getUint16(offset + 18, true)) / 2;
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(position, 3));
    geometry.setAttribute('normal', new BufferAttribute(normal, 4, true));
    geometry.setAttribute('uv', new BufferAttribute(uv, 2));
    geometry.setAttribute('detail', new BufferAttribute(detail, 2, true));
    geometry.setAttribute('shade', new BufferAttribute(shade, 4));
    geometry.setIndex(new BufferAttribute(new Uint16Array(view.buffer.slice(offset, offset + indices * 2)), 1));
    offset += (indices + (indices % 2)) * 2;
    statues.push(geometry);
  }
  await images;
}

export const statueOf = (type: PieceType): BufferGeometry => statues[type - 1]!;
