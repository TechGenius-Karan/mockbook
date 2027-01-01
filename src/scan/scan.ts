import { createScheduler, createWorker, PSM, type Page as TPage, type Worker } from 'tesseract.js';
import { guessDomain, looksVerbal } from './classify.ts';
import { groupKey, keyGrid, looksLikeKey, moduleStarts, voteColumn, type KeyEntry } from './key.ts';
import { cutPage, linesOfText, toGray, trim, wordsIn, type Gray, type Piece } from './layout.ts';
import { minutesFor } from '../pace.ts';
import { makeCanvas, openPdf, shootPage } from './pdf.ts';
import type { Module, Question, Rect, Section, Test, Word } from '../types.ts';

export interface Progress { done: number; total: number; label: string }

const linesOf = (data: TPage) => (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines));

const grayOf = (c: HTMLCanvasElement) =>
  toGray(c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height).data, c.width, c.height);

const blobOf = (c: HTMLCanvasElement) =>
  new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Could not save a page picture.'))), 'image/png'));

/** Enlarged copy of part of a page on a white border, which OCR reads far better. */
function enlarge(src: HTMLCanvasElement, r: Rect, by: number, invert = false) {
  const pad = 14;
  const { canvas, ctx } = makeCanvas(r.w * by + pad * 2, r.h * by + pad * 2);
  if (invert) ctx.filter = 'invert(1) grayscale(1) brightness(1.6) contrast(3)';
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, r.x, r.y, r.w, r.h, pad, pad, r.w * by, r.h * by);
  return { canvas, pad };
}

