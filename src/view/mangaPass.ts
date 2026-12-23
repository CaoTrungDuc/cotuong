import {
  AmbientLight, Color, DirectionalLight, GLSL3, HalfFloatType, Mesh, OrthographicCamera, PerspectiveCamera, PlaneGeometry,
  Scene, ShaderMaterial, Vector2, WebGLRenderTarget, type Camera, type Texture, type WebGLRenderer,
} from 'three';
import { pieceSide, pieceType, type Piece, type Side } from '../engine/types';
import type { PieceActor } from './pieces/actor';
import { pieceUniforms } from './pieces/factory';

/** Nền, vạch, mực của khung truyện mỗi phe. */
const INKS: Record<Side, [string, string, string]> = {
  0: ['#ff5a2c', '#ffd23f', '#6a0d1c'],
  1: ['#2a4fd0', '#54ecd8', '#0c1240'],
};

const FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 result;
uniform sampler2D uA, uB, uGlyphs;
uniform vec2 uRes, uFocus, uIn;
uniform vec4 uCells;
uniform vec3 uInkA[3], uInkB[3];
uniform float uOut, uLines, uImpact, uStep;

float hash(float n) { return fract(sin(n * 127.1 + 3.7) * 43758.5453); }

/** Vạch tập trung: nêm nhọn chĩa vào tâm, đổi hình theo nhịp 12 khung mỗi giây như vẽ tay. */
float spikes(vec2 v, float count, float inner, float seed) {
  float a = (atan(v.y, v.x) / 6.28318 + 0.5) * count;
  float id = floor(a);
  float start = inner * (0.75 + 0.9 * hash(id + seed));
  float width = (length(v) - start) * (0.35 + 1.1 * hash(id * 1.7 + seed));
  float f = abs(fract(a) - 0.5) * 2.0;
  return smoothstep(0.0, 0.08, width - f) * step(0.3, hash(id * 3.1 + seed));
}
float dots(vec2 p, float size) {
  vec2 q = mat2(0.707, -0.707, 0.707, 0.707) * p / 0.021;
  return smoothstep(0.08, -0.08, length(fract(q) - 0.5) - size);
}

vec3 panel(sampler2D shot, vec2 p, vec2 centre, vec3 ink[3], vec2 cell, float seed) {
  vec2 v = p - centre;
  float r = length(v);
  vec3 color = mix(ink[1], ink[0], smoothstep(0.1, 0.42, r));
  color = mix(color, ink[0], dots(p, 0.62 * smoothstep(0.08, 0.42, r)));
  color = mix(color, ink[2], spikes(v, 88.0, 0.4, seed));

  // Chữ Hán khổng lồ sau lưng
  vec2 g = (v + vec2(-0.12, -0.05)) / 0.95 + 0.5;
  if (g.x > 0.0 && g.x < 1.0 && g.y > 0.0 && g.y < 1.0 && length(g - 0.5) < 0.42) {
    vec3 t = texture(uGlyphs, vec2((cell.x + g.x) / 7.0, (1.0 - cell.y + g.y) * 0.5)).rgb;
    float stroke = cell.y < 0.5 ? 1.0 - smoothstep(0.1, 0.45, t.g) : smoothstep(0.2, 0.6, t.g);
    color = mix(color, ink[2], stroke * 0.55);
  }

  vec2 uv = p * min(uRes.x, uRes.y) / uRes + 0.5;
  vec4 body = texture(shot, uv);
  float edge = body.a;
  float outer = body.a;
  for (int i = 0; i < 12; i++) {
    vec2 d = vec2(cos(float(i) * 0.5236), sin(float(i) * 0.5236)) * min(uRes.x, uRes.y) / uRes;
    edge = max(edge, texture(shot, uv + d * 0.011).a);
    outer = max(outer, texture(shot, uv + d * 0.019).a);
  }
  color = mix(color, ink[2] * 0.5, outer);
  color = mix(color, vec3(1.0, 0.97, 0.9), edge);
  if (body.a > 0.01) {
    vec3 c = pow(max(body.rgb / body.a, 0.0), vec3(0.4545));
    // Bớt sắc độ rồi rắc chấm lưới vào vùng tối cho ra nét in truyện tranh
    float light = max(c.r, max(c.g, c.b));
    float flat3 = 0.26 + 0.34 * smoothstep(0.28, 0.46, light) + 0.38 * smoothstep(0.54, 0.76, light);
    c = c / max(light, 0.001) * mix(light, flat3, 0.4);
    c = mix(c, ink[2], 0.5 * dots(p * 1.4, 0.55 * (1.0 - smoothstep(0.3, 0.72, light))));
    c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 1.25);
    color = mix(color, clamp(c, 0.0, 1.0), body.a);
  }
  return color;
}

