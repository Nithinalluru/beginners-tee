import type { Flight } from '../data/faults';

type P3 = [number, number, number];
export function flightPoints(f: Flight, n = 60): { air: P3[]; roll: P3[] } {
  const air: P3[] = []; const roll: P3[] = [];
  const tanS = Math.tan((f.start * Math.PI) / 180);
  if (f.ground) {
    for (let i = 0; i <= n; i++) { const t = i / n; const z = f.roll * (1 - (1 - t) ** 2); const b = Math.abs(Math.sin(t * Math.PI * 5)) * (1 - t) * 1.2; roll.push([z * tanS, b, z]); }
    return { air, roll };
  }
  for (let i = 0; i <= n; i++) {
    const t = i / n; const z = f.carry * t; const x = z * tanS + f.curve * t * t;
    const tt = Math.pow(t, 0.82); const y = f.apex * 4 * tt * (1 - tt) * (t < 1 ? 1 : 0);
    air.push([x, Math.max(0, y), z]);
  }
  const last = air[air.length - 1], prev = air[air.length - 4];
  const dx = last[0] - prev[0], dz = last[2] - prev[2]; const L = Math.hypot(dx, dz) || 1;
  for (let i = 1; i <= 16; i++) { const t = i / 16; const d = f.roll * (1 - (1 - t) ** 2); roll.push([last[0] + (dx / L) * d, 0, last[2] + (dz / L) * d]); }
  return { air, roll };
}

