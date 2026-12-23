import { Plane, Raycaster, Vector2, Vector3, type Camera } from 'three';
import type { Square } from '../engine/types';
import { nearestSquare } from './layout';
import { DISC_HEIGHT } from './pieces/statue';

const TAP_SLOP = 14; // px, ngón tay xê dịch trong khoảng này vẫn tính là chạm

/** Chạm hoặc bấm chuột, quy về giao điểm gần nhất nên vùng chạm rộng hơn hình quân. */
export function listenForTaps(canvas: HTMLCanvasElement, camera: Camera, onTap: (sq: Square | null) => void): void {
  const plane = new Plane(new Vector3(0, 1, 0), -DISC_HEIGHT / 2);
  const raycaster = new Raycaster();
  const hit = new Vector3();
  let down: { id: number; x: number; y: number } | null = null;

  canvas.addEventListener('pointerdown', (event) => {
    down = event.isPrimary && event.button === 0 ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
  });
  canvas.addEventListener('pointercancel', () => (down = null));
  canvas.addEventListener('pointerup', (event) => {
    const start = down;
    down = null;
    if (!start || start.id !== event.pointerId) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > TAP_SLOP) return;

    const box = canvas.getBoundingClientRect();
    const ndc = new Vector2(((start.x - box.left) / box.width) * 2 - 1, 1 - ((start.y - box.top) / box.height) * 2);
    raycaster.setFromCamera(ndc, camera);
    onTap(raycaster.ray.intersectPlane(plane, hit) ? nearestSquare(hit.x, hit.z) : null);
  });
}
