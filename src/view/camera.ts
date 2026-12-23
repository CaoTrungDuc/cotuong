import { PerspectiveCamera, Vector3 } from 'three';
import { easeInOut, type Timeline } from '../fx/timeline';
import { BOARD_HALF_X, BOARD_HALF_Z } from './layout';

/** Góc nghiêng so với mặt bàn. */
const PLAY_ANGLE = (55 * Math.PI) / 180;
const TOP_ANGLE = Math.PI / 2;
const CORNERS = [-1, 1].flatMap((x) =>
  [-1, 1].flatMap((z) => [-0.5, 0.25].map((y) => new Vector3(x * (BOARD_HALF_X + 0.15), y, z * (BOARD_HALF_Z + 0.15)))),
);

/** Máy quay luôn tự lùi vừa đủ để thấy trọn bàn cờ ở mọi cỡ màn hình. */
export class BoardCamera {
  readonly camera = new PerspectiveCamera(32, 1, 1, 200);
  topView = false;
  private angle = PLAY_ANGLE;

  constructor(private readonly timeline: Timeline) {}

  resize(aspect: number): void {
    this.camera.aspect = aspect;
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

  private fit(): void {
    const { camera, angle } = this;
    const back = new Vector3(0, Math.sin(angle), Math.cos(angle));
    camera.up.set(0, Math.cos(angle), -Math.sin(angle));
    let distance = 20;
    let targetZ = 0;
    const p = new Vector3();
    for (let i = 0; i < 12; i++) {
      camera.position.copy(back).multiplyScalar(distance);
      camera.position.z += targetZ;
      camera.lookAt(0, 0, targetZ);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      let maxX = 0;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const corner of CORNERS) {
        p.copy(corner).project(camera);
        maxX = Math.max(maxX, Math.abs(p.x));
        minY = Math.min(minY, p.y);
        maxY = Math.max(maxY, p.y);
      }
      // Chỉnh dần: canh giữa theo chiều dọc rồi lùi hoặc tiến
      const halfHeight = distance * Math.tan((camera.fov * Math.PI) / 360);
      targetZ -= (((minY + maxY) / 2) * halfHeight) / Math.sin(angle);
      distance *= Math.max(maxX, (maxY - minY) / 2) / 0.97;
    }
  }
}
