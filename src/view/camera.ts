import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { easeInOut, type Timeline } from '../fx/timeline';
import { BOARD_HALF_X, BOARD_HALF_Z } from './layout';

/** Góc nghiêng so với mặt bàn: màn ngang thì thấp cho có chiều sâu, màn dọc thì cao hơn cho bàn cờ đỡ dẹt. */
const PLAY_WIDE = (43 * Math.PI) / 180;
const PLAY_TALL = (53 * Math.PI) / 180;
/** Giới hạn khi người chơi tự xoay. */
const LOWEST = (24 * Math.PI) / 180;
const WIDEST = (60 * Math.PI) / 180;
const TOP_ANGLE = Math.PI / 2;
const PLAY_FOV = 35;
/** Góc cận của cảnh ăn quân: ống kính rộng, thấp, cho có lực. */
const ACTION_FOV = 50;
const ACTION_ANGLE = (33 * Math.PI) / 180;
/** Màn hình chào: đứng thấp cuối sân nhìn ra vịnh. */
const INTRO_FOV = 46;
/** Khối phải luôn thấy trọn: bàn cờ, và quân đứng ở hàng xa nhất. */
const CORNERS = [-1, 1].flatMap((x) =>
  ([[-1, 0.75], [1, -0.4], [1, 0.3]] as const).map(([z, y]) => new Vector3(x * (BOARD_HALF_X + 0.4), y, z * (BOARD_HALF_Z + 0.4))),
);

