import { load, save } from '../lib/storage';

type State = Record<string, boolean>;
const cache = new Map<string, State>();

function getState(key: string): State {
  if (!cache.has(key)) cache.set(key, load<State>('cl:' + key, {}));
  return cache.get(key)!;
}

function refresh(key: string) {
  const state = getState(key);
  document.querySelectorAll<HTMLInputElement>('input[data-cl="' + key + '"]').forEach((inp) => {
    inp.checked = Boolean(state[inp.dataset.id ?? '']);
    inp.closest('[data-cl-row]')?.toggleAttribute('data-done', inp.checked);
  });
  document.querySelectorAll<HTMLElement>('[data-progress-key="' + key + '"]').forEach((el) => {
    const ids = (el.dataset.progressIds ?? '').split(',').filter(Boolean);
    const done = ids.filter((id) => state[id]).length;
    const pct = ids.length ? Math.round((done / ids.length) * 100) : 0;
    el.querySelectorAll<HTMLElement>('[data-progress-bar]').forEach((b) => (b.style.width = pct + '%'));
    el.querySelectorAll<HTMLElement>('[data-progress-count]').forEach((c) => (c.textContent = done + '/' + ids.length));
    el.querySelectorAll<HTMLElement>('[data-progress-pct]').forEach((c) => (c.textContent = pct + '%'));
    el.toggleAttribute('data-complete', ids.length > 0 && done === ids.length);
    el.toggleAttribute('data-started', done > 0);
    el.setAttribute('aria-valuenow', String(pct));
  });
  document.dispatchEvent(new CustomEvent('bt:checklist', { detail: { key, state } }));
}

export function setAll(key: string, ids: string[], value: boolean) {
  const state = getState(key);
  ids.forEach((id) => (state[id] = value));
  save('cl:' + key, state);
  refresh(key);
}

export function initChecklists() {
  const keys = new Set<string>();
  document.querySelectorAll<HTMLInputElement>('input[data-cl]').forEach((inp) => {
    const key = inp.dataset.cl!;
    keys.add(key);
    inp.addEventListener('change', () => {
      const state = getState(key);
      state[inp.dataset.id ?? ''] = inp.checked;
      save('cl:' + key, state);
      refresh(key);
    });
  });
  document.querySelectorAll<HTMLElement>('[data-progress-key]').forEach((el) => keys.add(el.dataset.progressKey!));
  document.querySelectorAll<HTMLButtonElement>('[data-cl-reset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.clReset!;
      const ids = (btn.dataset.ids ?? '').split(',').filter(Boolean);
      if (window.confirm('Reset this checklist on this device?')) setAll(key, ids, false);
    });
  });
  keys.forEach(refresh);
}

export function getChecklist(key: string): State {
  return { ...getState(key) };
}
