/**
 * Range session model + stats (spec RG-02, RG-03, RG-05). Pure, DOM-free, unit-testable.
 * Persists to localStorage 'bt.v3.sessions' as a versioned object { v: 1, sessions, active }.
 * Every read is defensive: malformed JSON, wrong shapes and old v2 keys never throw.
 */

export const SESSIONS_KEY = 'bt.v3.sessions';
export const SCHEMA_V = 1;
/** Old v2 (Studio era) keys, migrated once into v3. */
export const V2_KEYS = { sessions: 'bt2.sessions', shots: 'bt2.shots' } as const;

export type ClubId = 'driver' | 'wood' | 'iron7' | 'wedge' | 'chip' | 'putter';
export const CLUBS: { id: ClubId; label: string }[] = [
  { id: 'driver', label: 'Driver' }, { id: 'wood', label: 'Wood / Hyb' }, { id: 'iron7', label: '7-Iron' },
  { id: 'wedge', label: 'Wedge' }, { id: 'chip', label: 'Chip' }, { id: 'putter', label: 'Putter' },
];
export const clubLabel = (c: ClubId) => CLUBS.find((x) => x.id === c)?.label ?? c;
export const isClub = (v: unknown): v is ClubId => typeof v === 'string' && CLUBS.some((c) => c.id === v);

export type Contact = 'pure' | 'thin' | 'fat' | 'heel' | 'toe' | 'topped' | 'shank';
export const CONTACTS: { id: Contact; label: string }[] = [
  { id: 'pure', label: 'Clean hit' }, { id: 'thin', label: 'Thin' }, { id: 'fat', label: 'Fat' }, { id: 'heel', label: 'Heel' },
  { id: 'toe', label: 'Toe' }, { id: 'topped', label: 'Topped' }, { id: 'shank', label: 'Shank' },
];
const isContact = (v: unknown): v is Contact => typeof v === 'string' && CONTACTS.some((c) => c.id === v);

export type Dir = 'left' | 'straight' | 'right';
const isDir = (v: unknown): v is Dir => v === 'left' || v === 'straight' || v === 'right';

export interface Shot {
  id: string;
  club: ClubId;
  /** Lateral offset in yards from the target line (+ = right). Absent when logged without a landing spot (migrated v2 data). */
  x?: number;
  /** Depth in yards relative to the target centre (+ = long, past the target). */
  y?: number;
  inTarget?: boolean;
  contact?: Contact;
  dir?: Dir;
  note?: string;
  /** Migrated from v2 (counts only, no landing spot). */
  legacy?: boolean;
}
export interface Session { id: string; startedAt: string; endedAt: string; shots: Shot[]; legacy?: boolean; }
export interface ActiveSession { id: string; startedAt: string; shots: Shot[]; }
export interface Store { v: 1; sessions: Session[]; active: ActiveSession | null; }

export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

/** Target geometry (yards). The target zone is a fairway-style ellipse around the target centre. */
export const TARGET = { rx: 15, ry: 22, halfW: 42, yMin: -48, yMax: 48, straightBand: 4 } as const;

export const emptyStore = (): Store => ({ v: 1, sessions: [], active: null });

let seq = 0;
export function uid(prefix = 's'): string {
  seq = (seq + 1) % 1e6;
  return prefix + Date.now().toString(36) + seq.toString(36) + Math.floor(Math.random() * 1296).toString(36);
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const iso = (v: unknown): string | null => {
  if (typeof v !== 'string' && typeof v !== 'number') return null;
  const d = new Date(v); return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

export function inTargetZone(x: number, y: number): boolean {
  return (x / TARGET.rx) ** 2 + (y / TARGET.ry) ** 2 <= 1 + 1e-9;
}
export function dirFromX(x: number): Dir {
  return x < -TARGET.straightBand ? 'left' : x > TARGET.straightBand ? 'right' : 'straight';
}

/** Normalise one shot; returns null if unusable. */
export function cleanShot(raw: unknown, fallbackClub: ClubId = 'iron7'): Shot | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const s: Shot = { id: typeof r.id === 'string' && r.id ? r.id.slice(0, 40) : uid('b'), club: isClub(r.club) ? r.club : fallbackClub };
  if (num(r.x) && num(r.y)) {
    s.x = Math.round(clamp(r.x, -TARGET.halfW, TARGET.halfW) * 10) / 10;
    s.y = Math.round(clamp(r.y, TARGET.yMin, TARGET.yMax) * 10) / 10;
    s.inTarget = inTargetZone(s.x, s.y);
  }
  if (isContact(r.contact)) s.contact = r.contact;
  if (isDir(r.dir)) s.dir = r.dir; else if (s.x !== undefined) s.dir = dirFromX(s.x);
  if (typeof r.note === 'string' && r.note.trim()) s.note = r.note.trim().slice(0, 120);
  if (r.legacy === true) s.legacy = true;
  return s;
}

function cleanSession(raw: unknown): Session | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.shots)) return null;
  const shots = r.shots.map((s) => cleanShot(s)).filter((s): s is Shot => !!s);
  if (!shots.length) return null;
  const ended = iso(r.endedAt) ?? iso(r.startedAt) ?? new Date(0).toISOString();
  const started = iso(r.startedAt) ?? ended;
  const s: Session = { id: typeof r.id === 'string' && r.id ? r.id.slice(0, 40) : uid('s'), startedAt: started, endedAt: ended, shots };
  if (r.legacy === true) s.legacy = true;
  return s;
}