export class RangeView {
  canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; dpr = 1; w = 300; h = 200;
  cam: P3 = [0, 22, -30]; pitch = 0.28; f = 400; horizon = 0;
  constructor(canvas: HTMLCanvasElement) { this.canvas = canvas; const c = canvas.getContext('2d'); if (!c) throw new Error('ctx'); this.ctx = c; this.resize(); }
  resize() {
    const r = this.canvas.getBoundingClientRect(); this.dpr = Math.min(3, window.devicePixelRatio || 1);
    this.w = Math.max(10, r.width); this.h = Math.max(10, r.height);
    this.canvas.width = Math.round(this.w * this.dpr); this.canvas.height = Math.round(this.h * this.dpr);
    this.f = Math.min(this.w * 1.3, this.h * 1.5);
  }
  project(p: P3): [number, number, number] {
    const x = p[0] - this.cam[0], y = p[1] * 0.45 - this.cam[1], z = p[2] - this.cam[2];
    const c = Math.cos(this.pitch), s = Math.sin(this.pitch);
    const yy = y * c + z * s, zz = -y * s + z * c;
    const d = Math.max(0.5, zz);
    return [this.w / 2 + (x * this.f) / d, this.h * 0.45 - (yy * this.f) / d, d];
  }
  scene() {
    const ctx = this.ctx; const W = this.w, H = this.h;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const hz = this.project([0, 0, 2000])[1];
    const sky = ctx.createLinearGradient(0, 0, 0, hz); sky.addColorStop(0, '#06140F'); sky.addColorStop(1, '#16402F');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, hz + 1);
    // tree line
    ctx.fillStyle = '#0A2A1D'; ctx.beginPath(); ctx.moveTo(0, hz);
    for (let x = 0; x <= W; x += 14) ctx.lineTo(x, hz - 8 - 7 * Math.abs(Math.sin(x * 0.07)) - 4 * Math.abs(Math.sin(x * 0.23)));
    ctx.lineTo(W, hz); ctx.closePath(); ctx.fill();
    const g = ctx.createLinearGradient(0, hz, 0, H); g.addColorStop(0, '#1C5A3E'); g.addColorStop(1, '#0F3A27');
    ctx.fillStyle = g; ctx.fillRect(0, hz, W, H - hz);
    // mowing stripes
    for (let z = 0; z < 320; z += 20) {
      const a = this.project([-80, 0, z]), b = this.project([80, 0, z]), c = this.project([80, 0, z + 10]), d = this.project([-80, 0, z + 10]);
      ctx.fillStyle = 'rgba(255,255,255,0.035)'; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.fill();
    }
    // fairway
    const fw = [[-22, 0, 0], [22, 0, 0], [30, 0, 320], [-30, 0, 320]].map((p) => this.project(p as P3));
    ctx.fillStyle = 'rgba(80,200,140,0.10)'; ctx.beginPath(); fw.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.fill();
    // target line
    ctx.setLineDash([6, 7]); ctx.strokeStyle = 'rgba(247,245,239,0.28)'; ctx.lineWidth = 1.2;
    let a = this.project([0, 0, 0]), b = this.project([0, 0, 320]); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.setLineDash([]);
    // yardage markers
    ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace'; ctx.textAlign = 'center';
    for (const yd of [50, 100, 150, 200, 250]) {
      for (const x of [-26, 26]) {
        const p = this.project([x, 0, yd]); const top = this.project([x, 4, yd]);
        ctx.strokeStyle = 'rgba(247,245,239,.5)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(top[0], top[1]); ctx.stroke();
        ctx.fillStyle = yd === 150 ? '#E3A83B' : 'rgba(247,245,239,.85)'; ctx.fillText(String(yd), top[0], top[1] - 3);
      }
      const l = this.project([-26, 0, yd]), rr = this.project([26, 0, yd]);
      ctx.strokeStyle = 'rgba(247,245,239,.07)'; ctx.beginPath(); ctx.moveTo(l[0], l[1]); ctx.lineTo(rr[0], rr[1]); ctx.stroke();
    }
    // flag at 150
    const base = this.project([0, 0, 150]), top = this.project([0, 7, 150]);
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(base[0], base[1], 14, 3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#F7F5EF'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(base[0], base[1]); ctx.lineTo(top[0], top[1]); ctx.stroke();
    ctx.fillStyle = '#E3A83B'; ctx.beginPath(); ctx.moveTo(top[0], top[1]); ctx.lineTo(top[0] + 12, top[1] + 4); ctx.lineTo(top[0], top[1] + 8); ctx.fill();
    // tee box
    a = this.project([-3, 0, -1]); b = this.project([3, 0, -1]);
    ctx.fillStyle = 'rgba(247,245,239,.12)'; ctx.fillRect(a[0], a[1] - 3, b[0] - a[0], 6);
    ctx.textAlign = 'start';
  }
  path(pts: P3[], col: string, width: number, upto = 1, glow = false) {
    if (pts.length < 2) return;
    const ctx = this.ctx; const n = Math.max(2, Math.floor(pts.length * upto));
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // shadow on the ground
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = Math.max(1, width - 1);
    ctx.beginPath(); for (let i = 0; i < n; i++) { const p = this.project([pts[i][0], 0, pts[i][2]]); if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); } ctx.stroke();
    if (glow) { ctx.shadowColor = col; ctx.shadowBlur = 12; }
    ctx.strokeStyle = col; ctx.lineWidth = width;
    ctx.beginPath(); for (let i = 0; i < n; i++) { const p = this.project(pts[i]); if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); } ctx.stroke();
    ctx.shadowBlur = 0;
  }
  ball(p: P3, r = 4) { const P = this.project(p); const ctx = this.ctx; ctx.fillStyle = '#fff'; ctx.shadowColor = '#fff'; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(P[0], P[1], Math.max(2, r * (60 / P[2]) + 1.6), 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0; }
  label(p: P3, text: string, col: string, strong = false) {
    const P = this.project(p); const ctx = this.ctx;
    ctx.font = (strong ? '700 11px' : '600 10px') + ' ui-monospace, SFMono-Regular, monospace';
    const w = ctx.measureText(text).width + 10; const x = Math.min(this.w - w - 4, Math.max(4, P[0] - w / 2)), y = P[1] - 22;
    ctx.fillStyle = strong ? col : 'rgba(0,0,0,0.5)'; ctx.beginPath(); ctx.roundRect(x, y, w, 17, 6); ctx.fill();
    ctx.fillStyle = strong ? '#0B1F17' : col; ctx.fillText(text, x + 5, y + 12);
  }
}
