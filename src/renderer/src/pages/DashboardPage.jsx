import { useState, useEffect } from 'react'
import { Play, Square, RotateCcw, Users, Activity, ArrowRight, Archive, AlertTriangle, Sliders, FolderOpen, Clock } from 'lucide-react'
import { toast } from 'sonner'
import useServerStore from '../stores/serverStore'
import useMonitorStore from '../stores/monitorStore'
import StatusBadge from '../components/common/StatusBadge'
import ImportServerModal from '../components/common/ImportServerModal'

function formatUptime(ms) {
  if (!ms || ms <= 0) return '00:00:00'
  const s = Math.floor(ms / 1000)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
}

function DashboardPage({ onNavigate }) {
  const { status, startTime, crashInfo } = useServerStore()
  const { players, tps, monitorError } = useMonitorStore()
  const initMonitorListeners = useMonitorStore(state => state.initListeners)
  const [uptime, setUptime] = useState(0)
  const [isImportModalOpen, setIsImportModalOpen] = useState(false)
  const [serverDir, setServerDir] = useState(null)
  const [loadingSettings, setLoadingSettings] = useState(true)
  const [settings, setSettings] = useState(null)
  const [versions, setVersions] = useState([])
  const [fetchingVersions, setFetchingVersions] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState(0)

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const s = await window.api.settings.get()
        setSettings(s)
        setServerDir(s.serverDir)
      } catch (e) {
        console.error(e)
      }
      setLoadingSettings(false)
    }
    fetchSettings()
  }, [])

  const updateSetting = async (key, value) => {
    try {
      await window.api.settings.set(key, value)
      setSettings(prev => ({ ...prev, [key]: value }))
    } catch (err) {
      toast.error(`Failed to save setting: ${err.message}`)
    }
  }

  const fetchVersions = async (type) => {
    setFetchingVersions(true)
    setVersions([])
    try {
      let result = []
      switch (type || settings?.serverType) {
        case 'vanilla':
          result = await window.api.versions.fetchVanilla()
          setVersions(result.map(v => v.id))
          break
        case 'paper':
          result = await window.api.versions.fetchPaper()
          setVersions(result)
          break
        case 'fabric':
          result = await window.api.versions.fetchFabric()
          setVersions(result.map(v => v.id))
          break
      }
      toast.success(`Found ${result.length} versions`)
    } catch (err) {
      toast.error(`Failed to fetch versions: ${err.message}`)
    }
    setFetchingVersions(false)
  }

  const handleImportSuccess = async () => {
    try {
      const s = await window.api.settings.get()
      setSettings(s)
      setServerDir(s.serverDir)
    } catch (e) {
      console.error(e)
    }
  }

  useEffect(() => {
    initMonitorListeners()
  }, [])

  useEffect(() => {
    if (status === 'online' && startTime) {
      const timer = setInterval(() => {
        setUptime(Date.now() - startTime)
      }, 1000)
      return () => clearInterval(timer)
    } else {
      setUptime(0)
    }
  }, [status, startTime])

  useEffect(() => {
    if (status === 'crashed' && crashInfo && !crashInfo.fatal && crashInfo.nextRetryMs) {
      setSecondsLeft(Math.ceil(crashInfo.nextRetryMs / 1000))
      const interval = setInterval(() => {
        setSecondsLeft((prev) => {
          if (prev <= 1) {
            clearInterval(interval)
            return 0
          }
          return prev - 1
        })
      }, 1000)
      return () => clearInterval(interval)
    }
  }, [status, crashInfo])

  const handleStart = async () => {
    try {
      await window.api.server.start()
      toast.success('Server starting...')
    } catch (err) {
      toast.error(err.message || 'Failed to start server')
    }
  }

  const handleStop = async () => {
    try {
      await window.api.server.stop()
      toast.success('Server stopping...')
    } catch (err) {
      toast.error(err.message || 'Failed to stop server')
    }
  }

  const handleRestart = async () => {
    try {
      await window.api.server.restart()
      toast.success('Server restarting...')
    } catch (err) {
      toast.error(err.message || 'Failed to restart server')
    }
  }

  const handleBackup = async () => {
    try {
      toast.promise(window.api.backups.create(), {
        loading: 'Creating backup...',
        success: 'Backup created successfully!',
        error: 'Failed to create backup'
      })
    } catch (err) {
      toast.error(err.message)
    }
  }

  const isOnline = status === 'online'
  const isOffline = status === 'offline'

  const tpsError = tps?.error
  const tpsValue = (!tpsError && typeof tps?.tps1m === 'number') ? tps.tps1m : null
  const tpsColor = tpsValue === null ? 'var(--text-tertiary)' :
    tpsValue >= 18 ? 'var(--color-success)' :
    tpsValue >= 15 ? 'var(--color-warning)' : 'var(--color-danger)'

  if (loadingSettings) {
    return (
      <div className="empty-state-container">
        <div className="loading-spinner" />
      </div>
    )
  }

  if (!serverDir) {
    return (
      <div>
        <div className="page-header">
          <div>
            <h1 className="page-title">Dashboard</h1>
            <p className="page-subtitle">Configure your server directory to begin</p>
          </div>
        </div>
        <div className="card empty-server-card">
          <div className="empty-state-body">
            <h3>No Server Configured</h3>
            <p>Select or import an existing Minecraft server directory to get started.</p>
            <button className="btn btn-primary" onClick={() => setIsImportModalOpen(true)}>
              Import Existing Server
            </button>
          </div>
        </div>
        <ImportServerModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          onImportSuccess={handleImportSuccess}
        />
      </div>
    )
  }

  return (
    <div className="dashboard-container">
      {monitorError && (
        <div className="notice-banner notice-danger">
          <AlertTriangle size={15} />
          <span><strong>Monitoring issue:</strong> {monitorError}</span>
        </div>
      )}

      {/* Page Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-subtitle">Server overview and live controls</p>
        </div>

        <div className="page-header-actions">
          {settings && (
            <div className="version-selector-pill">
              <span className="version-label">Version</span>
              <select
                className="version-select"
                value={settings.serverVersion || ''}
                onChange={e => updateSetting('serverVersion', e.target.value)}
                onClick={() => { if (versions.length === 0) fetchVersions() }}
              >
                <option value="">{settings.serverVersion || 'Select'}</option>
                {versions.map(v => <option key={v} value={v}>{v}</option>)}
              </select>
            </div>
          )}

          {isOffline ? (
            <button className="btn btn-success" onClick={handleStart}>
              <Play size={15} /> Start Server
            </button>
          ) : (
            <button className="btn btn-danger" onClick={handleStop}>
              <Square size={15} /> Stop Server
            </button>
          )}
        </div>
      </div>

      {/* Crash Banner */}
      {crashInfo && (
        <div className={`crash-alert ${crashInfo.fatal ? 'crash-fatal' : 'crash-warning'}`}>
          <div className="crash-alert-body">
            <AlertTriangle size={18} />
            <div>
              <h4 className="crash-alert-title">
                {crashInfo.fatal ? 'Fatal Server Crash' : 'Server Crashed'}
              </h4>
              <p className="crash-alert-desc">
                {crashInfo.fatal
                  ? 'Server crashed repeatedly. Automatic restarts have been disabled.'
                  : `Restarting in ${secondsLeft}s (attempt ${crashInfo.attempt} of ${settings?.autoRestartMaxRetries ?? 5})...`
                }
              </p>
            </div>
          </div>
          {crashInfo.fatal && (
            <button className="btn btn-danger btn-sm" onClick={handleStart}>
              <Play size={14} /> Start Server
            </button>
          )}
        </div>
      )}

      {/* Row of 4 Compact Stat Cards (1-Row Desktop) */}
      <div className="stats-row">
        {/* Stat 1: Status */}
        <div className="card stat-card">
          <div className="stat-header">
            <span className="stat-label">Server Status</span>
            <StatusBadge status={status} />
          </div>
          <div className="stat-value">
            {status === 'online' ? 'Online' : status === 'starting' ? 'Starting' : status === 'stopping' ? 'Stopping' : 'Offline'}
          </div>
          <p className="stat-meta">
            {settings?.serverType ? `${settings.serverType.toUpperCase()} ${settings.serverVersion || ''}` : 'Minecraft server'}
          </p>
        </div>

        {/* Stat 2: Uptime */}
        <div className="card stat-card">
          <div className="stat-header">
            <span className="stat-label">Session Uptime</span>
            <Clock size={14} className="stat-icon-muted" />
          </div>
          <div className="stat-value mono-val">
            {formatUptime(uptime)}
          </div>
          <p className="stat-meta">
            {isOnline ? 'Active runtime' : 'Server inactive'}
          </p>
        </div>

        {/* Stat 3: Players */}
        <div className="card stat-card">
          <div className="stat-header">
            <span className="stat-label">Active Players</span>
            <Users size={14} className="stat-icon-muted" />
          </div>
          <div className="stat-value">
            {players.online}
            <span className="stat-sub-val">/{players.max || 20}</span>
          </div>
          <p className="stat-meta">
            {players.online === 1 ? '1 player connected' : `${players.online} players connected`}
          </p>
        </div>

        {/* Stat 4: TPS */}
        <div className="card stat-card">
          <div className="stat-header">
            <span className="stat-label">Server TPS</span>
            <Activity size={14} className="stat-icon-muted" />
          </div>
          <div className="stat-value" style={{ color: tpsColor }}>
            {tpsValue !== null ? tpsValue.toFixed(1) : (isOnline ? '20.0' : '—')}
          </div>
          <p className="stat-meta">
            {tpsValue !== null
              ? (tpsValue >= 18 ? 'Target 20.0 (Optimal)' : 'Degraded rate')
              : (isOnline ? 'Target: 20.0 ticks/s' : 'Server stopped')
            }
          </p>
        </div>
      </div>

      {/* Main Content Layout: 60/40 Split */}
      <div className="dashboard-content-grid">
        {/* Left Column (60%): Quick Actions & Configuration */}
        <div className="dashboard-col-main">
          {/* Quick Actions Card */}
          <div className="card">
            <div className="card-header-clean">
              <span className="card-title-text">Quick Actions</span>
            </div>
            <div className="quick-actions-bar">
              <button
                className="btn btn-outline"
                onClick={handleRestart}
                disabled={!isOnline}
              >
                <RotateCcw size={14} /> Restart Server
              </button>
              <button className="btn btn-outline" onClick={handleBackup}>
                <Archive size={14} /> Create Backup
              </button>
              <button className="btn btn-outline" onClick={() => onNavigate('console')}>
                <ArrowRight size={14} /> Open Terminal
              </button>
              <button className="btn btn-outline" onClick={() => onNavigate('properties')}>
                <Sliders size={14} /> Properties
              </button>
            </div>
          </div>

          {/* Server Details Card */}
          <div className="card">
            <div className="card-header-clean">
              <span className="card-title-text">Server Details</span>
              <button className="text-link-btn" onClick={() => onNavigate('settings')}>
                Settings →
              </button>
            </div>
            <div className="details-list">
              <div className="detail-row">
                <span className="detail-key">Directory</span>
                <span className="detail-val mono-val" title={serverDir}>{serverDir || 'Not configured'}</span>
              </div>
              <div className="detail-row">
                <span className="detail-key">Server Platform</span>
                <span className="detail-val">{settings?.serverType ? settings.serverType.toUpperCase() : 'Vanilla'}</span>
              </div>
              <div className="detail-row">
                <span className="detail-key">Target Version</span>
                <span className="detail-val">{settings?.serverVersion || 'Latest'}</span>
              </div>
              <div className="detail-row">
                <span className="detail-key">Auto-Restart on Crash</span>
                <span className="detail-val">{settings?.autoRestart ? 'Enabled' : 'Disabled'}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column (40%): Online Players */}
        <div className="dashboard-col-side">
          <div className="card players-panel-card">
            <div className="card-header-clean">
              <span className="card-title-text">Connected Players</span>
              <button className="text-link-btn" onClick={() => onNavigate('players')}>
                View all ({players.online})
              </button>
            </div>

            <div className="players-panel-body">
              {players.list.length > 0 ? (
                <div className="player-list-items">
                  {players.list.map(p => (
                    <div key={p.uuid || p.name} className="player-row">
                      <img
                        className="player-avatar-small"
                        src={`https://crafatar.com/avatars/${p.uuid}?size=28&overlay`}
                        alt={p.name}
                        onError={(e) => { e.target.style.display = 'none' }}
                      />
                      <span className="player-row-name">{p.name}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="players-empty-state">
                  <Users size={24} className="stat-icon-muted" />
                  <p className="players-empty-text">No players currently connected</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default DashboardPage
