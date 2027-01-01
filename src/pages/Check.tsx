import { useEffect, useState } from 'react';
import { problem, sameAnswer } from '../answers.ts';
import { getTest, putTest } from '../db.ts';
import { Flag } from '../ui/icons.tsx';
import { Pic } from '../ui/Pic.tsx';
import { LETTERS, QuestionView } from '../ui/QuestionView.tsx';
import { DOMAINS, domainsOf, emptyResponse, SECTION_NAME, type Domain, type Module, type Question, type Section, type Test } from '../types.ts';
import { guessDomain } from '../scan/classify.ts';
import { minutesFor } from '../pace.ts';
import { moduleTitle } from '../keys.ts';
import { KeyUpload } from '../ui/KeyUpload.tsx';

/** Before and after: the original page beside what was detected, with everything editable. */
export function Check({ id, adding }: { id: string; adding: boolean }) {
  const [test, setTest] = useState<Test | null | undefined>(null);
  const [at, setAt] = useState<[number, number]>([0, 0]);
  const [keyOpen, setKeyOpen] = useState(adding);
  const [news, setNews] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    getTest(id).then((t) => {
      setTest(t);
      if (!t) return;
      const m = t.modules.findIndex((x) => x.questions.some(problem));
      if (m >= 0) setAt([m, t.modules[m].questions.findIndex((q) => problem(q))]);
    });
  }, [id]);
  if (test === null) return null;
  if (!test) return <main className="page"><h1>Test not found</h1><p><a href="#/">Back to your tests</a></p></main>;

  const save = (modules: Module[], where = at) => {
    const next = { ...test, modules: modules.filter((m) => m.questions.length) };
    setTest(next);
    setAt([Math.min(where[0], next.modules.length - 1), where[1]]);
    putTest(next).then(() => setFailed(false), () => setFailed(true));
  };
  const mod = test.modules[at[0]];
  const qi = Math.min(at[1], mod.questions.length - 1);
  const q = mod.questions[qi];
  const withQuestion = (change: Partial<Question>) =>
    test.modules.map((m, i) => (i === at[0] ? { ...m, questions: m.questions.map((x, j) => (j === qi ? { ...x, ...change } : x)) } : m));
  const edit = (change: Partial<Question>) => save(withQuestion(change));

  const all = test.modules.flatMap((m, i) => m.questions.map((x, j) => ({ x, i, j })));
  const todo = all.filter((a) => problem(a.x));
  const here = all.findIndex((a) => a.i === at[0] && a.j === qi);
  const step = (d: number) => { const n = all[here + d]; if (n) setAt([n.i, n.j]); };
  const closeKey = () => {
    setKeyOpen(false);
    // Drop the "/key" so a refresh doesn't open the window again.
    history.replaceState(null, '', `#/check/${id}`);
  };
  const confirmNext = (answer = q.answer) => {
    const next = all.slice(here + 1).concat(all.slice(0, here)).find((a) => problem(a.x));
    save(withQuestion({ answer, sure: true }), next ? [next.i, next.j] : at);
  };

  const issue = problem(q);
  const canConfirm = issue !== null && problem({ ...q, sure: true }) === null;
  const size = test.pages[q.page];
  const keySize = q.keyAt && test.pages[q.keyAt.page];
  const moduleName = (i: number) => moduleTitle(test.modules, i);

  const setSection = (section: Section) => save(test.modules.map((m, i) => (i !== at[0] ? m : {
    section, minutes: minutesFor(section, m.questions.length),
    questions: m.questions.map((x) => ({ ...x, domain: guessDomain(section, x.words.map((w) => w.t).join(' ')) })),
  })));
  const splitHere = () => save(test.modules.flatMap((m, i) => (i !== at[0] ? [m] : [
    { ...m, minutes: minutesFor(m.section, qi), questions: m.questions.slice(0, qi) },
    { ...m, minutes: minutesFor(m.section, m.questions.length - qi), questions: m.questions.slice(qi) },
  ])), [at[0] + 1, 0]);
  const joinPrevious = () => {
    const before = test.modules[at[0] - 1], questions = [...before.questions, ...mod.questions];
    save(test.modules.flatMap((m, i) => (i === at[0] ? [] : i === at[0] - 1 ? [{ ...m, minutes: minutesFor(m.section, questions.length), questions }] : [m])),
      [at[0] - 1, before.questions.length + qi]);
  };
  return (
    <main className="page wide check">
      <p><a href="#/">Your tests</a></p>
      <div className="check-head">
        <div><h1>Check the scan: {test.name}</h1>
          <p>{todo.length ? `${todo.length} of ${all.length} answers need a look.` : `All ${all.length} answers are ready.`} This page shows the answers.</p></div>
        <div className="actions"><button className="pill" onClick={() => setKeyOpen(true)}>Check with a second key</button>
          <a className="primary" href={`#/take/${test.id}`}>Take test</a></div>
      </div>
      {news && <p className="good-news" role="status">{news}</p>}
      {failed && <p className="warn" role="alert">Your last change was not saved. Check that this browser has storage space left.</p>}

      <div className="check-grid">
        <nav aria-label="Questions">
          {test.modules.map((m, i) => (
            <section key={i}><h2>{moduleName(i)}</h2>
              <ol className="numbers small">{m.questions.map((x, j) => (
                <li key={x.id}><button className={problem(x) ? 'todo' : 'answered'} aria-current={i === at[0] && j === qi || undefined}
                  aria-label={`${moduleName(i)}, question ${j + 1}${problem(x) ? ', needs a look' : ''}`} onClick={() => setAt([i, j])}>{j + 1}</button></li>
              ))}</ol></section>
          ))}
        </nav>

        <div className="check-main">
          <div className="check-bar">
            <h2>{moduleName(at[0])}, question {qi + 1}</h2>
            <span><button className="pill small" disabled={here === 0} onClick={() => step(-1)}>Previous</button>
              <button className="pill small" disabled={here === all.length - 1} onClick={() => step(1)}>Next</button></span>
          </div>
          {issue && <p className="warn"><Flag /> {issue}</p>}

          <div className="answer-row">
            <div className="field"><span>Correct answer</span>
              {q.type === 'mc' ? (
                <span className="segmented" role="group" aria-label="Correct answer">{LETTERS.map((l) => (
                  <button key={l} aria-pressed={q.answer === l} onClick={() => edit({ answer: l, sure: true })}>{l.toUpperCase()}</button>))}</span>
              ) : (
                <input key={q.id + q.answer} aria-label="Correct answer" defaultValue={q.answer} placeholder="Example: 3/2, 1.5"
                  onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                  onBlur={(e) => { const v = e.target.value.trim(); if (v !== q.answer) edit({ answer: v, sure: true }); }} />
              )}
            </div>
            {q.keyAt && keySize && (
              <div className="field"><span>In the PDF's key</span>
                <Pic test={{ ...test, scale: 1.4 }} page={q.keyAt.page} alt={`Key entry for question ${qi + 1}`}
                  rect={{ x: Math.max(0, q.keyAt.rect.x - 6), y: Math.max(0, q.keyAt.rect.y - 5), w: Math.min(keySize.w - q.keyAt.rect.x + 6, q.keyAt.rect.w + 12), h: q.keyAt.rect.h + 10 }} /></div>
            )}
            {q.uploaded && (
              <div className="field"><span>In your uploaded key</span>
                <span className="other-key"><b>{q.type === 'mc' ? q.uploaded.toUpperCase() : q.uploaded}</b>
                  {!sameAnswer(q.type, q.answer, q.uploaded) && <button className="pill small" onClick={() => confirmNext(q.uploaded)}>Use this</button>}</span></div>
            )}
            {canConfirm && <button className="primary" onClick={() => confirmNext()}>{q.uploaded && !sameAnswer(q.type, q.answer, q.uploaded) ? `Keep ${q.type === 'mc' ? q.answer.toUpperCase() : q.answer}` : 'Looks right'}</button>}
            <label className="field"><span>Question type</span>
              <select value={q.type} onChange={(e) => edit({ type: e.target.value as Question['type'] })}>
                <option value="mc">Multiple choice</option><option value="spr">Typed answer</option></select></label>
            <label className="field"><span>Category</span>
              <select value={q.domain} onChange={(e) => edit({ domain: e.target.value as Domain })}>
                {domainsOf(mod.section).map((d) => <option key={d} value={d}>{DOMAINS[d].name}</option>)}</select></label>
          </div>

          <div className="compare">
            <section><h3>Original page</h3>
              <Pic test={{ ...test, scale: 1 }} page={q.page} rect={{ x: 0, y: 0, w: size.w, h: size.h }} alt={`Page ${q.page + 1} of the PDF`}
                outlines={q.whole ? [] : [q.passage, q.stem, ...(q.options ?? [])].filter((r) => r !== null)} /></section>
            <section><h3>In the test</h3>
              <QuestionView key={q.id} test={test} q={q} number={qi + 1} response={{ ...emptyResponse, answer: q.type === 'mc' ? q.answer : '' }} compact /></section>
          </div>

          <details><summary>More fixes</summary>
            <div className="fixes">
              <label><input type="checkbox" checked={q.whole} onChange={(e) => edit({ whole: e.target.checked })} /> Show the whole page for this question, if it was cut badly</label>
              <label className="field"><span>Section of this module</span>
                <select value={mod.section} onChange={(e) => setSection(e.target.value as Section)}>
                  <option value="rw">{SECTION_NAME.rw}</option><option value="math">{SECTION_NAME.math}</option></select></label>
              <label className="field"><span>Minutes for this module</span>
                <input key={at[0] + '-' + mod.minutes} type="number" min={1} max={180} defaultValue={mod.minutes}
                  onBlur={(e) => { const minutes = Math.round(+e.target.value); if (minutes >= 1 && minutes <= 180) save(test.modules.map((m, i) => (i === at[0] ? { ...m, minutes } : m))); else e.target.value = String(mod.minutes); }} /></label>
              {qi > 0 && <button className="pill small" onClick={splitHere}>Start a new module at this question</button>}
              {at[0] > 0 && <button className="pill small" onClick={joinPrevious}>Join with the previous module</button>}
              {all.length > 1 && <button className="pill small danger" onClick={() => {
                if (confirm('Remove this question from the test?')) save(test.modules.map((m, i) => (i === at[0] ? { ...m, questions: m.questions.filter((_, j) => j !== qi) } : m)));
              }}>Remove this question</button>}
            </div>
          </details>
        </div>
      </div>

      {keyOpen && (
        <KeyUpload modules={test.modules} file={test.file} current={at[0]} onClose={closeKey} onApply={(c) => {
          const m = c.modules.findIndex((x) => x.questions.some(problem));
          save(c.modules, m < 0 ? at : [m, c.modules[m].questions.findIndex((x) => problem(x))]);
          closeKey();
          const all = c.modules.flatMap((x) => x.questions), todo = all.filter(problem).length;
          setNews(`Key added. ${all.length - todo} of ${all.length} answers are ready${todo ? `, and ${todo} ${todo === 1 ? 'needs' : 'need'} your decision` : ''}.`);
        }} />
      )}
    </main>
  );
}
