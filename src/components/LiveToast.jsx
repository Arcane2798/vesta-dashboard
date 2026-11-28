// LiveToast.jsx
// A small card that slides in at the top right when a NEW violation arrives,
// like "● NO HARD HAT · WEBCAM / Violation detected — 87% confidence / ✓ Telegram alert delivered".
import { useEffect, useRef, useState } from 'react'
import { useViolations } from '../hooks/useFirestore'
import { LABELS } from '../utils/stats'

export default function LiveToast() {
  const { violations, loading } = useViolations(1) // today only
  const seen = useRef(null) // IDs we have already seen (null = first load not done yet)
  const [toast, setToast] = useState(null)

  useEffect(() => {
    if (loading) return
    // The first time, just remember what is already there (no pop-up for old violations)
    if (seen.current === null) {
      seen.current = new Set(violations.map((v) => v.id))
      return
    }
    const fresh = violations.find((v) => !seen.current.has(v.id))
    for (const v of violations) seen.current.add(v.id)
    if (fresh) setToast(fresh)
  }, [violations, loading])

  // Hide the card again after 8 seconds
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 8000)
    return () => clearTimeout(timer)
  }, [toast])

  if (!toast) return null
  const delivered = toast.telegramStatus === 'delivered'

  return (
    <div
      role="status"
      className="fixed top-16 right-4 z-50 w-[min(340px,calc(100vw-2rem))] rounded-xl border border-line bg-white p-4 shadow-xl"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="label flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-accent" />
          {LABELS[toast.type] ?? toast.type} · {toast.camera}
        </p>
        <button onClick={() => setToast(null)} aria-label="Close" className="text-muted hover:text-ink">
          ✕
        </button>
      </div>
      <p className="mt-1 font-semibold">
        Violation detected — {(toast.confidence * 100).toFixed(0)}% confidence
      </p>
      <p className={`mt-1 font-mono text-xs ${delivered ? 'text-good' : 'text-bad'}`}>
        {delivered ? '✓ Telegram alert delivered' : '✕ Telegram alert failed'}
        {toast.buzzerStatus === 'ok' ? ' · buzzer sounded' : ' · buzzer failed'}
      </p>
    </div>
  )
}
