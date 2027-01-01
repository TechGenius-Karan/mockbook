import { useCallback, useEffect, useRef, useState } from 'react';
import { deleteAttempt, getAttempt, getTest, putAttempt } from '../db.ts';
import { Calculator } from '../ui/Calculator.tsx';
import { Bookmark, Calc, Chevron, Close, Dots, Formula, Pen, Pin } from '../ui/icons.tsx';
import { LineReader } from '../ui/LineReader.tsx';
import { pageUrl } from '../ui/Pic.tsx';
import { cross, LETTERS, pick, QuestionView } from '../ui/QuestionView.tsx';
import { Reference } from '../ui/Reference.tsx';
import { emptyResponse, SECTION_NAME, type Attempt, type Module, type Response, type Test } from '../types.ts';
import { go } from '../route.ts';

const BREAK = 10 * 60;
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export const SHORTCUTS: [string, string][] = [
  ['Next question', 'Ctrl + Alt + X'], ['Previous question', 'Ctrl + Alt + B'], ['Question menu', 'Ctrl + Alt + G'],
  ['Mark for review', 'Ctrl + Alt + V'], ['Choose option A to D', 'Ctrl + Shift + 1 to 4'],
  ['Option eliminator', 'Ctrl + Alt + O'], ['Cross out option A to D', 'Ctrl + Alt + 1 to 4'],
  ['Highlights and notes', 'Ctrl + H'], ['Line reader', 'Ctrl + L'], ['Calculator', 'Ctrl + Alt + C'],
  ['Reference sheet', 'Ctrl + Alt + R'], ['Directions', 'Ctrl + Alt + Shift + D'],
  ['Hide or show timer', 'Ctrl + Alt + T'], ['Help', 'Ctrl + Alt + H'], ['Zoom', 'Ctrl + plus, minus or 0'],
];

/** Section number: 1 for the first subject in this test, 2 for the second. */
const placeOf = (modules: Module[], i: number) => {
  const first = modules.findIndex((m) => m.section === modules[i].section);
  return { section: modules[0].section === modules[i].section ? 1 : 2, module: i - first + 1 };
};

type Open = 'directions' | 'menu' | 'more' | 'help' | 'pause' | null;

export function TestPage({ id }: { id: string }) {
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [test, setTest] = useState<Test | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    (async () => {
      const a = await getAttempt(id);
      const t = a && (await getTest(a.testId));
      if (!a || !t) return setMissing(true);
      if (a.phase === 'done') return go(`report/${id}`);
      setTest(t);
      setAttempt(a);
    })();
  }, [id]);

  if (missing) return <main className="page"><h1>Test not found</h1><p><a href="#/">Back to your tests</a></p></main>;
  if (!attempt || !test) return null;
  return <Running key={id} test={test} start={attempt} />;
}

