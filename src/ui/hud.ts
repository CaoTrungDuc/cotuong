import { pieceSide, pieceType, type Piece, type Side } from '../engine/types';
import { GLYPHS } from '../view/pieces/atlas';
import type { Motion, Settings } from '../storage';
import { playerName, type Opponent } from './messages';

const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Mở hộp thoại mà chưa trỏ vào nút nào, kẻo viền tiêu điểm nằm ở nút không ai chọn. */
const show = (dialog: HTMLDialogElement) => {
  dialog.showModal();
  dialog.focus();
};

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
  /** Bên của người chơi khi đấu với máy. */
  mine: Side;
  /** Đen đang ngồi phía người xem. */
  flipped: boolean;
  /** Tới lượt người chơi nên xin gợi ý được. */
  canHint: boolean;
  /** Nước vừa đi, đọc cho trình đọc màn hình. */
  spoken: string;
  captured: readonly Piece[];
}

export interface HudActions {
  newGame(opponent: Opponent, side: Side): void;
  rematch(): void;
  undo(): void;
  hint(): void;
  toggleTopView(): void;
  turnBoard(): void;
  openIntro(open: boolean): void;
  settings(change: Partial<Settings>): void;
}

/** Phần giao diện HTML quanh bàn cờ. Chỉ hiện dữ liệu, không giữ luật. */
export class Hud {
  private readonly turn = get('turn');
  private readonly players = [get('player-red'), get('player-black')] as const;
  private readonly toast = get('toast');
  private readonly undo = get<HTMLButtonElement>('undo');
  private readonly top = get<HTMLButtonElement>('top-view');
  private readonly hint = get<HTMLButtonElement>('hint');
  private readonly history = get<HTMLOListElement>('history');
  private readonly result = get<HTMLDialogElement>('result');
  private readonly setup = get<HTMLDialogElement>('setup');
  private readonly options = get<HTMLDialogElement>('settings');
  private readonly form = get<HTMLFormElement>('setup-form');
  private finished = false;
  private toastTimer = 0;
  private unfinished = '';

  constructor(private readonly actions: HudActions, settings: Settings) {
    this.undo.addEventListener('click', () => actions.undo());
    this.hint.addEventListener('click', () => actions.hint());
    this.top.addEventListener('click', () => actions.toggleTopView());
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
    this.form.addEventListener('submit', (event) => {
      event.preventDefault();
      this.setup.close();
      const data = new FormData(this.form);
      const opponent = data.get('mode') as Opponent;
      const side = Number(data.get('side')) as Side;
      actions.settings({ opponent, side });
      actions.newGame(opponent, side);
    });
    (this.form.elements.namedItem('mode') as RadioNodeList).value = settings.opponent;
    (this.form.elements.namedItem('side') as RadioNodeList).value = String(settings.side);

    for (const [id, act] of [['result-again', () => actions.rematch()], ['result-new', () => this.askNewGame(true)], ['result-undo', () => actions.undo()]] as const) {
      get(id).addEventListener('click', () => {
        this.result.close();
        act();
      });
    }
    get('result-close').addEventListener('click', () => this.result.close());

    const sound = get<HTMLInputElement>('sound');
    sound.checked = settings.sound;
    sound.addEventListener('change', () => actions.settings({ sound: sound.checked }));
    const motion = get<HTMLFormElement>('settings-form').elements.namedItem('motion') as RadioNodeList;
    motion.value = settings.motion;
    for (const input of motion as unknown as Iterable<HTMLInputElement>) {
      input.addEventListener('change', () => actions.settings({ motion: input.value as Motion }));
    }
    get('open-settings').addEventListener('click', () => show(this.options));
    get('settings-close').addEventListener('click', () => this.options.close());
    get('turn-board').addEventListener('click', () => {
      this.options.close();
      actions.turnBoard();
    });
  }

  get dialogOpen(): boolean {
    return this.setup.open || this.result.open || this.options.open;
  }

  /** Hỏi đối thủ rồi mới bắt đầu. Lần đầu mở game thì chưa có ván nào để quay lại. `unfinished`: mô tả ván đang dở. */
  askNewGame(canCancel: boolean, unfinished = this.unfinished): void {
    const ongoing = canCancel && !this.undo.disabled && !this.finished;
    get('setup-cancel').hidden = !canCancel;
    get('setup-cancel').classList.toggle('primary', ongoing);
    get('setup-start').classList.toggle('primary', !ongoing);
    get('setup-warning').hidden = !ongoing;
    get('setup-warning').textContent = `Đang dở ván ${unfinished}. Bắt đầu ván mới thì ván này sẽ mất.`;
    document.body.classList.add('intro');
    this.actions.openIntro(true);
    show(this.setup);
  }

  update(state: HudState): void {
    this.finished = state.finished;
    this.unfinished = `${state.opponent === 'human' ? 'hai người' : `với ${playerName(state.mine === 0 ? 1 : 0, state.opponent, state.mine)}`}, đã đi ${state.moves.length} nước`;
    this.turn.textContent = [state.spoken, state.check ? `${state.turn}, đang bị chiếu` : state.turn].filter(Boolean).join('. ');
    this.hint.disabled = !state.canHint;
    document.body.classList.toggle('flipped', state.flipped);
    this.undo.disabled = !state.canUndo;
    this.top.setAttribute('aria-pressed', String(state.topView));
    this.players.forEach((card, side) => this.renderPlayer(card, side as Side, state));
    this.renderHistory(state);
  }

  say(text: string, ms = 2200): void {
    this.toast.textContent = text;
    this.toast.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.hush(), ms);
  }

  /** Đọc cho trình đọc màn hình ô đang trỏ tới. */
  speak(text: string): void {
    get('spot').textContent = text;
  }

  hush(): void {
    this.toast.classList.remove('show');
  }

  /** `won`: người chơi thắng, thua, hoặc null khi hoà hay chơi hai người. */
  showResult({ title, detail, tally, winner, won }: { title: string; detail: string; tally: string; winner: Side | null; won: boolean | null }): void {
    this.result.dataset.side = String(winner);
    this.result.classList.toggle('lost', won === false);
    get('result-undo').hidden = won !== false;
    get('result-tally').textContent = tally;
    const stamp = this.result.querySelector<HTMLElement>('.stamp')!;
    stamp.hidden = winner === null;
    stamp.dataset.side = String(winner);
    stamp.textContent = winner === null ? '' : GLYPHS[1][winner];
    get('result-title').textContent = title;
    get('result-detail').textContent = detail;
    if (!this.result.open) show(this.result);
  }

  private renderPlayer(card: HTMLElement, side: Side, state: HudState): void {
    const active = !state.finished && state.side === side;
    const name = playerName(side, state.opponent, state.mine);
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
