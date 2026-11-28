// ViolationsPage.jsx ("Events")
// Three columns: filters on the left, a list of event cards with photos in the middle,
// and the details of the selected event on the right.
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Snapshot from '../components/Snapshot'
import { CameraIcon, ClockIcon } from '../components/Icons'
import { useViolations } from '../hooks/useFirestore'
import { TYPE_COLORS } from '../utils/chartSetup'
import { formatDateTime, LABELS, TYPES } from '../utils/stats'

const PERIODS = [
  { days: 1, label: 'Today' },
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
]

export default function ViolationsPage() {
  const [days, setDays] = useState(7)
  const [type, setType] = useState('all')
  const [camera, setCamera] = useState('all')
  const [newestFirst, setNewestFirst] = useState(true)
  const [params, setParams] = useSearchParams() // ?id=... = the selected event

  const { violations, loading, error } = useViolations(days)

  const cameras = [...new Set(violations.map((v) => v.camera))].sort()
  const shown = violations
    .filter((v) => (type === 'all' || v.type === type) && (camera === 'all' || v.camera === camera))
    .sort((a, b) => (newestFirst ? b.time - a.time : a.time - b.time))

  // The selected event: the one in the address bar, otherwise the first in the list
  const selectedIndex = Math.max(
    0,
    shown.findIndex((v) => v.id === params.get('id')),
  )
  const selected = shown[selectedIndex]
  const select = (v) => v && setParams({ id: v.id }, { replace: true })

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Events</h1>
        <p className="text-sm text-muted">Every PPE violation that raised an alert, with its snapshot.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[200px_minmax(0,1fr)_minmax(0,1.25fr)]">
        {/* ---------- Filters ---------- */}
        <aside className="card h-fit space-y-5 p-4">
          <FilterGroup title="Period">
            {PERIODS.map((p) => (
              <FilterOption key={p.days} active={days === p.days} onClick={() => setDays(p.days)}>
                {p.label}
              </FilterOption>
            ))}
          </FilterGroup>

          <FilterGroup title="Violation">
            <FilterOption active={type === 'all'} onClick={() => setType('all')} count={violations.length}>
              All
            </FilterOption>
            {TYPES.map((t) => (
              <FilterOption
                key={t}
                active={type === t}
                onClick={() => setType(t)}
                count={violations.filter((v) => v.type === t).length}
                dot={TYPE_COLORS[t]}
              >
                {LABELS[t]}
              </FilterOption>
            ))}
          </FilterGroup>

          <FilterGroup title="Cameras">
            <FilterOption active={camera === 'all'} onClick={() => setCamera('all')}>
              All cameras
            </FilterOption>
            {cameras.map((c) => (
              <FilterOption
                key={c}
                active={camera === c}
                onClick={() => setCamera(c)}
                count={violations.filter((v) => v.camera === c).length}
              >
                {c}
              </FilterOption>
            ))}
          </FilterGroup>
        </aside>

        {/* ---------- Event list ---------- */}
        <section className="min-w-0 space-y-3">
          <div className="flex items-center justify-between">
            <select
              value={newestFirst ? 'new' : 'old'}
              onChange={(e) => setNewestFirst(e.target.value === 'new')}
              className="rounded-lg border border-line bg-white px-3 py-1.5 text-sm"
            >
              <option value="new">Newest first</option>
              <option value="old">Oldest first</option>
            </select>
            <span className="font-mono text-[11px] text-muted">{shown.length} events</span>
          </div>

          {loading && <p className="text-muted">Loading…</p>}
          {error && <p className="text-bad">Could not load data: {error}</p>}
          {!loading && !error && shown.length === 0 && (
            <div className="card p-10 text-center text-sm text-muted">No events match these filters.</div>
          )}

          <div className="space-y-2 lg:max-h-[calc(100vh-210px)] lg:overflow-y-auto lg:pr-1">
            {shown.map((v) => (
              <EventCard key={v.id} v={v} active={selected?.id === v.id} onClick={() => select(v)} />
            ))}
          </div>
        </section>

        {/* ---------- Details of the selected event ---------- */}
        {selected && (
          <EventDetail
            v={selected}
            position={`${selectedIndex + 1} / ${shown.length}`}
            onPrev={() => select(shown[selectedIndex - 1])}
            onNext={() => select(shown[selectedIndex + 1])}
          />
        )}
      </div>
    </div>
  )
}

// ---------- pieces ----------

function FilterGroup({ title, children }) {
  return (
    <div>
      <p className="label mb-2">{title}</p>
      <div className="flex flex-wrap gap-1 lg:flex-col">{children}</div>
    </div>
  )
}

