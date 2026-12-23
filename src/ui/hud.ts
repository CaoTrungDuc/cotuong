import type { Level } from '../engine/ai';
import type { Side } from '../engine/types';

const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Đối thủ: người ngồi cùng, hoặc máy ở một mức. */
export type Opponent = 'human' | Level;

export interface HudState {
  side: Side;
  thinking: boolean;
  turn: string;
  check: boolean;
  canUndo: boolean;
  topView: boolean;
  finished: boolean;
  /** Ký hiệu từng nước, bắt đầu từ `firstSide`. */
  moves: readonly string[];
  firstSide: Side;
}

/** Phần giao diện HTML quanh bàn cờ. Chỉ hiện dữ liệu, không giữ luật. */
export class Hud {
  private readonly turn = get('turn');
  private readonly check = get('check');
  private readonly toast = get('toast');
  private readonly undo = get<HTMLButtonElement>('undo');
  private readonly top = get<HTMLButtonElement>('top-view');
  private readonly history = get<HTMLOListElement>('history');
  private readonly result = get<HTMLDialogElement>('result');
  private readonly setup = get<HTMLDialogElement>('setup');
  private finished = false;
  private toastTimer = 0;

  constructor(actions: { newGame: (opponent: Opponent) => void; undo: () => void; toggleTopView: () => void }) {
    this.undo.addEventListener('click', actions.undo);
    this.top.addEventListener('click', actions.toggleTopView);

    get('new-game').addEventListener('click', () => this.askNewGame(true));
    get('setup-cancel').addEventListener('click', () => this.setup.close());
    this.setup.querySelector('form')!.addEventListener('submit', (event) => {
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
    this.setup.showModal();
  }

  update(state: HudState): void {
    this.turn.textContent = state.turn;
    this.turn.classList.toggle('thinking', state.thinking);
    this.finished = state.finished;
    this.turn.dataset.side = String(state.side);
    this.check.hidden = !state.check;
    this.undo.disabled = !state.canUndo;
    this.top.setAttribute('aria-pressed', String(state.topView));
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

  showResult(title: string, detail: string): void {
    get('result-title').textContent = title;
    get('result-detail').textContent = detail;
    if (!this.result.open) this.result.showModal();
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
