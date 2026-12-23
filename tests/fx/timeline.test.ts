import { describe, expect, it } from 'vitest';
import { Timeline } from '../../src/fx/timeline';

describe('Timeline', () => {
  it('chạy tiến độ 0 đến 1 rồi gọi done đúng một lần', () => {
    const line = new Timeline();
    const seen: number[] = [];
    let done = 0;
    line.add(100, (t) => seen.push(t), () => done++);
    line.tick(1000);
    line.tick(1050);
    expect(line.active).toBe(true);
    line.tick(1200);
    line.tick(1300);
    expect(seen).toEqual([0, 0.5, 1]);
    expect(done).toBe(1);
    expect(line.active).toBe(false);
  });
  it('finish đưa mọi hoạt ảnh về cuối, kể cả khi chưa chạy khung nào', () => {
    const line = new Timeline();
    let last = -1;
    let done = 0;
    line.add(100, (t) => (last = t), () => done++);
    line.finish();
    line.finish();
    expect([last, done, line.active]).toEqual([1, 1, false]);
  });
  it('thời lượng 0 thì xong ngay', () => {
    const line = new Timeline();
    let last = -1;
    line.add(0, (t) => (last = t));
    expect([last, line.active]).toEqual([1, false]);
  });
});
