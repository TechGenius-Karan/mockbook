import type { Rect, Word } from '../types.ts';
import { looksVerbal } from './classify.ts';

/** A page as one brightness value per pixel: 0 is black, 255 is white. */
export interface Gray { d: Uint8Array; w: number; h: number }

/** A question header: a dark number badge with a light grey bar to its right. */
export interface Strip { x0: number; x1: number; y0: number; y1: number; badge: Rect }

export interface Piece {
  badge: Rect;
  passage: Rect | null;
  stem: Rect;
  options: Rect[] | null;
  type: 'mc' | 'spr';
}

const INK = 190;
/** Sizes below were measured on pictures 1754 px wide. */
const unit = (g: Gray) => g.w / 1754;

export function toGray(px: Uint8ClampedArray, w: number, h: number): Gray {
  const d = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < d.length; i++, j += 4) d[i] = (px[j] * 77 + px[j + 1] * 150 + px[j + 2] * 29) >> 8;
  return { d, w, h };
}

const rowHasInk = (g: Gray, y: number, x0: number, x1: number, t = INK) => {
  for (let i = y * g.w + x0, e = y * g.w + x1; i < e; i++) if (g.d[i] < t) return true;
  return false;
};
const colHasInk = (g: Gray, x: number, y0: number, y1: number, t = INK) => {
  for (let y = y0; y < y1; y++) if (g.d[y * g.w + x] < t) return true;
  return false;
};

/** Shrinks a box to the ink inside it, with a little air around the edge. */
export function trim(g: Gray, r: Rect, pad = 6 * unit(g)): Rect | null {
  let x0 = Math.max(0, Math.round(r.x)), x1 = Math.min(g.w, Math.round(r.x + r.w));
  let y0 = Math.max(0, Math.round(r.y)), y1 = Math.min(g.h, Math.round(r.y + r.h));
  const [X0, X1, Y0, Y1] = [x0, x1, y0, y1];
  while (y0 < y1 && !rowHasInk(g, y0, x0, x1)) y0++;
  while (y1 > y0 && !rowHasInk(g, y1 - 1, x0, x1)) y1--;
  if (y0 >= y1) return null;
  while (x0 < x1 && !colHasInk(g, x0, y0, y1)) x0++;
  while (x1 > x0 && !colHasInk(g, x1 - 1, y0, y1)) x1--;
  const p = Math.round(pad);
  x0 = Math.max(X0, x0 - p); y0 = Math.max(Y0, y0 - p);
  return { x: x0, y: y0, w: Math.min(X1, x1 + p) - x0, h: Math.min(Y1, y1 + p) - y0 };
}

export function findStrips(g: Gray): Strip[] {
  const u = unit(g);
  const found: Strip[] = [];
  for (let y = 0; y < g.h; y++) {
    const row = y * g.w;
    let x = 0;
    while (x < g.w) {
      if (g.d[row + x] >= 110) { x++; continue; }
      const b0 = x;
      while (x < g.w && g.d[row + x] < 110) x++;
      const b1 = x;
      if (b1 - b0 < 14 * u || b1 - b0 > 90 * u) continue;
      let s = b1;
      while (s < b1 + 6 * u && g.d[row + s] < 195) s++;
      const s0 = s;
      // JPEG noise leaves odd pixels in the bar, so breaks of a few pixels are ignored.
      for (let p = s0, end = s0; p < g.w && p - end <= 4 * u; p++) if (g.d[row + p] >= 195 && g.d[row + p] <= 246) s = end = p + 1;
      if (s - s0 < 0.18 * g.w) continue;
      x = s;
      // A digit inside the badge splits it, so later rows can find the same header again.
      if (found.some((f) => b0 >= f.x0 - 12 * u && b0 < f.x1 && y <= f.y1 + 2)) continue;
      // A question header stands on the white page; digits in a page banner sit on grey.
      if (g.d[row + Math.max(0, Math.round(b0 - 6 * u))] < 247) continue;
      // Measure the badge up and down its left edge. Page banners are much taller.
      const edge = b0 + Math.max(1, Math.round(2 * u));
      let y1 = y, y0 = y;
      while (y1 < g.h && g.d[y1 * g.w + edge] < 110) y1++;
      while (y0 > 0 && g.d[(y0 - 1) * g.w + edge] < 110) y0--;
      const height = y1 - y0;
      if (height < 14 * u || height > 62 * u) continue;
      found.push({ x0: b0, x1: s, y0, y1, badge: { x: b0, y: y0, w: b1 - b0, h: height } });
    }
  }
  return found;
}

/** Heights of full-width horizontal rules: the top and bottom edges of answer boxes. */
function rules(g: Gray, x0: number, x1: number, y0: number, y1: number) {
  const out: number[] = [];
  for (let y = y0; y < y1; y++) {
    let best = 0, run = 0;
    for (let x = x0; x < x1; x++) { run = g.d[y * g.w + x] < 215 ? run + 1 : 0; if (run > best) best = run; }
    if (best < (x1 - x0) * 0.93) continue;
    if (out.length && y - out[out.length - 1] <= 3) out[out.length - 1] = y;
    else out.push(y);
  }
  return out;
}

