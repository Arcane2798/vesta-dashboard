// Snapshot.jsx
// Shows the photo of a violation. The photo is only downloaded once it scrolls into view,
// so a long list of events does not download hundreds of photos at once.
import { useEffect, useRef, useState } from 'react'
import { useSnapshot } from '../hooks/useSnapshot'
import { CameraIcon } from './Icons'

export default function Snapshot({ id, className = '' }) {
  const box = useRef(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true)
        observer.disconnect()
      }
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const { loading, image } = useSnapshot(id, visible)

  return (
    <div ref={box} className={`relative overflow-hidden bg-stone-800 ${className}`}>
      {image ? (
        <img src={image} alt="Violation snapshot" className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-stone-500">
          {loading ? <span className="font-mono text-[10px]">Loading…</span> : <CameraIcon />}
        </div>
      )}
    </div>
  )
}
