import type { Object3D } from 'three';

export const FACES = ['normal', 'fierce', 'panic', 'dizzy', 'smug'] as const;
export type Face = (typeof FACES)[number];

/** Một quân trên bàn. Phần còn lại của game chỉ biết tới interface này, nên sau có thể đổi sang file GLB. */
export interface PieceActor {
  root: Object3D;
  setFace(face: Face): void;
}
