import { Vector3 } from 'three';
import type { Piece } from '../engine/types';
import { pieceType } from '../engine/types';
import type { BoardCamera } from '../view/camera';
import type { MangaPass } from '../view/mangaPass';
import { playAttack, type Fight } from './attacks';
import { easeInOut, type Timeline } from './timeline';

/** Thời lượng hai khung cận cảnh trước khi đòn đánh bắt đầu (ms). */
const PANELS_MS = 660;
const RETURN_MS = 340;
/** Đòn đánh dài nhất: cả cảnh đầy đủ không quá 2 giây, cảnh ngắn không quá 0,75 giây. */
const FULL_ATTACK_MS = 1220;
const SHORT_ATTACK_MS = 750;
const NAMES = ['', 'TƯỚNG', 'SĨ', 'TƯỢNG', 'MÃ', 'XE', 'PHÁO', 'TỐT'];

const span = (ms: number, start: number, end: number) => Math.min(1, Math.max(0, (ms - start) / (end - start)));
const slam = (t: number) => 1 - (1 - t) ** 4;

export interface Theatre {
  timeline: Timeline;
  manga: MangaPass;
  camera: BoardCamera;
  /** Hai nhãn tên quân trong khung: bên đánh, bên bị đánh. */
  captions: readonly [HTMLElement, HTMLElement];
  toScreen(point: Vector3): { x: number; y: number };
}

/** Vạch tốc độ và khung va chạm phủ lên một cảnh ăn quân. */
function drawImpact({ timeline, manga, toScreen }: Theatre, at: Vector3, hit: number, end: number, full: boolean): void {
  const focus = at.clone().setY(0.5);
  timeline.add(
    end,
    (t) => {
      const ms = t * end;
      const { x, y } = toScreen(focus);
      manga.focus.set(x, y);
      manga.impact = full && ms >= hit && ms < hit + 90;
      manga.lines = ms < hit ? 0.85 * span(ms, hit - 420, hit - 160) : 1 - span(ms, hit + 150, hit + 520);
    },
    () => {
      manga.impact = false;
      manga.lines = 0;
    },
  );
}

/** Cảnh ăn quân ngắn: ở nguyên góc bàn cờ, thêm vạch tốc độ. */
export function playShortScene(theatre: Theatre, attacker: Piece, fight: Fight, done: () => void): number {
  const { total, hit } = playAttack(pieceType(attacker), fight, done, SHORT_ATTACK_MS);
  drawImpact(theatre, fight.to, hit, total, false);
  return total;
}

/**
 * Cảnh đầy đủ kiểu phim hoạt hình: hai khung truyện cận cảnh đập vào nhau,
 * tách đôi mở ra góc máy sát mặt bàn, ra đòn, rồi máy quay lùi về chỗ cũ.
 */
export function playFullScene(theatre: Theatre, attacker: Piece, victim: Piece, fight: Fight, done: () => void): number {
  const { timeline, manga, camera, captions } = theatre;
  manga.cast(attacker, victim);
  captions[0].textContent = NAMES[pieceType(attacker)]!;
  captions[1].textContent = NAMES[pieceType(victim)]!;
  document.body.classList.add('cutscene');

  timeline.add(
    PANELS_MS,
    (t) => {
      const ms = t * PANELS_MS;
      manga.panels.attacker = slam(span(ms, 0, 150));
      manga.panels.victim = slam(span(ms, 170, 320));
      manga.panels.out = easeInOut(span(ms, 550, PANELS_MS));
      manga.pose(t);
      captions.forEach((caption, i) => {
        const enter = slam(span(ms, i * 170 + 60, i * 170 + 220));
        caption.hidden = enter === 0 || ms > 550;
        caption.style.translate = `${(1 - enter) * (i ? 120 : -120)}% 0`;
      });
    },
    () => {
      Object.assign(manga.panels, { attacker: 0, victim: 0, out: 0 });
      for (const caption of captions) caption.hidden = true;
    },
  );

  const { total, hit } = playAttack(pieceType(attacker), fight, done, FULL_ATTACK_MS, PANELS_MS);
  const length = total + 120;
  drawImpact(theatre, fight.to, hit, total, true);
  // Góc máy đổi trong lúc hai khung che kín màn hình
  camera.actionShot(fight.from, fight.to, 335, length, RETURN_MS, () => document.body.classList.remove('cutscene'));
  return length;
}
