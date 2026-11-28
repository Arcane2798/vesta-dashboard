// KpiStrip.jsx
// One wide white box split into cells: a small label, a big number and a coloured
// "trend pill" that compares with the previous period (e.g. "↘ 29.8%").
//
// items = [{ label, value, change (percent or null), goodWhen: 'down' | 'up' }]
export default function KpiStrip({ items, compareText }) {
  return (
    <div className="card grid grid-cols-2 divide-line overflow-hidden lg:grid-cols-5 lg:divide-x">
      {items.map((item) => (
        <div key={item.label} className="border-b border-line p-4 lg:border-b-0 lg:px-5">
          <p className="label">{item.label}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="text-2xl font-semibold tracking-tight">{item.value}</span>
            <TrendPill change={item.change} goodWhen={item.goodWhen} />
          </div>
        </div>
      ))}
      {compareText && (
        <p className="col-span-2 px-4 py-2 font-mono text-[10px] text-muted lg:hidden">
          {compareText}
        </p>
      )}
    </div>
  )
}

function TrendPill({ change, goodWhen }) {
  if (change === null || change === undefined || !Number.isFinite(change)) return null
  if (Math.abs(change) < 0.05) {
    return (
      <span className="rounded-md bg-page px-1.5 py-0.5 font-mono text-[11px] text-muted">→ 0%</span>
    )
  }
  const down = change < 0
  const good = goodWhen === 'down' ? down : !down
  return (
    <span
      title="Compared with the previous period"
      className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] ${
        good ? 'bg-good-soft text-good' : 'bg-bad-soft text-bad'
      }`}
    >
      {down ? '↘' : '↗'} {Math.abs(change).toFixed(1)}%
    </span>
  )
}
