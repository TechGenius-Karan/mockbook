import assert from 'node:assert/strict';
import test from 'node:test';
import { guessDomain, looksVerbal } from './classify.ts';

test('Reading and Writing categories come from the standard question wording', () => {
  const d = (t: string) => guessDomain('rw', t);
  assert.equal(d('Which choice completes the text with the most logical and precise word or phrase?'), 'cs');
  assert.equal(d('Based on the texts, how would the author of Text 2 respond?'), 'cs');
  assert.equal(d('Which choice completes the text so that it conforms to the conventions of Standard English?'), 'sec');
  assert.equal(d('Which choice completes the text with the most logical transition?'), 'ei');
  assert.equal(d('Which choice most effectively uses relevant information from the notes to accomplish this goal?'), 'ei');
  assert.equal(d('Which choice most effectively uses data from the table to complete the assertion?'), 'ii');
  assert.equal(d('Which choice best states the main idea of the text?'), 'ii');
});

test('Math categories are sensible guesses, even with OCR errors', () => {
  const d = (t: string) => guessDomain('math', t);
  assert.equal(d('What is the y-intercept of the graph of y = 2x? + 6x + 3 in the xy-plane?'), 'adv');
  assert.equal(d('The function f(x) = -15x + 60 gives the weight. What is the best interpretation of the y-intercept?'), 'alg');
  assert.equal(d('In the given equation, k is a constant. What is the value of k?'), 'alg');
  assert.equal(d('In triangle DEF, the measure of angle D is 46'), 'geo');
  assert.equal(d('The mass of object A is 498% of the mass of object B'), 'psda');
});

test('tells the sections apart', () => {
  assert.ok(looksVerbal('Which choice most logically completes the text?'));
  assert.ok(!looksVerbal('In the given equation, k is a constant. What is the value of k?'));
});
