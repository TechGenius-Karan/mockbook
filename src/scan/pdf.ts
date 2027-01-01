import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { Word } from '../types.ts';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
const CDN = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjs.version}/`;

const WIDTH = 1800;
type Matrix = [number, number, number, number, number, number];
const mul = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];

export function makeCanvas(w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return { canvas, ctx };
}

export interface PageShot { canvas: HTMLCanvasElement; words: Word[]; hasText: boolean }
export type Pdf = pdfjs.PDFDocumentProxy;

export const openPdf = async (data: ArrayBuffer): Promise<Pdf> =>
  pdfjs.getDocument({
    data,
    cMapUrl: `${CDN}cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${CDN}standard_fonts/`,
    wasmUrl: `${CDN}wasm/`,
  }).promise;

/** Share of an image's pixels you can see through. Overlaid watermarks are mostly see-through. */
function seeThrough(img: { bitmap?: ImageBitmap; data?: Uint8ClampedArray; kind?: number } | null) {
  let px: Uint8ClampedArray | undefined;
  if (img?.bitmap) {
    const c = new OffscreenCanvas(64, 64).getContext('2d')!;
    c.drawImage(img.bitmap, 0, 0, 64, 64);
    px = c.getImageData(0, 0, 64, 64).data;
  } else if (img?.kind === pdfjs.ImageKind.RGBA_32BPP) px = img.data;
  if (!px) return 0;
  let n = 0;
  for (let i = 3; i < px.length; i += 4) if (px[i] < 200) n++;
  return n / (px.length / 4);
}

/** Large images on a page, in paint order, with where they land in PDF units. */
async function bigImages(page: pdfjs.PDFPageProxy, area: number) {
  const ops = await page.getOperatorList({ intent: 'print' });
  const { save, restore, transform, paintImageXObject } = pdfjs.OPS;
  const stack: Matrix[] = [];
  let m: Matrix = [1, 0, 0, 1, 0, 0];
  const out: { op: number; clear: number; px: number; x: number; y: number; w: number; h: number }[] = [];
  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i], args = ops.argsArray[i];
    if (fn === save) stack.push(m);
    else if (fn === restore) m = stack.pop() ?? m;
    else if (fn === transform) m = mul(m, Array.from(args as ArrayLike<number>) as Matrix);
    else if (fn === paintImageXObject) {
      const xs = [m[4], m[4] + m[0], m[4] + m[2], m[4] + m[0] + m[2]];
      const ys = [m[5], m[5] + m[1], m[5] + m[3], m[5] + m[1] + m[3]];
      const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y;
      if (w * h < area * 0.2) continue;
      const name = args[0] as string;
      const store = name.startsWith('g_') ? page.commonObjs : page.objs;
      const img = await new Promise<Parameters<typeof seeThrough>[0]>((ok) => store.get(name, ok));
      out.push({ op: i, clear: seeThrough(img), px: args[1] as number, x, y, w, h });
    }
  }
  return out;
}

export async function shootPage(pdf: Pdf, n: number): Promise<PageShot> {
  const page = await pdf.getPage(n);
  const base = page.getViewport({ scale: 1 });
  const text = await page.getTextContent();
  const hasText = text.items.reduce((s, i) => s + ('str' in i ? i.str.trim().length : 0), 0) > 20;

  let scale = WIDTH / base.width;
  let crop = { x: 0, y: 0, w: base.width, h: base.height };
  let skip = new Set<number>();
  if (!hasText) {
    const images = await bigImages(page, base.width * base.height);
    const solid = images.filter((i) => i.clear < 0.15);
    // A see-through picture laid over a solid one is a watermark: leave it out of the drawing.
    if (solid.length) skip = new Set(images.filter((i) => i.clear >= 0.15 && i.op > solid[0].op).map((i) => i.op));
    if (solid.length === 1 && page.rotate === 0) {
      const [s] = solid;
      crop = { x: s.x, y: base.height - s.y - s.h, w: s.w, h: s.h };
      scale = Math.min(3200, Math.max(600, s.px)) / s.w;
    }
  }

  const { canvas } = makeCanvas(crop.w * scale, crop.h * scale);
  await page.render({
    canvas,
    // The default mode waits for screen repaints, so scanning would stall in a background tab.
    intent: 'print',
    viewport: page.getViewport({ scale }),
    transform: [1, 0, 0, 1, -crop.x * scale, -crop.y * scale],
    operationsFilter: (i: number) => !skip.has(i),
  }).promise;

  const view = page.getViewport({ scale }).transform as Matrix;
  const words: Word[] = [];
  if (hasText) {
    for (const item of text.items) {
      if (!('str' in item) || !item.str.trim()) continue;
      const t = mul(view, item.transform as Matrix);
      const size = Math.hypot(t[2], t[3]), per = (item.width * scale) / item.str.length;
      for (const part of item.str.matchAll(/\S+/g))
        words.push({ t: part[0], x: t[4] + part.index * per, y: t[5] - size * 0.8, w: part[0].length * per, h: size });
    }
  }
  page.cleanup();
  return { canvas, words, hasText };
}
