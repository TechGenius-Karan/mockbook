import type { Rect } from '../types.ts';
import type { Gray } from './layout.ts';

/** Splits `length` lines of pixels into runs of ink separated by at least `gap` blank lines. */
function bands(length: number, gap: number, hasInk: (i: number) => boolean) {
  const out: [number, number][] = [];
  let start = -1, last = -1;
  for (let i = 0; i <= length; i++) {
    const ink = i < length && hasInk(i);
    if (ink) { if (start < 0) start = i; last = i; }
    else if (start >= 0 && (i - last > gap || i === length)) { out.push([start, last + 1]); start = -1; }
  }
  return out;
}

/**
 * An answer key page as columns of rows. Columns are found from the stacked answers, because
 * headings are wider and can nearly touch. Each boundary is the widest blank gap between two stacks.
 */
export function keyGrid(g: Gray): { column: Rect; rows: Rect[] }[] {
  const ink = (x: number, y: number) => g.d[y * g.w + x] < 140;
  const span = Array.from({ length: g.w }, (_, x) => {
    let top = -1, end = -1;
    for (let y = 0; y < g.h; y++) if (ink(x, y)) { if (top < 0) top = y; end = y; }
    return top < 0 ? 0 : end - top + 1;
  });
  const stacks = bands(g.w, g.w * 0.028, (x) => span[x] > g.h * 0.1);
  const cuts = [0, ...stacks.slice(1).map(([next], i) => {
    let cut = next, best = 0, run = 0;
    for (let x = stacks[i][1]; x < next; x++) {
      run = span[x] ? 0 : run + 1;
      if (run > best) { best = run; cut = x + 1 - Math.floor(run / 2); }
    }
    return cut;
  }), g.w];
  return stacks.map((_, i) => {
    let x0 = cuts[i], x1 = cuts[i + 1];
    while (!span[x0]) x0++;
    while (!span[x1 - 1]) x1--;
    const row = (y: number) => { for (let x = x0; x < x1; x++) if (ink(x, y)) return true; return false; };
    const rows = bands(g.h, 2, row).filter(([a, b]) => b - a > g.h * 0.006)
      .map(([a, b]) => ({ x: x0, y: a, w: x1 - x0, h: b - a }));
    return { column: { x: x0, y: 0, w: x1 - x0, h: g.h }, rows };
  }).filter((c) => c.rows.length >= 3);
}

export interface KeyRead { n: number | null; answer: string }

/** Reads one line such as "12b", "4(28)", "7. C" or "19(66/67)". */
export function readKeyLine(raw: string): KeyRead | null {
  const s = raw.replace(/\s+/g, '').replace(/[−–—]/g, '-');
  const typed = /^(\d{1,2})[.):-]?\((-?[\d./,]+)\)?$/.exec(s);
  if (typed) return { n: +typed[1], answer: typed[2] };
  const letter = /^(\d{1,2})[.):-]?\(?([a-d])\1?\2?\)?$/i.exec(s) ?? /^(\d{1,2})([a-d])[a-d]?$/i.exec(s);
  if (letter) return { n: +letter[1], answer: letter[2].toLowerCase() };
  const spaced = /^\s*(\d{1,2})[.):]?\s+(-?[\d./,]+)\s*$/.exec(raw);
  if (spaced) return { n: +spaced[1], answer: spaced[2] };
  const lone = /^.?([a-d])$/i.exec(s);
  return lone ? { n: null, answer: lone[1].toLowerCase() } : null;
}

export interface KeyEntry { n: number; answer: string; sure: boolean; rect: Rect }

/**
 * Combines several readings of one column. Row position fixes the question number, so a
 * misread digit in the number does no harm; readings that disagree are marked unsure.
 */
export function voteColumn(rows: Rect[], readings: (string | null)[][]): KeyEntry[] {
  const reads = rows.map((_, r) => readings.map((one) => (one[r] ? readKeyLine(one[r]) : null)));
  const offsets = new Map<number, number>();
  reads.forEach((rs, r) => rs.forEach((x) => { if (x?.n) offsets.set(x.n - r, (offsets.get(x.n - r) ?? 0) + 1); }));
  const offset = [...offsets].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (offset === undefined) return [];
  return rows.flatMap((rect, r) => {
    const n = r + offset;
    if (n < 1) return [];
    const votes = new Map<string, number>();
    for (const x of reads[r]) if (x) votes.set(x.answer, (votes.get(x.answer) ?? 0) + 1);
    const best = [...votes].sort((a, b) => b[1] - a[1])[0];
    return [{ n, answer: best?.[0] ?? '', sure: votes.size === 1 && best[1] >= 2, rect }];
  });
}

/** Starts a new group each time the numbering goes back. */
export function groupKey<T extends { n: number }>(entries: T[]): T[][] {
  const out: T[][] = [];
  let prev = Infinity;
  for (const e of entries) {
    if (e.n <= prev) out.push([]);
    out[out.length - 1].push(e);
    prev = e.n;
  }
  return out;
}

/** True when a block of text has enough "number + answer" pairs to be a key. */
export const looksLikeKey = (words: string[]) => words.filter((w) => /^\d{1,2}[.)]?\(?([a-d]|-?\d[\d./]*)\)$|^\d{1,2}[.)]?[a-d]$/i.test(w)).length >= 12;

/** Pasted answers: "1a 2b 3 C", "4(28)", or one answer per line. */
export function readPasted(text: string): string[] {
  const out: string[] = [];
  const numbered = [...text.matchAll(/(?:^|[\s,;])(\d{1,2})\s*(?:[.):-]\s*|\s)?\(?\s*([a-d]\b|(?<=\()-?[\d./]+|(?<=[.):\s]\s*)-?[\d./]+)\)?/gi)];
  if (numbered.length >= 2 && numbered.every((m, i) => +m[1] === i + 1)) return numbered.map((m) => m[2].toLowerCase());
  for (const t of text.split(/[\s,;]+/)) if (t) out.push(t.toLowerCase());
  return out;
}

/**
 * Index of the first question of each module. `seen` holds the number read from each
 * question's header, or null if unreadable. A reading only counts when its neighbours agree,
 * so one misread number can't start a module.
 */
export function moduleStarts(seen: (number | null)[]): number[] {
  const starts = [0];
  let n = 1;
  for (let i = 1; i < seen.length; i++) {
    n++;
    const at = seen[i];
    if (at === null || at === n) continue;
    const agreeing = [-2, -1, 1, 2, 3].filter((d) => seen[i + d] === at + d).length;
    if (agreeing < 2) continue;
    // The count went back, so a module began `at - 1` questions ago.
    const start = i - at + 1;
    if (at < n && start > starts[starts.length - 1]) starts.push(start);
    n = at;
  }
  return starts;
}
