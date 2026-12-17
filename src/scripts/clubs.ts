import { BAG, USED, BOX_SETS, NEW_PIECES, MARKETS, COSTCO_EDGE, SLOT_LABELS, PRICE_BASE, CONDITIONS, type Pick } from '../data/clubs';
import { $, $$, pressed } from './store';

const money = (n: number) => '$' + Math.round(n).toLocaleString('en-US');
const SLOT_COLORS: Record<string, string> = { driver: '#22A06B', wood: '#4FC08D', irons: '#E3A83B', wedges: '#F2C94C', putter: '#E5534B', bag: '#8E6FD8', set: '#22A06B' };
const ICON: Record<string, string> = {
  driver: '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M6 3l6 13" stroke="#C9D1CC" stroke-width="1.6"/><ellipse cx="15" cy="18" rx="6" ry="3.6" fill="#22A06B"/></svg>',
  wood: '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M7 3l6 13" stroke="#C9D1CC" stroke-width="1.6"/><ellipse cx="15" cy="18" rx="4.6" ry="3" fill="#4FC08D"/></svg>',
  irons: '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M8 3l5 13" stroke="#C9D1CC" stroke-width="1.6"/><path d="M11 16h8l-1 4h-8z" fill="#E3A83B"/></svg>',
  wedges: '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M8 3l5 12" stroke="#C9D1CC" stroke-width="1.6"/><path d="M11 15l8 1-2 5h-7z" fill="#F2C94C"/></svg>',
  putter: '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M10 3l2 14" stroke="#C9D1CC" stroke-width="1.6"/><rect x="8" y="17" width="11" height="4" rx="2" fill="#E5534B"/></svg>',
  bag: '<svg width="26" height="26" viewBox="0 0 24 24"><rect x="8" y="7" width="8" height="14" rx="3" fill="#8E6FD8"/><path d="M9 7l-1-4M12 7V2M15 7l1-4" stroke="#C9D1CC" stroke-width="1.4"/></svg>',
  set: '<svg width="26" height="26" viewBox="0 0 24 24"><rect x="7" y="8" width="10" height="13" rx="3" fill="#22A06B"/><path d="M8 8l-2-5M11 8l-1-6M14 8l1-6M16 8l2-5" stroke="#C9D1CC" stroke-width="1.3"/></svg>',
};

interface Row extends Pick { links: { name: string; href: string }[]; }
function linksFor(q: string, cond: string) {
  const out = MARKETS.filter((m) => cond !== 'New' && cond !== 'Box set' ? true : m.id === 'globalgolf' || m.id === 'ebay' || m.id === '2ndswing').map((m) => ({ name: m.name, href: m.url(q) }));
  if (/edge/i.test(q)) out.unshift({ name: 'Costco', href: COSTCO_EDGE });
  return out;
}
const ORDER = ['irons', 'driver', 'wood', 'putter', 'wedges', 'bag'];
function greedy(budget: number, catalog: Record<string, Pick[]>): { rows: Pick[]; note: string } {
  const slots = ORDER.filter((s) => catalog[s]?.length);
  const choice: Record<string, number> = {}; for (const s of slots) choice[s] = 0;
  const total = () => slots.reduce((t, s) => t + (choice[s] >= 0 ? catalog[s][choice[s]].price : 0), 0);
  let note = '';
  for (const drop of ['bag', 'driver', 'wood']) {
    if (total() <= budget) break;
    if (choice[drop] !== undefined) { choice[drop] = -1; note += drop === 'bag' ? 'Skipped the bag (use any carry bag). ' : drop === 'driver' ? 'No driver yet: tee off with the hybrid (most beginners score better anyway). ' : 'Skipped the hybrid for now. '; }
  }
  // Upgrade loop: best forgiveness-per-dollar upgrades in priority order
  let improved = true;
  while (improved) {
    improved = false;
    for (const s of slots) {
      if (choice[s] < 0) { const c = catalog[s][0]; if (total() + c.price <= budget) { choice[s] = 0; improved = true; } continue; }
      const nx = choice[s] + 1; if (nx >= catalog[s].length) continue;
      const delta = catalog[s][nx].price - catalog[s][choice[s]].price;
      if (total() + delta <= budget) { choice[s] = nx; improved = true; }
    }
  }
  return { rows: slots.filter((s) => choice[s] >= 0).map((s) => ({ ...catalog[s][choice[s]], slot: s })), note };
}
const withSlot = (slot: string, arr: Omit<Pick, 'slot'>[]): Pick[] => arr.map((o) => ({ ...o, slot })).sort((a, b) => a.price - b.price);

