import { AiPlayer } from './aiPlayer';
import { Board } from './engine/board';
import { explainIllegal, explainStuck } from './engine/explain';
import { generateLegalMoves } from './engine/moves';
import { formatMove } from './engine/notation';
import { getStatus, type GameStatus } from './engine/rules';
import {
  BLACK, EMPTY, START_FEN, makeMoveCode, moveFrom, moveTo, pieceSide, pieceType,
  type Move, type Piece, type PieceType, type Side, type Square,
} from './engine/types';
import type { Fight } from './fx/attacks';
import { ComicText } from './fx/comicText';
import { playFullScene, playShortScene, type Theatre } from './fx/cutscene';
import { EffectPool } from './fx/effects';
import { Timeline } from './fx/timeline';
import { Hud, type Opponent } from './ui/hud';
import { SIDE_NAMES, reasonText, resultText, turnText } from './ui/messages';
import { createAmbience } from './view/ambience';
import { BoardCamera } from './view/camera';
import { listenForInput } from './view/input';
import { Markers } from './view/markers';
import { PieceLayer } from './view/pieceLayer';
import { createPieceFactory } from './view/pieces/factory';
import { Stage } from './view/scene';
import { createWorld, type WorldAssets } from './view/world';

const MOVE_MS = 320;
const CHECK_MS = 850;
const SHAKE_MS = 420;
const CAMERA_MS = 450;
const INTRO_OPEN_MS = 900;
const INTRO_LEAVE_MS = 1500;
/** Kéo 1 px thì xoay chừng này radian. */
const ORBIT_SPEED = 0.006;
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
  private readonly createPiece = createPieceFactory();
  private readonly pieces = new PieceLayer(this.createPiece, this.timeline);
  private readonly effects = new EffectPool(this.timeline);
  private readonly markers: Markers;
  private readonly comic: ComicText;
  private readonly stage: Stage;
  private readonly theatre: Theatre;
  private readonly hud: Hud;
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  private readonly ai = new AiPlayer();
  /** Thời điểm hoạt ảnh của nước vừa đi kết thúc, nếu không bị bỏ qua. */
  private busyUntil = 0;
  /** Việc hẹn làm sau khi hoạt ảnh xong: máy đi, hoặc hiện kết quả. */
  private waiting: { timer: number; run: () => void; pause: number } | null = null;
  /** Loại quân đã có cảnh ăn đầy đủ trong ván này. */
  private readonly starred = new Set<PieceType>();
  private opponent: Opponent = 'human';
  private startFen = START_FEN;

  private status: GameStatus = { over: false, check: false };
  private legal: Move[] = [];
  private selected: Square | null = null;
  private notations: string[] = [];
  private firstSide: Side = this.board.side;

  constructor(canvas: HTMLCanvasElement, world: WorldAssets) {
    const element = (id: string) => document.getElementById(id)!;
    this.camera = new BoardCamera(this.timeline);
    this.stage = new Stage(canvas, element('region'), this.camera, this.timeline, () => this.reducedMotion.matches, this.createPiece, world);
    this.markers = new Markers(this.stage.time);
    this.effects.warmUp();
    this.stage.add(createWorld(world, this.stage.time), createAmbience(this.stage.time), this.markers.root, this.pieces.root, this.effects.root);
    this.comic = new ComicText(element('impact'), element('banner'), this.timeline, this.stage.toScreen);
    this.theatre = {
      timeline: this.timeline,
      manga: this.stage.manga,
      camera: this.camera,
      captions: [element('caption-attacker'), element('caption-victim')],
      toScreen: this.stage.toScreen,
    };
    this.hud = new Hud({
      newGame: (opponent) => this.newGame(opponent),
      undo: () => this.undo(),
      toggleTopView: () => this.toggleTopView(),
      openIntro: (open) => this.openIntro(open),
    });
    listenForInput(canvas, this.camera.camera, (sq) => this.tap(sq), (dx, dy) => {
      this.camera.orbit(-dx * ORBIT_SPEED, dy * ORBIT_SPEED);
      this.stage.invalidate();
    });
    this.newGame('human');
    this.camera.intro = 1;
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
    this.starred.clear();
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

  private openIntro(open: boolean): void {
    this.camera.setIntro(open, this.time(open ? INTRO_OPEN_MS : INTRO_LEAVE_MS));
    this.stage.invalidate();
  }

  private toggleTopView(): void {
    this.camera.setTopView(!this.camera.topView, this.time(CAMERA_MS));
    this.updateHud();
    this.stage.invalidate();
  }

  private tap(sq: Square | null): void {
    const skipped = this.timeline.active;
    const inCutscene = this.camera.close > 0 || this.stage.manga.active;
    this.timeline.finish(); // chạm là bỏ qua hoạt ảnh đang chạy
    this.busyUntil = 0;
    this.stage.invalidate();
    if (skipped) this.hurry();
    if (inCutscene) return; // cú chạm này chỉ để bỏ qua cảnh, không phải chọn quân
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
    const attacker = this.board.squares[moveFrom(move)]!;
    const prey = this.board.makeMove(move);
    let length = this.pieces.playMove(
      moveFrom(move), moveTo(move), this.board.squares, this.time(MOVE_MS),
      (mover, victim, from, to, done) =>
        this.playCapture(attacker, prey, {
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
      const { winner } = this.status;
      this.after(length, RESULT_DELAY_MS, () => this.hud.showResult(title, detail, winner));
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
        const now = performance.now();
        this.after(Math.max(0, this.busyUntil - now), Math.max(150, askedAt + MIN_REPLY_MS - now), () => this.play(move));
      },
      () => this.hud.say('Máy gặp trục trặc. Bấm Đi lại rồi đi tiếp nhé.'),
    );
  }

  /** Bỏ mọi việc đang chờ của ván cũ: máy đang nghĩ, nước chưa đi, bảng kết quả chưa hiện. */
  private cancelPending(): void {
    this.ai.cancel();
    this.busyUntil = 0;
    clearTimeout(this.waiting?.timer);
    this.waiting = null;
  }

  /** Làm `run` khi hoạt ảnh còn lại (`animation` ms) xong và nghỉ thêm `pause` ms. */
  private after(animation: number, pause: number, run: () => void): void {
    clearTimeout(this.waiting?.timer);
    const timer = window.setTimeout(() => {
      this.waiting = null;
      run();
    }, animation + pause);
    this.waiting = { timer, run, pause };
  }

  /** Hoạt ảnh vừa bị bỏ qua thì việc đang hẹn cũng làm sớm lên. */
  private hurry(): void {
    if (this.waiting) this.after(0, this.waiting.pause, this.waiting.run);
  }

  /** Cảnh đầy đủ dành cho quân lớn bị ăn và lần đầu mỗi loại quân ra đòn, còn lại diễn ngắn cho đỡ chán. */
  private playCapture(attacker: Piece, prey: Piece, fight: Fight, done: () => void): number {
    const type = pieceType(attacker);
    const big = [4, 5, 6].includes(pieceType(prey));
    const full = !this.camera.topView && (big || !this.starred.has(type));
    if (!full) return playShortScene(this.theatre, attacker, fight, done);
    this.starred.add(type);
    return playFullScene(this.theatre, attacker, prey, fight, done);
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
