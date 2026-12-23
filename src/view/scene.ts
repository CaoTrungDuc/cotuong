import { DirectionalLight, HemisphereLight, PCFShadowMap, Scene, WebGLRenderer, type Object3D } from 'three';
import type { Timeline } from '../fx/timeline';
import type { BoardCamera } from './camera';

/** Renderer, đèn và vòng lặp vẽ. Chỉ vẽ khi có gì đó thay đổi để đỡ tốn pin. */
export class Stage {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private dirty = true;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly view: BoardCamera,
    private readonly timeline: Timeline,
  ) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;

    const sun = new DirectionalLight('#fff4de', 2.5);
    sun.position.set(-5, 12, 4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.normalBias = 0.03;
    Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 8, bottom: -8, near: 1, far: 30 });
    this.scene.add(sun, new HemisphereLight('#ffffff', '#ffe2c4', 1.05));

    new ResizeObserver(() => this.resize()).observe(canvas);
    canvas.addEventListener('webglcontextrestored', () => this.invalidate());
    this.resize();
    this.renderer.setAnimationLoop((now) => this.frame(now));
  }

  add(...objects: Object3D[]): void {
    this.scene.add(...objects);
    this.invalidate();
  }

  /** Báo rằng cảnh đã đổi, cần vẽ lại ở khung hình tới. */
  invalidate(): void {
    this.dirty = true;
  }

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (width === 0 || height === 0) return;
    this.renderer.setSize(width, height, false);
    this.view.resize(width / height);
    // Vẽ ngay để không nháy trắng khi đổi cỡ
    this.renderer.render(this.scene, this.view.camera);
  }

  private frame(now: number): void {
    if (!this.dirty && !this.timeline.active) return;
    this.dirty = false;
    this.timeline.tick(now);
    this.renderer.render(this.scene, this.view.camera);
  }
}
