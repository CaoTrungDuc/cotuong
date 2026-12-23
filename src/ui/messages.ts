import type { Level } from '../engine/ai';
import type { IllegalReason } from '../engine/explain';
import type { GameStatus } from '../engine/rules';
import { BLACK, RED, type PieceType, type Side } from '../engine/types';

export const SIDE_NAMES = ['Đỏ', 'Đen'] as const;

/** Đối thủ: người ngồi cùng, hoặc máy ở một mức. */
export type Opponent = 'human' | Level;
export const OPPONENTS: readonly Opponent[] = ['beginner', 'novice', 'player', 'master', 'human'];
const LEVEL_NAMES: Record<Level, string> = { beginner: 'Mới chơi', novice: 'Tập sự', player: 'Kỳ thủ', master: 'Cao thủ' };

/** Tên người cầm quân. `mine`: bên của người chơi khi đấu với máy. */
export function playerName(side: Side, opponent: Opponent, mine: Side): string {
  if (opponent === 'human') return `Bên ${SIDE_NAMES[side]}`;
  return side === mine ? 'Bạn' : `Máy ${LEVEL_NAMES[opponent]}`;
}

const SHAPES: Record<PieceType, string> = {
  1: 'Tướng chỉ đi 1 ô ngang hoặc dọc.',
  2: 'Sĩ chỉ đi chéo 1 ô.',
  3: 'Tượng phải đi chéo đúng 2 ô.',
  4: 'Mã đi 1 ô thẳng rồi 1 ô chéo.',
  5: 'Xe chỉ đi thẳng.',
  6: 'Pháo chỉ đi thẳng.',
  7: 'Tốt mỗi lần chỉ đi 1 ô.',
};

const REASONS: Record<Exclude<IllegalReason, 'shape' | 'ownPiece'>, string> = {
  pathBlocked: 'Có quân chặn đường.',
  horseBlocked: 'Mã bị cản chân.',
  elephantBlocked: 'Tượng bị chặn ở giữa đường chéo.',
  elephantRiver: 'Tượng không được qua sông.',
  outsidePalace: 'Tướng và Sĩ không được ra khỏi cung.',
  cannonNoScreen: 'Pháo cần nhảy qua một quân mới ăn được.',
  cannonManyScreens: 'Pháo chỉ nhảy qua đúng một quân.',
  pawnBackward: 'Tốt không bao giờ lùi.',
  pawnSideways: 'Tốt qua sông rồi mới được đi ngang.',
  kingsFacing: 'Hai Tướng không được nhìn thẳng mặt nhau.',
  stillInCheck: 'Đang bị chiếu, phải đỡ chiếu trước.',
  exposesKing: 'Đi vậy Tướng mình sẽ bị chiếu.',
};

export function reasonText(reason: IllegalReason | 'noMoves', type: PieceType): string {
  if (reason === 'noMoves') return 'Quân này đang kẹt, chưa đi được.';
  if (reason === 'shape' || reason === 'ownPiece') return SHAPES[type];
  return REASONS[reason];
}

export function turnText(side: Side): string {
  return `Lượt ${SIDE_NAMES[side]}`;
}

/** Kết ván, gọi tên theo ngôi của người chơi khi đấu với máy. */
export function resultText(status: GameStatus & { over: true }, opponent: Opponent, mine: Side): { title: string; detail: string } {
  if (status.winner === null) {
    return {
      title: 'Hoà cờ',
      detail: status.reason === 'repetition' ? 'Thế cờ lặp lại 3 lần.' : '120 nước liền không ăn quân nào.',
    };
  }
  const loser = playerName(status.winner === RED ? BLACK : RED, opponent, mine);
  const detail = {
    checkmate: `${loser} bị chiếu bí.`,
    stalemate: `${loser} hết nước đi.`,
    perpetualCheck: `${loser} chiếu dai lặp lại 3 lần nên bị xử thua.`,
  }[status.reason];
  if (opponent === 'human') return { title: `${SIDE_NAMES[status.winner]} thắng!`, detail };
  return { title: status.winner === mine ? 'Bạn thắng!' : 'Bạn thua rồi', detail };
}

/** Nhắc trước khi thế cờ lặp đủ 3 lần. */
export function repetitionText(loser: Side | 'draw', opponent: Opponent, mine: Side): string {
  if (loser === 'draw') return 'Thế cờ đã lặp 2 lần, thêm lần nữa là hoà.';
  return `Chiếu lặp 2 lần rồi, thêm lần nữa là ${playerName(loser, opponent, mine).replace('Bạn', 'bạn').replace('Bên', 'bên').replace('Máy', 'máy')} thua.`;
}
