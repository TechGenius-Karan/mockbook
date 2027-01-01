import assert from 'node:assert/strict';
import test from 'node:test';
import { groupKey, keyGrid, moduleStarts, readKeyLine, readPasted, voteColumn } from './key.ts';

const count = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

test('reads the usual ways of writing a key line', () => {
  assert.deepEqual(readKeyLine('12b'), { n: 12, answer: 'b' });
  assert.deepEqual(readKeyLine('12cC'), { n: 12, answer: 'c' });
  assert.deepEqual(readKeyLine('7. D'), { n: 7, answer: 'd' });
  assert.deepEqual(readKeyLine('4(28)'), { n: 4, answer: '28' });
  assert.deepEqual(readKeyLine('22(-38)'), { n: 22, answer: '-38' });
  assert.deepEqual(readKeyLine('19(66/67)'), { n: 19, answer: '66/67' });
  assert.deepEqual(readKeyLine('ad'), { n: null, answer: 'd' });
  assert.equal(readKeyLine('M1 Math'), null);
});

test('row position fixes the number, and disagreement is marked unsure', () => {
  const rows = count(4).map((i) => ({ x: 0, y: i * 10, w: 10, h: 8 }));
  const got = voteColumn(rows, [['M1 Math', '1b', 'ad', '3(39)'], ['M1 Math', '1b', '2d', '3(35)'], [null, '1b', '2d', '3(35)']]);
  assert.deepEqual(got.map((e) => [e.n, e.answer, e.sure]), [[1, 'b', true], [2, 'd', true], [3, '35', false]]);
});

test('splits modules where numbering restarts, despite gaps and misreads', () => {
  const clean = [...count(27), ...count(27), ...count(22), ...count(22)];
  assert.deepEqual(moduleStarts(clean), [0, 27, 54, 76]);
  assert.deepEqual(moduleStarts(clean.map((n) => (n < 10 ? null : n === 11 ? 1 : n))), [0, 27, 54, 76]);
  assert.deepEqual(moduleStarts(count(27).map((n) => (n === 14 ? 1 : n))), [0]);
  assert.deepEqual(groupKey(clean.map((n) => ({ n }))).map((g) => g.length), [27, 27, 22, 22]);
});

test('accepts pasted answers in several shapes', () => {
  assert.deepEqual(readPasted('1a 2B 3 c'), ['a', 'b', 'c']);
  assert.deepEqual(readPasted('1. A\n2. 3/4\n3. -15'), ['a', '3/4', '-15']);
  assert.deepEqual(readPasted('1(11) 2b 3(-38)'), ['11', 'b', '-38']);
  assert.deepEqual(readPasted('a b c 12 d'), ['a', 'b', 'c', '12', 'd']);
});

test('headings that nearly touch do not join two columns of answers', () => {
  const g = { w: 600, h: 1000, d: new Uint8Array(600 * 1000).fill(255) };
  const box = (x: number, y: number, w: number, h: number) => { for (let j = y; j < y + h; j++) g.d.fill(0, j * g.w + x, j * g.w + x + w); };
  // Headings at 40-190 and 200-340, only 10 apart, over answers at 40-80 and 200-240.
  box(40, 10, 150, 20); box(200, 14, 140, 20);
  for (let i = 0; i < 20; i++) { box(40, 60 + i * 40, 40, 20); box(200, 70 + i * 44, i === 9 ? 130 : 40, 20); }
  assert.deepEqual(keyGrid(g).map((c) => [c.column.x, c.column.w, c.rows.length]), [[40, 150, 21], [200, 140, 21]]);
});
