// useSnapshot.js
// Loads the photo of one violation from the "snapshots" collection (same ID as the violation).
// Photos are remembered in `cache`, so each one is downloaded only once.
import { useEffect, useState } from 'react'
import { doc, getDoc } from 'firebase/firestore'
import { db } from '../firebase'

const cache = new Map() // violation ID -> image (data URL) or null if there is no photo

// enabled = false means "don't download yet" (used to load thumbnails only when visible)
export function useSnapshot(id, enabled = true) {
  const [result, setResult] = useState(null) // { id, image }

  useEffect(() => {
    if (!enabled || !id || cache.has(id)) return
    let cancelled = false
    getDoc(doc(db, 'snapshots', id))
      .then((snap) => (snap.exists() ? snap.data().image : null))
      .catch(() => null)
      .then((image) => {
        cache.set(id, image)
        if (!cancelled) setResult({ id, image })
      })
    return () => {
      cancelled = true
    }
  }, [id, enabled])

  if (cache.has(id)) return { loading: false, image: cache.get(id) }
  if (result?.id === id) return { loading: false, image: result.image }
  return { loading: true, image: null }
}
