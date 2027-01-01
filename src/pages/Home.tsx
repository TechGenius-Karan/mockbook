import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { problem } from '../answers.ts';
import { deleteAttempt, deleteTest, listAttempts, listTests, putTest } from '../db.ts';
import { results } from '../results.ts';
import { dismiss, upload, useUploads } from '../uploads.ts';
import { DOMAINS, SECTION_NAME, type Attempt, type Domain, type Test } from '../types.ts';
import { Bubbles } from '../ui/Bubbles.tsx';
import { Flag } from '../ui/icons.tsx';
import { Trend } from '../ui/Trend.tsx';
import { clock } from './TestPage.tsx';

export const day = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
const shortDay = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
/** Takes correct answers per module, which the report lists. */
export const CALCULATOR = 'https://www.oneprep.com/sat-score-calculator';

export function Home() {
  const [tests, setTests] = useState<Test[] | null>(null);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [error, setError] = useState(false);
  const [over, setOver] = useState(false);
  const uploads = useUploads();
  const picker = useRef<HTMLInputElement>(null);
  const shelf = useRef<HTMLElement>(null);
  const finished = uploads.filter((u) => u.status === 'done').length;

  const load = useCallback(() => Promise.all([listTests(), listAttempts()]).then(([t, a]) => {
    setTests(t.sort((x, y) => y.createdAt - x.createdAt));
    setAttempts(a.sort((x, y) => (y.finishedAt ?? y.startedAt) - (x.finishedAt ?? x.startedAt)));
  }).catch(() => setError(true)), []);
  useEffect(() => { load(); }, [load, finished]);

  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files); };
  const byId = new Map(tests?.map((t) => [t.id, t]));
  const active = attempts.filter((a) => a.phase !== 'done' && byId.has(a.testId));
  const past = attempts.flatMap((a) => {
    const t = byId.get(a.testId);
    return a.phase === 'done' && t ? [{ a, r: results(t, a), when: a.finishedAt ?? a.startedAt }] : [];
  });
  const scored = past.filter((p) => p.r.total);
  const latest = scored[0]?.r.total?.score;
  const best = (id: string) => Math.max(0, ...scored.filter((p) => p.a.testId === id).map((p) => p.r.total!.score));

  // Weakest categories across every finished test.
  const tally = new Map<Domain, { ok: number; all: number }>();
  for (const { r } of past) for (const x of r.rows) {
    const d = tally.get(x.q.domain) ?? { ok: 0, all: 0 };
    tally.set(x.q.domain, { ok: d.ok + (x.correct ? 1 : 0), all: d.all + 1 });
  }
  const weakest = [...tally].filter(([, d]) => d.all >= 3).sort((a, b) => a[1].ok / a[1].all - b[1].ok / b[1].all).slice(0, 3);

  return (
    <main className={`home${over ? ' dropping' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }} onDrop={drop}>
      <section className="hero">
        <div>
          <h1>{latest ? 'Ready for another round?' : 'Turn any practice PDF into test day.'}</h1>
          <p>{latest ? 'Pick up a test you have, or upload a new one.' : 'Upload a test and take it on screen, with the same timing and tools as the real thing.'}</p>
          <div className="actions">
            <button className="pencil big" onClick={() => picker.current?.click()}>Upload test PDF</button>
            <button className="ghost big" disabled={!tests?.length} onClick={() => {
              if (tests!.length === 1) location.hash = `#/take/${tests![0].id}`;
              else { shelf.current?.scrollIntoView({ behavior: 'smooth' }); shelf.current?.querySelector<HTMLElement>('a.primary')?.focus({ preventScroll: true }); }
            }}>Take a test</button>
            <input ref={picker} type="file" accept="application/pdf,.pdf" multiple hidden
              onChange={(e) => { if (e.target.files) upload([...e.target.files]); e.target.value = ''; }} />
          </div>
        </div>
        <figure><Bubbles value={latest ?? 1600} label={latest ? 'Latest estimated score' : 'The goal'} />
          <figcaption>{latest ? 'Your latest estimated score' : 'The goal'}</figcaption></figure>
      </section>
      {error && <p className="warn" role="alert">Saved tests could not be opened. Private browsing windows often block storage; try a normal window.</p>}

      {uploads.length > 0 && (
        <ul className="uploads" aria-label="Uploads">
          {uploads.map((u) => (
            <li key={u.id}>
              <div><strong>{u.file}</strong>
                <span role="status">
                  {u.status === 'waiting' && 'Waiting'}
                  {u.status === 'scanning' && (u.progress ? `${u.progress.label}${u.progress.done && u.progress.done < u.progress.total ? `: ${u.progress.done} of ${u.progress.total}` : ''}` : 'Starting')}
                  {u.status === 'done' && 'Ready to take. To be sure of the answers, check them with a second key.'}
                  {u.status === 'failed' && u.error}
                </span>
              </div>
              {u.status === 'scanning' && <progress max={u.progress?.total || 1} value={u.progress?.done ?? 0} aria-label={`Scanning ${u.file}`} />}
              {u.status === 'done' && <a className="pill small" href={`#/check/${u.testId}/key`}>Add a second key</a>}
              {(u.status === 'done' || u.status === 'failed') && <button className="text" onClick={() => dismiss(u.id)}>Dismiss</button>}
            </li>
          ))}
        </ul>
      )}

      {active.map((a) => {
        const m = byId.get(a.testId)!.modules[a.module];
        return (
          <section className="resume" key={a.id} aria-label={`In progress: ${a.testName}`}>
            <div><h2>{a.testName}</h2>
              <p>{m && a.phase === 'module' ? `You stopped at ${SECTION_NAME[m.section]}, question ${Math.min(a.question + 1, m.questions.length)}, with ${clock(a.left)} left.` : 'You stopped between modules.'}</p></div>
            <a className="primary" href={`#/test/${a.id}`}>Resume</a>
            <button className="text danger" onClick={() => { if (confirm('Discard this attempt? Your answers will be lost.')) deleteAttempt(a.id).then(load); }}>Discard</button>
          </section>
        );
      })}

      {past.length > 0 && (
        <div className={`insight${scored.length > 1 ? '' : ' solo'}`}>
          {scored.length > 1 && <section><h2>Score history</h2>
            <Trend points={[...scored].reverse().map((p) => ({ id: p.a.id, name: p.a.testName, date: shortDay(p.when), score: p.r.total!.score }))} /></section>}
          <section><h2>Work on these</h2>
            <p className="muted">Your lowest categories across {count(past.length, 'test')}.</p>
            <ul className="weak">{weakest.map(([d, { ok, all }]) => (
              <li key={d}><span>{DOMAINS[d].name}</span><b>{Math.round((ok / all) * 100)}%</b>
                <i role="img" aria-label={`${ok} of ${all} correct`}><u style={{ width: `${(ok / all) * 100}%` }} /></i></li>
            ))}</ul>
          </section>
        </div>
      )}

      <section ref={shelf} id="tests"><h2>Your tests</h2>
        {tests?.length === 0 && <p className="empty drop-hint">No tests yet. Drop a PDF anywhere on this page to start. It stays in this browser and is never sent anywhere.</p>}
        <ul className="shelf">{tests?.map((t) => {
          const qs = t.modules.flatMap((m) => m.questions), todo = qs.filter(problem).length, top = best(t.id);
          return (
            <li key={t.id}>
              <div className="strip" aria-hidden="true">{t.modules.map((m, i) => <i key={i} className={m.section} style={{ flexGrow: m.questions.length }} />)}</div>
              <input className="name" aria-label="Test name" title="Rename this test" defaultValue={t.name} key={t.name} maxLength={80}
                onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                onBlur={(e) => { const name = e.target.value.trim(); if (name && name !== t.name) putTest({ ...t, name }).then(load); else e.target.value = t.name; }} />
              <p className="muted">{count(qs.length, 'question')} in {count(t.modules.length, 'module')}{top > 0 && <>. Best score <b>{top}</b></>}</p>
              <p className="key-state">{todo > 0 ? <a href={`#/check/${t.id}`}><Flag /> {count(todo, 'answer')} to check</a> : 'All answers checked'}</p>
              <div className="actions"><a className="primary" href={`#/take/${t.id}`}>Take test</a>
                <a className="pill" href={`#/check/${t.id}/key`}>Answer key</a>
                <button className="text danger" aria-label={`Delete ${t.name}`} onClick={() => { if (confirm(`Delete "${t.name}"? Its reports will be deleted too.`)) deleteTest(t.id).then(load); }}>Delete</button></div>
            </li>
          );
        })}</ul>
      </section>

      <section id="past"><h2>Past tests</h2>
        {past.length === 0 ? <p className="empty">Tests you finish are kept here with their scores and full reports.</p> : (
          <div className="table-scroll"><table className="past">
            <thead><tr><th>Test</th><th>Finished</th><th>Total</th><th>Reading and Writing</th><th>Math</th><th>Correct</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>{past.map(({ a, r, when }) => (
              <tr key={a.id}><td><a href={`#/report/${a.id}`}>{a.testName}</a></td><td>{day(when)}</td><td><b>{r.total?.score ?? 'Partial'}</b></td>
                <td>{r.rw?.score ?? 'None'}</td><td>{r.math?.score ?? 'None'}</td><td>{r.correct} of {r.rows.length}</td>
                <td><button className="text danger" aria-label={`Delete report for ${a.testName}, ${day(when)}`} onClick={() => { if (confirm('Delete this report?')) deleteAttempt(a.id).then(load); }}>Delete</button></td></tr>
            ))}</tbody>
          </table></div>
        )}
      </section>

      <section className="calc-link"><div><h2>Score calculator</h2>
        <p>Every report estimates your score. For a second estimate, enter your correct answers per module in OnePrep's free calculator.</p></div>
        <a className="pill" href={CALCULATOR} target="_blank" rel="noreferrer">Open OnePrep calculator</a></section>
    </main>
  );
}
