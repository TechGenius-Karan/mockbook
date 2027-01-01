import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { problem } from '../answers.ts';
import { deleteAttempt, deleteTest, listAttempts, listTests, putTest } from '../db.ts';
import { results } from '../results.ts';
import { dismiss, upload, useUploads } from '../uploads.ts';
import { SECTION_NAME, type Attempt, type Test } from '../types.ts';
import { clock } from './TestPage.tsx';

export const day = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

export function Home() {
  const [tests, setTests] = useState<Test[] | null>(null);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [error, setError] = useState(false);
  const [over, setOver] = useState(false);
  const uploads = useUploads();
  const picker = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLElement>(null);
  const finished = uploads.filter((u) => u.status === 'done').length;

  const load = useCallback(() => Promise.all([listTests(), listAttempts()]).then(([t, a]) => {
    setTests(t.sort((x, y) => y.createdAt - x.createdAt));
    setAttempts(a.sort((x, y) => y.startedAt - x.startedAt));
  }).catch(() => setError(true)), []);
  useEffect(() => { load(); }, [load, finished]);

  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files); };
  const byId = new Map(tests?.map((t) => [t.id, t]));
  const active = attempts.filter((a) => a.phase !== 'done');
  const done = attempts.filter((a) => a.phase === 'done');

  return (
    <main className={`page home${over ? ' dropping' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setOver(false); }} onDrop={drop}>
      <h1>Practice tests</h1>
      <p className="lead">Upload a practice test PDF and take it on screen, timed like the real thing.</p>
      <div className="actions">
        <button className="primary big" onClick={() => picker.current?.click()}>Upload test PDF</button>
        <button className="pill big" disabled={!tests?.length} onClick={() => {
          if (tests!.length === 1) location.hash = `#/take/${tests![0].id}`;
          else { list.current?.scrollIntoView({ behavior: 'smooth' }); list.current?.querySelector<HTMLElement>('a.primary')?.focus({ preventScroll: true }); }
        }}>Take a test</button>
        <input ref={picker} type="file" accept="application/pdf,.pdf" multiple hidden
          onChange={(e) => { if (e.target.files) upload([...e.target.files]); e.target.value = ''; }} />
      </div>
      {error && <p className="warn" role="alert">Saved tests could not be opened. Private browsing windows often block storage; try a normal window.</p>}

      {uploads.length > 0 && (
        <ul className="uploads" aria-label="Uploads">
          {uploads.map((u) => (
            <li key={u.id}>
              <div><strong>{u.file}</strong>
                <span role="status">
                  {u.status === 'waiting' && 'Waiting'}
                  {u.status === 'scanning' && (u.progress ? `${u.progress.label}${u.progress.done && u.progress.done < u.progress.total ? `: ${u.progress.done} of ${u.progress.total}` : ''}` : 'Starting')}
                  {u.status === 'done' && 'Ready'}
                  {u.status === 'failed' && u.error}
                </span>
              </div>
              {u.status === 'scanning' && <progress max={u.progress?.total || 1} value={u.progress?.done ?? 0} aria-label={`Scanning ${u.file}`} />}
              {u.status === 'done' && <a className="pill small" href={`#/check/${u.testId}`}>Check the scan</a>}
              {(u.status === 'done' || u.status === 'failed') && <button className="text" onClick={() => dismiss(u.id)}>Dismiss</button>}
            </li>
          ))}
        </ul>
      )}

      {active.length > 0 && (
        <section><h2>In progress</h2>
          <ul className="rows">{active.map((a) => {
            const t = byId.get(a.testId), m = t?.modules[a.module];
            return (
              <li key={a.id}>
                <div><strong>{a.testName}</strong>
                  <span>{m && a.phase === 'module' ? `${SECTION_NAME[m.section]}, question ${Math.min(a.question + 1, m.questions.length)}, ${clock(a.left)} left` : 'Between modules'}</span></div>
                <a className="primary" href={`#/test/${a.id}`}>Resume</a>
                <button className="text danger" onClick={() => { if (confirm('Discard this attempt? Your answers will be lost.')) deleteAttempt(a.id).then(load); }}>Discard</button>
              </li>
            );
          })}</ul>
        </section>
      )}

      <section ref={list}><h2>Your tests</h2>
        {tests?.length === 0 && <p className="empty">No tests yet. Upload a PDF, or drop one anywhere on this page. It stays in this browser and is never sent anywhere.</p>}
        <ul className="rows">{tests?.map((t) => {
          const qs = t.modules.flatMap((m) => m.questions), todo = qs.filter(problem).length;
          return (
            <li key={t.id}>
              <div>
                <input className="name" aria-label="Test name" defaultValue={t.name} key={t.name} maxLength={80}
                  onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                  onBlur={(e) => { const name = e.target.value.trim(); if (name && name !== t.name) putTest({ ...t, name }).then(load); else e.target.value = t.name; }} />
                <span>{count(qs.length, 'question')}, {count(t.modules.length, 'module')}. Added {day(t.createdAt)}.
                  {todo > 0 && <> <a href={`#/check/${t.id}`}>{count(todo, 'answer')} to check</a></>}</span>
              </div>
              <a className="primary" href={`#/take/${t.id}`}>Take test</a>
              <a className="text" href={`#/check/${t.id}`}>Edit</a>
              <button className="text danger" onClick={() => { if (confirm(`Delete "${t.name}"? Its reports will be deleted too.`)) deleteTest(t.id).then(load); }}>Delete</button>
            </li>
          );
        })}</ul>
      </section>

      {done.length > 0 && (
        <section><h2>Your reports</h2>
          <ul className="rows">{done.map((a) => {
            const t = byId.get(a.testId);
            if (!t) return null;
            const r = results(t, a);
            return (
              <li key={a.id}>
                <div><strong>{a.testName}</strong><span>{day(a.finishedAt ?? a.startedAt)}. {r.correct} of {r.rows.length} correct.</span></div>
                {r.total && <span className="score" title="Estimated score">{r.total.score}</span>}
                <a className="pill" href={`#/report/${a.id}`}>View report</a>
                <button className="text danger" onClick={() => { if (confirm('Delete this report?')) deleteAttempt(a.id).then(load); }}>Delete</button>
              </li>
            );
          })}</ul>
        </section>
      )}
    </main>
  );
}
