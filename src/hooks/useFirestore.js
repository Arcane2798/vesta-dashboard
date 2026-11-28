// useFirestore.js
// "Hooks" that read data from Firestore and keep it up to date LIVE.
// When the Python program adds a new violation, the dashboard updates by itself.
import { useEffect, useState } from 'react'
import { collection, doc, onSnapshot, orderBy, query, Timestamp, where } from 'firebase/firestore'
import { db } from '../firebase'
import { daysAgo } from '../utils/stats'

// Get all violations from the last `days` days, newest first.
export function useViolations(days) {
  // We remember which "days" the data belongs to, so we know when it is still loading.
  const [result, setResult] = useState({ days: null, list: [], error: null })

  useEffect(() => {
    const start = Timestamp.fromDate(daysAgo(days - 1)) // midnight, (days - 1) days ago
    const q = query(
      collection(db, 'violations'),
      where('time', '>=', start),
      orderBy('time', 'desc'),
    )

    // onSnapshot = "tell me now, and again every time this data changes"
    const stop = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => {
          const data = d.data()
          return {
            id: d.id,
            ...data,
            time: data.time.toDate(), // Firestore Timestamp -> normal JavaScript Date
          }
        })
        setResult({ days, list, error: null })
      },
      (error) =>
        setResult({
          days,
          list: [],
          // A Google account that is not on the allowed list in firestore.rules ends up here
          error:
            error.code === 'permission-denied'
              ? 'this account is not allowed to view VESTA data. Log out (bottom-left) and sign in with an authorised account.'
              : error.message,
        }),
    )
    return stop // stop listening when the page closes
  }, [days])

  return {
    violations: result.list,
    loading: result.days !== days,
    error: result.error,
  }
}

// Read one document (for example system/status) and keep it live.
function useLiveDoc(path) {
  const [data, setData] = useState(null)
  useEffect(() => {
    const stop = onSnapshot(
      doc(db, path),
      (snap) => setData(snap.exists() ? snap.data() : null),
      () => setData(null),
    )
    return stop
  }, [path])
  return data
}

// The heartbeat written by the Python detection program
export function useSystemStatus() {
  return useLiveDoc('system/status')
}

// The alert settings (persistence, cooldown, confidence)
export function useSettings() {
  return useLiveDoc('system/settings')
}
