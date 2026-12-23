import type { Board } from './board';
import { PIECE_SQUARE } from './evaluate';
import { generateLegalMoves, generatePseudoMoves, isInCheck } from './moves';
import { NO_CAPTURE_LIMIT, perpetualChecker } from './rules';
import {
  ADVISOR, EMPTY, PAWN, SQUARES, RED,
  moveFrom, moveTo, pieceSide, pieceType,
  type Move,
} from './types';

export type Level = 'beginner' | 'novice' | 'player' | 'master';

/**
 * Giới hạn từng mức theo PLAN.md. `margin`: chọn ngẫu nhiên trong các nước kém nước tốt nhất không quá ngần này điểm.
 * `careless`: tỉ lệ nước đi mà máy quên nhìn xem quân mình có bị bắt không.
 */
const LEVELS: Record<Level, { depth: number; timeMs: number; margin: number; careless?: number }> = {
  beginner: { depth: 1, timeMs: Infinity, margin: 150, careless: 0.25 },
  novice: { depth: 2, timeMs: Infinity, margin: 60 },
  player: { depth: 64, timeMs: 800, margin: 0 },
  master: { depth: 64, timeMs: 2500, margin: 0 },
};

const INFINITY = 32000;
export const MATE = 31000;
/** Từ mức này trở lên là đã nhìn thấy chiếu bí. */
const MATE_BOUND = MATE - 1000;
/** Thắng vì đối phương chiếu dai: tốt hơn mọi thế cờ thường nhưng chưa chắc bằng chiếu bí. */
const PERPETUAL_WIN = 20000;
const MAX_PLY = 64;

/** Khai cuộc: chọn ngẫu nhiên trong các nước gần như hay ngang nhau, để ván nào cũng khác. */
const OPENING_PLIES = 8;
const OPENING_DEPTH = 4;
const OPENING_MARGIN = 8;

const TABLE_SIZE = 1 << 19;
const EXACT = 1;
const LOWER = 2;
const UPPER = 3;

class TimeUp extends Error {}

export interface SearchResult {
  move: Move;
  score: number;
  depth: number;
  nodes: number;
}

/**
 * Negamax alpha-beta, tìm sâu dần, bảng Zobrist, tìm tiếp khi đang ăn quân.
 * Cách cắt tỉa và xếp nước dựa theo Wukong Xiangqi (xem THIRD_PARTY.md).
 */
export class Searcher {
  private readonly keys = new Float64Array(TABLE_SIZE);
  private readonly moves = new Int16Array(TABLE_SIZE);
  private readonly scores = new Int16Array(TABLE_SIZE);
  private readonly depths = new Int8Array(TABLE_SIZE);
  private readonly flags = new Uint8Array(TABLE_SIZE);
  private readonly killers = new Int16Array(MAX_PLY * 2);
  private readonly quietScores = new Int32Array(16 * SQUARES);

  private board!: Board;
  /** Điểm thế cờ nhìn từ phía Đỏ, cập nhật theo từng nước. */
  private material = 0;
  private ply = 0;
  private nodes = 0;
  private deadline = Infinity;

  /** Chọn nước cho bên đang đi, hoặc null nếu không còn nước nào. Bàn cờ được giữ nguyên. */
  choose(board: Board, level: Level, random: () => number = Math.random): Move | null {
    const { depth, timeMs, margin, careless } = LEVELS[level];
    if (margin === 0) {
      const opening = this.isOpening(board);
      return opening ? pickClose(this.scoreAll(board, OPENING_DEPTH), OPENING_MARGIN, random) : (this.search(board, depth, timeMs)?.move ?? null);
    }
    if (careless === undefined) return pickClose(this.scoreAll(board, depth), margin, random);

    // Người mới: thấy ăn được thì ăn, đôi khi quên giữ quân, và không để ý mình sắp chiếu bí
    const blind = random() < careless;
    const scored = this.scoreAll(board, blind ? 0 : depth);
    return pickClose(scored.map(({ move, score }) => ({ move, score: Math.min(score, 300) })), margin, random);
  }

