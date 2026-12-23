import { Ray, Vector3 } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { Board } from '../../src/engine/board';
import { generateLegalMoves } from '../../src/engine/moves';
import { EMPTY, START_FEN, moveFrom, moveTo, square, type Square } from '../../src/engine/types';
import { setFlipped, squareX, squareZ } from '../../src/view/layout';
import { pickSquare } from '../../src/view/picking';

const eye = new Vector3(0, 14, 10.5); // gần góc chơi trên điện thoại
/** Tia từ mắt qua một điểm ở độ cao `y` trên ô `sq`. */
const at = (sq: Square, y: number, dx = 0) => new Ray(eye, new Vector3(squareX(sq) + dx, y, squareZ(sq)).sub(eye).normalize());
const targetsOf = (board: Board, from: Square) =>
  generateLegalMoves(board).filter((m) => moveFrom(m) === from && board.squares[moveTo(m)] === EMPTY).map(moveTo);

afterEach(() => setFlipped(false));

describe('Chọn ô từ điểm chạm', () => {
  it.each([false, true])('chạm thân tượng nào ra đúng quân đó (xoay bàn: %s)', (flipped) => {
    setFlipped(flipped);
    const { squares } = Board.fromFen(START_FEN);
    squares.forEach((piece, sq) => {
      if (piece === EMPTY) return;
      for (const y of [0.1, 0.4, 0.65]) expect(pickSquare(at(sq, y), squares, [], false)).toBe(sq);
    });
  });

  it('chạm thân quân địch đang ăn được không ra ô trống phía sau', () => {
    const board = Board.fromFen('3k5/9/9/9/r8/9/9/9/R8/4K4 w - - 0 1');
    const from = square(0, 8);
    expect(pickSquare(at(square(0, 4), 0.7), board.squares, targetsOf(board, from), false)).toBe(square(0, 4));
  });

  it('chạm đầu Tướng mình thì chọn Tướng, không đi vào ô sau lưng', () => {
    const board = Board.fromFen('3k5/9/9/9/9/9/4P4/9/R8/4K4 w - - 0 1');
    expect(pickSquare(at(square(4, 9), 1), board.squares, targetsOf(board, square(0, 8)), false)).toBe(square(4, 9));
  });

  it('viên ngọc ló ra cạnh quân đứng trước vẫn chạm được', () => {
    const board = Board.fromFen('3k5/9/9/9/9/9/4P4/9/R8/4K4 w - - 0 1');
    expect(pickSquare(at(square(4, 8), 0.09, 0.28), board.squares, targetsOf(board, square(0, 8)), false)).toBe(square(4, 8));
  });

  it('nhìn từ trên thì tính theo mặt bàn', () => {
    const { squares } = Board.fromFen(START_FEN);
    const down = new Ray(new Vector3(squareX(40) + 0.3, 15, squareZ(40) - 0.3), new Vector3(0, -1, 0));
    expect(pickSquare(down, squares, [], true)).toBe(40);
  });
});
