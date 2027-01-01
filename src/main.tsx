import '@fontsource-variable/roboto';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Check } from './pages/Check.tsx';
import { Home } from './pages/Home.tsx';
import { Report } from './pages/Report.tsx';
import { Take } from './pages/Take.tsx';
import { TestPage } from './pages/TestPage.tsx';
import { useRoute } from './route.ts';
import './styles.css';

function App() {
  const [view, id] = useRoute();
  if (view === 'test' && id) return <TestPage id={id} />;
  return (
    <>
      <header className="site-head no-print"><a href="#/" className="logo">Mockbook</a></header>
      {view === 'take' && id ? <Take id={id} /> : view === 'check' && id ? <Check id={id} /> : view === 'report' && id ? <Report id={id} /> : <Home />}
      <footer className="site-foot no-print">Mockbook is an independent practice tool. It is not affiliated with or endorsed by College Board or Desmos. SAT and Bluebook are trademarks of College Board.</footer>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
