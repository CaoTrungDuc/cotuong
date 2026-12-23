import { describe, expect, it } from 'vitest';
import { Board } from '../../src/engine/board';
import { checkersOf } from '../../src/engine/moves';
import { getStatus, nearRepetition } from '../../src/engine/rules';
import { BLACK, RED, START_FEN, square } from '../../src/engine/types';
import { play } from './helpers';

describe('Kết thúc ván', () => {
  it('thế cờ đầu chưa kết thúc', () => {
    expect(getStatus(Board.fromFen(START_FEN))).toEqual({ over: false, check: false });
  });
  it('bị chiếu nhưng còn nước thì ván tiếp tục', () => {
    expect(getStatus(Board.fromFen('4k4/9/9/9/9/4R4/9/9/9/3K5 b - - 0 1'))).toEqual({ over: false, check: true });
  });
  it('chiếu bí thì thua', () => {
    expect(getStatus(Board.fromFen('R3k4/8R/9/9/9/9/9/9/9/3K5 b - - 0 1'))).toEqual({
      over: true, winner: RED, reason: 'checkmate',
    });
  });
  it('hết nước đi cũng thua, không hoà', () => {
    expect(getStatus(Board.fromFen('3k5/8R/9/9/9/9/9/9/9/4K4 b - - 0 1'))).toEqual({
      over: true, winner: RED, reason: 'stalemate',
    });
  });
  it('120 nước đơn không ăn quân thì hoà', () => {
    const board = Board.fromFen('3k5/9/9/9/9/9/9/9/9/R3K4 w - - 118 80');
    play(board, 0, 9, 0, 8);
    expect(getStatus(board).over).toBe(false);
    play(board, 3, 0, 3, 1);
    expect(getStatus(board)).toEqual({ over: true, winner: null, reason: 'noCapture' });
  });
  it('chiếu bí ở đúng nước thứ 120 vẫn tính là thắng', () => {
    const board = Board.fromFen('4k4/8R/9/9/9/9/9/9/R8/3K5 w - - 119 80');
    play(board, 0, 8, 0, 0);
    expect(getStatus(board)).toMatchObject({ winner: RED, reason: 'checkmate' });
  });
  it('ăn quân thì đếm lại từ đầu', () => {
    const board = Board.fromFen('3k5/9/9/9/9/9/9/9/p8/R3K4 w - - 119 80');
    play(board, 0, 9, 0, 8);
    expect(board.halfmoveClock).toBe(0);
    expect(getStatus(board).over).toBe(false);
  });
});

describe('Lặp nước', () => {
  it('lặp 3 lần không chiếu thì hoà, lần thứ 2 thì chưa', () => {
    const board = Board.fromFen(START_FEN);
    const cycle = () => {
      play(board, 0, 9, 0, 8);
      play(board, 0, 0, 0, 1);
      play(board, 0, 8, 0, 9);
      play(board, 0, 1, 0, 0);
    };
    cycle();
    expect(getStatus(board).over).toBe(false);
    cycle();
    const fen = board.toFen();
    expect(getStatus(board)).toEqual({ over: true, winner: null, reason: 'repetition' });
    expect(board.toFen()).toBe(fen);
    board.undoMove();
    expect(getStatus(board).over).toBe(false);
  });

  it('Đỏ chiếu liên tục thì Đỏ thua', () => {
    const board = Board.fromFen('4k4/9/9/9/9/R8/9/9/9/3K5 w - - 0 1');
    play(board, 0, 5, 4, 5);
    for (let i = 0; i < 2; i++) {
      expect(getStatus(board)).toEqual({ over: false, check: true });
      play(board, 4, 0, 5, 0);
      play(board, 4, 5, 5, 5);
      play(board, 5, 0, 4, 0);
      play(board, 5, 5, 4, 5);
    }
    expect(getStatus(board)).toEqual({ over: true, winner: BLACK, reason: 'perpetualCheck' });
  });

  it('Đen chiếu liên tục thì Đen thua', () => {
    const board = Board.fromFen('3k5/9/9/9/r8/9/9/9/9/4K4 b - - 0 1');
    play(board, 0, 4, 4, 4);
    for (let i = 0; i < 2; i++) {
      play(board, 4, 9, 5, 9);
      play(board, 4, 4, 5, 4);
      play(board, 5, 9, 4, 9);
      play(board, 5, 4, 4, 4);
    }
    expect(getStatus(board)).toEqual({ over: true, winner: RED, reason: 'perpetualCheck' });
  });

  it('trong chuỗi lặp có một nước không chiếu thì hoà', () => {
    const board = Board.fromFen('4k4/9/9/9/9/R8/9/9/9/3K5 w - - 0 1');
    play(board, 0, 5, 4, 5);
    for (let i = 0; i < 2; i++) {
      play(board, 4, 0, 5, 0);
      play(board, 4, 5, 3, 5); // không chiếu
      play(board, 5, 0, 4, 0);
      play(board, 3, 5, 4, 5);
    }
    expect(getStatus(board)).toEqual({ over: true, winner: null, reason: 'repetition' });
  });
});

describe('Nhắc người chơi', () => {
  it('chỉ đúng các quân đang chiếu, kể cả chiếu đôi', () => {
    const one = Board.fromFen('4k4/9/9/9/9/4R4/9/9/9/3K5 b - - 0 1');
    expect(checkersOf(one, BLACK)).toEqual([square(4, 5)]);
    expect(checkersOf(one, RED)).toEqual([]);
    const both = Board.fromFen('4k4/9/3N5/9/4R4/9/9/9/9/3K5 b - - 0 1');
    const fen = both.toFen();
    expect(checkersOf(both, BLACK).sort()).toEqual([square(3, 2), square(4, 4)].sort());
    expect(both.toFen()).toBe(fen);
  });

  it('lặp 2 lần thì báo sắp hoà, hoặc bên chiếu dai sắp thua', () => {
    const quiet = Board.fromFen(START_FEN);
    expect(nearRepetition(quiet)).toBeNull();
    for (const [a, b, c, d] of [[0, 9, 0, 8], [0, 0, 0, 1], [0, 8, 0, 9], [0, 1, 0, 0]] as const) play(quiet, a, b, c, d);
    expect(nearRepetition(quiet)).toBe('draw');

    const chase = Board.fromFen('4k4/9/9/9/9/R8/9/9/9/3K5 w - - 0 1');
    play(chase, 0, 5, 4, 5);
    for (const [a, b, c, d] of [[4, 0, 5, 0], [4, 5, 5, 5], [5, 0, 4, 0], [5, 5, 4, 5]] as const) play(chase, a, b, c, d);
    expect(nearRepetition(chase)).toBe(RED);
  });
});
