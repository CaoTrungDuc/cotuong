import { CircleGeometry, Group, InstancedMesh, Matrix4, MeshBasicMaterial, RingGeometry, type BufferGeometry } from 'three';
import type { Square } from '../engine/types';
import { squareX, squareZ } from './layout';

/** Chấm nước đi, vòng quân ăn được, quân đang chọn và nước vừa đi. */
export class Markers {
  readonly root = new Group();
  private readonly dots = this.layer(new CircleGeometry(0.15, 24), '#1d8a6b', 0.95, 24, 0.012);
  private readonly rings = this.layer(new RingGeometry(0.45, 0.56, 40), '#e0322b', 1, 24, 0.014);
  private readonly chosen = this.layer(new RingGeometry(0.4, 0.55, 40), '#1d8a6b', 1, 1, 0.013);
  private readonly trail = this.layer(new CircleGeometry(0.53, 40), '#ff9d1e', 0.55, 2, 0.008);

  showSelection(selected: Square | null, quiet: Square[], captures: Square[]): void {
    this.fill(this.chosen, selected === null ? [] : [selected]);
    this.fill(this.dots, quiet);
    this.fill(this.rings, captures);
  }

  showLastMove(squares: Square[]): void {
    this.fill(this.trail, squares);
  }

  private layer(geometry: BufferGeometry, color: string, opacity: number, capacity: number, y: number): InstancedMesh {
    geometry.rotateX(-Math.PI / 2).translate(0, y, 0);
    const material = new MeshBasicMaterial({ color, opacity, transparent: opacity < 1 });
    const mesh = new InstancedMesh(geometry, material, capacity);
    mesh.count = 0;
    mesh.frustumCulled = false;
    this.root.add(mesh);
    return mesh;
  }

  private fill(mesh: InstancedMesh, squares: Square[]): void {
    const matrix = new Matrix4();
    squares.forEach((sq, i) => mesh.setMatrixAt(i, matrix.makeTranslation(squareX(sq), 0, squareZ(sq))));
    mesh.count = squares.length;
    mesh.instanceMatrix.needsUpdate = true;
  }
}
