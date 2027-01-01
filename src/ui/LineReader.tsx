import { useRef, useState } from 'react';
import { Close } from './icons.tsx';

/** A dark screen with a slot that shows one or two lines at a time. Drag it, or use the arrow keys. */
export function LineReader({ onClose }: { onClose: () => void }) {
  const [top, setTop] = useState(Math.round(window.innerHeight * 0.25));
  const [slot, setSlot] = useState(44);
  const grab = useRef<{ kind: 'move' | 'size'; from: number } | null>(null);
  const clampTop = (y: number) => Math.min(window.innerHeight - 190, Math.max(80, y));
  return (
    <div className="line-reader" role="group" aria-label="Line reader. Use the up and down arrow keys to move it." tabIndex={0} style={{ top }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowDown') setTop((t) => clampTop(t + 10));
        else if (e.key === 'ArrowUp') setTop((t) => clampTop(t - 10));
        else if (e.key === 'Escape') onClose();
        else return;
        e.preventDefault();
      }}
      onPointerDown={(e) => {
        const el = e.target as HTMLElement;
        if (el.closest('button')) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const size = el.dataset.size !== undefined;
        grab.current = { kind: size ? 'size' : 'move', from: e.clientY - (size ? slot : top) };
      }}
      onPointerMove={(e) => {
        if (!grab.current) return;
        const y = e.clientY - grab.current.from;
        if (grab.current.kind === 'move') setTop(clampTop(y));
        else setSlot(Math.min(220, Math.max(28, y)));
      }}
      onPointerUp={() => { grab.current = null; }}>
      <div className="line-reader-mask"><button className="icon" aria-label="Close line reader" onClick={onClose}><Close /></button></div>
      <div className="line-reader-slot" style={{ height: slot }} />
      <div className="line-reader-mask low"><span data-size="" title="Drag to change the height" /></div>
    </div>
  );
}