function cleanActive(raw: unknown): ActiveSession | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.shots)) return null;
  return {
    id: typeof r.id === 'string' && r.id ? r.id.slice(0, 40) : uid('a'),
    startedAt: iso(r.startedAt) ?? new Date().toISOString(),
    shots: r.shots.map((s) => cleanShot(s)).filter((s): s is Shot => !!s),
  };
}

/** Parse any stored/imported v3 payload. Returns null when it is not a usable v3 store. */
export function parseStore(raw: unknown): Store | null {
  let v: unknown = raw;
  if (typeof raw === 'string') { try { v = JSON.parse(raw); } catch { return null; } }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (o.v !== undefined && o.v !== SCHEMA_V) return null;
  if (!Array.isArray(o.sessions)) return null;
  return { v: 1, sessions: o.sessions.map(cleanSession).filter((s): s is Session => !!s), active: cleanActive(o.active) };
}

/** Convert v2 sessions ([{ date, counts: { pure, thin, fat, slice, hook, push }, total }]) to v3 sessions. */
export function migrateV2Sessions(raw: unknown): Session[] {
  let v: unknown = raw;
  if (typeof raw === 'string') { try { v = JSON.parse(raw); } catch { return []; } }
  if (!Array.isArray(v)) return [];
  const out: Session[] = [];
  for (const rec of v) {
    if (!rec || typeof rec !== 'object') continue;
    const r = rec as Record<string, unknown>;
    const when = iso(r.date); if (!when) continue;
    const counts = r.counts && typeof r.counts === 'object' ? (r.counts as Record<string, unknown>) : {};
    const shots: Shot[] = [];
    const add = (n: unknown, patch: Partial<Shot>) => { const k = num(n) ? Math.min(500, Math.max(0, Math.floor(n))) : 0; for (let i = 0; i < k; i++) shots.push({ id: uid('b'), club: 'iron7', legacy: true, ...patch }); };
    add(counts.pure, { contact: 'pure' });
    add(counts.thin, { contact: 'thin' });
    add(counts.fat, { contact: 'fat' });
    add(counts.slice, { dir: 'right' });
    add(counts.hook, { dir: 'left' });
    add(counts.push, { dir: 'right' });
    if (!shots.length && num(r.total) && r.total > 0) add(r.total, {});
    if (shots.length) out.push({ id: uid('s'), startedAt: when, endedAt: when, shots, legacy: true });
  }
  return out;
}

function migrateV2Shots(raw: string | null): Shot[] {
  if (!raw) return [];
  let v: unknown; try { v = JSON.parse(raw); } catch { return []; }
  if (!Array.isArray(v)) return [];
  const out: Shot[] = [];
  for (const t of v) {
    if (t === 'pure' || t === 'thin' || t === 'fat') out.push({ id: uid('b'), club: 'iron7', contact: t, legacy: true });
    else if (t === 'slice' || t === 'push') out.push({ id: uid('b'), club: 'iron7', dir: 'right', legacy: true });
    else if (t === 'hook') out.push({ id: uid('b'), club: 'iron7', dir: 'left', legacy: true });
  }
  return out;
}

const safeGet = (kv: KV, k: string): string | null => { try { return kv.getItem(k); } catch { return null; } };

/**
 * Load the store. If no v3 data exists yet, migrate old v2 keys once (and remember it by writing v3).
 * Never throws: unreadable data yields an empty store.
 */
