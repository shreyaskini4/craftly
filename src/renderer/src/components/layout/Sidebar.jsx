import { LayoutDashboard, Terminal, Package, Archive, Settings, Sliders, HelpCircle, FolderOpen, Users, FileText, Server } from 'lucide-react'
import useServerStore from '../../stores/serverStore'

const navItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'players', label: 'Players', icon: Users },
  { id: 'console', label: 'Terminal', icon: Terminal },
  { id: 'files', label: 'Files', icon: FolderOpen },
  { id: 'mods', label: 'Mods', icon: Package },
  { id: 'backups', label: 'Backups', icon: Archive },
  { id: 'logs', label: 'Logs', icon: FileText },
  { id: 'properties', label: 'Server Properties', icon: Sliders },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'faq', label: 'Help / FAQ', icon: HelpCircle }
]

function getStatusClass(status) {
  if (status === 'starting' || status === 'stopping') return 'transitional'
  if (status === 'crashed') return 'crashed'
  return status || 'offline'
}

function getStatusLabel(status) {
  switch (status) {
    case 'online': return 'Online'
    case 'starting': return 'Starting'
    case 'stopping': return 'Stopping'
    case 'crashed': return 'Crashed'
    default: return 'Offline'
  }
}

function Sidebar({ activePage, onNavigate }) {
  const status = useServerStore(state => state.status)
  const isOnline = status === 'online'
  const isTransitional = status === 'starting' || status === 'stopping'
  const isCrashed = status === 'crashed'
  const statusClass = getStatusClass(status)

  return (
    <aside className="sidebar" role="navigation" aria-label="Main navigation">
      <div className="sidebar-header">
        <div className="titlebar-drag" />
        <div className="sidebar-brand">
          <div className="sidebar-brand-mark">
            <Server size={15} />
          </div>
          <span className="sidebar-brand-name">Craftly</span>
          <span className="sidebar-version-pill">v1.0</span>
        </div>
      </div>

      <nav className="sidebar-nav" aria-label="Page navigation">
        {navItems.map(item => {
          const Icon = item.icon
          const isActive = activePage === item.id
          return (
            <button
              key={item.id}
              className={`sidebar-item ${isActive ? 'active' : ''}`}
              onClick={() => onNavigate(item.id)}
              aria-current={isActive ? 'page' : undefined}
              aria-label={`Navigate to ${item.label}`}
            >
              <Icon size={16} className="sidebar-item-icon" />
              <span className="sidebar-item-label">{item.label}</span>
            </button>
          )
        })}
      </nav>

      <div className="sidebar-footer">
        <div className={`sidebar-status-pill ${statusClass}`} role="status" aria-live="polite">
          <div className={`status-dot ${isOnline ? 'online' : ''} ${isTransitional ? 'transitional' : ''} ${isCrashed ? 'crashed' : ''}`} />
          <div className="sidebar-status-meta">
            <span className="sidebar-status-title">Server {getStatusLabel(status)}</span>
          </div>
        </div>
      </div>
    </aside>
  )
}

export default Sidebar
