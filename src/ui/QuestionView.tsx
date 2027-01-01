import { useMemo, useRef, useState, type ReactNode } from 'react';
import { cleanTyped, toNumber } from '../answers.ts';
import type { Highlight, Ink, Question, Rect, Response, Test } from '../types.ts';
import { Bookmark, Expand, Note, Trash } from './icons.tsx';
import { Pic, type Marking, type Span } from './Pic.tsx';

export const LETTERS = ['a', 'b', 'c', 'd'];

/** Picks an option, or clears it if it was already picked. Picking restores a crossed-out option. */
export const pick = (r: Response, l: string): Response =>
  ({ ...r, answer: r.answer === l ? '' : l, out: r.out.filter((o) => o !== l) });
/** Crosses an option out, or brings it back. Crossing out the picked option clears the answer. */
export const cross = (r: Response, l: string): Response => r.out.includes(l)
  ? { ...r, out: r.out.filter((o) => o !== l) }
  : { ...r, out: [...r.out, l], answer: r.answer === l ? '' : r.answer };

const centreIn = (w: Rect, r: Rect) => {
  const x = w.x + w.w / 2, y = w.y + w.h / 2;
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
};

const INKS: { ink: Ink; name: string }[] = [
  { ink: 'yellow', name: 'Yellow highlight' }, { ink: 'blue', name: 'Blue highlight' },
  { ink: 'pink', name: 'Pink highlight' }, { ink: 'underline', name: 'Underline' },
];

function Directions() {
  return (
    <div className="spr-directions">
      <h2>Student-produced response directions</h2>
      <ul>
        <li>If you find <b>more than one correct answer</b>, enter only one answer.</li>
        <li>You can enter up to 5 characters for a <b>positive</b> answer and up to 6 characters (including the negative sign) for a <b>negative</b> answer.</li>
        <li>If your answer is a <b>fraction</b> that doesn't fit in the provided space, enter the decimal equivalent.</li>
        <li>If your answer is a <b>decimal</b> that doesn't fit in the provided space, enter it by truncating or rounding at the fourth digit.</li>
        <li>If your answer is a <b>mixed number</b> (such as 3½), enter it as an improper fraction (7/2) or its decimal equivalent (3.5).</li>
        <li>Don't enter <b>symbols</b> such as a percent sign, comma, or dollar sign.</li>
      </ul>
      <table>
        <caption>Examples</caption>
        <thead><tr><th>Answer</th><th>Acceptable ways to enter answer</th><th>Unacceptable: will NOT receive credit</th></tr></thead>
        <tbody>
          <tr><td>3.5</td><td>3.5<br />3.50<br />7/2</td><td>31/2<br />3 1/2</td></tr>
          <tr><td>2/3</td><td>2/3<br />.6666<br />.6667<br />0.666<br />0.667</td><td>0.66<br />.66<br />0.67<br />.67</td></tr>
          <tr><td>−1/3</td><td>-1/3<br />-.3333<br />-0.333</td><td>-.33<br />-0.33</td></tr>
        </tbody>
      </table>
    </div>
  );
}

function Preview({ value }: { value: string }) {
  const f = /^(-?)([\d.]+)\/([\d.]+)$/.exec(value);
  if (f) return <span className="math">{f[1] && '−'}<span className="frac"><span>{f[2]}</span><span>{f[3]}</span></span></span>;
  return <span className="math">{toNumber(value) === null && value ? '' : value.replace('-', '−')}</span>;
}

interface Props {
  test: Test;
  q: Question;
  number: number;
  response: Response;
  onChange?: (change: (r: Response) => Response) => void;
  crossing?: boolean;
  onCrossing?: (on: boolean) => void;
  marking?: boolean;
  zoom?: number;
  /** On the report: the right answer, shown beside the one that was picked. */
  reveal?: string;
  compact?: boolean;
}

