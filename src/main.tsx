import '@fontsource-variable/besley';
import '@fontsource-variable/roboto';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Check } from './pages/Check.tsx';
import { CALCULATOR, Home } from './pages/Home.tsx';
import { Report } from './pages/Report.tsx';
import { Take } from './pages/Take.tsx';
import { TestPage } from './pages/TestPage.tsx';
import { go, useRoute } from './route.ts';
import './styles.css';

/** Goes to a part of the dashboard, opening the dashboard first if needed. */
function jump(id: string, tries = 20) {
  const el = document.getElementById(id);
  if (el) return el.scrollIntoView({ behavior: 'smooth' });
  go('');
  if (tries) setTimeout(() => jump(id, tries - 1), 50);
}

function App() {
  const [view, id, extra] = useRoute();
  if (view === 'test' && id) return <TestPage id={id} />;
  return (
    <>
      <header className="site-head no-print"><div><a href="#/" className="logo"><img src="./icon.svg" alt="" width="28" height="28" />Mockbook</a>
        <nav aria-label="Main"><button className="text" onClick={() => jump('tests')}>Your tests</button><button className="text" onClick={() => jump('past')}>Past tests</button>
          <a className="text" href={CALCULATOR} target="_blank" rel="noreferrer">Score calculator</a></nav></div></header>
      {view === 'take' && id ? <Take id={id} /> : view === 'check' && id ? <Check key={id} id={id} adding={extra === 'key'} /> : view === 'report' && id ? <Report id={id} /> : <Home />}
      <footer className="site-foot no-print">Mockbook is an independent practice tool. It is not affiliated with or endorsed by College Board or Desmos. SAT and Bluebook are trademarks of College Board.</footer>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
