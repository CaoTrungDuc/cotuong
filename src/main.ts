import './style.css';
import { Game } from './game';
import { loadHanFont } from './view/materials';
import { loadStatues } from './view/pieces/statue';

declare global {
  interface Window {
    /** Chỉ có ở bản dev, cho script kiểm tra tự động. */
    __game?: Game;
  }
}

try {
  await Promise.all([loadHanFont(), loadStatues()]);
  const game = new Game(document.getElementById('board') as HTMLCanvasElement);
  if (import.meta.env.DEV) window.__game = game;
  await game.ready();
} catch (error) {
  console.error(error);
  document.getElementById('failure')!.hidden = false;
}
