import { Board } from './engine/board';
import { generateLegalMoves } from './engine/moves';
import { getStatus } from './engine/rules';
import { BLACK, RED, type Move, type Side } from './engine/types';
import { OPPONENTS, type Opponent } from './ui/messages';

const GAME_KEY = 'co-tuong.game';
const SETTINGS_KEY = 'co-tuong.settings';

export type Motion = 'full' | 'short' | 'off';
export interface Settings {
  sound: boolean;
  motion: Motion;
  /** Lựa chọn lần trước ở màn hình chào. */
  opponent: Opponent;
  side: Side;
  /** Số cảnh ăn quân đã được nhắc "Chạm để bỏ qua". */
  taught: number;
}
export interface SavedGame {
  fen: string;
  moves: Move[];
  opponent: Opponent;
  side: Side;
}

// Trình duyệt có thể cấm lưu (ẩn danh, trang nhúng). Khi đó game vẫn chạy, chỉ là không nhớ gì.
function read(key: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    return typeof value === 'object' ? (value as Record<string, unknown> | null) : null;
  } catch {
    return null;
  }
}
function write(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Không lưu được thì thôi
  }
}

const asSide = (value: unknown): Side => (value === BLACK ? BLACK : RED);
const isOpponent = (value: unknown): value is Opponent => OPPONENTS.includes(value as Opponent);

export function loadSettings(): Settings {
  const raw = read(SETTINGS_KEY) ?? {};
  return {
    sound: raw.sound !== false,
    motion: raw.motion === 'short' || raw.motion === 'off' ? raw.motion : 'full',
    opponent: isOpponent(raw.opponent) ? raw.opponent : 'beginner',
    side: asSide(raw.side),
    taught: typeof raw.taught === 'number' ? raw.taught : 0,
  };
}
export const saveSettings = (settings: Settings): void => write(SETTINGS_KEY, settings);

export const saveGame = (game: SavedGame | null): void => write(GAME_KEY, game && { v: 1, ...game });

/** Ván đang dở, đã đi lại từng nước để chắc là hợp lệ. Hỏng, chưa đi nước nào hoặc đã xong thì null. */
export function loadGame(): (SavedGame & { board: Board }) | null {
  const raw = read(GAME_KEY);
  if (raw?.v !== 1 || typeof raw.fen !== 'string' || !Array.isArray(raw.moves) || raw.moves.length === 0 || !isOpponent(raw.opponent)) return null;
  try {
    const board = Board.fromFen(raw.fen);
    for (const move of raw.moves as Move[]) {
      if (!generateLegalMoves(board).includes(move)) return null;
      board.makeMove(move);
    }
    if (getStatus(board).over) return null;
    return { fen: raw.fen, moves: raw.moves as Move[], opponent: raw.opponent, side: asSide(raw.side), board };
  } catch {
    return null;
  }
}
