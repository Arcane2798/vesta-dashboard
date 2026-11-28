// AuthProvider.jsx
// Watches Firebase to see who is logged in, and puts that into AuthContext
// so every page can ask "is someone logged in?"
import { useEffect, useState } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import { auth } from '../firebase'
import { AuthContext } from './AuthContext'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null) // the logged-in user, or null
  const [checking, setChecking] = useState(true) // true while Firebase is still checking

  useEffect(() => {
    // Firebase calls this every time someone logs in or out
    const stop = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser)
      setChecking(false)
    })
    return stop // stop listening when the app closes
  }, [])

  return (
    <AuthContext.Provider value={{ user, checking }}>
      {children}
    </AuthContext.Provider>
  )
}
