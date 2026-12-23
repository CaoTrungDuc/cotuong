import { Group, InstancedMesh, Matrix4, PlaneGeometry, ShaderMaterial, type IUniform } from 'three';
import type { Square } from '../engine/types';
import { squareX, squareZ } from './layout';

/** Mỗi dấu là một ô vuông nằm sát mặt bàn, hình vẽ trong shader nên nét ở mọi cỡ. `p` từ -1 đến 1. */
const SHAPES = {
  /** Viên ngọc: ô đi được. */
  bead: `
    float r = length(p) * 2.7;
    float shade = smoothstep(1.55, 0.7, length(p - vec2(0.07, 0.05)) * 2.7) * 0.42;
    vec3 n = vec3(p * 2.7, sqrt(max(0.0, 1.0 - r * r)));
    float light = 0.5 + 0.5 * dot(n, normalize(vec3(-0.6, -0.4, 0.7)));
    vec3 jade = mix(vec3(0.02, 0.27, 0.21), vec3(0.42, 0.95, 0.72), light * light);
    jade += vec3(1.0) * pow(max(0.0, dot(n, normalize(vec3(-0.45, -0.4, 0.8)))), 40.0);
    float body = smoothstep(1.0, 0.94, r);
    float halo = smoothstep(2.3, 1.0, r) * (0.2 + 0.12 * sin(uTime * 2.6));
    colour = mix(mix(vec3(0.3, 1.0, 0.75), vec3(0.1, 0.05, 0.02), step(halo, shade)), jade, body);
    alpha = max(max(shade, halo), body);`,
  /** Vòng son có bốn mũi chĩa vào: quân ăn được. */
  prey: `
    float r = length(p), a = atan(p.y, p.x) + uTime * 0.5;
    float ring = band(r, 0.8, 0.045);
    float spoke = abs(fract(a / 1.5708) - 0.5) * 1.5708 * r;
    float claw = smoothstep(0.02, -0.02, spoke - max(0.0, r - 0.6) * 0.62) * step(0.6, r) * step(r, 0.96);
    float glow = exp(-abs(r - 0.8) * 13.0) * (0.55 + 0.2 * sin(uTime * 4.0));
    colour = mix(vec3(1.0, 0.16, 0.12), vec3(1.0, 0.78, 0.6), ring * 0.35);
    alpha = max(max(ring, claw), glow);`,
  /** Vòng vàng: quân đang chọn. */
  chosen: `
    float r = length(p), a = atan(p.y, p.x);
    float ring = band(r, 0.76, 0.035);
    float ticks = band(r, 0.88, 0.03) * step(0.45, fract(a * 3.8197 - uTime * 0.35));
    float glow = exp(-abs(r - 0.78) * 11.0) * (0.6 + 0.2 * sin(uTime * 3.0));
    colour = mix(vec3(1.0, 0.68, 0.16), vec3(1.0, 0.95, 0.72), max(ring, ticks));
    alpha = max(max(ring, ticks), glow);`,
  /** Nước vừa đi: vệt vàng nhạt loang ra từ chân quân. */
  trail: `
    float r = length(p);
    float ring = band(r, 0.72, 0.02);
    colour = vec3(1.0, 0.86, 0.46);
    alpha = max(ring * 0.9, smoothstep(0.74, 0.3, r) * 0.3 + exp(-abs(r - 0.72) * 14.0) * 0.4);`,
} as const;

/** Ô đi được, quân ăn được, quân đang chọn và nước vừa đi. */
export class Markers {
  readonly root = new Group();
  private readonly beads: InstancedMesh;
  private readonly prey: InstancedMesh;
  private readonly chosen: InstancedMesh;
  private readonly trail: InstancedMesh;

  constructor(time: IUniform<number>) {
    this.trail = this.layer('trail', time, 2, 0.01);
    this.chosen = this.layer('chosen', time, 1, 0.014);
    this.prey = this.layer('prey', time, 24, 0.016);
    this.beads = this.layer('bead', time, 24, 0.018);
  }

  showSelection(selected: Square | null, quiet: Square[], captures: Square[]): void {
    this.fill(this.chosen, selected === null ? [] : [selected]);
    this.fill(this.beads, quiet);
    this.fill(this.prey, captures);
  }

  showLastMove(squares: Square[]): void {
    this.fill(this.trail, squares);
  }

  private layer(shape: keyof typeof SHAPES, time: IUniform<number>, capacity: number, y: number): InstancedMesh {
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: time },
      vertexShader: `varying vec2 p;
        void main() { p = position.xz / 0.75; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uTime; varying vec2 p;
        float band(float r, float at, float width) { float e = fwidth(r); return smoothstep(width + e, width - e, abs(r - at)); }
        void main() { vec3 colour; float alpha; ${SHAPES[shape]} gl_FragColor = vec4(colour, alpha * smoothstep(1.0, 0.94, length(p))); }`,
    });
    const mesh = new InstancedMesh(new PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2).translate(0, y, 0), material, capacity);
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
