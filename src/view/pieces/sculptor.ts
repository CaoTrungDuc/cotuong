import {
  BufferAttribute, BufferGeometry, Color, Euler, Matrix4, Quaternion, Vector3,
  type ColorRepresentation,
} from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { WHITE_CELL, type Cell } from './atlas';

type Triple = readonly [number, number, number];
export interface Placement {
  at?: Triple;
  turn?: Triple;
  scale?: Triple | number;
  /** Mức đung đưa khi đứng nghỉ: tai, bờm, quạt... */
  sway?: number;
}

/**
 * Gộp nhiều khối thành một geometry: màu nằm ở đỉnh, chữ và mặt nằm ở atlas.
 * Nhờ vậy mỗi quân chỉ tốn một lệnh vẽ cho thân và một cho viền.
 */
export class Sculptor {
  private readonly solids: BufferGeometry[] = [];
  private readonly hulls: BufferGeometry[] = [];
  private readonly decals: { geometry: BufferGeometry; cell: Cell | 'face' }[] = [];
  private group = new Matrix4();
  private standing = 0;

  /** Các khối thêm sau đây thuộc về nhân vật (thu lại khi nhìn từ trên), xoay cả cụm theo `turnY`. */
  character(turnY = 0, at: Triple = [0, 0, 0]): this {
    this.standing = 1;
    this.group.makeRotationY(turnY).setPosition(...at);
    return this;
  }

  /** Các khối thêm sau đây chỉ lộ ra khi nhìn từ trên. */
  topView(): this {
    this.standing = -1;
    return this;
  }

  add(source: BufferGeometry, color: ColorRepresentation, place: Placement = {}): this {
    const geometry = this.prepare(source, color, place);
    this.solids.push(geometry);

    // Viền cần pháp tuyến mượt, không thì hở ở các cạnh gấp
    let hull = geometry.clone();
    for (const name of ['uv', 'normal', 'color']) hull.deleteAttribute(name);
    hull = mergeVertices(hull, 1e-4);
    hull.computeVertexNormals();
    this.hulls.push(hull);
    return this;
  }

  /** Miếng dán phẳng hoặc cong lấy hình từ atlas, không có viền. */
  decal(source: BufferGeometry, cell: Cell | 'face', place: Placement = {}): this {
    this.decals.push({ geometry: this.prepare(source, '#fff', place, true), cell });
    return this;
  }

  /** `faces`: ô mặt cho từng biểu cảm. Các geometry trả về dùng chung mọi thứ trừ uv. */
  build<K extends string>(faces: Record<K, Cell>): { bodies: Record<K, BufferGeometry>; outline: BufferGeometry } {
    const merged = mergeGeometries([...this.solids, ...this.decals.map((d) => d.geometry)])!;
    const solidVertices = this.solids.reduce((sum, g) => sum + g.attributes.position!.count, 0);
    const base = merged.attributes.uv!.array as Float32Array;

    const bodies = {} as Record<K, BufferGeometry>;
    for (const [name, faceCell] of Object.entries(faces) as [K, Cell][]) {
      const uv = base.slice();
      let vertex = solidVertices;
      for (const { geometry, cell } of this.decals) {
        const [u, v, size] = cell === 'face' ? faceCell : cell;
        for (const end = vertex + geometry.attributes.position!.count; vertex < end; vertex++) {
          uv[vertex * 2] = u + uv[vertex * 2]! * size;
          uv[vertex * 2 + 1] = v + uv[vertex * 2 + 1]! * size;
        }
      }
      const body = new BufferGeometry();
      for (const [key, attribute] of Object.entries(merged.attributes)) body.setAttribute(key, attribute);
      body.setAttribute('uv', new BufferAttribute(uv, 2));
      body.setIndex(merged.index);
      bodies[name] = body;
    }
    return { bodies, outline: mergeGeometries(this.hulls)! };
  }

  private prepare(source: BufferGeometry, color: ColorRepresentation, place: Placement, isDecal = false): BufferGeometry {
    const { at = [0, 0, 0], turn = [0, 0, 0], scale = 1, sway = 0 } = place;
    const size = typeof scale === 'number' ? new Vector3(scale, scale, scale) : new Vector3(...scale);
    const matrix = new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn)), size);
    const geometry = source.clone().applyMatrix4(matrix.premultiply(this.group));
    const count = geometry.attributes.position!.count;
    if (!geometry.index) geometry.setIndex(Array.from({ length: count }, (_, i) => i));

    const { r, g, b } = new Color(color);
    const colors = new Float32Array(count * 3);
    const motion = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      colors.set([r, g, b], i * 3);
      motion.set([this.standing, sway], i * 2);
    }
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    geometry.setAttribute('motion', new BufferAttribute(motion, 2));
    if (!isDecal) {
      const [u, v, s] = WHITE_CELL;
      const uv = new Float32Array(count * 2);
      for (let i = 0; i < count; i++) uv.set([u + s / 2, v + s / 2], i * 2);
      geometry.setAttribute('uv', new BufferAttribute(uv, 2));
    }
    return geometry;
  }
}
