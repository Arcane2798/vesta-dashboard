// stats.js
// Small helper functions that turn a list of violations into numbers for the charts.
// Each violation looks like:
// { id, time (Date), camera, type ('no helmet' or 'no vest'), confidence,
//   buzzerStatus ('ok' or 'failed'), telegramStatus ('delivered' or 'failed'), alertLatency (seconds) }

export const TYPES = ['no helmet', 'no vest']

// The words shown on screen for each type (the database uses the YOLO class names)
export const LABELS = { 'no helmet': 'No hard hat', 'no vest': 'No vest' }

// Midnight (00:00) of the day that was `n` days ago. daysAgo(0) = today at 00:00.
export function daysAgo(n) {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - n)
  return d
}

export function formatDateTime(date) {
  return date.toLocaleString('en-MY', { dateStyle: 'medium', timeStyle: 'medium' })
}

function sameDay(a, b) {
  return a.toDateString() === b.toDateString()
}

// The numbers for the cards at the top of the Overview page
export function getSummary(violations) {
  const today = new Date()
  const todays = violations.filter((v) => sameDay(v.time, today))
  const fullyDelivered = violations.filter(
    (v) => v.buzzerStatus === 'ok' && v.telegramStatus === 'delivered',
  ).length
  const latencies = violations.map((v) => v.alertLatency).filter((x) => typeof x === 'number')

  return {
    total: violations.length,
    today: todays.length,
    todayNoHelmet: todays.filter((v) => v.type === 'no helmet').length,
    todayNoVest: todays.filter((v) => v.type === 'no vest').length,
    // percentage of alerts where BOTH the buzzer and Telegram worked
    successRate: violations.length ? (fullyDelivered / violations.length) * 100 : null,
    avgLatency: latencies.length ? latencies.reduce((a, b) => a + b, 0) / latencies.length : null,
  }
}

// How many violations of each type happened on each of the last `days` days (for the line chart)
export function countByDay(violations, days) {
  const labels = []
  const counts = { 'no helmet': [], 'no vest': [] }
  for (let i = days - 1; i >= 0; i--) {
    const day = daysAgo(i)
    labels.push(day.toLocaleDateString('en-MY', { day: 'numeric', month: 'short' }))
    for (const type of TYPES) {
      counts[type].push(violations.filter((v) => v.type === type && sameDay(v.time, day)).length)
    }
  }
  return { labels, counts }
}

// Split violations into "this period" (the last `days` days) and "the period before"
export function splitPeriods(violations, days) {
  const start = daysAgo(days - 1)
  return {
    current: violations.filter((v) => v.time >= start),
    previous: violations.filter((v) => v.time < start),
  }
}

// Percentage change from `before` to `now`, or null if it cannot be worked out
export function percentChange(now, before) {
  if (now === null || before === null || before === 0) return null
  return ((now - before) / before) * 100
}

// The camera × day table for the heatmap: how many violations each camera had on each day
export function cameraDayMatrix(violations, days) {
  const cameras = [...new Set(violations.map((v) => v.camera))].sort()
  const dates = Array.from({ length: days }, (_, i) => daysAgo(days - 1 - i))
  const rows = cameras.map((camera) => ({
    camera,
    counts: dates.map(
      (day) => violations.filter((v) => v.camera === camera && sameDay(v.time, day)).length,
    ),
  }))
  return {
    labels: dates.map((d) => d.toLocaleDateString('en-MY', { day: 'numeric', month: 'short' })),
    rows,
  }
}

// How many violations per camera, split by type (for the Reports page)
export function countByCamera(violations) {
  const result = {}
  for (const v of violations) {
    result[v.camera] ??= { 'no helmet': 0, 'no vest': 0 }
    result[v.camera][v.type] = (result[v.camera][v.type] ?? 0) + 1
  }
  return Object.entries(result).sort(([a], [b]) => a.localeCompare(b))
}

// How many violations happened in each hour of the day, 0 to 23 (for the bar chart)
export function countByHour(violations) {
  const counts = Array.from({ length: 24 }, () => 0)
  for (const v of violations) counts[v.time.getHours()]++
  return counts
}

// Turn the violations into a CSV file (opens in Excel)
export function toCsv(violations) {
  const header = [
    'Date and time',
    'Camera',
    'Violation',
    'Confidence',
    'Buzzer',
    'Telegram',
    'Alert latency (s)',
  ]
  const rows = violations.map((v) => [
    formatDateTime(v.time),
    v.camera,
    LABELS[v.type] ?? v.type,
    v.confidence.toFixed(2),
    v.buzzerStatus,
    v.telegramStatus,
    v.alertLatency ?? '',
  ])
  // Put quotes around every value so commas inside values do not break the file
  return [header, ...rows]
    .map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(','))
    .join('\n')
}
