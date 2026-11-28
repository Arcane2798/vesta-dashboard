// DEMO MODE ONLY. A tiny in-memory stand-in for 'firebase/firestore' with fake VESTA data.
// It supports exactly what the dashboard uses: collection/doc/query/where/orderBy,
// onSnapshot (live updates), getDoc, setDoc, Timestamp and serverTimestamp.

export class Timestamp {
  constructor(date) {
    this._d = new Date(date)
  }
  static fromDate(date) {
    return new Timestamp(date)
  }
  static now() {
    return new Timestamp(new Date())
  }
  toDate() {
    return new Date(this._d)
  }
}

export const serverTimestamp = () => Timestamp.now()
export const getFirestore = () => ({ demo: true })

// ---------- fake data ----------
let seed = 7
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
const pick = (arr) => arr[Math.floor(rand() * arr.length)]

const violations = new Map()
let nextId = 1

function makeViolation(time) {
  const id = `demo${String(nextId++).padStart(4, '0')}`
  const type = rand() < 0.55 ? 'no helmet' : 'no vest'
  violations.set(id, {
    time: Timestamp.fromDate(time),
    camera: pick(['Webcam', 'Factory video 1', 'Factory video 2']),
    type,
    confidence: Math.round((0.55 + rand() * 0.4) * 100) / 100,
    buzzerStatus: rand() < 0.95 ? 'ok' : 'failed',
    telegramStatus: rand() < 0.92 ? 'delivered' : 'failed',
    alertLatency: Math.round((2.1 + rand() * 1.6) * 10) / 10,
    hasSnapshot: true,
    fake: true,
  })
  return id
}

// ~90 violations spread over the last 30 days, mostly during working hours
for (let i = 0; i < 90; i++) {
  const t = new Date()
  t.setDate(t.getDate() - Math.floor(rand() * 30))
  t.setHours(8 + Math.floor(rand() * 10), Math.floor(rand() * 60), Math.floor(rand() * 60))
  if (t > new Date()) t.setDate(t.getDate() - 1)
  makeViolation(t)
}

const docs = new Map([
  ['system/status', { lastSeen: Timestamp.now(), camera: 'Webcam', fps: 19.4, esp32Online: true }],
])

