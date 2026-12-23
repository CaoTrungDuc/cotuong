import { Group, Vector3 } from 'three';
import { EMPTY, SQUARES, pieceSide, type Piece, type Side, type Square } from '../engine/types';
import { easeInOut, type Timeline } from '../fx/timeline';
import { squareX, squareZ } from './layout';
import type { PieceActor } from './pieces/actor';

const LIFT = 0.22;

export type FightScene = (mover: PieceActor, victim: PieceActor, from: Vector3, to: Vector3, done: () => void) => number;

/**
 * Các quân đang hiện trên bàn. Vị trí đúng luôn lấy từ engine;
 * hoạt ảnh chỉ là đoạn đường dẫn tới vị trí đó.
 */
export class PieceLayer {
  readonly root = new Group();
  private readonly at: (PieceActor | null)[] = new Array<PieceActor | null>(SQUARES).fill(null);
  private readonly pieceOf = new Map<PieceActor, Piece>();
  private readonly free = new Map<Piece, PieceActor[]>();
  private selected: Square | null = null;
  private worried: Square | null = null;
  /** Tướng thua đang nằm lăn. */
  private fallen: Square | null = null;

  constructor(
    private readonly create: (piece: Piece) => PieceActor,
    private readonly timeline: Timeline,
  ) {}

  /** Đặt lại toàn bộ theo engine, không hoạt ảnh. */
  sync(squares: Uint8Array): void {
    this.timeline.finish();
    this.selected = null;
    this.worried = null;
    this.fallen = null;
    this.reconcile(squares);
    for (let sq = 0; sq < SQUARES; sq++) this.place(sq);
  }

  /**
   * Diễn lại một nước engine đã đi. Hoàn nước thì truyền ngược hai ô.
   * Có quân bị ăn và có `fight` thì để cảnh đó lo đường đi. Trả về độ dài (ms).
   */
  playMove(from: Square, to: Square, squares: Uint8Array, duration: number, fight?: FightScene): number {
    this.timeline.finish();
    this.raise();
    this.select(null);
    const mover = this.at[from]!;
    const captured = this.at[to] ?? null;
    this.at[from] = null;
    this.at[to] = mover;
    this.reconcile(squares);
    this.place(from);

    const start = new Vector3(squareX(from), 0, squareZ(from));
    const end = new Vector3(squareX(to), 0, squareZ(to));
    const done = () => {
      this.place(to);
      if (captured) this.release(captured);
    };
    if (captured && fight && duration > 0) return fight(mover, captured, start, end, done);

    const height = 0.35 + 0.06 * start.distanceTo(end);
    this.timeline.add(
      duration,
      (t) => {
        mover.root.position.lerpVectors(start, end, easeInOut(t));
        mover.root.position.y = height * Math.sin(Math.PI * t);
        // Rún xuống lúc chạm bàn
        const land = Math.max(0, (t - 0.82) / 0.18);
        mover.root.scale.set(1, 1 - 0.14 * Math.sin(Math.PI * land), 1);
      },
      done,
    );
    return duration;
  }

  /** Hết ván: Tướng thua ngã lăn, phe thắng nhún nhảy ăn mừng. */
  celebrate(winner: Side, king: Square | null, duration: number): void {
    const crowd: { actor: PieceActor; sq: Square }[] = [];
    this.at.forEach((actor, sq) => {
      if (actor && pieceSide(this.pieceOf.get(actor)!) === winner) crowd.push({ actor, sq });
    });
    this.worry(null);
    this.fallen = king;
    this.timeline.add(
      duration,
      (t) => {
        crowd.forEach(({ actor: { root } }, i) => {
          const hop = Math.abs(Math.sin(Math.PI * (t * 5 + (i % 3) / 3)));
          root.position.y = 0.32 * hop * Math.min(1, (1 - t) * 6);
          root.rotation.y = 0.35 * Math.sin(t * 16 + i) * (1 - t);
        });
        if (king !== null) this.topple(king, Math.min(1, t / 0.45));
      },
      () => {
        for (const { sq } of crowd) this.place(sq);
        if (king !== null) this.place(king);
      },
    );
  }

  /** Dựng Tướng dậy, như khi đi lại hoặc nhìn từ trên. */
  raise(): void {
    const sq = this.fallen;
    this.fallen = null;
    if (sq !== null) this.place(sq);
  }

  /** `t` 0 đang đứng, 1 nằm lăn; nảy nhẹ khi chạm bàn. */
  private topple(sq: Square, t: number): void {
    const actor = this.at[sq];
    if (!actor) return;
    const fall = t < 0.7 ? (t / 0.7) ** 2 : 1 - 0.12 * Math.sin((Math.PI * (t - 0.7)) / 0.3);
    actor.root.rotation.z = -1.42 * fall;
    actor.root.position.set(squareX(sq) - 0.3 * fall, 0.44 * fall, squareZ(sq));
    actor.setFace('dizzy');
  }

  /** Tướng đang bị chiếu thì hoảng, các quân khác bình thường. */
  worry(sq: Square | null): void {
    const previous = this.worried;
    this.worried = sq;
    for (const s of [previous, sq]) if (s !== null) this.at[s]?.setFace(s === sq ? 'panic' : 'normal');
  }

  /** Nhấc quân đang chọn lên một chút. */
  select(sq: Square | null): void {
    const previous = this.selected;
    this.selected = sq;
    if (previous !== null) this.place(previous);
    if (sq !== null) this.place(sq);
  }

  /** Quân lắc đầu khi nước đi sai. */
  shake(sq: Square, duration: number): void {
    const actor = this.at[sq];
    if (!actor) return;
    this.timeline.finish();
    this.timeline.add(
      duration,
      (t) => {
        actor.root.rotation.z = Math.sin(t * Math.PI * 6) * 0.22 * (1 - t);
      },
      () => this.place(sq),
    );
  }

  private reconcile(squares: Uint8Array): void {
    this.at.forEach((actor, sq) => {
      if (actor && this.pieceOf.get(actor) !== squares[sq]) {
        this.release(actor);
        this.at[sq] = null;
      }
    });
    squares.forEach((piece, sq) => {
      if (piece !== EMPTY && !this.at[sq]) {
        this.at[sq] = this.acquire(piece);
        this.place(sq);
      }
    });
  }

  /** Đưa quân ở ô này về đúng tư thế nghỉ. */
  private place(sq: Square): void {
    const actor = this.at[sq];
    if (!actor) return;
    const { root } = actor;
    root.position.set(squareX(sq), sq === this.selected ? LIFT : 0, squareZ(sq));
    root.rotation.set(0, 0, 0);
    root.scale.setScalar(1);
    actor.setFace(sq === this.worried ? 'panic' : 'normal');
    if (sq === this.fallen) this.topple(sq, 1);
  }

  private acquire(piece: Piece): PieceActor {
    const reused = this.free.get(piece)?.pop();
    if (reused) {
      reused.root.visible = true;
      return reused;
    }
    const actor = this.create(piece);
    this.pieceOf.set(actor, piece);
    this.root.add(actor.root);
    return actor;
  }

  private release(actor: PieceActor): void {
    actor.root.visible = false;
    const piece = this.pieceOf.get(actor)!;
    const list = this.free.get(piece);
    if (list) list.push(actor);
    else this.free.set(piece, [actor]);
  }
}