/** Only the cut-out pieces on a white page, so lines never run across panes or box edges. */
function masked(src: HTMLCanvasElement, rects: Rect[]) {
  const { canvas, ctx } = makeCanvas(src.width, src.height);
  for (const r of rects) ctx.drawImage(src, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
  return canvas;
}

interface Found { page: number; piece: Piece; words: Word[]; n: number | null; badge: HTMLCanvasElement | null; joined?: boolean }

/** Reads many question numbers at once: the badges are stacked into one tall picture. */
async function readBadges(w: Worker, list: Found[]) {
  const ROW = 120;
  const { canvas, ctx } = makeCanvas(260, ROW * list.length);
  // OCR ignores a lone digit, so each number gets a leading zero: "7" is read as "07".
  ctx.fillStyle = '#000';
  ctx.font = 'bold 40px Arial, sans-serif';
  ctx.textBaseline = 'middle';
  list.forEach((f, i) => {
    ctx.drawImage(f.badge!, 60, i * ROW + (ROW - f.badge!.height) / 2);
    ctx.fillText('0', 50, i * ROW + ROW / 2 + 2);
  });
  const { data } = await w.recognize(canvas, {}, { text: false, blocks: true });
  for (const l of linesOf(data)) {
    const f = list[Math.floor((l.bbox.y0 + l.bbox.y1) / 2 / ROW)];
    const n = parseInt(l.text.replace(/\D/g, ''), 10);
    if (f && n >= 1 && n <= 60) f.n = n;
  }
}

const KEY_MODE = { tessedit_pageseg_mode: PSM.SINGLE_BLOCK, tessedit_char_whitelist: '0123456789abcdABCDMVerblth()-/. ' };

async function readKeyPage(w: Worker, page: HTMLCanvasElement, g: Gray): Promise<KeyEntry[]> {
  const entries: KeyEntry[] = [];
  for (const { column, rows } of keyGrid(g)) {
    const readings: (string | null)[][] = [];
    for (const by of [2, 3, 4]) {
      const { canvas, pad } = enlarge(page, column, by);
      const { data } = await w.recognize(canvas, {}, { text: true, blocks: true });
      const lines = linesOf(data);
      readings.push(rows.map((r) => {
        const mid = (r.y + r.h / 2) * by + pad;
        return lines.find((l) => l.bbox.y0 <= mid && l.bbox.y1 >= mid)?.text.trim() ?? null;
      }));
    }
    entries.push(...voteColumn(rows, readings));
  }
  return entries;
}

export async function scanPdf(file: File, report: (p: Progress) => void): Promise<{ test: Test; pages: Blob[] }> {
  const pdf = await openPdf(await file.arrayBuffer());
  const total = pdf.numPages;
  const say = (done: number, label: string) => report({ done, total, label });
  say(0, 'Opening the PDF');

  const readers = createScheduler();
  const numbers: Worker[] = [];
  const started: Promise<unknown>[] = [];
  let ready: Promise<unknown> | null = null;
  // OCR is only downloaded when a page is a picture.
  const startOcr = () => (ready ??= (async () => {
    const count = Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1));
    for (let i = 0; i < count; i++) started.push(createWorker('eng').then((w) => readers.addWorker(w)));
    started.push(createWorker('eng').then(async (w) => {
      await w.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_COLUMN, tessedit_char_whitelist: '0123456789' });
      numbers.push(w);
    }));
    await Promise.all(started);
  })());

  const blobs: Blob[] = [];
  const sizes: Test['pages'] = [];
  const found: Found[] = [];
  const loose: { page: number; words: Word[]; canvas: HTMLCanvasElement | null }[] = [];
  const keys: { page: number; entries: KeyEntry[] }[] = [];
  let done = 0;

  const handle = async (i: number) => {
    const shot = await shootPage(pdf, i + 1);
    const { canvas } = shot;
    const g = grayOf(canvas);
    blobs[i] = await blobOf(canvas);
    sizes[i] = { w: canvas.width, h: canvas.height };
    const pieces = cutPage(g, shot.words);

    let words = shot.words;
    if (!shot.hasText) {
      await startOcr();
      const source = pieces.length
        ? masked(canvas, pieces.flatMap((p) => [p.passage, p.stem, ...(p.options ?? [])].filter((r) => r !== null)))
        : canvas;
      const { data } = await readers.addJob('recognize', source, {}, { text: false, blocks: true });
      words = linesOf(data).flatMap((l) => l.words)
        .filter((w) => w.text.trim())
        .map((w) => ({ t: w.text, x: w.bbox.x0, y: w.bbox.y0, w: w.bbox.x1 - w.bbox.x0, h: w.bbox.y1 - w.bbox.y0 }));
    }
    for (const piece of pieces) {
      const printed = parseInt(wordsIn(words, piece.badge).find((w) => /^\d+$/.test(w.t))?.t ?? '', 10);
      const b = piece.badge;
      const badge = shot.hasText ? null : enlarge(canvas, { x: b.x + 3, y: b.y + 3, w: b.w - 6, h: b.h - 6 }, 2, true).canvas;
      found.push({ page: i, piece, words, n: (shot.hasText && printed) || null, badge });
    }
    if (!pieces.length) loose.push({ page: i, words, canvas: looksLikeKey(words.map((w) => w.t)) ? canvas : null });
    say(++done, 'Reading pages');
  };

  try {
    const queue = Array.from({ length: total }, (_, i) => i);
    await Promise.all(Array.from({ length: 4 }, async () => {
      for (let i = queue.shift(); i !== undefined; i = queue.shift()) await handle(i);
    }));

    const badges = found.filter((f) => f.badge);
    if (badges.length) say(total, 'Checking question numbers');
    for (let i = 0; i < badges.length; i += 25) await readBadges(numbers[0], badges.slice(i, i + 25));

    const keyPages = loose.filter((l) => l.canvas).sort((a, b) => a.page - b.page);
    if (keyPages.length) {
      say(total, 'Reading the answer key');
      await startOcr();
      await numbers[0].setParameters(KEY_MODE);
      for (const k of keyPages) keys.push({ page: k.page, entries: await readKeyPage(numbers[0], k.canvas!, grayOf(k.canvas!)) });
    }
  } finally {
    await readers.terminate().catch(() => {});
    await Promise.all(numbers.map((w) => w.terminate()));
    await pdf.loadingTask.destroy();
  }

  // A page without a header between questions 21 and 22 is the rest of question 21: put it underneath.
  for (const l of [...loose]) {
    const before = found.filter((f) => f.page === l.page - 1), next = found.find((f) => f.page === l.page + 1);
    const f = before[0];
    if (l.canvas || before.length !== 1 || f.piece.options || !f.n || next?.n !== f.n + 1) continue;
    const [top, rest] = await Promise.all([blobs[f.page], blobs[l.page]].map((b) => createImageBitmap(b)));
    const { stem } = f.piece;
    // All the ink under the question's column, whatever the page was cut into.
    const inked = (b: ImageBitmap, y: number) => {
      const { canvas, ctx } = makeCanvas(b.width, b.height);
      ctx.drawImage(b, 0, 0);
      return trim(grayOf(canvas), { x: stem.x, y, w: stem.w, h: b.height - y });
    };
    const first = inked(top, stem.y), more = inked(rest, 0);
    if (!first || !more) continue;
    const seam = first.y + first.h;
    const { canvas, ctx } = makeCanvas(top.width, seam + more.h + 20);
    ctx.drawImage(top, 0, 0, top.width, seam, 0, 0, top.width, seam);
    ctx.drawImage(rest, 0, more.y, rest.width, more.h, 0, seam, rest.width, more.h);
    blobs[f.page] = await blobOf(canvas);
    sizes[f.page] = { w: canvas.width, h: canvas.height };
    f.piece = { ...f.piece, stem: { ...stem, h: seam + more.h - stem.y }, type: 'mc' };
    f.words = [...f.words, ...l.words.map((w) => ({ ...w, y: w.y - more.y + seam }))];
    f.joined = true;
    loose.splice(loose.indexOf(l), 1);
  }

  // Never drop a page silently. With one question per page (or no recognisable headers at all),
  // a page that could not be cut becomes a whole-page question, flagged on the check screen.
  const cutPages = new Set(found.map((f) => f.page)).size;
  if (found.length === cutPages) {
    for (const l of loose) {
      if (l.canvas || l.words.length < 8) continue;
      const all = { x: 0, y: 0, w: sizes[l.page].w, h: sizes[l.page].h };
      found.push({ page: l.page, words: l.words, n: null, badge: null, piece: { badge: all, passage: null, stem: all, options: null, type: 'mc' } });
    }
  }
  if (!found.length) throw new Error('No questions were found in this PDF.');

  const order = new Map(found.map((f, i) => [f, i]));
  found.sort((a, b) => a.page - b.page || order.get(a)! - order.get(b)!);
  const id = crypto.randomUUID();
  const starts = moduleStarts(found.map((f) => f.n));
  const read = groupKey(keys.flatMap((k) => k.entries.map((e) => ({ ...e, page: k.page }))));
  // With a section missing, every later one would land on the wrong module. Blank is better than wrong.
  const keyGroups = read.length === starts.length ? read : [];

  const modules = starts.map((start, m): Module => {
    const mine = found.slice(start, starts[m + 1] ?? found.length);
    const verbal = mine.filter((f) => looksVerbal(wordsIn(f.words, f.piece.stem).map((w) => w.t).join(' '))).length;
    const section: Section = verbal > mine.length * 0.5 ? 'rw' : 'math';
    const questions = mine.map((f, q): Question => {
      const { passage, stem, options, type } = f.piece;
      const words = [passage, stem, ...(options ?? [])].flatMap((r) => (r ? wordsIn(f.words, r) : []));
      const entry = keyGroups[m]?.find((e) => e.n === q + 1);
      return {
        id: `${m}-${q}`, page: f.page, type, passage, stem, options, words,
        answer: entry?.answer ?? '',
        keyAt: entry ? { page: entry.page, rect: entry.rect } : null,
        // OCR can misread a number the same way every time, so typed answers always get a human look.
        sure: type === 'mc' && !f.joined && (entry?.sure ?? false),
        domain: guessDomain(section, words.map((w) => w.t).join(' ')),
        whole: false,
      };
    });
    if (section === 'rw') {
      // The test groups questions by skill, and only Expression of Ideas follows the grammar questions.
      const grammar = questions.findIndex((q) => q.domain === 'sec');
      if (grammar >= 0) for (const q of questions.slice(grammar)) if (q.domain !== 'sec') q.domain = 'ei';
    }
    return { section, minutes: minutesFor(section, questions.length), questions };
  });

  // Typical word height gives one reading size for the whole test.
  const heights = found.flatMap((f) => f.words.filter((w) => w.t.length > 4).map((w) => w.h)).sort((a, b) => a - b);
  // PDF text reports the full font size; OCR measures only the inked height.
  const median = (heights[heights.length >> 1] || 20) / (found.some((f) => f.badge) ? 1 : 1.2);
  return {
    test: { id, name: '', file: file.name, createdAt: Date.now(), scale: Math.min(1, 15 / median), pages: sizes, modules },
    pages: blobs,
  };
}

