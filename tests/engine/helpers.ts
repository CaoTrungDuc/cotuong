import { Board } from '../../src/engine/board';
import { generateLegalMoves } from '../../src/engine/moves';
import { moveFrom, moveTo, square, type Move } from '../../src/engine/types';

/** Các điểm đến hợp lệ của quân ở (cột, hàng), dạng "cột,hàng" đã sắp xếp. */
export function targets(board: Board, col: number, row: number): string[] {
  const from = square(col, row);
  return generateLegalMoves(board)
    .filter((m) => moveFrom(m) === from)
    .map((m) => `${moveTo(m) % 9},${Math.floor(moveTo(m) / 9)}`)
    .sort();
}

export function perft(board: Board, depth: number): number {
  const moves = generateLegalMoves(board);
  if (depth === 1) return moves.length;
  let nodes = 0;
  for (const m of moves) {
    board.makeMove(m);
    nodes += perft(board, depth - 1);
    board.undoMove();
  }
  return nodes;
}

/** Đi một nước theo toạ độ, báo lỗi nếu nước đó không hợp lệ. */
export function play(board: Board, c1: number, r1: number, c2: number, r2: number): Move {
  const from = square(c1, r1);
  const to = square(c2, r2);
  const move = generateLegalMoves(board).find((m) => moveFrom(m) === from && moveTo(m) === to);
  if (move === undefined) throw new Error(`Nước sai luật: ${c1},${r1} -> ${c2},${r2}`);
  board.makeMove(move);
  return move;
}
