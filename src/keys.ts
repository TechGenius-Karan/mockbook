import { fits, sameAnswer } from './answers.ts';
import { readKeyLine } from './scan/key.ts';
import { SECTION_NAME, type Module, type Question, type Section } from './types.ts';

/** One run of numbered answers, with its place in the test if a heading gave one. */
export interface KeyGroup { section: Section | null; module: number | null; answers: Map<number, string> }

const MATH = /\bmaths?\b/i;
const VERBAL = /reading|writing|verbal|english|\br\s?&\s?w\b|\brw\b/i;
const MODULE = /(?:module|\bmod\.?|\bm)\s*([12])\b/i;
const NUMBER = String.raw`-?(?:\d{1,3}(?:,\d{3})+|\d*\.?\d+)(?:\/\d*\.?\d+)?`;
const NUMBERS = new RegExp(String.raw`^${NUMBER}(?:\s*(?:,|;|\bor\b)\s*${NUMBER})*`, 'i');

function readAnswer(text: string): string | null {
  const s = text.trim().replace(/^(?:the\s+)?(?:correct\s+)?(?:answer|ans|choice|option)?(?:\s+is)?\s*[:=]?\s*\(?\s*/i, '');
  const letter = /^([a-d])(?![a-z])/i.exec(s);
  if (letter) return letter[1].toLowerCase();
  return NUMBERS.exec(s.replace(/^\$/, ''))?.[0] ?? null;
}

/** Every "number, answer" pair on a line: "16. 23/30", "1a 2b 3(28)" or "1. A 2. B". */
function readLine(line: string): [number, string][] {
  const tokens = line.split(/[\s,;]+/).filter(Boolean).map(readKeyLine);
  if (tokens.length && tokens.every((t) => t?.n)) return tokens.map((t) => [t!.n!, t!.answer]);
  const pairs = [...line.matchAll(/(\d{1,2})\s*[.):]\s*\(?([a-d])(?![a-z])/gi)];
  if (pairs.length >= 2) return pairs.map((m) => [+m[1], m[2].toLowerCase()]);
  const one = /^(?:question|q)?\s*#?\s*(\d{1,2})\s*(?:[.):,\t-]|\s)\s*(.+)$/i.exec(line);
  const answer = one && readAnswer(one[2]);
  return answer ? [[+one[1], answer]] : [];
}

/** Modules printed side by side, as in "1 A  1 C". Nothing says which module is which, so these are refused. */
const SIDE_BY_SIDE = /^[ \t]*(\d{1,2})[^\w\n]*[a-d][ \t]+\1[^\w\n]*[a-d]\b/im;

/** Reads a key for a whole test. Headings are optional: restarting at 1 also starts a new module. */
export function parseKey(text: string): KeyGroup[] {
  if (SIDE_BY_SIDE.test(text)) return [];
  const groups: KeyGroup[] = [];
  let section: Section | null = null;
  let module: number | null = null;
  let fresh = true;
  let last = 0;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/[*_`|#>]+/g, ' ').replace(/[−–—]/g, '-').trim();
    if (!line) continue;
    const named = MATH.test(line) ? 'math' : VERBAL.test(line) ? 'rw' : null;
    const numbered = MODULE.exec(line);
    // A table row can carry its own place: "Math, 2, 16, 23/30".
    const row = named && /^\D*([12])\s*[,\t ]\s*(\d{1,2})\s*[,\t ]\s*(.+)$/.exec(line);
    const rowAnswer = row && readAnswer(row[3]);
    let entries: [number, string][];
    if (row && rowAnswer) {
      if (section !== named || module !== +row[1]) { section = named; module = +row[1]; fresh = true; }
      entries = [[+row[2], rowAnswer]];
    } else {
      entries = readLine(line);
      if (!entries.length) {
        if (named) { section = named; module = null; fresh = true; }
        if (numbered) { module = +numbered[1]; fresh = true; }
        continue;
      }
    }
    for (const [n, answer] of entries) {
      if (n <= last && !fresh) { module = module === null ? null : module + 1; fresh = true; }
      if (fresh) { groups.push({ section, module, answers: new Map() }); fresh = false; }
      groups[groups.length - 1].answers.set(n, answer);
      last = n;
    }
  }
  // "Math" with no module number: take them in the order they appear.
  for (const s of ['rw', 'math'] as const) {
    const mine = groups.filter((g) => g.section === s);
    if (mine.some((g) => g.module === null)) mine.forEach((g, i) => { g.module = i + 1; });
  }
  return groups;
}

export const ordinal = (modules: Module[], i: number) => modules.slice(0, i + 1).filter((m) => m.section === modules[i].section).length;
export const moduleTitle = (modules: Module[], i: number) => `${SECTION_NAME[modules[i].section]} Module ${ordinal(modules, i)}`;

/** Matches each group of answers to a module. A lone group without a heading goes to `current`. */
function place(groups: KeyGroup[], modules: Module[], current: number): (KeyGroup | undefined)[] {
  if (groups.length === 1 && !groups[0].section) return modules.map((_, i) => (i === current ? groups[0] : undefined));
  const byName = modules.map((m, i) => groups.find((g) => g.section === m.section && g.module === ordinal(modules, i)));
  return byName.some(Boolean) ? byName : groups.length === modules.length ? groups : modules.map(() => undefined);
}

export interface Comparison { modules: Module[]; found: number; agree: number; filled: number; differ: number; replaced: number }

/**
 * Compares a second key with the one in the test. Agreement confirms an answer. A disagreement
 * keeps the current answer and flags it. An answer of the wrong kind is replaced and flagged.
 * A `scanned` key was read from a picture. It can repeat the same misreading, so it never clears a flag.
 */
export function compareKey(modules: Module[], groups: KeyGroup[], current: number, scanned = false): Comparison {
  const out: Comparison = { modules: [], found: 0, agree: 0, filled: 0, differ: 0, replaced: 0 };
  const placed = place(groups, modules, current);
  out.modules = modules.map((m, i) => ({
    ...m,
    questions: m.questions.map((q, n): Question => {
      const given = placed[i]?.answers.get(n + 1);
      if (!given || !fits(q.type, given)) return q;
      out.found++;
      if (!q.answer.trim()) { out.filled++; return { ...q, answer: given, uploaded: given, sure: !scanned || q.type === 'mc' }; }
      if (!fits(q.type, q.answer)) { out.replaced++; return { ...q, answer: given, uploaded: given, sure: false }; }
      if (sameAnswer(q.type, q.answer, given)) { out.agree++; return { ...q, uploaded: given, sure: q.sure || !scanned }; }
      out.differ++;
      return { ...q, uploaded: given, sure: false };
    }),
  }));
  return out;
}

/** What to paste into an AI chat, with the PDF attached, to get a key in a format that reads back. */
export function keyPrompt(modules: Module[]): string {
  const typed = modules.map((m, i) => {
    const n = m.questions.flatMap((q, k) => (q.type === 'spr' ? [k + 1] : []));
    return n.length ? `- ${moduleTitle(modules, i)}: ${n.join(', ')}` : null;
  }).filter(Boolean);
  return `The attached PDF is an SAT practice test. I need an accurate answer key for it.

It has these modules, in this order:
${modules.map((m, i) => `- ${moduleTitle(modules, i)}: ${m.questions.length} questions`).join('\n')}

Rules:
1. Solve every question yourself, from the question itself. Look at the page images, because maths and graphs matter.
2. If the PDF contains its own answer key, do not use it or copy from it. It may have mistakes, and I am checking it against your work.
3. For Math, check each answer by substituting it back or solving a second way.
4. If you can't read a question or aren't confident, write ? as its answer. Don't guess.
${typed.length ? `
These questions need a typed number, not a letter:
${typed.join('\n')}
Write typed answers as a fraction or decimal, such as 23/30 or -15. If more than one value is correct, write them like this: 3 or 7.
` : ''}
Reply with only the key, in exactly this format, with no explanations:

${moduleTitle(modules, 0)}
1. A
2. C
(and so on for every module, starting again from 1 under each module's name)`;
}
