import type { Domain, Section } from '../types.ts';

/** True when the text reads like a Reading and Writing question. */
export const looksVerbal = (t: string) =>
  /which (?:choice|finding|quotation)|if true, would|according to the text|based on the text|as used in the text|the text (?:most|directly)|main (?:idea|purpose)|student (?:wants|has taken)/i.test(t);

// Checked in order. OCR turns a raised 2 into "?" or "*", so "x? + 6x" counts as a quadratic.
const MATH: [Domain, RegExp][] = [
  ['geo', /triangle|circle|\bangles?\b|radius|diameter|circumference|\barea\b|\bvolume\b|perimeter|cylinder|\bcones?\b|sphere|\bprism|pyramid|\bsin\b|\bcos\b|\btan\b|\bsine\b|cosine|tangent|radian|degrees|\barc\b|polygon|rectangle|hypotenuse|parallelogram|congruent/i],
  ['psda', /percent|%|probabilit|at random|randomly|\bmedian\b|\bmean\b|average|standard deviation|margin of error|scatter ?plot|line of best fit|survey|\bsamples?\b|data set|dot plot|histogram|box plot|frequency|\bratio\b|density|conversion/i],
  ['adv', /quadratic|exponential|polynomial|parabola|vertex|nonlinear|radical|equivalent (?:to|form|expression)|\bfactors? of\b|(?:minimum|maximum) value of (?:the )?(?:function|[fghy]\b)|doubl|half-life|distinct real solutions|no real solutions?|positive solution|(?:product|sum) of the solutions|product of (?:a|two)\b|[a-z]\s?\([a-z]\s*[-+]|[a-z]\^|[²³√]|[a-z)][?*'"]\s?[-+=]|\b[a-z]\s?\|/i],
];

/** A first guess at the College Board content domain. Editable on the check screen. */
export function guessDomain(section: Section, text: string): Domain {
  if (section === 'rw') {
    if (/conventions of standard english/i.test(text)) return 'sec';
    if (/logical transition|taken the following notes|student wants|effectively uses (?:relevant )?information/i.test(text)) return 'ei';
    if (/precise word or phrase|most nearly mean|main purpose|overall structure|function of|text 2|both texts|underlined (?:portion|sentence|phrase)/i.test(text)) return 'cs';
    return 'ii';
  }
  return MATH.find(([, re]) => re.test(text))?.[0] ?? 'alg';
}
