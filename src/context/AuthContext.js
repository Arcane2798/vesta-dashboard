// AuthContext.js
// A shared "box" that holds who is logged in. AuthProvider.jsx fills it.
// Any component can call useAuth() to get { user, checking }.
import { createContext, useContext } from 'react'

export const AuthContext = createContext(null)

export function useAuth() {
  return useContext(AuthContext)
}
