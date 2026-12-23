import { COLS, ROWS, colOf, rowOf, square, type Square } from '../engine/types';

/** Khoảng cách hai giao điểm là 1 đơn vị. Gốc toạ độ ở giữa sông, Đỏ ở phía +z. */
export const squareX = (sq: Square): number => colOf(sq) - (COLS - 1) / 2;
export const squareZ = (sq: Square): number => rowOf(sq) - (ROWS - 1) / 2;

/** Mép bàn tính từ tâm. */
export const BOARD_HALF_X = 4.62;
export const BOARD_HALF_Z = 5.12;
/** Bề rộng viền khảm quanh mặt chơi. */
export const BOARD_FRAME = 0.5;

/** Giao điểm gần nhất với một điểm trên mặt bàn, hoặc null nếu ngoài bàn. */
export function nearestSquare(x: number, z: number): Square | null {
  const col = Math.round(x + (COLS - 1) / 2);
  const row = Math.round(z + (ROWS - 1) / 2);
  return col >= 0 && col < COLS && row >= 0 && row < ROWS ? square(col, row) : null;
}