  /** Tìm nước tốt nhất trong giới hạn độ sâu và thời gian. */
  search(board: Board, maxDepth: number, timeMs = Infinity): SearchResult | null {
    this.prepare(board, timeMs);
    const roots = generateLegalMoves(board);
    if (roots.length === 0) return null;
    let result: SearchResult = { move: roots[0]!, score: 0, depth: 0, nodes: 0 };
    if (roots.length === 1) return result;

    const length = board.history.length;
    try {
      for (let depth = 1; depth <= maxDepth; depth++) {
        // Nước tốt nhất của vòng trước đi đầu, nên hết giờ giữa chừng vẫn dùng được kết quả dở dang
        roots.unshift(...roots.splice(roots.indexOf(result.move), 1));
        let alpha = -INFINITY;
        for (const move of roots) {
          this.make(move);
          let score = -INFINITY;
          if (alpha > -INFINITY) score = -this.negamax(-alpha - 1, -alpha, depth - 1, true);
          if (alpha === -INFINITY || score > alpha) score = -this.negamax(-INFINITY, -alpha, depth - 1, true);
          this.unmake();
          if (score > alpha) {
            alpha = score;
            result = { move, score, depth, nodes: this.nodes };
          }
        }
        // Chiếu bí trong n nước đơn thì tìm sâu hơn cũng không ngắn hơn được
        if (Math.abs(alpha) > MATE_BOUND && MATE - Math.abs(alpha) <= depth) break;
      }
    } catch (error) {
      if (!(error instanceof TimeUp)) throw error;
      while (board.history.length > length) {
        if (board.history.at(-1)!.move === 0) board.undoNullMove();
        else board.undoMove();
      }
    }
    return { ...result, nodes: this.nodes };
  }

  /** Mấy nước đầu, chưa ai mất quân nào. */
  private isOpening(board: Board): boolean {
    return board.history.length < OPENING_PLIES && countPieces(board) === 32;
  }

  /** Điểm chính xác của mọi nước ở gốc. Độ sâu 0 là chỉ nhìn thế cờ ngay sau nước đi, không nghĩ đối phương đáp gì. */
  private scoreAll(board: Board, depth: number): { move: Move; score: number }[] {
    this.prepare(board, Infinity);
    return generateLegalMoves(board).map((move) => {
      this.make(move);
      const score = depth === 0 ? -this.evaluate() : -this.negamax(-INFINITY, INFINITY, depth - 1, true);
      this.unmake();
      return { move, score };
    });
  }

  private prepare(board: Board, timeMs: number): void {
    this.board = board;
    this.deadline = Date.now() + timeMs;
    this.nodes = 0;
    this.ply = 0;
    this.killers.fill(0);
    // Giữ lại một phần kinh nghiệm từ nước trước
    for (let i = 0; i < this.quietScores.length; i++) this.quietScores[i]! >>= 3;
    this.material = 0;
    board.squares.forEach((piece, sq) => {
      if (piece !== EMPTY) this.material += PIECE_SQUARE[piece * SQUARES + sq]!;
    });
  }