// A fake "camera frame": a warehouse-like scene, one worker and an orange detection box
function snapshotSvg(id, v) {
  const n = Number(id.replace(/\D/g, '')) || 1
  const x = 140 + ((n * 53) % 200) // where the worker stands
  const helmet = v.type !== 'no helmet' // draw a yellow hard hat unless it is a no-hard-hat event
  const vest = v.type !== 'no vest'
  const shelves = [0, 1, 2, 3]
    .map((i) => `<rect x="${20 + i * 120}" y="40" width="90" height="150" fill="#3b3f46"/>
<rect x="${20 + i * 120}" y="80" width="90" height="4" fill="#565b64"/>
<rect x="${20 + i * 120}" y="125" width="90" height="4" fill="#565b64"/>
<rect x="${28 + i * 120}" y="55" width="30" height="24" fill="#8a6f4d"/>
<rect x="${64 + i * 120}" y="100" width="34" height="24" fill="#7c6444"/>`)
    .join('')
  const d = v.time.toDate()
  const p = (x) => String(x).padStart(2, '0')
  const time = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="270" viewBox="0 0 480 270">
<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2d33"/><stop offset="1" stop-color="#4a4e55"/></linearGradient></defs>
<rect width="480" height="270" fill="url(#g)"/>
<polygon points="0,190 480,190 480,270 0,270" fill="#5b5f66"/>
<path d="M0 230 H480 M0 255 H480" stroke="#f5c84c" stroke-width="3" stroke-dasharray="20 14"/>
${shelves}
<g transform="translate(${x},0)">
  <circle cx="20" cy="120" r="11" fill="#d9b38c"/>
  ${helmet ? '<path d="M7 117 a13 13 0 0 1 26 0 z" fill="#f5c84c"/>' : '<path d="M9 116 a11 9 0 0 1 22 0 z" fill="#2b2118"/>'}
  <rect x="6" y="132" width="28" height="44" rx="6" fill="${vest ? '#d6ff3d' : '#4a6fa5'}"/>
  ${vest ? '<rect x="6" y="150" width="28" height="4" fill="#d9d9d9"/>' : ''}
  <rect x="9" y="176" width="9" height="34" fill="#2d3340"/><rect x="22" y="176" width="9" height="34" fill="#2d3340"/>
  <rect x="-8" y="100" width="56" height="116" fill="none" stroke="#f2551d" stroke-width="2.5"/>
  <rect x="-8" y="84" width="${v.type === 'no helmet' ? 112 : 88}" height="16" fill="#f2551d"/>
  <text x="-4" y="96" fill="#fff" font-family="Consolas,monospace" font-size="11">${v.type} ${v.confidence.toFixed(2)}</text>
</g>
<rect width="480" height="24" fill="#000" opacity="0.45"/>
<circle cx="14" cy="12" r="4" fill="#e5484d"/>
<text x="24" y="16" fill="#fff" font-family="Consolas,monospace" font-size="11">REC · ${v.camera.toUpperCase()}</text>
<text x="468" y="16" fill="#fff" font-family="Consolas,monospace" font-size="11" text-anchor="end">${time}</text>
<text x="468" y="262" fill="#ffffff99" font-family="Consolas,monospace" font-size="10" text-anchor="end">DEMO DATA</text>
</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

// ---------- live listeners ----------
const listeners = new Set()
function notify() {
  for (const l of listeners) l.run()
}

// every 20 s: refresh the heartbeat; now and then add a new violation (shows live updates)
setInterval(() => {
  docs.set('system/status', { ...docs.get('system/status'), lastSeen: Timestamp.now(), fps: Math.round((18 + rand() * 3) * 10) / 10 })
  if (rand() < 0.35) makeViolation(new Date())
  notify()
}, 20000)

// ---------- API ----------
export const collection = (_db, name) => ({ kind: 'collection', name })
export const doc = (_db, path, id) => ({ kind: 'doc', path: id ? `${path}/${id}` : path })
export const where = (field, op, value) => ({ kind: 'where', field, op, value })
export const orderBy = (field, dir = 'asc') => ({ kind: 'orderBy', field, dir })
export const query = (col, ...parts) => ({ kind: 'query', name: col.name, parts })

function docSnap(path) {
  const [col, id] = path.split('/')
  const data = col === 'snapshots'
    ? violations.has(id) ? { image: snapshotSvg(id, violations.get(id)) } : undefined
    : docs.get(path)
  return { id, exists: () => data !== undefined, data: () => data }
}

function runQuery(q) {
  let rows = [...violations.entries()].map(([id, data]) => ({ id, data: () => data }))
  for (const p of q.parts) {
    if (p.kind === 'where' && p.op === '>=') {
      rows = rows.filter((r) => r.data()[p.field].toDate() >= p.value.toDate())
    }
    if (p.kind === 'orderBy') {
      const s = p.dir === 'desc' ? -1 : 1
      rows.sort((a, b) => s * (a.data()[p.field].toDate() - b.data()[p.field].toDate()))
    }
  }
  return { docs: rows }
}

export function onSnapshot(target, onNext) {
  const l = { run: () => onNext(target.kind === 'doc' ? docSnap(target.path) : runQuery(target)) }
  listeners.add(l)
  setTimeout(l.run, 200)
  return () => listeners.delete(l)
}

export async function getDoc(ref) {
  await new Promise((r) => setTimeout(r, 200))
  return docSnap(ref.path)
}

export async function setDoc(ref, data, options) {
  await new Promise((r) => setTimeout(r, 200))
  docs.set(ref.path, options?.merge ? { ...docs.get(ref.path), ...data } : data)
  notify()
}
