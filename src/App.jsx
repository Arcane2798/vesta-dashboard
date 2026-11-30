// App.jsx
// The "map" of the website: which page to show for which address.
import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './context/AuthProvider'
import Layout from './components/Layout'
import LoginPage from './pages/LoginPage'
import OverviewPage from './pages/OverviewPage'
import ViolationsPage from './pages/ViolationsPage'
import SettingsPage from './pages/SettingsPage'

// Loaded only when opened, because the model runtime (ONNX Runtime Web) is large
const InferencePage = lazy(() => import('./pages/InferencePage'))

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          {/* Every page inside Layout gets the sidebar and top bar, and needs a login */}
          <Route element={<Layout />}>
            <Route path="/" element={<OverviewPage />} />
            <Route path="/violations" element={<ViolationsPage />} />
            {/* The old Reports page is now the "Generate report" button on the Overview */}
            <Route path="/reports" element={<Navigate to="/" replace />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route
              path="/detect"
              element={
                <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
                  <InferencePage />
                </Suspense>
              }
            />
          </Route>
          {/* Any unknown address goes back to the Overview */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
