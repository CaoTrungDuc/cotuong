import {
  ACESFilmicToneMapping, Color, DirectionalLight, Fog, PCFShadowMap, Scene, Vector3, WebGLRenderer, type IUniform, type Object3D,
} from 'three';
import type { Timeline } from '../fx/timeline';
import type { Piece } from '../engine/types';
import type { BoardCamera } from './camera';
import { MangaPass } from './mangaPass';
import type { PieceActor } from './pieces/actor';
import { pieceGlyphs, pieceUniforms } from './pieces/factory';
import { addReflections } from './studio';
import { SUN, type WorldAssets } from './world';

/** Khi chỉ có quân nhún nhảy và nước chảy thì vẽ chừng 30 hình/giây là đủ, đỡ nóng máy. */
const IDLE_FRAME_MS = 30;

/** Renderer, đèn và vòng lặp vẽ. */
export class Stage {
  readonly time: IUniform<number> = pieceUniforms.uTime;
  readonly manga: MangaPass;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private dirty = true;
  private lastFrame = 0;

  /** `region`: phần tử HTML đánh dấu khoảng trống dành cho bàn cờ. */
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly region: HTMLElement,
    private readonly view: BoardCamera,
    private readonly timeline: Timeline,
    private readonly still: () => boolean,
    create: (piece: Piece) => PieceActor,
    world: WorldAssets,
  ) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false; // chỉ dựng lại bóng khi có quân di chuyển
    addReflections(this.renderer, this.scene, world.textures.env);
    this.scene.background = world.textures.sky;
    this.scene.backgroundIntensity = 2;
    this.scene.fog = new Fog('#f0cba6', 45, 330);
    this.manga = new MangaPass(create, this.scene.environment, pieceGlyphs());

    const sun = new DirectionalLight(new Color(1, 0.8, 0.58), 4.2);
    sun.position.copy(SUN).multiplyScalar(16);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 2.5;
    Object.assign(sun.shadow.camera, { left: -7.5, right: 7.5, top: 8.5, bottom: -8.5, near: 1, far: 30 });
    this.scene.add(sun);

    const observer = new ResizeObserver(() => this.resize());
    observer.observe(canvas);
    observer.observe(region);
    canvas.addEventListener('webglcontextrestored', () => this.invalidate());
    this.resize();
    this.renderer.setAnimationLoop((now) => this.frame(now));
  }

  add(...objects: Object3D[]): void {
    this.scene.add(...objects);
    this.invalidate();
  }

  /** Biên dịch trước mọi shader, kể cả của hiệu ứng đang ẩn. */
  async compile(): Promise<void> {
    await Promise.all([this.renderer.compileAsync(this.scene, this.view.camera), this.manga.compile(this.renderer)]);
  }

  /** Báo rằng cảnh đã đổi, cần vẽ lại ở khung hình tới. */
  invalidate(): void {
    this.dirty = true;
  }

  /** Vị trí một điểm trên màn hình, tính bằng px từ góc canvas. */
  toScreen = (point: Vector3): { x: number; y: number } => {
    const p = point.clone().project(this.view.camera);
    return { x: ((p.x + 1) / 2) * this.canvas.clientWidth, y: ((1 - p.y) / 2) * this.canvas.clientHeight };
  };

  /** Số lệnh vẽ của khung hình gần nhất, để kiểm tra hiệu năng. */
  get drawCalls(): number {
    return this.renderer.info.render.calls;
  }

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    const box = this.region.getBoundingClientRect();
    if (width === 0 || height === 0 || box.width === 0 || box.height === 0) return;
    const origin = this.canvas.getBoundingClientRect();
    this.renderer.setSize(width, height, false);
    this.manga.resize(width, height, this.renderer.getPixelRatio());
    this.view.resize(width, height, { x: box.x - origin.x, y: box.y - origin.y, width: box.width, height: box.height });
    this.renderer.shadowMap.needsUpdate = true;
    this.render(); // vẽ ngay để không nháy khi đổi cỡ
  }

  private frame(now: number): void {
    const busy = this.dirty || this.timeline.active;
    if (!busy && (this.still() || now - this.lastFrame < IDLE_FRAME_MS)) return;
    this.lastFrame = now;
    this.dirty = false;
    this.renderer.shadowMap.needsUpdate = busy;
    if (!this.still()) {
      this.time.value = now / 1000;
      this.view.drift(now);
    }
    this.timeline.tick(now);
    this.render();
  }

  private render(): void {
    const stand = 1 - this.view.topness * (1 - this.view.close) * (1 - this.view.intro);
    pieceUniforms.uStand.value = stand;
    if (this.manga.active) this.manga.render(this.renderer, this.scene, this.view.camera, stand);
    else this.renderer.render(this.scene, this.view.camera);
  }
}
