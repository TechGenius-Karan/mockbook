import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Close } from './icons.tsx';

/** A tool window that can be dragged by its title bar and resized from its corner. */
export function Floating({ title, open, onClose, children, extra, start }: {
  title: string; open: boolean; onClose: () => void; children: ReactNode; extra?: ReactNode;
  start: { left: number; top: number; width: number; height: number };
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ left: start.left, top: start.top });
  const grab = useRef<{ dx: number; dy: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  const keep = (left: number, top: number) => setAt({
    left: Math.min(window.innerWidth - 120, Math.max(-start.width + 160, left)),
    top: Math.min(window.innerHeight - 60, Math.max(0, top)),
  });
  useEffect(() => {
    if (open) ref.current?.focus();
  }, [open]);

  return (
    <div ref={ref} className={`floating${dragging ? ' dragging' : ''}`} role="dialog" aria-label={title} tabIndex={-1}
      hidden={!open} style={{ ...at, width: start.width, height: start.height }}
      onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <div className="floating-bar" tabIndex={0} aria-label={`Move ${title} with the arrow keys`}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button, a')) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          grab.current = { dx: e.clientX - at.left, dy: e.clientY - at.top };
          setDragging(true);
        }}
        onPointerMove={(e) => { if (grab.current) keep(e.clientX - grab.current.dx, e.clientY - grab.current.dy); }}
        onPointerUp={() => { grab.current = null; setDragging(false); }}
        onKeyDown={(e) => {
          const d = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[e.key];
          if (!d || e.target !== e.currentTarget) return;
          e.preventDefault();
          keep(at.left + d[0], at.top + d[1]);
        }}>
        <strong>{title}</strong>
        {extra}
        <button className="icon" onClick={onClose} aria-label={`Close ${title}`}><Close /></button>
      </div>
      <div className="floating-body">{children}</div>
    </div>
  );
}
