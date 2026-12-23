import type { Ray } from 'three';
import { SQUARES, EMPTY, pieceType, type Square } from '../engine/types';
import { nearestSquare, squareX, squareZ } from './layout';
import { DISC_HEIGHT } from './pieces/statue';

/** Chiều cao tượng theo loại quân, đã nhân cỡ hiển thị. */
const HEIGHTS = [0, 1.2, 1.15, 0.95, 0.95, 1.05, 0.75, 1.1];
/** Lõi tượng: trúng vào đây thì chắc chắn người chơi nhắm quân này. Vành ngoài thì còn tuỳ có ô đi được ngay đó không. */
const CORE = 0.2;
/** Phần đầu thon hơn thân, để ô đi được ngay sau đầu tượng vẫn chạm được ở hai bên. */
const HEAD = 0.13;
const NECK = 0.7;
const REACH = 0.42;
/** Chạm cách tâm viên ngọc trong khoảng này là nhắm viên ngọc. */
const BEAD = 0.32;

/** Khoảng cách dọc tia tới hình trụ đứng ở (x, z), hoặc null nếu trượt. */
function hitColumn({ origin: o, direction: d }: Ray, x: number, z: number, radius: number, height: number): number | null {
  const a = d.x * d.x + d.z * d.z;
  const b = (o.x - x) * d.x + (o.z - z) * d.z;
  const c = (o.x - x) ** 2 + (o.z - z) ** 2 - radius * radius;
  const disc = b * b - a * c;
  if (disc < 0 || a === 0) return null;
  const root = Math.sqrt(disc);
  const top = (height - o.y) / d.y;
  const bottom = -o.y / d.y;
  const enter = Math.max((-b - root) / a, Math.min(top, bottom));
  const leave = Math.min((-b + root) / a, Math.max(top, bottom));
  return enter <= leave ? enter : null;
}

/**
 * Ô mà người chơi nhắm tới. Tượng cao che mất ô phía sau, nên phải xét chạm vào thân tượng trước rồi mới tới mặt bàn.
 * `targets`: các ô trống đang có viên ngọc. `flat`: đang nhìn từ trên, quân chỉ là mặt đế.
 */
export function pickSquare(ray: Ray, squares: Uint8Array, targets: readonly Square[], flat: boolean): Square | null {
  const { origin, direction } = ray;
  const reach = (DISC_HEIGHT / 2 - origin.y) / direction.y;
  const x = origin.x + direction.x * reach;
  const z = origin.z + direction.z * reach;
  const onBoard = reach > 0 ? nearestSquare(x, z) : null;
  if (flat) return onBoard;

  const nearest = (radius: number, tall = 1): Square | null => {
    let best: Square | null = null;
    let closest = Infinity;
    for (let sq = 0; sq < SQUARES; sq++) {
      const piece = squares[sq]!;
      if (piece === EMPTY) continue;
      const at = hitColumn(ray, squareX(sq), squareZ(sq), radius, HEIGHTS[pieceType(piece)]! * tall);
      if (at !== null && at > 0 && at < closest) {
        closest = at;
        best = sq;
      }
    }
    return best;
  };
  const core = nearest(HEAD) ?? nearest(CORE, NECK);
  if (core !== null) return core;
  if (onBoard !== null && targets.includes(onBoard) && Math.hypot(x - squareX(onBoard), z - squareZ(onBoard)) < BEAD) return onBoard;
  return nearest(REACH) ?? onBoard;
}
