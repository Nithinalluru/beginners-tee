/** Range session store, stats and migration tests (spec RG-02, RG-03, RG-05). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SESSIONS_KEY, addShot, clearAll, deleteSession, dispersionEllipse, emptyStore, endSession, exportJSON, formatET, importJSON,
  inTargetZone, loadStore, parseStore, saveStore, startSession, summarize, trend, undoShot, updateLastShot, type KV, type Store,
} from '../src/lib/sessions.ts';

function memKV(init: Record<string, string> = {}): KV & { data: Record<string, string> } {
  const data = { ...init };
  return { data, getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = v; }, removeItem: (k) => { delete data[k]; } };
}

function session(store: Store, shots: Parameters<typeof addShot>[1][], day = 1): Store {
  let s = startSession(store, new Date(Date.UTC(2026, 11, day, 15)));
  for (const b of shots) s = addShot(s, b);
  return endSession(s, new Date(Date.UTC(2026, 11, day, 16))).store;
}

test('empty store: no sessions, no active session, nothing saved', () => {
  const kv = memKV();
  const { store, migrated } = loadStore(kv);
  assert.deepEqual(store, emptyStore());
  assert.equal(migrated, 0);
  assert.equal(kv.data[SESSIONS_KEY], undefined);
  const m = summarize(store.sessions);
  assert.equal(m.shots, 0);
  assert.equal(m.sessions, 0);
  assert.equal(m.insidePct, null);
  assert.equal(m.purePct, null);
  assert.deepEqual(trend(store.sessions), []);
});

test('ending a session with zero shots saves nothing', () => {
  const r = endSession(startSession(emptyStore()));
  assert.equal(r.saved, null);
  assert.equal(r.store.sessions.length, 0);
  assert.equal(r.store.active, null);
});

test('target zone is a fairway ellipse: inside, edge and outside', () => {
  assert.equal(inTargetZone(0, 0), true);
  assert.equal(inTargetZone(15, 0), true);
  assert.equal(inTargetZone(0, 22), true);
  assert.equal(inTargetZone(16, 0), false);
  assert.equal(inTargetZone(12, 18), false);
});

test('stats math: shots, % inside target, contact mix, pure %', () => {
  let s = session(emptyStore(), [
    { club: 'iron7', x: 0, y: 0, contact: 'pure' },
    { club: 'iron7', x: 5, y: -10, contact: 'thin' },
    { club: 'iron7', x: 25, y: 5, contact: 'toe' },
    { club: 'driver', x: -30, y: 0, contact: 'pure' },
  ], 1);
  s = session(s, [
    { club: 'driver', x: 2, y: 3 },
    { club: 'driver', x: 0, y: 40, contact: 'fat' },
  ], 2);
  const all = summarize(s.sessions);
  assert.equal(all.sessions, 2);
  assert.equal(all.shots, 6);
  assert.equal(all.located, 6);
  assert.equal(all.inside, 3);
  assert.equal(all.insidePct, 50);
  assert.equal(all.tagged, 5);
  assert.equal(all.pure, 2);
  assert.equal(all.purePct, 40);
  assert.equal(all.mix.pure, 2);
  assert.equal(all.mix.thin, 1);
  assert.equal(all.mix.toe, 1);
  assert.equal(all.mix.fat, 1);
  assert.equal(all.mix.heel, 0);

  const driver = summarize(s.sessions, 'driver');
  assert.equal(driver.shots, 3);
  assert.equal(driver.sessions, 2);
  assert.equal(driver.insidePct, 33);
  const wedge = summarize(s.sessions, 'wedge');
  assert.equal(wedge.shots, 0);
  assert.equal(wedge.insidePct, null);
});

test('% inside ignores shots without a landing spot (migrated older data)', () => {
  const s = session(emptyStore(), [{ club: 'iron7', x: 0, y: 0 }, { club: 'iron7', contact: 'fat' }]);
  const m = summarize(s.sessions);
  assert.equal(m.shots, 2);
  assert.equal(m.located, 1);
  assert.equal(m.insidePct, 100);
});

test('miss direction is derived from the landing spot and can be overridden', () => {
  let s = startSession(emptyStore());
  s = addShot(s, { club: 'iron7', x: -12, y: 0 });
  assert.equal(s.active!.shots[0].dir, 'left');
  s = addShot(s, { club: 'iron7', x: 1, y: 0 });
  assert.equal(s.active!.shots[1].dir, 'straight');
  s = addShot(s, { club: 'iron7', x: 14, y: 0 });
  assert.equal(s.active!.shots[2].dir, 'right');
  s = updateLastShot(s, { dir: 'left' });
  assert.equal(s.active!.shots[2].dir, 'left');
});

test('contact tag toggles off when tapped again; undo removes the last ball', () => {
  let s = startSession(emptyStore());
  s = addShot(s, { club: 'wedge', x: 0, y: 0 });
  s = updateLastShot(s, { contact: 'fat', note: '  heavy  ' });
  assert.equal(s.active!.shots[0].contact, 'fat');
  assert.equal(s.active!.shots[0].note, 'heavy');
  s = updateLastShot(s, { contact: 'fat' });
  assert.equal(s.active!.shots[0].contact, undefined);
  s = addShot(s, { club: 'wedge', x: 3, y: 3 });
  s = undoShot(s);
  assert.equal(s.active!.shots.length, 1);
});

test('trend uses the last 10 sessions in date order', () => {
  let s = emptyStore();
  for (let d = 1; d <= 12; d++) s = session(s, [{ club: 'iron7', x: 0, y: 0 }, { club: 'iron7', x: d % 2 ? 30 : 0, y: 0 }], d);
  const tr = trend(s.sessions, 'all', 10);
  assert.equal(tr.length, 10);
  for (let i = 1; i < tr.length; i++) assert.ok(tr[i - 1].endedAt < tr[i].endedAt);
  assert.equal(tr[0].endedAt, s.sessions[2].endedAt);
  assert.ok(tr.every((p) => p.metric === 'inside'));
});

test('dispersion ellipse needs 3 located shots and centres on their mean', () => {
  assert.equal(dispersionEllipse([{ id: 'a', club: 'iron7', x: 0, y: 0 }]), null);
  const e = dispersionEllipse([
    { id: 'a', club: 'iron7', x: -4, y: 0 }, { id: 'b', club: 'iron7', x: 4, y: 0 }, { id: 'c', club: 'iron7', x: 0, y: 6 }, { id: 'd', club: 'iron7', x: 0, y: -6 },
  ])!;
  assert.ok(e);
  assert.ok(Math.abs(e.cx) < 1e-9 && Math.abs(e.cy) < 1e-9);
  assert.ok(e.rx >= e.ry);
});

test('malformed storage never crashes and yields an empty store', () => {
  for (const bad of ['{not json', 'null', '42', '"str"', '[]', '{"v":1}', '{"v":1,"sessions":"x"}', '{"v":99,"sessions":[]}']) {
    const { store } = loadStore(memKV({ [SESSIONS_KEY]: bad }));
    assert.deepEqual(store, emptyStore(), bad);
  }
  const weird = JSON.stringify({ v: 1, sessions: [null, 3, { shots: 'no' }, { shots: [] }, { id: 'ok', endedAt: 'garbage', shots: [null, { club: 'laser', x: 'a', y: 2, contact: 'boom' }, { club: 'wedge', x: 999, y: -999 }] }], active: { shots: [7] } });
  const st = parseStore(weird)!;
  assert.equal(st.sessions.length, 1);
  assert.equal(st.sessions[0].shots.length, 2);
  assert.equal(st.sessions[0].shots[0].club, 'iron7');
  assert.equal(st.sessions[0].shots[0].contact, undefined);
  assert.equal(st.sessions[0].shots[1].x, 42);
  assert.equal(st.sessions[0].shots[1].y, -48);
  assert.deepEqual(st.active!.shots, []);
  const throwing: KV = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('quota'); }, removeItem: () => {} };
  assert.deepEqual(loadStore(throwing).store, emptyStore());
  assert.equal(saveStore(throwing, emptyStore()), false);
  assert.deepEqual(loadStore(null).store, emptyStore());
});

test('migrates old v2 keys once into bt.v3.sessions', () => {
  const kv = memKV({ 'bt2.sessions': JSON.stringify([{ date: '2026-10-01T14:00:00Z', counts: { pure: 3, thin: 1, slice: 2 }, total: 6 }, { date: 'bad' }]) });
  const { store, migrated } = loadStore(kv);
  assert.equal(migrated, 1);
  assert.equal(store.sessions.length, 1);
  assert.equal(store.sessions[0].shots.length, 6);
  assert.equal(store.sessions[0].legacy, true);
  assert.ok(kv.data[SESSIONS_KEY]);
  const again = loadStore(kv);
  assert.equal(again.migrated, 0);
  assert.equal(again.store.sessions.length, 1);
  const junk = loadStore(memKV({ 'bt2.sessions': 'nope', 'bt2.shots': '{' }));
  assert.deepEqual(junk.store.sessions, []);
});

test('storage round-trip keeps sessions and an in-progress session', () => {
  const kv = memKV();
  let s = session(emptyStore(), [{ club: 'chip', x: 1, y: 1, contact: 'pure' }]);
  s = addShot(startSession(s), { club: 'putter', x: 0, y: 2 });
  assert.equal(saveStore(kv, s), true);
  const back = loadStore(kv).store;
  assert.equal(back.sessions.length, 1);
  assert.equal(back.active!.shots.length, 1);
  assert.equal(back.active!.shots[0].club, 'putter');
});

test('export/import round-trip, duplicate skip and validation', () => {
  let s = session(emptyStore(), [{ club: 'iron7', x: 0, y: 0, contact: 'pure', note: 'nice' }], 1);
  s = session(s, [{ club: 'driver', x: 20, y: -5, contact: 'heel' }], 2);
  const json = exportJSON(s);
  const parsed = JSON.parse(json);
  assert.equal(parsed.v, 1);
  const r = importJSON(emptyStore(), json);
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.added, 2);
    assert.deepEqual(r.store.sessions.map((x) => x.shots), s.sessions.map((x) => x.shots));
    const dup = importJSON(r.store, json);
    assert.ok(dup.ok && dup.added === 0 && dup.skipped === 2 && dup.store.sessions.length === 2);
  }
  for (const bad of ['nope', '{}', '{"sessions":[]}', '{"sessions":[{"shots":[]}]}', '[]', '{"v":7,"sessions":[{"shots":[{}]}]}']) {
    assert.equal(importJSON(emptyStore(), bad).ok, false, bad);
  }
});

test('delete one session and clear all', () => {
  let s = session(emptyStore(), [{ club: 'iron7', x: 0, y: 0 }], 1);
  s = session(s, [{ club: 'iron7', x: 0, y: 0 }], 2);
  const one = deleteSession(s, s.sessions[0].id);
  assert.equal(one.sessions.length, 1);
  assert.deepEqual(clearAll(), emptyStore());
});

test('history dates are formatted in Eastern time', () => {
  assert.equal(formatET('2026-12-17T20:47:00Z'), 'Dec 17, 3:47 PM');
  assert.equal(formatET('2026-12-18T03:30:00Z', false), 'Dec 17');
  assert.equal(formatET('garbage'), '');
});
