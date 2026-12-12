// İlerleme çubuğu. target yoksa ya da değer hedefi aştıysa (over) farklı renk.
export default function Progress({ value, target, thin = false, label }: { value: number; target: number | null; thin?: boolean; label: string }) {
  const pct = target ? Math.min(100, (value / target) * 100) : 0
  const over = target != null && value > target
  return (
    <div
      className={`progress${thin ? ' thin' : ''}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={target ?? undefined}
      aria-valuenow={Math.round(value)}
    >
      <div className={`fill${over ? ' over' : ''}`} style={{ width: `${pct}%` }} />
    </div>
  )
}
