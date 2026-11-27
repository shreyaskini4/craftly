import { useState, useEffect } from 'react'
import { Archive, RotateCcw, Trash2, Clock, FolderOpen, Plus } from 'lucide-react'
import { toast } from 'sonner'
import useBackupStore from '../stores/backupStore'
import Modal from '../components/common/Modal'
import './SubPages.css'

function formatSize(bytes) {
  if (!bytes) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i]
}

function formatDate(dateStr) {
  const d = new Date(dateStr)
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

function BackupsPage() {
  const { backups, creating, restoring, autoBackup } = useBackupStore()
  const loadBackups = useBackupStore(state => state.loadBackups)
  const createBackup = useBackupStore(state => state.createBackup)
  const restoreBackup = useBackupStore(state => state.restoreBackup)
  const deleteBackup = useBackupStore(state => state.deleteBackup)
  const setAutoBackup = useBackupStore(state => state.setAutoBackup)

  const [confirmModal, setConfirmModal] = useState(null)
  const [backupsDir, setBackupsDir] = useState('')

  useEffect(() => {
    loadBackups()
    loadAutoBackupConfig()
    loadSettings()
  }, [])

  const loadSettings = async () => {
    try {
      const s = await window.api.settings.get()
      if (s && s.backupsDir) {
        setBackupsDir(s.backupsDir)
      }
    } catch { /* ignore */ }
  }

  const handleOpenFolder = async () => {
    try {
      await window.api.backups.openFolder()
    } catch (err) {
      toast.error(err.message || 'Failed to open backups folder')
    }
  }

  const loadAutoBackupConfig = async () => {
    try {
      const schedule = await window.api.backups.getSchedule()
      setAutoBackup(schedule)
    } catch { /* ignore */ }
  }

  const handleCreateBackup = async () => {
    try {
      await createBackup()
      toast.success('Backup created successfully!')
    } catch (err) {
      toast.error(err.message || 'Failed to create backup')
    }
  }

  const handleRestore = async (backupPath) => {
    setConfirmModal(null)
    try {
      await restoreBackup(backupPath)
      toast.success('Backup restored successfully!')
    } catch (err) {
      toast.error(err.message || 'Failed to restore backup')
    }
  }

  const handleDelete = async (backupPath) => {
    setConfirmModal(null)
    try {
      await deleteBackup(backupPath)
      toast.success('Backup deleted')
    } catch (err) {
      toast.error(err.message || 'Failed to delete backup')
    }
  }

  const handleAutoBackupToggle = async (enabled) => {
    try {
      if (enabled) {
        await window.api.backups.setSchedule(autoBackup.intervalHours || 6)
      } else {
        await window.api.backups.setSchedule(0)
      }
      setAutoBackup({ ...autoBackup, enabled })
    } catch (err) {
      toast.error(err.message)
    }
  }

  const handleIntervalChange = async (hours) => {
    try {
      const h = parseInt(hours)
      await window.api.backups.setSchedule(h)
      setAutoBackup({ enabled: true, intervalHours: h })
    } catch (err) {
      toast.error(err.message)
    }
  }

  return (
    <div className="slide-up">
      <div className="page-header">
        <div>
          <h1 className="page-title">Backups</h1>
          <p className="page-subtitle">Manage world snapshots and automatic backup schedules</p>
          {backupsDir && (
            <div className="backups-path-row">
              <FolderOpen size={12} strokeWidth={1.5} />
              <span>{backupsDir}</span>
            </div>
          )}
        </div>
        <div className="page-header-actions">
          <button className="btn btn-secondary" onClick={handleOpenFolder}>
            <FolderOpen size={16} strokeWidth={1.5} />
            Open folder
          </button>
          <button className="btn btn-primary" onClick={handleCreateBackup} disabled={creating}>
            {creating ? (
              <>
                <div className="loading-spinner sm" />
                Creating...
              </>
            ) : (
              <>
                <Plus size={16} strokeWidth={1.5} />
                Create backup
              </>
            )}
          </button>
        </div>
      </div>

      {/* Compact Auto-backup schedule bar */}
      <div className="backups-schedule-bar">
        <div className="backups-schedule-info">
          <div className="backups-schedule-icon">
            <Clock size={16} strokeWidth={1.5} />
          </div>
          <div>
            <div className="backups-schedule-title">Automatic backups</div>
            <div className="backups-schedule-desc">
              {autoBackup.enabled
                ? `Scheduled every ${autoBackup.intervalHours || 6} hour${(autoBackup.intervalHours || 6) === 1 ? '' : 's'}`
                : 'Disabled — only manual backups will be created'}
            </div>
          </div>
        </div>

        <div className="backups-schedule-controls">
          <select
            className="select"
            value={autoBackup.intervalHours || 6}
            onChange={e => handleIntervalChange(e.target.value)}
            disabled={!autoBackup.enabled}
            aria-label="Automatic backup interval"
            style={{ width: 128 }}
          >
            <option value="1">Every 1h</option>
            <option value="2">Every 2h</option>
            <option value="4">Every 4h</option>
            <option value="6">Every 6h</option>
            <option value="12">Every 12h</option>
            <option value="24">Every 24h</option>
          </select>
          <label className="toggle" aria-label="Toggle automatic backups">
            <input
              type="checkbox"
              checked={autoBackup.enabled || false}
              onChange={e => handleAutoBackupToggle(e.target.checked)}
            />
            <span className="toggle-slider" />
          </label>
        </div>
      </div>

      {/* Backup Table or Empty State */}
      {backups.length === 0 ? (
        <div className="empty-state">
          <Archive size={32} strokeWidth={1.5} className="empty-icon" />
          <p className="empty-title">No backups yet</p>
          <p className="empty-text">
            Create your first backup to save a snapshot of your world and server files.
          </p>
          <button
            className="btn btn-primary btn-sm"
            style={{ marginTop: 16 }}
            onClick={handleCreateBackup}
            disabled={creating}
          >
            <Plus size={14} strokeWidth={1.5} />
            Create backup
          </button>
        </div>
      ) : (
        <div className="backups-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Date</th>
                <th>Size</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {backups.map(backup => (
                <tr key={backup.path}>
                  <td>
                    <div className="backups-name-cell">
                      <Archive size={14} strokeWidth={1.5} style={{ color: 'var(--text-tertiary)', flexShrink: 0 }} />
                      <span>{backup.name}</span>
                    </div>
                  </td>
                  <td className="backups-mono-cell">{formatDate(backup.date)}</td>
                  <td className="backups-mono-cell">{formatSize(backup.size)}</td>
                  <td>
                    <div className="backups-actions-cell">
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => setConfirmModal({ type: 'restore', backup })}
                        disabled={restoring}
                      >
                        <RotateCcw size={14} strokeWidth={1.5} />
                        Restore
                      </button>
                      <button
                        className="btn btn-danger btn-sm"
                        onClick={() => setConfirmModal({ type: 'delete', backup })}
                      >
                        <Trash2 size={14} strokeWidth={1.5} />
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Confirmation Modal */}
      <Modal
        isOpen={!!confirmModal}
        onClose={() => setConfirmModal(null)}
        title={confirmModal?.type === 'restore' ? 'Restore Backup' : 'Delete Backup'}
      >
        <p style={{ marginBottom: 16, color: 'var(--text-secondary)', fontSize: 13 }}>
          {confirmModal?.type === 'restore'
            ? 'This will replace your current world with the selected backup. Make sure the server is stopped before proceeding.'
            : `Are you sure you want to delete "${confirmModal?.backup?.name}"? This action cannot be undone.`}
        </p>
        <div className="modal-actions">
          <button className="btn btn-secondary" onClick={() => setConfirmModal(null)}>
            Cancel
          </button>
          {confirmModal?.type === 'restore' ? (
            <button className="btn btn-primary" onClick={() => handleRestore(confirmModal.backup.path)}>
              Restore
            </button>
          ) : (
            <button className="btn btn-danger" onClick={() => handleDelete(confirmModal.backup.path)}>
              Delete
            </button>
          )}
        </div>
      </Modal>
    </div>
  )
}

export default BackupsPage
