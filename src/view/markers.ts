import { Group, InstancedMesh, Matrix4, PlaneGeometry, ShaderMaterial, type IUniform } from 'three';
import type { Square } from '../engine/types';
import { squareX, squareZ } from './layout';

/** Mỗi dấu là một ô vuông nằm sát mặt bàn, hình vẽ trong shader nên nét ở mọi cỡ. `p` từ -1 đến 1. */
const SHAPES = {
  /** Khoanh ngọc khảm chìm trong gỗ: ô đi được. */
  bead: `
    float r = length(p) * 3.3;
    float disc = smoothstep(1.0, 0.93, r);
    float rim = band(r, 0.9, 0.09);
    // Mặt đá phẳng: sáng dần về phía nắng, thêm một vệt bóng chéo
    float slant = dot(p, vec2(-0.75, -0.6)) * 3.3;
    vec3 jade = mix(vec3(0.02, 0.40, 0.30), vec3(0.28, 0.86, 0.62), 0.5 + 0.5 * slant);
    jade += vec3(0.75) * smoothstep(0.16, 0.0, abs(slant - 0.35)) * smoothstep(0.85, 0.5, r);
    float groove = smoothstep(1.42, 1.0, r);
    float halo = smoothstep(2.4, 1.0, r) * (0.24 + 0.12 * sin(uTime * 2.6));
    colour = mix(mix(vec3(0.35, 1.0, 0.78), vec3(0.08, 0.03, 0.01), groove), mix(jade, vec3(1.0, 0.93, 0.66), rim), disc);
    alpha = max(max(groove * 0.75, halo), disc);`,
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
  /** Nơi quân vừa đi tới: vòng vàng viền sẫm cho nổi trên gỗ. */
  trail: `
    float r = length(p);
    float ring = band(r, 0.74, 0.035);
    float edge = band(r, 0.74, 0.085);
    colour = mix(vec3(0.16, 0.06, 0.02), vec3(1.0, 0.84, 0.36), ring);
    alpha = max(max(ring, edge * 0.6), smoothstep(0.74, 0.2, r) * 0.35);`,
  /** Nơi quân vừa rời đi: bốn góc vuông nhạt. */
  origin: `
    vec2 q = abs(p);
    float d = max(q.x, q.y);
    float corner = step(0.24, min(q.x, q.y));
    float line = band(d, 0.46, 0.03) * corner, edge = band(d, 0.46, 0.07) * corner;
    float dot = smoothstep(0.14, 0.1, length(p));
    colour = mix(vec3(0.16, 0.06, 0.02), vec3(1.0, 0.84, 0.36), max(line, dot));
    alpha = max(max(line, dot) * 0.95, edge * 0.55);`,
  /** Báo chiếu: quầng đỏ đập theo nhịp dưới Tướng và dưới quân đang chiếu. */
  alarm: `
    float r = length(p);
    float beat = 0.5 + 0.5 * sin(uTime * 5.0);
    float ring = band(r, 0.8, 0.05);
    float glow = smoothstep(1.0, 0.45, r) * (0.45 + 0.3 * beat);
    colour = mix(vec3(0.95, 0.07, 0.04), vec3(1.0, 0.62, 0.4), ring * 0.5);
    alpha = max(ring, glow);`,
  /** Nước được gợi ý. */
  hint: `
    float r = length(p);
    float wave = fract(uTime * 0.7);
    float ring = band(r, 0.74, 0.05) + band(r, 0.3 + 0.6 * wave, 0.03) * (1.0 - wave);
    colour = mix(vec3(0.05, 0.75, 0.68), vec3(0.75, 1.0, 0.94), ring * 0.6);
    alpha = max(min(1.0, ring), smoothstep(0.76, 0.0, r) * 0.4);`,
  /** Ô đang trỏ tới khi chơi bằng bàn phím. */
  cursor: `
    float d = max(abs(p.x), abs(p.y));
    float ring = band(d, 0.64, 0.05), edge = band(d, 0.64, 0.1);
    colour = mix(vec3(0.02, 0.1, 0.1), vec3(0.7, 1.0, 0.92), ring);
    alpha = max(ring, edge * 0.7);`,
} as const;

/** Ô đi được, quân ăn được, quân đang chọn và nước vừa đi. */
export class Markers {
  readonly root = new Group();
  private readonly beads: InstancedMesh;
  private readonly prey: InstancedMesh;
  private readonly chosen: InstancedMesh;
  private readonly trail: InstancedMesh;
  private readonly origin: InstancedMesh;
  private readonly alarm: InstancedMesh;
  private readonly hint: InstancedMesh;
  private readonly cursor: InstancedMesh;

  constructor(time: IUniform<number>) {
    this.origin = this.layer('origin', time, 1, 0.009);
    this.trail = this.layer('trail', time, 1, 0.01);
    this.alarm = this.layer('alarm', time, 6, 0.012);
    this.chosen = this.layer('chosen', time, 1, 0.014);
    this.prey = this.layer('prey', time, 24, 0.016);
    this.beads = this.layer('bead', time, 24, 0.018);
    this.hint = this.layer('hint', time, 2, 0.02);
    this.cursor = this.layer('cursor', time, 1, 0.022);
  }

  showSelection(selected: Square | null, quiet: Square[], captures: Square[]): void {
    this.fill(this.chosen, selected === null ? [] : [selected]);
    this.fill(this.beads, quiet);
    this.fill(this.prey, captures);
  }

  showLastMove(from: Square | null, to: Square | null): void {
    this.fill(this.origin, from === null ? [] : [from]);
    this.fill(this.trail, to === null ? [] : [to]);
  }

  /** Tướng đang bị chiếu và các quân đang chiếu. */
  showCheck(squares: Square[]): void {
    this.fill(this.alarm, squares);
  }

  showHint(squares: Square[]): void {
    this.fill(this.hint, squares);
  }

  showCursor(sq: Square | null): void {
    this.fill(this.cursor, sq === null ? [] : [sq]);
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
    mesh.visible = false;
    mesh.frustumCulled = false;
    this.root.add(mesh);
    return mesh;
  }

  private fill(mesh: InstancedMesh, squares: Square[]): void {
    const matrix = new Matrix4();
    squares.forEach((sq, i) => mesh.setMatrixAt(i, matrix.makeTranslation(squareX(sq), 0, squareZ(sq))));
    mesh.count = squares.length;
    mesh.visible = squares.length > 0;
    mesh.instanceMatrix.needsUpdate = true;
  }
}
