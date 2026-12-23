import { describe, expect, it } from 'vitest';
import { Searcher, type Level } from '../../src/engine/ai';
import { Board } from '../../src/engine/board';
import { generateLegalMoves } from '../../src/engine/moves';
import { getStatus } from '../../src/engine/rules';
import { RED, START_FEN, makeMoveCode, moveFrom, moveTo, square } from '../../src/engine/types';
import { play } from './helpers';

// Thế cờ từ bộ câu đố của Wukong Xiangqi (MIT), lấy từ ván đấu thật. Xem THIRD_PARTY.md.
const MATE_IN_1 = [
  '2Rckab1C/4a4/4R3n/p5p2/9/2N6/2P5P/C5r2/4K4/2B2A3 w - - 0 1',
  '5k3/2N1a4/b2a5/p1P6/2b2Cn2/6C1p/9/4B4/4c4/2BAK4 w - - 0 1',
  '2bakab2/9/1r4n2/4p1p1p/1n7/R6R1/P1P1c1P1P/C1c1B4/2C1N4/2BAKA3 b - - 0 1',
  '3a1ab2/4k2P1/9/5P3/9/9/9/n8/4A4/2p1KA3 b - - 0 1',
  'C2a1ab2/3R5/4k1P2/5N3/9/3r4c/5n3/4BA3/9/2B1K4 w - - 0 1',
  '3ak1b2/4a4/4b4/5R3/9/5p3/P1P5P/B8/4Nr3/1R2KABc1 b - - 0 1',
];
const MATE_IN_2 = [
  '5aC2/3k5/3a1P3/4c4/2b1N1n1p/9/P8/B8/4A4/3A1K3 w - - 0 1',
  '3ak4/4aP3/9/p7p/4R4/4C4/P3c3P/B3B4/4A4/3r1K3 w - - 0 1',
  '2ba1a3/2R1r4/3k5/p1N6/6b2/9/9/4B4/4A4/4KAB2 w - - 0 1',
  '5a3/3ka4/1R2c4/p2r5/4P3p/1Cp6/P8/2N5R/4A4/1rB1KA3 b - - 0 1',
  '2bRka3/9/4b4/9/8p/6B2/8P/2nA3R1/3K5/4r4 b - - 0 1',
];

const isWon = (board: Board) => {
  const status = getStatus(board);
  return status.over && status.winner !== null;
};
const after = <T>(board: Board, move: number, read: () => T): T => {
  board.makeMove(move);
  const value = read();
  board.undoMove();
  return value;
};
const hasMateInOne = (board: Board) => generateLegalMoves(board).some((m) => after(board, m, () => isWon(board)));

describe('Máy đấu', () => {
  describe.each<Level>(['novice', 'player', 'master'])('mức %s', (level) => {
    it.each(MATE_IN_1)('chiếu bí trong 1 nước: %s', (fen) => {
      const board = Board.fromFen(fen);
      board.makeMove(new Searcher().choose(board, level)!);
      expect(isWon(board)).toBe(true);
    });
  });

  it.each(MATE_IN_2)('chiếu bí trong 2 nước, vét cạn mọi cách đỡ: %s', (fen) => {
    const board = Board.fromFen(fen);
    expect(hasMateInOne(board)).toBe(false);
    board.makeMove(new Searcher().choose(board, 'player')!);
    for (const reply of generateLegalMoves(board)) {
      expect(after(board, reply, () => hasMateInOne(board))).toBe(true);
    }
  });

  it('không ăn Tốt có bảo vệ bằng Xe, ăn Xe không bảo vệ', () => {
    const search = (fen: string) => new Searcher().search(Board.fromFen(fen), 4)!.move;
    expect(search('3k5/9/9/r8/9/9/9/9/9/R4K3 w - - 0 1')).toBe(makeMoveCode(square(0, 9), square(0, 3)));
    expect(search('r2k5/9/9/p8/9/9/9/9/9/R4K3 w - - 0 1')).not.toBe(makeMoveCode(square(0, 9), square(0, 3)));
  });

  it('hết giờ giữa chừng vẫn trả bàn cờ về nguyên trạng', () => {
    const board = Board.fromFen(START_FEN);
    play(board, 7, 7, 4, 7);
    const before = [board.toFen(), board.key, board.history.length];
    const start = Date.now();
    const result = new Searcher().search(board, 64, 150)!;
    expect(Date.now() - start).toBeLessThan(400);
    expect([board.toFen(), board.key, board.history.length]).toEqual(before);
    expect(generateLegalMoves(board)).toContain(result.move);
  });

  it('không chiếu dai để rồi bị xử thua', () => {
    // Đỏ hơn quân rất nhiều; lặp chiếu lần nữa là thua, nên phải đi nước khác
    const board = Board.fromFen('4k4/9/9/9/9/R8/9/9/9/3K5 w - - 0 1');
    play(board, 0, 5, 4, 5);
    for (let i = 0; i < 2; i++) {
      play(board, 4, 0, 5, 0);
      play(board, 4, 5, 5, 5);
      play(board, 5, 0, 4, 0);
      if (i === 0) play(board, 5, 5, 4, 5);
    }
    const move = new Searcher().choose(board, 'player')!;
    expect([moveFrom(move), moveTo(move)]).not.toEqual([square(5, 5), square(4, 5)]);
  });

  it('không còn nước đi thì trả về null', () => {
    expect(new Searcher().choose(Board.fromFen('3k5/8R/9/9/9/9/9/9/9/4K4 b - - 0 1'), 'player')).toBeNull();
  });

  it('Tập sự không phải lúc nào cũng đi một nước', () => {
    const searcher = new Searcher();
    const picks = [0, 0.3, 0.6, 0.99].map((r) => searcher.choose(Board.fromFen(START_FEN), 'novice', () => r));
    expect(new Set(picks).size).toBeGreaterThan(1);
  });

  it('nghĩ sâu hơn thắng Tập sự', () => {
    const board = Board.fromFen(START_FEN);
    const strong = new Searcher();
    const weak = new Searcher();
    let seed = 3;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    while (!getStatus(board).over) {
      const move = board.side === RED ? strong.search(board, 4)!.move : weak.choose(board, 'novice', random)!;
      expect(generateLegalMoves(board)).toContain(move);
      board.makeMove(move);
    }
    expect(getStatus(board)).toMatchObject({ winner: RED });
  }, 60_000);
});
