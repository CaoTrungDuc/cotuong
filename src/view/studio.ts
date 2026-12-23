import { PMREMGenerator, type Scene, type WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/** Ánh phản chiếu cho ngà, ngọc và đồng. Cảnh nền kiểu toon không bị ảnh hưởng. */
export function addReflections(renderer: WebGLRenderer, scene: Scene, strength: number): void {
  const generator = new PMREMGenerator(renderer);
  scene.environment = generator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = strength;
  generator.dispose();
}
