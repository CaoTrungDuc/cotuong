import { Vector3 } from 'three';
import type { PieceType, Side } from '../engine/types';
import type { PieceActor } from '../view/pieces/actor';
import type { Sound } from './audio';
import type { Effects } from './effects';
import { easeInOut, type Timeline } from './timeline';

/** Mọi thứ một cảnh ăn quân cần tới. Vị trí nghỉ cuối cùng do PieceLayer đặt, cảnh chỉ lo phần đường đi. */
export interface Fight {
  mover: PieceActor;
  victim: PieceActor;
  from: Vector3;
  to: Vector3;
  side: Side;
  timeline: Timeline;
  effects: Effects;
  shout(text: string, at: Vector3, delay: number, duration: number): void;
  shake(strength: number, delay: number, duration: number): void;
  sound(name: Sound, delay: number): void;
}

type Reaction = 'star' | 'flat' | 'dizzy' | 'runaway';
interface Attack {
  text: string;
  /** ms: toàn cảnh, và lúc va chạm. */
  total: number;
  hit: number;
  reaction?: Reaction;
  /** Quân thua đổ trễ hơn cú đánh một nhịp. */
  lag?: number;
  shake: number;
  effects(fight: Fight, hit: number, heading: number): void;
  /** Tư thế quân tấn công ở thời điểm `ms`. */
  move(fight: Fight, ms: number, hit: number, total: number): void;
}

const clamp = (t: number) => Math.min(1, Math.max(0, t));
const span = (ms: number, start: number, end: number) => clamp((ms - start) / (end - start));
const easeIn = (t: number) => t * t * t;
const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** Đặt quân trên đường từ A tới B, `t` 0 đến 1. */
function along({ mover, from, to }: Fight, t: number, height = 0): void {
  mover.root.position.lerpVectors(from, to, t);
  mover.root.position.y += height;
}
/** Co giãn giữ nguyên thể tích. */
const squash = (actor: PieceActor, y: number) => actor.root.scale.set(1 / Math.sqrt(y), y, 1 / Math.sqrt(y));

