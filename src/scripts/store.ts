// Local-only persistence for progress, feels, drill queue and range sessions.
const K = { mastered: 'bt2.mastered', feels: 'bt2.feels', queue: 'bt2.queue', shots: 'bt2.shots', sessions: 'bt2.sessions', reps: 'bt2.reps' };
function get<T>(key: string, def: T): T {
  try { const v = localStorage.getItem(key); return v ? (JSON.parse(v) as T) : def; } catch { return def; }
}
function set(key: string, v: unknown) { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private mode */ } window.dispatchEvent(new CustomEvent('bt:store')); }

export const BASE = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
export const url = (p: string) => BASE + p;

export function mastered(): string[] { return get<string[]>(K.mastered, []); }
export function setMastered(id: string, on: boolean) { const m = new Set(mastered()); if (on) m.add(id); else m.delete(id); set(K.mastered, [...m]); }

export interface Feel { id: string; text: string; src: string; }
export const MAX_FEELS = 2;
export function feels(): Feel[] { return get<Feel[]>(K.feels, []); }
export function addFeel(f: Feel): { ok: boolean; msg: string } {
  const cur = feels();
  if (cur.some((x) => x.id === f.id || x.text === f.text)) return { ok: false, msg: 'Already in your Feel Locker' };
  if (cur.length >= MAX_FEELS) return { ok: false, msg: 'Locker full: 2 feels max. Swap one in Range.' };
  set(K.feels, [...cur, f]); return { ok: true, msg: 'Feel locked in (' + (cur.length + 1) + '/2)' };
}
export function removeFeel(id: string) { set(K.feels, feels().filter((f) => f.id !== id)); }

export function queue(): string[] { return get<string[]>(K.queue, []); }
export function addToQueue(id: string): string { const q = queue(); if (q.includes(id)) return 'Already in your Range Session'; set(K.queue, [...q, id]); return 'Added to Range Session'; }
export function removeFromQueue(id: string) { set(K.queue, queue().filter((x) => x !== id)); }

export function reps(): Record<string, number> { return get<Record<string, number>>(K.reps, {}); }
export function setReps(id: string, n: number) { const r = reps(); r[id] = Math.max(0, n); set(K.reps, r); }

export type ShotType = 'pure' | 'thin' | 'fat' | 'slice' | 'hook' | 'push';
export const SHOT_TYPES: { id: ShotType; label: string; color: string }[] = [
  { id: 'pure', label: 'Pure', color: '#22A06B' }, { id: 'thin', label: 'Thin', color: '#5B9BD5' }, { id: 'fat', label: 'Fat', color: '#B9854B' },
  { id: 'slice', label: 'Slice', color: '#E5534B' }, { id: 'hook', label: 'Hook', color: '#8E6FD8' }, { id: 'push', label: 'Push', color: '#E3A83B' },
];
export function shots(): ShotType[] { return get<ShotType[]>(K.shots, []); }
export function setShots(s: ShotType[]) { set(K.shots, s); }
export interface SessionRec { date: string; counts: Record<ShotType, number>; total: number; }
export function sessions(): SessionRec[] { return get<SessionRec[]>(K.sessions, []); }
export function saveSession(rec: SessionRec) { set(K.sessions, [...sessions(), rec].slice(-20)); }

export function toast(msg: string) {
  const el = document.getElementById('toast'); if (!el) return;
  el.textContent = msg; el.classList.add('show');
  window.clearTimeout(Number(el.dataset.t || 0));
  el.dataset.t = String(window.setTimeout(() => el.classList.remove('show'), 2400));
}
export const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T | null;
export const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => Array.from(root.querySelectorAll(sel)) as T[];
export function pressed(group: Element[], on: Element) { for (const g of group) g.setAttribute('aria-pressed', String(g === on)); }
