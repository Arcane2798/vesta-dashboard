// SettingsPage.jsx
// Lets the safety officer change the alert rules. They are saved in Firestore (system/settings),
// and the Python detection program reads them from there.
import { useState } from 'react'
import { doc, serverTimestamp, setDoc } from 'firebase/firestore'
import { db } from '../firebase'
import { useSettings } from '../hooks/useFirestore'

// Used when no settings have been saved yet
const DEFAULTS = {
  confidence: 0.5,
  persistenceSeconds: 2,
  persistencePercent: 70,
  cooldownSeconds: 60,
}

// One row of the form: label + explanation on the left, number box on the right
function Field({ label, help, unit, value, onChange, step, min, max }) {
  return (
    <div className="flex flex-col gap-3 border-b border-line py-5 last:border-b-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="max-w-md">
        <p className="font-medium">{label}</p>
        <p className="mt-0.5 text-sm text-muted">{help}</p>
      </div>
      <div className="flex items-center gap-2">
        <input
          type="number"
          step={step}
          min={min}
          max={max}
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-28 rounded-lg border border-line px-3 py-2 text-right font-mono text-sm focus:border-accent focus:outline-none"
        />
        <span className="w-8 font-mono text-xs text-muted">{unit}</span>
      </div>
    </div>
  )
}

function SettingsForm({ initial }) {
  const [form, setForm] = useState(initial)
  const [message, setMessage] = useState(null) // { ok, text }

  const update = (key) => (value) => setForm({ ...form, [key]: value })

  async function handleSave(e) {
    e.preventDefault()
    setMessage({ ok: true, text: 'Saving…' })
    try {
      await setDoc(
        doc(db, 'system/settings'),
        {
          confidence: Number(form.confidence),
          persistenceSeconds: Number(form.persistenceSeconds),
          persistencePercent: Number(form.persistencePercent),
          cooldownSeconds: Number(form.cooldownSeconds),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      )
      setMessage({ ok: true, text: '✓ Saved. The detection program will use the new values.' })
    } catch (err) {
      setMessage({ ok: false, text: `Could not save: ${err.message}` })
    }
  }

  return (
    <form onSubmit={handleSave} className="card max-w-3xl px-5">
      <p className="label pt-5">Detection</p>
      <Field
        label="Confidence threshold"
        help="Detections with a lower confidence than this are ignored (0 to 1)."
        value={form.confidence}
        onChange={update('confidence')}
        step="0.05"
        min="0.05"
        max="0.95"
      />
      <p className="label pt-5">Alert rules</p>
      <Field
        label="Persistence window"
        help="How long a violation must be watched before an alert is raised."
        unit="s"
        value={form.persistenceSeconds}
        onChange={update('persistenceSeconds')}
        step="0.5"
        min="0.5"
        max="10"
      />
      <Field
        label="Persistence percentage"
        help="The violation must be seen in at least this share of frames in the window."
        unit="%"
        value={form.persistencePercent}
        onChange={update('persistencePercent')}
        step="5"
        min="10"
        max="100"
      />
      <Field
        label="Cooldown"
        help="After an alert, the same violation type is not alerted again for this long."
        unit="s"
        value={form.cooldownSeconds}
        onChange={update('cooldownSeconds')}
        step="5"
        min="0"
        max="600"
      />
      <div className="flex flex-wrap items-center gap-4 border-t border-line py-4">
        <button
          type="submit"
          className="rounded-lg bg-accent px-5 py-2 text-sm font-semibold text-white hover:brightness-110"
        >
          Save settings
        </button>
        {message && (
          <p className={`text-sm ${message.ok ? 'text-good' : 'text-bad'}`}>{message.text}</p>
        )}
      </div>
    </form>
  )
}

export default function SettingsPage() {
  const settings = useSettings()
  const initial = { ...DEFAULTS, ...settings }
  delete initial.updatedAt

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Settings</h1>
        <p className="text-sm text-muted">Alert rules used by the detection program on the laptop.</p>
      </div>
      {/* "key" makes the form refill itself when the saved settings change */}
      <SettingsForm key={JSON.stringify(initial)} initial={initial} />
    </div>
  )
}
