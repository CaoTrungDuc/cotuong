import { Group, Mesh, MeshBasicMaterial, SphereGeometry, type Vector3 } from 'three';
import type { Side } from '../engine/types';
import { buildBlock, type BlockId } from '../vendor/eteru';
import type { Timeline } from './timeline';

const PALETTES = [
  ['#8a1f3a', '#ff7a2e', '#fff0b8'],
  ['#1b2f78', '#2fc8d8', '#e8fff8'],
] as const;

/** `lift`: phần lớn khối của Eteru vẽ tâm cao hơn mặt đất 1,2 đơn vị, cần hạ xuống. */
const EFFECTS = {
  flash: { block: 'blk-impact-flash', lift: -1.2, params: { size: 1.1, sparkCount: 30 } },
  slash: { block: 'blk-ribbon-slash', lift: -0.9, params: { arcAngle: 200, width: 0.8 } },
  blast: { block: 'blk-crater-burst', lift: 0, params: { rockCount: 16 } },
  crack: { block: 'blk-ground-crack', lift: 0, params: { branches: 7 } },
  wave: { block: 'blk-ground-wave', lift: 0, params: {} },
  debris: { block: 'blk-fracture-debris', lift: 0, params: { count: 20 } },
  shock: { block: 'blk-shockwave-ring', lift: 0, params: {} },
  aura: { block: 'blk-aura-halo', lift: 0, params: {} },
  sparks: { block: 'blk-spark-burst', lift: 0, params: { count: 60 } },
  smoke: { block: 'blk-volume-plume', lift: 0, params: { puffCount: 14 } },
  splash: { block: 'blk-water-splash', lift: 0, params: {} },
} satisfies Record<string, { block: BlockId; lift: number; params: Record<string, number> }>;
export type EffectName = keyof typeof EFFECTS;

export interface EffectOptions {
  x: number;
  y?: number;
  z: number;
  size: number;
  /** ms tính từ lúc gọi. */
  delay: number;
  duration: number;
  turnY?: number;
}

export interface Effects {
  play(name: EffectName, side: Side, options: EffectOptions): void;
  throwBall(from: Vector3, to: Vector3, delay: number, duration: number): void;
}

/** Kho hiệu ứng: mỗi loại dựng một lần cho mỗi phe rồi dùng lại mãi. */
export class EffectPool implements Effects {
  readonly root = new Group();
  private readonly built = new Map<string, { group: Group; effect: ReturnType<typeof buildBlock> }>();

  private readonly ball = new Mesh(new SphereGeometry(0.14, 16, 12), new MeshBasicMaterial({ color: '#241733' }));

  constructor(private readonly timeline: Timeline) {
    this.ball.visible = false;
    this.root.add(this.ball);
  }

  throwBall(from: Vector3, to: Vector3, delay: number, duration: number): void {
    const { ball } = this;
    const height = 1.2 + 0.22 * from.distanceTo(to);
    const total = delay + duration;
    this.timeline.add(
      total,
      (t) => {
        const p = (t * total - delay) / duration;
        if (p < 0) return;
        ball.visible = true;
        ball.position.lerpVectors(from, to, p);
        ball.position.y = 0.6 * (1 - p) + 0.3 * p + height * 4 * p * (1 - p);
      },
      () => {
        ball.visible = false;
      },
    );
  }

  /** Dựng sẵn để lần ăn quân đầu tiên không khựng vì biên dịch shader. */
  warmUp(): void {
    for (const name of Object.keys(EFFECTS) as EffectName[]) for (const side of [0, 1] as Side[]) this.get(name, side);
  }

  play(name: EffectName, side: Side, { x, y = 0, z, size, delay, duration, turnY = 0 }: EffectOptions): void {
    const { group, effect } = this.get(name, side);
    group.position.set(x, y + EFFECTS[name].lift * size, z);
    group.rotation.y = turnY;
    group.scale.setScalar(size);
    const total = delay + duration;
    this.timeline.add(
      total,
      (t) => {
        const progress = (t * total - delay) / duration;
        if (progress < 0) return;
        group.visible = true;
        effect.update(Math.min(progress, 0.999) * effect.duration);
      },
      () => {
        group.visible = false;
      },
    );
  }

  private get(name: EffectName, side: Side) {
    const key = `${name}${side}`;
    let entry = this.built.get(key);
    if (!entry) {
      const { block, params } = EFFECTS[name];
      const group = new Group();
      group.visible = false;
      this.root.add(group);
      entry = { group, effect: buildBlock(block, group, PALETTES[side], params) };
      this.built.set(key, entry);
    }
    return entry;
  }
}