void main() {
  float unit = min(uRes.x, uRes.y);
  vec2 p = (vUv - 0.5) * uRes / unit;
  vec3 mine[3] = uInkA;

  // Khung va chạm: cả cảnh rút còn hai màu trong một khoảnh khắc
  if (uImpact > 0.5) {
    // Nhoè dần khi xa điểm va chạm, để vân gỗ và lá cây không thành nét vụn
    vec3 c = texture(uA, vUv).rgb;
    float blur = 0.003 + 0.02 * smoothstep(0.12, 0.6, length(p - uFocus));
    for (int i = 0; i < 16; i++) {
      float a = float(i) * 2.4;
      c += min(texture(uA, vUv + vec2(cos(a), sin(a)) * blur * sqrt((float(i) + 0.5) / 16.0) * unit / uRes).rgb, vec3(1.5));
    }
    c = pow(c / 17.0, vec3(0.4545));
    float lit = smoothstep(0.5, 0.54, dot(c, vec3(0.35, 0.5, 0.15)));
    lit = mix(lit, 1.0 - lit, spikes(p - uFocus, 70.0, 0.34, uStep));
    result = vec4(mix(mine[2] * 0.6, vec3(1.0, 0.96, 0.86), lit), 1.0);
    return;
  }

  vec2 n = uRes.y > uRes.x ? normalize(vec2(-0.3, 1.0)) : normalize(vec2(1.0, 0.3));
  vec2 along = vec2(n.y, -n.x);
  float reach = length(uRes / unit) * 0.5 + 0.1;
  float s = dot(p, n), u = dot(p, along);
  bool first = s < 0.0;
  float enter = first ? uIn.x : uIn.y;
  float sweep = (first ? -u : u) + reach * (2.0 * enter - 1.0);
  float d = abs(s) - uOut * reach * 1.3;
  if (enter > 0.0 && d > 0.0 && sweep > 0.0) {
    vec2 slide = n * (first ? 1.0 : -1.0) * uOut * reach * 1.3 + along * (first ? -1.0 : 1.0) * (1.0 - enter) * 0.9;
    vec2 centre = n * (first ? -0.25 : 0.25) * max(uRes.x, uRes.y) / unit;
    vec3 color = first ? panel(uA, p + slide, centre, uInkA, uCells.xy, uStep) : panel(uB, p + slide, centre, uInkB, uCells.zw, uStep + 40.0);
    float border = enter < 1.0 ? min(d, sweep) : d;
    color = mix(color, vec3(0.09, 0.04, 0.12), 1.0 - smoothstep(0.022, 0.025, border));
    color = mix(color, vec3(1.0, 0.95, 0.82), 1.0 - smoothstep(0.013, 0.016, border));
    result = vec4(color, 1.0);
    return;
  }

  // Vạch tốc độ quanh điểm va chạm
  vec2 v = p - uFocus;
  float dark = spikes(v, 96.0, 0.42, uStep) * uLines;
  float bright = spikes(v, 60.0, 0.5, uStep + 9.0) * uLines;
  result = vec4(mix(mine[2] * 0.7, vec3(1.0, 0.96, 0.86), step(dark, bright * 0.99)), max(dark, bright) * 0.9);
}`;

const inks = (side: Side) => INKS[side].map((c) => new Color().setStyle(c, '')); // giữ nguyên sRGB, shader không đổi hệ màu

/** Khung truyện cận cảnh, vạch tốc độ và khung va chạm. Chỉ tốn sức khi cảnh ăn quân đang chạy. */
export class MangaPass {
  /** Hai khung đã vào (0 đến 1), và mức tách đôi khi mở ra bàn cờ. */
  readonly panels = { attacker: 0, victim: 0, out: 0 };
  lines = 0;
  impact = false;
  /** Tâm vạch tốc độ, px trên canvas. */
  readonly focus = new Vector2();

  private readonly target = [this.createTarget(), this.createTarget()] as const;
  private readonly closeups: { scene: Scene; camera: PerspectiveCamera; actors: Map<Piece, PieceActor>; current: PieceActor | null }[] = [];
  private readonly quad: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly size = new Vector2(1, 1);

  constructor(private readonly create: (piece: Piece) => PieceActor, reflections: Texture | null, glyphs: Texture) {
    for (const key of [1, -1]) {
      const scene = new Scene();
      scene.environment = reflections;
      scene.environmentIntensity = 3;
      const sun = new DirectionalLight('#fff2dc', 3);
      sun.position.set(-3 * key, 4, 3);
      const back = new DirectionalLight(key > 0 ? '#ffb070' : '#7fe8ff', 2);
      back.position.set(4 * key, 2, -3);
      scene.add(sun, back, new AmbientLight('#d9c8ff', 0.3));
      this.closeups.push({ scene, camera: new PerspectiveCamera(28, 1, 0.1, 30), actors: new Map(), current: null });
    }
    this.quad = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: FRAGMENT,
      uniforms: {
        uA: { value: this.target[0].texture }, uB: { value: this.target[1].texture }, uGlyphs: { value: glyphs },
        uRes: { value: this.size }, uFocus: { value: new Vector2() }, uIn: { value: new Vector2() }, uCells: { value: [0, 0, 0, 0] },
        uInkA: { value: inks(0) }, uInkB: { value: inks(1) },
        uOut: { value: 0 }, uLines: { value: 0 }, uImpact: { value: 0 }, uStep: { value: 0 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }));
    this.quad.frustumCulled = false;
  }

  get active(): boolean {
    return this.lines > 0 || this.impact || this.showsPanels;
  }

  private get showsPanels(): boolean {
    return (this.panels.attacker > 0 || this.panels.victim > 0) && this.panels.out < 1;
  }

  /** Hai khung đang che kín, khỏi vẽ bàn cờ phía sau. */
  private get covers(): boolean {
    return this.panels.attacker === 1 && this.panels.victim === 1 && this.panels.out === 0;
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.size.set(width, height);
    const ratio = Math.min(pixelRatio, 1.5);
    for (const target of this.target) target.setSize(Math.round(width * ratio), Math.round(height * ratio));
  }

  /** Chọn hai tượng cho cảnh sắp diễn. */
  cast(attacker: Piece, victim: Piece): void {
    const { uniforms } = this.quad.material;
    [attacker, victim].forEach((piece, i) => {
      const shot = this.closeups[i]!;
      if (shot.current) shot.current.root.visible = false;
      let actor = shot.actors.get(piece);
      if (!actor) {
        actor = this.create(piece);
        actor.root.castShadow = actor.root.receiveShadow = false;
        const [mood] = actor.root.children; // ký hiệu cảm xúc: thu nhỏ, dạt sang bên cho khỏi che đầu
        mood?.scale.setScalar(0.26);
        mood?.position.set(i === 0 ? 0.4 : -0.38, 1.0, 0.1);
        shot.actors.set(piece, actor);
        shot.scene.add(actor.root);
      }
      actor.root.visible = true;
      actor.setFace(i === 0 ? 'fierce' : 'panic');
      shot.current = actor;
      uniforms[i === 0 ? 'uInkA' : 'uInkB']!.value = inks(pieceSide(piece));
    });
    uniforms.uCells!.value = [pieceType(attacker) - 1, pieceSide(attacker), pieceType(victim) - 1, pieceSide(victim)];
  }

  /** Chuyển động trong khung: bên đánh lao tới, bên kia run và lùi. `t` 0 đến 1. */
  pose(t: number): void {
    const { x: width, y: height } = this.size;
    const portrait = height > width;
    this.closeups.forEach(({ camera, current }, i) => {
      if (!current) return;
      const { root } = current;
      const attacking = i === 0;
      const size = 1.2 * (attacking ? 1.12 - 0.2 * t : 0.96 + 0.1 * t);
      // Chiều cao cả canvas nhìn thấy, để tượng vừa khung của nó
      const visible = portrait ? size / 0.5 : Math.max(size * 1.1, (2 * 1.05 * height) / width);
      const distance = visible / (2 * Math.tan((camera.fov * Math.PI) / 360));
      const yaw = attacking ? 0.5 - 0.25 * t : -0.35;
      const lift = attacking ? 0.16 : 0.42;
      const aim = 0.62;
      camera.position.set(Math.sin(yaw) * distance, aim + Math.sin(lift) * distance, Math.cos(yaw) * distance);
      camera.lookAt(0, aim, 0);
      camera.rotateZ(attacking ? -0.12 : 0.1);
      camera.aspect = width / height;
      const long = Math.max(width, height);
      const n = portrait ? [-0.287, 0.958] : [0.958, 0.287];
      const s = attacking ? -0.25 : 0.25;
      camera.setViewOffset(width, height, -n[0]! * s * long, n[1]! * s * long, width, height);
      root.position.x = attacking ? 0 : Math.sin(t * 95) * 0.014;
      root.rotation.set(attacking ? 0.1 * t : -0.06, 0, attacking ? 0 : Math.sin(t * 70) * 0.02);
    });
  }

  render(renderer: WebGLRenderer, scene: Scene, camera: Camera, stand: number): void {
    const { uniforms } = this.quad.material;
    const unit = Math.min(this.size.x, this.size.y);
    uniforms.uFocus!.value.set((this.focus.x - this.size.x / 2) / unit, (this.size.y / 2 - this.focus.y) / unit);
    uniforms.uIn!.value.set(this.panels.attacker, this.panels.victim);
    uniforms.uOut!.value = this.panels.out;
    uniforms.uLines!.value = this.lines;
    uniforms.uImpact!.value = this.impact ? 1 : 0;
    uniforms.uStep!.value = Math.floor(performance.now() / 83) % 50;

    if (this.impact) {
      renderer.setRenderTarget(this.target[0]);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
    } else {
      if (this.showsPanels) {
        const clear = renderer.getClearColor(new Color());
        renderer.setClearColor('#000000', 0);
        pieceUniforms.uStand.value = 1;
        this.closeups.forEach((shot, i) => {
          if (!shot.current) return;
          renderer.setRenderTarget(this.target[i]!);
          renderer.render(shot.scene, shot.camera);
        });
        renderer.setRenderTarget(null);
        renderer.setClearColor(clear, 1);
        pieceUniforms.uStand.value = stand;
      }
      if (!this.covers) renderer.render(scene, camera);
    }
    renderer.autoClear = false;
    renderer.render(this.quad, this.flat);
    renderer.autoClear = true;
  }

  /** Biên dịch trước, để khung đầu tiên không khựng. */
  async compile(renderer: WebGLRenderer): Promise<void> {
    await Promise.all(this.closeups.map((shot) => {
      renderer.setRenderTarget(this.target[0]);
      const ready = renderer.compileAsync(shot.scene, shot.camera);
      renderer.setRenderTarget(null);
      return ready;
    }));
    await renderer.compileAsync(this.quad, this.flat);
  }

  private createTarget(): WebGLRenderTarget {
    return new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 });
  }
}
