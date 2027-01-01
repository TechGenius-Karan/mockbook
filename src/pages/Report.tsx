import { useEffect, useState } from 'react';
import { keyValues, problem } from '../answers.ts';
import { getAttempt, getTest } from '../db.ts';
import { moduleTitle } from '../keys.ts';
import { results, type Row } from '../results.ts';
import type { Estimate } from '../score.ts';
import { DOMAINS, domainsOf, emptyResponse, SECTION_NAME, type Attempt, type Section, type Test } from '../types.ts';
import { Close, Download } from '../ui/icons.tsx';
import { QuestionView } from '../ui/QuestionView.tsx';
import { CALCULATOR, day } from './Home.tsx';

type Tab = 'all' | Section;
type Sort = { by: 'question' | 'answer' | 'domain'; down: boolean };
const SEGMENTS = 7;

export function Report({ id }: { id: string }) {
  const [data, setData] = useState<{ test: Test; attempt: Attempt } | null | undefined>(null);
  useEffect(() => {
    (async () => {
      const attempt = await getAttempt(id);
      const test = attempt && (await getTest(attempt.testId));
      setData(test && { test, attempt });
    })();
  }, [id]);
  if (data === null) return null;
  if (!data) return <main className="page"><h1>Report not found</h1><p><a href="#/">Back to your tests</a></p></main>;
  return <Details {...data} />;
}

const Score = ({ name, e, range }: { name: string; e: Estimate | null; range: string }) => e && (
  <div className="score-card"><h2>{name}</h2><strong>{e.score}</strong><span>{range}</span><p>Likely range {e.low} to {e.high}</p></div>
);

function Details({ test, attempt }: { test: Test; attempt: Attempt }) {
  const r = results(test, attempt);
  const sections = (['rw', 'math'] as const).filter((s) => r.rows.some((x) => x.section === s));
  const [picked, setTab] = useState<Tab>('all');
  const [show, setShow] = useState(true);
  const [size, setSize] = useState<number>(10);
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<Sort>({ by: 'question', down: false });
  const [review, setReview] = useState<Row | null>(null);
  const [printing, setPrinting] = useState(false);

  // The download always covers the whole test, whatever is showing on screen.
  const tab = printing ? 'all' : picked;
  useEffect(() => {
    const on = () => setPrinting(true), off = () => setPrinting(false);
    addEventListener('beforeprint', on);
    addEventListener('afterprint', off);
    return () => { removeEventListener('beforeprint', on); removeEventListener('afterprint', off); };
  }, []);

  const rows = r.rows.filter((x) => tab === 'all' || x.section === tab);
  const rank = (x: Row) => (x.correct ? 2 : x.response?.answer ? 0 : 1);
  const sorted = [...rows].sort((a, b) => {
    const d = sort.by === 'question' ? a.index - b.index : sort.by === 'answer' ? rank(a) - rank(b) : DOMAINS[a.q.domain].name.localeCompare(DOMAINS[b.q.domain].name);
    return (sort.down ? -d : d) || a.index - b.index;
  });
  const pages = Math.max(1, Math.ceil(sorted.length / size));
  const shown = printing ? sorted : sorted.slice(page * size, (page + 1) * size);
  const right = rows.filter((x) => x.correct).length;
  const omitted = rows.filter((x) => !x.response?.answer).length;
  const unchecked = r.rows.filter((x) => problem(x.q)).length;
  const sortBy = (by: Sort['by']) => { setSort((s) => ({ by, down: s.by === by ? !s.down : false })); setPage(0); };
  const head = (by: Sort['by'], label: string) => (
    <th aria-sort={sort.by === by ? (sort.down ? 'descending' : 'ascending') : 'none'}>
      <button onClick={() => sortBy(by)}>{label}<i aria-hidden="true">{sort.by === by ? (sort.down ? '▾' : '▴') : '◇'}</i></button></th>
  );

  return (
    <main className="report">
      <div className="report-top"><div className="page wide">
        <p className="no-print"><a href="#/">Your tests</a></p>
        <h1>Score Details</h1>
        <p>{attempt.testName} - {day(attempt.finishedAt ?? attempt.startedAt)}</p>
        <div className="actions no-print">
          <button className="pill" onClick={() => setReview(r.rows[0])}>Review all questions</button>
          <button className="pill" onClick={() => { setPrinting(true); setTimeout(() => window.print(), 50); }}><Download /> Download report</button>
          <a className="pill" href={`#/take/${test.id}`}>Take it again</a>
        </div>
      </div></div>

      <div className="page wide">
        <div className="scores">
          <Score name="Total score" e={r.total} range="400 to 1600" />
          <Score name="Reading and Writing" e={r.rw} range="200 to 800" />
          <Score name="Math" e={r.math} range="200 to 800" />
        </div>
        <p className="fine">These scores are estimates. They come from College Board's published table for paper practice tests, and the real test is adaptive, so an official score could differ.</p>
        <div className="raw"><h2>Correct answers per module</h2>
          <ul>{test.modules.map((m, i) => {
            const mine = r.rows.filter((x) => m.questions.includes(x.q));
            return <li key={i}><span>{moduleTitle(test.modules, i)}</span><b>{mine.filter((x) => x.correct).length}</b> of {mine.length}</li>;
          })}</ul>
          <p className="no-print">For a second estimate, enter these in <a href={CALCULATOR} target="_blank" rel="noreferrer">OnePrep's score calculator</a>.</p></div>
        {unchecked > 0 && <p className="warn">{unchecked} {unchecked === 1 ? 'answer in the key has' : 'answers in the key have'} not been checked. <a href={`#/check/${test.id}`}>Check them</a> and this report updates.</p>}

        <div className="tabs" role="tablist" aria-label="Section">
          {(['all', ...sections] as Tab[]).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => { setTab(t); setPage(0); }}>{t === 'all' ? 'All Questions' : SECTION_NAME[t]}</button>
          ))}
        </div>

        <h2 className="h1">Knowledge and Skills</h2>
        <p>View your performance across the {tab === 'all' ? sections.length * 4 : `4 ${SECTION_NAME[tab]}`} content domains measured on the SAT.</p>
        {sections.filter((s) => tab === 'all' || tab === s).map((s) => (
          <section key={s}><h3 className="h2">{SECTION_NAME[s]}</h3>
            <div className="domains">{domainsOf(s).map((d) => {
              const mine = r.rows.filter((x) => x.q.domain === d), ok = mine.filter((x) => x.correct).length;
              const filled = mine.length ? (ok / mine.length) * SEGMENTS : 0;
              return (
                <div key={d}><h4>{DOMAINS[d].name}</h4><p>({DOMAINS[d].share})</p>
                  <div className="bar" role="img" aria-label={`${ok} of ${mine.length} correct`}>
                    {Array.from({ length: SEGMENTS }, (_, i) => <i key={i}><b style={{ width: `${Math.min(1, Math.max(0, filled - i)) * 100}%` }} /></i>)}</div>
                  <p className="tally">{mine.length ? <><b>{ok}</b> correct, <b>{mine.length - ok}</b> incorrect, out of {mine.length}</> : 'No questions in this test'}</p>
                </div>
              );
            })}</div></section>
        ))}

        <h2 className="h1">Questions Overview</h2>
        <p>Review your results for each question from this practice test.</p>
        <div className="totals">
          <div><strong>{rows.length}</strong><span>Total Questions</span></div>
          <div><strong>{right}</strong><span>Correct Answers</span></div>
          <div><strong>{rows.length - right}</strong><span>Incorrect Answers</span>{omitted > 0 && <small>{omitted} left blank</small>}</div>
        </div>

        <div className="table-bar no-print">
          <label className="switch"><input type="checkbox" role="switch" checked={show} onChange={(e) => setShow(e.target.checked)} /><i />Show Correct Answers</label>
          <span>View: {[10, 30, Infinity].map((n, i) => <span key={n}>{i > 0 && ' | '}
            {size === n ? <b>{n === Infinity ? 'All' : n}</b> : <button className="link" onClick={() => { setSize(n); setPage(0); }}>{n === Infinity ? 'All' : n}</button>}</span>)}</span>
        </div>
        <div className="table-scroll"><table className="questions">
          <thead><tr>{head('question', 'Question')}<th>Section</th><th>Correct Answer</th>{head('answer', 'Your Answer')}<th className="no-print">Actions</th>{head('domain', 'Domain')}</tr></thead>
          <tbody>{shown.map((x) => (
            <tr key={x.q.id}>
              <td>{x.number}</td><td>{SECTION_NAME[x.section]}, Module {x.module}</td>
              <td>{show ? keyValues(x.q.answer).join(', ').toUpperCase() || 'Unknown' : <span aria-label="Hidden">•••</span>}</td>
              <td className={x.correct ? 'good' : 'bad'}>{x.response?.answer ? `${x.response.answer.toUpperCase()}; ${x.correct ? 'Correct' : 'Incorrect'}` : 'Omitted'}</td>
              <td className="no-print"><button className="link" aria-label={`Review ${SECTION_NAME[x.section]} module ${x.module} question ${x.number}`} onClick={() => setReview(x)}>Review</button></td>
              <td>{DOMAINS[x.q.domain].name}</td>
            </tr>
          ))}</tbody>
        </table></div>
        {pages > 1 && !printing && (
          <div className="pager no-print"><button className="pill small" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
            <span>Page {page + 1} of {pages}</span>
            <button className="pill small" disabled={page === pages - 1} onClick={() => setPage(page + 1)}>Next</button></div>
        )}
      </div>
      {review && <Review test={test} rows={r.rows} row={review} onMove={setReview} />}
    </main>
  );
}

