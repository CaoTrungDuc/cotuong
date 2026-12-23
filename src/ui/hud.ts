import type { Level } from '../engine/ai';
import { pieceSide, pieceType, type Piece, type Side } from '../engine/types';
import { GLYPHS } from '../view/pieces/atlas';
import { SIDE_NAMES } from './messages';

const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Đối thủ: người ngồi cùng, hoặc máy ở một mức. */
export type Opponent = 'human' | Level;
const LEVEL_NAMES: Record<Level, string> = { novice: 'Tập sự', player: 'Kỳ thủ', master: 'Cao thủ' };

/** Quân quý xếp trước trong hàng quân đã ăn. */
const WORTH = [0, 0, 3, 4, 5, 7, 6, 1];

export interface HudState {
  side: Side;
  thinking: boolean;
  turn: string;
  check: boolean;
  canUndo: boolean;
  topView: boolean;
  finished: boolean;
  winner: Side | null;
  /** Ký hiệu từng nước, bắt đầu từ `firstSide`. */
  moves: readonly string[];
  firstSide: Side;
  opponent: Opponent;
  captured: readonly Piece[];
}

/** Phần giao diện HTML quanh bàn cờ. Chỉ hiện dữ liệu, không giữ luật. */
export class Hud {
  private readonly turn = get('turn');
  private readonly players = [get('player-red'), get('player-black')] as const;
  private readonly toast = get('toast');
  private readonly undo = get<HTMLButtonElement>('undo');
  private readonly top = get<HTMLButtonElement>('top-view');
  private readonly history = get<HTMLOListElement>('history');
  private readonly result = get<HTMLDialogElement>('result');
  private readonly setup = get<HTMLDialogElement>('setup');
  private finished = false;
  private toastTimer = 0;

  constructor(private readonly actions: { newGame: (opponent: Opponent) => void; undo: () => void; toggleTopView: () => void; openIntro: (open: boolean) => void }) {
    this.undo.addEventListener('click', actions.undo);
    this.top.addEventListener('click', actions.toggleTopView);
    get('new-game').addEventListener('click', () => this.askNewGame(true));
    get('setup-cancel').addEventListener('click', () => this.setup.close());
    // Đóng bằng nút hay phím Esc đều bay về bàn cờ
    this.setup.addEventListener('close', () => {
      document.body.classList.remove('intro');
      actions.openIntro(false);
    });
    // Lần đầu chưa có ván nào để quay lại
    this.setup.addEventListener('cancel', (event) => {
      if (get('setup-cancel').hidden) event.preventDefault();
    });
    this.setup.querySelector('form')!.addEventListener('submit', (event) => {
      event.preventDefault();
      this.setup.close();
      const mode = new FormData(event.currentTarget as HTMLFormElement).get('mode');
      actions.newGame(mode as Opponent);
    });
    get('result-new').addEventListener('click', () => {
      this.result.close();
      this.askNewGame(true);
    });
    get('result-close').addEventListener('click', () => this.result.close());
  }

  /** Hỏi đối thủ rồi mới bắt đầu. Lần đầu mở game thì chưa có ván nào để quay lại. */
  askNewGame(canCancel: boolean): void {
    get('setup-cancel').hidden = !canCancel;
    get('setup-warning').hidden = this.undo.disabled || !canCancel || this.finished;
    document.body.classList.add('intro');
    if (canCancel) this.actions.openIntro(true);
    this.setup.showModal();
  }

  update(state: HudState): void {
    this.finished = state.finished;
    this.turn.textContent = state.check ? `${state.turn}, đang bị chiếu` : state.turn;
    this.undo.disabled = !state.canUndo;
    this.top.setAttribute('aria-pressed', String(state.topView));
    this.players.forEach((card, side) => this.renderPlayer(card, side as Side, state));
    this.renderHistory(state);
  }

  say(text: string): void {
    this.toast.textContent = text;
    this.toast.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.hush(), 2200);
  }

  hush(): void {
    this.toast.classList.remove('show');
  }

  showResult(title: string, detail: string, winner: Side | null): void {
    const stamp = this.result.querySelector<HTMLElement>('.stamp')!;
    stamp.hidden = winner === null;
    stamp.dataset.side = String(winner);
    stamp.textContent = winner === null ? '' : GLYPHS[1][winner];
    get('result-title').textContent = title;
    get('result-detail').textContent = detail;
    if (!this.result.open) this.result.showModal();
  }

  private renderPlayer(card: HTMLElement, side: Side, state: HudState): void {
    const active = !state.finished && state.side === side;
    const { opponent } = state;
    const name = opponent === 'human' ? `Bên ${SIDE_NAMES[side]}` : side === 0 ? 'Bạn' : `Máy ${LEVEL_NAMES[opponent]}`;
    const status = state.finished
      ? state.winner === null ? 'Hoà' : state.winner === side ? 'Thắng!' : 'Thua'
      : !active ? '' : state.check ? 'Bị chiếu!' : state.thinking ? 'Đang nghĩ' : 'Tới lượt';
    card.classList.toggle('active', active || state.winner === side);
    card.classList.toggle('alarm', active && state.check);
    card.classList.toggle('thinking', active && state.thinking);
    card.querySelector('.name')!.textContent = name;
    card.querySelector('.status')!.textContent = status;

    const taken = state.captured.filter((piece) => pieceSide(piece) !== side);
    taken.sort((a, b) => WORTH[pieceType(b)]! - WORTH[pieceType(a)]!);
    const list = card.querySelector('.taken')!;
    list.replaceChildren(
      ...taken.map((piece) => {
        const chip = document.createElement('li');
        chip.dataset.side = String(pieceSide(piece));
        chip.textContent = GLYPHS[pieceType(piece)][pieceSide(piece)];
        return chip;
      }),
    );
  }

  private renderHistory({ moves, firstSide }: HudState): void {
    // Mỗi dòng là một cặp nước Đỏ và Đen
    const cells: (string | null)[] = firstSide === 0 ? [...moves] : [null, ...moves];
    const rows: HTMLLIElement[] = [];
    for (let i = 0; i < cells.length; i += 2) {
      const row = document.createElement('li');
      for (const side of [0, 1]) {
        const cell = document.createElement('span');
        cell.dataset.side = String(side);
        cell.textContent = cells[i + side] ?? '';
        row.append(cell);
      }
      rows.push(row);
    }
    this.history.replaceChildren(...rows);
    this.history.scrollTo({ top: this.history.scrollHeight, left: this.history.scrollWidth });
  }
}