function Running({ test, start }: { test: Test; start: Attempt }) {
  const [a, setA] = useState(start);
  const [open, setOpen] = useState<Open>(null);
  const [hideTime, setHideTime] = useState(false);
  const [warned, setWarned] = useState<'no' | 'showing' | 'closed'>(start.left < 300 ? 'closed' : 'no');
  const [crossing, setCrossing] = useState(false);
  const [marking, setMarking] = useState(false);
  const [calc, setCalc] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [reader, setReader] = useState(false);
  const [zoom, setZoom] = useState(1);

  const mod = test.modules[a.module];
  const math = mod.section === 'math';
  const q = mod.questions[a.question];
  const reviewing = a.phase === 'module' && a.question >= mod.questions.length;
  const response = (q && a.responses[q.id]) ?? emptyResponse;
  const timed = a.phase === 'module' || a.phase === 'break';

  const [saveFailed, setSaveFailed] = useState(false);
  useEffect(() => { putAttempt(a).then(() => setSaveFailed(false), () => setSaveFailed(true)); }, [a]);

  const beginModule = (s: Attempt, i: number): Attempt =>
    ({ ...s, phase: 'module', module: i, question: 0, left: test.modules[i].minutes * 60 });

  /** Moves past whatever is on screen: module, then "module over", then break or next module. */
  const advance = useCallback(() => setA((s) => {
    if (s.phase === 'module') return { ...s, phase: 'over', left: 0 };
    const next = s.module + 1;
    if (s.phase === 'break') return beginModule(s, next);
    if (s.phase !== 'over') return s;
    if (next >= test.modules.length) return { ...s, phase: 'done', finishedAt: Date.now() };
    if (test.modules[next].section !== test.modules[s.module].section) return { ...s, phase: 'break', left: BREAK };
    return beginModule(s, next);
  }), [test]);

  // The clock is measured against real time, so a throttled tab can't slow it down.
  useEffect(() => {
    if (!timed) return;
    const end = Date.now() + a.left * 1000;
    const tick = setInterval(() => {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      if (left === 0) { clearInterval(tick); advance(); }
      else setA((s) => (s.left === left ? s : { ...s, left }));
    }, 200);
    return () => clearInterval(tick);
  }, [a.phase, a.module]);

  useEffect(() => {
    setOpen(null); setCalc(false); setSheet(false); setReader(false); setMarking(false); setCrossing(false); setHideTime(false);
    setWarned((w) => (a.phase === 'module' && a.left < 300 ? w : 'no'));
    if (a.phase === 'over') {
      const t = setTimeout(advance, 3000);
      return () => clearTimeout(t);
    }
    if (a.phase === 'done') putAttempt(a).then(() => go(`report/${a.id}`));
  }, [a.phase, a.module]);

  const fiveLeft = a.phase === 'module' && a.left <= 300 && mod.minutes > 5;
  useEffect(() => {
    if (fiveLeft && warned === 'no') { setWarned('showing'); setHideTime(false); }
  }, [fiveLeft, warned]);

  // Load the next two pictures ahead of time so Next feels instant.
  useEffect(() => {
    for (const n of mod.questions.slice(a.question + 1, a.question + 3))
      pageUrl(test.id, n.page).then((u) => { new Image().src = u; }, () => {});
  }, [a.question, a.module]);

  // Always built on the latest state, so quick key presses can't overwrite each other.
  const answer = (change: (r: Response) => Response) => setA((s) => {
    const now = test.modules[s.module].questions[s.question];
    return now ? { ...s, responses: { ...s.responses, [now.id]: change(s.responses[now.id] ?? emptyResponse) } } : s;
  });
  const turn = (to: number | ((at: number) => number)) => {
    setOpen(null);
    setA((s) => ({ ...s, question: Math.min(mod.questions.length, Math.max(0, typeof to === 'number' ? to : to(s.question))) }));
  };
  const toggle = (o: Exclude<Open, null>) => setOpen((v) => (v === o ? null : o));
  const mayFinish = !a.strict;
  const next = () => { if (!reviewing) turn((at) => at + 1); else if (mayFinish) advance(); };

  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    if (a.phase !== 'module' || open === 'pause') return;
    if (e.key === 'F1') { e.preventDefault(); return toggle('help'); }
    if (e.key === 'Escape') return setOpen(null);
    if (!e.ctrlKey && !e.metaKey) return;
    const digit = /^Digit([1-4])$/.exec(e.code);
    const mc = q?.type === 'mc';
    const act = ((): (() => void) | undefined => {
      if (e.altKey && e.shiftKey) return e.code === 'KeyD' ? () => toggle('directions') : undefined;
      if (e.altKey) {
        if (digit) return mc ? () => { setCrossing(true); answer((r) => cross(r, LETTERS[+digit[1] - 1])); } : undefined;
        return ({
          KeyX: next, KeyB: () => turn((at) => at - 1), KeyG: () => toggle('menu'), KeyH: () => toggle('help'),
          KeyV: () => answer((r) => ({ ...r, marked: !r.marked })), KeyO: () => setCrossing((c) => !c),
          KeyC: () => math && setCalc((c) => !c), KeyR: () => math && setSheet((c) => !c),
          KeyT: () => (warned === 'showing' ? setWarned('closed') : !fiveLeft && setHideTime((h) => !h)),
        } as Record<string, () => void>)[e.code];
      }
      if (e.shiftKey && digit) return mc ? () => answer((r) => pick(r, LETTERS[+digit[1] - 1])) : undefined;
      return ({
        KeyH: () => setMarking((m) => !m), KeyL: () => setReader((l) => !l),
        Equal: () => setZoom((z) => Math.min(2, z + 0.1)), NumpadAdd: () => setZoom((z) => Math.min(2, z + 0.1)),
        Minus: () => setZoom((z) => Math.max(0.7, z - 0.1)), NumpadSubtract: () => setZoom((z) => Math.max(0.7, z - 0.1)),
        Digit0: () => setZoom(1),
      } as Record<string, () => void>)[e.code];
    })();
    if (act) { e.preventDefault(); act(); }
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);

  if (a.phase === 'done') return null;
  if (a.phase === 'over') return (
    <main className="over" role="status">
      <h1>{a.module + 1 < test.modules.length ? 'This Module Is Over' : 'You Finished the Test'}</h1>
      <p>Your work has been saved.</p>
      <p>{a.module + 1 < test.modules.length ? "You'll move on automatically in a moment." : 'Getting your report ready.'}</p>
      <div className="spinner" aria-hidden="true" />
    </main>
  );
  if (a.phase === 'break') return (
    <main className="break">
      <div className="break-clock"><p>Remaining Break Time</p><strong role="timer">{clock(a.left)}</strong>
        <button className="primary" onClick={advance}>Resume Testing</button></div>
      <div className="break-text">
        <h1>Practice Test Break</h1>
        <p>You can resume as soon as you're ready. The next module starts by itself when the break ends.</p>
        <h2>Take a break</h2>
        <ul>
          <li>On test day you can leave the room during this break, but not with your phone, notes or calculator.</li>
          <li>Leave your device open, and keep the app running.</li>
          <li>Keep food and drink away from your device.</li>
        </ul>
      </div>
    </main>
  );

  const at = placeOf(test.modules, a.module);
  const title = `Section ${at.section}, Module ${at.module}: ${SECTION_NAME[mod.section]}`;
  const grid = (
    <>
      <ul className="legend">
        <li><Pin /> Current</li><li><i className="box" /> Unanswered</li><li className="red"><Bookmark on size={14} /> For Review</li>
      </ul>
      <ol className="numbers">
        {mod.questions.map((x, i) => {
          const r = a.responses[x.id];
          return (
            <li key={x.id}>
              <button className={r?.answer ? 'answered' : ''} onClick={() => turn(i)} aria-current={i === a.question || undefined}
                aria-label={`Question ${i + 1}, ${r?.answer ? 'answered' : 'unanswered'}${r?.marked ? ', for review' : ''}`}>
                {i === a.question && <span className="here"><Pin /></span>}{i + 1}
                {r?.marked && <span className="flag"><Bookmark on size={14} /></span>}
              </button>
            </li>
          );
        })}
      </ol>
    </>
  );

  return (
    <div className="test">
      <header className="test-head">
        <div className="test-title">
          <h1>{title}</h1>
          <button className="text" aria-expanded={open === 'directions'} onClick={() => toggle('directions')}>Directions <Chevron up={open === 'directions'} /></button>
        </div>
        <div className={`timer${fiveLeft ? ' low' : ''}`}>
          {hideTime ? <span className="timer-hidden" role="img" aria-label="Timer hidden">⏱</span> : <strong role="timer">{clock(a.left)}</strong>}
          <button className="pill small" disabled={fiveLeft} onClick={() => setHideTime(!hideTime)}>{hideTime ? 'Show' : 'Hide'}</button>
        </div>
        <nav className="tools" aria-label="Tools">
          {math && <>
            <button aria-pressed={calc} onClick={() => setCalc(!calc)}><Calc />Calculator</button>
            <button aria-pressed={sheet} onClick={() => setSheet(!sheet)}><Formula />Reference</button>
          </>}
          <button aria-pressed={marking} onClick={() => setMarking(!marking)}><Pen />Highlights &amp; Notes</button>
          <button aria-expanded={open === 'more'} onClick={() => toggle('more')}><Dots />More</button>
        </nav>
      </header>
      <div className="stripes" />
      <p className="practice-strip">{saveFailed ? 'Your progress is not being saved. Free up disk space or leave private browsing.' : 'This is a practice test'}</p>

      {open === 'directions' && (
        <div className="drop directions" role="dialog" aria-label="Directions">
          {math ? <>
            <p>The questions in this section address a number of important math skills. Use of a calculator is permitted for all questions. A reference sheet, calculator, and these directions can be accessed throughout the test.</p>
            <p>Unless otherwise indicated:</p>
            <ul><li>All variables and expressions represent real numbers.</li><li>Figures provided are drawn to scale.</li><li>All figures lie in a plane.</li>
              <li>The domain of a given function <var>f</var> is the set of all real numbers <var>x</var> for which <var>f</var>(<var>x</var>) is a real number.</li></ul>
            <p>For <b>multiple-choice questions</b>, solve each problem and choose the correct answer from the choices provided. Each multiple-choice question has a single correct answer.</p>
            <p>For <b>student-produced response questions</b>, solve each problem and type your answer in the box. The rules are shown beside each of these questions.</p>
          </> : <>
            <p>The questions in this section address a number of important reading and writing skills. Each question includes one or more passages, which may include a table or graph. Read each passage and question carefully, and then choose the best answer to the question based on the passage(s).</p>
            <p>All questions in this section are multiple-choice with four answer choices. Each question has a single best answer.</p>
          </>}
          <button className="primary" autoFocus onClick={() => setOpen(null)}>Close</button>
        </div>
      )}
      {open === 'more' && (
        <div className="drop more" role="menu">
          <button role="menuitem" onClick={() => setOpen('help')}>Help and shortcuts</button>
          <button role="menuitem" onClick={() => { setReader(!reader); setOpen(null); }}>{reader ? 'Close line reader' : 'Line reader'}</button>
          <div className="zoom-row"><span>Zoom</span>
            <button className="pill small" aria-label="Zoom out" onClick={() => setZoom(Math.max(0.7, zoom - 0.1))}>−</button>
            <output>{Math.round(zoom * 100)}%</output>
            <button className="pill small" aria-label="Zoom in" onClick={() => setZoom(Math.min(2, zoom + 0.1))}>+</button>
          </div>
          <button role="menuitem" onClick={() => setOpen('pause')}>Unscheduled break</button>
          <button role="menuitem" onClick={() => putAttempt(a).then(() => go(''))}>Save and exit</button>
          <button role="menuitem" className="danger" onClick={() => { if (confirm('Delete this attempt? Your answers will be lost.')) deleteAttempt(a.id).then(() => go('')); }}>Discard this attempt</button>
        </div>
      )}
      {(open === 'more' || open === 'menu') && <div className="scrim" onPointerDown={() => setOpen(null)} />}
      {warned === 'showing' && (
        <div className="five" role="alert"><span>5 minutes remaining in this module.</span>
          <button className="icon" aria-label="Close message" onClick={() => setWarned('closed')}><Close /></button></div>
      )}

      <main className="test-body">
        {reviewing || !q ? (
          <div className="check-work">
            <h2>Check Your Work</h2>
            <p>On test day, you won't be able to move on to the next module until time expires.</p>
            <p>{mayFinish ? "In this practice test, you can select Next when you're ready to move on." : 'You chose test-day timing, so the next module starts when the clock reaches zero.'}</p>
            <div className="card"><h3>{title} Questions</h3>{grid}</div>
          </div>
        ) : (
          <QuestionView key={q.id} test={test} q={q} number={a.question + 1} response={response} onChange={answer}
            crossing={crossing} onCrossing={setCrossing} marking={marking} zoom={zoom} />
        )}
      </main>

      <div className="stripes" />
      <footer className="test-foot">
        <span className="who">{test.name}</span>
        {!reviewing && (
          <button className="jump" aria-expanded={open === 'menu'} onClick={() => toggle('menu')}>
            Question {a.question + 1} of {mod.questions.length} <Chevron up={open !== 'menu'} /></button>
        )}
        <span className="turn">
          {a.question > 0 && <button className="primary" onClick={() => turn(a.question - 1)}>Back</button>}
          <button className="primary" disabled={reviewing && !mayFinish} onClick={next}>Next</button>
        </span>
      </footer>
      {open === 'menu' && !reviewing && (
        <div className="drop jump-menu" role="dialog" aria-label="Question menu">
          <div className="drop-head"><h3>{title} Questions</h3><button className="icon" aria-label="Close" onClick={() => setOpen(null)}><Close /></button></div>
          {grid}
          <button className="pill" onClick={() => turn(mod.questions.length)}>Go to Review Page</button>
        </div>
      )}

      {math && <><Calculator open={calc} onClose={() => setCalc(false)} /><Reference open={sheet} onClose={() => setSheet(false)} /></>}
      {reader && <LineReader onClose={() => setReader(false)} />}
      {open === 'help' && (
        <div className="modal" role="dialog" aria-modal="true" aria-label="Help and shortcuts">
          <div className="card">
            <div className="drop-head"><h2>Keyboard shortcuts</h2><button className="icon" autoFocus aria-label="Close" onClick={() => setOpen(null)}><Close /></button></div>
            <dl className="shortcuts">{SHORTCUTS.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            <p>To highlight, turn on Highlights &amp; Notes, then drag across the text. Select a highlight again to change it or add a note.</p>
          </div>
        </div>
      )}
      {open === 'pause' && (
        <div className="modal solid" role="dialog" aria-modal="true" aria-label="Unscheduled break">
          <div><h2>Unscheduled Break</h2><p>The clock is still running, as it would on test day.</p>
            <strong className="big-clock" role="timer">{clock(a.left)}</strong>
            <button className="primary" autoFocus onClick={() => setOpen(null)}>Resume Testing</button></div>
        </div>
      )}
    </div>
  );
}
