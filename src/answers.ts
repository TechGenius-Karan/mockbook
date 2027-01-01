import type { Question } from './types.ts';

/** Bluebook limits: 5 characters, or 6 when the answer starts with a minus sign. */
export const maxLength = (s: string) => (s.startsWith('-') ? 6 : 5);

/** Keeps only what the answer box accepts. */
export function cleanTyped(s: string) {
  const c = s.replace(/[−–]/g, '-').replace(/[^\d./-]/g, '');
  const t = (c.startsWith('-') ? '-' : '') + c.replace(/-/g, '');
  return t.slice(0, maxLength(t));
}

export function toNumber(s: string): number | null {
  const m = /^(-?)(\d*\.?\d*)(?:\/(\d*\.?\d+))?$/.exec(s.trim().replace(/[−–]/g, '-').replace(/[,$%](?=\d{3}|$)/g, ''));
  if (!m || !/\d/.test(m[2])) return null;
  const n = Number(m[2]) / (m[3] === undefined ? 1 : Number(m[3]));
  return Number.isFinite(n) ? (m[1] ? -n : n) : null;
}

const close = (a: number, b: number) => Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(b));

/** Exact value, or a decimal that fills the box and is the true value rounded or cut off. */
export function typedMatches(given: string, key: string): boolean {
  const g = toNumber(given);
  const k = toNumber(key);
  if (g === null || k === null) return false;
  if (close(g, k)) return true;
  if (given.includes('/') || Math.sign(g) !== Math.sign(k)) return false;
  const digits = given.replace('-', '');
  const places = digits.split('.')[1]?.length ?? 0;
  if (digits.length < 5 || places === 0) return false;
  const f = 10 ** places;
  const a = Math.abs(k) * f;
  return close(Math.abs(g) * f, Math.round(a)) || close(Math.abs(g) * f, Math.trunc(a));
}

/** "a", "0.5" or several accepted values: "3/2, 1.5" or "4 or 7". */
export const keyValues = (key: string) => key.split(/\s*(?:,(?!\d{3}\b)|;|\bor\b)\s*/i).map((s) => s.trim()).filter(Boolean);

export const isLetter = (s: string) => /^[a-d]$/i.test(s.trim());

export function isCorrect(q: Pick<Question, 'type' | 'answer'>, given: string): boolean {
  if (!given) return false;
  if (q.type === 'mc') return given.toLowerCase() === q.answer.trim().toLowerCase();
  return keyValues(q.answer).some((k) => typedMatches(given, k));
}

/** Why a question needs a human look before the test can be trusted. */
export function problem(q: Pick<Question, 'type' | 'answer' | 'sure'>): string | null {
  if (!q.answer.trim()) return 'No answer found in the key.';
  if (q.type === 'mc' && !isLetter(q.answer)) return `This is multiple choice, but the key says "${q.answer}".`;
  if (q.type === 'spr' && !keyValues(q.answer).every((k) => toNumber(k) !== null))
    return `This needs a typed number, but the key says "${q.answer}".`;
  if (!q.sure) return q.type === 'spr' ? 'Typed answers are easy to misread. Compare it with the key.' : 'The answer was hard to read. Compare it with the key.';
  return null;
}
