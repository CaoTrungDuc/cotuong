import { AiPlayer } from './aiPlayer';
import { Board } from './engine/board';
import { explainIllegal, explainStuck } from './engine/explain';
import { generateLegalMoves } from './engine/moves';
import { formatMove } from './engine/notation';
import { getStatus, type GameStatus } from './engine/rules';
import {
  BLACK, EMPTY, START_FEN, makeMoveCode, moveFrom, moveTo, pieceSide, pieceType,
  type Move, type Side, type Square,
} from './engine/types';
import { playAttack } from './fx/attacks';
import { ComicText } from './fx/comicText';
import { EffectPool } from './fx/effects';
import { Timeline } from './fx/timeline';
import { Hud, type Opponent } from './ui/hud';
import { SIDE_NAMES, reasonText, resultText, turnText } from './ui/messages';
import { createBoardMesh } from './view/boardMesh';
import { BoardCamera } from './view/camera';
import { listenForTaps } from './view/input';
import { Markers } from './view/markers';
import { PieceLayer } from './view/pieceLayer';
import { createPieceFactory } from './view/pieces/factory';
import { createScenery } from './view/scenery';
import { Stage } from './view/scene';

const MOVE_MS = 320;
const CHECK_MS = 850;
const SHAKE_MS = 420;
const CAMERA_MS = 450;
/** Máy đi nhanh mấy cũng chờ chừng này để người chơi kịp thấy nước của mình. */
const MIN_REPLY_MS = 600;
/** Chờ xem nước cuối đã. Hiện ngay thì cú chạm vừa rồi sẽ bấm trúng nút trên bảng. */
const RESULT_DELAY_MS = 700;
/** Máy luôn cầm Đen, người chơi cầm Đỏ và đi trước. */
const AI_SIDE = BLACK;

/** Nối engine với view và ui. Engine luôn đi trước, view chỉ diễn lại. */
export class Game {
  board = Board.fromFen(START_FEN);
  readonly camera: BoardCamera;
  private readonly timeline = new Timeline();
  private readonly pieces = new PieceLayer(createPieceFactory(), this.timeline);
  private readonly markers = new Markers();
  private readonly effects = new EffectPool(this.timeline);
  private readonly comic: ComicText;
  private readonly stage: Stage;
  private readonly hud: Hud;
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  private readonly ai = new AiPlayer();
  /** Thời điểm hoạt ảnh của nước vừa đi kết thúc, nếu không bị bỏ qua. */
  private busyUntil = 0;
  private replyTimer = 0;
  private resultTimer = 0;
  private opponent: Opponent = 'human';
  private startFen = START_FEN;

  private status: GameStatus = { over: false, check: false };
  private legal: Move[] = [];
  private selected: Square | null = null;
  private notations: string[] = [];
  private firstSide: Side = this.board.side;

  constructor(canvas: HTMLCanvasElement) {
    const element = (id: string) => document.getElementById(id)!;
    this.camera = new BoardCamera(this.timeline);
    this.stage = new Stage(canvas, element('region'), this.camera, this.timeline, () => this.reducedMotion.matches);
    this.effects.warmUp();
    this.stage.add(createScenery(this.stage.time), createBoardMesh(this.stage.time), this.markers.root, this.pieces.root, this.effects.root);
    this.comic = new ComicText(element('impact'), element('banner'), this.timeline, (point) => this.stage.toScreen(point));
    this.hud = new Hud({
      newGame: (opponent) => this.newGame(opponent),
      undo: () => this.undo(),
      toggleTopView: () => this.toggleTopView(),
    });
    listenForTaps(canvas, this.camera.camera, (sq) => this.tap(sq));
    this.newGame('human');
    this.hud.askNewGame(false);
  }

  /** Đang tới lượt máy, kể cả lúc máy đã nghĩ xong nhưng chưa đi. */
  get aiTurn(): boolean {
    return this.opponent !== 'human' && !this.status.over && this.board.side === AI_SIDE;
  }

  /** Chờ shader sẵn sàng để cảnh ăn quân đầu tiên không khựng. */
  ready(): Promise<void> {
    return this.stage.compile();
  }

  newGame(opponent: Opponent, fen: string = START_FEN): void {
    this.cancelPending();
    this.opponent = opponent;
    this.startFen = fen;
    this.board = Board.fromFen(fen);
    this.firstSide = this.board.side;
    this.notations = [];
    this.pieces.sync(this.board.squares);
    this.hud.hush();
    this.refresh();
    this.letAiMove();
  }

  /** Lùi một nước. Đấu với máy thì lùi tới khi lại đến lượt người chơi, thường là hai nước đơn. */
  undo(): void {
    if (this.board.history.length === 0) return;
    this.cancelPending();
    do {
      const move = this.board.undoMove();
      this.notations.pop();
      this.pieces.playMove(moveTo(move), moveFrom(move), this.board.squares, this.time(MOVE_MS));
    } while (this.opponent !== 'human' && this.board.side === AI_SIDE && this.board.history.length > 0);
    this.hud.hush();
    this.refresh();
    this.letAiMove();
  }

  private toggleTopView(): void {
    this.camera.setTopView(!this.camera.topView, this.time(CAMERA_MS));
    this.updateHud();
    this.stage.invalidate();
  }

