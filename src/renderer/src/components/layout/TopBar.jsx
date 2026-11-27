import { useState } from 'react'
import { Play, Square, RotateCw, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import useServerStore from '../../stores/serverStore'
import StatusBadge from '../common/StatusBadge'

const PAGE_TITLES = {
  dashboard: 'Dashboard',
  players: 'Players',
  console: 'Console',
  files: 'Files',
  mods: 'Mods',
  backups: 'Backups',
  logs: 'Logs',
  properties: 'Server Properties',
  settings: 'Settings',
  faq: 'Help / FAQ'
}

function TopBar({ activePage, showControls = true }) {
  const status = useServerStore(state => state.status)
  const [pendingAction, setPendingAction] = useState(null)

  const pageTitle = PAGE_TITLES[activePage] || 'Dashboard'
  const isOffline = status === 'offline' || status === 'crashed'
  const isOnline = status === 'online'
  const isTransitional = status === 'starting' || status === 'stopping'

  const handleStart = async () => {
    if (pendingAction) return
    setPendingAction('start')
    try {
      await window.api.server.start()
      toast.success('Server starting...')
    } catch (err) {
      toast.error(err.message || 'Failed to start server')
    } finally {
      setPendingAction(null)
    }
  }

  const handleStop = async () => {
    if (pendingAction) return
    setPendingAction('stop')
    try {
      await window.api.server.stop()
      toast.success('Server stopping...')
    } catch (err) {
      toast.error(err.message || 'Failed to stop server')
    } finally {
      setPendingAction(null)
    }
  }

  const handleRestart = async () => {
    if (pendingAction) return
    setPendingAction('restart')
    try {
      await window.api.server.restart()
      toast.success('Server restarting...')
    } catch (err) {
      toast.error(err.message || 'Failed to restart server')
    } finally {
      setPendingAction(null)
    }
  }

  return (
    <header className="topbar" role="banner">
      <div className="topbar-left">
        <h1 className="topbar-title">{pageTitle}</h1>
      </div>

      {showControls && (
        <div className="topbar-actions">
          <StatusBadge status={status} />

          <div className="topbar-controls">
            {isOffline && (
              <button
                type="button"
                className="topbar-btn topbar-btn-start"
                onClick={handleStart}
                disabled={pendingAction !== null}
                aria-label="Start server"
              >
                {pendingAction === 'start' ? (
                  <Loader2 size={13} strokeWidth={1.5} className="spin" />
                ) : (
                  <Play size={13} strokeWidth={1.5} />
                )}
                <span>Start</span>
              </button>
            )}

            {isOnline && (
              <>
                <button
                  type="button"
                  className="topbar-btn topbar-btn-restart"
                  onClick={handleRestart}
                  disabled={pendingAction !== null}
                  aria-label="Restart server"
                >
                  {pendingAction === 'restart' ? (
                    <Loader2 size={13} strokeWidth={1.5} className="spin" />
                  ) : (
                    <RotateCw size={13} strokeWidth={1.5} />
                  )}
                  <span>Restart</span>
                </button>
                <button
                  type="button"
                  className="topbar-btn topbar-btn-stop"
                  onClick={handleStop}
                  disabled={pendingAction !== null}
                  aria-label="Stop server"
                >
                  {pendingAction === 'stop' ? (
                    <Loader2 size={13} strokeWidth={1.5} className="spin" />
                  ) : (
                    <Square size={13} strokeWidth={1.5} />
                  )}
                  <span>Stop</span>
                </button>
              </>
            )}

            {isTransitional && (
              <button
                type="button"
                className="topbar-btn"
                disabled
                aria-label={status === 'starting' ? 'Server starting' : 'Server stopping'}
              >
                <Loader2 size={13} strokeWidth={1.5} className="spin" />
                <span>{status === 'starting' ? 'Starting...' : 'Stopping...'}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  )
}

export default TopBar
