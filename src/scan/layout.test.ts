import assert from 'node:assert/strict';
import test from 'node:test';
import { cutPage, type Gray } from './layout.ts';
import type { Word } from '../types.ts';

/** A made-up page to draw on, so the tests need no real test material. */
function page(w: number, h: number) {
  const g: Gray = { w, h, d: new Uint8Array(w * h).fill(255) };
  const fill = (x: number, y: number, bw: number, bh: number, v: number) => {
    for (let r = y; r < y + bh; r++) g.d.fill(v, r * w + x, r * w + x + bw);
  };
  const box = (x: number, y: number, bw: number, bh: number, v = 120) => {
    fill(x, y, bw, 1, v); fill(x, y + bh - 1, bw, 1, v); fill(x, y, 1, bh, v); fill(x + bw - 1, y, 1, bh, v);
  };
  const header = (x: number, y: number, bw: number) => { fill(x, y, 32, 38, 60); fill(x + 32, y, bw - 32, 38, 240); };
  return { g, fill, box, header };
}
const holds = (r: { x: number; y: number; w: number; h: number } | null, x: number, y: number, w: number, h: number) =>
  assert.ok(r && r.x <= x && r.y <= y && r.x + r.w >= x + w && r.y + r.h >= y + h, JSON.stringify(r));

test('cuts a two-pane screenshot into passage, question and four options', () => {
  const { g, fill, box, header } = page(1754, 708);
  fill(60, 50, 700, 90, 0); // passage
  fill(820, 10, 18, 18, 90); // expand icon, which must not be included
  fill(876, 0, 4, 708, 160); // divider
  header(946, 60, 748);
  fill(946, 120, 600, 20, 0); // question
  for (let i = 0; i < 4; i++) { box(946, 162 + i * 60, 749, 50); fill(963, 172 + i * 60, 30, 30, 90); fill(1010, 177 + i * 60, 200, 20, 0); }
  const [q, ...rest] = cutPage(g);
  assert.equal(rest.length, 0);
  assert.equal(q.type, 'mc');
  holds(q.passage, 60, 50, 700, 90);
  assert.ok(q.passage!.y > 28 && q.passage!.x + q.passage!.w < 820);
  holds(q.stem, 946, 120, 600, 20);
  q.options!.forEach((o, i) => { holds(o, 1010, 177 + i * 60, 200, 20); assert.ok(o.x > 993); });
});

test('a page with an empty answer box is a typed-answer question', () => {
  const { g, fill, box, header } = page(1754, 708);
  header(946, 60, 748);
  fill(946, 120, 500, 20, 0);
  box(946, 170, 136, 40, 225);
  fill(946, 240, 180, 20, 0); // "Answer Preview"
  const [q] = cutPage(g);
  assert.equal(q.type, 'spr');
  holds(q.stem, 946, 120, 500, 20);
  assert.ok(q.stem.y + q.stem.h < 172);
});

test('reads several printed questions per page, using the text layer for options', () => {
  const { g, fill, header } = page(1800, 2329);
  const words: Word[] = [];
  const put = (t: string, x: number, y: number) => { fill(x, y + 4, 60, 20, 0); words.push({ t, x, y, w: 60, h: 30 }); };
  for (const top of [340, 1050]) {
    header(160, top, 712);
    'The passage is here .'.split(' ').forEach((t, i) => put(t, 200 + i * 80, top + 60));
    'It has two lines .'.split(' ').forEach((t, i) => put(t, 200 + i * 80, top + 96));
    'And then a third .'.split(' ').forEach((t, i) => put(t, 200 + i * 80, top + 132));
    'Which choice fits best ?'.split(' ').forEach((t, i) => put(t, 200 + i * 80, top + 190));
    ['A)', 'B)', 'C)', 'D)'].forEach((t, i) => { put(t, 200, top + 250 + i * 50); put('option', 290, top + 250 + i * 50); });
  }
  const found = cutPage(g, words);
  assert.equal(found.length, 2);
  for (const q of found) {
    assert.equal(q.options?.length, 4);
    assert.ok(q.passage && q.passage.y + q.passage.h <= q.stem.y + 12);
    assert.ok(q.options!.every((o) => o.x > 260));
  }
});

test('a page without question headers gives nothing', () => {
  const { g, fill } = page(1754, 708);
  fill(100, 100, 900, 300, 0);
  assert.deepEqual(cutPage(g), []);
});
