/**
 * Cross-tab "Today" store (spec IA-04): max 2 Feels + max 2 Drills, persisted in localStorage `bt.v3.today`.
 * Fix, Drills and Swing add to it; Range shows it. Pure data + tiny DOM-free helpers (safe in SSR).
 */
export const TODAY_KEY = 'bt.v3.today';
export const TODAY_MAX = 2;
export interface TodayFeel { id: string; feel: string; real?: string; source: string; href?: string; }
export interface TodayDrill { id: string; name: string; href?: string; }
export interface Today { feels: TodayFeel[]; drills: TodayDrill[]; }
export type AddResult = 'added' | 'exists' | 'full';

const empty = (): Today => ({ feels: [], drills: [] });

function ls(): Storage | null { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } }

export function readToday(): Today {
  const s = ls(); if (!s) return empty();
  try {
    const v = JSON.parse(s.getItem(TODAY_KEY) || 'null');
    if (!v || !Array.isArray(v.feels) || !Array.isArray(v.drills)) return empty();
    return { feels: v.feels.filter((f: TodayFeel) => f && typeof f.id === 'string' && typeof f.feel === 'string').slice(0, TODAY_MAX),
      drills: v.drills.filter((d: TodayDrill) => d && typeof d.id === 'string' && typeof d.name === 'string').slice(0, TODAY_MAX) };
  } catch { return empty(); }
}

export function writeToday(t: Today) {
  const s = ls(); if (!s) return;
  try { s.setItem(TODAY_KEY, JSON.stringify(t)); } catch { /* private mode */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('bt-today', { detail: t }));
}

export function addFeel(f: TodayFeel): AddResult {
  const t = readToday();
  if (t.feels.some((x) => x.id === f.id)) return 'exists';
  if (t.feels.length >= TODAY_MAX) return 'full';
  t.feels.push(f); writeToday(t); return 'added';
}
export function addDrill(d: TodayDrill): AddResult {
  const t = readToday();
  if (t.drills.some((x) => x.id === d.id)) return 'exists';
  if (t.drills.length >= TODAY_MAX) return 'full';
  t.drills.push(d); writeToday(t); return 'added';
}
/** Replace one item (swap sheet when the locker is full). */
export function swapFeel(oldId: string, f: TodayFeel) { const t = readToday(); t.feels = t.feels.filter((x) => x.id !== oldId).concat(f).slice(-TODAY_MAX); writeToday(t); }
export function swapDrill(oldId: string, d: TodayDrill) { const t = readToday(); t.drills = t.drills.filter((x) => x.id !== oldId).concat(d).slice(-TODAY_MAX); writeToday(t); }
export function removeFeel(id: string) { const t = readToday(); t.feels = t.feels.filter((x) => x.id !== id); writeToday(t); }
export function removeDrill(id: string) { const t = readToday(); t.drills = t.drills.filter((x) => x.id !== id); writeToday(t); }
