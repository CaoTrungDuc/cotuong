import type { AiRequest, AiResponse } from './engine/ai.worker';
import type { Move } from './engine/types';

export type WorkerLike = Pick<Worker, 'postMessage' | 'terminate' | 'onmessage' | 'onerror'>;

const createWorker = (): WorkerLike =>
  new Worker(new URL('./engine/ai.worker.ts', import.meta.url), { type: 'module' });

/** Hỏi nước máy đi qua Web Worker. Mỗi lúc chỉ có một câu hỏi, câu đã huỷ không bao giờ trả lời. */
export class AiPlayer {
  private worker: WorkerLike | null = null;
  private pendingId = 0;
  private lastId = 0;

  constructor(private readonly create: () => WorkerLike = createWorker) {}

  get thinking(): boolean {
    return this.pendingId !== 0;
  }

  ask(question: Omit<AiRequest, 'id'>, onMove: (move: Move) => void, onError: () => void): void {
    this.cancel();
    const id = ++this.lastId;
    this.pendingId = id;
    const fail = () => {
      if (this.pendingId !== id) return;
      this.cancel();
      onError();
    };
    try {
      this.worker ??= this.create();
      this.worker.onmessage = ({ data }: MessageEvent<AiResponse>) => {
        if (data.id !== this.pendingId) return;
        if (data.move === null) return fail();
        this.pendingId = 0;
        onMove(data.move);
      };
      this.worker.onerror = fail;
      this.worker.postMessage({ id, ...question } satisfies AiRequest);
    } catch {
      fail();
    }
  }

  /** Thôi nghĩ ngay. Worker đang tìm nước không nghe được tin nhắn nên phải tắt hẳn. */
  cancel(): void {
    if (!this.thinking) return;
    this.pendingId = 0;
    this.worker?.terminate();
    this.worker = null;
  }
}
