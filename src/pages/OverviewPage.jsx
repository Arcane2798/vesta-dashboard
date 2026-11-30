// OverviewPage.jsx
// The main dashboard page: a row of numbers, the violation mix, the trend lines,
// a camera × day heatmap, violations by hour and the latest events.
// The "Generate report" button opens the report window (period summary, CSV, PDF).
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bar, Doughnut, Line } from 'react-chartjs-2'
import KpiStrip from '../components/KpiStrip'
import ReportModal from '../components/ReportModal'
import { ReportsIcon } from '../components/Icons'
import Snapshot from '../components/Snapshot'
import { useViolations } from '../hooks/useFirestore'
import { TYPE_COLORS } from '../utils/chartSetup'
import {
  cameraDayMatrix,
  countByDay,
  countByHour,
  getSummary,
  LABELS,
  percentChange,
  splitPeriods,
  TYPES,
} from '../utils/stats'

const PERIOD = 7 // days shown in the numbers at the top
const TREND_DAYS = 14 // days shown in the trend chart and heatmap

export default function OverviewPage() {
  const { violations, loading, error } = useViolations(TREND_DAYS)
  const [showReport, setShowReport] = useState(false)

  if (loading) return <p className="text-muted">Loading data…</p>
  if (error) return <p className="text-bad">Could not load data: {error}</p>

  const { current, previous } = splitPeriods(violations, PERIOD)
  const now = getSummary(current)
  const before = getSummary(previous)
  const count = (list, type) => list.filter((v) => v.type === type).length

  const kpis = [
    {
      label: `Violations · ${PERIOD}d`,
      value: now.total,
      change: percentChange(now.total, before.total),
      goodWhen: 'down',
    },
    {
      label: 'No hard hat',
      value: count(current, 'no helmet'),
      change: percentChange(count(current, 'no helmet'), count(previous, 'no helmet')),
      goodWhen: 'down',
    },
    {
      label: 'No vest',
      value: count(current, 'no vest'),
      change: percentChange(count(current, 'no vest'), count(previous, 'no vest')),
      goodWhen: 'down',
    },
    {
      label: 'Alert success',
      value: now.successRate === null ? '–' : `${now.successRate.toFixed(0)}%`,
      change: percentChange(now.successRate, before.successRate),
      goodWhen: 'up',
    },
    {
      label: 'Avg alert latency',
      value: now.avgLatency === null ? '–' : `${now.avgLatency.toFixed(1)} s`,
      change: percentChange(now.avgLatency, before.avgLatency),
      goodWhen: 'down',
    },
  ]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Safety overview</h1>
          <p className="text-sm text-muted">PPE non-compliance across all cameras. Updates live.</p>
        </div>
        <div className="flex items-center gap-3">
          <p className="hidden font-mono text-[11px] text-muted lg:block">
            Last {PERIOD} days vs the {PERIOD} days before
          </p>
          <button
            onClick={() => setShowReport(true)}
            className="flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white hover:brightness-110"
          >
            <ReportsIcon size={16} /> Generate report
          </button>
        </div>
      </div>
      {showReport && <ReportModal onClose={() => setShowReport(false)} />}

      <KpiStrip items={kpis} compareText={`Pills compare the last ${PERIOD} days with the ${PERIOD} days before`} />

      <div className="grid gap-4 lg:grid-cols-3">
        <MixCard violations={current} />
        <TrendCard violations={violations} />
      </div>

      <HeatmapCard violations={violations} />

      <div className="grid gap-4 lg:grid-cols-3">
        <HourCard violations={current} />
        <LatestCard violations={violations} />
      </div>
    </div>
  )
}

// ---------- the cards ----------

function CardTitle({ title, subtitle, right }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div>
        <p className="label">{title}</p>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {right}
    </div>
  )
}

function Legend() {
  return (
    <div className="mt-3 flex flex-wrap gap-4 font-mono text-[11px] text-muted">
      {TYPES.map((t) => (
        <span key={t} className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ background: TYPE_COLORS[t] }} />
          {LABELS[t]}
        </span>
      ))}
    </div>
  )
}

