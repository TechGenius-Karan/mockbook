import type { Section } from './types.ts';

const MINUTES = { rw: 32 / 27, math: 35 / 22 };
/** Official pace, scaled to the number of questions: 32 min for 27, 35 min for 22. */
export const minutesFor = (s: Section, n: number) => Math.max(1, Math.round(MINUTES[s] * n));
