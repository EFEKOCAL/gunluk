// İlerleme çubuğu. kind 'limit' (varsayılan): hedef üst sınırdır, aşılınca (over) uyarı rengi.
// kind 'floor': hedef alt eşiktir (ör. protein), aşılması olumlu; uyarı rengi yok.
export default function Progress({ value, target, thin = false, label, kind = 'limit' }: { value: number; target: number | null; thin?: boolean; label: string; kind?: 'limit' | 'floor' }) {
  const pct = target ? Math.min(100, (value / target) * 100) : 0
  const over = kind === 'limit' && target != null && value > target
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