/** Reads an answer key from a PDF or a picture as plain text. `scanned` is true if any of it was read from a picture. */
export async function readKeyPicture(file: File): Promise<{ text: string; scanned: boolean }> {
  const text: string[] = [];
  const pictures: HTMLCanvasElement[] = [];
  if (file.type.startsWith('image/')) {
    const bitmap = await createImageBitmap(file);
    const { canvas, ctx } = makeCanvas(bitmap.width, bitmap.height);
    ctx.drawImage(bitmap, 0, 0);
    pictures.push(canvas);
  } else {
    const pdf = await openPdf(await file.arrayBuffer());
    try {
      // A key is short. Reading only the last pages keeps a whole test PDF from being scanned here.
      for (let n = Math.max(1, pdf.numPages - 5); n <= pdf.numPages; n++) {
        const shot = await shootPage(pdf, n);
        if (shot.hasText) text.push(linesOfText(shot.words));
        else pictures.push(shot.canvas);
      }
    } finally {
      await pdf.loadingTask.destroy();
    }
  }
  if (pictures.length) {
    const w = await createWorker('eng');
    try {
      await w.setParameters(KEY_MODE);
      for (const p of pictures) {
        const entries = (await readKeyPage(w, p, grayOf(p))).filter((e) => e.answer);
        text.push(entries.map((e) => `${e.n}. ${e.answer}`).join('\n'));
      }
    } finally {
      await w.terminate();
    }
  }
  return { text: text.join('\n'), scanned: pictures.length > 0 };
}
