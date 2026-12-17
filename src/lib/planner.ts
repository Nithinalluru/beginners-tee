import { DRILLS, SKILL_LABEL, ACCESS_LABEL, type Access, type Drill, type Skill, type Stage } from '../data/drillLibrary';

export type Struggle = 'contact' | 'slice' | 'short' | 'putting' | 'nerves';
export type WeeklyTime = 30 | 60 | 120 | 180;

export interface PlanInput {
  stage: Stage;
  time: WeeklyTime;
  access: Access[];
  struggle: Struggle;
}
export interface Block { drill: Drill; minutes: number; note?: string }
export interface Session { n: number; minutes: number; warmup: string; blocks: Block[] }
export interface Week { n: number; theme: string; intent: string; sessions: Session[]; goal: string }
export interface Plan { input: PlanInput; weeks: Week[]; notes: string[]; headline: string }

export const STAGE_LABEL: Record<Stage, string> = {
  never: 'Never touched a club',
  range: 'Range-only',
  rounds: 'Played 1-3 rounds',
};
export const TIME_LABEL: Record<WeeklyTime, string> = { 30: '30 min', 60: '1 hr', 120: '2 hr', 180: '3 hr+' };
export const STRUGGLE_LABEL: Record<Struggle, string> = {
  contact: 'Contact (tops, chunks, whiffs)',
  slice: 'Slice',
  short: 'Short game',
  putting: 'Putting',
  nerves: 'Nerves',
};

const SESSIONS: Record<WeeklyTime, number[]> = { 30: [30], 60: [30, 30], 120: [40, 40, 40], 180: [45, 45, 45, 45] };

const BASE_WEIGHTS: Record<Stage, Record<Skill, number>> = {
  never: { setup: 3, contact: 3, putting: 2, short: 1.5, slice: 0, nerves: 0.5 },
  range: { setup: 1, contact: 3, putting: 2, short: 2, slice: 1, nerves: 1 },
  rounds: { setup: 0.5, contact: 2, putting: 3, short: 3, slice: 1, nerves: 2 },
};

const WEEKS = [
  { theme: 'Foundations', intent: 'Slow, small and correct. Quality over quantity: stop each drill when you hit the target twice.', reps: 'Base reps' },
  { theme: 'Build consistency', intent: 'Same drills, a little longer swing or distance. Keep the success targets honest.', reps: 'Base reps, slightly longer swings or putts' },
  { theme: 'Add pressure', intent: 'Score every drill. Use your pre-shot routine on every ball, as if it counts.', reps: 'Base reps, scored' },
  { theme: 'Course-ready test', intent: 'Mix clubs and targets like a real round. Finish the week with your milestone test.', reps: 'Base reps, one ball per target' },
];

function weightsFor(input: PlanInput, week: number): Record<Skill, number> {
  const w = { ...BASE_WEIGHTS[input.stage] };
  w[input.struggle] += 3;
  if (week === 0 && input.stage === 'never') w.setup += 2;
  if (week >= 2) w.nerves += week === 3 ? 2 : 1;
  if (week >= 1 && input.stage === 'never') w.setup = Math.max(0.5, w.setup - 2);
  return w;
}

export function availableDrills(input: PlanInput): Drill[] {
  return DRILLS.filter((d) => d.stages.includes(input.stage) && d.access.some((a) => input.access.includes(a)));
}

function warmupFor(input: PlanInput): string {
  const has = (a: Access) => input.access.includes(a);
  if (has('range') || has('backyard')) return '5 min: 4-4-6 breathing, 10 slow-motion swings, 10 easy wedge half swings';
  if (has('living')) return '5 min: 4-4-6 breathing, grip and setup in a mirror, 10 slow-motion swings (check the ceiling)';
  return '5 min: 4-4-6 breathing, 20 pendulum strokes on the mat';
}

export function normalizeInput(raw: Partial<PlanInput>): PlanInput {
  const stages: Stage[] = ['never', 'range', 'rounds'];
  const times: WeeklyTime[] = [30, 60, 120, 180];
  const accesses: Access[] = ['range', 'backyard', 'living', 'mat'];
  const struggles: Struggle[] = ['contact', 'slice', 'short', 'putting', 'nerves'];
  const access = (raw.access ?? []).filter((a): a is Access => accesses.includes(a));
  return {
    stage: raw.stage && stages.includes(raw.stage) ? raw.stage : 'never',
    time: raw.time && times.includes(raw.time) ? raw.time : 60,
    access: access.length ? access : ['range'],
    struggle: raw.struggle && struggles.includes(raw.struggle) ? raw.struggle : 'contact',
  };
}

