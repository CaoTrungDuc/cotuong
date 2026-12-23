import { Raycaster, Vector2, type Camera, type Ray } from 'three';

const TAP_SLOP = 14; // px, ngón tay xê dịch trong khoảng này vẫn tính là chạm

/** Chạm hoặc bấm chuột để chọn ô, kéo để xoay bàn. `onTap` nhận tia từ mắt qua điểm chạm. */
export function listenForInput(
  canvas: HTMLCanvasElement,
  camera: Camera,
  onTap: (ray: Ray) => void,
  onDrag: (dx: number, dy: number) => void,
): void {
  const raycaster = new Raycaster();
  let down: { id: number; x: number; y: number; lastX: number; lastY: number; dragging: boolean } | null = null;

  canvas.addEventListener('pointerdown', (event) => {
    down = event.isPrimary && event.button === 0
      ? { id: event.pointerId, x: event.clientX, y: event.clientY, lastX: event.clientX, lastY: event.clientY, dragging: false }
      : null;
    if (down) canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (down?.id !== event.pointerId) return;
    down.dragging ||= Math.hypot(event.clientX - down.x, event.clientY - down.y) > TAP_SLOP;
    if (down.dragging) onDrag(event.clientX - down.lastX, event.clientY - down.lastY);
    down.lastX = event.clientX;
    down.lastY = event.clientY;
  });
  canvas.addEventListener('pointercancel', () => (down = null));
  canvas.addEventListener('pointerup', (event) => {
    const start = down;
    down = null;
    if (!start || start.id !== event.pointerId || start.dragging) return;

    const box = canvas.getBoundingClientRect();
    const ndc = new Vector2(((start.x - box.left) / box.width) * 2 - 1, 1 - ((start.y - box.top) / box.height) * 2);
    raycaster.setFromCamera(ndc, camera);
    onTap(raycaster.ray);
  });
}