  private negamax(alpha: number, beta: number, depth: number, allowNull: boolean): number {
    const { board, ply } = this;
    this.countNode();

    const repeated = this.repetitionScore();
    if (repeated !== null) return repeated;

    const inCheck = isInCheck(board, board.side);
    if (board.halfmoveClock >= NO_CAPTURE_LIMIT && (!inCheck || generateLegalMoves(board).length > 0)) return 0;
    if (ply >= MAX_PLY - 1) return this.evaluate();
    if (inCheck) depth++;
    if (depth <= 0) return this.quiescence(alpha, beta);

    // Đã có đường chiếu bí ngắn hơn thì khỏi tìm tiếp
    alpha = Math.max(alpha, -MATE + ply);
    beta = Math.min(beta, MATE - ply - 1);
    if (alpha >= beta) return alpha;

    const isPv = beta - alpha > 1;
    const key = board.key;
    const slot = key & (TABLE_SIZE - 1);
    let tableMove = 0;
    if (this.keys[slot] === key && this.flags[slot] !== 0) {
      tableMove = this.moves[slot]!;
      if (!isPv && this.depths[slot]! >= depth) {
        const score = fromTable(this.scores[slot]!, ply);
        const flag = this.flags[slot]!;
        if (flag === EXACT || (flag === LOWER && score >= beta) || (flag === UPPER && score <= alpha)) return score;
      }
    }

    let skipQuiet = false;
    if (!inCheck && !isPv && Math.abs(beta) < MATE_BOUND) {
      const standing = this.evaluate();
      if (depth < 3 && standing - 120 * depth >= beta) return standing - 120 * depth;
      if (allowNull && depth > 2 && standing >= beta && this.hasAttackers()) {
        board.makeNullMove();
        this.ply++;
        const score = -this.negamax(-beta, -beta + 1, depth - 3, false);
        this.ply--;
        board.undoNullMove();
        if (score >= beta) return score >= MATE_BOUND ? beta : score;
      }
      skipQuiet = depth < 4 && standing + [0, 150, 400, 500][depth]! <= alpha;
    }

    const originalAlpha = alpha;
    const mover = board.side;
    const list = generatePseudoMoves(board);
    const order = this.score(list, tableMove);
    let best = -INFINITY;
    let bestMove = 0;
    let searched = 0;

    for (let i = 0; i < list.length; i++) {
      const move = pickNext(list, order, i);
      const quiet = board.squares[moveTo(move)] === EMPTY;
      this.make(move);
      if (isInCheck(board, mover)) {
        this.unmake();
        continue;
      }
      const givesCheck = isInCheck(board, board.side);
      if (skipQuiet && searched > 0 && quiet && !givesCheck) {
        this.unmake();
        searched++;
        continue;
      }

      let score: number;
      if (searched === 0) {
        score = -this.negamax(-beta, -alpha, depth - 1, true);
      } else {
        const reduce = !isPv && searched > 3 && depth > 2 && !inCheck && !givesCheck && quiet && !this.isKiller(move, ply) ? 1 : 0;
        score = -this.negamax(-alpha - 1, -alpha, depth - 1 - reduce, true);
        if (reduce && score > alpha) score = -this.negamax(-alpha - 1, -alpha, depth - 1, true);
        if (score > alpha && score < beta) score = -this.negamax(-beta, -alpha, depth - 1, true);
      }
      this.unmake();
      searched++;

      if (score > best) {
        best = score;
        bestMove = move;
      }
      if (score > alpha) alpha = score;
      if (alpha >= beta) {
        if (quiet) this.rememberQuiet(move, depth, ply);
        break;
      }
    }

    // Hết nước đi cũng thua, không cần phân biệt có bị chiếu hay không
    if (searched === 0) return -MATE + ply;
    // Có nước bị bỏ qua thì chỉ biết điểm không vượt quá alpha
    if (skipQuiet && best < originalAlpha) best = originalAlpha;

    this.keys[slot] = key;
    this.moves[slot] = bestMove;
    this.depths[slot] = Math.min(depth, 127);
    this.scores[slot] = toTable(best, ply);
    this.flags[slot] = best >= beta ? LOWER : best > originalAlpha ? EXACT : UPPER;
    return best;
  }

  /** Tìm tiếp các nước ăn quân cho tới khi thế cờ yên. */
  private quiescence(alpha: number, beta: number): number {
    const { board } = this;
    this.countNode();
    let best = this.evaluate();
    if (best >= beta || this.ply >= MAX_PLY - 1) return best;
    alpha = Math.max(alpha, best);

    const mover = board.side;
    const list = generatePseudoMoves(board, true);
    const order = this.score(list, 0);
    for (let i = 0; i < list.length; i++) {
      this.make(pickNext(list, order, i));
      if (isInCheck(board, mover)) {
        this.unmake();
        continue;
      }
      const score = -this.quiescence(-beta, -alpha);
      this.unmake();
      if (score > best) best = score;
      if (score > alpha) alpha = score;
      if (alpha >= beta) break;
    }
    return best;
  }

  /** Điểm khi thế cờ đã từng xuất hiện: hoà, hoặc bên chiếu dai thua. */
  private repetitionScore(): number | null {
    const { history, key, halfmoveClock, side } = this.board;
    const oldest = Math.max(0, history.length - halfmoveClock);
    for (let i = history.length - 4; i >= oldest; i -= 2) {
      if (history[i]!.key !== key) continue;
      const checker = perpetualChecker(this.board, i);
      if (checker === null) return 0;
      return checker === side ? -PERPETUAL_WIN + this.ply : PERPETUAL_WIN - this.ply;
    }
    return null;
  }

  private evaluate(): number {
    return this.board.side === RED ? this.material : -this.material;
  }

