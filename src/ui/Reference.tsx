import type { ReactNode } from 'react';
import { Floating } from './Floating.tsx';

const Fig = ({ draw, children }: { draw: ReactNode; children: ReactNode }) => (
  <figure><svg viewBox="0 0 120 84" aria-hidden="true">{draw}</svg><figcaption>{children}</figcaption></figure>
);
const T = ({ x, y, children }: { x: number; y: number; children: ReactNode }) => <text x={x} y={y}>{children}</text>;
const Frac = ({ a, b }: { a: string; b: string }) => <span className="frac"><span>{a}</span><span>{b}</span></span>;
const V = ({ children }: { children: string }) => <var>{children}</var>;

export function Reference({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Floating title="Reference Sheet" open={open} onClose={onClose}
      start={{ left: Math.max(16, window.innerWidth - 720), top: 104, width: Math.min(700, window.innerWidth - 32), height: Math.min(520, window.innerHeight - 190) }}>
      <div className="reference">
        <Fig draw={<><circle cx="60" cy="42" r="32" /><path d="M60 42h32" /><T x={73} y={37}>r</T></>}>
          <V>A</V> = π<V>r</V>²<br /><V>C</V> = 2π<V>r</V></Fig>
        <Fig draw={<><path d="M20 20h80v44H20z" /><T x={57} y={15}>ℓ</T><T x={105} y={46}>w</T></>}><V>A</V> = <V>ℓw</V></Fig>
        <Fig draw={<><path d="M15 70 50 14l55 56z" /><path d="M50 14v56" className="dash" /><T x={54} y={50}>h</T><T x={56} y={82}>b</T></>}>
          <V>A</V> = <Frac a="1" b="2" /><V>bh</V></Fig>
        <Fig draw={<><path d="M25 14v54h72z" /><path d="M25 60h8v8" /><T x={12} y={46}>b</T><T x={56} y={81}>a</T><T x={64} y={36}>c</T></>}>
          <V>c</V>² = <V>a</V>² + <V>b</V>²</Fig>
        <Fig draw={<><path d="M14 12v56h97z" /><path d="M14 60h8v8" /><T x={2} y={44}>x</T><T x={46} y={81}>x√3</T><T x={62} y={36}>2x</T><T x={17} y={32}>60°</T><T x={74} y={65}>30°</T></>}>
          Special right triangle</Fig>
        <Fig draw={<><path d="M28 12v56h56z" /><path d="M28 60h8v8" /><T x={16} y={44}>s</T><T x={50} y={81}>s</T><T x={58} y={38}>s√2</T><T x={30} y={34}>45°</T><T x={52} y={65}>45°</T></>}>
          Special right triangle</Fig>
        <Fig draw={<><path d="M14 30h66v42H14zM14 30l20-18h66L80 30M100 12v42L80 72" /><T x={44} y={83}>ℓ</T><T x={94} y={70}>w</T><T x={104} y={38}>h</T></>}>
          <V>V</V> = <V>ℓwh</V></Fig>
        <Fig draw={<><ellipse cx="60" cy="18" rx="28" ry="9" /><path d="M32 18v48a28 9 0 0 0 56 0V18M60 18h28" /><T x={70} y={15}>r</T><T x={93} y={46}>h</T></>}>
          <V>V</V> = π<V>r</V>²<V>h</V></Fig>
        <Fig draw={<><circle cx="60" cy="42" r="32" /><ellipse cx="60" cy="42" rx="32" ry="9" className="dash" /><path d="M60 42h32" /><T x={73} y={38}>r</T></>}>
          <V>V</V> = <Frac a="4" b="3" />π<V>r</V>³</Fig>
        <Fig draw={<><path d="M32 66 60 8l28 58" /><ellipse cx="60" cy="66" rx="28" ry="9" /><path d="M60 8v58h28" className="dash" /><T x={63} y={44}>h</T><T x={70} y={63}>r</T></>}>
          <V>V</V> = <Frac a="1" b="3" />π<V>r</V>²<V>h</V></Fig>
        <Fig draw={<><path d="M16 70h58l26-20L58 8zM74 70 58 8" /><path d="M16 70l26-20h58M42 50 58 8M58 8v52" className="dash" /><T x={61} y={42}>h</T><T x={42} y={82}>ℓ</T><T x={92} y={68}>w</T></>}>
          <V>V</V> = <Frac a="1" b="3" /><V>ℓwh</V></Fig>
        <ul>
          <li>The number of degrees of arc in a circle is 360.</li>
          <li>The number of radians of arc in a circle is 2π.</li>
          <li>The sum of the measures in degrees of the angles of a triangle is 180.</li>
        </ul>
      </div>
    </Floating>
  );
}
