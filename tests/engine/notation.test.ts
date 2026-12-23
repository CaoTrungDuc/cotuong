import { describe, expect, it } from 'vitest';
import { Board } from '../../src/engine/board';
import { formatMove } from '../../src/engine/notation';
import { makeMoveCode, square, START_FEN } from '../../src/engine/types';

const name = (fen: string, c1: number, r1: number, c2: number, r2: number) =>
  formatMove(Board.fromFen(fen), makeMoveCode(square(c1, r1), square(c2, r2)));
const blackStart = START_FEN.replace(' w ', ' b ');

describe('Ký hiệu nước đi', () => {
  it('đếm cột từ tay phải của mỗi bên', () => {
    expect(name(START_FEN, 7, 7, 4, 7)).toBe('Pháo 2 bình 5');
    expect(name(blackStart, 7, 2, 4, 2)).toBe('Pháo 8 bình 5');
  });
  it('quân đi thẳng ghi số ô, quân đi chéo ghi cột đến', () => {
    expect(name(START_FEN, 8, 9, 8, 8)).toBe('Xe 1 tấn 1');
    expect(name(START_FEN, 2, 6, 2, 5)).toBe('Tốt 7 tấn 1');
    expect(name(START_FEN, 7, 9, 6, 7)).toBe('Mã 2 tấn 3');
    expect(name(blackStart, 1, 0, 2, 2)).toBe('Mã 2 tấn 3');
    expect(name(START_FEN, 2, 9, 4, 7)).toBe('Tượng 7 tấn 5');
    expect(name(START_FEN, 3, 9, 4, 8)).toBe('Sĩ 6 tấn 5');
    expect(name(START_FEN, 4, 9, 4, 8)).toBe('Tướng 5 tấn 1');
  });
  it('lùi là thoái', () => {
    expect(name('3k5/9/9/9/R8/9/9/9/9/4K4 w - - 0 1', 0, 4, 0, 7)).toBe('Xe 9 thoái 3');
  });
  it('hai quân cùng cột dùng trước và sau', () => {
    const fen = '3k5/9/9/R8/9/9/R8/9/9/4K4 w - - 0 1';
    expect(name(fen, 0, 3, 1, 3)).toBe('Xe trước bình 8');
    expect(name(fen, 0, 6, 1, 6)).toBe('Xe sau bình 8');
    const black = '3k5/9/9/r8/9/9/r8/9/9/4K4 b - - 0 1';
    expect(name(black, 0, 6, 1, 6)).toBe('Xe trước bình 2');
  });
  it('ba Tốt cùng cột, và hai cột đều có nhiều Tốt', () => {
    const three = '3k5/P8/P8/P8/9/9/9/9/9/4K4 w - - 0 1';
    expect(name(three, 0, 2, 1, 2)).toBe('Tốt giữa bình 8');
    const twoFiles = '3k5/P1P6/P1P6/9/9/9/9/9/9/4K4 w - - 0 1';
    expect(name(twoFiles, 0, 1, 1, 1)).toBe('Tốt trước cột 9 bình 8');
  });
});