export function QuestionView({ test, q, number, response: r, onChange, crossing = false, onCrossing, marking = false, zoom = 1, reveal, compact }: Props) {
  const locked = !onChange;
  const [split, setSplit] = useState(50);
  const row = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<{ area: string; span: Span; id: string | null; x: number; y: number; writing: boolean } | null>(null);

  const areas = useMemo(() => ({
    passage: q.passage ? q.words.filter((w) => centreIn(w, q.passage!)) : [],
    stem: q.words.filter((w) => centreIn(w, q.stem)),
  }), [q]);

  const mark = (area: 'passage' | 'stem'): Marking => ({
    words: areas[area],
    highlights: r.highlights.filter((h) => h.area === area),
    on: marking && !locked,
    onSelect: (span, at) => setMenu({ area, span, id: null, ...at, writing: false }),
    onOpen: (h, at) => setMenu({ area, span: h, id: h.id, ...at, writing: !!h.note }),
  });
  const current = menu?.id ? r.highlights.find((h) => h.id === menu.id) : undefined;
  const save = (change: Partial<Highlight>, writing = false) => {
    if (!menu || !onChange) return;
    const id = menu.id ?? crypto.randomUUID();
    const base: Highlight = current ?? { id, area: menu.area, from: menu.span.from, to: menu.span.to, ink: 'yellow', note: '' };
    onChange((r) => ({
      ...r,
      // A new highlight replaces any it overlaps.
      highlights: [...r.highlights.filter((h) => h.id !== id && (h.area !== menu.area || h.to < base.from || h.from > base.to)),
        { ...base, ...change }],
    }));
    setMenu(writing ? { ...menu, id, writing: true } : null);
  };

  const whole = { x: 0, y: 0, w: test.pages[q.page].w, h: test.pages[q.page].h };
  const showWhole = q.whole;
  const two = !!q.passage || showWhole || (q.type === 'spr' && !compact);

  const options = q.type === 'mc' && (
    <div className="options" role="radiogroup" aria-label="Answer options">
      {LETTERS.map((l, i) => {
        const out = r.out.includes(l), picked = r.answer === l;
        const state = reveal === undefined ? '' : l === reveal ? ' right' : picked ? ' wrong' : '';
        const pic = !showWhole && q.options?.[i];
        return (
          <div key={l} className={`option${picked ? ' picked' : ''}${out ? ' out' : ''}${state}`}>
            <button role="radio" aria-checked={picked} disabled={locked} onClick={() => onChange?.((r) => pick(r, l))}>
              <span className="letter">{l.toUpperCase()}</span>
              {pic ? <Pic test={test} page={q.page} rect={pic} zoom={zoom}
                alt={q.words.filter((w) => centreIn(w, pic)).map((w) => w.t).join(' ') || `Option ${l.toUpperCase()}`} />
                : <span>Option {l.toUpperCase()}</span>}
              {state && <span className="verdict">{state === ' right' ? 'Correct answer' : 'Your answer'}{picked && state === ' right' ? ' (your pick)' : ''}</span>}
            </button>
            {crossing && !locked && (
              <button className="cross" onClick={() => onChange!((r) => cross(r, l))} aria-label={`${out ? 'Bring back' : 'Cross out'} option ${l.toUpperCase()}`}>
                {out ? 'Undo' : <s>{l.toUpperCase()}</s>}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );

  const typed = q.type === 'spr' && (
    <div className="typed">
      <input aria-label="Your answer" value={r.answer} disabled={locked} inputMode="text" autoComplete="off" spellCheck={false}
        onChange={(e) => { const answer = cleanTyped(e.target.value); onChange?.((r) => ({ ...r, answer })); }} />
      <p><b>Answer Preview:</b> <Preview value={r.answer} /></p>
      {reveal !== undefined && <p className="reveal">Correct answer: <b>{reveal}</b></p>}
    </div>
  );

  const main: ReactNode = (
    <div className="question">
      <div className="question-bar">
        <span className="badge">{number}</span>
        <button className={`for-review${r.marked ? ' on' : ''}`} aria-pressed={r.marked} disabled={locked}
          onClick={() => onChange?.((r) => ({ ...r, marked: !r.marked }))}><Bookmark on={r.marked} /> Mark for Review</button>
        {q.type === 'mc' && onCrossing && (
          <button className={`abc${crossing ? ' on' : ''}`} aria-pressed={crossing} title="Option Eliminator" aria-label="Option Eliminator"
            onClick={() => onCrossing(!crossing)}><s>ABC</s></button>
        )}
      </div>
      {!showWhole && <Pic test={test} page={q.page} rect={q.stem} zoom={zoom} marking={mark('stem')} />}
      {options}
      {typed}
    </div>
  );

  return (
    <div className={`question-view${two ? ' two' : ''}${compact ? ' compact' : ''}`} ref={row}
      style={two ? { gridTemplateColumns: `minmax(0, ${split}fr) 12px minmax(0, ${100 - split}fr)` } : undefined}>
      {two && <>
        <section className="pane" aria-label={q.passage || showWhole ? 'Passage' : 'Directions'} tabIndex={0}>
          {!compact && <button className="icon expand" aria-label={split > 60 ? 'Shrink this side' : 'Widen this side'} onClick={() => setSplit(split > 60 ? 50 : 68)}><Expand /></button>}
          {showWhole ? <Pic test={test} page={q.page} rect={whole} zoom={zoom} alt={`Page ${q.page + 1} of the PDF`} />
            : q.passage ? <Pic test={test} page={q.page} rect={q.passage} zoom={zoom} marking={mark('passage')} />
              : <Directions />}
        </section>
        <div className="divider" role="separator" aria-orientation="vertical" aria-label="Resize panes" aria-valuenow={Math.round(split)} tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') setSplit((s) => Math.max(25, s - 5));
            if (e.key === 'ArrowRight') setSplit((s) => Math.min(75, s + 5));
          }}
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
            const b = row.current!.getBoundingClientRect();
            setSplit(Math.min(75, Math.max(25, ((e.clientX - b.left) / b.width) * 100)));
          }}><i /></div>
      </>}
      <section className="pane" aria-label="Question" tabIndex={0}>
        {two && !compact && <button className="icon expand" aria-label={split < 40 ? 'Shrink this side' : 'Widen this side'} onClick={() => setSplit(split < 40 ? 50 : 32)}><Expand /></button>}
        {main}
      </section>

      {menu && <>
        <div className="scrim" onPointerDown={() => setMenu(null)} />
        <div className="ink-menu" role="dialog" aria-label="Highlight and note"
          style={{ left: Math.min(window.innerWidth - 300, Math.max(8, menu.x - 130)), top: Math.min(window.innerHeight - (menu.writing ? 190 : 70), menu.y + 14) }}
          onKeyDown={(e) => { if (e.key === 'Escape') setMenu(null); }}>
          <div className="ink-row">
            {INKS.map(({ ink, name }, i) => (
              <button key={ink} autoFocus={i === 0 && !menu.writing} className={`ink ink-${ink}`} title={name} aria-label={name} aria-pressed={current?.ink === ink}
                onClick={() => save({ ink }, menu.writing)}>{ink === 'underline' ? <u>U</u> : ''}</button>
            ))}
            <button className="icon" title="Add a note" aria-label="Add a note" onClick={() => save({}, true)}><Note /></button>
            {current && <button className="icon" title="Remove" aria-label="Remove highlight"
              onClick={() => { onChange?.((r) => ({ ...r, highlights: r.highlights.filter((h) => h.id !== current.id) })); setMenu(null); }}><Trash /></button>}
          </div>
          {menu.writing && <textarea autoFocus aria-label="Note" placeholder="Write a note" value={current?.note ?? ''} rows={4}
            onChange={(e) => save({ note: e.target.value }, true)} />}
        </div>
      </>}
    </div>
  );
}
