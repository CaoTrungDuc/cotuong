import { Board } from './engine/board';
import { explainIllegal, explainStuck } from './engine/explain';
import { generateLegalMoves } from './engine/moves';
import { formatMove } from './engine/notation';
import { getStatus, type GameStatus } from './engine/rules';
import {
  EMPTY, START_FEN, makeMoveCode, moveFrom, moveTo, pieceSide, pieceType,
  type Move, type Side, type Square,
} from './engine/types';
import { Timeline } from './fx/timeline';
import { Hud } from './ui/hud';
import { SIDE_NAMES, reasonText, resultText, turnText } from './ui/messages';
import { createBoardMesh } from './view/boardMesh';
import { BoardCamera } from './view/camera';
import { listenForTaps } from './view/input';
import { Markers } from './view/markers';
import { PieceLayer } from './view/pieceLayer';
import { createDiscFactory } from './view/pieces/disc';
import { Stage } from './view/scene';

const MOVE_MS = 280;
const SHAKE_MS = 420;
const CAMERA_MS = 450;

/** Nối engine với view và ui. Engine luôn đi trước, view chỉ diễn lại. */
export class Game {
  board = Board.fromFen(START_FEN);
  readonly camera: BoardCamera;
  private readonly timeline = new Timeline();
  private readonly pieces = new PieceLayer(createDiscFactory(), this.timeline);
  private readonly markers = new Markers();
  private readonly stage: Stage;
  private readonly hud: Hud;
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  private status: GameStatus = { over: false, check: false };
  private legal: Move[] = [];
  private selected: Square | null = null;
  private notations: string[] = [];
  private firstSide: Side = this.board.side;

  constructor(canvas: HTMLCanvasElement) {
    this.camera = new BoardCamera(this.timeline);
    this.stage = new Stage(canvas, this.camera, this.timeline);
    this.stage.add(createBoardMesh(), this.markers.root, this.pieces.root);
    this.hud = new Hud({
      newGame: () => this.newGame(),
      undo: () => this.undo(),
      toggleTopView: () => this.toggleTopView(),
    });
    listenForTaps(canvas, this.camera.camera, (sq) => this.tap(sq));
    this.newGame();
  }

  newGame(fen: string = START_FEN): void {
    this.board = Board.fromFen(fen);
    this.firstSide = this.board.side;
    this.notations = [];
    this.pieces.sync(this.board.squares);
    this.hud.hush();
    this.refresh();
  }

  undo(): void {
    if (this.board.history.length === 0) return;
    const move = this.board.undoMove();
    this.notations.pop();
    this.pieces.playMove(moveTo(move), moveFrom(move), this.board.squares, this.time(MOVE_MS));
    this.hud.hush();
    this.refresh();
  }

  private toggleTopView(): void {
    this.camera.setTopView(!this.camera.topView, this.time(CAMERA_MS));
    this.updateHud();
    this.stage.invalidate();
  }

  private tap(sq: Square | null): void {
    this.timeline.finish(); // chạm là bỏ qua hoạt ảnh đang chạy
    this.stage.invalidate();
    if (this.status.over) return;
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
    this.board.makeMove(move);
    this.pieces.playMove(moveFrom(move), moveTo(move), this.board.squares, this.time(MOVE_MS));
    this.hud.hush();
    this.refresh();
    if (this.status.over) {
      const { title, detail } = resultText(this.status);
      this.hud.showResult(title, detail);
    }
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
    const last = this.board.history.at(-1);
    this.markers.showLastMove(last ? [moveFrom(last.move), moveTo(last.move)] : []);
    this.updateHud();
  }

  private updateHud(): void {
    this.hud.update({
      side: this.board.side,
      turn: this.status.over ? resultText(this.status).title : turnText(this.board.side),
      check: !this.status.over && this.status.check,
      canUndo: this.board.history.length > 0,
      topView: this.camera.topView,
      moves: this.notations,
      firstSide: this.firstSide,
    });
  }

  private time(ms: number): number {
    return this.reducedMotion.matches ? 0 : ms;
  }
}
