interface Track {
  duration: number;
  start: number | null;
  update: (progress: number) => void;
  done: (() => void) | undefined;
}

/** Bộ chạy hoạt ảnh nhỏ. Mọi hoạt ảnh đều đi tới tiến độ 1, kể cả khi bị bỏ qua. */
export class Timeline {
  private tracks: Track[] = [];

  get active(): boolean {
    return this.tracks.length > 0;
  }

  /** Thời lượng tính bằng ms. Thời lượng 0 thì xong ngay. */
  add(duration: number, update: (progress: number) => void, done?: () => void): void {
    if (duration <= 0) {
      update(1);
      done?.();
      return;
    }
    this.tracks.push({ duration, start: null, update, done });
  }

  tick(now: number): void {
    for (const track of [...this.tracks]) {
      // Một track trước đó có thể vừa gọi finish().
      if (!this.tracks.includes(track)) continue;
      track.start ??= now;
      const progress = Math.min(1, (now - track.start) / track.duration);
      if (progress === 1) this.complete(track);
      else track.update(progress);
    }
  }

  /** Bỏ qua: đưa mọi hoạt ảnh đang chạy về trạng thái cuối ngay lập tức. */
  finish(): void {
    while (this.tracks.length > 0) this.complete(this.tracks[0]!);
  }

  private complete(track: Track): void {
    this.tracks.splice(this.tracks.indexOf(track), 1);
    track.update(1);
    track.done?.();
  }
}

export const easeInOut = (t: number): number => t * t * (3 - 2 * t);
