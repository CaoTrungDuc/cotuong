import { PerspectiveCamera, Vector3 } from 'three';
import { easeInOut, type Timeline } from '../fx/timeline';
import { BOARD_HALF_X, BOARD_HALF_Z } from './layout';

/** Góc nghiêng so với mặt bàn. */
const PLAY_ANGLE = (55 * Math.PI) / 180;
const TOP_ANGLE = Math.PI / 2;
/** Khối phải luôn thấy trọn: bàn cờ, và quân đứng ở hàng xa nhất. */
const CORNERS = [-1, 1].flatMap((x) =>
  ([[-1, 0.75], [1, -0.4], [1, 0.3]] as const).map(([z, y]) => new Vector3(x * (BOARD_HALF_X + 0.2), y, z * (BOARD_HALF_Z + 0.2))),
);

export interface Region {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Cảnh phủ kín trang, còn bàn cờ luôn nằm vừa trong `region`,
 * tức khoảng trống giữa các thẻ và nút của giao diện.
 */
export class BoardCamera {
  readonly camera = new PerspectiveCamera(32, 1, 1, 200);
  topView = false;
  private angle = PLAY_ANGLE;
  private readonly rest = new Vector3();

  constructor(private readonly timeline: Timeline) {}

  /** 0 ở góc chơi, 1 khi nhìn thẳng từ trên. */
  get topness(): number {
    return (this.angle - PLAY_ANGLE) / (TOP_ANGLE - PLAY_ANGLE);
  }

  resize(canvasWidth: number, canvasHeight: number, region: Region): void {
    const { x, y, width, height } = region;
    this.camera.aspect = width / height;
    this.camera.setViewOffset(width, height, -x, -y, canvasWidth, canvasHeight);
    this.fit();
  }

  setTopView(top: boolean, duration: number): void {
    this.timeline.finish();
    this.topView = top;
    const from = this.angle;
    const to = top ? TOP_ANGLE : PLAY_ANGLE;
    this.timeline.add(duration, (t) => {
      this.angle = from + (to - from) * easeInOut(t);
      this.fit();
    });
  }

  /** Rung máy, tắt dần. Hết rung thì máy về đúng chỗ cũ. */
  shake(strength: number, delay: number, duration: number): void {
    const total = delay + duration;
    this.timeline.add(total, (t) => {
      const p = (t * total - delay) / duration;
      this.camera.position.copy(this.rest);
      if (p <= 0 || p >= 1) return;
      const power = strength * (1 - p) ** 2;
      this.camera.position.x += Math.sin(p * 47) * power;
      this.camera.position.y += Math.cos(p * 39) * power;
    });
  }

  private fit(): void {
    const { camera, angle } = this;
    const back = new Vector3(0, Math.sin(angle), Math.cos(angle));
    camera.up.set(0, Math.cos(angle), -Math.sin(angle));
    const slope = Math.tan((camera.fov * Math.PI) / 360);
    const inverse = camera.matrixWorldInverse;
    const p = new Vector3();
    let distance = 20;
    let targetZ = 0;
    for (let i = 0; i < 14; i++) {
      camera.position.copy(back).multiplyScalar(distance);
      camera.position.z += targetZ;
      camera.lookAt(0, 0, targetZ);
      camera.updateMatrixWorld();
      let maxX = 0;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const corner of CORNERS) {
        // Toạ độ -1 đến 1 trong vùng dành cho bàn cờ, không phải cả canvas
        p.copy(corner).applyMatrix4(inverse);
        maxX = Math.max(maxX, Math.abs(p.x / (-p.z * slope * camera.aspect)));
        const y = p.y / (-p.z * slope);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
      // Chỉnh dần: canh giữa theo chiều dọc rồi lùi hoặc tiến
      targetZ -= (((minY + maxY) / 2) * distance * slope) / Math.sin(angle);
      distance *= Math.max(maxX, (maxY - minY) / 2);
    }
    this.rest.copy(camera.position);
    camera.updateProjectionMatrix();
  }
}
