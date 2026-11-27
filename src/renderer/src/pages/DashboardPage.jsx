import { useState, useEffect, useMemo } from 'react'
import {
  Play,
  Square,
  RotateCcw,
  Users,
  Archive,
  AlertTriangle,
  Sliders,
  FolderOpen,
  Terminal,
  Copy,
  Check,
  Cpu,
  MemoryStick,
  ArrowUpRight,
  Shield,
  UserMinus
} from 'lucide-react'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from 'recharts'
import { toast } from 'sonner'
import useServerStore from '../stores/serverStore'
import useMonitorStore from '../stores/monitorStore'
import StatusBadge from '../components/common/StatusBadge'
import ImportServerModal from '../components/common/ImportServerModal'
import './DashboardPage.css'

function formatUptime(ms) {
  if (!ms || ms <= 0) return '00:00:00'
  const s = Math.floor(ms / 1000)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
}

function formatJoinTime(isoString) {
  if (!isoString) return 'Online'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return 'Online'
  return `Joined ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}`
}

function TelemetryTooltip({ active, payload, label, unit, decimals = 1 }) {
  if (!active || !payload || !payload.length) return null
  const val = Number(payload[0]?.value)
  if (!Number.isFinite(val)) return null

  return (
    <div className="dash-chart-tooltip">
      <div className="dash-tooltip-time">{label}</div>
      <div className="dash-tooltip-val">
        {val.toFixed(decimals)}
        {unit}
      </div>
    </div>
  )
}

