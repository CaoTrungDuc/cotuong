import type { Group } from 'three';

export type BlockId =
  | 'blk-impact-flash' | 'blk-ribbon-slash' | 'blk-crater-burst' | 'blk-ground-crack' | 'blk-ground-wave'
  | 'blk-fracture-debris' | 'blk-shockwave-ring' | 'blk-aura-halo' | 'blk-spark-burst' | 'blk-volume-plume' | 'blk-water-splash';

/** Dựng một khối hiệu ứng vào `group`. `update` nhận thời điểm bất kỳ (giây), tua tới lui đều được. */
export function buildBlock(
  id: BlockId, group: Group, palette: readonly [string, string, string], params?: Record<string, number | string | boolean>,
): { duration: number; update(time: number): void };