/** Top of the small empty answer box on typed-answer questions, or null. */
function inputBox(g: Gray, s: Strip, y0: number, y1: number): number | null {
  const u = unit(g);
  const tops: number[] = [];
  for (let y = y0; y < y1; y++) {
    let run = 0;
    for (let x = s.x0; x < s.x0 + 260 * u; x++) {
      const v = g.d[y * g.w + x];
      if (v < 251 && v > 120) { run++; continue; }
      if (run > 90 * u && run < 220 * u) break;
      run = 0;
    }
    if (run > 90 * u && run < 220 * u) tops.push(y);
  }
  for (const a of tops) if (tops.some((b) => b - a > 24 * u && b - a < 70 * u)) return a;
  return null;
}

/** Where the left-hand pane ends: the first tall vertical rule or scrollbar. */
function dividerX(g: Gray, limit: number): number | null {
  for (let x = Math.round(g.w * 0.3); x < limit; x++) {
    let n = 0;
    for (let y = 0; y < g.h; y += 4) if (g.d[y * g.w + x] < 245) n++;
    if (n > (g.h / 4) * 0.7) return x;
  }
  return null;
}

/** Blank bands between rows of ink. */
function gaps(g: Gray, r: Rect) {
  const out: { y: number; h: number }[] = [];
  const x0 = Math.round(r.x), x1 = Math.round(r.x + r.w);
  let start = -1;
  for (let y = Math.round(r.y); y < r.y + r.h; y++) {
    if (rowHasInk(g, y, x0, x1)) { if (start >= 0) out.push({ y: start, h: y - start }); start = -1; }
    else if (start < 0) start = y;
  }
  return out;
}

