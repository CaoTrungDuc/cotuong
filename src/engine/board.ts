import {
  BLACK, COLS, EMPTY, KING, RED, ROWS, SQUARES,
  inPalace, makePiece, moveFrom, moveTo, opposite, pieceSide, pieceType,
  type Move, type Piece, type PieceType, type Side, type Square,
} from './types';

const LETTERS = ' kabnrcp'; // vị trí trùng với PieceType

// Số ngẫu nhiên Zobrist, hạt giống cố định để kết quả luôn lặp lại được.
const zobristLo = new Int32Array(16 * SQUARES);
const zobristHi = new Int32Array(16 * SQUARES);
let seed = 0x9e3779b9;
function nextRandom(): number {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return seed;
}
for (let i = 0; i < zobristLo.length; i++) {
  zobristLo[i] = nextRandom();
  zobristHi[i] = nextRandom();
}
const sideLo = nextRandom();
const sideHi = nextRandom();

interface HistoryEntry {
  move: Move;
  captured: Piece;
  /** Trạng thái ngay trước nước đi. */
  halfmoveClock: number;
  key: number;
}

/** Trạng thái bàn cờ. Lớp này không tự kiểm tra luật, xem moves.ts và rules.ts. */
export class Board {
  readonly squares = new Uint8Array(SQUARES);
  side: Side = RED;
  /** Số nước đơn liên tiếp chưa ăn quân. */
  halfmoveClock = 0;
  fullmoveNumber = 1;
  readonly history: HistoryEntry[] = [];

  private readonly kings: [Square, Square] = [-1, -1];
  private hashLo = 0;
  private hashHi = 0;

  static fromFen(fen: string): Board {
    const fail = (why: string): never => {
      throw new Error(`FEN không hợp lệ (${why}): ${fen}`);
    };
    const parts = fen.trim().split(/\s+/);
    const [placement = '', side = '', , , halfmove = '0', fullmove = '1'] = parts;
    const rows = placement.split('/');
    if (rows.length !== ROWS) fail('phải có 10 hàng');

    const board = new Board();
    rows.forEach((text, row) => {
      let col = 0;
      for (const ch of text) {
        if (ch >= '1' && ch <= '9') {
          col += Number(ch);
          continue;
        }
        const type = LETTERS.indexOf(ch.toLowerCase());
        if (type < 1) fail(`ký tự "${ch}"`);
        if (col >= COLS) fail(`hàng ${row} quá dài`);
        const pieceOwner = ch === ch.toLowerCase() ? BLACK : RED;
        const sq = row * COLS + col;
        if (type === KING) {
          if (board.kings[pieceOwner] !== -1) fail('thừa Tướng');
          if (!inPalace(col, row, pieceOwner)) fail('Tướng ngoài cung');
          board.kings[pieceOwner] = sq;
        }
        board.put(sq, makePiece(pieceOwner, type as PieceType));
        col++;
      }
      if (col !== COLS) fail(`hàng ${row} không đủ 9 cột`);
    });
    if (board.kings[RED] === -1 || board.kings[BLACK] === -1) fail('thiếu Tướng');
    if (side !== 'w' && side !== 'b') fail('bên đi phải là w hoặc b');
    if (!/^\d+$/.test(halfmove) || !/^\d+$/.test(fullmove)) fail('số đếm nước');

    if (side === 'b') board.flipSide();
    board.halfmoveClock = Number(halfmove);
    board.fullmoveNumber = Number(fullmove);
    return board;
  }

  toFen(): string {
    const rows: string[] = [];
    for (let row = 0; row < ROWS; row++) {
      let text = '';
      let empty = 0;
      for (let col = 0; col < COLS; col++) {
        const piece = this.squares[row * COLS + col]!;
        if (piece === EMPTY) {
          empty++;
          continue;
        }
        if (empty > 0) text += empty;
        empty = 0;
        const letter = LETTERS[pieceType(piece)]!;
        text += pieceSide(piece) === RED ? letter.toUpperCase() : letter;
      }
      if (empty > 0) text += empty;
      rows.push(text);
    }
    const side = this.side === RED ? 'w' : 'b';
    return `${rows.join('/')} ${side} - - ${this.halfmoveClock} ${this.fullmoveNumber}`;
  }

  /** Khoá Zobrist 53 bit của thế cờ, tính cả bên đi. */
  get key(): number {
    return (this.hashHi & 0x1fffff) * 0x100000000 + (this.hashLo >>> 0);
  }

  kingSquare(side: Side): Square {
    return this.kings[side];
  }

  /** Đi một nước đã biết là hợp lệ. Trả về quân bị ăn, hoặc EMPTY. */
  makeMove(move: Move): Piece {
    const from = moveFrom(move);
    const to = moveTo(move);
    const piece = this.squares[from]!;
    const captured = this.squares[to]!;
    this.history.push({ move, captured, halfmoveClock: this.halfmoveClock, key: this.key });

    this.remove(from);
    if (captured !== EMPTY) this.remove(to);
    this.put(to, piece);
    if (pieceType(piece) === KING) this.kings[this.side] = to;

    this.halfmoveClock = captured === EMPTY ? this.halfmoveClock + 1 : 0;
    if (this.side === BLACK) this.fullmoveNumber++;
    this.flipSide();
    return captured;
  }

  /** Hoàn nước vừa đi và trả về nước đó. */
  undoMove(): Move {
    const last = this.history.pop();
    if (last === undefined) throw new Error('Không còn nước nào để hoàn');
    const from = moveFrom(last.move);
    const to = moveTo(last.move);
    const piece = this.squares[to]!;

    this.flipSide();
    if (this.side === BLACK) this.fullmoveNumber--;
    this.halfmoveClock = last.halfmoveClock;

    this.remove(to);
    if (last.captured !== EMPTY) this.put(to, last.captured);
    this.put(from, piece);
    if (pieceType(piece) === KING) this.kings[this.side] = from;
    return last.move;
  }

  /** Bỏ lượt, chỉ dùng khi máy tìm nước. Đồng hồ về 0 để không xét lặp nước xuyên qua lượt bỏ. */
  makeNullMove(): void {
    this.history.push({ move: 0, captured: EMPTY, halfmoveClock: this.halfmoveClock, key: this.key });
    this.halfmoveClock = 0;
    this.flipSide();
  }

  undoNullMove(): void {
    this.halfmoveClock = this.history.pop()!.halfmoveClock;
    this.flipSide();
  }

  private put(sq: Square, piece: Piece): void {
    this.squares[sq] = piece;
    this.toggleHash(sq, piece);
  }

  private remove(sq: Square): void {
    this.toggleHash(sq, this.squares[sq]!);
    this.squares[sq] = EMPTY;
  }

  private toggleHash(sq: Square, piece: Piece): void {
    const i = piece * SQUARES + sq;
    this.hashLo ^= zobristLo[i]!;
    this.hashHi ^= zobristHi[i]!;
  }

  private flipSide(): void {
    this.side = opposite(this.side);
    this.hashLo ^= sideLo;
    this.hashHi ^= sideHi;
  }
}
