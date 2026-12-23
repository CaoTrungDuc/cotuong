import type { Board } from './board';
import {
  ADVISOR, CANNON, COLS, ELEPHANT, EMPTY, HORSE, KING, PAWN, RED, ROOK, ROWS, SQUARES,
  colOf, inPalace, makeMoveCode, makePiece, moveFrom, moveTo, onHomeSide, opposite, pieceSide, pieceType, rowOf, square,
  type Move, type Side, type Square,
} from './types';

const ORTHOGONAL = [[0, -1], [0, 1], [-1, 0], [1, 0]] as const;
const DIAGONAL = [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const;

interface BlockedStep {
  to: Square;
  /** Ô phải trống thì mới đi được: chân Mã hoặc mắt Tượng. */
  block: Square;
}

const onBoard = (col: number, row: number) => col >= 0 && col < COLS && row >= 0 && row < ROWS;

// Các bảng dưới đây tính sẵn một lần theo từng giao điểm.
function perSquare<T>(build: (col: number, row: number) => T): T[] {
  return Array.from({ length: SQUARES }, (_, sq) => build(colOf(sq), rowOf(sq)));
}
const bothSides = <T>(build: (side: Side) => T): [T, T] => [build(0), build(1)];

/** Bốn tia ngang dọc, mỗi tia liệt kê các ô từ gần đến xa. */
const RAYS: Square[][][] = perSquare((col, row) =>
  ORTHOGONAL.map(([dc, dr]) => {
    const ray: Square[] = [];
    for (let c = col + dc, r = row + dr; onBoard(c, r); c += dc, r += dr) ray.push(square(c, r));
    return ray;
  }),
);

const steps = (col: number, row: number, dirs: readonly (readonly [number, number])[], ok: (c: number, r: number) => boolean) =>
  dirs.map(([dc, dr]) => [col + dc, row + dr] as const).filter(([c, r]) => ok(c, r)).map(([c, r]) => square(c, r));

const KING_STEPS = bothSides((side) => perSquare((c, r) => steps(c, r, ORTHOGONAL, (x, y) => inPalace(x, y, side))));
const ADVISOR_STEPS = bothSides((side) => perSquare((c, r) => steps(c, r, DIAGONAL, (x, y) => inPalace(x, y, side))));

const ELEPHANT_STEPS = bothSides((side) =>
  perSquare((col, row) =>
    DIAGONAL.filter(([dc, dr]) => onBoard(col + 2 * dc, row + 2 * dr) && onHomeSide(row + 2 * dr, side)).map(
      ([dc, dr]): BlockedStep => ({ to: square(col + 2 * dc, row + 2 * dr), block: square(col + dc, row + dr) }),
    ),
  ),
);

const PAWN_STEPS = bothSides((side) => {
  const forward = side === RED ? -1 : 1;
  return perSquare((col, row) => {
    const dirs: [number, number][] = [[0, forward]];
    if (!onHomeSide(row, side)) dirs.push([-1, 0], [1, 0]);
    return steps(col, row, dirs, onBoard);
  });
});

/** Mã đi từ ô này: chân nằm sát ô xuất phát. */
const HORSE_STEPS: BlockedStep[][] = perSquare((col, row) => {
  const result: BlockedStep[] = [];
  for (const [dc, dr] of ORTHOGONAL) {
    for (const turn of [-1, 1]) {
      const c = col + 2 * dc + (dc === 0 ? turn : 0);
      const r = row + 2 * dr + (dr === 0 ? turn : 0);
      if (onBoard(c, r)) result.push({ to: square(c, r), block: square(col + dc, row + dr) });
    }
  }
  return result;
});

/** Mã đánh tới ô này: `to` là ô Mã đứng, chân nằm sát con Mã chứ không sát ô bị đánh. */
const HORSE_ATTACKERS: BlockedStep[][] = perSquare(() => []);
HORSE_STEPS.forEach((list, from) => {
  for (const { to, block } of list) HORSE_ATTACKERS[to]!.push({ to: from, block });
});

/** Các ô mà Tốt của `side` đứng đó thì đánh được tới ô này. */
const PAWN_ATTACKERS = bothSides((side) => {
  const table: Square[][] = perSquare(() => []);
  PAWN_STEPS[side].forEach((list, from) => {
    for (const to of list) table[to]!.push(from);
  });
  return table;
});

/** Mọi nước theo cách đi của quân, chưa loại nước để Tướng mình bị chiếu. */
export function generatePseudoMoves(board: Board, capturesOnly = false): Move[] {
  const { squares, side } = board;
  const moves: Move[] = [];

  for (let from = 0; from < SQUARES; from++) {
    const piece = squares[from]!;
    if (piece === EMPTY || pieceSide(piece) !== side) continue;

    const add = (to: Square) => {
      const target = squares[to]!;
      if (target === EMPTY ? !capturesOnly : pieceSide(target) !== side) moves.push(makeMoveCode(from, to));
    };
    const addBlocked = (list: BlockedStep[]) => {
      for (const { to, block } of list) if (squares[block] === EMPTY) add(to);
    };

    switch (pieceType(piece)) {
      case KING:
        KING_STEPS[side][from]!.forEach(add);
        break;
      case ADVISOR:
        ADVISOR_STEPS[side][from]!.forEach(add);
        break;
      case ELEPHANT:
        addBlocked(ELEPHANT_STEPS[side][from]!);
        break;
      case HORSE:
        addBlocked(HORSE_STEPS[from]!);
        break;
      case PAWN:
        PAWN_STEPS[side][from]!.forEach(add);
        break;
      case ROOK:
        for (const ray of RAYS[from]!) {
          for (const to of ray) {
            add(to);
            if (squares[to] !== EMPTY) break;
          }
        }
        break;
      case CANNON:
        for (const ray of RAYS[from]!) {
          let screen = false; // đã gặp ngòi chưa
          for (const to of ray) {
            const occupied = squares[to] !== EMPTY;
            if (!screen) {
              if (occupied) screen = true;
              else if (!capturesOnly) moves.push(makeMoveCode(from, to));
            } else if (occupied) {
              add(to);
              break;
            }
          }
        }
        break;
    }
  }
  return moves;
}

/** Tướng của `side` có đang bị chiếu không. Hai Tướng đối mặt cũng tính là bị chiếu. */
export function isInCheck(board: Board, side: Side): boolean {
  const { squares } = board;
  const king = board.kingSquare(side);
  const enemy = opposite(side);
  const enemyKing = makePiece(enemy, KING);
  const enemyRook = makePiece(enemy, ROOK);
  const enemyCannon = makePiece(enemy, CANNON);
  const enemyHorse = makePiece(enemy, HORSE);
  const enemyPawn = makePiece(enemy, PAWN);

  for (const ray of RAYS[king]!) {
    let screen = false;
    for (const sq of ray) {
      const piece = squares[sq]!;
      if (piece === EMPTY) continue;
      if (!screen) {
        // Hai cung không chung hàng nào nên gặp Tướng địch chỉ có thể là trên cùng cột.
        if (piece === enemyRook || piece === enemyKing) return true;
        screen = true;
      } else {
        if (piece === enemyCannon) return true;
        break;
      }
    }
  }
  for (const { to, block } of HORSE_ATTACKERS[king]!) {
    if (squares[to] === enemyHorse && squares[block] === EMPTY) return true;
  }
  for (const sq of PAWN_ATTACKERS[enemy][king]!) {
    if (squares[sq] === enemyPawn) return true;
  }
  return false;
}

/** Các quân đang chiếu Tướng của `side`. */
export function checkersOf(board: Board, side: Side): Square[] {
  if (!isInCheck(board, side)) return [];
  const king = board.kingSquare(side);
  const mine = board.side === side;
  if (mine) board.makeNullMove();
  const from = generatePseudoMoves(board, true).filter((move) => moveTo(move) === king).map(moveFrom);
  if (mine) board.undoNullMove();
  return from;
}

/** Nước đi có để Tướng mình bị chiếu không (kể cả hai Tướng đối mặt). */
export function leavesKingInCheck(board: Board, move: Move): boolean {
  const mover = board.side;
  board.makeMove(move);
  const bad = isInCheck(board, mover);
  board.undoMove();
  return bad;
}

export function generateLegalMoves(board: Board): Move[] {
  return generatePseudoMoves(board).filter((move) => !leavesKingInCheck(board, move));
}
