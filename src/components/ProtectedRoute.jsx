// ProtectedRoute.jsx
// A "guard" around pages: if nobody is logged in, send them to /login.
import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function ProtectedRoute({ children }) {
  const { user, checking } = useAuth()

  if (checking) {
    return <p className="p-8 text-gray-500">Loading...</p>
  }
  if (!user) {
    return <Navigate to="/login" replace />
  }
  return children
}
