import { Searcher, type Level } from './ai';
import { Board } from './board';
import type { Move } from './types';

/** Gửi cả ván chứ không chỉ thế cờ cuối, để máy biết các thế đã lặp. */
export interface AiRequest {
  id: number;
  fen: string;
  moves: Move[];
  level: Level;
}
export interface AiResponse {
  id: number;
  move: Move | null;
}

const searcher = new Searcher();

addEventListener('message', (event: MessageEvent<AiRequest>) => {
  const { id, fen, moves, level } = event.data;
  const board = Board.fromFen(fen);
  for (const move of moves) board.makeMove(move);
  const response: AiResponse = { id, move: searcher.choose(board, level) };
  postMessage(response);
});
