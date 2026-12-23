import { BufferAttribute, Color, type BufferGeometry, type ColorRepresentation } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Gộp nhiều khối khác màu thành một mesh, màu nằm ở đỉnh. */
export function mergeColored(parts: [BufferGeometry, ColorRepresentation][]): BufferGeometry {
  return mergeGeometries(
    parts.map(([source, color]) => {
      const geometry = source.index ? source.toNonIndexed() : source;
      const { r, g, b } = new Color(color);
      const count = geometry.attributes.position!.count;
      const colors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
      geometry.setAttribute('color', new BufferAttribute(colors, 3));
      return geometry;
    }),
  )!;
}
