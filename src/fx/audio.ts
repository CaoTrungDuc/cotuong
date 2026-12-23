import type { PieceType } from '../engine/types';

export type Sound = 'lift' | 'place' | 'wrong' | 'check' | 'mate' | 'win' | 'lose' | 'draw' | `hit${PieceType}`;

/**
 * Tiếng động tổng hợp bằng WebAudio, không tải file nào. Trình duyệt chỉ cho phát sau cú chạm đầu tiên,
 * nên `unlock` phải được gọi trong một sự kiện của người dùng.
 */
export class Audio {
  enabled = true;
  private context: AudioContext | null = null;
  private master!: GainNode;
  /** Ngõ ra của các tiếng đang hẹn; bỏ qua cảnh thì tắt cả nhóm. */
  private batch!: GainNode;
  private noise!: AudioBuffer;

  unlock(): void {
    if (!this.context) {
      if (typeof AudioContext === 'undefined') return;
      const context = (this.context = new AudioContext());
      const limiter = context.createDynamicsCompressor();
      limiter.connect(context.destination);
      this.master = context.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(limiter);
      this.noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.newBatch();
    }
    if (this.context.state === 'suspended') void this.context.resume();
  }

  /** Phát sau `delay` ms. */
  play(sound: Sound, delay = 0): void {
    if (!this.context || !this.enabled) return;
    this.recipes[sound](this.context.currentTime + 0.01 + delay / 1000);
  }

  /** Cắt mọi tiếng đang kêu và đang hẹn. */
  hush(): void {
    if (!this.context) return;
    const { batch } = this;
    batch.gain.setTargetAtTime(0, this.context.currentTime, 0.03);
    setTimeout(() => batch.disconnect(), 300);
    this.newBatch();
  }

  private newBatch(): void {
    this.batch = this.context!.createGain();
    this.batch.connect(this.master);
  }

  private envelope(at: number, volume: number, length: number, attack = 0.003): GainNode {
    const gain = this.context!.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    gain.connect(this.batch);
    return gain;
  }

