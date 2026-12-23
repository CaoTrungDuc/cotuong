import type { Board } from './board';
import { generatePseudoMoves, isInCheck, leavesKingInCheck } from './moves';
import {
  ADVISOR, BLACK, CANNON, COLS, ELEPHANT, EMPTY, HORSE, KING, PAWN, RED, ROOK,
  colOf, inPalace, makeMoveCode, moveFrom, onHomeSide, pieceSide, pieceType, rowOf,
  type Move, type Square,
} from './types';

export type IllegalReason =
  | 'ownPiece' | 'shape' | 'pathBlocked' | 'horseBlocked' | 'elephantBlocked' | 'elephantRiver' | 'outsidePalace'
  | 'cannonNoScreen' | 'cannonManyScreens' | 'pawnBackward' | 'pawnSideways'
  | 'kingsFacing' | 'stillInCheck' | 'exposesKing';

/** Vì sao quân của bên đang đi không đi được nước này. Trả về null nếu nước hợp lệ. */
export function explainIllegal(board: Board, from: Square, to: Square): IllegalReason | null {
  const move = makeMoveCode(from, to);
  if (generatePseudoMoves(board).includes(move)) return kingDanger(board, move);
  return wrongShape(board, from, to);
}

/** Vì sao quân này không có nước nào, hoặc null nếu vẫn đi được. */
export function explainStuck(board: Board, from: Square): IllegalReason | 'noMoves' | null {
  const reasons = generatePseudoMoves(board).filter((m) => moveFrom(m) === from).map((m) => kingDanger(board, m));
  if (reasons.length === 0) return 'noMoves';
  return reasons.includes(null) ? null : reasons[0]!;
}

function kingDanger(board: Board, move: Move): IllegalReason | null {
  if (!leavesKingInCheck(board, move)) return null;
  board.makeMove(move);
  const facing = kingsFacing(board);
  board.undoMove();
  if (facing) return 'kingsFacing';
  return isInCheck(board, board.side) ? 'stillInCheck' : 'exposesKing';
}

function kingsFacing(board: Board): boolean {
  const top = board.kingSquare(BLACK);
  const bottom = board.kingSquare(RED);
  return colOf(top) === colOf(bottom) && countBetween(board, top, bottom) === 0;
}

/** Số quân nằm giữa hai ô cùng hàng hoặc cùng cột. */
function countBetween(board: Board, a: Square, b: Square): number {
  const low = Math.min(a, b);
  const high = Math.max(a, b);
  const step = colOf(a) === colOf(b) ? COLS : 1;
  let count = 0;
  for (let sq = low + step; sq < high; sq += step) if (board.squares[sq] !== EMPTY) count++;
  return count;
}

function wrongShape(board: Board, from: Square, to: Square): IllegalReason {
  const { side } = board;
  const target = board.squares[to]!;
  if (target !== EMPTY && pieceSide(target) === side) return 'ownPiece';

  const dc = Math.abs(colOf(to) - colOf(from));
  const dr = Math.abs(rowOf(to) - rowOf(from));
  const straight = dc === 0 || dr === 0;

  switch (pieceType(board.squares[from]!)) {
    case HORSE:
      return dc + dr === 3 && dc > 0 && dr > 0 ? 'horseBlocked' : 'shape';
    case ELEPHANT:
      if (dc !== 2 || dr !== 2) return 'shape';
      return onHomeSide(rowOf(to), side) ? 'elephantBlocked' : 'elephantRiver';
    case KING:
    case ADVISOR:
      return inPalace(colOf(to), rowOf(to), side) ? 'shape' : 'outsidePalace';
    case ROOK:
      return straight ? 'pathBlocked' : 'shape';
    case CANNON:
      if (!straight) return 'shape';
      if (target === EMPTY) return 'pathBlocked';
      return countBetween(board, from, to) === 0 ? 'cannonNoScreen' : 'cannonManyScreens';
    case PAWN: {
      const forward = (rowOf(from) - rowOf(to)) * (side === RED ? 1 : -1);
      if (forward < 0) return 'pawnBackward';
      return forward === 0 && dc === 1 ? 'pawnSideways' : 'shape';
    }
  }
}
