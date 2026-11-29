// Layout.jsx
// The frame around every page after logging in:
// a dark icon sidebar on the left, a top bar with the LIVE status, and the page itself.
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { signOut } from 'firebase/auth'
import { auth } from '../firebase'
import { useAuth } from '../context/AuthContext'
import ProtectedRoute from './ProtectedRoute'
import LiveIndicator from './LiveIndicator'
import LiveToast from './LiveToast'
import Logo from './Logo'
import { DetectIcon, EventsIcon, LogoutIcon, OverviewIcon, ReportsIcon, SettingsIcon } from './Icons'

const PAGES = [
  { to: '/', label: 'Overview', Icon: OverviewIcon },
  { to: '/violations', label: 'Events', Icon: EventsIcon },
  { to: '/reports', label: 'Reports', Icon: ReportsIcon },
  { to: '/detect', label: 'Detect', Icon: DetectIcon },
  { to: '/settings', label: 'Settings', Icon: SettingsIcon },
]

function Sidebar() {
  const { user } = useAuth()
  const iconClass = ({ isActive }) =>
    `flex h-10 w-10 items-center justify-center rounded-lg transition ${
      isActive ? 'bg-accent text-white' : 'text-stone-400 hover:bg-white/10 hover:text-white'
    }`

  return (
    <aside className="sticky top-0 flex h-screen w-14 shrink-0 flex-col items-center gap-2 bg-ink py-4 sm:w-16">
      {/* Logo */}
      <div className="mb-4">
        <Logo size={38} />
      </div>
      {PAGES.map(({ to, label, Icon }) => (
        <NavLink key={to} to={to} end title={label} aria-label={label} className={iconClass}>
          <Icon />
        </NavLink>
      ))}
      {/* Log out, at the bottom */}
      <button
        onClick={() => signOut(auth)}
        title={`Log out (${user?.email ?? ''})`}
        aria-label="Log out"
        className="mt-auto flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-stone-300 hover:bg-white/20 hover:text-white"
      >
        <LogoutIcon size={18} />
      </button>
    </aside>
  )
}

function TopBar() {
  const { pathname } = useLocation()
  const tabClass = ({ isActive }) =>
    `whitespace-nowrap py-1 text-sm ${isActive ? 'font-semibold text-ink' : 'text-muted hover:text-ink'}`

  return (
    <header className="sticky top-0 z-30 flex items-center gap-6 border-b border-line bg-white/90 px-4 py-3 backdrop-blur sm:px-6">
      <span className="text-[15px] font-bold tracking-tight">
        VESTA<span className="text-accent">.</span>
      </span>
      {/* Page tabs (hidden on phones, where the sidebar is enough) */}
      <nav className="hidden items-center gap-5 md:flex">
        {PAGES.map(({ to, label }) => (
          <NavLink key={to} to={to} end className={tabClass}>
            {label}
          </NavLink>
        ))}
      </nav>
      <span className="text-sm font-semibold md:hidden">
        {PAGES.find((p) => p.to === pathname)?.label}
      </span>
      <div className="ml-auto">
        <LiveIndicator />
      </div>
    </header>
  )
}

export default function Layout() {
  return (
    <ProtectedRoute>
      <div className="flex min-h-screen">
        <Sidebar />
        <div className="min-w-0 flex-1">
          <TopBar />
          <main className="mx-auto max-w-[1440px] p-4 sm:p-6">
            <Outlet /> {/* the current page appears here */}
          </main>
        </div>
      </div>
      <LiveToast />
    </ProtectedRoute>
  )
}