function FilterOption({ active, onClick, count, dot, children }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm transition ${
        active ? 'bg-accent-soft font-medium text-accent' : 'text-ink hover:bg-page'
      }`}
    >
      <span
        className={`h-3 w-3 shrink-0 rounded-full border ${active ? 'border-accent bg-accent' : 'border-stone-300'}`}
        style={dot && !active ? { background: dot, borderColor: dot } : undefined}
      />
      <span className="flex-1 truncate">{children}</span>
      {count !== undefined && <span className="font-mono text-[11px] text-muted">{count}</span>}
    </button>
  )
}

function AlertPill({ v }) {
  const ok = v.buzzerStatus === 'ok' && v.telegramStatus === 'delivered'
  return (
    <span
      className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-medium uppercase ${
        ok ? 'bg-good-soft text-good' : 'bg-bad-soft text-bad'
      }`}
    >
      {ok ? 'Alert sent' : 'Alert issue'}
    </span>
  )
}

function EventCard({ v, active, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`card flex w-full gap-3 p-2.5 text-left transition hover:border-stone-300 ${
        active ? 'ring-2 ring-accent' : ''
      }`}
    >
      <Snapshot id={v.id} className="h-[72px] w-28 shrink-0 rounded-lg" />
      <div className="min-w-0 flex-1 py-0.5">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <span className="h-2 w-2 rounded-full" style={{ background: TYPE_COLORS[v.type] }} />
          {LABELS[v.type] ?? v.type}
        </p>
        <p className="mt-0.5 truncate text-xs text-muted">{formatDateTime(v.time)}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1 text-xs text-muted">
            <CameraIcon size={13} /> {v.camera}
          </span>
          <AlertPill v={v} />
        </div>
      </div>
    </button>
  )
}

function Field({ label, children }) {
  return (
    <div>
      <p className="label text-[10px] text-muted">{label}</p>
      <p className="mt-0.5 text-sm font-medium">{children}</p>
    </div>
  )
}

function Status({ ok, okText, badText }) {
  return <span className={ok ? 'text-good' : 'text-bad'}>{ok ? `✓ ${okText}` : `✕ ${badText}`}</span>
}

function EventDetail({ v, position, onPrev, onNext }) {
  const buzzerOk = v.buzzerStatus === 'ok'
  const telegramOk = v.telegramStatus === 'delivered'
  return (
    <section className="card order-first h-fit overflow-hidden lg:order-none">
      <div className="flex items-start justify-between gap-3 p-4">
        <div>
          <p className="text-base font-semibold">{LABELS[v.type] ?? v.type}</p>
          <p className="flex items-center gap-1 text-xs text-muted">
            <ClockIcon size={13} /> {formatDateTime(v.time)}
          </p>
        </div>
        <AlertPill v={v} />
      </div>

      <Snapshot id={v.id} className="aspect-video w-full" />

      {/* Previous / next, like a video player */}
      <div className="flex items-center justify-center gap-4 border-b border-line py-2 font-mono text-xs text-muted">
        <button onClick={onPrev} className="rounded px-2 py-1 hover:bg-page" aria-label="Previous event">
          ‹ Prev
        </button>
        <span>{position}</span>
        <button onClick={onNext} className="rounded px-2 py-1 hover:bg-page" aria-label="Next event">
          Next ›
        </button>
      </div>

      <div className="grid grid-cols-2 gap-4 p-4">
        <Field label="Violation">{LABELS[v.type] ?? v.type}</Field>
        <Field label="Camera">{v.camera}</Field>
        <Field label="Confidence">{(v.confidence * 100).toFixed(0)}%</Field>
        <Field label="Alert latency">
          {typeof v.alertLatency === 'number' ? `${v.alertLatency.toFixed(1)} s` : '–'}
        </Field>
        <Field label="Buzzer (tier 1)">
          <Status ok={buzzerOk} okText="Sounded" badText="Failed" />
        </Field>
        <Field label="Telegram (tier 2)">
          <Status ok={telegramOk} okText="Delivered" badText="Failed" />
        </Field>
      </div>

      {/* What happened, step by step */}
      <div className="border-t border-line p-4">
        <p className="label mb-3">Alert timeline</p>
        <ol className="space-y-3 border-l border-line pl-4 text-sm">
          <TimelineItem ok>Violation confirmed by the persistence rule</TimelineItem>
          <TimelineItem ok={buzzerOk}>{buzzerOk ? 'On-site buzzer sounded' : 'Buzzer could not be reached'}</TimelineItem>
          <TimelineItem ok={telegramOk}>
            {telegramOk ? 'Telegram alert with snapshot delivered' : 'Telegram alert failed'}
            {typeof v.alertLatency === 'number' && (
              <span className="text-muted"> · {v.alertLatency.toFixed(1)} s after detection</span>
            )}
          </TimelineItem>
        </ol>
        <p className="mt-4 font-mono text-[10px] text-muted">Record ID {v.id}</p>
      </div>
    </section>
  )
}

function TimelineItem({ ok, children }) {
  return (
    <li className="relative">
      <span
        className={`absolute top-1.5 -left-[21px] h-2.5 w-2.5 rounded-full ring-4 ring-white ${
          ok ? 'bg-good' : 'bg-bad'
        }`}
      />
      {children}
    </li>
  )
}
