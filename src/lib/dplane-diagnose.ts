/**
 * Beginner's Tee — Fix tab diagnosis: clue resolution + contradiction detection (FIX-FLOW-01/02, FIX-RES-01..04).
 * Pure functions over src/content/faults.ts and the shared D-Plane engine.
 */
import { dplaneDiagram, sampleBand, simulateShot, type DPlaneDiagram, type Hand, type ShotResult } from './dplane.ts';
import { CONTRADICTIONS, FAULTS, faultById, type Clues, type ContradictionRule, type FaultCard, type FaultId, type RootCause } from '../content/faults.ts';
import { drillById, fillHand, type Drill } from '../content/drills.ts';

/** True when the user skipped clues (or answered nothing that applies). */
export function cluesSkipped(c?: Clues): boolean {
  return !c || (!c.divot && !c.strike);
}

/** Pick the root cause: row 1 when clues are skipped, otherwise the first matching Marcus "likely order" rule. */
export function resolveCause(fault: FaultCard, clues?: Clues): RootCause {
  const def = fault.causes[0];
  if (cluesSkipped(clues)) return def;
  for (const r of fault.rules) {
    const okD = !r.divot || (clues!.divot !== undefined && r.divot.includes(clues!.divot));
    const okS = !r.strike || (clues!.strike !== undefined && r.strike.includes(clues!.strike));
    if (okD && okS) {
      const c = fault.causes.find((x) => x.id === r.cause);
      if (c) return c;
    }
  }
  return def;
}

function ruleMatches(r: ContradictionRule, faultId: FaultId, c: Clues): boolean {
  if (r.faults && !r.faults.includes(faultId)) return false;
  if (r.divot && !(c.divot && r.divot.includes(c.divot))) return false;
  if (r.strike && !(c.strike && r.strike.includes(c.strike))) return false;
  if (r.club && !(c.club && r.club.includes(c.club))) return false;
  return !!(r.divot || r.strike || r.club);
}

/** Every contradiction rule the clues trigger for this miss. Never silent: the UI shows each one. */
export function detectContradictions(faultId: FaultId, clues?: Clues): ContradictionRule[] {
  if (!clues) return [];
  return CONTRADICTIONS.filter((r) => ruleMatches(r, faultId, clues));
}

export interface Diagnosis {
  fault: FaultCard;
  hand: Hand;
  skipped: boolean;
  cause: RootCause;
  drills: Drill[];
  contradictions: { id: string; why: string }[];
  missFlight: ShotResult;
  fixFlight: ShotResult;
  band: ShotResult[];
  missDiagram: DPlaneDiagram;
  fixDiagram: DPlaneDiagram;
  /** Rendered, handedness-filled copy for the result card. */
  copy: { headline: string; shape: string; cause: string; ignoreNoise: string; feel: string; real: string };
}

/** Full result for the "Fault vs Fix" ghost lab. */
export function diagnose(faultId: FaultId, clues: Clues | undefined, hand: Hand = 'rh'): Diagnosis {
  const fault = faultById(faultId);
  if (!fault) throw new Error('Unknown fault: ' + faultId);
  const cause = resolveCause(fault, clues);
  const missInput = clues?.club && clues.club !== fault.miss.club && fault.group !== 'putting' && clues.club !== 'putter'
    ? { ...fault.miss, club: clues.club, aoa: undefined }
    : fault.miss;
  const fixInput = missInput === fault.miss ? fault.fix : { ...fault.fix, club: missInput.club, aoa: undefined };
  return {
    fault,
    hand,
    skipped: cluesSkipped(clues),
    cause,
    drills: cause.drills.map((id) => drillById(id)).filter((d): d is Drill => !!d),
    contradictions: detectContradictions(faultId, clues).map((r) => ({ id: r.id, why: fillHand(r.why, hand) })),
    missFlight: simulateShot(missInput, hand),
    fixFlight: simulateShot(fixInput, hand),
    band: sampleBand(missInput, fault.band, hand, 5),
    missDiagram: dplaneDiagram(missInput, hand),
    fixDiagram: dplaneDiagram(fixInput, hand),
    copy: {
      headline: fillHand(fault.headline, hand),
      shape: fillHand(fault.shape, hand),
      cause: fillHand(cause.label, hand),
      ignoreNoise: fillHand(cause.ignoreNoise, hand),
      feel: fillHand(cause.feel, hand),
      real: fillHand(cause.real, hand),
    },
  };
}

/** Default (skipped-clue) tuple per fault, used by the distinct-defaults test and QA. */
export function defaultTuples() {
  return FAULTS.map((f) => {
    const c = f.causes[0];
    return { fault: f.id, cause: c.id, feel: c.feel, drills: c.drills.join('+') };
  });
}