const ATTACKS: Record<PieceType, Attack> = {
  // Tướng: phẩy tay áo rất nhẹ, quân kia bay rất xa
  1: {
    text: 'CHÁT!', total: 1500, hit: 620, reaction: 'star', shake: 0.12,
    effects({ effects, side, from, to }, hit) {
      effects.play('aura', side, { x: from.x, z: from.z, size: 0.5, delay: 0, duration: hit });
      effects.play('flash', side, { x: to.x, y: 0.5, z: to.z, size: 0.6, delay: hit, duration: 600 });
      effects.play('sparks', side, { x: to.x, y: 0.2, z: to.z, size: 0.45, delay: hit, duration: 800 });
    },
    move(f, ms, hit) {
      along(f, easeInOut(span(ms, hit * 0.45, hit + 250)));
      f.mover.root.rotation.y = -0.7 * Math.sin(Math.PI * span(ms, hit - 140, hit + 220));
    },
  },
  // Sĩ: vụt qua, đứng im, một nhịp sau quân kia mới đổ
  2: {
    text: 'XOẸT!', total: 1550, hit: 430, lag: 330, shake: 0.06,
    effects({ effects, side, to }, hit, heading) {
      effects.play('slash', side, { x: to.x, y: 0.45, z: to.z, size: 0.55, delay: hit - 120, duration: 520, turnY: heading });
      effects.play('flash', side, { x: to.x, y: 0.5, z: to.z, size: 0.45, delay: hit + 330, duration: 450 });
    },
    move(f, ms, hit) {
      const dash = easeIn(span(ms, hit - 170, hit));
      const back = easeInOut(span(ms, hit + 650, hit + 1000));
      along(f, dash * 1.35 - back * 0.35, 0);
      f.mover.root.rotation.y = Math.PI * 2 * span(ms, hit - 40, hit + 160);
    },
  },
  // Tượng: nhảy lên cao rồi ngồi bẹp
  3: {
    text: 'BẸP!', total: 1600, hit: 820, reaction: 'flat', shake: 0.22,
    effects({ effects, side, to }, hit) {
      effects.play('crack', side, { x: to.x, y: 0.015, z: to.z, size: 0.42, delay: hit, duration: 760 });
      effects.play('wave', side, { x: to.x, y: 0.02, z: to.z, size: 0.34, delay: hit, duration: 620 });
      effects.play('debris', side, { x: to.x, z: to.z, size: 0.45, delay: hit, duration: 760 });
    },
    move(f, ms, hit) {
      const up = span(ms, 160, hit * 0.62);
      const down = easeIn(span(ms, hit * 0.74, hit));
      along(f, easeInOut(span(ms, 160, hit * 0.74)), 2.6 * easeOut(up) * (1 - down));
      const land = span(ms, hit, hit + 420);
      if (ms < 160) squash(f.mover, 1 - 0.28 * (ms / 160));
      else if (ms < hit) squash(f.mover, 1.12);
      else squash(f.mover, 1 - 0.42 * (1 - land) * Math.cos(land * 9));
    },
  },
  // Mã: nhảy theo hình chữ L, xoay người đá hậu
  4: {
    text: 'BỐP!', total: 1350, hit: 640, shake: 0.12,
    effects({ effects, side, to }, hit) {
      effects.play('flash', side, { x: to.x, y: 0.5, z: to.z, size: 0.62, delay: hit, duration: 560 });
      effects.play('shock', side, { x: to.x, y: 0.1, z: to.z, size: 0.36, delay: hit, duration: 520 });
    },
    move(f, ms, hit) {
      // Đi thẳng tới chân Mã trước, rồi mới rẽ chéo
      const { from, to, mover } = f;
      const long = Math.abs(to.x - from.x) > Math.abs(to.z - from.z);
      const corner = new Vector3(long ? (from.x + to.x) / 2 : from.x, 0, long ? from.z : (from.z + to.z) / 2);
      const first = span(ms, 90, hit * 0.5);
      const second = span(ms, hit * 0.5, hit);
      mover.root.position.lerpVectors(first < 1 ? from : corner, first < 1 ? corner : to, easeInOut(first < 1 ? first : second));
      mover.root.position.y = 0.55 * Math.sin(Math.PI * first) + 0.95 * Math.sin(Math.PI * second);
      mover.root.rotation.y = Math.PI * 2 * easeInOut(span(ms, hit * 0.5, hit + 180));
      mover.root.rotation.x = 0.35 * Math.sin(Math.PI * span(ms, hit - 120, hit + 160));
    },
  },
  // Xe: rồ máy, phóng tới, phanh cháy khói
  5: {
    text: 'RẦM!', total: 1450, hit: 640, shake: 0.2,
    effects({ effects, side, from, to }, hit) {
      effects.play('smoke', side, { x: from.x, z: from.z, size: 0.4, delay: 80, duration: 1200 });
      effects.play('flash', side, { x: to.x, y: 0.45, z: to.z, size: 0.65, delay: hit, duration: 520 });
      effects.play('debris', side, { x: to.x, z: to.z, size: 0.5, delay: hit, duration: 780 });
    },
    move(f, ms, hit) {
      const rev = 1 - span(ms, hit - 230, hit - 200);
      const away = f.from.clone().sub(f.to).normalize();
      along(f, easeIn(span(ms, hit - 230, hit)));
      f.mover.root.position.addScaledVector(away, 0.2 * easeOut(span(ms, 0, 300)) * rev);
      f.mover.root.position.x += Math.sin(ms * 0.11) * 0.03 * rev;
      f.mover.root.rotation.z = Math.sin(ms * 0.09) * 0.05 * rev;
      f.mover.root.rotation.y = 0.9 * Math.sin(Math.PI * span(ms, hit, hit + 420));
    },
  },
  // Pháo: đứng xa bắn đạn vồng cầu, tự giật mình, rồi mới nhảy tới
  6: {
    text: 'BÙM!', total: 1750, hit: 700, shake: 0.26,
    effects({ effects, side, from, to }, hit, heading) {
      effects.play('sparks', side, { x: from.x, y: 0.55, z: from.z, size: 0.35, delay: 200, duration: 500, turnY: heading });
      effects.throwBall(from, to, 220, hit - 220); // vồng qua đầu quân làm ngòi
      effects.play('blast', side, { x: to.x, z: to.z, size: 0.42, delay: hit, duration: 950 });
      effects.play('shock', side, { x: to.x, y: 0.1, z: to.z, size: 0.42, delay: hit, duration: 560 });
    },
    move(f, ms, hit) {
      const jump = span(ms, hit + 480, hit + 960);
      along(f, easeInOut(jump), 1.1 * Math.sin(Math.PI * jump));
      const kick = span(ms, 200, 460);
      if (kick > 0 && kick < 1) squash(f.mover, 1 - 0.3 * Math.sin(Math.PI * kick));
      f.mover.root.position.y += 0.22 * Math.sin(Math.PI * kick);
    },
  },
  // Tốt: nhắm mắt chạy tới đâm bừa
  7: {
    text: 'HÂY!', total: 1200, hit: 520, shake: 0.08,
    effects({ effects, side, to }, hit) {
      effects.play('sparks', side, { x: to.x, y: 0.3, z: to.z, size: 0.4, delay: hit, duration: 620 });
      effects.play('flash', side, { x: to.x, y: 0.45, z: to.z, size: 0.42, delay: hit, duration: 460 });
    },
    move(f, ms, hit) {
      const run = span(ms, 160, hit);
      const wind = Math.sin(Math.PI * span(ms, 0, 200));
      along(f, run * run - 0.18 * wind, 0.14 * Math.abs(Math.sin(run * Math.PI * 3)));
      f.mover.root.rotation.z = 0.25 * Math.sin(run * Math.PI * 6) * (1 - run);
      f.mover.root.rotation.x = -0.25 * wind + 0.3 * Math.sin(Math.PI * span(ms, hit - 60, hit + 200));
    },
  },
};

