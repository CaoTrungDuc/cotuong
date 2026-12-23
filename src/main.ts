import './style.css';
import { Game } from './game';
import { loadHanFont } from './view/materials';
import { loadStatues } from './view/pieces/statue';
import { loadWorld } from './view/world';

declare global {
  interface Window {
    /** Chỉ có ở bản dev, cho script kiểm tra tự động. */
    __game?: Game;
  }
}

try {
  const [world] = await Promise.all([loadWorld(), loadHanFont(), loadStatues()]);
  const game = new Game(document.getElementById('board') as HTMLCanvasElement, world);
  document.getElementById('loading')!.remove();
  if (import.meta.env.DEV) window.__game = game;
  await game.ready();
} catch (error) {
  console.error(error);
  document.getElementById('loading')?.remove();
  document.getElementById('failure')!.hidden = false;
}
