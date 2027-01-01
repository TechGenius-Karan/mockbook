import { isCorrect } from './answers.ts';
import { estimate, type Estimate } from './score.ts';
import type { Attempt, Question, Response, Section, Test } from './types.ts';

export interface Row { index: number; q: Question; number: number; module: number; section: Section; response: Response | undefined; correct: boolean }

/** Marked from the current key every time, so fixing an answer later also fixes old reports. */
export function results(test: Test, attempt: Attempt) {
  const rows: Row[] = [];
  test.modules.forEach((m, i) => {
    const module = test.modules.slice(0, i + 1).filter((x) => x.section === m.section).length;
    m.questions.forEach((q, n) => {
      const response = attempt.responses[q.id];
      rows.push({ index: rows.length, q, number: n + 1, module, section: m.section, response, correct: isCorrect(q, response?.answer ?? '') });
    });
  });
  const section = (s: Section) => {
    const mine = rows.filter((r) => r.section === s);
    return mine.length ? estimate(s, mine.filter((r) => r.correct).length, mine.length) : null;
  };
  const rw = section('rw'), math = section('math');
  const total: Estimate | null = rw && math
    ? { score: rw.score + math.score, low: rw.low + math.low, high: rw.high + math.high } : null;
  return { rows, correct: rows.filter((r) => r.correct).length, rw, math, total };
}
