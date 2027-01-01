import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanTyped, isCorrect, problem } from './answers.ts';
import { estimate } from './score.ts';

const spr = (answer: string) => ({ type: 'spr' as const, answer });

// The examples printed in the official directions.
test('follows the official typed-answer examples', () => {
  for (const ok of ['3.5', '3.50', '7/2']) assert.ok(isCorrect(spr('3.5'), ok), ok);
  for (const no of ['31/2', '3']) assert.ok(!isCorrect(spr('3.5'), no), no);
  for (const ok of ['2/3', '.6666', '.6667', '0.666', '0.667']) assert.ok(isCorrect(spr('2/3'), ok), ok);
  for (const no of ['0.66', '.66', '0.67', '.67', '-2/3']) assert.ok(!isCorrect(spr('2/3'), no), no);
  for (const ok of ['-1/3', '-.3333', '-0.333']) assert.ok(isCorrect(spr('-1/3'), ok), ok);
  for (const no of ['-.33', '-0.33', '1/3']) assert.ok(!isCorrect(spr('-1/3'), no), no);
});

test('accepts any listed answer, and reads thousands separators as one number', () => {
  assert.ok(isCorrect(spr('4, 7'), '7'));
  assert.ok(isCorrect(spr('3/2 or 9'), '1.5'));
  assert.ok(isCorrect(spr('60,000'), '60000'));
  assert.ok(!isCorrect(spr('4, 7'), '5'));
  assert.ok(!isCorrect(spr('4'), ''));
});

test('limits typing to 5 characters, or 6 with a minus sign', () => {
  assert.equal(cleanTyped('123456'), '12345');
  assert.equal(cleanTyped('-123456'), '-12345');
  assert.equal(cleanTyped('$1,2 x-3'), '123');
});

test('flags keys that do not fit the question', () => {
  assert.match(problem({ type: 'spr', answer: 'd', sure: true })!, /typed number/);
  assert.match(problem({ type: 'mc', answer: '8427', sure: true })!, /multiple choice/);
  assert.match(problem({ type: 'mc', answer: '', sure: true })!, /No answer/);
  assert.equal(problem({ type: 'mc', answer: 'b', sure: true }), null);
});

test('score estimate runs from 200 to 800 and never falls as answers improve', () => {
  for (const [s, n] of [['rw', 54], ['math', 44]] as const) {
    const all = Array.from({ length: n + 1 }, (_, i) => estimate(s, i, n).score);
    assert.equal(all[0], 200);
    assert.equal(all[n], 800);
    all.forEach((v, i) => assert.ok(i === 0 || v >= all[i - 1]));
  }
});
