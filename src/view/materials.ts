import {
  CanvasTexture, DataTexture, MeshToonMaterial, NearestFilter, RedFormat, SRGBColorSpace,
  type ColorRepresentation,
} from 'three';
import hanFontUrl from '../assets/co-tuong-han.woff2?url';

export const HAN_FONT = 'Co Tuong Han';

/** Phải chờ font tải xong rồi mới vẽ chữ Hán lên texture. Giao diện HTML cũng dùng font này. */
export async function loadHanFont(): Promise<void> {
  const face = new FontFace(HAN_FONT, `url(${hanFontUrl})`);
  document.fonts.add(await face.load());
}

/** Ba bậc sáng kiểu anime. */
const toonSteps = new DataTexture(new Uint8Array([128, 205, 255]), 3, 1, RedFormat);
toonSteps.minFilter = toonSteps.magFilter = NearestFilter;
toonSteps.needsUpdate = true;

export function toon(color: ColorRepresentation, map: CanvasTexture | null = null): MeshToonMaterial {
  return new MeshToonMaterial({ color, map, gradientMap: toonSteps });
}

export function canvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
