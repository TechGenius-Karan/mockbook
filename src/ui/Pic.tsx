import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { getPage } from '../db.ts';
import type { Highlight, Rect, Test, Word } from '../types.ts';

const urls = new Map<string, Promise<string>>();
/** Object URL of a stored page picture. The bytes stay on disk until an <img> needs them. */
export function pageUrl(testId: string, page: number) {
  const key = `${testId}/${page}`;
  let url = urls.get(key);
  if (!url) {
    url = getPage(testId, page).then((b) => {
      if (!b) throw new Error('Page picture is missing');
      return URL.createObjectURL(b);
    });
    url.catch(() => urls.delete(key));
    urls.set(key, url);
  }
  return url;
}

export interface Span { from: number; to: number }
export interface Marking {
  words: Word[];
  highlights: Highlight[];
  on: boolean;
  onSelect: (span: Span, at: { x: number; y: number }) => void;
  onOpen: (h: Highlight, at: { x: number; y: number }) => void;
}

/** One box per line of text, so a highlight looks continuous. */
function lineBoxes(words: Word[], { from, to }: Span): Rect[] {
  const out: Rect[] = [];
  for (let i = from; i <= to; i++) {
    const w = words[i], last = out[out.length - 1];
    if (last && Math.abs(last.y + last.h / 2 - w.y - w.h / 2) < Math.max(last.h, w.h) * 0.6) {
      const y = Math.min(last.y, w.y);
      last.h = Math.max(last.y + last.h, w.y + w.h) - y;
      last.y = y;
      last.w = w.x + w.w - last.x;
    } else out.push({ x: w.x, y: w.y, w: w.w, h: w.h });
  }
  return out;
}

interface Props {
  test: Pick<Test, 'id' | 'pages' | 'scale'>;
  page: number;
  rect: Rect;
  zoom?: number;
  alt?: string;
  marking?: Marking;
  outlines?: Rect[];
}

/** Shows part of the original page, with the recognised text as an invisible layer on top. */
export function Pic({ test, page, rect, zoom = 1, alt = '', marking, outlines }: Props) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [drag, setDrag] = useState<Span | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    pageUrl(test.id, page).then((u) => live && setSrc(u), () => live && setFailed(true));
    return () => { live = false; };
  }, [test.id, page]);

  const size = test.pages[page];
  const place = (r: Rect) => ({
    left: `${((r.x - rect.x) / rect.w) * 100}%`, top: `${((r.y - rect.y) / rect.h) * 100}%`,
    width: `${(r.w / rect.w) * 100}%`, height: `${(r.h / rect.h) * 100}%`,
  });

  const words = marking?.words ?? [];
  const nearest = (e: PointerEvent) => {
    const b = box.current!.getBoundingClientRect();
    const x = rect.x + ((e.clientX - b.left) / b.width) * rect.w;
    const y = rect.y + ((e.clientY - b.top) / b.height) * rect.h;
    let best = 0, dist = Infinity;
    words.forEach((w, i) => {
      const dx = Math.max(w.x - x, 0, x - w.x - w.w), dy = Math.max(w.y - y, 0, y - w.y - w.h);
      const d = dx * dx + dy * dy * 9;
      if (d < dist) { dist = d; best = i; }
    });
    return best;
  };
  const order = (a: number, b: number): Span => ({ from: Math.min(a, b), to: Math.max(a, b) });
  const start = useRef(0);
  const moved = useRef(false);

  const down = (e: PointerEvent) => {
    if (!marking?.on || e.button !== 0 || !words.length) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = nearest(e);
    moved.current = false;
    setDrag(order(start.current, start.current));
  };
  const move = (e: PointerEvent) => {
    if (!drag) return;
    const span = order(start.current, nearest(e));
    if (span.from !== span.to) moved.current = true;
    setDrag(span);
  };
  const up = (e: PointerEvent) => {
    if (!drag || !marking) return;
    setDrag(null);
    const at = { x: e.clientX, y: e.clientY };
    const hit = marking.highlights.find((h) => h.from <= drag.from && h.to >= drag.to);
    if (!moved.current && hit) marking.onOpen(hit, at);
    else marking.onSelect(drag, at);
  };

  if (failed) return <p className="warn">This page picture could not be loaded. Try uploading the PDF again.</p>;
  return (
    <div ref={box} className={`pic${marking?.on ? ' pic-marking' : ''}`}
      style={{ width: `calc(min(100%, ${rect.w * test.scale}px) * ${zoom})`, aspectRatio: `${rect.w} / ${rect.h}` }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDrag(null)}>
      {src && <img src={src} alt={alt} draggable={false} style={{
        width: `${(size.w / rect.w) * 100}%`,
        left: `${(-rect.x / rect.w) * 100}%`, top: `${(-rect.y / rect.h) * 100}%`,
      }} />}
      {marking && <p className="sr-only">{words.map((w) => w.t).join(' ')}</p>}
      {marking?.highlights.map((h) => lineBoxes(words, h).map((r, i, all) => (
        <span key={h.id + i} className={`mark mark-${h.ink}`} style={place(r)}>
          {h.note && i === all.length - 1 && <i className="mark-note" title={h.note} />}
        </span>
      )))}
      {drag && lineBoxes(words, drag).map((r, i) => <span key={i} className="mark mark-drag" style={place(r)} />)}
      {outlines?.map((r, i) => <span key={i} className="outline" style={place(r)} />)}
    </div>
  );
}
