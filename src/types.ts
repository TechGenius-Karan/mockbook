export interface Rect { x: number; y: number; w: number; h: number }
export interface Word extends Rect { t: string }

export type Section = 'rw' | 'math';

export const SECTION_NAME: Record<Section, string> = { rw: 'Reading and Writing', math: 'Math' };

export const DOMAINS = {
  ii: { section: 'rw', name: 'Information and Ideas', share: '26% of test section, 12 - 14 questions' },
  cs: { section: 'rw', name: 'Craft and Structure', share: '28% of test section, 13 - 15 questions' },
  ei: { section: 'rw', name: 'Expression of Ideas', share: '20% of test section, 8 - 12 questions' },
  sec: { section: 'rw', name: 'Standard English Conventions', share: '26% of test section, 11 - 15 questions' },
  alg: { section: 'math', name: 'Algebra', share: '35% of test section, 13 - 15 questions' },
  adv: { section: 'math', name: 'Advanced Math', share: '35% of test section, 13 - 15 questions' },
  psda: { section: 'math', name: 'Problem-Solving and Data Analysis', share: '15% of test section, 5 - 7 questions' },
  geo: { section: 'math', name: 'Geometry and Trigonometry', share: '15% of test section, 5 - 7 questions' },
} as const;
export type Domain = keyof typeof DOMAINS;
export const domainsOf = (s: Section) =>
  (Object.keys(DOMAINS) as Domain[]).filter((d) => DOMAINS[d].section === s);

export interface Question {
  id: string;
  /** Index of the stored page picture this question was cut from. */
  page: number;
  type: 'mc' | 'spr';
  passage: Rect | null;
  stem: Rect;
  /** Null when the options could not be separated: the stem picture then contains them. */
  options: Rect[] | null;
  /** Invisible text layer, in page-picture pixels. Never shown as the question itself. */
  words: Word[];
  /** 'a'-'d' for multiple choice; for typed answers, one or more values separated by commas. */
  answer: string;
  /** Where the answer was read from, so it can be compared by eye. */
  keyAt: { page: number; rect: Rect } | null;
  /** True once the answer was read consistently or a person confirmed it. */
  sure: boolean;
  /** The answer from a second key the user uploaded, kept to show where the two disagree. */
  uploaded?: string;
  domain: Domain;
  /** Show the whole page instead of the cut-out pieces. */
  whole: boolean;
}

export interface Module { section: Section; minutes: number; questions: Question[] }

export interface Test {
  id: string;
  name: string;
  file: string;
  createdAt: number;
  /** CSS pixels per picture pixel, so text appears at reading size. */
  scale: number;
  pages: { w: number; h: number }[];
  modules: Module[];
}

export type Ink = 'yellow' | 'blue' | 'pink' | 'underline';
export interface Highlight { id: string; from: number; to: number; area: string; ink: Ink; note: string }

export interface Response {
  answer: string;
  out: string[];
  marked: boolean;
  highlights: Highlight[];
}
export const emptyResponse: Response = { answer: '', out: [], marked: false, highlights: [] };

export type Phase = 'module' | 'over' | 'break' | 'done';
export interface Attempt {
  id: string;
  testId: string;
  testName: string;
  startedAt: number;
  finishedAt: number | null;
  /** Strict: a module can only end when its time runs out, as on the real test. */
  strict: boolean;
  phase: Phase;
  module: number;
  question: number;
  /** Seconds left in the current module or break. */
  left: number;
  responses: Record<string, Response>;
}
