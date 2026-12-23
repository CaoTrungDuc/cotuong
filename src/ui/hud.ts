import type { Side } from '../engine/types';

const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export interface HudState {
  side: Side;
  turn: string;
  check: boolean;
  canUndo: boolean;
  topView: boolean;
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
  private toastTimer = 0;

  constructor(actions: { newGame: () => void; undo: () => void; toggleTopView: () => void }) {
    this.undo.addEventListener('click', actions.undo);
    this.top.addEventListener('click', actions.toggleTopView);

    const confirm = get<HTMLDialogElement>('confirm-new');
    get('new-game').addEventListener('click', () => {
      if (this.undo.disabled) actions.newGame();
      else confirm.showModal();
    });
    get('confirm-yes').addEventListener('click', () => {
      confirm.close();
      actions.newGame();
    });
    get('confirm-no').addEventListener('click', () => confirm.close());
    get('result-new').addEventListener('click', () => {
      this.result.close();
      actions.newGame();
    });
    get('result-close').addEventListener('click', () => this.result.close());
  }

  update(state: HudState): void {
    this.turn.textContent = state.turn;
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