function build(budget: number, mode: string): { rows: Row[]; note: string } {
  if (mode === 'box') {
    const fits = BOX_SETS.filter((b) => b.price <= budget);
    const set = fits.length ? fits[fits.length - 1] : BOX_SETS[0];
    const rows: Pick[] = [{ ...set, slot: 'set' }];
    let note = fits.length ? '' : 'Lowest-priced decent box set is ' + money(BOX_SETS[0].price) + '. Below that, buy used (switch to Best Used Value).';
    const left = budget - set.price;
    if (left >= 120) rows.push({ slot: 'wedges', model: 'Cleveland Smart Sole 56° Wedge (used)', price: 55, forgiveness: 5, q: 'Cleveland Smart Sole wedge', cond: 'Used', note: 'Box sets rarely include a real sand wedge' });
    if (budget - rows.reduce((t, r) => t + r.price, 0) >= 160) rows.push({ slot: 'putter', model: 'Odyssey Stroke Lab #7 Putter (used)', price: 90, forgiveness: 5, q: 'Odyssey Stroke Lab 7 putter', cond: 'Used', note: 'Upgrade over the set putter' });
    if (budget >= 700 && set.price < 700) note = 'You can afford more than a box set: Best Used Value gets you clubs you won’t outgrow.';
    return { rows: rows.map((r) => ({ ...r, links: linksFor(r.q, r.cond) })), note };
  }
  const cat: Record<string, Pick[]> = {};
  for (const [s, arr] of Object.entries(USED)) cat[s] = withSlot(s, arr);
  if (mode === 'build') for (const [s, arr] of Object.entries(NEW_PIECES)) cat[s] = withSlot(s, [...(USED[s] ?? []), ...arr]);
  const g = greedy(budget, cat);
  let note = g.note;
  if (mode === 'used' && budget < 450) note = (note ? note + ' ' : '') + 'Under ~$450 a new box set (Strata / Wilson) is the simpler buy.';
  return { rows: g.rows.map((r) => ({ ...r, links: linksFor(r.q, r.cond) })), note };
}

