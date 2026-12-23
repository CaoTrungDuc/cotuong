import type { Board } from './board';
import {
  ADVISOR, COLS, ELEPHANT, HORSE, PAWN, RED, SQUARES,
  colOf, moveFrom, moveTo, pieceType, rowOf,
  type Move, type PieceType, type Side,
} from './types';

export const PIECE_NAMES: Record<PieceType, string> = {
  1: 'Tướng', 2: 'Sĩ', 3: 'Tượng', 4: 'Mã', 5: 'Xe', 6: 'Pháo', 7: 'Tốt',
};

/** Cột 1 đến 9, đếm từ tay phải của mỗi bên. */
const fileOf = (col: number, side: Side) => (side === RED ? COLS - col : col + 1);

/** Ký hiệu Việt của một nước, gọi trước khi đi nước đó. Ví dụ "Pháo 2 bình 5". */
export function formatMove(board: Board, move: Move): string {
  const from = moveFrom(move);
  const to = moveTo(move);
  const { side } = board;
  const type = pieceType(board.squares[from]!);
  const advance = (rowOf(from) - rowOf(to)) * (side === RED ? 1 : -1);
  const toFile = fileOf(colOf(to), side);
  const who = `${PIECE_NAMES[type]} ${locate(board, from)}`;

  if (advance === 0) return `${who} bình ${toFile}`;
  const diagonal = type === HORSE || type === ELEPHANT || type === ADVISOR;
  return `${who} ${advance > 0 ? 'tấn' : 'thoái'} ${diagonal ? toFile : Math.abs(advance)}`;
}

/** Số cột, hoặc "trước/giữa/sau" khi có nhiều quân cùng loại trên một cột. */
function locate(board: Board, from: number): string {
  const piece = board.squares[from]!;
  const { side } = board;
  const columns: number[][] = Array.from({ length: COLS }, () => []);
  for (let sq = 0; sq < SQUARES; sq++) {
    if (board.squares[sq] === piece) columns[colOf(sq)]!.push(sq);
  }
  const file = fileOf(colOf(from), side);
  const same = columns[colOf(from)]!;
  if (same.length === 1) return String(file);

  // Xếp từ quân tiến xa nhất đến quân ở sau cùng.
  if (side !== RED) same.reverse();
  const index = same.indexOf(from);
  const middle = same.length === 3 ? ['giữa'] : ['thứ hai', 'thứ ba', 'thứ tư'];
  const place = index === 0 ? 'trước' : index === same.length - 1 ? 'sau' : middle[index - 1]!;

  const crowded = columns.filter((list) => list.length > 1).length;
  return pieceType(piece) === PAWN && crowded > 1 ? `${place} cột ${file}` : place;
}
