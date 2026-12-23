/** Phe. */
export const RED = 0;
export const BLACK = 1;
export type Side = typeof RED | typeof BLACK;

/** Loại quân. */
export const KING = 1; // Tướng
export const ADVISOR = 2; // Sĩ
export const ELEPHANT = 3; // Tượng
export const HORSE = 4; // Mã
export const ROOK = 5; // Xe
export const CANNON = 6; // Pháo
export const PAWN = 7; // Tốt
export type PieceType = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** Mã quân: loại quân, cộng thêm 8 nếu là Đen. 0 là ô trống. */
export type Piece = number;
export const EMPTY: Piece = 0;

export const COLS = 9;
export const ROWS = 10;
export const SQUARES = COLS * ROWS;

/** Giao điểm: hàng * 9 + cột. Đen ở hàng 0, Đỏ ở hàng 9. */
export type Square = number;

/** Nước đi: điểm đi * 128 + điểm đến. */
export type Move = number;

export const START_FEN = 'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1';

export const makePiece = (side: Side, type: PieceType): Piece => type | (side << 3);
export const pieceType = (piece: Piece): PieceType => (piece & 7) as PieceType;
export const pieceSide = (piece: Piece): Side => (piece >> 3) as Side;
export const opposite = (side: Side): Side => (side ^ 1) as Side;

export const square = (col: number, row: number): Square => row * COLS + col;
export const colOf = (sq: Square): number => sq % COLS;
export const rowOf = (sq: Square): number => Math.floor(sq / COLS);

export const makeMoveCode = (from: Square, to: Square): Move => (from << 7) | to;
export const moveFrom = (move: Move): Square => move >> 7;
export const moveTo = (move: Move): Square => move & 127;

export function inPalace(col: number, row: number, side: Side): boolean {
  return col >= 3 && col <= 5 && (side === RED ? row >= 7 && row <= 9 : row >= 0 && row <= 2);
}

/** Hàng này có nằm bên phần sân của `side` không (chưa qua sông). */
export function onHomeSide(row: number, side: Side): boolean {
  return side === RED ? row >= 5 : row <= 4;
}