  /** Một nốt trượt từ `from` tới `to` Hz. */
  private tone(at: number, from: number, to: number, length: number, volume: number, type: OscillatorType = 'sine', attack?: number): void {
    const oscillator = this.context!.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, at);
    oscillator.frequency.exponentialRampToValueAtTime(to, at + length);
    oscillator.connect(this.envelope(at, volume, length, attack));
    oscillator.start(at);
    oscillator.stop(at + length + 0.05);
  }

  /** Tiếng xì hoặc tiếng va, lọc quanh một dải tần trượt từ `from` tới `to`. */
  private burst(at: number, from: number, to: number, length: number, volume: number, q = 1, attack?: number): void {
    const source = this.context!.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = this.context!.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + length);
    source.connect(filter).connect(this.envelope(at, volume, length, attack));
    source.start(at, Math.random() * 0.5);
    source.stop(at + length + 0.05);
  }

  /** Gỗ gõ gỗ: vài âm ngắn lệch tông cùng một tiếng lách cách. */
  private wood(at: number, pitch: number, volume: number): void {
    this.tone(at, pitch, pitch * 0.92, 0.11, volume);
    this.tone(at, pitch * 2.42, pitch * 2.3, 0.05, volume * 0.5);
    this.tone(at, pitch * 0.5, pitch * 0.42, 0.16, volume * 0.7);
    this.burst(at, 2600, 1400, 0.03, volume * 0.6, 0.8);
  }

  private drum(at: number, volume: number, pitch = 92): void {
    this.tone(at, pitch * 1.7, pitch * 0.72, 0.5, volume);
    this.burst(at, 700, 160, 0.09, volume * 0.7, 0.7);
  }

  /** Chiêng: các bồi âm lệch nhau, ngân dài. */
  private gong(at: number, pitch: number, volume: number, length: number): void {
    [1, 1.48, 2.09, 2.56, 3.39, 4.31].forEach((ratio, i) => this.tone(at, pitch * ratio * 1.012, pitch * ratio, length / (1 + i * 0.45), volume / (1.4 + i), 'sine', 0.012));
    this.burst(at, 3200, 1500, 0.4, volume * 0.14, 1.5);
  }

  /** Dây gảy, để tấu mấy nốt ngũ cung. */
  private pluck(at: number, pitch: number, volume: number): void {
    this.tone(at, pitch, pitch * 0.998, 0.9, volume, 'triangle');
    this.tone(at, pitch * 2, pitch * 2, 0.35, volume * 0.35, 'sawtooth');
    this.tone(at, pitch * 3.01, pitch * 3, 0.2, volume * 0.2);
  }

  private tune(at: number, notes: readonly number[], step: number, volume = 0.3): void {
    notes.forEach((note, i) => note > 0 && this.pluck(at + i * step, 293.7 * 2 ** (note / 12), volume));
  }

  private readonly recipes: Record<Sound, (at: number) => void> = {
    lift: (at) => {
      this.burst(at, 900, 2200, 0.07, 0.1, 1.2);
      this.tone(at, 620, 760, 0.06, 0.1);
    },
    place: (at) => this.wood(at, 330 + Math.random() * 40, 0.55),
    wrong: (at) => {
      this.wood(at, 170, 0.35);
      this.wood(at + 0.11, 150, 0.28);
    },
    check: (at) => {
      this.drum(at, 0.8);
      this.drum(at + 0.13, 0.6);
      this.gong(at + 0.24, 208, 0.4, 1.1);
    },
    mate: (at) => {
      for (let i = 0; i < 7; i++) this.drum(at + 0.42 * (1 - (1 - i / 7) ** 1.7), 0.35 + i * 0.07, 84 + i * 3);
      this.gong(at + 0.5, 138, 0.7, 2.4);
    },
    win: (at) => this.tune(at, [1, 5, 8, 13, 0, 10, 13, 17], 0.115),
    lose: (at) => this.tune(at, [13, 10, 8, 5, 0, 1], 0.19, 0.26),
    draw: (at) => this.tune(at, [5, 8, 5], 0.2, 0.26),
    // Tướng: cái tát giòn
    hit1: (at) => {
      this.burst(at, 3400, 1100, 0.09, 0.9, 0.6);
      this.tone(at + 0.02, 900, 2600, 0.6, 0.14, 'triangle');
    },
    // Sĩ: gươm lướt gió
    hit2: (at) => {
      this.burst(at - 0.01, 1500, 7000, 0.22, 1.3, 2);
      this.tone(at + 0.05, 3300, 3100, 0.7, 0.2);
      this.tone(at + 0.05, 4700, 4600, 0.5, 0.07);
    },
    // Tượng: ngồi bẹp
    hit3: (at) => {
      this.drum(at, 1, 58);
      this.burst(at, 420, 90, 0.35, 0.9, 0.8);
      this.tone(at + 0.1, 520, 130, 0.35, 0.16, 'sawtooth');
    },
    // Mã: đá hậu
    hit4: (at) => {
      this.wood(at, 210, 0.9);
      this.drum(at + 0.02, 0.7, 110);
    },
    // Xe: tông đổ sập
    hit5: (at) => {
      this.drum(at, 0.9, 72);
      this.burst(at, 1800, 260, 0.45, 0.8, 0.5);
      for (let i = 1; i < 5; i++) this.wood(at + i * 0.07, 260 + i * 57, 0.4 / i);
    },
    // Pháo: nổ
    hit6: (at) => {
      this.tone(at, 140, 32, 0.8, 1);
      this.burst(at, 1100, 70, 0.9, 1, 0.4);
    },
    // Tốt: cú húc bé xíu
    hit7: (at) => {
      this.wood(at, 420, 0.7);
      this.tone(at + 0.03, 700, 1300, 0.13, 0.13, 'square');
    },
  };
}
