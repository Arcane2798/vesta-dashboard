// ReportModal.jsx
// "Generate report" window, opened from the Overview page.
// Shows a summary for a chosen period (numbers, alert health and a per-camera table),
// and lets the user download every violation as a CSV file or print / save the report as a PDF.
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { DownloadIcon } from './Icons'
import { useViolations } from '../hooks/useFirestore'
import { TYPE_COLORS } from '../utils/chartSetup'
import { countByCamera, getSummary, toCsv } from '../utils/stats'

const PERIODS = [
  { days: 1, label: 'Today' },
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
]

export default function ReportModal({ onClose }) {
  const [days, setDays] = useState(7)
  const { violations, loading, error } = useViolations(days)
  const s = getSummary(violations)
  const total = violations.length

  const helmet = violations.filter((v) => v.type === 'no helmet').length
  const vest = violations.filter((v) => v.type === 'no vest').length
  const buzzerOk = violations.filter((v) => v.buzzerStatus === 'ok').length
  const telegramOk = violations.filter((v) => v.telegramStatus === 'delivered').length
  const pct = (n) => (total ? (n / total) * 100 : 0)
  const period = PERIODS.find((p) => p.days === days).label

  // Close with the Escape key
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  // Build the CSV text, wrap it in a "file" (Blob) and make the browser download it
  function downloadCsv() {
    const blob = new Blob([toCsv(violations)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `vesta-violations-last-${days}-days.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  // Rendered straight into <body>, so printing can hide the rest of the app (see index.css)
  return createPortal(
    <div
      className="report-print fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/50 p-4 sm:p-8"
      onClick={onClose}
    >
      <div className="card w-full max-w-3xl space-y-4 p-5 sm:p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="label">VESTA report</p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight">PPE violations · {period}</h2>
            <p className="text-sm text-muted">
              Generated {new Date().toLocaleString('en-MY', { dateStyle: 'medium', timeStyle: 'short' })}
            </p>
          </div>
          <button onClick={onClose} className="no-print rounded-md px-2 text-2xl leading-none text-muted hover:text-ink" aria-label="Close">
            ×
          </button>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-line bg-white p-0.5">
            {PERIODS.map((p) => (
              <button
                key={p.days}
                onClick={() => setDays(p.days)}
                className={`rounded-md px-3 py-1.5 text-sm ${days === p.days ? 'bg-ink text-white' : 'text-muted hover:text-ink'}`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="ml-auto flex gap-2">
            <button
              onClick={() => window.print()}
              disabled={loading}
              className="rounded-lg border border-line bg-white px-4 py-2 text-sm font-semibold hover:bg-page disabled:opacity-40"
            >
              Print / Save PDF
            </button>
            <button
              onClick={downloadCsv}
              disabled={loading || total === 0}
              className="flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-40"
            >
              <DownloadIcon size={16} /> Download CSV
            </button>
          </div>
        </div>

        {loading && <p className="text-muted">Loading…</p>}
        {error && <p className="text-bad">Could not load data: {error}</p>}

        {!loading && !error && (
          <>
            <div className="grid gap-4 md:grid-cols-3">
              <div className="rounded-xl border border-line p-4">
                <p className="label">Total violations</p>
                <p className="mt-2 text-4xl font-semibold tracking-tight">{total}</p>
                <div className="mt-4 flex h-2 overflow-hidden rounded-full bg-page">
                  <div style={{ width: `${pct(helmet)}%`, background: TYPE_COLORS['no helmet'] }} />
                  <div style={{ width: `${pct(vest)}%`, background: TYPE_COLORS['no vest'] }} />
                </div>
                <div className="mt-2 flex justify-between font-mono text-[11px] text-muted">
                  <span>No hard hat {helmet}</span>
                  <span>No vest {vest}</span>
                </div>
              </div>

              <div className="rounded-xl border border-line p-4 md:col-span-2">
                <p className="label mb-4">Alert health</p>
                <div className="space-y-4">
                  <HealthBar label="Buzzer alerts that sounded (tier 1)" n={buzzerOk} total={total} />
                  <HealthBar label="Telegram alerts delivered (tier 2)" n={telegramOk} total={total} />
                </div>
                <p className="mt-4 text-sm">
                  Average alert latency{' '}
                  <span className="font-semibold">{s.avgLatency === null ? '–' : `${s.avgLatency.toFixed(2)} s`}</span>
                  <span className="text-muted"> from detection to alert</span>
                </p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full min-w-[480px] text-left text-sm">
                <thead>
                  <tr className="border-b border-line">
                    {['Camera', 'No hard hat', 'No vest', 'Total', 'Share'].map((h) => (
                      <th key={h} className="label px-4 py-3 font-normal">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {countByCamera(violations).map(([camera, c]) => {
                    const rowTotal = c['no helmet'] + c['no vest']
                    return (
                      <tr key={camera}>
                        <td className="px-4 py-3 font-medium">{camera}</td>
                        <td className="px-4 py-3">{c['no helmet']}</td>
                        <td className="px-4 py-3">{c['no vest']}</td>
                        <td className="px-4 py-3 font-semibold">{rowTotal}</td>
                        <td className="px-4 py-3 font-mono text-xs text-muted">{pct(rowTotal).toFixed(0)}%</td>
                      </tr>
                    )
                  })}
                  {total === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-muted">
                        No violations in this period.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  )
}

function HealthBar({ label, n, total }) {
  const p = total ? (n / total) * 100 : 0
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm">
        <span>{label}</span>
        <span className="font-mono text-xs text-muted">
          {n}/{total} · {p.toFixed(0)}%
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-page">
        <div className="h-full rounded-full bg-good" style={{ width: `${p}%` }} />
      </div>
    </div>
  )
}
