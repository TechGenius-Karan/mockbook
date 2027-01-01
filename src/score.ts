import type { Section } from './types.ts';

// Upper end of College Board's published range for each raw score, from the scoring guide for
// SAT Practice Test 7 (paper, non-adaptive): 66 Reading and Writing and 54 Math questions.
// The upper end is used because it sat closest to real Bluebook practice scores when compared;
// the middle of the range came out 20-30 points low.
const UPPER: Record<Section, number[]> = {
  rw: [200, 220, 220, 220, 220, 230, 240, 250, 260, 270, 280, 290, 300, 310, 320, 330, 330, 340, 350, 360, 360, 370,
    380, 390, 390, 400, 410, 410, 420, 430, 440, 450, 450, 460, 470, 480, 490, 500, 510, 530, 540, 550, 560, 570, 580,
    590, 600, 620, 630, 640, 650, 660, 670, 690, 700, 700, 710, 720, 730, 750, 760, 770, 770, 780, 790, 800, 800],
  math: [200, 230, 240, 250, 260, 270, 280, 290, 300, 310, 340, 360, 360, 370, 380, 390, 400, 400, 410, 420, 420, 430,
    440, 450, 460, 470, 470, 480, 490, 500, 520, 530, 540, 560, 570, 580, 590, 600, 610, 620, 640, 650, 660, 670, 690,
    700, 710, 730, 750, 760, 770, 780, 800, 800, 800],
};
const MARGIN = 30;
const clamp = (n: number) => Math.min(800, Math.max(200, n));

export interface Estimate { score: number; low: number; high: number }

/** Scales the share of correct answers onto the published table, so tests of any length work. */
export function estimate(section: Section, correct: number, total: number): Estimate {
  const table = UPPER[section];
  const at = total ? (correct / total) * (table.length - 1) : 0;
  const i = Math.floor(at);
  const value = table[i] + (at - i) * ((table[i + 1] ?? table[i]) - table[i]);
  const score = clamp(Math.round(value / 10) * 10);
  return { score, low: clamp(score - MARGIN), high: clamp(score + MARGIN) };
}
