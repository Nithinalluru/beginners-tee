import { SwingRenderer, Sequence, Player, poseAt, type V3 } from './engine';
import type { Drill } from '../data/drills';

export const thumbPos = (d: Drill) => (d.id === 'step-through' ? 9.6 : d.id === 'pause-top' || d.id === 'pump-and-go' ? 5.2 : d.id === 'toe-up-chip' ? 7.4 : 7);

export function drawDrillStill(canvas: HTMLCanvasElement, d: Drill, pos = thumbPos(d), yaw = d.yaw, pitch = d.pitch ?? 8) {
  const r = new SwingRenderer(canvas, 236); r.cam.yaw = yaw; r.cam.pitch = pitch;
  const club = d.club ?? 'iron'; const mods = d.mods ?? {};
  const seq = new Sequence(d.seq);
  r.render({ pose: poseAt(pos, club, mods), club, mods, props: d.props, lines: d.lines, plane: d.plane, weightBar: false });
  return { r, seq };
}

export interface DrillPlayerOpts { ghost: boolean; slow: number; yaw: number; pitch: number; }
export function playDrill(canvas: HTMLCanvasElement, d: Drill, o: DrillPlayerOpts) {
  const r = new SwingRenderer(canvas, 236); r.cam.yaw = o.yaw; r.cam.pitch = o.pitch;
  const club = d.club ?? 'iron'; const mods = d.mods ?? {};
  const seq = new Sequence(d.seq);
  const state = { ...o };
  const player = new Player(seq, (pos, t) => {
    const ghost = state.ghost && d.ghost ? poseAt(pos, club, { ...mods, mistake: d.ghost }) : null;
    const trail: V3[] = seq.path(t, club, mods, 50, 1.2);
    r.render({ pose: poseAt(pos, club, mods), club, mods, ghost, ghostMods: { ...mods, stepThrough: false }, props: d.props, lines: d.lines, plane: d.plane, trail, label: ghost ? '● DRILL MOTION' : undefined, ghostLabel: '● THE FAULT IT FIXES' });
  }, canvas);
  player.speed = state.slow;
  return { r, player, state };
}