const between = (x0: number, y0: number, x1: number, y1: number): Rect => ({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
const inside = (w: Word, r: Rect) => {
  const cx = w.x + w.w / 2, cy = w.y + w.h / 2;
  return cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h;
};

function groupLines(words: Word[]): Word[][] {
  const sorted = [...words].sort((a, b) => a.y + a.h / 2 - b.y - b.h / 2);
  const lines: Word[][] = [];
  for (const w of sorted) {
    const last = lines[lines.length - 1];
    const ref = last?.[0];
    if (ref && Math.abs(ref.y + ref.h / 2 - w.y - w.h / 2) < Math.max(ref.h, w.h) * 0.6) last.push(w);
    else lines.push([w]);
  }
  return lines.map((l) => l.sort((a, b) => a.x - b.x));
}

/** Words inside a box, in reading order. */
export const wordsIn = (words: Word[], r: Rect): Word[] => groupLines(words.filter((w) => inside(w, r))).flat();

/** All the words on a page as text, one line per printed line. */
export const linesOfText = (words: Word[]) => groupLines(words).map((l) => l.map((w) => w.t).join(' ')).join('\n');

/** Options drawn as outlined boxes, as on a Bluebook screenshot. */
function boxedOptions(g: Gray, s: Strip, top: number, bottom: number) {
  const u = unit(g);
  const lines = rules(g, s.x0, s.x1, top, bottom).slice(-8);
  if (lines.length < 8) return null;
  const options: Rect[] = [];
  for (let i = 0; i < 8; i += 2) {
    const [t, b] = [lines[i] + Math.round(3 * u), lines[i + 1] - Math.round(4 * u)];
    if (b - t < 20 * u) return null;
    // Skip past the circled letter: the first group of ink, then the gap after it.
    let x = s.x0 + Math.round(6 * u);
    while (x < s.x1 && !colHasInk(g, x, t, b)) x++;
    let blank = 0;
    while (x < s.x1 && blank < 7 * u) { blank = colHasInk(g, x, t, b) ? 0 : blank + 1; x++; }
    const box = trim(g, between(x, t, s.x1 - Math.round(4 * u), b));
    if (!box) return null;
    options.push(box);
  }
  return { options, top: lines[0] - Math.round(3 * u) };
}

/** Options printed as "A) ...", as in College Board's own PDFs. Needs the text layer. */
function letteredOptions(g: Gray, r: Rect, words: Word[]) {
  const u = unit(g);
  const list = wordsIn(words, r).filter((w) => w.x < r.x + 60 * u);
  const marks: Word[] = [];
  for (const w of list) if (new RegExp(`^${'ABCD'[marks.length]}[).]$`).test(w.t) && marks.length < 4) marks.push(w);
  if (marks.length < 4) return null;
  const mid = (w: Word) => w.y + w.h / 2;
  const all = gaps(g, r);
  const firstGap = all.filter((a) => a.y + a.h <= mid(marks[0]) && a.h >= 7 * u).pop();
  const cuts = [firstGap ? firstGap.y + firstGap.h / 2 : marks[0].y - 2 * u];
  for (let i = 1; i < 4; i++) {
    const mine = all.filter((a) => a.y > mid(marks[i - 1]) && a.y + a.h < mid(marks[i]));
    const widest = mine.sort((a, b) => b.h - a.h)[0];
    cuts.push(widest ? widest.y + widest.h / 2 : marks[i].y - 2 * u);
  }
  cuts.push(r.y + r.h);
  const options = marks.map((m, i) => trim(g, between(m.x + m.w + 3 * u, cuts[i], r.x + r.w, cuts[i + 1])));
  return options.every((o) => o !== null) ? { options: options as Rect[], top: cuts[0] } : null;
}

/** Splits "passage then question" printed in one column at the last paragraph break. */
function splitPassage(g: Gray, r: Rect, words: Word[]): [Rect | null, Rect] {
  const list = wordsIn(words, r);
  if (!looksVerbal(list.map((w) => w.t).join(' '))) return [null, r];
  const tops: number[] = [];
  for (const w of list) if (!tops.length || w.y - tops[tops.length - 1] > w.h * 0.6) tops.push(w.y);
  const steps = tops.slice(1).map((y, i) => y - tops[i]);
  const line = [...steps].sort((a, b) => a - b)[Math.floor(steps.length / 4)];
  const at = steps.findLastIndex((d) => d > line * 1.25);
  if (at < 0) return [null, r];
  const y = tops[at + 1] - 2 * unit(g);
  return [trim(g, between(r.x, r.y, r.x + r.w, y)), trim(g, between(r.x, y, r.x + r.w, r.y + r.h)) ?? r];
}

/** Cuts a page into questions. `words` is only needed for PDFs that have real text. */
export function cutPage(g: Gray, words: Word[] = []): Piece[] {
  const u = unit(g);
  const strips = findStrips(g);
  const printed = strips.length > 1 || g.h > g.w;
  return strips
    .sort((a, b) => a.x0 - b.x0 > 100 * u ? 1 : b.x0 - a.x0 > 100 * u ? -1 : a.y0 - b.y0)
    .flatMap((s): Piece[] => {
      const below = strips.filter((o) => Math.abs(o.x0 - s.x0) < 60 * u && o.y0 > s.y1).map((o) => o.y0);
      let bottom = Math.min(...below, Math.round(g.h * (printed ? 0.935 : 1)));
      const stop = words.find((w, i) => w.y > s.y1 && w.y < bottom && w.t === 'If' && words.slice(i, i + 5).map((v) => v.t).join(' ') === 'If you finish before time');
      if (stop) bottom = Math.min(bottom, Math.round(stop.y - 4 * u));
      let top = s.y1;
      while (top < s.y1 + 12 * u && rowHasInk(g, top, s.x0, s.x1)) top++;
      // Printed text can run a little past the end of its header bar.
      const right = Math.min(g.w, s.x1 + (printed ? 14 * u : 0));
      const body = between(s.x0, top, right, bottom);

      // A long printed question can fill its column and continue at the top of the next one.
      if (printed && !below.length && !strips.some((o) => o.x0 > s.x1) && s.x1 < g.w * 0.6) {
        const next = between(s.x1 + 40 * u, s.y0, Math.min(g.w, s.x1 + 110 * u + s.x1 - s.x0), bottom);
        const start = Math.min(...words.filter((w) => inside(w, next)).map((w) => w.x));
        const column = { ...next, x: start - 2 * u, w: next.x + next.w - start + 2 * u };
        const found = Number.isFinite(start) ? letteredOptions(g, column, words) : null;
        const asked = found && trim(g, between(column.x, column.y, column.x + column.w, found.top));
        if (found && asked) return [{ badge: s.badge, passage: trim(g, body), stem: asked, options: found.options, type: 'mc' }];
      }

      const boxed = boxedOptions(g, s, top, bottom);
      const found = boxed ?? letteredOptions(g, body, words);
      const typedTop = found ? null : inputBox(g, s, top + Math.round(10 * u), bottom);
      const end = found?.top ?? (typedTop === null ? bottom : typedTop - 2 * u);
      const asked = trim(g, between(s.x0, top, right, end));
      if (!asked) return [];

      let passage: Rect | null = null;
      let stem = asked;
      if (found && !printed && s.x0 > g.w * 0.4) {
        const edge = dividerX(g, s.x0) ?? s.x0;
        // Screenshots show an expand icon in this pane's top corner: blank it out before measuring.
        const clean: Gray = { ...g, d: g.d.slice() };
        const paneEnd = Math.round(edge - 12 * u), iconLeft = Math.round(edge - 72 * u);
        for (let y = 0; y < s.y0 - 4 * u; y++) clean.d.fill(255, y * g.w + iconLeft, y * g.w + edge);
        passage = trim(clean, between(0, 0, paneEnd, g.h));
      } else if (found && printed) {
        [passage, stem] = splitPassage(g, asked, words);
      }
      return [{ badge: s.badge, passage, stem, options: found?.options ?? null, type: found ? 'mc' : 'spr' }];
    });
}
