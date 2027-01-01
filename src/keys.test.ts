import assert from 'node:assert/strict';
import test from 'node:test';
import { sameAnswer } from './answers.ts';
import { compareKey, keyPrompt, parseKey } from './keys.ts';
import type { Module, Question, Section } from './types.ts';

const q = (type: 'mc' | 'spr', answer: string, sure = true): Question => ({
  id: crypto.randomUUID(), page: 0, type, passage: null, stem: { x: 0, y: 0, w: 1, h: 1 }, options: null, words: [], answer, keyAt: null, sure, domain: 'alg', whole: false,
});
const mod = (section: Section, questions: Question[]): Module => ({ section, minutes: 35, questions });
const flat = (text: string) => parseKey(text).map((g) => [g.section, g.module, Object.fromEntries(g.answers)]);

test('reads the format the prompt asks for', () => {
  assert.deepEqual(flat('Reading and Writing Module 1\n1. A\n2. C\n\nMath Module 2\n1. 23/30\n2. -15\n3. 3 or 7\n4. ?\n5. 60,000'), [
    ['rw', 1, { 1: 'a', 2: 'c' }], ['math', 2, { 1: '23/30', 2: '-15', 3: '3 or 7', 5: '60,000' }]]);
});

test('reads the other shapes an AI or a person might use', () => {
  assert.deepEqual(flat('## **Section 2: Math**\n### Module 1\n| Question | Answer |\n|---|---|\n| 1 | B |\n| 2 | 0.5 |'), [['math', 1, { 1: 'b', 2: '0.5' }]]);
  assert.deepEqual(flat('M1 Verbal\n1a 2b 3d\nM2 Math\n1(11) 2b 3(-38)'), [['rw', 1, { 1: 'a', 2: 'b', 3: 'd' }], ['math', 2, { 1: '11', 2: 'b', 3: '-38' }]]);
  assert.deepEqual(flat('Math, 2, 16, 23/30\nMath, 2, 17, A'), [['math', 2, { 16: '23/30', 17: 'a' }]]);
  assert.deepEqual(flat('1. A) contributions to\n2. Answer: (B)\nQ3: C'), [[null, null, { 1: 'a', 2: 'b', 3: 'c' }]]);
  assert.deepEqual(flat('1. A 2. B 3. C'), [[null, null, { 1: 'a', 2: 'b', 3: 'c' }]]);
  assert.deepEqual(flat('1 A  1 C  1 B\n2 D  2 D  2 D'), [], 'side by side modules');
  assert.equal(flat('1a 2b 1c 2d').length, 2, 'one long line');
  assert.deepEqual(flat('Here is your key. It took 32 minutes.'), []);
});

test('numbering that restarts begins the next module', () => {
  assert.deepEqual(flat('1. A\n2. B\n1. C\n2. D').map((g) => g[2]), [{ 1: 'a', 2: 'b' }, { 1: 'c', 2: 'd' }]);
  assert.deepEqual(flat('Math\n1. A\n2. B\n1. C').map((g) => g.slice(0, 2)), [['math', 1], ['math', 2]]);
});

test('agreement confirms, disagreement flags, and the wrong kind of answer is replaced', () => {
  const modules = [mod('rw', [q('mc', 'a'), q('mc', 'b')]), mod('math', [q('spr', '0.5', false), q('spr', 'd'), q('mc', ''), q('mc', 'c')])];
  const got = compareKey(modules, parseKey('Reading and Writing Module 1\n1. A\n2. C\nMath Module 1\n1. 1/2\n2. 23/30\n3. D\n4. 12'), 0);
  assert.deepEqual([got.found, got.agree, got.differ, got.replaced, got.filled], [5, 2, 1, 1, 1]);
  const all = got.modules.flatMap((m) => m.questions);
  assert.deepEqual(all.map((x) => [x.answer, x.sure]), [['a', true], ['b', false], ['0.5', true], ['23/30', false], ['d', true], ['c', true]]);
  assert.equal(all[1].uploaded, 'c');
  assert.equal(modules[0].questions[1].sure, true, 'the original is not changed');
});

test('a key read from a picture cannot clear a flag by repeating the same misreading', () => {
  const modules = [mod('math', [q('spr', '39', false), q('mc', 'a'), q('spr', '')])];
  const got = compareKey(modules, parseKey('1. 39\n2. A\n3. 5'), 0, true).modules[0].questions;
  assert.deepEqual(got.map((x) => x.sure), [false, true, false]);
});

test('a key without headings fills the module on screen, or all of them in order', () => {
  const modules = [mod('rw', [q('mc', '')]), mod('math', [q('mc', '')])];
  assert.deepEqual(compareKey(modules, parseKey('1. B'), 1).modules.map((m) => m.questions[0].answer), ['', 'b']);
  assert.deepEqual(compareKey(modules, parseKey('1. B\n1. C'), 0).modules.map((m) => m.questions[0].answer), ['b', 'c']);
});

test('the prompt lists every module and the typed questions', () => {
  const p = keyPrompt([mod('rw', [q('mc', '')]), mod('math', [q('mc', ''), q('spr', '')])]);
  assert.match(p, /Reading and Writing Module 1: 1 questions/);
  assert.match(p, /- Math Module 1: 2\n/);
  assert.match(p, /do not use it or copy/);
});

test('equal values written differently are the same answer', () => {
  assert.ok(sameAnswer('spr', '32/5', '6.4'));
  assert.ok(sameAnswer('spr', '60000', '60,000'));
  assert.ok(!sameAnswer('spr', '39', '35'));
});
