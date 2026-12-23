import {
  ADVISOR, CANNON, ELEPHANT, HORSE, PAWN, RED, ROOK, SQUARES,
  colOf, makePiece, onHomeSide, rowOf, square,
  type PieceType, type Side,
} from './types';

/*
 * Bảng điểm vị trí lấy từ Wukong Xiangqi (MIT, (c) 2021 Maksym Korzh),
 * https://github.com/maksimKorzh/wukong-xiangqi, xem THIRD_PARTY.md.
 * Nhìn từ phía Đỏ: hàng đầu là hàng 0, sân Đen.
 */
// prettier-ignore
const PAWN_TABLE = [
  0, 3, 6, 9, 12, 9, 6, 3, 0,
  18, 36, 56, 80, 120, 80, 56, 36, 18,
  14, 26, 42, 60, 80, 60, 42, 26, 14,
  10, 20, 30, 34, 40, 34, 30, 20, 10,
  6, 12, 18, 18, 20, 18, 18, 12, 6,
  2, 0, 8, 0, 8, 0, 8, 0, 2,
  0, 0, -2, 0, 4, 0, -2, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0,
];
// prettier-ignore
const HORSE_TABLE = [
  4, 8, 16, 12, 4, 12, 16, 8, 4,
  4, 10, 28, 16, 8, 16, 28, 10, 4,
  12, 14, 16, 20, 18, 20, 16, 14, 12,
  8, 24, 18, 24, 20, 24, 18, 24, 8,
  6, 16, 14, 18, 16, 18, 14, 16, 6,
  4, 12, 16, 14, 12, 14, 16, 12, 4,
  2, 6, 8, 6, 10, 6, 8, 6, 2,
  4, 2, 8, 8, 4, 8, 8, 2, 4,
  0, 2, 4, 4, -2, 4, 4, 2, 0,
  0, -4, 0, 0, 0, 0, 0, -4, 0,
];
// prettier-ignore
const CANNON_TABLE = [
  6, 4, 0, -10, -12, -10, 0, 4, 6,
  2, 2, 0, -4, -14, -4, 0, 2, 2,
  2, 2, 0, -10, -8, -10, 0, 2, 2,
  0, 0, -2, 4, 10, 4, -2, 0, 0,
  0, 0, 0, 2, 8, 2, 0, 0, 0,
  -2, 0, 4, 2, 6, 2, 4, 0, -2,
  0, 0, 0, 2, 4, 2, 0, 0, 0,
  4, 0, 8, 6, 10, 6, 8, 0, 4,
  0, 2, 4, 6, 6, 6, 4, 2, 0,
  0, 0, 2, 6, 6, 6, 2, 0, 0,
];
// prettier-ignore
const ROOK_TABLE = [
  14, 14, 12, 18, 16, 18, 12, 14, 14,
  16, 20, 18, 24, 26, 24, 18, 20, 16,
  12, 12, 12, 18, 18, 18, 12, 12, 12,
  12, 18, 16, 22, 22, 22, 16, 18, 12,
  12, 14, 12, 18, 18, 18, 12, 14, 12,
  12, 16, 14, 20, 20, 20, 14, 16, 12,
  6, 10, 8, 14, 14, 14, 8, 10, 6,
  4, 8, 6, 14, 12, 14, 6, 8, 4,
  8, 4, 8, 16, 8, 16, 8, 4, 8,
  -2, 10, 6, 14, 12, 14, 6, 10, -2,
];

/** Thang điểm của Wukong nhỏ hơn điểm quân trong PLAN.md (Xe 600 so với 900). */
const TABLE_SCALE = 1.5;

function valueFor(type: PieceType, sq: number): number {
  switch (type) {
    case ROOK:
      return 900 + ROOK_TABLE[sq]! * TABLE_SCALE;
    case CANNON:
      return 450 + CANNON_TABLE[sq]! * TABLE_SCALE;
    case HORSE:
      return 400 + HORSE_TABLE[sq]! * TABLE_SCALE;
    case ADVISOR:
    case ELEPHANT:
      return 200;
    case PAWN: {
      // Tốt qua sông đáng giá gấp đôi, trừ khi đã xuống hàng cuối và hết đường tiến
      const base = onHomeSide(rowOf(sq), RED) || rowOf(sq) === 0 ? 100 : 200;
      return base + PAWN_TABLE[sq]! * 0.5;
    }
    default:
      return 0;
  }
}

/** Điểm của quân tại một ô, chỉ số [quân * 90 + ô]. Đỏ dương, Đen âm. */
export const PIECE_SQUARE = new Int16Array(16 * SQUARES);
for (const side of [0, 1] as Side[]) {
  for (let type = 1; type <= 7; type++) {
    for (let sq = 0; sq < SQUARES; sq++) {
      const fromRedView = side === RED ? sq : square(colOf(sq), 9 - rowOf(sq));
      const value = Math.round(valueFor(type as PieceType, fromRedView));
      PIECE_SQUARE[makePiece(side, type as PieceType) * SQUARES + sq] = side === RED ? value : -value;
    }
  }
}
