/** Delegated tap-to-define handler: any [data-gloss="<id>"] element (static or created at runtime) opens the popover. */
import { termById } from '../content/glossary';

/** Create a chip element at runtime (for content rendered from TS). */
export function glossChip(id: string): HTMLButtonElement | null {
  const t = termById(id); if (!t) return null;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'gloss-chip'; b.dataset.gloss = t.id; b.setAttribute('aria-haspopup', 'dialog'); b.textContent = t.term;
  return b;
}

let bound = false;
export function bindGlossary() {
  if (bound) return; bound = true;
  const pop = document.getElementById('bt-gloss-pop'); if (!pop) return;
  const term = document.getElementById('bt-gloss-term')!; const def = document.getElementById('bt-gloss-def')!;
  const close = document.getElementById('bt-gloss-close') as HTMLButtonElement;
  let opener: HTMLElement | null = null;
  document.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-gloss]');
    if (!el) return;
    const t = termById(el.dataset.gloss!); if (!t) return;
    term.textContent = t.term; def.textContent = t.def; pop.hidden = false; opener = el; close.focus();
  });
  close.addEventListener('click', () => { pop.hidden = true; opener?.focus(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !pop.hidden) { pop.hidden = true; opener?.focus(); } });
}
