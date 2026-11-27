import { useState, useEffect } from 'react'
import {
  LayoutDashboard,
  Terminal,
  Package,
  Archive,
  Settings,
  Sliders,
  HelpCircle,
  FolderOpen,
  Users,
  FileText,
  PanelLeftClose,
  PanelLeftOpen
} from 'lucide-react'
import useServerStore from '../../stores/serverStore'

const navItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'players', label: 'Players', icon: Users },
  { id: 'console', label: 'Console', icon: Terminal },
  { id: 'files', label: 'Files', icon: FolderOpen },
  { id: 'mods', label: 'Mods', icon: Package },
  { id: 'backups', label: 'Backups', icon: Archive },
  { id: 'logs', label: 'Logs', icon: FileText },
  { id: 'properties', label: 'Server Properties', icon: Sliders },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'faq', label: 'Help / FAQ', icon: HelpCircle }
]

function getStatusDotClass(status) {
  if (status === 'online') return 'online'
  if (status === 'starting' || status === 'stopping') return 'transitional'
  if (status === 'crashed') return 'crashed'
  return 'offline'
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

function formatServerType(type) {
  if (!type) return ''
  return type.charAt(0).toUpperCase() + type.slice(1)
}

function Sidebar({ activePage, onNavigate, collapsed = false, onToggleCollapse, settings: propSettings }) {
  const status = useServerStore(state => state.status)
  const [localSettings, setLocalSettings] = useState(propSettings || null)

  useEffect(() => {
    if (propSettings) {
      setLocalSettings(propSettings)
      return
    }
    window.api?.settings?.get?.().then(s => {
      if (s) setLocalSettings(s)
    }).catch(() => {})
  }, [propSettings])

  const serverName = localSettings?.serverName || 'Craftly'
  const serverMeta = [
    formatServerType(localSettings?.serverType),
    localSettings?.serverVersion
  ].filter(Boolean).join(' ')
  const statusDotClass = getStatusDotClass(status)
  const statusLabel = getStatusLabel(status)

  return (
    <aside
      className={`sidebar ${collapsed ? 'collapsed' : ''}`}
      role="navigation"
      aria-label="Main navigation"
    >
      <div className="sidebar-header">
        {!collapsed && (
          <div
            className="sidebar-server-info"
            title={`${serverName}${serverMeta ? ` (${serverMeta})` : ''} — ${statusLabel}`}
          >
            <span
              className={`sidebar-status-dot ${statusDotClass}`}
              role="status"
              aria-label={`Server ${statusLabel}`}
            />
            <div className="sidebar-server-text">
              <span className="sidebar-brand-name">{serverName}</span>
              {serverMeta && <span className="sidebar-server-meta">{serverMeta}</span>}
            </div>
          </div>
        )}

        <button
          type="button"
          className="sidebar-collapse-btn"
          onClick={onToggleCollapse}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
        >
          {collapsed ? (
            <PanelLeftOpen size={16} strokeWidth={1.5} />
          ) : (
            <PanelLeftClose size={16} strokeWidth={1.5} />
          )}
        </button>
      </div>

      <nav className="sidebar-nav" aria-label="Page navigation">
        {navItems.map(item => {
          const Icon = item.icon
          const isActive = activePage === item.id
          return (
            <button
              key={item.id}
              type="button"
              className={`sidebar-item ${isActive ? 'active' : ''}`}
              onClick={() => onNavigate(item.id)}
              title={collapsed ? item.label : undefined}
              aria-current={isActive ? 'page' : undefined}
              aria-label={`Navigate to ${item.label}`}
            >
              <Icon size={16} strokeWidth={1.5} className="sidebar-item-icon" />
              {!collapsed && <span className="sidebar-item-label">{item.label}</span>}
            </button>
          )
        })}
      </nav>

      <div className="sidebar-footer">
        <span className="sidebar-version" title="Craftly v1.0.0">
          {collapsed ? 'v1.0' : 'v1.0.0'}
        </span>
        {collapsed && (
          <span
            className={`sidebar-status-dot ${statusDotClass}`}
            title={`Server ${statusLabel}`}
            aria-label={`Server ${statusLabel}`}
          />
        )}
      </div>
    </aside>
  )
}

export default Sidebar
