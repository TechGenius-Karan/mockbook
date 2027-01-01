import { useEffect, useState } from 'react';
import { problem } from '../answers.ts';
import { getTest, putAttempt } from '../db.ts';
import { go } from '../route.ts';
import { SECTION_NAME, type Test } from '../types.ts';

export function Take({ id }: { id: string }) {
  const [test, setTest] = useState<Test | null | undefined>(null);
  const [strict, setStrict] = useState(false);
  useEffect(() => { getTest(id).then(setTest); }, [id]);
  if (test === null) return null;
  if (!test) return <main className="page"><h1>Test not found</h1><p><a href="#/">Back to your tests</a></p></main>;

  const todo = test.modules.flatMap((m) => m.questions).filter(problem).length;
  const begin = async () => {
    const attempt = crypto.randomUUID();
    await putAttempt({
      id: attempt, testId: test.id, testName: test.name, startedAt: Date.now(), finishedAt: null, strict,
      phase: 'module', module: 0, question: 0, left: test.modules[0].minutes * 60, responses: {},
    });
    document.documentElement.requestFullscreen?.().catch(() => {});
    go(`test/${attempt}`);
  };
  return (
    <main className="page narrow">
      <p><a href="#/">Your tests</a></p>
      <h1>{test.name}</h1>
      <table className="plan">
        <thead><tr><th>Module</th><th>Questions</th><th>Time</th></tr></thead>
        <tbody>{test.modules.map((m, i) => (
          <tr key={i}><td>{SECTION_NAME[m.section]}, Module {test.modules.slice(0, i + 1).filter((x) => x.section === m.section).length}</td>
            <td>{m.questions.length}</td><td>{m.minutes} minutes</td></tr>
        ))}</tbody>
      </table>
      <p>There is a 10-minute break between sections. Once a module ends, you can't go back to it. Your progress is saved if you close the page.</p>
      <fieldset className="choice">
        <legend>Timing</legend>
        <label><input type="radio" name="timing" checked={!strict} onChange={() => setStrict(false)} />
          <span><b>Practice</b>Move on early if you finish a module before time is up.</span></label>
        <label><input type="radio" name="timing" checked={strict} onChange={() => setStrict(true)} />
          <span><b>Test day</b>Each module lasts its full time, as on the real test.</span></label>
      </fieldset>
      {todo > 0 && <p className="warn">{todo} {todo === 1 ? 'answer has' : 'answers have'} not been checked, so your score may be off. You can <a href={`#/check/${test.id}`}>check them now</a> (this shows the answers) or after the test.</p>}
      <button className="primary big" onClick={begin}>Start test</button>
    </main>
  );
}