export function initClubs() {
  // ---- Bag anatomy
  const selectClub = (id: string) => {
    const c = BAG.find((x) => x.id === id); if (!c) return;
    pressed($$('#club-tabs .chip'), $('#club-tabs [data-club="' + id + '"]')!);
    for (const g of $$('#fan .fan-club')) { const on = g.dataset.club === id; (g.querySelector('line') as SVGElement).setAttribute('opacity', on ? '1' : '.3'); (g.querySelector('line') as SVGElement).setAttribute('stroke-width', on ? '8' : '5'); g.querySelector('.launch')!.setAttribute('opacity', on ? '.9' : '0'); }
    for (const a of $$('#arcs .arc')) { const on = a.dataset.club === id; a.setAttribute('opacity', on ? '1' : '.22'); a.setAttribute('stroke-width', on ? '4' : '2'); }
    $('#cd-name')!.textContent = c.name; $('#cd-priority')!.textContent = c.priority; $('#cd-loft')!.textContent = c.loft.split(' ')[0];
    $('#cd-carry')!.textContent = c.carry[1] ? c.carry[0] + '–' + c.carry[1] + 'y' : 'Green'; $('#cd-len')!.textContent = c.lenIn + '"';
    $('#cd-why')!.textContent = c.why; $('#cd-tip')!.textContent = c.tip;
    $('#cd-forg')!.style.width = c.forgiveness * 20 + '%';
    $('#cd-forg-t')!.textContent = ['', 'Tiny sweet spot', 'Small sweet spot', 'Moderate: hit the center', 'Big and forgiving', 'Maximum forgiveness'][c.forgiveness];
    $('#cd-sweet')!.setAttribute('rx', String(8 + c.forgiveness * 5)); $('#cd-sweet')!.setAttribute('ry', String(5 + c.forgiveness * 2.4));
    $('#cd-priority')!.className = 'badge ' + (c.priority === 'Day 1' ? '' : 'gold');
  };
  for (const b of $$('#club-tabs .chip')) b.addEventListener('click', () => selectClub(b.dataset.club || 'irons'));
  for (const g of $$('#fan .fan-club, #arcs .arc')) g.addEventListener('click', () => selectClub(g.dataset.club || 'irons'));
  selectClub('irons');

  // ---- Budget builder
  const slider = $<HTMLInputElement>('#budget')!; let mode = 'used';
  const paint = () => {
    const budget = Number(slider.value); $('#budget-num')!.textContent = money(budget);
    const { rows, note } = build(budget, mode);
    const total = rows.reduce((t, r) => t + r.price, 0); const left = budget - total;
    $('#total-t')!.textContent = 'Total ' + money(total) + ' of ' + money(budget);
    $('#left-t')!.textContent = left >= 0 ? money(left) + ' left' : money(-left) + ' over';
    $('#total-bar')!.innerHTML = rows.map((r) => '<span title="' + r.model + '" style="width:' + (r.price / Math.max(budget, total)) * 100 + '%;background:' + (SLOT_COLORS[r.slot] || '#22A06B') + '"></span>').join('');
    const nb = $('#budget-note')!; nb.classList.toggle('hide', !note); nb.innerHTML = '<b>Heads up: </b>' + note;
    $('#picks')!.innerHTML = rows.map((r) => {
      const pips = Array.from({ length: 5 }, (_, i) => '<i class="' + (i < r.forgiveness ? 'on' : '') + '"></i>').join('');
      return '<div class="card pick"><div class="ic">' + (ICON[r.slot] || ICON.set) + '</div><div style="min-width:0"><span class="eyebrow" style="color:var(--ink-3)">' + (SLOT_LABELS[r.slot] || 'Complete set') + '</span><h4>' + r.model + '</h4>'
        + '<div class="row"><span class="price">' + money(r.price) + '</span><span class="badge ' + (r.cond === 'Used' ? 'gold' : '') + '">' + r.cond + '</span><span class="pips" title="Forgiveness">' + pips + '</span><span class="mono" style="font-size:10px;color:var(--ink-3)">FORGIVENESS</span></div>'
        + (r.note ? '<p style="font-size:12.5px;color:var(--ink-3);margin-top:4px">' + r.note + '</p>' : '')
        + '<div class="markets">' + r.links.map((l) => '<a href="' + l.href + '" target="_blank" rel="noopener">' + l.name + ' ↗</a>').join('') + '</div></div></div>';
    }).join('');
    const tips: string[] = [];
    if (left >= 70) tips.push('<b>' + money(Math.min(left, 90)) + '</b> → one 45-min lesson (the best money you’ll spend)');
    if (left >= 30) tips.push('<b>$25–30</b> → 4 dozen used/recycled balls (you will lose a lot)');
    if (left >= 15) tips.push('<b>$15</b> → glove + tees');
    $('#leftover')!.innerHTML = '<b style="font-family:var(--display);font-size:16px">' + (left >= 0 ? 'Leftover: ' + money(left) : 'Over budget by ' + money(-left)) + '</b>' + (tips.length ? '<ul style="margin-top:8px;display:grid;gap:4px">' + tips.map((t) => '<li style="list-style:none;font-size:13.5px">◆ ' + t + '</li>').join('') + '</ul>' : '<p style="font-size:13px;color:var(--ink-3);margin-top:4px">Every dollar is in the bag. Prices are typical used/street estimates: check condition grades before buying.</p>');
  };
  slider.addEventListener('input', paint);
  for (const b of $$('#bmode button')) b.addEventListener('click', () => { pressed($$('#bmode button'), b); mode = b.dataset.m || 'used'; paint(); });
  paint();
  // Flex finder
  const carry = $<HTMLInputElement>('#carry7')!;
  const flex = () => {
    const c = Number(carry.value); const mph = Math.round(c * 0.55 + 7.5);
    const f = mph < 75 ? 'Senior (A)' : mph < 96 ? 'Regular' : mph < 106 ? 'Stiff' : 'X-Stiff';
    $('#carry-t')!.textContent = c + ' yds → ~' + mph + ' mph driver';
    $('#flex-t')!.textContent = f;
    const x = Math.max(4, Math.min(296, ((mph - 60) / 60) * 300));
    $('#flex-mk')!.setAttribute('points', x + ',6 ' + (x - 6) + ',0 ' + (x + 6) + ',0');
    $('#flex-note')!.textContent = f === 'X-Stiff' ? 'Even at this speed, beginners are better in Stiff. X-stiff is for elite speed + consistency.' : f === 'Stiff' ? 'Athletic background (baseball, tennis, hockey) and fast tempo? Stiff fits. If shots fly low-right, drop to Regular.' : 'Regular flex fits most adult beginners, including athletic ones. Higher launch, more forgiveness.';
  };
  carry.addEventListener('input', flex); flex();

  // ---- Fair-price tool
  const st = { type: 'driver', tier: 'recent', cond: 'vg' };
  const ask = $<HTMLInputElement>('#pt-ask')!;
  const price = () => {
    const base = PRICE_BASE[st.type][st.tier as 'recent' | 'mid' | 'old'] * (CONDITIONS.find((c) => c.id === st.cond)?.mult ?? 1);
    const lo = base * 0.85, hi = base * 1.15, min = base * 0.55, max = base * 1.45;
    const pos = (v: number) => Math.max(2, Math.min(98, ((v - min) / (max - min)) * 100));
    $('#pt-fair')!.textContent = money(lo) + '–' + money(hi);
    const track = $('#pt-band .track') as HTMLElement;
    track.style.background = 'linear-gradient(90deg,#22A06B 0%,#22A06B ' + pos(lo) + '%,#E3A83B ' + pos(lo) + '%,#E3A83B ' + pos(hi) + '%,#E5534B ' + pos(hi) + '%)';
    const v = Number(ask.value);
    let marks = '<span class="mk b" style="left:' + pos(lo) + '%">' + money(lo) + '</span><span class="mk b" style="left:' + pos(hi) + '%">' + money(hi) + '</span>';
    let verdict = 'Enter a listing price to check it.'; let col = 'var(--ink-3)';
    if (v > 0) {
      marks += '<span class="mk" style="left:' + pos(v) + '%">▼ ' + money(v) + '</span>';
      if (v < lo * 0.8) { verdict = 'Suspiciously cheap: verify serial & photos (counterfeit risk).'; col = '#B5322A'; }
      else if (v < lo) { verdict = 'Steal: buy it if it passes inspection.'; col = '#137A50'; }
      else if (v <= hi) { verdict = 'Fair price: offer 10% under and expect to meet in the middle.'; col = '#8A5B07'; }
      else { verdict = 'Overpriced: skip, or offer ' + money(hi) + '.'; col = '#B5322A'; }
    }
    $('#pt-band')!.innerHTML = '<div class="track" style="' + track.getAttribute('style') + '"></div>' + marks;
    const vEl = $('#pt-verdict')!; vEl.textContent = verdict; vEl.style.color = col;
  };
  for (const [id, key] of [['#pt-type', 'type'], ['#pt-tier', 'tier'], ['#pt-cond', 'cond']] as const) {
    for (const b of $$(id + ' button')) b.addEventListener('click', () => { pressed($$(id + ' button'), b); st[key] = b.dataset.v || ''; price(); });
  }
  ask.addEventListener('input', price); price();
  for (const b of $$('.insp')) b.addEventListener('click', () => { b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); $('#pt-count')!.textContent = $$('.insp[aria-pressed="true"]').length + '/6'; });
}
