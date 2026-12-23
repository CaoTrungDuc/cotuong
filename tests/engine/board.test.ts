import { describe, expect, it } from 'vitest';
import { Board } from '../../src/engine/board';
import { generateLegalMoves } from '../../src/engine/moves';
import { START_FEN } from '../../src/engine/types';

describe('FEN', () => {
  it('đọc rồi ghi lại giống hệt', () => {
    for (const fen of [START_FEN, 'r1ba1a3/4kn3/2n1b4/pNp1p1p1p/4c4/6P2/P1P2R2P/1CcC5/9/2BAKAB2 b - - 7 31']) {
      expect(Board.fromFen(fen).toFen()).toBe(fen);
    }
  });
  it.each([
    ['thiếu hàng', '4k4/9/9/9/9/9/9/9/4K4 w - - 0 1'],
    ['hàng quá dài', '4k4/9/9/9/9/9/9/9/9/4K5 w - - 0 1'],
    ['ký tự lạ', '4k4/9/9/9/4x4/9/9/9/9/4K4 w - - 0 1'],
    ['thiếu Tướng', '9/9/9/9/9/9/9/9/9/4K4 w - - 0 1'],
    ['hai Tướng cùng phe', '3kk4/9/9/9/9/9/9/9/9/4K4 w - - 0 1'],
    ['Tướng ngoài cung', 'k8/9/9/9/9/9/9/9/9/4K4 w - - 0 1'],
    ['sai bên đi', '3k5/9/9/9/9/9/9/9/9/4K4 x - - 0 1'],
    ['sai số đếm', '3k5/9/9/9/9/9/9/9/9/4K4 w - - abc 1'],
  ])('từ chối FEN hỏng: %s', (_n, fen) => {
    expect(() => Board.fromFen(fen)).toThrow();
  });
});

describe('Đi và hoàn nước', () => {
  const snapshot = (b: Board) => ({
    fen: b.toFen(),
    key: b.key,
    squares: [...b.squares],
    kings: [b.kingSquare(0), b.kingSquare(1)],
  });

  it('200 ván ngẫu nhiên: hoàn từng nước trả về đúng thế cũ', () => {
    let seed = 12345;
    const random = (n: number) => {
      seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
      return (seed >>> 8) % n;
    };
    let captures = 0;
    for (let game = 0; game < 200; game++) {
      const board = Board.fromFen(START_FEN);
      const states = [snapshot(board)];
      for (let ply = 0; ply < 120; ply++) {
        const moves = generateLegalMoves(board);
        if (moves.length === 0) break;
        if (board.makeMove(moves[random(moves.length)]!) !== 0) captures++;
        const now = snapshot(board);
        // Khoá cập nhật dần phải bằng khoá tính lại từ đầu
        expect(Board.fromFen(now.fen).key).toBe(now.key);
        states.push(now);
      }
      while (states.length > 1) {
        expect(snapshot(board)).toEqual(states.pop());
        board.undoMove();
      }
      expect(snapshot(board)).toEqual(states[0]);
    }
    expect(captures).toBeGreaterThan(500);
  }, 30_000);

  it('hoàn nước khi chưa đi gì thì báo lỗi', () => {
    expect(() => Board.fromFen(START_FEN).undoMove()).toThrow();
  });
});
