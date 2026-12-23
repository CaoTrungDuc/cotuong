import { Group, type Object3D } from 'three';
import { EMPTY, SQUARES, type Piece, type Square } from '../engine/types';
import { easeInOut, type Timeline } from '../fx/timeline';
import { squareX, squareZ } from './layout';

const LIFT = 0.22;

/**
 * Các quân đang hiện trên bàn. Vị trí đúng luôn lấy từ engine;
 * hoạt ảnh chỉ là đoạn đường dẫn tới vị trí đó.
 */
export class PieceLayer {
  readonly root = new Group();
  private readonly at: (Object3D | null)[] = new Array<Object3D | null>(SQUARES).fill(null);
  private readonly pieceOf = new Map<Object3D, Piece>();
  private readonly free = new Map<Piece, Object3D[]>();
  private selected: Square | null = null;

  constructor(
    private readonly create: (piece: Piece) => Object3D,
    private readonly timeline: Timeline,
  ) {}

  /** Đặt lại toàn bộ theo engine, không hoạt ảnh. */
  sync(squares: Uint8Array): void {
    this.timeline.finish();
    this.selected = null;
    this.reconcile(squares);
    for (let sq = 0; sq < SQUARES; sq++) this.place(sq);
  }

  /** Diễn lại một nước engine đã đi. Hoàn nước thì truyền ngược hai ô. */
  playMove(from: Square, to: Square, squares: Uint8Array, duration: number): void {
    this.timeline.finish();
    this.select(null);
    const mover = this.at[from]!;
    const captured = this.at[to] ?? null;
    this.at[from] = null;
    this.at[to] = mover;
    this.reconcile(squares);
    this.place(from);

    const [x0, z0, x1, z1] = [squareX(from), squareZ(from), squareX(to), squareZ(to)];
    const height = 0.35 + 0.06 * Math.hypot(x1 - x0, z1 - z0);
    this.timeline.add(
      duration,
      (t) => {
        const e = easeInOut(t);
        mover.position.set(x0 + (x1 - x0) * e, height * Math.sin(Math.PI * t), z0 + (z1 - z0) * e);
      },
      () => this.place(to),
    );
    if (captured) {
      this.timeline.add(
        duration,
        (t) => captured.scale.setScalar(Math.max(0.001, 1 - Math.max(0, t - 0.6) / 0.4)),
        () => this.release(captured),
      );
    }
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
    const object = this.at[sq];
    if (!object) return;
    this.timeline.finish();
    this.timeline.add(
      duration,
      (t) => {
        object.rotation.z = Math.sin(t * Math.PI * 6) * 0.22 * (1 - t);
      },
      () => this.place(sq),
    );
  }

  private reconcile(squares: Uint8Array): void {
    this.at.forEach((object, sq) => {
      if (object && this.pieceOf.get(object) !== squares[sq]) {
        this.release(object);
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
    const object = this.at[sq];
    if (!object) return;
    object.position.set(squareX(sq), sq === this.selected ? LIFT : 0, squareZ(sq));
    object.rotation.set(0, 0, 0);
    object.scale.setScalar(1);
  }

  private acquire(piece: Piece): Object3D {
    const reused = this.free.get(piece)?.pop();
    if (reused) {
      reused.visible = true;
      return reused;
    }
    const object = this.create(piece);
    this.pieceOf.set(object, piece);
    this.root.add(object);
    return object;
  }

  private release(object: Object3D): void {
    object.visible = false;
    const piece = this.pieceOf.get(object)!;
    const list = this.free.get(piece);
    if (list) list.push(object);
    else this.free.set(piece, [object]);
  }
}
