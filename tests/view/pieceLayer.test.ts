import { Group, Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { Board } from '../../src/engine/board';
import { generateLegalMoves } from '../../src/engine/moves';
import { EMPTY, SQUARES, START_FEN, moveFrom, moveTo, pieceType } from '../../src/engine/types';
import { playAttack } from '../../src/fx/attacks';
import { Timeline } from '../../src/fx/timeline';
import { PieceLayer } from '../../src/view/pieceLayer';
import { squareX, squareZ } from '../../src/view/layout';

function setup() {
  const board = Board.fromFen(START_FEN);
  const timeline = new Timeline();
  const layer = new PieceLayer((piece) => {
    const root = new Object3D();
    root.userData.piece = piece;
    root.userData.face = 'normal';
    return { root, setFace: (face) => void (root.userData.face = face) };
  }, timeline);
  layer.sync(board.squares);
  return { board, timeline, layer };
}

/** Những gì đang hiện trên màn hình phải trùng khít với engine. */
function expectMatches(root: Group, board: Board) {
  const visible = root.children.filter((o) => o.visible);
  const shown = visible.map((o) => [o.userData.piece, o.position.x, o.position.y, o.position.z, o.scale.x, o.rotation.x, o.rotation.y, o.rotation.z, o.userData.face].join()).sort();
  const want: string[] = [];
  for (let sq = 0; sq < SQUARES; sq++) {
    if (board.squares[sq] !== EMPTY) want.push([board.squares[sq], squareX(sq), 0, squareZ(sq), 1, 0, 0, 0, 'normal'].join());
  }
  expect(shown).toEqual(want.sort());
}

describe('PieceLayer', () => {
  it('đi, hoàn, bỏ qua ở thời điểm bất kỳ: cuối cùng luôn khớp engine', () => {
    const { board, timeline, layer } = setup();
    let seed = 7;
    const rnd = (n: number) => ((seed = (seed * 48271) % 2147483647) % n);
    let now = 0;
    const fights = new Set<number>();
    for (let i = 0; i < 1500; i++) {
      const moves = generateLegalMoves(board);
      if (board.history.length > 0 && (moves.length === 0 || rnd(5) === 0)) {
        const m = board.undoMove();
        layer.playMove(moveTo(m), moveFrom(m), board.squares, 200);
      } else {
        const m = moves[rnd(moves.length)]!;
        if (rnd(3) === 0) layer.select(moveFrom(m));
        if (rnd(4) === 0) layer.shake(moveFrom(m), 200);
        const { side } = board;
        const type = pieceType(board.squares[moveFrom(m)]!);
        if (board.makeMove(m) !== EMPTY) fights.add(type);
        layer.playMove(moveFrom(m), moveTo(m), board.squares, 200, (mover, victim, from, to, done) =>
          playAttack(type, { mover, victim, from, to, side, timeline, effects: { play() {}, throwBall() {} }, shout() {}, shake() {}, sound() {} }, done, i % 3 ? 750 : 2000, i % 2 ? 1000 : 0).total,
        );
      }
      // Cho chạy dở dang một đoạn rồi mới bỏ qua, có lúc đi tiếp luôn không chờ
      timeline.tick((now += 16));
      timeline.tick((now += rnd(i % 3 === 0 ? 2900 : 250)));
      if (rnd(2) === 0) {
        timeline.finish();
        expectMatches(layer.root, board);
      }
    }
    timeline.finish();
    expectMatches(layer.root, board);
    expect(fights.size).toBe(7); // đủ cả 7 cảnh ăn quân
  });

  it('dùng lại vật thể khi sang ván mới, không tạo thêm', () => {
    const { layer } = setup();
    const before = layer.root.children.length;
    const board = Board.fromFen('3k5/9/9/9/9/9/9/9/9/4K4 w - - 0 1');
    layer.sync(board.squares);
    expectMatches(layer.root, board);
    layer.sync(Board.fromFen(START_FEN).squares);
    expect(layer.root.children.length).toBe(before);
  });
});
