import { expect, it, vi } from 'vitest';
import { AiPlayer, type WorkerLike } from '../../src/aiPlayer';
import { START_FEN } from '../../src/engine/types';

function setup() {
  const workers: (WorkerLike & { sent: { id: number }[]; dead: boolean })[] = [];
  const ai = new AiPlayer(() => {
    const w = {
      sent: [] as { id: number }[], dead: false, onmessage: null, onerror: null,
      postMessage: (m: { id: number }) => void w.sent.push(m),
      terminate: () => void (w.dead = true),
    };
    workers.push(w as never);
    return w as never;
  });
  const reply = (i: number, n: number, move: number | null) =>
    workers[i]!.onmessage!.call({} as never, { data: { id: workers[i]!.sent[n]!.id, move } } as never);
  return { ai, workers, reply };
}
const question = { fen: START_FEN, moves: [], level: 'player' as const };

it('trả lời một lần, dùng lại worker cho câu sau', () => {
  const { ai, workers, reply } = setup();
  const onMove = vi.fn();
  ai.ask(question, onMove, vi.fn());
  expect(ai.thinking).toBe(true);
  reply(0, 0, 5);
  reply(0, 0, 5);
  expect(onMove.mock.calls).toEqual([[5]]);
  ai.ask(question, onMove, vi.fn());
  expect(workers).toHaveLength(1);
});

it('huỷ khi đang nghĩ: tắt worker và lời đáp muộn bị bỏ qua', () => {
  const { ai, workers, reply } = setup();
  const onMove = vi.fn();
  ai.ask(question, onMove, vi.fn());
  ai.cancel();
  expect(workers[0]!.dead).toBe(true);
  reply(0, 0, 5);
  ai.ask(question, onMove, vi.fn());
  reply(0, 0, 6);
  expect(onMove).not.toHaveBeenCalled();
  reply(1, 0, 7);
  expect(onMove.mock.calls).toEqual([[7]]);
});

it('worker lỗi thì báo và hỏi lại được', () => {
  const { ai, workers } = setup();
  const onError = vi.fn();
  ai.ask(question, vi.fn(), onError);
  workers[0]!.onerror!.call({} as never, {} as never);
  expect(onError).toHaveBeenCalledOnce();
  expect(ai.thinking).toBe(false);
  ai.ask(question, vi.fn(), onError);
  expect(workers).toHaveLength(2);
});
