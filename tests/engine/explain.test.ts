import { describe, expect, it } from 'vitest';
import { Board } from '../../src/engine/board';
import { explainIllegal, explainStuck } from '../../src/engine/explain';
import { generateLegalMoves } from '../../src/engine/moves';
import { EMPTY, SQUARES, START_FEN, makeMoveCode, pieceSide, square } from '../../src/engine/types';

const why = (placement: string, c1: number, r1: number, c2: number, r2: number) =>
  explainIllegal(Board.fromFen(`${placement} - - 0 1`), square(c1, r1), square(c2, r2));

describe('Lý do nước sai', () => {
  it.each([
    ['nước đúng', '3k5/9/9/9/9/4N4/9/9/9/4K4 w', [4, 5, 5, 3], null],
    ['cản chân Mã', '3k5/9/9/9/4p4/4N4/9/9/9/4K4 w', [4, 5, 5, 3], 'horseBlocked'],
    ['Mã đi sai hình', '3k5/9/9/9/9/4N4/9/9/9/4K4 w', [4, 5, 4, 3], 'shape'],
    ['chặn Tượng', '3k5/9/9/9/9/2B6/3p5/9/9/4K4 w', [2, 5, 4, 7], 'elephantBlocked'],
    ['Tượng qua sông', '3k5/9/9/9/9/2B6/9/9/9/4K4 w', [2, 5, 4, 3], 'elephantRiver'],
    ['Sĩ ra khỏi cung', '3k5/9/9/9/9/9/9/3A5/9/4K4 w', [3, 7, 2, 8], 'outsidePalace'],
    ['Pháo thiếu ngòi', '3k5/9/9/4p4/9/4C4/9/9/9/4K4 w', [4, 5, 4, 3], 'cannonNoScreen'],
    ['Pháo thừa ngòi', '3k5/4r4/4p4/4p4/9/4C4/9/9/9/4K4 w', [4, 5, 4, 1], 'cannonManyScreens'],
    ['Xe bị chặn đường', '3k5/9/9/4p4/9/4R4/9/9/9/4K4 w', [4, 5, 4, 2], 'pathBlocked'],
    ['Tốt lùi', '3k5/9/9/9/2P6/9/9/9/9/4K4 w', [2, 4, 2, 5], 'pawnBackward'],
    ['Tốt đi ngang khi chưa qua sông', '3k5/9/9/9/9/2P6/9/9/9/4K4 w', [2, 5, 3, 5], 'pawnSideways'],
    ['hai Tướng đối mặt', '4k4/9/9/9/9/4C4/9/9/9/4K4 w', [4, 5, 0, 5], 'kingsFacing'],
    ['để hở Tướng', '3kr4/9/9/9/9/4N4/9/9/9/4K4 w', [4, 5, 5, 3], 'exposesKing'],
    ['chưa đỡ chiếu', '3kr4/9/9/9/9/R8/9/9/9/4K4 w', [0, 5, 1, 5], 'stillInCheck'],
  ] as const)('%s', (_n, fen, [a, b, c, d], reason) => {
    expect(why(fen, a, b, c, d)).toBe(reason);
  });

  it('khớp với bộ sinh nước ở mọi cặp ô: null khi và chỉ khi nước hợp lệ', () => {
    const board = Board.fromFen(START_FEN);
    for (let ply = 0; ply < 80; ply++) {
      const legal = generateLegalMoves(board);
      const set = new Set(legal);
      for (let from = 0; from < SQUARES; from++) {
        const piece = board.squares[from]!;
        if (piece === EMPTY || pieceSide(piece) !== board.side) continue;
        for (let to = 0; to < SQUARES; to++) {
          if (from === to) continue;
          expect(explainIllegal(board, from, to) === null).toBe(set.has(makeMoveCode(from, to)));
        }
      }
      board.makeMove(legal[(ply * 31) % legal.length]!);
    }
  });

  it('quân bị ghim, quân kẹt và quân đi được', () => {
    const pinned = Board.fromFen('3kr4/9/9/9/9/4N4/9/9/9/4K4 w - - 0 1');
    expect(explainStuck(pinned, square(4, 5))).toBe('exposesKing');
    expect(explainStuck(pinned, square(4, 9))).toBe(null);
    const boxed = Board.fromFen('3k5/9/9/9/9/9/9/9/P8/RN2K4 w - - 0 1');
    expect(explainStuck(boxed, square(0, 9))).toBe('noMoves');
  });
});