export function loadStore(kv: KV | null): { store: Store; migrated: number } {
  if (!kv) return { store: emptyStore(), migrated: 0 };
  const cur = safeGet(kv, SESSIONS_KEY);
  if (cur !== null) return { store: parseStore(cur) ?? emptyStore(), migrated: 0 };
  const v2s = safeGet(kv, V2_KEYS.sessions);
  const v2b = safeGet(kv, V2_KEYS.shots);
  if (v2s === null && v2b === null) return { store: emptyStore(), migrated: 0 };
  const sessions = migrateV2Sessions(v2s);
  const pend = migrateV2Shots(v2b);
  const store: Store = { v: 1, sessions, active: pend.length ? { id: uid('a'), startedAt: new Date().toISOString(), shots: pend } : null };
  saveStore(kv, store);
  return { store, migrated: sessions.length };
}

export function saveStore(kv: KV | null, store: Store): boolean {
  if (!kv) return false;
  try { kv.setItem(SESSIONS_KEY, JSON.stringify({ v: SCHEMA_V, sessions: store.sessions, active: store.active })); return true; } catch { return false; }
}

export function startSession(store: Store, now = new Date()): Store {
  if (store.active) return store;
  return { ...store, active: { id: uid('a'), startedAt: now.toISOString(), shots: [] } };
}

export function addShot(store: Store, shot: Omit<Shot, 'id'> & { id?: string }): Store {
  if (!store.active) return store;
  const s = cleanShot({ ...shot, id: shot.id ?? uid('b') }); if (!s) return store;
  return { ...store, active: { ...store.active, shots: [...store.active.shots, s] } };
}

/** Patch the most recent shot. Passing the current contact again clears it (toggle). */
export function updateLastShot(store: Store, patch: Partial<Pick<Shot, 'contact' | 'dir' | 'note' | 'club'>>): Store {
  if (!store.active || !store.active.shots.length) return store;
  const shots = store.active.shots.slice();
  const last = { ...shots[shots.length - 1] };
  if ('contact' in patch) { if (patch.contact === undefined || last.contact === patch.contact) delete last.contact; else if (isContact(patch.contact)) last.contact = patch.contact; }
  if ('dir' in patch && (patch.dir === undefined || isDir(patch.dir))) { if (patch.dir === undefined) delete last.dir; else last.dir = patch.dir; }
  if ('note' in patch) { if (patch.note && patch.note.trim()) last.note = patch.note.trim().slice(0, 120); else delete last.note; }
  if ('club' in patch && isClub(patch.club)) last.club = patch.club;
  shots[shots.length - 1] = last;
  return { ...store, active: { ...store.active, shots } };
}

export function undoShot(store: Store): Store {
  if (!store.active || !store.active.shots.length) return store;
  return { ...store, active: { ...store.active, shots: store.active.shots.slice(0, -1) } };
}

/** Save the active session. A session with zero shots is discarded, never saved. */
export function endSession(store: Store, now = new Date()): { store: Store; saved: Session | null } {
  const a = store.active;
  if (!a || !a.shots.length) return { store: { ...store, active: null }, saved: null };
  const saved: Session = { id: a.id, startedAt: a.startedAt, endedAt: now.toISOString(), shots: a.shots };
  return { store: { v: 1, sessions: [...store.sessions, saved], active: null }, saved };
}

export function deleteSession(store: Store, id: string): Store {
  return { ...store, sessions: store.sessions.filter((s) => s.id !== id) };
}

export function clearAll(): Store { return emptyStore(); }

/* ------------------------------------------------------------------ stats */
export interface Summary {
  sessions: number;
  shots: number;
  located: number;
  inside: number;
  /** % of located shots inside the target zone, null if none were located. */
  insidePct: number | null;
  tagged: number;
  pure: number;
  /** % pure among shots with a contact tag, null if none tagged. */
  purePct: number | null;
  mix: Record<Contact, number>;
}

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : null);

export function summarize(sessions: Session[], club: ClubId | 'all' = 'all'): Summary {
  const mix = Object.fromEntries(CONTACTS.map((c) => [c.id, 0])) as Record<Contact, number>;
  let shots = 0, located = 0, inside = 0, tagged = 0, pure = 0, n = 0;
  for (const s of sessions) {
    const list = club === 'all' ? s.shots : s.shots.filter((b) => b.club === club);
    if (list.length) n++;
    for (const b of list) {
      shots++;
      if (b.x !== undefined && b.y !== undefined) { located++; if (b.inTarget ?? inTargetZone(b.x, b.y)) inside++; }
      if (b.contact) { tagged++; mix[b.contact]++; if (b.contact === 'pure') pure++; }
    }
  }
  return { sessions: n, shots, located, inside, insidePct: pct(inside, located), tagged, pure, purePct: pct(pure, tagged), mix };
}

