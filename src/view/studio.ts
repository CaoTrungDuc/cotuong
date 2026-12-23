import { EquirectangularReflectionMapping, PMREMGenerator, type Scene, type Texture, type WebGLRenderer } from 'three';

/** Ảnh toàn cảnh chụp từ giữa bàn cờ, dùng làm ánh sáng trời và phản chiếu trên quân cờ, mặt gỗ. */
export function addReflections(renderer: WebGLRenderer, scene: Scene, panorama: Texture): void {
  panorama.mapping = EquirectangularReflectionMapping;
  const generator = new PMREMGenerator(renderer);
  scene.environment = generator.fromEquirectangular(panorama).texture;
  scene.environmentIntensity = 4; // ảnh lưu độ sáng chia 4
  generator.dispose();
  panorama.dispose();
}
