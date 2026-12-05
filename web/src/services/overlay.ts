/** UI-1: skeleton + per-person boxes drawn on a canvas over the video. Mirroring is display-only (UI-7). */
import type { PersonState } from '../core/pipeline';
import { isVisible } from '../core/handRaise';
import { POSE_CONNECTIONS } from './pose';

export interface OverlayOptions {
  mirror: boolean;
  showSkeleton: boolean;
  showBoxes: boolean;
}

const RAISED = '#30D158'; // iOS system green (dark)
const IDLE = 'rgba(255,255,255,0.85)';

export function drawOverlay(canvas: HTMLCanvasElement, persons: PersonState[], o: OverlayOptions): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const dpr = window.devicePixelRatio || 1;
  ctx.clearRect(0, 0, w, h);
  const X = (x: number) => (o.mirror ? 1 - x : x) * w;
  const Y = (y: number) => y * h;

  for (const p of persons) {
    const color = p.raised ? RAISED : IDLE;

    if (o.showSkeleton) {
      ctx.lineWidth = 2.5 * dpr;
      ctx.lineCap = 'round';
      ctx.strokeStyle = p.raised ? 'rgba(48,209,88,0.9)' : 'rgba(255,255,255,0.7)';
      ctx.beginPath();
      for (const c of POSE_CONNECTIONS) {
        const a = p.landmarks[c.start];
        const b = p.landmarks[c.end];
        if (!isVisible(a, 0.4) || !isVisible(b, 0.4)) continue;
        ctx.moveTo(X(a.x), Y(a.y));
        ctx.lineTo(X(b.x), Y(b.y));
      }
      ctx.stroke();
      ctx.fillStyle = '#fff';
      for (let i = 11; i < p.landmarks.length; i++) {
        const l = p.landmarks[i];
        if (!isVisible(l, 0.4)) continue;
        ctx.beginPath();
        ctx.arc(X(l.x), Y(l.y), 3 * dpr, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (o.showBoxes) {
      const pad = 0.015;
      const xa = X(p.box.x0 - pad);
      const xb = X(p.box.x1 + pad);
      const x0 = Math.min(xa, xb);
      const bw = Math.abs(xb - xa);
      const y0 = Y(Math.max(0, p.box.y0 - pad));
      const bh = Y(Math.min(1, p.box.y1 + pad)) - y0;
      ctx.lineWidth = (p.raised ? 4 : 2) * dpr;
      ctx.strokeStyle = color;
      if (p.raised) {
        ctx.fillStyle = 'rgba(48,209,88,0.14)';
        roundRect(ctx, x0, y0, bw, bh, 14 * dpr);
        ctx.fill();
      }
      roundRect(ctx, x0, y0, bw, bh, 14 * dpr);
      ctx.stroke();

      const label = p.raised ? `RAISED · ${p.side}` : `#${p.id} · ${p.side}`;
      pill(ctx, label, x0, Math.max(0, y0 - 30 * dpr), p.raised, dpr);
    }
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
}

function pill(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, raised: boolean, dpr: number) {
  ctx.font = `600 ${13 * dpr}px -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif`;
  const tw = ctx.measureText(text).width;
  const ph = 24 * dpr;
  const pw = tw + 20 * dpr;
  ctx.fillStyle = raised ? RAISED : 'rgba(0,0,0,0.55)';
  roundRect(ctx, x, y, pw, ph, ph / 2);
  ctx.fill();
  ctx.fillStyle = raised ? '#002b0c' : '#fff';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 10 * dpr, y + ph / 2 + 0.5);
}