export const sessionSummary = (s: Session, club: ClubId | 'all' = 'all') => summarize([s], club);

/** Chronological points for the trend sparkline (the last n sessions that contain the filtered club). */
export function trend(sessions: Session[], club: ClubId | 'all' = 'all', n = 10): { id: string; endedAt: string; value: number; metric: 'inside' | 'pure' }[] {
  const sorted = [...sessions].sort((a, b) => a.endedAt.localeCompare(b.endedAt));
  const pts: { id: string; endedAt: string; value: number; metric: 'inside' | 'pure' }[] = [];
  for (const s of sorted) {
    const m = sessionSummary(s, club);
    if (!m.shots) continue;
    if (m.insidePct !== null) pts.push({ id: s.id, endedAt: s.endedAt, value: m.insidePct, metric: 'inside' });
    else if (m.purePct !== null) pts.push({ id: s.id, endedAt: s.endedAt, value: m.purePct, metric: 'pure' });
  }
  return pts.slice(-n);
}

/** Clubs used in a session, most-used first. */
export function sessionClubs(s: Session): ClubId[] {
  const c = new Map<ClubId, number>();
  for (const b of s.shots) c.set(b.club, (c.get(b.club) ?? 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1]).map((e) => e[0]);
}

/** 1-sigma dispersion ellipse (covariance) of located shots, in yards. Null with fewer than 3 located shots. */
export function dispersionEllipse(shots: Shot[]): { cx: number; cy: number; rx: number; ry: number; angle: number } | null {
  const p = shots.filter((s) => s.x !== undefined && s.y !== undefined).map((s) => [s.x!, s.y!] as const);
  if (p.length < 3) return null;
  const cx = p.reduce((a, q) => a + q[0], 0) / p.length, cy = p.reduce((a, q) => a + q[1], 0) / p.length;
  let xx = 0, yy = 0, xy = 0;
  for (const [x, y] of p) { xx += (x - cx) ** 2; yy += (y - cy) ** 2; xy += (x - cx) * (y - cy); }
  xx /= p.length; yy /= p.length; xy /= p.length;
  const tr = xx + yy, det = xx * yy - xy * xy;
  const disc = Math.sqrt(Math.max(0, (tr * tr) / 4 - det));
  const l1 = tr / 2 + disc, l2 = Math.max(0, tr / 2 - disc);
  const angle = Math.abs(xy) < 1e-9 ? (xx >= yy ? 0 : Math.PI / 2) : Math.atan2(l1 - xx, xy);
  return { cx, cy, rx: Math.sqrt(l1), ry: Math.sqrt(l2), angle };
}

/* ------------------------------------------------------------------ export / import */
export function exportJSON(store: Store, now = new Date()): string {
  return JSON.stringify({ app: "Beginner's Tee", kind: 'range-sessions', v: SCHEMA_V, exportedAt: now.toISOString(), sessions: store.sessions }, null, 2);
}

export type ImportResult = { ok: true; store: Store; added: number; skipped: number } | { ok: false; error: string };

/** Validate and merge an exported file. Existing sessions with the same id are skipped (no duplicates). */
export function importJSON(store: Store, text: string): ImportResult {
  let v: unknown;
  try { v = JSON.parse(text); } catch { return { ok: false, error: 'That file is not readable JSON.' }; }
  let list: unknown = null;
  if (Array.isArray(v)) list = v; // tolerate a bare array
  else if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if (o.v !== undefined && o.v !== SCHEMA_V) return { ok: false, error: 'That file uses a version this app does not know.' };
    list = o.sessions;
  }
  if (!Array.isArray(list)) {
    if (!list) return { ok: false, error: 'No range sessions found in that file.' };
  }
  const clean = Array.isArray(list) ? list.map(cleanSession).filter((s): s is Session => !!s) : [];
  if (!clean.length) return { ok: false, error: 'No valid range sessions found in that file.' };
  const ids = new Set(store.sessions.map((s) => s.id));
  const add = clean.filter((s) => !ids.has(s.id));
  const sessions = [...store.sessions, ...add].sort((a, b) => a.endedAt.localeCompare(b.endedAt));
  return { ok: true, store: { ...store, sessions }, added: add.length, skipped: clean.length - add.length };
}

/** Format an ISO date in US Eastern time, e.g. "Dec 17, 3:36 PM". */
export function formatET(isoStr: string, withTime = true): string {
  const d = new Date(isoStr); if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}) }).format(d);
}
