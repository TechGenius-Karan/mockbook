import { useEffect, useState } from 'react';
import { Floating } from './Floating.tsx';

// Desmos's own public College Board versions of its calculators: the same ones used on the test.
// They are embedded as pages rather than through the Desmos API, whose free tier is personal use only.
const MODES = [
  { id: 'graphing', name: 'Graphing', url: 'https://www.desmos.com/testing/collegeboard/graphing' },
  { id: 'scientific', name: 'Scientific', url: 'https://www.desmos.com/testing/collegeboard/scientific' },
] as const;
type Mode = (typeof MODES)[number]['id'];

export function Calculator({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [mode, setMode] = useState<Mode>('graphing');
  // Loaded on first use, then kept alive so work survives closing the window and changing question.
  const [used, setUsed] = useState<Mode[]>([]);
  useEffect(() => {
    if (open) setUsed((u) => (u.includes(mode) ? u : [...u, mode]));
  }, [open, mode]);

  return (
    <Floating title="Calculator" open={open} onClose={onClose}
      start={{ left: 16, top: 104, width: Math.min(620, window.innerWidth - 32), height: Math.min(560, window.innerHeight - 190) }}
      extra={<>
        <span className="segmented" role="group" aria-label="Calculator type">
          {MODES.map((m) => <button key={m.id} aria-pressed={mode === m.id} onClick={() => setMode(m.id)}>{m.name}</button>)}
        </span>
        <a href={MODES.find((m) => m.id === mode)!.url} target="_blank" rel="noreferrer">Open in new tab</a>
      </>}>
      {MODES.filter((m) => used.includes(m.id)).map((m) => (
        <iframe key={m.id} src={m.url} title={`Desmos ${m.name} calculator`} hidden={m.id !== mode} />
      ))}
    </Floating>
  );
}