export function buildPlan(rawInput: PlanInput): Plan {
  const input = normalizeInput(rawInput);
  const pool = availableDrills(input);
  const bySkill = new Map<Skill, Drill[]>();
  for (const d of pool) {
    const list = bySkill.get(d.skill) ?? [];
    list.push(d);
    bySkill.set(d.skill, list);
  }
  const notes: string[] = [];
  const rotation = new Map<Skill, number>();
  const weeks: Week[] = WEEKS.map((wk, wi) => {
    const weights = weightsFor(input, wi);
    const sessions: Session[] = SESSIONS[input.time].map((len, si) => {
      let remaining = len - 5;
      const used = new Map<Skill, number>();
      const usedIds = new Set<string>();
      const blocks: Block[] = [];
      let guard = 0;
      while (remaining >= 3 && guard++ < 20) {
        const skills = (Object.keys(weights) as Skill[])
          .filter((s) => weights[s] > 0 && (bySkill.get(s) ?? []).some((d) => !usedIds.has(d.id)))
          .map((s) => ({ s, score: weights[s] / (1 + (used.get(s) ?? 0) * 1.6) + ((si + wi) % 3 === 0 && s === input.struggle ? 0.5 : 0) }))
          .sort((a, b) => b.score - a.score);
        if (!skills.length) break;
        const skill = skills[0].s;
        const options = (bySkill.get(skill) ?? []).filter((d) => !usedIds.has(d.id));
        const r = rotation.get(skill) ?? 0;
        const drill = options[r % options.length];
        rotation.set(skill, r + 1);
        const minutes = Math.min(remaining, drill.minutes + (wi >= 1 && len >= 40 ? 2 : 0));
        blocks.push({ drill, minutes });
        usedIds.add(drill.id);
        used.set(skill, (used.get(skill) ?? 0) + 1);
        remaining -= minutes;
      }
      if (remaining > 0 && blocks.length) blocks[blocks.length - 1].minutes += remaining;
      return { n: si + 1, minutes: len, warmup: warmupFor(input), blocks };
    });
    return { n: wi + 1, theme: wk.theme, intent: wk.intent, sessions, goal: goalFor(input, wi) };
  });

  // Gaps: struggle that can't be trained with the chosen access
  if (!(bySkill.get(input.struggle) ?? []).length) {
    const gap: Record<Struggle, string> = {
      contact: 'Real contact needs real swings. Add at least one driving-range or backyard (net) session a week to work on it.',
      slice: 'A slice is a ball-flight problem, so you need to see the ball fly. Add one range visit a week; the at-home grip check still helps.',
      short: 'Chipping needs a little space. A backyard, a short-game area at the range or soft foam balls indoors all work.',
      putting: 'Putting is the easiest skill to train at home. A $20-40 putting mat or a strip of carpet and a coaster is enough.',
      nerves: 'Nerves shrink with a routine you have rehearsed. Use the breathing drill daily and practice your routine anywhere.',
    };
    notes.push(gap[input.struggle]);
  }
  if (input.access.length === 1 && input.access[0] === 'mat') notes.push('Mat-only weeks focus on putting and routine. When you can, add one range visit for full swings.');
  if (input.stage === 'never') notes.push('Consider one beginner lesson in your first month. NGF research links professional instruction to beginners sticking with golf.');
  if (input.time === 30) notes.push('30 minutes a week is enough to improve if you do it every week. Add 5-minute grip and putting reps at home on other days if you can.');
  notes.push('If a drill feels easy, hit the target twice and move on. If it falls apart, shorten the swing. Both are part of the plan.');

  const headline = STAGE_LABEL[input.stage] + ' · ' + TIME_LABEL[input.time] + '/week · ' + input.access.map((a) => ACCESS_LABEL[a]).join(', ') + ' · Focus: ' + STRUGGLE_LABEL[input.struggle];
  return { input, weeks, notes, headline };
}

function goalFor(input: PlanInput, week: number): string {
  const s = input.stage;
  if (week === 0) return s === 'never' ? 'Grip and setup feel the same every time.' : 'Hit every drill target at least once.';
  if (week === 1) return s === 'rounds' ? 'Two-putt from 20 feet 6 times out of 10.' : '7 of 10 half swings airborne (or 8/10 three-footers if you\'re home-only).';
  if (week === 2) return 'Use your pre-shot routine on every single ball or putt.';
  return s === 'never' ? 'Milestone: book your first range session or short-course visit.' : s === 'range' ? 'Milestone: play 9 holes on a par-3 or executive course.' : 'Milestone: play 9 holes and count every shot with double-par pickup.';
}

export function planToText(plan: Plan): string {
  const lines: string[] = [];
  lines.push("BEGINNER'S TEE — 4-WEEK PRACTICE PLAN");
  lines.push(plan.headline);
  lines.push('');
  for (const w of plan.weeks) {
    lines.push('WEEK ' + w.n + ': ' + w.theme.toUpperCase());
    lines.push(w.intent);
    for (const s of w.sessions) {
      lines.push('  Session ' + s.n + ' (' + s.minutes + ' min)');
      lines.push('    Warm-up: ' + s.warmup);
      for (const b of s.blocks) {
        lines.push('    • ' + b.drill.name + ' — ' + b.minutes + ' min, ' + b.drill.reps + '. Target: ' + b.drill.target);
      }
    }
    lines.push('  Week goal: ' + w.goal);
    lines.push('');
  }
  if (plan.notes.length) {
    lines.push('NOTES');
    plan.notes.forEach((n) => lines.push('- ' + n));
  }
  lines.push('');
  lines.push('Made with the free No-Handicap Practice Plan Builder at beginnerstee.com/practice-plan/');
  return lines.join('\n');
}

export { SKILL_LABEL, ACCESS_LABEL };
