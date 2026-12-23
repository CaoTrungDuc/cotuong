import { COLS, ROWS, colOf, rowOf, square, type Square } from '../engine/types';

/** 1: Đỏ ngồi phía người xem (+z). -1: xoay bàn, Đen ngồi phía người xem. */
let facing = 1;
export const isFlipped = (): boolean => facing === -1;
/** Đổi phía ngồi. Sau đó phải đặt lại quân và các dấu trên bàn. */
export function setFlipped(flipped: boolean): void {
  facing = flipped ? -1 : 1;
}

/** Khoảng cách hai giao điểm là 1 đơn vị. Gốc toạ độ ở giữa sông. */
export const squareX = (sq: Square): number => (colOf(sq) - (COLS - 1) / 2) * facing;
export const squareZ = (sq: Square): number => (rowOf(sq) - (ROWS - 1) / 2) * facing;

/** Mép bàn tính từ tâm. */
export const BOARD_HALF_X = 4.62;
export const BOARD_HALF_Z = 5.12;
/** Bề rộng viền khảm quanh mặt chơi. */
export const BOARD_FRAME = 0.5;

/** Giao điểm gần nhất với một điểm trên mặt bàn, hoặc null nếu ngoài bàn. */
export function nearestSquare(x: number, z: number): Square | null {
  const col = Math.round(x * facing + (COLS - 1) / 2);
  const row = Math.round(z * facing + (ROWS - 1) / 2);
  return col >= 0 && col < COLS && row >= 0 && row < ROWS ? square(col, row) : null;
}
