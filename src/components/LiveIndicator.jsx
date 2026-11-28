// LiveIndicator.jsx
// "● LIVE · WEBCAM · 19.4 FPS" in the top bar.
// The Python detection program updates system/status every few seconds (a "heartbeat").
// If we have not heard from it for 30 seconds, we show OFFLINE.
import { useEffect, useState } from 'react'
import { useSystemStatus } from '../hooks/useFirestore'

export default function LiveIndicator() {
  const status = useSystemStatus()
  const [now, setNow] = useState(() => Date.now())

  // Update "now" every 5 seconds so the indicator can turn OFFLINE by itself
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5000)
    return () => clearInterval(timer)
  }, [])

  const lastSeen = status?.lastSeen?.toDate()
  const online = lastSeen && now - lastSeen.getTime() < 30000
  const updated = lastSeen ? `Last update ${lastSeen.toLocaleTimeString()}` : 'No heartbeat yet'

  if (!online) {
    return (
      <span title={updated} className="label flex items-center gap-2 text-muted">
        <span className="h-2 w-2 rounded-full bg-stone-400" /> Offline
      </span>
    )
  }

  return (
    <div title={updated} className="label flex items-center gap-2 sm:gap-3">
      <span className="flex items-center gap-2">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-accent" />
        </span>
        <span className="text-accent">Live</span>
      </span>
      <span className="hidden sm:inline">· {status.camera}</span>
      <span className="hidden lg:inline">· {status.fps} FPS</span>
      <span
        className={`rounded-full px-2 py-0.5 ${
          status.esp32Online ? 'bg-good-soft text-good' : 'bg-bad-soft text-bad'
        }`}
      >
        Buzzer {status.esp32Online ? 'on' : 'off'}
      </span>
    </div>
  )
}