function MixCard({ violations }) {
  const counts = TYPES.map((t) => violations.filter((v) => v.type === t).length)
  const total = counts[0] + counts[1]
  return (
    <div className="card p-5">
      <CardTitle title="Violation mix" subtitle={`Share of violations, last ${PERIOD} days`} />
      <div className="relative mx-auto h-48 max-w-[220px]">
        <Doughnut
          data={{
            labels: TYPES.map((t) => LABELS[t]),
            datasets: [
              {
                data: total ? counts : [1],
                backgroundColor: total ? TYPES.map((t) => TYPE_COLORS[t]) : ['#efede8'],
                borderWidth: 0,
              },
            ],
          }}
          options={{
            maintainAspectRatio: false,
            cutout: '74%',
            plugins: { tooltip: { enabled: total > 0 } },
          }}
        />
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-3xl font-semibold tracking-tight">{total}</span>
          <span className="label">violations</span>
        </div>
      </div>
      <ul className="mt-4 space-y-2 text-sm">
        {TYPES.map((t, i) => (
          <li key={t} className="flex items-center justify-between">
            <span className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: TYPE_COLORS[t] }} />
              {LABELS[t]}
            </span>
            <span className="font-mono text-xs text-muted">
              {counts[i]} · {total ? ((counts[i] / total) * 100).toFixed(0) : 0}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function TrendCard({ violations }) {
  const byDay = countByDay(violations, TREND_DAYS)
  return (
    <div className="card p-5 lg:col-span-2">
      <CardTitle title="Violation trends" subtitle={`Violations per day, last ${TREND_DAYS} days`} />
      <div className="h-56">
        <Line
          data={{
            labels: byDay.labels,
            datasets: TYPES.map((t) => ({
              label: LABELS[t],
              data: byDay.counts[t],
              borderColor: TYPE_COLORS[t],
              backgroundColor: TYPE_COLORS[t],
              borderWidth: 2.5,
              cubicInterpolationMode: 'monotone', // smooth, but never dips below 0
              pointRadius: 0,
              pointHoverRadius: 4,
            })),
          }}
          options={{
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            scales: {
              x: { grid: { display: false }, ticks: { maxTicksLimit: 7 } },
              y: { beginAtZero: true, ticks: { precision: 0, maxTicksLimit: 5 }, border: { display: false } },
            },
          }}
        />
      </div>
      <Legend />
    </div>
  )
}

// 0 = green (no violations), then yellow, orange and red as the count rises
const HEAT = [
  { min: 3, label: '3+', className: 'bg-[#e5484d] text-white' },
  { min: 2, label: '2', className: 'bg-[#f59a3b] text-white' },
  { min: 1, label: '1', className: 'bg-[#f5c84c] text-ink' },
  { min: 0, label: '0', className: 'bg-[#46b06a] text-white' },
]
const heatClass = (n) => HEAT.find((h) => n >= h.min).className

function HeatmapCard({ violations }) {
  const { labels, rows } = cameraDayMatrix(violations, TREND_DAYS)
  return (
    <div className="card p-5">
      <CardTitle title="Violation heatmap" subtitle={`Camera × day violation count, last ${TREND_DAYS} days`} />
      {rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted">No violations recorded yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] table-fixed border-separate border-spacing-x-1 border-spacing-y-1">
            <colgroup>
              <col className="w-32" />
            </colgroup>
            <thead>
              <tr>
                <th />
                {labels.map((l, i) => (
                  <th key={l} className="pb-1 text-center font-mono text-[10px] font-normal text-muted">
                    {i % 2 === 0 ? l : ''}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.camera}>
                  <td className="pr-3 font-mono text-[11px] whitespace-nowrap text-ink">{row.camera}</td>
                  {row.counts.map((n, i) => (
                    <td key={labels[i]}>
                      <div
                        title={`${row.camera}, ${labels[i]}: ${n} violation${n === 1 ? '' : 's'}`}
                        className={`h-5 rounded-full text-center font-mono text-[10px] leading-5 ${heatClass(n)}`}
                      >
                        {n}
                      </div>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-4 font-mono text-[11px] text-muted">
        <span className="label">Violations per day</span>
        {[...HEAT].reverse().map((h) => (
          <span key={h.label} className="flex items-center gap-1.5">
            <span className={`h-2.5 w-2.5 rounded-full ${h.className}`} />
            {h.label}
          </span>
        ))}
      </div>
    </div>
  )
}

function HourCard({ violations }) {
  const byHour = countByHour(violations)
  return (
    <div className="card p-5 lg:col-span-2">
      <CardTitle title="Violations by hour" subtitle={`When violations happen, last ${PERIOD} days`} />
      <div className="h-52">
        <Bar
          data={{
            labels: byHour.map((_, h) => `${String(h).padStart(2, '0')}:00`),
            datasets: [{ data: byHour, backgroundColor: '#f2551d', borderRadius: 4, maxBarThickness: 18 }],
          }}
          options={{
            maintainAspectRatio: false,
            scales: {
              x: { grid: { display: false }, ticks: { maxTicksLimit: 12 } },
              y: { beginAtZero: true, ticks: { precision: 0, maxTicksLimit: 5 }, border: { display: false } },
            },
          }}
        />
      </div>
    </div>
  )
}

function LatestCard({ violations }) {
  return (
    <div className="card p-5">
      <CardTitle
        title="Latest events"
        right={
          <Link to="/violations" className="font-mono text-[11px] text-accent hover:underline">
            View all →
          </Link>
        }
      />
      {violations.length === 0 && <p className="text-sm text-muted">No violations yet.</p>}
      <ul className="space-y-3">
        {violations.slice(0, 4).map((v) => (
          <li key={v.id}>
            <Link to={`/violations?id=${v.id}`} className="flex items-center gap-3 rounded-lg hover:bg-page">
              <Snapshot id={v.id} className="h-12 w-20 shrink-0 rounded-md" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{LABELS[v.type] ?? v.type}</p>
                <p className="truncate font-mono text-[11px] text-muted">
                  {v.camera} · {v.time.toLocaleString('en-MY', { dateStyle: 'short', timeStyle: 'short' })}
                </p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