const UP = new Vector3(0, 1, 0);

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
  readonly camera = new PerspectiveCamera(PLAY_FOV, 1, 1, 900);
  topView = false;
  /** 0 ở góc chơi, 1 khi nhìn thẳng từ trên. */
  topness = 0;
  /** Người chơi tự ngả lên hoặc xuống thêm chừng này. */
  private tilt = 0;
  /** Góc xoay quanh bàn cờ, 0 là ngồi ngay sau quân Đỏ. */
  private yaw = 0;
  /** 0 ở góc chơi, 1 ở góc cận. */
  close = 0;
  /** 1 ở màn hình chào, 0 khi chơi. */
  intro = 0;
  private readonly rest = new PerspectiveCamera();
  private readonly shot = new PerspectiveCamera();
  private readonly vista = new PerspectiveCamera();
  private readonly jitter = new Vector3();
  private region: Region = { x: 0, y: 0, width: 1, height: 1 };
  private canvas = { width: 1, height: 1 };

  constructor(private readonly timeline: Timeline) {}

  private get playAngle(): number {
    const tall = Math.min(1, Math.max(0, (1.15 - this.region.width / this.region.height) / 0.4));
    return PLAY_WIDE + (PLAY_TALL - PLAY_WIDE) * tall;
  }

  resize(canvasWidth: number, canvasHeight: number, region: Region): void {
    this.region = region;
    this.canvas = { width: canvasWidth, height: canvasHeight };
    this.placeVista(0);
    this.fit();
  }

  setTopView(top: boolean, duration: number): void {
    this.timeline.finish();
    this.topView = top;
    const from = this.topness;
    const { yaw, tilt } = this;
    const to = top ? 1 : 0;
    this.timeline.add(duration, (t) => {
      this.topness = from + (to - from) * easeInOut(t);
      this.yaw = yaw * (1 - easeInOut(t));
      this.tilt = tilt * (1 - easeInOut(t));
      this.fit();
    });
  }

  /** Bay ra màn hình chào hoặc bay về góc chơi. */
  setIntro(on: boolean, duration: number): void {
    const from = this.intro;
    const to = on ? 1 : 0;
    this.timeline.add(duration, (t) => {
      this.intro = from + (to - from) * easeInOut(t);
      this.apply();
    });
  }

  /** Ở màn hình chào, máy lững lờ đưa qua đưa lại. */
  drift(now: number): void {
    if (this.intro === 0) return;
    this.placeVista(Math.sin(now / 9000));
    this.apply();
  }

  private placeVista(sway: number): void {
    const { width, height } = this.canvas;
    const tall = width < height;
    this.vista.position.set((tall ? 1.4 : 4.5) + sway * 1.6, tall ? 8.6 : 4.6, tall ? 23 : 15.5);
    this.vista.lookAt((tall ? -0.5 : 0) + sway * 0.4, tall ? -2.6 : 1.7, -5);
  }

  /** Người chơi kéo để xoay quanh bàn cờ (radian). Ở góc nhìn từ trên thì không xoay. */
  orbit(turn: number, tilt: number): void {
    if (this.topView || this.close > 0 || this.intro > 0) return;
    this.yaw = Math.min(WIDEST, Math.max(-WIDEST, this.yaw + turn));
    this.tilt = Math.min(0.35, Math.max(LOWEST - this.playAngle, this.tilt + tilt));
    this.fit();
  }

  /** Rung máy, tắt dần. Hết rung thì máy về đúng chỗ cũ. */
  shake(strength: number, delay: number, duration: number): void {
    const total = delay + duration;
    this.timeline.add(total, (t) => {
      const p = (t * total - delay) / duration;
      const power = p <= 0 || p >= 1 ? 0 : strength * (1 - p) ** 2;
      this.jitter.set(Math.sin(p * 47) * power, Math.cos(p * 39) * power, 0);
      this.apply();
    });
  }

  /**
   * Góc máy sát mặt bàn nhìn vào ô bị đánh. Nhảy thẳng tới đó lúc `cutAt`,
   * tiến chậm vào, rồi lùi về góc chơi trong `back` ms cuối.
   */
  actionShot(from: Vector3, to: Vector3, cutAt: number, length: number, back: number, done: () => void): void {
    const dash = to.clone().sub(from).setY(0).normalize();
    // Đứng chếch sau lưng quân tấn công, luôn ở phía người chơi để không bị cả đội hình che
    const side = new Vector3(-dash.z, 0, dash.x);
    if (side.z < -0.01 || (Math.abs(side.z) <= 0.01 && side.x * to.x > 0)) side.negate();
    const eye = side.multiplyScalar(0.8).addScaledVector(dash, -0.55).add(new Vector3(0, 0, 0.5)).setY(0).normalize();
    const slope = Math.tan((ACTION_FOV * Math.PI) / 360);
    const { width, height } = this.canvas;
    const distance = Math.max(4.2, 1.45 / (slope * (width / height)));
    const aim = to.clone().setY(0.6);
    this.timeline.add(
      length,
      (t) => {
        const ms = t * length;
        this.close = ms < cutAt ? 0 : 1 - easeInOut(Math.max(0, (ms - length + back) / back));
        const reach = distance * (1.12 - 0.2 * t);
        this.shot.position.copy(aim).addScaledVector(eye, reach * Math.cos(ACTION_ANGLE)).setY(aim.y + reach * Math.sin(ACTION_ANGLE));
        this.shot.up.set(0.1, 1, 0).normalize(); // nghiêng khung một chút
        this.shot.lookAt(aim);
        this.apply();
      },
      () => {
        this.close = 0;
        this.apply();
        done();
      },
    );
  }

  /** Trộn góc chơi, màn hình chào, góc cận và rung thành vị trí thật của máy. */
  private apply(): void {
    const { camera, rest, vista, shot, close, intro, region, canvas } = this;
    camera.position.lerpVectors(rest.position, vista.position, intro).lerp(shot.position, close).add(this.jitter);
    camera.quaternion.slerpQuaternions(rest.quaternion, vista.quaternion, intro).slerp(shot.quaternion, close);
    // Màn rộng: bàn cờ dạt sang phải, nhường bên trái cho tên game và các lựa chọn
    const aside = canvas.width >= 900 ? canvas.width * 0.19 : 0;
    const mix = (play: number, open: number, action: number) => {
      const wide = play + (open - play) * intro;
      return wide + (action - wide) * close;
    };
    camera.fov = mix(PLAY_FOV, INTRO_FOV, ACTION_FOV);
    const width = mix(region.width, canvas.width, canvas.width);
    const height = mix(region.height, canvas.height, canvas.height);
    camera.aspect = width / height;
    camera.setViewOffset(width, height, -mix(region.x, aside, 0), -mix(region.y, 0, 0), canvas.width, canvas.height);
    camera.updateMatrixWorld();
  }

  private fit(): void {
    const { camera, playAngle, tilt, topness } = this;
    const angle = playAngle + tilt + (TOP_ANGLE - playAngle - tilt) * topness;
    const back = new Vector3(0, Math.sin(angle), Math.cos(angle));
    const aspect = this.region.width / this.region.height;
    camera.up.set(0, Math.cos(angle), -Math.sin(angle));
    const slope = Math.tan((PLAY_FOV * Math.PI) / 360);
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
        maxX = Math.max(maxX, Math.abs(p.x / (-p.z * slope * aspect)));
        const y = p.y / (-p.z * slope);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
      // Chỉnh dần: canh giữa theo chiều dọc rồi lùi hoặc tiến
      targetZ -= (((minY + maxY) / 2) * distance * slope) / Math.sin(angle);
      distance *= Math.max(maxX, (maxY - minY) / 2);
    }
    // Xoay quanh trục đứng giữa bàn. Góc bàn chìa ra khi nhìn chéo nên lùi thêm một chút
    const spin = new Quaternion().setFromAxisAngle(UP, this.yaw);
    const room = 1 + 0.16 * Math.sin(this.yaw) ** 2;
    this.rest.position.copy(camera.position).multiplyScalar(room).applyQuaternion(spin);
    this.rest.quaternion.copy(camera.quaternion).premultiply(spin);
    this.apply();
  }
}
