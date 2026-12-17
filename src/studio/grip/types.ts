/** Shapes of the generated pose table (hand-data.ts, written by tools/hands/export_glb.py). */
export type GripKind = 'full' | 'putt';
export type Vec3 = [number, number, number];
/** One hand pose: per joint (HandData.bones order) the local quaternion [x, y, z, w]; the wrist (index 0)
 *  additionally carries its grip-space translation [x, y, z, w, tx, ty, tz]. */
export type HandPose = number[][];
export interface GripPoseData {
  kind: GripKind;
  L: HandPose;
  R: HandPose;
  /** Thumb-index V crease (grip space, metres). */
  creaseL: Vec3;
  creaseR: Vec3;
  /** Lead-hand contact line on the grip: [angle about the shaft (rad, atan2(x, z)), u = metres below the butt]. */
  line: [number, number][];
  /** Putter: trail-hand lifeline (null for full swing). */
  lineTrail: [number, number][] | null;
  chokeIn: number;
  puttOffsets?: number[][];
}
export interface HandData {
  bones: string[];
  parents: (string | null)[];
  strengthDeg: number;
  puttMaxDeg: number;
  grips: Record<string, GripPoseData>;
  /** Grip cross-section rings: [y, [[x, z] x 72]] with the ring points at angle j*2PI/72 from +Z toward +X. */
  rings: Record<GripKind, [number, [number, number][]][]>;
  gripLen: number;
  shaftR: [number, number];
  /** Rows = grip X, Y, Z axes expressed in golfer space (Y up, +X target, golfer faces +Z). */
  basis: Record<GripKind, number[][]>;
  /** Body landmarks in grip space. */
  body: Record<GripKind, Record<string, Vec3>>;
}
