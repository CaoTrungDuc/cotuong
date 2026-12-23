import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Board } from '../src/engine/board';
import { generateLegalMoves } from '../src/engine/moves';
import { START_FEN } from '../src/engine/types';
import { loadGame, loadSettings, saveGame } from '../src/storage';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
});

describe('Lưu ván', () => {
  const played = () => {
    const board = Board.fromFen(START_FEN);
    for (let i = 0; i < 6; i++) board.makeMove(generateLegalMoves(board)[i * 3]!);
    return board;
  };

  it('mở lại đúng thế cờ đang dở', () => {
    const board = played();
    saveGame({ fen: START_FEN, moves: board.history.map((h) => h.move), opponent: 'player', side: 1 });
    const loaded = loadGame()!;
    expect(loaded.board.toFen()).toBe(board.toFen());
    expect(loaded).toMatchObject({ opponent: 'player', side: 1 });
  });

  it('bỏ qua dữ liệu hỏng', () => {
    expect(loadGame()).toBeNull();
    for (const bad of ['{', 'null', '5', '{"v":1}', JSON.stringify({ v: 1, fen: START_FEN, moves: [1], opponent: 'player' }), JSON.stringify({ v: 1, fen: 'x', moves: [1], opponent: 'player' })]) {
      store.set('co-tuong.game', bad);
      expect(loadGame()).toBeNull();
    }
  });

  it('không có chỗ lưu thì vẫn có cài đặt mặc định', () => {
    vi.stubGlobal('localStorage', { getItem() { throw new Error('cấm'); } });
    expect(loadSettings()).toMatchObject({ sound: true, motion: 'full', opponent: 'beginner' });
  });
});
