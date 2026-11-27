import { NavLink } from 'react-router-dom'
import { BarChart3, Search, Home, Settings, Sparkles, FileText, Gamepad2 } from 'lucide-react'

const navItems = [
  { to: '/', icon: Home, label: '首页' },
  { to: '/search', icon: Search, label: '搜索' },
  { to: '/games', icon: Gamepad2, label: '游戏' },
  { to: '/ai-tutor', icon: Sparkles, label: 'AI导师' },
  { to: '/reading', icon: FileText, label: '阅读' },
  { to: '/analytics', icon: BarChart3, label: '分析' },
  { to: '/settings', icon: Settings, label: '设置' },
]

export default function Navbar() {
  const linkClass = ({ isActive }) => `flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-sm font-medium whitespace-nowrap motion-safe:transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
    isActive ? 'text-[var(--text-primary)] bg-[var(--surface-tertiary)]'
      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-tertiary)]'
  }`

  return (
    <nav
      aria-label="主导航"
      className="sticky top-0 z-50 border-b"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
      }}
    >
      <div className="max-w-4xl mx-auto px-4">
        <div className="flex items-center justify-between h-14">
          <NavLink to="/" end className="flex shrink-0 items-center gap-2.5 select-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]">
            <img
              src="/logo.png"
              alt=""
              className="w-8 h-8 rounded-lg object-contain"
              style={{ backgroundColor: 'var(--text-primary)' }}
            />
            <span lang="en" className="sr-only text-base min-[760px]:not-sr-only"
              style={{
                color: 'var(--text-primary)',
                fontFamily: 'var(--wm-brand-font, Georgia, "Times New Roman", serif)',
                fontWeight: 600,
                letterSpacing: 'calc(-0.025em + var(--wm-latin-spacing, 0em))',
              }}>WordMaster</span>
          </NavLink>

          <div className="flex min-w-0 items-center gap-0.5 overflow-x-auto py-1">
            {navItems.map(({ to, icon: Icon, label }) => (
              <NavLink key={to} to={to} end={to === '/'} className={linkClass} aria-label={label} title={label}>
                <Icon size={16} aria-hidden="true" className="shrink-0" /><span className="hidden min-[760px]:inline">{label}</span>
              </NavLink>
            ))}
          </div>
        </div>
      </div>
    </nav>
  )
}
