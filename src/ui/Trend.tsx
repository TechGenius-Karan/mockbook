import { useEffect, useRef, useState } from 'react';
import { go } from '../route.ts';

export interface Point { id: string; name: string; date: string; score: number }

/** Total score over time. Each point opens its report. The past tests table lists the same numbers. */
export function Trend({ points }: { points: Point[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [hot, setHot] = useState<number | null>(null);
  useEffect(() => {
    const seen = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    seen.observe(box.current!);
    return () => seen.disconnect();
  }, []);

  const H = 220, left = 44, right = 52, top = 18, bottom = 30;
  const scores = points.map((p) => p.score);
  const low = Math.max(400, Math.floor((Math.min(...scores) - 40) / 100) * 100);
  const high = Math.min(1600, Math.ceil((Math.max(...scores) + 40) / 100) * 100);
  const gap = high - low > 400 ? 200 : 100;
  const ticks = Array.from({ length: Math.floor((high - low) / gap) + 1 }, (_, i) => low + i * gap);
  const x = (i: number) => left + (points.length === 1 ? 0.5 : i / (points.length - 1)) * (width - left - right);
  const y = (s: number) => top + (1 - (s - low) / (high - low)) * (H - top - bottom);
  const end = points.length - 1;
  const p = hot === null ? null : points[hot];

  return (
    <div className="trend" ref={box} onPointerLeave={() => setHot(null)} onPointerMove={(e) => {
      const at = e.clientX - box.current!.getBoundingClientRect().left;
      setHot(points.reduce((best, _, i) => (Math.abs(x(i) - at) < Math.abs(x(best) - at) ? i : best), 0));
    }}>
      <svg width={width} height={H} role="group" aria-label={`Total score across ${points.length} tests`}>
        {ticks.map((t) => <g key={t}><line className="grid" x1={left} x2={width - right} y1={y(t)} y2={y(t)} /><text x={left - 10} y={y(t) + 4} textAnchor="end">{t}</text></g>)}
        {hot !== null && <line className="cross-hair" x1={x(hot)} x2={x(hot)} y1={top} y2={H - bottom} />}
        <polyline points={points.map((q, i) => `${x(i)},${y(q.score)}`).join(' ')} />
        {points.map((q, i) => (
          <circle key={q.id} cx={x(i)} cy={y(q.score)} r={hot === i ? 7 : 5} role="link" tabIndex={0} aria-label={`${q.name}, ${q.date}: ${q.score}. Open report`}
            onFocus={() => setHot(i)} onBlur={() => setHot(null)} onClick={() => go(`report/${q.id}`)} onKeyDown={(e) => { if (e.key === 'Enter') go(`report/${q.id}`); }} />
        ))}
        <text className="last" x={x(end) + 12} y={y(points[end].score) + 5}>{points[end].score}</text>
        <text x={x(0)} y={H - 8} textAnchor={points.length === 1 ? 'middle' : 'start'}>{points[0].date}</text>
        {points.length > 1 && <text x={x(end)} y={H - 8} textAnchor="end">{points[end].date}</text>}
      </svg>
      {p && <div className="tip" style={{ left: Math.min(width - 90, Math.max(90, x(hot!))), top: y(p.score) - 14 }}><b>{p.score}</b><span>{p.name}</span><span>{p.date}</span></div>}
    </div>
  );
}
