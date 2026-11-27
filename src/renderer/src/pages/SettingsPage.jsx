import { useState, useEffect, useRef, useMemo } from 'react'
import {
  Download,
  FolderOpen,
  Search,
  Eye,
  EyeOff,
  AlertTriangle,
  Trash2,
  Plus,
  Send,
  RotateCcw
} from 'lucide-react'
import { toast } from 'sonner'
import ImportServerModal from '../components/common/ImportServerModal'
import useServerStore from '../stores/serverStore'
import VersionPicker from '../components/common/VersionPicker'
import './SubPages.css'

const EDITABLE_SETTING_KEYS = [
  'serverType',
  'serverVersion',
  'serverBuild',
  'javaPath',
  'xmx',
  'xms',
  'rconEnabled',
  'rconPort',
  'rconPassword',
  'autoRestartOnCrash',
  'autoRestartMaxRetries'
]

function SettingsPage() {
  const serverStatus = useServerStore(state => state.status)
  const [savedSettings, setSavedSettings] = useState(null)
  const [settings, setSettings] = useState(null)
  const [versions, setVersions] = useState([])
  const [builds, setBuilds] = useState([])
  const [loaders, setLoaders] = useState([])
  const [downloading, setDownloading] = useState(false)
  const [downloadProgress, setDownloadProgress] = useState(0)
  const [fetchingVersions, setFetchingVersions] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [javaInstalls, setJavaInstalls] = useState([])
  const [isImportModalOpen, setIsImportModalOpen] = useState(false)
  const [provisionedJavas, setProvisionedJavas] = useState([])
  const [saving, setSaving] = useState(false)

  const [savedWebhook, setSavedWebhook] = useState({
    url: '',
    toggles: { start: true, stop: true, crash: true, backup: true }
  })
  const [webhookUrl, setWebhookUrl] = useState('')
  const [webhookToggles, setWebhookToggles] = useState({
    start: true,
    stop: true,
    crash: true,
    backup: true
  })
  const [testingWebhook, setTestingWebhook] = useState(false)

  // Scheduled task states
  const [scheduledJobs, setScheduledJobs] = useState([])
  const [newJobName, setNewJobName] = useState('')
  const [newJobType, setNewJobType] = useState('restart')
  const [newJobInterval, setNewJobInterval] = useState('12')
  const [newJobWarning, setNewJobWarning] = useState('60')
  const [newJobCommand, setNewJobCommand] = useState('')

  const loadWebhookConfig = async () => {
    try {
      const config = await window.api.webhooks.getConfig()
      if (config) {
        const nextUrl = config.url || ''
        const nextToggles = config.toggles || { start: true, stop: true, crash: true, backup: true }
        setSavedWebhook({ url: nextUrl, toggles: nextToggles })
        setWebhookUrl(nextUrl)
        setWebhookToggles(nextToggles)
      }
    } catch (err) {
      console.error('Failed to load webhook config:', err)
    }
  }

  const handleWebhookUrlChange = (url) => {
    setWebhookUrl(url)
  }

  const handleWebhookToggleChange = (key, checked) => {
    setWebhookToggles(prev => ({ ...prev, [key]: checked }))
  }

  const handleTestWebhook = async () => {
    if (!webhookUrl) {
      toast.error('Please enter a Discord Webhook URL first')
      return
    }
    setTestingWebhook(true)
    try {
      const success = await window.api.webhooks.test(webhookUrl)
      if (success) {
        toast.success('Test notification sent successfully!')
      } else {
        toast.error('Failed to send test notification. Check the URL and try again.')
      }
    } catch (err) {
      toast.error(`Error sending test notification: ${err.message}`)
    } finally {
      setTestingWebhook(false)
    }
  }

  const loadProvisionedJava = async () => {
    try {
      const list = await window.api.settings.listProvisionedJava()
      setProvisionedJavas(list || [])
    } catch (err) {
      console.error('Failed to list provisioned Java versions:', err)
    }
  }

  const handleDeleteProvisionedJava = async (major) => {
    try {
      await window.api.settings.deleteProvisionedJava(major)
      toast.success(`Deleted JRE ${major}`)
      await loadProvisionedJava()
      await loadSettings()
    } catch (err) {
      toast.error(`Failed to delete JRE: ${err.message}`)
    }
  }

  const loadScheduledJobs = async () => {
    try {
      const list = await window.api.scheduler.list()
      setScheduledJobs(list || [])
    } catch (err) {
      console.error('Failed to load scheduled tasks:', err)
    }
  }

  const handleAddJob = async (e) => {
    e.preventDefault()
    if (!newJobName.trim()) {
      toast.error('Please enter a task name')
      return
    }
    const intervalVal = parseFloat(newJobInterval)
    if (isNaN(intervalVal) || intervalVal <= 0) {
      toast.error('Please enter a valid interval greater than 0 hours')
      return
    }
    if (newJobType === 'command' && !newJobCommand.trim()) {
      toast.error('Please enter a command to execute')
      return
    }
    const warningVal = parseInt(newJobWarning)
    if (newJobType === 'restart' && (isNaN(warningVal) || warningVal < 0)) {
      toast.error('Warning seconds must be a positive integer or 0')
      return
    }

    try {
      await window.api.scheduler.add({
        name: newJobName.trim(),
        type: newJobType,
        intervalHours: intervalVal,
        warningSeconds: newJobType === 'restart' ? warningVal : 0,
        command: newJobType === 'command' ? newJobCommand.trim() : '',
        enabled: true
      })
      toast.success('Scheduled task added successfully!')
      setNewJobName('')
      setNewJobType('restart')
      setNewJobInterval('12')
      setNewJobWarning('60')
      setNewJobCommand('')
      loadScheduledJobs()
    } catch (err) {
      toast.error(`Failed to add task: ${err.message}`)
    }
  }

  const handleDeleteJob = async (id) => {
    try {
      await window.api.scheduler.remove(id)
      toast.success('Scheduled task removed')
      loadScheduledJobs()
    } catch (err) {
      toast.error(`Failed to remove task: ${err.message}`)
    }
  }

  const handleToggleJob = async (id, currentEnabled) => {
    try {
      await window.api.scheduler.update(id, { enabled: !currentEnabled })
      toast.success(!currentEnabled ? 'Task enabled' : 'Task disabled')
      loadScheduledJobs()
    } catch (err) {
      toast.error(`Failed to update task: ${err.message}`)
    }
  }

  // Load settings on mount
  useEffect(() => {
    loadSettings()
    loadProvisionedJava()
    loadWebhookConfig()
    loadScheduledJobs()

    window.api.settings.detectJava()
      .then(setJavaInstalls)
      .catch(console.error)

    const handler = window.api.on.downloadProgress((progress) => {
      setDownloadProgress(progress.percent || 0)
    })

    return () => {
      window.api.removeListener.downloadProgress(handler)
    }
  }, [])

  // Auto-refresh next run times for active scheduled jobs
  useEffect(() => {
    const timer = setInterval(() => {
      loadScheduledJobs()
    }, 5000)
    return () => clearInterval(timer)
  }, [])

  const isMountedRef = useRef(false)
  useEffect(() => {
    if (!isMountedRef.current) {
      if (settings) isMountedRef.current = true
      return
    }
    setSettings(prev => (prev ? { ...prev, serverBuild: '' } : prev))
  }, [settings?.serverType, settings?.serverVersion])

  const isInitialFetchRef = useRef(true)
  useEffect(() => {
    if (!settings?.serverVersion) return

    const isInitial = isInitialFetchRef.current
    if (settings) isInitialFetchRef.current = false

    if (settings.serverType === 'paper') {
      window.api.versions.fetchPaperBuilds(settings.serverVersion)
        .then(b => {
          setBuilds(b)
          if (b.length > 0 && (!isInitial || !settings.serverBuild)) {
            const latest = String(b[b.length - 1])
            setSettings(prev => (prev ? { ...prev, serverBuild: latest } : prev))
            if (isInitial) {
              setSavedSettings(prev => (prev ? { ...prev, serverBuild: latest } : prev))
            }
          }
        })
        .catch(err => toast.error(err.message))
    } else if (settings.serverType === 'fabric') {
      window.api.versions.fetchFabricLoaders(settings.serverVersion)
        .then(l => {
          setLoaders(l)
          if (l.length > 0 && !isInitial) {
            const latest = l[0].version
            setSettings(prev => (prev ? { ...prev, serverBuild: latest } : prev))
          }
        })
        .catch(err => toast.error(err.message))
    }
  }, [settings?.serverType, settings?.serverVersion])

  useEffect(() => {
    if (settings?.serverType) {
      fetchVersions(settings.serverType)
    }
  }, [settings?.serverType])

  const loadSettings = async () => {
    try {
      const s = await window.api.settings.get()
      setSavedSettings(s)
      setSettings(s)
    } catch (err) {
      toast.error('Failed to load settings')
    }
  }

  const updateDraftSetting = (key, value) => {
    setSettings(prev => (prev ? { ...prev, [key]: value } : prev))
  }

  const hasSettingsChanges = useMemo(() => {
    if (!settings || !savedSettings) return false
    return EDITABLE_SETTING_KEYS.some(key => settings[key] !== savedSettings[key])
  }, [settings, savedSettings])

  const hasWebhookChanges = useMemo(() => {
    return (
      webhookUrl !== savedWebhook.url ||
      JSON.stringify(webhookToggles) !== JSON.stringify(savedWebhook.toggles)
    )
  }, [webhookUrl, webhookToggles, savedWebhook])

  const hasUnsavedChanges = hasSettingsChanges || hasWebhookChanges

  const handleDiscardChanges = () => {
    if (savedSettings) {
      setSettings(savedSettings)
    }
    setWebhookUrl(savedWebhook.url)
    setWebhookToggles(savedWebhook.toggles)
  }

  const handleSaveChanges = async () => {
    if (!settings || !savedSettings) return
    setSaving(true)
    try {
      for (const key of EDITABLE_SETTING_KEYS) {
        if (settings[key] !== savedSettings[key]) {
          await window.api.settings.set(key, settings[key])
        }
      }
      if (hasWebhookChanges) {
        await window.api.webhooks.setConfig({ url: webhookUrl, toggles: webhookToggles })
      }
      setSavedSettings(settings)
      setSavedWebhook({ url: webhookUrl, toggles: webhookToggles })
      toast.success('Settings saved')
    } catch (err) {
      toast.error(`Failed to save settings: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  const fetchVersions = async (type) => {
    setFetchingVersions(true)
    setVersions([])
    setBuilds([])
    setLoaders([])
    try {
      let result = []
      switch (type || settings?.serverType) {
        case 'vanilla':
          result = await window.api.versions.fetchVanilla()
          setVersions(result)
          break
        case 'paper':
          result = await window.api.versions.fetchPaper()
          setVersions(result.reverse())
          break
        case 'fabric':
          result = await window.api.versions.fetchFabric()
          setVersions(result)
          break
      }
      toast.success(`Found ${result.length} versions`)
    } catch (err) {
      toast.error(`Failed to fetch versions: ${err.message}`)
    }
    setFetchingVersions(false)
  }

  const handleDownload = async () => {
    if (serverStatus !== 'offline') {
      toast.error('You cannot download or upgrade a server while it is running. Please stop the server first.')
      return
    }

    if ((settings.serverType === 'paper' || settings.serverType === 'fabric') && !settings.serverBuild) {
      toast.error('Please select a build/loader version.')
      return
    }

    setDownloading(true)
    setDownloadProgress(0)
    try {
      // Ensure selected platform/version/build are persisted before downloading
      const versionKeys = ['serverType', 'serverVersion', 'serverBuild']
      for (const k of versionKeys) {
        if (savedSettings && settings[k] !== savedSettings[k]) {
          await window.api.settings.set(k, settings[k])
          setSavedSettings(prev => (prev ? { ...prev, [k]: settings[k] } : prev))
        }
      }

      if (settings.serverVersion) {
        const parts = settings.serverVersion.split('.').map(Number)
        const minor = parts[1] || 0
        const patch = parts[2] || 0

        let reqJava = 8
        if (minor >= 21 || (minor === 20 && patch >= 5)) {
          reqJava = 21
        } else if (minor >= 17) {
          reqJava = 17
        }

        const installs = await window.api.settings.detectJava()
        const hasCompatible = installs.some(inst => {
          const versionStr = inst.version
          let currentMajor = 0
          if (versionStr.startsWith('1.')) {
            currentMajor = parseInt(versionStr.split('.')[1]) || 0
          } else {
            currentMajor = parseInt(versionStr.split('.')[0]) || 0
          }
          if (reqJava === 8) {
            return currentMajor === 8 || currentMajor === 11
          }
          return currentMajor === reqJava
        })

        if (!hasCompatible) {
          toast.info(`No compatible Java ${reqJava} version found. Auto-provisioning JRE ${reqJava}...`)
          setDownloadProgress(0)
          await window.api.settings.provisionJava(settings.serverVersion)
          toast.success(`JRE ${reqJava} provisioned successfully!`)
          await loadProvisionedJava()
          await loadSettings()
        } else {
          const activeJava = installs.find(j => j.path === settings.javaPath)
          let activeMismatched = !activeJava
          if (activeJava) {
            let activeMajor = 0
            if (activeJava.version.startsWith('1.')) {
              activeMajor = parseInt(activeJava.version.split('.')[1]) || 0
            } else {
              activeMajor = parseInt(activeJava.version.split('.')[0]) || 0
            }
            if (reqJava === 8) {
              activeMismatched = (activeMajor !== 8 && activeMajor !== 11)
            } else {
              activeMismatched = (activeMajor !== reqJava)
            }
          }
          if (activeMismatched) {
            const compatibleInstall = installs.find(inst => {
              const versionStr = inst.version
              let currentMajor = 0
              if (versionStr.startsWith('1.')) {
                currentMajor = parseInt(versionStr.split('.')[1]) || 0
              } else {
                currentMajor = parseInt(versionStr.split('.')[0]) || 0
              }
              if (reqJava === 8) {
                return currentMajor === 8 || currentMajor === 11
              }
              return currentMajor === reqJava
            })
            if (compatibleInstall) {
              await window.api.settings.set('javaPath', compatibleInstall.path)
              setSettings(prev => ({ ...prev, javaPath: compatibleInstall.path }))
              setSavedSettings(prev => ({ ...prev, javaPath: compatibleInstall.path }))
            }
          }
        }
      }

      setDownloadProgress(0)

      if (settings.serverJar) {
        toast.info('Creating backup before upgrade...')
        await window.api.backups.create()
        toast.success('Backup created.')
      }

      const build = settings.serverType === 'paper' ? settings.serverBuild :
                     settings.serverType === 'fabric' ? settings.serverBuild : undefined
      await window.api.versions.download(settings.serverType, settings.serverVersion, build)
      toast.success(settings.serverJar ? 'Server upgraded and EULA accepted!' : 'Server downloaded and EULA accepted!')
    } catch (err) {
      toast.error(`Download failed: ${err.message}`)
    }
    setDownloading(false)
  }

  const handleBrowseJava = async () => {
    try {
      const path = await window.api.settings.browseJava()
      if (path) {
        setSettings(prev => ({ ...prev, javaPath: path }))
        setSavedSettings(prev => ({ ...prev, javaPath: path }))
        toast.success('Java path updated')
      }
    } catch (err) {
      toast.error(err.message)
    }
  }

  const handleImportSuccess = () => {
    loadSettings()
  }

  const handleDetectJava = async () => {
    try {
      const installs = await window.api.settings.detectJava()
      setJavaInstalls(installs)
      if (installs.length > 0) {
        toast.success(`Found ${installs.length} Java installation(s)`)
      } else {
        toast.error('No Java installations found')
      }
    } catch (err) {
      toast.error(err.message)
    }
  }

  const parseRamToMb = (val) => {
    if (!val) return 0
    const str = val.toString().toUpperCase().trim()
    const num = parseFloat(str)
    if (isNaN(num)) return 0
    if (str.includes('G')) return num * 1024
    if (str.includes('M')) return num
    return 0
  }

  const selectedJava = settings ? javaInstalls.find(j => j.path === settings.javaPath) : null
  const is32Bit = selectedJava?.arch === '32-bit'
  const isOverRamLimit = settings && (parseRamToMb(settings.xmx) > 1536 || parseRamToMb(settings.xms) > 1536)
  const showRamWarning = is32Bit && isOverRamLimit

  if (!settings) {
    return (
      <div className="empty-state">
        <div className="loading-spinner" style={{ margin: '0 auto' }} />
      </div>
    )
  }

  return (
    <div className="settings-page slide-up">
      <div className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">Configure your Minecraft server, runtime, and automation</p>
        </div>
      </div>

      <div className="settings-stack">
        {/* Server Configuration */}
        <section className="settings-card">
          <div className="settings-card-header">
            <h2 className="settings-card-title">Server Configuration</h2>
            <p className="settings-card-subtitle">Platform, Minecraft version, and server jar management</p>
          </div>

          <div className="settings-row-split">
            <div className="settings-row-info">
              <label className="settings-row-label">Server Type</label>
              <p className="settings-row-helper">Choose your server platform</p>
            </div>
            <div className="settings-row-control">
              <select
                className="select"
                value={settings.serverType}
                onChange={e => {
                  updateDraftSetting('serverType', e.target.value)
                  setVersions([])
                  setBuilds([])
                  setLoaders([])
                }}
                style={{ width: 180 }}
              >
                <option value="vanilla">Vanilla</option>
                <option value="paper">Paper</option>
                <option value="fabric">Fabric</option>
              </select>
            </div>
          </div>

          <div className="settings-row-split">
            <div className="settings-row-info">
              <label className="settings-row-label">Server Version</label>
              <p className="settings-row-helper">
                {fetchingVersions ? 'Fetching available versions...' : 'Select Minecraft version'}
              </p>
            </div>
            <div className="settings-row-control" style={{ width: 180 }}>
              <VersionPicker
                items={versions}
                value={settings.serverVersion}
                onChange={v => updateDraftSetting('serverVersion', v)}
              />
            </div>
          </div>

          {settings.serverType === 'paper' && builds.length > 0 && (
            <div className="settings-row-split">
              <div className="settings-row-info">
                <label className="settings-row-label">Build Number</label>
                <p className="settings-row-helper">Select a Paper build</p>
              </div>
              <div className="settings-row-control" style={{ width: 180 }}>
                <VersionPicker
                  items={builds.slice().reverse()}
                  value={settings.serverBuild}
                  onChange={v => updateDraftSetting('serverBuild', v)}
                  showFilters={false}
                />
              </div>
            </div>
          )}

          {settings.serverType === 'fabric' && loaders.length > 0 && (
            <div className="settings-row-split">
              <div className="settings-row-info">
                <label className="settings-row-label">Loader Version</label>
                <p className="settings-row-helper">Select a Fabric loader</p>
              </div>
              <div className="settings-row-control" style={{ width: 180 }}>
                <VersionPicker
                  items={loaders.map(l => ({ id: l.version, stable: l.stable }))}
                  value={settings.serverBuild}
                  onChange={v => updateDraftSetting('serverBuild', v)}
                  showFilters={false}
                />
              </div>
            </div>
          )}

          <div className="settings-row-split">
            <div className="settings-row-info">
              <label className="settings-row-label">Download Server</label>
              <p className="settings-row-helper">Download or upgrade the selected server jar</p>
            </div>
            <div className="settings-row-control" style={{ flexDirection: 'column', alignItems: 'flex-end' }}>
              <button
                className="btn btn-primary btn-sm"
                onClick={handleDownload}
                disabled={downloading || !settings.serverVersion}
              >
                <Download size={14} strokeWidth={1.5} />
                {downloading ? 'Downloading...' : (settings.serverJar ? 'Upgrade Server' : 'Download')}
              </button>
              {downloading && (
                <div className="progress-bar" style={{ width: 180, marginTop: 6 }}>
                  <div className="progress-fill animated" style={{ width: `${downloadProgress}%` }} />
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Java Configuration */}
        <section className="settings-card">
          <div className="settings-card-header">
            <h2 className="settings-card-title">Java Configuration</h2>
            <p className="settings-card-subtitle">Active JVM runtime and installation override</p>
          </div>

          <div className="settings-row-split">
            <div className="settings-row-info">
              <label className="settings-row-label">Java Path</label>
              <p className="settings-row-helper mono">
                {settings.serverJavaPaths?.[settings.serverDir] || settings.javaPath || 'java'}
              </p>
              <p className="settings-row-helper">
                Active Java executable path for this server directory.
              </p>
            </div>
            <div className="settings-row-control">
              <button className="btn btn-secondary btn-sm" onClick={handleBrowseJava}>
                <FolderOpen size={14} strokeWidth={1.5} /> Browse
              </button>
              <button className="btn btn-secondary btn-sm" onClick={handleDetectJava}>
                <Search size={14} strokeWidth={1.5} /> Auto-Detect
              </button>
            </div>
          </div>

          {javaInstalls.length > 0 && (
            <div className="settings-sublist">
              <div className="settings-sublist-title">Detected Java installations</div>
              {javaInstalls.map((j, i) => (
                <div key={i} className="settings-sublist-item">
                  <span className="settings-sublist-path">
                    Java {j.version} ({j.arch || 'unknown'}) — {j.path}
                  </span>
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => updateDraftSetting('javaPath', j.path)}
                    style={{ color: 'var(--color-accent)', flexShrink: 0 }}
                  >
                    Use
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Manage Downloaded Java Versions */}
        <section className="settings-card">
          <div className="settings-card-header">
            <h2 className="settings-card-title">Manage Downloaded Java Versions</h2>
            <p className="settings-card-subtitle">
              JRE versions automatically downloaded and provisioned by Craftly
            </p>
          </div>

          {provisionedJavas.length === 0 ? (
            <p className="settings-row-helper" style={{ padding: '8px 0' }}>
              No auto-provisioned Java versions found.
            </p>
          ) : (
            <div className="settings-sublist" style={{ marginTop: 8 }}>
              {provisionedJavas.map((j, i) => {
                const major = typeof j === 'object' ? (j.major || j.version) : j
                const label = typeof j === 'object' ? (j.label || `JRE ${j.major}`) : `JRE ${j}`
                const pathStr = typeof j === 'object' ? j.path : ''

                return (
                  <div key={i} className="settings-sublist-item">
                    <div style={{ minWidth: 0 }}>
                      <div className="settings-row-label">{label}</div>
                      {pathStr && <div className="settings-sublist-path">{pathStr}</div>}
                    </div>
                    <button
                      className="btn btn-danger btn-sm"
                      onClick={() => handleDeleteProvisionedJava(major)}
                      style={{ flexShrink: 0 }}
                    >
                      <Trash2 size={14} strokeWidth={1.5} /> Delete
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        {/* Memory Allocation */}
        <section className="settings-card">
          <div className="settings-card-header">
            <h2 className="settings-card-title">Memory Allocation</h2>
            <p className="settings-card-subtitle">JVM heap limits for your Minecraft server</p>
          </div>

          <div className="settings-row-split">
            <div className="settings-row-info">
              <label className="settings-row-label">Maximum RAM (Xmx)</label>
              <p className="settings-row-helper">Maximum heap size for the JVM</p>
            </div>
            <div className="settings-row-control">
              <select
                className="select"
                value={settings.xmx}
                onChange={e => updateDraftSetting('xmx', e.target.value)}
                style={{ width: 128 }}
              >
                <option value="1G">1 GB</option>
                <option value="2G">2 GB</option>
                <option value="4G">4 GB</option>
                <option value="6G">6 GB</option>
                <option value="8G">8 GB</option>
                <option value="12G">12 GB</option>
                <option value="16G">16 GB</option>
              </select>
            </div>
          </div>

          <div className="settings-row-split">
            <div className="settings-row-info">
              <label className="settings-row-label">Minimum RAM (Xms)</label>
              <p className="settings-row-helper">Initial heap size for the JVM</p>
            </div>
            <div className="settings-row-control">
              <select
                className="select"
                value={settings.xms}
                onChange={e => updateDraftSetting('xms', e.target.value)}
                style={{ width: 128 }}
              >
                <option value="512M">512 MB</option>
                <option value="1G">1 GB</option>
                <option value="2G">2 GB</option>
                <option value="4G">4 GB</option>
                <option value="8G">8 GB</option>
              </select>
            </div>
          </div>

          {showRamWarning && (
            <div className="settings-alert-danger">
              <AlertTriangle size={16} strokeWidth={1.5} style={{ flexShrink: 0 }} />
              <span>
                Warning: 32-bit Java cannot safely allocate more than ~1.5GB of RAM. The server will likely crash.
              </span>
            </div>
          )}
        </section>

        {/* Server Directory */}
        <section className="settings-card">
          <div className="settings-card-header">
            <h2 className="settings-card-title">Server Directory</h2>
            <p className="settings-card-subtitle">Location of world, mods, and server configuration files</p>
          </div>

          <div className="settings-row-split">
            <div className="settings-row-info">
              <label className="settings-row-label">Server Files Location</label>
              <p className="settings-row-helper mono">{settings.serverDir || 'Not configured'}</p>
            </div>
            <div className="settings-row-control">
              <button className="btn btn-secondary btn-sm" onClick={() => setIsImportModalOpen(true)}>
                <FolderOpen size={14} strokeWidth={1.5} /> Import Server
              </button>
            </div>
          </div>
        </section>

        {/* RCON Configuration */}
        <section className="settings-card">
          <div className="settings-card-header">
            <h2 className="settings-card-title">RCON Configuration</h2>
            <p className="settings-card-subtitle">Remote console protocol for TPS monitoring and commands</p>
          </div>

          <div className="settings-row-split">
            <div className="settings-row-info">
              <label className="settings-row-label">Enable RCON</label>
              <p className="settings-row-helper">Required for TPS monitoring and remote commands</p>
            </div>
            <div className="settings-row-control">
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={settings.rconEnabled || false}
                  onChange={e => updateDraftSetting('rconEnabled', e.target.checked)}
                />
                <span className="toggle-slider" />
              </label>
            </div>
          </div>

          {settings.rconEnabled && (
            <>
              <div className="settings-row-split">
                <div className="settings-row-info">
                  <label className="settings-row-label">RCON Port</label>
                  <p className="settings-row-helper">TCP port for remote console connections</p>
                </div>
                <div className="settings-row-control">
                  <input
                    className="input"
                    type="number"
                    value={settings.rconPort || 25575}
                    onChange={e => updateDraftSetting('rconPort', parseInt(e.target.value))}
                    style={{ width: 128 }}
                  />
                </div>
              </div>

              <div className="settings-row-split">
                <div className="settings-row-info">
                  <label className="settings-row-label">RCON Password</label>
                  <p className="settings-row-helper">Authentication password for RCON clients</p>
                </div>
                <div className="settings-row-control">
                  <input
                    className="input"
                    type={showPassword ? 'text' : 'password'}
                    value={settings.rconPassword || ''}
                    onChange={e => updateDraftSetting('rconPassword', e.target.value)}
                    style={{ width: 200 }}
                  />
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}
                  </button>
                </div>
              </div>
            </>
          )}
        </section>

        {/* Crash Detection & Auto-Restart */}
        <section className="settings-card">
          <div className="settings-card-header">
            <h2 className="settings-card-title">Crash Detection &amp; Auto-Restart</h2>
            <p className="settings-card-subtitle">Automatic recovery if the server process exits unexpectedly</p>
          </div>

          <div className="settings-row-split">
            <div className="settings-row-info">
              <label className="settings-row-label">Auto-Restart on Crash</label>
              <p className="settings-row-helper">Automatically restart the server if it stops unexpectedly</p>
            </div>
            <div className="settings-row-control">
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={settings.autoRestartOnCrash ?? true}
                  onChange={e => updateDraftSetting('autoRestartOnCrash', e.target.checked)}
                />
                <span className="toggle-slider" />
              </label>
            </div>
          </div>

          <div className="settings-row-split">
            <div className="settings-row-info">
              <label className="settings-row-label">Max Auto-Restart Attempts</label>
              <p className="settings-row-helper">Number of sequential restart attempts before giving up</p>
            </div>
            <div className="settings-row-control">
              <input
                className="input"
                type="number"
                min="1"
                max="20"
                value={settings.autoRestartMaxRetries ?? 5}
                onChange={e => updateDraftSetting('autoRestartMaxRetries', parseInt(e.target.value) || 5)}
                disabled={!(settings.autoRestartOnCrash ?? true)}
                style={{ width: 128 }}
              />
            </div>
          </div>
        </section>

        {/* Scheduled Tasks / Automation */}
        <section className="settings-card">
          <div className="settings-card-header">
            <h2 className="settings-card-title">Scheduled Tasks / Automation</h2>
            <p className="settings-card-subtitle">
              Automate server management tasks, such as periodic restarts or executing commands
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
            {scheduledJobs.length === 0 ? (
              <p className="settings-row-helper" style={{ padding: '4px 0' }}>
                No scheduled tasks configured.
              </p>
            ) : (
              scheduledJobs.map((job) => (
                <div key={job.id} className="settings-task-card">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="settings-row-label">{job.name}</span>
                      <span className={`badge ${job.enabled ? 'badge-success' : 'badge-neutral'}`}>
                        {job.enabled ? 'Active' : 'Disabled'}
                      </span>
                    </div>
                    <p className="settings-row-helper" style={{ marginTop: 2 }}>
                      {job.type === 'restart'
                        ? `Restart server every ${job.intervalHours} hours${job.warningSeconds ? ` with ${job.warningSeconds}s warning` : ''}`
                        : `Run command '${job.command}' every ${job.intervalHours} hours`}
                    </p>
                    {job.enabled && job.nextRunTime && (
                      <p className="settings-row-helper mono" style={{ color: 'var(--color-accent)', marginTop: 2 }}>
                        Next run: {new Date(job.nextRunTime).toLocaleString()}
                      </p>
                    )}
                  </div>
                  <div className="settings-row-control">
                    <label className="toggle">
                      <input
                        type="checkbox"
                        checked={job.enabled}
                        onChange={() => handleToggleJob(job.id, job.enabled)}
                      />
                      <span className="toggle-slider" />
                    </label>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => handleDeleteJob(job.id)}
                    >
                      <Trash2 size={14} strokeWidth={1.5} /> Delete
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleAddJob} className="settings-task-form">
            <h3 className="settings-task-form-title">Add New Scheduled Task</h3>

            <div className="settings-task-grid">
              <label className="settings-task-label">Task Name</label>
              <input
                type="text"
                className="input"
                placeholder="e.g. Daily Restart"
                value={newJobName}
                onChange={e => setNewJobName(e.target.value)}
                style={{ width: '100%' }}
              />
            </div>

            <div className="settings-task-grid">
              <label className="settings-task-label">Task Type</label>
              <select
                className="select"
                value={newJobType}
                onChange={e => setNewJobType(e.target.value)}
                style={{ width: 180 }}
              >
                <option value="restart">Restart Server</option>
                <option value="command">Run Command</option>
              </select>
            </div>

            <div className="settings-task-grid">
              <label className="settings-task-label">Interval (hours)</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                className="input"
                placeholder="e.g. 12"
                value={newJobInterval}
                onChange={e => setNewJobInterval(e.target.value)}
                style={{ width: 128 }}
              />
            </div>

            {newJobType === 'restart' && (
              <div className="settings-task-grid">
                <label className="settings-task-label">Warning Countdown (s)</label>
                <input
                  type="number"
                  min="0"
                  className="input"
                  placeholder="e.g. 60"
                  value={newJobWarning}
                  onChange={e => setNewJobWarning(e.target.value)}
                  style={{ width: 128 }}
                />
              </div>
            )}

            {newJobType === 'command' && (
              <div className="settings-task-grid">
                <label className="settings-task-label">Command</label>
                <input
                  type="text"
                  className="input"
                  placeholder="e.g. save-all"
                  value={newJobCommand}
                  onChange={e => setNewJobCommand(e.target.value)}
                  style={{ width: '100%' }}
                />
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
              <button type="submit" className="btn btn-primary btn-sm">
                <Plus size={14} strokeWidth={1.5} /> Add Task
              </button>
            </div>
          </form>
        </section>

        {/* Discord Webhook Notifications */}
        <section className="settings-card">
          <div className="settings-card-header">
            <h2 className="settings-card-title">Discord Webhook Notifications</h2>
            <p className="settings-card-subtitle">
              Receive real-time notifications on your Discord server when status changes occur
            </p>
          </div>

          <div className="settings-row-split">
            <div className="settings-row-info">
              <label className="settings-row-label">Discord Webhook URL</label>
              <p className="settings-row-helper">
                POST requests will be sent to this URL when enabled events occur
              </p>
            </div>
            <div className="settings-row-control" style={{ width: '55%', minWidth: 260 }}>
              <input
                className="input"
                type="text"
                placeholder="https://discord.com/api/webhooks/..."
                value={webhookUrl}
                onChange={e => handleWebhookUrlChange(e.target.value)}
                style={{ flex: 1, minWidth: 180 }}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleTestWebhook}
                disabled={testingWebhook || !webhookUrl}
              >
                <Send size={14} strokeWidth={1.5} />
                {testingWebhook ? 'Sending...' : 'Send Test'}
              </button>
            </div>
          </div>

          <div className="settings-row-split">
            <div className="settings-row-info">
              <label className="settings-row-label">Server Started</label>
              <p className="settings-row-helper">
                Notify when the server goes online and is ready for players
              </p>
            </div>
            <div className="settings-row-control">
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={webhookToggles.start ?? true}
                  onChange={e => handleWebhookToggleChange('start', e.target.checked)}
                />
                <span className="toggle-slider" />
              </label>
            </div>
          </div>

          <div className="settings-row-split">
            <div className="settings-row-info">
              <label className="settings-row-label">Server Stopped</label>
              <p className="settings-row-helper">Notify when the server is stopped or shut down</p>
            </div>
            <div className="settings-row-control">
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={webhookToggles.stop ?? true}
                  onChange={e => handleWebhookToggleChange('stop', e.target.checked)}
                />
                <span className="toggle-slider" />
              </label>
            </div>
          </div>

          <div className="settings-row-split">
            <div className="settings-row-info">
              <label className="settings-row-label">Server Crashed</label>
              <p className="settings-row-helper">Notify when the server crashes or fails to restart</p>
            </div>
            <div className="settings-row-control">
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={webhookToggles.crash ?? true}
                  onChange={e => handleWebhookToggleChange('crash', e.target.checked)}
                />
                <span className="toggle-slider" />
              </label>
            </div>
          </div>

          <div className="settings-row-split">
            <div className="settings-row-info">
              <label className="settings-row-label">Backup Complete</label>
              <p className="settings-row-helper">
                Notify when a world/server backup has successfully finished
              </p>
            </div>
            <div className="settings-row-control">
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={webhookToggles.backup ?? true}
                  onChange={e => handleWebhookToggleChange('backup', e.target.checked)}
                />
                <span className="toggle-slider" />
              </label>
            </div>
          </div>
        </section>

        {/* App Settings */}
        <section className="settings-card">
          <div className="settings-card-header">
            <h2 className="settings-card-title">App Settings</h2>
            <p className="settings-card-subtitle">Application-level configuration and server switching</p>
          </div>

          <div className="settings-row-split">
            <div className="settings-row-info">
              <label className="settings-row-label">Switch / Reconfigure Server</label>
              <p className="settings-row-helper">Go back to the welcome screen to set up a different server</p>
            </div>
            <div className="settings-row-control">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={async () => {
                  await window.api.settings.set('onboardingComplete', false)
                  window.location.reload()
                }}
              >
                <RotateCcw size={14} strokeWidth={1.5} />
                Switch / Reconfigure Server
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Sticky Unsaved Changes Bar */}
      {hasUnsavedChanges && (
        <div className="settings-unsaved-bar" role="status" aria-live="polite">
          <div className="settings-unsaved-status">
            <span className="settings-unsaved-dot" aria-hidden="true" />
            <span>You have unsaved changes</span>
          </div>
          <div className="settings-unsaved-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleDiscardChanges}
              disabled={saving}
            >
              Discard
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleSaveChanges}
              disabled={saving}
            >
              {saving ? 'Saving...' : 'Save changes'}
            </button>
          </div>
        </div>
      )}

      <ImportServerModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onImportSuccess={handleImportSuccess}
      />
    </div>
  )
}

export default SettingsPage
