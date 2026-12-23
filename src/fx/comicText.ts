import { Vector3 } from 'three';
import type { Side } from '../engine/types';
import type { Timeline } from './timeline';

const RIVER = new Vector3(0, 0.3, 0);

type Project = (point: Vector3) => { x: number; y: number };

/** Chữ hiệu ứng kiểu truyện tranh, là phần tử HTML bay trên cảnh 3D. */
export class ComicText {
  constructor(
    private readonly impact: HTMLElement,
    private readonly banner: HTMLElement,
    private readonly timeline: Timeline,
    private readonly project: Project,
  ) {}

  /** Chữ nổ ra tại một điểm trên bàn: "BÙM!". */
  shout(text: string, side: Side, at: Vector3, delay: number, duration: number): void {
    const { impact } = this;
    const total = delay + duration;
    const tilt = at.x > 0 ? 8 : -8;
    const above = at.clone().setY(1);
    this.run(impact, total, (t) => {
      const p = (t * total - delay) / duration;
      if (p < 0) return false;
      const { x, y } = this.project(above);
      impact.textContent = text;
      impact.dataset.side = String(side);
      // Giữ chữ nằm trọn trong màn hình
      const half = impact.offsetWidth * 0.65 + 8;
      const left = Math.min(innerWidth - half, Math.max(half, x));
      const pop = p < 0.18 ? 0.3 + 5.2 * p : 1.24 - 0.44 * Math.min(1, (p - 0.18) / 0.3);
      // Nổ ra trên đầu hai quân, không che mặt chúng
      const high = y - Math.max(60, innerHeight * (document.body.classList.contains('cutscene') ? 0.24 : 0.07));
      impact.style.transform = `translate(${left}px, ${Math.max(impact.offsetHeight * 0.55, high - 14 * p)}px) translate(-50%, -50%) rotate(${tilt}deg) scale(${pop})`;
      impact.style.opacity = String(Math.min(1, (1 - p) * 4));
      return true;
    });
  }

  /** Dải chữ "CHIẾU!" lướt ngang chỗ dòng sông, để hở hai đội hình. `still`: chỉ hiện rồi tắt, không lướt. */
  announce(text: string, delay: number, duration: number, still = false): void {
    const { banner } = this;
    banner.firstElementChild!.textContent = text;
    const total = delay + duration;
    this.run(banner, total, (t) => {
      const p = (t * total - delay) / duration;
      if (p < 0) return false;
      banner.style.top = `${this.project(RIVER).y}px`;
      if (still) {
        banner.style.setProperty('--open', '1');
        banner.style.setProperty('--slide', '0%');
        return true;
      }
      const enter = 1 - Math.min(1, p / 0.22);
      const leave = Math.max(0, (p - 0.78) / 0.22);
      banner.style.setProperty('--open', String((1 - enter ** 3) * (1 - leave ** 2)));
      banner.style.setProperty('--slide', `${(enter ** 3 * -60 + leave ** 2 * 60 + (p - 0.5) * 6).toFixed(2)}%`);
      return true;
    });
  }

  private run(element: HTMLElement, total: number, update: (t: number) => boolean): void {
    this.timeline.add(
      total,
      (t) => {
        element.hidden = false;
        element.style.visibility = update(t) ? 'visible' : 'hidden';
      },
      () => {
        element.hidden = true;
      },
    );
  }
}