/** Đứng hình một nhịp ngay lúc trúng đòn cho cú đánh có lực. */
const HOLD_MS = 90;
function holdAt(ms: number, hit: number, total: number): number {
  if (ms <= hit) return ms;
  return hit + (Math.max(0, ms - hit - HOLD_MS) * (total - hit)) / (total - hit - HOLD_MS);
}

const RANDOM_REACTIONS: Reaction[] = ['star', 'flat', 'dizzy', 'runaway'];
let lastReaction: Reaction | null = null;

function pickReaction(): Reaction {
  const choices = RANDOM_REACTIONS.filter((r) => r !== lastReaction);
  return choices[Math.floor(Math.random() * choices.length)]!;
}

/** Tư thế quân thua, `t` 0 đến 1 tính từ lúc trúng đòn. */
function react(reaction: Reaction, { victim, from, to }: Fight, t: number): void {
  const { root } = victim;
  const push = to.clone().sub(from).setY(0).normalize();
  root.position.copy(to);
  if (reaction === 'star') {
    // Bay vút lên thành ngôi sao
    root.position.addScaledVector(push, 5 * t).setY(0.3 + 9 * easeOut(t));
    root.rotation.set(t * 14, 0, t * 11);
    root.scale.setScalar(Math.max(0.001, 1 - t ** 1.6));
  } else if (reaction === 'flat') {
    // Bẹp như tờ giấy rồi bay theo gió
    const drift = easeInOut(span(t, 0.4, 1));
    root.scale.set(1.35, 0.05, 1.35).multiplyScalar(Math.max(0.001, 1 - 0.9 * span(t, 0.75, 1)));
    root.position.x += (to.x > 0 ? 4 : -4) * drift;
    root.position.y = 0.02 + 1.8 * drift;
    // Chỉ chao nhẹ, để lúc nào cũng thấy mặt trên bẹp dí
    root.rotation.set(0.2 + Math.sin(drift * 9) * 0.2, drift * 3, Math.cos(drift * 8) * 0.2 * drift);
  } else if (reaction === 'dizzy') {
    // Choáng, lăn khỏi bàn
    const roll = easeIn(span(t, 0.15, 1));
    root.position.x += (to.x > 0 ? 6.5 : -6.5) * roll;
    root.position.y = 0.42 * span(t, 0, 0.2) - 3 * span(t, 0.82, 1);
    root.rotation.set(0, 0, (to.x > 0 ? -1 : 1) * (1.4 * span(t, 0, 0.2) + roll * 13));
    root.scale.setScalar(Math.max(0.001, 1 - 0.7 * span(t, 0.85, 1)));
  } else {
    // Vừa nhảy cẫng vừa chạy mất
    root.position.x += (to.x > 0 ? 6.5 : -6.5) * easeIn(t);
    root.position.y = 0.4 * Math.abs(Math.sin(t * Math.PI * 5)) + 0.25 * (1 - t);
    root.rotation.z = Math.sin(t * 34) * 0.3;
    root.scale.setScalar(Math.max(0.001, 1 - span(t, 0.8, 1)));
  }
}

