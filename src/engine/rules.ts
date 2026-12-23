import type { Board } from './board';
import { generateLegalMoves, isInCheck } from './moves';
import { BLACK, RED, opposite, type Side } from './types';

export const NO_CAPTURE_LIMIT = 120;
export const REPETITION_LIMIT = 3;

export type GameStatus =
  | { over: false; check: boolean }
  /** checkmate: chiếu bí; stalemate: hết nước đi, cũng thua; perpetualCheck: bên chiếu dai thua. */
  | { over: true; winner: Side; reason: 'checkmate' | 'stalemate' | 'perpetualCheck' }
  | { over: true; winner: null; reason: 'repetition' | 'noCapture' };

/** Trạng thái ván ở thế cờ hiện tại. Bàn cờ được giữ nguyên sau khi gọi. */
export function getStatus(board: Board): GameStatus {
  const check = isInCheck(board, board.side);
  if (generateLegalMoves(board).length === 0) {
    return { over: true, winner: opposite(board.side), reason: check ? 'checkmate' : 'stalemate' };
  }

  const cycleStart = findRepetition(board);
  if (cycleStart !== -1) {
    const checker = perpetualChecker(board, cycleStart);
    return checker === null
      ? { over: true, winner: null, reason: 'repetition' }
      : { over: true, winner: opposite(checker), reason: 'perpetualCheck' };
  }

  if (board.halfmoveClock >= NO_CAPTURE_LIMIT) return { over: true, winner: null, reason: 'noCapture' };
  return { over: false, check };
}

/** Chỉ số trong lịch sử của lần gặp thứ 3 tính ngược từ hiện tại, hoặc -1 nếu chưa lặp đủ. */
function findRepetition(board: Board): number {
  const { history, key } = board;
  let count = 1;
  // Thế cờ trước nước ăn quân gần nhất không thể lặp lại.
  const oldest = Math.max(0, history.length - board.halfmoveClock);
  for (let i = history.length - 2; i >= oldest; i -= 2) {
    if (history[i]!.key === key && ++count === REPETITION_LIMIT) return i;
  }
  return -1;
}

/** Bên duy nhất chiếu ở mọi nước của mình kể từ `start`, hoặc null. */
export function perpetualChecker(board: Board, start: number): Side | null {
  const alwaysChecks: [boolean, boolean] = [true, true];
  const undone: number[] = [];
  while (board.history.length > start) {
    // Bên vừa đi là bên đối của board.side.
    if (!isInCheck(board, board.side)) alwaysChecks[opposite(board.side)] = false;
    undone.push(board.undoMove());
  }
  while (undone.length > 0) board.makeMove(undone.pop()!);

  if (alwaysChecks[RED] === alwaysChecks[BLACK]) return null;
  return alwaysChecks[RED] ? RED : BLACK;
}
