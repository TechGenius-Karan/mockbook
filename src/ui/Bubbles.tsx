// Each digit on a 4 x 7 grid, one string per row.
const DIGITS = [
  '0110 1001 1001 1001 1001 1001 0110', '0010 0110 0010 0010 0010 0010 0111', '0110 1001 0001 0010 0100 1000 1111',
  '1110 0001 0001 0110 0001 0001 1110', '0010 0110 1010 1010 1111 0010 0010', '1111 1000 1110 0001 0001 1001 0110',
  '0110 1000 1000 1110 1001 1001 0110', '1111 0001 0001 0010 0010 0100 0100', '0110 1001 1001 0110 1001 1001 0110',
  '0110 1001 1001 0111 0001 0001 0110',
].map((d) => d.split(' '));

/** A number filled in on a bubble answer sheet. */
export function Bubbles({ value, label }: { value: number; label: string }) {
  const digits = [...String(value)].map(Number);
  const cols = digits.length * 5 + 3, rows = 11, step = 20;
  return (
    <svg className="bubbles" viewBox={`0 0 ${cols * step} ${rows * step}`} role="img" aria-label={`${label}: ${value}`}>
      {Array.from({ length: rows * cols }, (_, i) => {
        const x = i % cols, y = Math.floor(i / cols);
        const at = x - 2, digit = DIGITS[digits[Math.floor(at / 5)]];
        const on = at >= 0 && digit?.[y - 2]?.[at % 5] === '1';
        return <circle key={i} className={on ? 'on' : undefined} cx={x * step + step / 2} cy={y * step + step / 2} r="7"
          style={on ? { animationDelay: `${x * 28}ms` } : undefined} />;
      })}
    </svg>
  );
}