function DashboardPage({ onNavigate }) {
  const { status, startTime, crashInfo } = useServerStore()
  const {
    players,
    tps,
    monitorError,
    cpuHistory,
    ramHistory,
    currentCpu,
    currentRam
  } = useMonitorStore()
  const initMonitorListeners = useMonitorStore((state) => state.initListeners)

  const [uptime, setUptime] = useState(0)
  const [isImportModalOpen, setIsImportModalOpen] = useState(false)
  const [serverDir, setServerDir] = useState(null)
  const [loadingSettings, setLoadingSettings] = useState(true)
  const [settings, setSettings] = useState(null)
  const [versions, setVersions] = useState([])
  const [fetchingVersions, setFetchingVersions] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState(0)

  const [serverPort, setServerPort] = useState('25565')
  const [copiedAddress, setCopiedAddress] = useState(false)
  const [playerHistory, setPlayerHistory] = useState([])
  const [failedAvatars, setFailedAvatars] = useState({})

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

  useEffect(() => {
    if (!serverDir) return
    let cancelled = false
    const loadPort = async () => {
      try {
        const props = await window.api.properties?.read()
        const port = props?.['server-port']
        if (!cancelled && port) {
          setServerPort(String(port).trim() || '25565')
        }
      } catch {
        if (!cancelled) setServerPort('25565')
      }
    }
    loadPort()
    return () => {
      cancelled = true
    }
  }, [serverDir])

  useEffect(() => {
    if (!window.api?.players?.getHistory) return
    let cancelled = false
    const loadHistory = async () => {
      try {
        const history = await window.api.players.getHistory()
        if (!cancelled && Array.isArray(history)) {
          setPlayerHistory(history)
        }
      } catch {
        // Ignore history read errors when server is not configured
      }
    }
    loadHistory()
    return () => {
      cancelled = true
    }
  }, [players.online, status])

  const updateSetting = async (key, value) => {
    try {
      await window.api.settings.set(key, value)
      setSettings((prev) => ({ ...prev, [key]: value }))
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
          setVersions(result.map((v) => v.id))
          break
        case 'paper':
          result = await window.api.versions.fetchPaper()
          setVersions(result)
          break
        case 'fabric':
          result = await window.api.versions.fetchFabric()
          setVersions(result.map((v) => v.id))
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
  }, [initMonitorListeners])

  useEffect(() => {
    if (status === 'online' && startTime) {
      setUptime(Date.now() - startTime)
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

  const serverAddress = `localhost:${serverPort}`

  const handleCopyAddress = async () => {
    try {
      await navigator.clipboard.writeText(serverAddress)
      setCopiedAddress(true)
      toast.success(`Copied ${serverAddress}`)
      setTimeout(() => setCopiedAddress(false), 1800)
    } catch {
      toast.error('Failed to copy address')
    }
  }

  const handleKickPlayer = async (name) => {
    try {
      await window.api.players.kick(name)
      toast.success(`Kicked ${name}`)
    } catch (err) {
      toast.error(err.message || `Failed to kick ${name}`)
    }
  }

  const handleOpPlayer = async (name) => {
    try {
      await window.api.players.op(name)
      toast.success(`Granted operator to ${name}`)
    } catch (err) {
      toast.error(err.message || `Failed to op ${name}`)
    }
  }

  const latestJoinByPlayer = useMemo(() => {
    const map = {}
    for (let i = playerHistory.length - 1; i >= 0; i -= 1) {
      const entry = playerHistory[i]
      if (entry?.action === 'joined' && entry.name && !map[entry.name]) {
        map[entry.name] = entry.timestamp
      }
    }
    return map
  }, [playerHistory])

  const isOnline = status === 'online'
  const isOffline = status === 'offline'

  const tpsError = tps?.error
  const tpsValue = !tpsError && typeof tps?.tps1m === 'number' ? tps.tps1m : null
  const tpsColor = !isOnline
    ? 'var(--text-tertiary)'
    : tpsValue === null
      ? 'var(--text-secondary)'
      : tpsValue >= 18
        ? 'var(--color-success)'
        : tpsValue >= 15
          ? 'var(--color-warning)'
          : 'var(--color-danger)'

  const ramDomainMax = useMemo(() => {
    if (currentRam?.limitBytes && Number.isFinite(currentRam.limitBytes)) {
      return Math.max(1, Math.ceil(currentRam.limitBytes / (1024 * 1024 * 1024)))
    }
    const maxVal = ramHistory.reduce((acc, item) => (item.value > acc ? item.value : acc), 0)
    return maxVal > 0 ? Math.max(2, Math.ceil(maxVal * 1.25)) : 4
  }, [currentRam?.limitBytes, ramHistory])

  if (loadingSettings) {
    return (
      <div className="empty-state-container">
        <div className="loading-spinner" />
      </div>
    )
  }

  if (!serverDir) {
    return (
      <div className="dash-container">
        <div className="dash-header">
          <div className="dash-header-title-group">
            <h1 className="dash-title">Dashboard</h1>
            <p className="dash-subtitle">Configure your server directory to begin</p>
          </div>
        </div>

        <div className="dash-unconfigured-card">
          <h3 className="dash-unconfigured-title">No Server Configured</h3>
          <p className="dash-unconfigured-desc">
            Select or import an existing Minecraft server directory to get started.
          </p>
          <button className="btn btn-primary" onClick={() => setIsImportModalOpen(true)}>
            Import Existing Server
          </button>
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
    <div className="dash-container">
      {monitorError && (
        <div className="notice-banner notice-danger">
          <AlertTriangle size={16} strokeWidth={1.5} />
          <span>
            <strong>Monitoring issue:</strong> {monitorError}
          </span>
        </div>
      )}

      {/* Page Header */}
      <div className="dash-header">
        <div className="dash-header-title-group">
          <h1 className="dash-title">Dashboard</h1>
          <p className="dash-subtitle">Server telemetry and live controls</p>
        </div>

        <div className="dash-header-actions">
          {isOnline && (
            <button className="btn btn-outline btn-sm" onClick={handleRestart}>
              <RotateCcw size={14} strokeWidth={1.5} />
              Restart
            </button>
          )}
          {isOffline ? (
            <button className="btn btn-success btn-sm" onClick={handleStart}>
              <Play size={14} strokeWidth={1.5} />
              Start Server
            </button>
          ) : (
            <button className="btn btn-danger btn-sm" onClick={handleStop}>
              <Square size={14} strokeWidth={1.5} />
              Stop Server
            </button>
          )}
        </div>
      </div>

      {/* Crash Banner */}
      {crashInfo && (
        <div className={`crash-alert ${crashInfo.fatal ? 'crash-fatal' : 'crash-warning'}`}>
          <div className="crash-alert-body">
            <AlertTriangle size={16} strokeWidth={1.5} />
            <div>
              <h4 className="crash-alert-title">
                {crashInfo.fatal ? 'Fatal Server Crash' : 'Server Crashed'}
              </h4>
              <p className="crash-alert-desc">
                {crashInfo.fatal
                  ? 'Server crashed repeatedly. Automatic restarts have been disabled.'
                  : `Restarting in ${secondsLeft}s (attempt ${crashInfo.attempt} of ${settings?.autoRestartMaxRetries ?? 5})...`}
              </p>
            </div>
          </div>
          {crashInfo.fatal && (
            <button className="btn btn-danger btn-sm" onClick={handleStart}>
              <Play size={14} strokeWidth={1.5} />
              Start Server
            </button>
          )}
        </div>
      )}

      {/* Status Header Strip */}
      <div className="dash-status-strip">
        <div className="dash-strip-cell">
          <span className="dash-strip-label">State</span>
          <div className="dash-strip-value-row">
            <StatusBadge status={status} />
          </div>
        </div>

        <div className="dash-strip-cell">
          <span className="dash-strip-label">Uptime</span>
          <div className="dash-strip-value-row">
            <span className="dash-mono-stat">{formatUptime(uptime)}</span>
          </div>
        </div>

        <div className="dash-strip-cell">
          <span className="dash-strip-label">Version</span>
          <div className="dash-strip-value-row">
            {settings ? (
              <div className="dash-version-wrap">
                {settings.serverType && (
                  <span className="dash-version-type">{settings.serverType}</span>
                )}
                <select
                  className="dash-version-select"
                  value={settings.serverVersion || ''}
                  onChange={(e) => updateSetting('serverVersion', e.target.value)}
                  onClick={() => {
                    if (versions.length === 0 && !fetchingVersions) fetchVersions()
                  }}
                  aria-label="Server version"
                >
                  <option value="">
                    {fetchingVersions ? 'Loading...' : settings.serverVersion || 'Select'}
                  </option>
                  {versions.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <span className="dash-mono-stat">—</span>
            )}
          </div>
        </div>

        <div className="dash-strip-cell">
          <span className="dash-strip-label">Server Address</span>
          <div className="dash-strip-value-row">
            <span className="dash-mono-stat" title={serverAddress}>
              {serverAddress}
            </span>
            <button
              type="button"
              className={`dash-copy-btn ${copiedAddress ? 'is-copied' : ''}`}
              onClick={handleCopyAddress}
              title="Copy server address"
              aria-label="Copy server address"
            >
              {copiedAddress ? (
                <Check size={14} strokeWidth={1.5} />
              ) : (
                <Copy size={14} strokeWidth={1.5} />
              )}
            </button>
          </div>
        </div>

        <div className="dash-strip-cell">
          <span className="dash-strip-label">TPS</span>
          <div className="dash-strip-value-row">
            <span className="dash-mono-stat" style={{ color: tpsColor }}>
              {isOnline ? (tpsValue !== null ? tpsValue.toFixed(1) : '20.0') : '—'}
            </span>
            <span className="dash-strip-sub">/ 20.0</span>
          </div>
        </div>
      </div>

      {/* Telemetry Charts */}
      <div className="dash-charts-grid">
        {/* CPU Usage Chart */}
        <div className="dash-panel">
          <div className="dash-panel-header">
            <div className="dash-panel-title-group">
              <Cpu size={16} strokeWidth={1.5} className="dash-panel-icon" />
              <span className="dash-panel-title">CPU Usage</span>
            </div>
            <span className="dash-panel-reading">
              {isOnline || cpuHistory.length > 0 ? `${currentCpu.toFixed(1)}%` : '0.0%'}
            </span>
          </div>
          <div className="dash-chart-body">
            {cpuHistory.length === 0 ? (
              <div className="dash-chart-empty">
                <span className="dash-chart-empty-title">
                  {isOffline ? 'Server offline' : 'Collecting CPU telemetry...'}
                </span>
                <span className="dash-chart-empty-sub">
                  {isOffline
                    ? 'Start the server to view real-time processor utilization.'
                    : 'Samples will appear shortly.'}
                </span>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={cpuHistory} margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="dashCpuFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#4ade80" stopOpacity={0.14} />
                      <stop offset="100%" stopColor="#4ade80" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                  <XAxis
                    dataKey="time"
                    tick={{ fontSize: 11, fill: '#666b73', fontFamily: 'var(--font-mono)' }}
                    axisLine={false}
                    tickLine={false}
                    minTickGap={28}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fontSize: 11, fill: '#666b73', fontFamily: 'var(--font-mono)' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    content={<TelemetryTooltip unit="%" decimals={1} />}
                    cursor={{ stroke: 'rgba(255,255,255,0.12)', strokeWidth: 1 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="value"
                    stroke="#4ade80"
                    strokeWidth={1.5}
                    fill="url(#dashCpuFill)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Memory Usage Chart */}
        <div className="dash-panel">
          <div className="dash-panel-header">
            <div className="dash-panel-title-group">
              <MemoryStick size={16} strokeWidth={1.5} className="dash-panel-icon" />
              <span className="dash-panel-title">Memory Usage</span>
            </div>
            <div>
              <span className="dash-panel-reading">{currentRam?.used || '—'}</span>
              {currentRam?.limitBytes ? (
                <span className="dash-panel-reading-sub">
                  / {(currentRam.limitBytes / (1024 * 1024 * 1024)).toFixed(1)} GB
                </span>
              ) : null}
            </div>
          </div>
          <div className="dash-chart-body">
            {ramHistory.length === 0 ? (
              <div className="dash-chart-empty">
                <span className="dash-chart-empty-title">
                  {isOffline ? 'Server offline' : 'Collecting memory telemetry...'}
                </span>
                <span className="dash-chart-empty-sub">
                  {isOffline
                    ? 'Start the server to view JVM heap & process memory.'
                    : 'Samples will appear shortly.'}
                </span>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={ramHistory} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="dashRamFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#9a9ea6" stopOpacity={0.14} />
                      <stop offset="100%" stopColor="#9a9ea6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                  <XAxis
                    dataKey="time"
                    tick={{ fontSize: 11, fill: '#666b73', fontFamily: 'var(--font-mono)' }}
                    axisLine={false}
                    tickLine={false}
                    minTickGap={28}
                  />
                  <YAxis
                    domain={[0, ramDomainMax]}
                    tick={{ fontSize: 11, fill: '#666b73', fontFamily: 'var(--font-mono)' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${v}G`}
                  />
                  <Tooltip
                    content={<TelemetryTooltip unit=" GB" decimals={2} />}
                    cursor={{ stroke: 'rgba(255,255,255,0.12)', strokeWidth: 1 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="value"
                    stroke="#9a9ea6"
                    strokeWidth={1.5}
                    fill="url(#dashRamFill)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Split: Live Player List + Quick Actions & Server Details */}
      <div className="dash-bottom-grid">
        {/* Live Player List */}
        <div className="dash-panel">
          <div className="dash-panel-header">
            <div className="dash-panel-title-group">
              <Users size={16} strokeWidth={1.5} className="dash-panel-icon" />
              <span className="dash-panel-title">Live Players</span>
              <span className="dash-strip-sub">
                {players.online}/{players.max || 20}
              </span>
            </div>
            <button className="dash-panel-link" onClick={() => onNavigate('players')}>
              Manage players
              <ArrowUpRight size={14} strokeWidth={1.5} />
            </button>
          </div>

          <div className="dash-players-body">
            {players.list.length > 0 ? (
              <div className="dash-player-list">
                {players.list.map((p) => {
                  const key = p.uuid || p.name
                  const avatarFailed = failedAvatars[key]
                  const joinTimestamp = latestJoinByPlayer[p.name]
                  return (
                    <div key={key} className="dash-player-row">
                      <div className="dash-player-info">
                        <div className="dash-player-avatar-wrap">
                          {!avatarFailed && p.uuid ? (
                            <img
                              className="dash-player-avatar"
                              src={`https://crafatar.com/avatars/${p.uuid}?size=24&overlay`}
                              alt={p.name}
                              onError={() =>
                                setFailedAvatars((prev) => ({ ...prev, [key]: true }))
                              }
                            />
                          ) : (
                            <span>{(p.name || '?')[0].toUpperCase()}</span>
                          )}
                        </div>
                        <div className="dash-player-meta">
                          <span className="dash-player-name">{p.name}</span>
                          <span className="dash-player-time">
                            {formatJoinTime(joinTimestamp)}
                          </span>
                        </div>
                      </div>

                      <div className="dash-player-actions">
                        <button
                          type="button"
                          className="dash-player-action-btn"
                          onClick={() => handleOpPlayer(p.name)}
                          disabled={!isOnline}
                          title={`Op ${p.name}`}
                        >
                          <Shield size={14} strokeWidth={1.5} />
                          Op
                        </button>
                        <button
                          type="button"
                          className="dash-player-action-btn is-danger"
                          onClick={() => handleKickPlayer(p.name)}
                          disabled={!isOnline}
                          title={`Kick ${p.name}`}
                        >
                          <UserMinus size={14} strokeWidth={1.5} />
                          Kick
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="dash-players-empty">
                <Users size={16} strokeWidth={1.5} className="dash-players-empty-icon" />
                <p className="dash-players-empty-text">
                  {isOnline ? (
                    <>
                      No players connected — share <code>{serverAddress}</code> to invite players
                    </>
                  ) : (
                    'Start the server to see live player activity'
                  )}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right Stack: Quick Actions + Server Details */}
        <div className="dash-col-stack">
          <div className="dash-panel">
            <div className="dash-panel-header">
              <span className="dash-panel-title">Quick Actions</span>
            </div>
            <div className="dash-quick-actions">
              <button type="button" className="dash-qa-btn" onClick={handleBackup}>
                <Archive size={14} strokeWidth={1.5} />
                Backup World
              </button>
              <button
                type="button"
                className="dash-qa-btn"
                onClick={() => onNavigate('console')}
              >
                <Terminal size={14} strokeWidth={1.5} />
                Open Terminal
              </button>
              <button
                type="button"
                className="dash-qa-btn"
                onClick={() => onNavigate('properties')}
              >
                <Sliders size={14} strokeWidth={1.5} />
                Properties
              </button>
              <button
                type="button"
                className="dash-qa-btn"
                onClick={() => onNavigate('files')}
              >
                <FolderOpen size={14} strokeWidth={1.5} />
                Files
              </button>
            </div>
          </div>

          <div className="dash-panel">
            <div className="dash-panel-header">
              <span className="dash-panel-title">Server Details</span>
              <button className="dash-panel-link" onClick={() => onNavigate('settings')}>
                Settings
                <ArrowUpRight size={14} strokeWidth={1.5} />
              </button>
            </div>
            <div className="dash-details-list">
              <div className="dash-detail-row">
                <span className="dash-detail-key">Directory</span>
                <span className="dash-detail-val mono" title={serverDir}>
                  {serverDir || 'Not configured'}
                </span>
              </div>
              <div className="dash-detail-row">
                <span className="dash-detail-key">Platform</span>
                <span className="dash-detail-val">
                  {settings?.serverType ? settings.serverType.toUpperCase() : 'Vanilla'}
                </span>
              </div>
              <div className="dash-detail-row">
                <span className="dash-detail-key">Target Version</span>
                <span className="dash-detail-val mono">
                  {settings?.serverVersion || 'Latest'}
                </span>
              </div>
              <div className="dash-detail-row">
                <span className="dash-detail-key">Auto-Restart</span>
                <span className="dash-detail-val">
                  {settings?.autoRestart ? 'Enabled' : 'Disabled'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default DashboardPage
