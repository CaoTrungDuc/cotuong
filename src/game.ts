import { AiPlayer } from './aiPlayer';
import { Board } from './engine/board';
import { explainIllegal, explainStuck } from './engine/explain';
import { checkersOf, generateLegalMoves } from './engine/moves';
import { PIECE_NAMES, formatMove } from './engine/notation';
import { getStatus, nearRepetition, type GameStatus } from './engine/rules';
import {
  COLS, EMPTY, RED, ROWS, START_FEN, colOf, makeMoveCode, moveFrom, moveTo, opposite, pieceSide, pieceType, rowOf, square,
  type Move, type Piece, type PieceType, type Side, type Square,
} from './engine/types';
import { Audio } from './fx/audio';
import type { Fight } from './fx/attacks';
import { ComicText } from './fx/comicText';
import { playFullScene, playShortScene, type Theatre } from './fx/cutscene';
import { EffectPool } from './fx/effects';
import { Timeline } from './fx/timeline';
import { loadGame, loadSettings, saveGame, saveSettings, type Settings } from './storage';
import { Hud } from './ui/hud';
import { SIDE_NAMES, playerName, reasonText, repetitionText, resultText, turnText, type Opponent } from './ui/messages';
import { createAmbience } from './view/ambience';
import { BoardCamera } from './view/camera';
import { listenForInput } from './view/input';
import { isFlipped, setFlipped } from './view/layout';
import { Markers } from './view/markers';
import { PieceLayer } from './view/pieceLayer';
import { pickSquare } from './view/picking';
import { createPieceFactory } from './view/pieces/factory';
import { Stage } from './view/scene';
import { boardTurn, createWorld, festivity, type WorldAssets } from './view/world';

