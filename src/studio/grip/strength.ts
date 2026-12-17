/**
 * Grip strength model (pure functions, no Three.js). Coach Marcus audit §2.2 table:
 *   Weak    : 1–1.5 lead knuckles, lead V → chin / lead eye, trail V → lead shoulder, trail palm → sky/target, face open.
 *   Neutral : 2–2.5 knuckles, both V's → between chin and trail shoulder (trail ear), trail palm → target, square.
 *   Strong  : 3–4 knuckles, V's → trail shoulder or outside it, trail palm → ground, face closed.
 * Strength changes by rotating BOTH hands around the fixed shaft (≈18° per detent from the butt end);
 * the shaft and the address clubface never move (SW-GRIP-05).
 */
export type Detent = 'weak' | 'neutral' | 'strong';

/** Rotation of the hands about the shaft axis (degrees, + = strong i.e. turned away from the target, RH). */
export const rotationDeg = (s: number, perDetent = 18) => clamp(s, -1, 1) * perDetent;

export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** Lead knuckles visible from the player's eyes: 1.25 (weak) · 2.25 (neutral) · 3.5 (strong). */
export function knuckles(s: number): number {
  const t = clamp(s, -1, 1);
  return t < 0 ? 2.25 + t * 1.0 : 2.25 + t * 1.25;
}
export function knuckleLabel(s: number): string {
  const k = knuckles(s);
  if (k < 1.75) return '1–1.5 knuckles';
  if (k < 2.75) return '2–2.5 knuckles';
  return '3–4 knuckles';
}
export function detent(s: number): Detent {
  return s < -0.5 ? 'weak' : s > 0.5 ? 'strong' : 'neutral';
}
/** Where the V's point (label follows the strength, never a fixed string). */
export function vTargetLabel(s: number): { lead: string; trail: string } {
  const d = detent(s);
  if (d === 'weak') return { lead: 'Chin / lead eye', trail: 'Lead shoulder' };
  if (d === 'strong') return { lead: 'Trail shoulder', trail: 'Trail shoulder' };
  return { lead: 'Trail ear (between chin and trail shoulder)', trail: 'Trail ear (parallel to the lead V)' };
}
export function trailPalmFaces(s: number): string {
  const d = detent(s);
  return d === 'weak' ? 'Slightly toward the sky / target' : d === 'strong' ? 'Slightly toward the ground' : 'The target';
}
/** Face-at-impact tendency (degrees, + = open for a right-hander). Address face stays 0° (square). */
export function faceTendencyDeg(s: number): number {
  return Math.round(-clamp(s, -1, 1) * 5 * 10) / 10;
}
export function faceTendencyLabel(s: number, lh = false): string {
  const f = faceTendencyDeg(s);
  if (Math.abs(f) < 1) return 'Square at impact · starts on line';
  const side = (f > 0) !== lh ? 'right' : 'left';
  return f > 0
    ? `Tends to leave the face ${f.toFixed(0)}° open · starts ${side}, curves ${side}`
    : `Tends to close the face ${Math.abs(f).toFixed(0)}° · starts ${side}, curves ${side}`;
}
