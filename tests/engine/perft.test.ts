import { describe, expect, it } from 'vitest';
import { Board } from '../../src/engine/board';
import { START_FEN } from '../../src/engine/types';
import { perft } from './helpers';

const CASES: [name: string, fen: string, counts: number[]][] = [
  ['thế cờ đầu', START_FEN, [44, 1920, 79666, 3290240]],
  ['trung cuộc', 'r1ba1a3/4kn3/2n1b4/pNp1p1p1p/4c4/6P2/P1P2R2P/1CcC5/9/2BAKAB2 w - - 0 1', [38, 1128, 43929]],
  ['Đỏ đang bị chiếu', '1cbak4/9/n2a5/2p1p3p/5cp2/2n2N3/6PCP/3AB4/2C6/3A1K1N1 w - - 0 1', [7, 281, 8620]],
  ['tàn cuộc', '5a3/3k5/3aR4/9/5r3/5n3/9/3A1A3/5K3/2BC2B2 w - - 0 1', [25, 424, 9850]],
];

describe.each(CASES)('perft: %s', (_name, fen, counts) => {
  it.each(counts.map((n, i) => [i + 1, n]))('độ sâu %i = %i', (depth, expected) => {
    expect(perft(Board.fromFen(fen), depth)).toBe(expected);
  }, 60_000);
});