const MOVE_MS = 320;
const CHECK_MS = 700;
const MATE_MS = 1500;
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
/** Nhắc "Chạm để bỏ qua" ở chừng này cảnh đầu tiên. */
const TEACH_SCENES = 2;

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
  private readonly audio = new Audio();
  private readonly settings: Settings = loadSettings();
  /** Thời điểm hoạt ảnh của nước vừa đi kết thúc, nếu không bị bỏ qua. */
  private busyUntil = 0;
  /** Việc hẹn làm sau khi hoạt ảnh xong: máy đi, hoặc hiện kết quả. */
  private waiting: { timer: number; run: () => void; pause: number } | null = null;
  /** Loại quân đã có cảnh ăn đầy đủ trong ván này. */
  private readonly starred = new Set<PieceType>();
  private opponent: Opponent = 'human';
  private startFen = START_FEN;
  /** Bên của người chơi khi đấu với máy. */
  private mine: Side = RED;
  /** Đang ở màn hình chào: máy không nghĩ, không việc hẹn nào chạy. */
  private paused = true;
  /** Ván đã xong mà bảng kết quả chưa hiện. */
  private resultDue = false;
  /** Ô đang trỏ khi chơi bằng bàn phím, null khi dùng chạm hoặc chuột. */
  private cursor: Square | null = null;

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
      newGame: (opponent, side) => this.newGame(opponent, START_FEN, side),
      rematch: () => this.newGame(this.opponent, this.startFen, this.mine),
      undo: () => this.undo(),
      toggleTopView: () => this.toggleTopView(),
      openIntro: (open) => this.openIntro(open),
      hint: () => this.hint(),
      turnBoard: () => this.seat(!isFlipped()),
      settings: (change) => this.configure(change),
    }, this.settings);
    this.audio.enabled = this.settings.sound;
    for (const type of ['pointerdown', 'keydown'] as const) addEventListener(type, () => this.audio.unlock());
    listenForInput(canvas, this.camera.camera, (ray) => {
      this.point(null);
      this.tap(pickSquare(ray, this.board.squares, this.quietTargets, this.camera.topness > 0.5));
    }, (dx, dy) => {
      this.camera.orbit(-dx * ORBIT_SPEED, dy * ORBIT_SPEED);
      this.stage.invalidate();
    });
    canvas.addEventListener('keydown', (event) => this.boardKey(event));
    addEventListener('keydown', (event) => this.shortcut(event));
    canvas.addEventListener('blur', () => this.point(null));

    this.camera.intro = 1;
    this.restore();
    this.hud.askNewGame(this.board.history.length > 0);
  }

  /** Đang tới lượt máy, kể cả lúc máy đã nghĩ xong nhưng chưa đi. */
  get aiTurn(): boolean {
    return this.opponent !== 'human' && !this.status.over && this.board.side !== this.mine;
  }

  /** Các ô trống mà quân đang chọn đi tới được. */
  private get quietTargets(): Square[] {
    return this.legal.filter((m) => moveFrom(m) === this.selected && this.board.squares[moveTo(m)] === EMPTY).map(moveTo);
  }

  /** Chờ shader sẵn sàng để cảnh ăn quân đầu tiên không khựng. */
  ready(): Promise<void> {
    return this.stage.compile();
  }

  newGame(opponent: Opponent, fen: string = START_FEN, side: Side = RED): void {
    this.cancelPending();
    this.paused = false;
    this.mine = opponent === 'human' ? RED : side;
    setFlipped(this.mine !== RED);
    boardTurn.value = isFlipped() ? 1 : 0;
    this.opponent = opponent;
    this.startFen = fen;
    this.board = Board.fromFen(fen);
    this.firstSide = this.board.side;
    this.notations = [];
    this.starred.clear();
    this.pieces.sync(this.board.squares);
    this.hud.hush();
    this.refresh();
    this.save();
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
    } while (this.opponent !== 'human' && this.board.side !== this.mine && this.board.history.length > 0);
    this.audio.play('place', this.time(MOVE_MS));
    this.hud.hush();
    this.refresh();
    this.save();
    this.letAiMove();
  }

  /** Mở lại ván đang dở từ lần trước, nếu có. */
  private restore(): void {
    const saved = loadGame();
    if (saved) {
      const { board, fen, moves, opponent, side } = saved;
      this.newGame(opponent, fen, side);
      this.notations = [];
      for (const move of moves) {
        this.notations.push(formatMove(this.board, move));
        this.board.makeMove(move);
      }
      this.pieces.sync(board.squares);
      this.refresh();
      this.save();
    } else {
      this.newGame('human');
    }
    this.cancelPending();
  }

  private save(): void {
    const { board, opponent, startFen, mine, status } = this;
    const moves = board.history.map((entry) => entry.move);
    saveGame(moves.length === 0 || status.over ? null : { fen: startFen, moves, opponent, side: mine });
  }

  private configure(change: Partial<Settings>): void {
    Object.assign(this.settings, change);
    saveSettings(this.settings);
    this.audio.enabled = this.settings.sound;
    if (change.sound === false) this.audio.hush();
    if (change.sound) this.audio.play('place');
  }

  /** Đổi phía ngồi mà vẫn giữ nguyên ván. */
  private seat(flipped: boolean): void {
    this.skip();
    setFlipped(flipped);
    boardTurn.value = flipped ? 1 : 0;
    this.pieces.sync(this.board.squares);
    this.refresh();
    this.stage.invalidate();
  }

  /** Vào màn hình chào thì ván dừng hẳn. Quay lại thì máy nghĩ tiếp, hoặc hiện nốt bảng kết quả. */
  private openIntro(open: boolean): void {
    if (open) {
      this.timeline.finish();
      this.audio.hush();
      const { resultDue } = this;
      this.cancelPending();
      this.resultDue = resultDue;
      this.select(null);
      this.paused = true;
    } else if (this.paused) {
      this.paused = false;
      if (this.resultDue) this.after(this.time(INTRO_LEAVE_MS), 0, () => this.showResult());
      this.letAiMove();
    }
    this.camera.setIntro(open, this.time(open ? INTRO_OPEN_MS : INTRO_LEAVE_MS));
    this.stage.invalidate();
  }

  private toggleTopView(): void {
    this.pieces.raise();
    this.camera.setTopView(!this.camera.topView, this.time(CAMERA_MS));
    this.updateHud();
    this.stage.invalidate();
  }

  /** Bỏ qua hoạt ảnh đang chạy, nếu có. Việc hẹn sau hoạt ảnh thì làm sớm lên. */
  private skip(): void {
    const skipped = this.timeline.active;
    this.timeline.finish();
    this.busyUntil = 0;
    this.stage.invalidate();
    if (!skipped) return;
    this.audio.hush();
    this.hurry();
  }

  private boardKey(event: KeyboardEvent): void {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (step) {
      event.preventDefault();
      if (this.cursor === null) return this.point(this.selected ?? this.board.kingSquare(this.board.side));
      // Bàn đang xoay ngược thì mũi tên vẫn theo hướng nhìn
      const facing = isFlipped() ? -1 : 1;
      const col = colOf(this.cursor) + step[0]! * facing;
      const row = rowOf(this.cursor) + step[1]! * facing;
      if (col >= 0 && col < COLS && row >= 0 && row < ROWS) this.point(square(col, row));
    } else if ((event.key === 'Enter' || event.key === ' ') && this.cursor !== null) {
      event.preventDefault();
      this.tap(this.cursor);
    } else if (event.key === 'Escape') {
      this.select(null);
    }
  }

  private shortcut(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || this.hud.dialogOpen) return;
    const act = { u: () => this.undo(), t: () => this.toggleTopView(), g: () => this.hint() }[event.key.toLowerCase()];
    act?.();
  }

  private point(sq: Square | null): void {
    if (this.cursor === sq) return;
    this.cursor = sq;
    this.markers.showCursor(sq);
    this.stage.invalidate();
    if (sq === null) return;
    const piece = this.board.squares[sq]!;
    const what = piece === EMPTY ? 'Trống' : `${PIECE_NAMES[pieceType(piece)]} ${SIDE_NAMES[pieceSide(piece)]}`;
    const marked = this.selected !== null && this.legal.includes(makeMoveCode(this.selected, sq)) ? (piece === EMPTY ? ', đi được' : ', ăn được') : '';
    this.hud.speak(`${what}, cột ${colOf(sq) + 1} hàng ${rowOf(sq) + 1}${marked}`);
  }

  /** Nhờ máy mức Kỳ thủ chỉ một nước cho bên đang đi. */
  private hint(): void {
    if (!this.canHint) return;
    this.skip();
    this.select(null);
    const asked = this.board.key;
    this.hud.say('Đang tìm nước hay...', 4000);
    this.ai.ask(
      { fen: this.startFen, moves: this.board.history.map((entry) => entry.move), level: 'player' },
      (move) => {
        if (this.board.key !== asked || this.paused) return;
        this.select(moveFrom(move));
        this.markers.showHint([moveFrom(move), moveTo(move)]);
        this.hud.say(`Thử ${formatMove(this.board, move)} xem.`, 4000);
      },
      () => this.hud.say('Chưa nghĩ ra nước nào, thử lại nhé.'),
    );
  }

  private get canHint(): boolean {
    return !this.status.over && !this.aiTurn;
  }

  private tap(sq: Square | null): void {
    const inCutscene = this.camera.close > 0 || this.stage.manga.active;
    this.skip(); // chạm là bỏ qua hoạt ảnh đang chạy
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
      this.refuse(sq, this.opponent === 'human' ? `Đang tới lượt ${SIDE_NAMES[this.board.side]}.` : 'Đó là quân của máy.');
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
    this.audio.play('lift');
    this.select(sq);
  }

  private refuse(sq: Square, text: string): void {
    this.audio.play('wrong');
    this.pieces.shake(sq, this.time(SHAKE_MS));
    this.hud.say(text);
    this.stage.invalidate();
  }

  private play(move: Move): void {
    this.ai.cancel(); // có thể đang tìm gợi ý
    this.notations.push(formatMove(this.board, move));
    const { side } = this.board;
    const attacker = this.board.squares[moveFrom(move)]!;
    const prey = this.board.makeMove(move);
    let length = this.pieces.playMove(
      moveFrom(move), moveTo(move), this.board.squares, this.time(MOVE_MS),
      this.settings.motion === 'off' ? undefined : (mover, victim, from, to, done) =>
        this.playCapture(attacker, prey, {
          mover, victim, from, to, side,
          timeline: this.timeline,
          effects: this.effects,
          shout: (text, at, delay, duration) => this.comic.shout(text, side, at, delay, duration),
          shake: (strength, delay, duration) => this.camera.shake(strength, delay, duration),
          sound: (name, delay) => this.audio.play(name, delay),
        }, done),
    );
    if (prey === EMPTY || length <= MOVE_MS) this.audio.play('place', length);
    this.hud.hush();
    this.refresh();
    this.save();
    const still = this.reducedMotion.matches;
    if (!this.status.over && this.status.check) {
      this.audio.play('check', length);
      this.comic.announce('CHIẾU!', length, CHECK_MS, still);
      length += CHECK_MS;
    }
    if (this.status.over) length += this.playEnding(this.status, length, still);
    this.busyUntil = performance.now() + length;
    if (this.status.over) this.after(length, RESULT_DELAY_MS, () => this.showResult());
    this.letAiMove();

    const loop = this.status.over ? null : nearRepetition(this.board);
    if (loop !== null) this.hud.say(repetitionText(loop, this.opponent, this.mine), length + 4500);
  }

  /** Cảnh hết ván: chiếu bí thì có dải chữ, Tướng thua ngã lăn, phe thắng ăn mừng. */
  private playEnding(status: GameStatus & { over: true }, delay: number, still: boolean): number {
    const { winner, reason } = status;
    this.resultDue = true;
    if (winner === null) {
      this.audio.play('draw', delay);
      return 0;
    }
    const lost = this.opponent !== 'human' && winner !== this.mine;
    this.audio.play('mate', delay);
    this.audio.play(lost ? 'lose' : 'win', delay + 1100);
    if (reason === 'checkmate') this.comic.announce('CHIẾU BÍ!', delay, still ? CHECK_MS : MATE_MS, still);
    if (still) return reason === 'checkmate' ? CHECK_MS : 0;
    const king = this.camera.topView ? null : this.board.kingSquare(opposite(winner));
    this.timeline.add(delay, () => {}, () => this.pieces.celebrate(winner, king, MATE_MS));
    return MATE_MS;
  }

  private showResult(): void {
    if (!this.status.over) return;
    this.resultDue = false;
    const { opponent, mine, board, status } = this;
    const { winner } = status;
    const taken = (side: Side) => board.history.filter(({ captured }) => captured !== EMPTY && pieceSide(captured) !== side).length;
    const tally = [mine, opposite(mine)].map((side) => `${playerName(side, opponent, mine)} ăn ${taken(side)} quân`).join(', ');
    const won = opponent === 'human' || winner === null ? null : winner === mine;
    this.hud.showResult({ ...resultText(status, opponent, mine), tally: `${board.history.length} nước. ${tally}.`, winner, won });
    festivity.value = winner !== null && won !== false ? 1 : 0;
  }

  private letAiMove(): void {
    if (!this.aiTurn || this.opponent === 'human' || this.paused) return;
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
    this.resultDue = false;
    festivity.value = 0;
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
    const full = this.settings.motion === 'full' && !this.camera.topView && (big || !this.starred.has(type));
    if (!full) return playShortScene(this.theatre, attacker, fight, done);
    this.starred.add(type);
    const teach = this.settings.taught < TEACH_SCENES;
    document.body.classList.toggle('teach', teach);
    if (teach) this.configure({ taught: this.settings.taught + 1 });
    return playFullScene(this.theatre, attacker, prey, fight, done);
  }

  private select(sq: Square | null): void {
    this.selected = sq;
    this.pieces.select(sq);
    this.markers.showHint([]);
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
    const { side } = this.board;
    const king = this.board.kingSquare(side);
    this.pieces.worry(this.status.over || !this.status.check ? null : king);
    const checkers = checkersOf(this.board, side);
    this.markers.showCheck(checkers.length > 0 ? [king, ...checkers] : []);
    const last = this.board.history.at(-1);
    this.markers.showLastMove(last ? moveFrom(last.move) : null, last ? moveTo(last.move) : null);
    this.markers.showCursor(this.cursor);
    this.updateHud();
  }

  private updateHud(): void {
    const { status, board, opponent } = this;
    const over = status.over;
    this.hud.update({
      side: over ? (status.winner ?? board.side) : board.side,
      turn: over ? resultText(status, opponent, this.mine).title : this.aiTurn ? 'Máy đang nghĩ' : turnText(board.side),
      thinking: this.aiTurn,
      finished: over,
      winner: over ? status.winner : null,
      check: !over && status.check,
      canUndo: board.history.length > 0,
      topView: this.camera.topView,
      moves: this.notations,
      firstSide: this.firstSide,
      opponent,
      mine: this.mine,
      flipped: isFlipped(),
      canHint: this.canHint,
      spoken: this.notations.length === 0 ? '' : `${playerName(opposite(board.side), opponent, this.mine)} vừa đi ${this.notations.at(-1)}`,
      captured: board.history.map((entry) => entry.captured).filter((piece) => piece !== EMPTY),
    });
  }

  private time(ms: number): number {
    return this.reducedMotion.matches ? 0 : ms;
  }
}