function Review({ test, rows, row, onMove }: { test: Test; rows: Row[]; row: Row; onMove: (r: Row | null) => void }) {
  const at = row.index;
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onMove(null);
      if (e.key === 'ArrowRight' && rows[at + 1]) onMove(rows[at + 1]);
      if (e.key === 'ArrowLeft' && rows[at - 1]) onMove(rows[at - 1]);
    };
    addEventListener('keydown', on);
    document.body.style.overflow = 'hidden';
    return () => { removeEventListener('keydown', on); document.body.style.overflow = ''; };
  }, [at, rows, onMove]);
  return (
    <div className="review" role="dialog" aria-modal="true" aria-label="Question review">
      <header><h2>{SECTION_NAME[row.section]}, Module {row.module}: Question {row.number}</h2>
        <span className={row.correct ? 'good' : 'bad'}>{row.correct ? 'Correct' : row.response?.answer ? 'Incorrect' : 'Omitted'}</span>
        <span className="muted">{DOMAINS[row.q.domain].name}</span>
        <button className="icon" autoFocus aria-label="Close review" onClick={() => onMove(null)}><Close /></button></header>
      <QuestionView key={row.q.id} test={test} q={row.q} number={row.number} response={row.response ?? emptyResponse}
        reveal={keyValues(row.q.answer).join(', ') || 'unknown'} compact={row.q.type === 'spr'} />
      <footer><button className="pill" disabled={at === 0} onClick={() => onMove(rows[at - 1])}>Previous</button>
        <a href={`#/check/${test.id}`}>Is the key wrong? Fix it</a>
        <button className="pill" disabled={at === rows.length - 1} onClick={() => onMove(rows[at + 1])}>Next</button></footer>
    </div>
  );
}