  /** Còn Xe, Pháo hoặc Mã. Ít quân quá thì bỏ lượt dễ đánh giá sai vì hết nước là thua. */
  private hasAttackers(): boolean {
    const { squares, side } = this.board;
    for (const piece of squares) {
      if (piece === EMPTY || pieceSide(piece) !== side) continue;
      const type = pieceType(piece);
      if (type > ADVISOR + 1 && type < PAWN) return true;
    }
    return false;
  }

  private make(move: Move): void {
    const to = moveTo(move);
    const from = moveFrom(move);
    const { squares } = this.board;
    const piece = squares[from]!;
    this.material += this.moveDelta(piece, from, to, squares[to]!);
    this.board.makeMove(move);
    this.ply++;
  }

  private unmake(): void {
    const { captured } = this.board.history.at(-1)!;
    const move = this.board.undoMove();
    const from = moveFrom(move);
    this.material -= this.moveDelta(this.board.squares[from]!, from, moveTo(move), captured);
    this.ply--;
  }

  private moveDelta(piece: number, from: number, to: number, captured: number): number {
    const gain = PIECE_SQUARE[piece * SQUARES + to]! - PIECE_SQUARE[piece * SQUARES + from]!;
    return captured === EMPTY ? gain : gain - PIECE_SQUARE[captured * SQUARES + to]!;
  }

  /** Điểm xếp thứ tự: nước trong bảng, ăn quân to bằng quân nhỏ, nước hay cắt tỉa, rồi kinh nghiệm. */
  private score(list: Move[], tableMove: Move): number[] {
    const { squares } = this.board;
    return list.map((move) => {
      if (move === tableMove) return 1e9;
      const from = moveFrom(move);
      const to = moveTo(move);
      const piece = squares[from]!;
      const captured = squares[to]!;
      if (captured !== EMPTY) {
        const value = Math.abs(PIECE_SQUARE[captured * SQUARES + to]!);
        return 5e8 + value * 16 - Math.abs(PIECE_SQUARE[piece * SQUARES + from]!);
      }
      if (this.isKiller(move, this.ply)) return 4e8;
      return this.quietScores[piece * SQUARES + to]!;
    });
  }

  private isKiller(move: Move, ply: number): boolean {
    return this.killers[ply * 2] === move || this.killers[ply * 2 + 1] === move;
  }

  private rememberQuiet(move: Move, depth: number, ply: number): void {
    if (this.killers[ply * 2] !== move) {
      this.killers[ply * 2 + 1] = this.killers[ply * 2]!;
      this.killers[ply * 2] = move;
    }
    const i = this.board.squares[moveFrom(move)]! * SQUARES + moveTo(move);
    this.quietScores[i] = Math.min(1e8, this.quietScores[i]! + depth * depth);
  }

  private countNode(): void {
    if ((++this.nodes & 1023) === 0 && Date.now() >= this.deadline) throw new TimeUp();
  }
}

// Điểm chiếu bí trong bảng tính từ thế cờ đó, không tính từ gốc.
const toTable = (score: number, ply: number) =>
  score > MATE_BOUND ? score + ply : score < -MATE_BOUND ? score - ply : score;
const fromTable = (score: number, ply: number) =>
  score > MATE_BOUND ? score - ply : score < -MATE_BOUND ? score + ply : score;

const countPieces = (board: Board) => board.squares.reduce((count, piece) => count + (piece === EMPTY ? 0 : 1), 0);

function pickClose(scored: { move: Move; score: number }[], margin: number, random: () => number): Move | null {
  if (scored.length === 0) return null;
  const best = Math.max(...scored.map((s) => s.score));
  // Đã thấy chiếu bí thì không chọn bừa
  const close = scored.filter((s) => s.score >= (best > MATE_BOUND ? best : best - margin));
  return close[Math.floor(random() * close.length)]!.move;
}

/** Đưa nước điểm cao nhất trong phần còn lại lên vị trí i. */
function pickNext(list: Move[], order: number[], i: number): Move {
  let best = i;
  for (let j = i + 1; j < list.length; j++) if (order[j]! > order[best]!) best = j;
  const move = list[best]!;
  const value = order[best]!;
  list[best] = list[i]!;
  order[best] = order[i]!;
  list[i] = move;
  order[i] = value;
  return move;
}