  private tap(sq: Square | null): void {
    this.timeline.finish(); // chạm là bỏ qua hoạt ảnh đang chạy
    this.busyUntil = 0;
    this.stage.invalidate();
    if (this.status.over) return;
    if (this.aiTurn) {
      if (sq !== null) this.hud.say('Máy đang nghĩ, chờ một chút.');
      return;
    }
    if (sq === null) return this.select(null);

    const from = this.selected;
    if (from !== null) {
      const move = makeMoveCode(from, sq);
      if (this.legal.includes(move)) return this.play(move);
    }
    const piece = this.board.squares[sq]!;
    if (piece !== EMPTY && pieceSide(piece) === this.board.side) return this.pick(sq);
    if (from !== null) {
      const reason = explainIllegal(this.board, from, sq);
      if (reason) this.refuse(from, reasonText(reason, pieceType(this.board.squares[from]!)));
    } else if (piece !== EMPTY) {
      this.refuse(sq, `Đang tới lượt ${SIDE_NAMES[this.board.side]}.`);
    }
  }

  private pick(sq: Square): void {
    if (sq === this.selected) return this.select(null);
    const stuck = explainStuck(this.board, sq);
    if (stuck) {
      this.select(null);
      this.refuse(sq, reasonText(stuck, pieceType(this.board.squares[sq]!)));
      return;
    }
    this.hud.hush();
    this.select(sq);
  }

  private refuse(sq: Square, text: string): void {
    this.pieces.shake(sq, this.time(SHAKE_MS));
    this.hud.say(text);
    this.stage.invalidate();
  }

  private play(move: Move): void {
    this.notations.push(formatMove(this.board, move));
    const { side } = this.board;
    const type = pieceType(this.board.squares[moveFrom(move)]!);
    this.board.makeMove(move);
    let length = this.pieces.playMove(
      moveFrom(move), moveTo(move), this.board.squares, this.time(MOVE_MS),
      (mover, victim, from, to, done) =>
        playAttack(type, {
          mover, victim, from, to, side,
          timeline: this.timeline,
          effects: this.effects,
          shout: (text, at, delay, duration) => this.comic.shout(text, side, at, delay, duration),
          shake: (strength, delay, duration) => this.camera.shake(strength, delay, duration),
        }, done),
    );
    this.hud.hush();
    this.refresh();
    if (!this.status.over && this.status.check && length > 0) {
      this.comic.announce(length, CHECK_MS);
      length += CHECK_MS;
    }
    this.busyUntil = performance.now() + length;
    if (this.status.over) {
      const { title, detail } = resultText(this.status);
      this.resultTimer = window.setTimeout(() => this.hud.showResult(title, detail), length + RESULT_DELAY_MS);
    }
    this.letAiMove();
  }

  private letAiMove(): void {
    if (!this.aiTurn || this.opponent === 'human') return;
    // Để cảnh vừa rồi diễn xong rồi máy mới đi
    const askedAt = performance.now();
    this.ai.ask(
      { fen: this.startFen, moves: this.board.history.map((entry) => entry.move), level: this.opponent },
      (move) => {
        const wait = Math.max(0, Math.max(askedAt + MIN_REPLY_MS, this.busyUntil + 150) - performance.now());
        this.replyTimer = window.setTimeout(() => this.play(move), wait);
      },
      () => this.hud.say('Máy gặp trục trặc. Bấm Đi lại rồi đi tiếp nhé.'),
    );
  }

  /** Bỏ mọi việc đang chờ của ván cũ: máy đang nghĩ, nước chưa đi, bảng kết quả chưa hiện. */
  private cancelPending(): void {
    this.ai.cancel();
    this.busyUntil = 0;
    clearTimeout(this.replyTimer);
    clearTimeout(this.resultTimer);
  }

  private select(sq: Square | null): void {
    this.selected = sq;
    this.pieces.select(sq);
    const targets = sq === null ? [] : this.legal.filter((m) => moveFrom(m) === sq).map(moveTo);
    const isCapture = (to: Square) => this.board.squares[to] !== EMPTY;
    this.markers.showSelection(sq, targets.filter((t) => !isCapture(t)), targets.filter(isCapture));
    this.stage.invalidate();
  }

  /** Tính lại mọi thứ suy ra từ bàn cờ sau khi thế cờ đổi. */
  private refresh(): void {
    this.status = getStatus(this.board);
    this.legal = this.status.over ? [] : generateLegalMoves(this.board);
    this.select(null);
    this.pieces.worry(this.status.over || !this.status.check ? null : this.board.kingSquare(this.board.side));
    const last = this.board.history.at(-1);
    this.markers.showLastMove(last ? [moveFrom(last.move), moveTo(last.move)] : []);
    this.updateHud();
  }

  private updateHud(): void {
    const { status, board, opponent } = this;
    const over = status.over;
    this.hud.update({
      side: over ? (status.winner ?? board.side) : board.side,
      turn: over ? resultText(status).title : this.aiTurn ? 'Máy đang nghĩ' : turnText(board.side),
      thinking: this.aiTurn,
      finished: over,
      winner: over ? status.winner : null,
      check: !over && status.check,
      canUndo: board.history.length > 0,
      topView: this.camera.topView,
      moves: this.notations,
      firstSide: this.firstSide,
      opponent,
      captured: board.history.map((entry) => entry.captured).filter((piece) => piece !== EMPTY),
    });
  }

  private time(ms: number): number {
    return this.reducedMotion.matches ? 0 : ms;
  }
}
