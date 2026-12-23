import { CircleGeometry, Group, LatheGeometry, Mesh, Vector2, type MeshToonMaterial, type Object3D } from 'three';
import { RED, pieceSide, pieceType, type Piece, type PieceType } from '../../engine/types';
import { HAN_FONT, canvasTexture, toon } from '../materials';

/** Chữ Hán theo PLAN: hai bên dùng chữ khác nhau. */
const GLYPHS: Record<PieceType, [red: string, black: string]> = {
  1: ['帥', '將'], 2: ['仕', '士'], 3: ['相', '象'], 4: ['傌', '馬'], 5: ['俥', '車'], 6: ['炮', '砲'], 7: ['兵', '卒'],
};
export const DISC_RADIUS = 0.44;
export const DISC_HEIGHT = 0.2;
const STYLE = [
  { body: '#f6dcae', face: '#fff1d2', ink: '#d0312d' },
  { body: '#3a2a2c', face: '#4d393a', ink: '#ffe9bf' },
] as const;

/** Quân tạm của Giai đoạn 2: đĩa tròn có chữ Hán. Geometry và material dùng chung. */
export function createDiscFactory(): (piece: Piece) => Object3D {
  const r = DISC_RADIUS;
  const h = DISC_HEIGHT;
  const profile = [[0, 0], [r - 0.04, 0], [r, 0.04], [r, h - 0.05], [r - 0.05, h], [0, h]] as const;
  const bodyGeometry = new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)), 40);
  const faceGeometry = new CircleGeometry(r - 0.05, 40);
  const bodyMaterials = STYLE.map((s) => toon(s.body));
  const faceMaterials = new Map<Piece, MeshToonMaterial>();

  return (piece) => {
    const side = pieceSide(piece);
    let material = faceMaterials.get(piece);
    if (!material) {
      material = toon('#ffffff', drawGlyph(GLYPHS[pieceType(piece)][side], STYLE[side], side === RED));
      faceMaterials.set(piece, material);
    }
    const body = new Mesh(bodyGeometry, bodyMaterials[side]);
    body.castShadow = true;
    const face = new Mesh(faceGeometry, material);
    face.rotation.x = -Math.PI / 2;
    face.position.y = h + 0.002;

    const root = new Group();
    root.add(body, face);
    return root;
  };
}

function drawGlyph(glyph: string, style: (typeof STYLE)[number], doubleRing: boolean) {
  return canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = style.face;
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = style.ink;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(128, 128, 116, 0, Math.PI * 2);
    ctx.stroke();
    if (doubleRing) {
      // Đỏ hai vòng, Đen một vòng: phân biệt được cả khi không thấy màu
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(128, 128, 105, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = style.ink;
    ctx.font = `164px "${HAN_FONT}"`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const box = ctx.measureText(glyph);
    ctx.fillText(glyph, 128, 128 + (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2);
  });
}