/**
 * Diễn cảnh ăn quân. `done` luôn được gọi, kể cả khi người chơi bỏ qua giữa chừng. `lead`: chờ chừng này ms
 * (đang chiếu khung cận cảnh) rồi mới ra đòn. `limit`: đòn dài hơn chừng này ms thì diễn nhanh lên cho vừa.
 * Trả về thời điểm trúng đòn và lúc hết cảnh, tính cả `lead`.
 */
export function playAttack(type: PieceType, fight: Fight, done: () => void, limit: number, lead = 0): { hit: number; total: number } {
  const attack = ATTACKS[type];
  const rate = Math.min(1, limit / attack.total);
  const { total, hit, text } = attack;
  const { mover, victim, to, from, timeline } = fight;
  const fallAt = hit + (attack.lag ?? 0);
  const reaction = attack.reaction ?? pickReaction();
  lastReaction = reaction;

  mover.setFace('fierce');
  victim.setFace('panic');
  const later: Effects = {
    play: (name, side, options) => fight.effects.play(name, side, { ...options, delay: options.delay * rate + lead, duration: options.duration * Math.max(0.6, rate) }),
    throwBall: (start, end, delay, duration) => fight.effects.throwBall(start, end, delay * rate + lead, duration * rate),
  };
  attack.effects({ ...fight, effects: later }, hit, Math.atan2(to.x - from.x, to.z - from.z));
  const struckAt = lead + fallAt * rate;
  const end = lead + total * rate;
  fight.shout(text, to, struckAt, Math.min(800, end - struckAt));
  fight.shake(attack.shake, struckAt, 320 * rate);
  fight.sound(`hit${type}`, lead + hit * rate);

  let struck = false;
  timeline.add(
    end,
    (t) => {
      const ms = holdAt((t * end - lead) / rate, hit, total);
      if (ms < 0) return;
      attack.move(fight, ms, hit, total);
      if (ms < fallAt) {
        // Run lẩy bẩy chờ đòn
        victim.root.position.copy(to).x += Math.sin(ms * 0.08) * 0.025;
        return;
      }
      if (!struck) {
        struck = true;
        victim.setFace('dizzy');
        mover.setFace('smug');
      }
      react(reaction, fight, clamp((ms - fallAt) / (total - fallAt)));
    },
    done,
  );
  return { hit: struckAt, total: end };
}
