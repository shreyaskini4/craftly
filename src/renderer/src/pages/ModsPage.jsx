import { useState, useEffect, useCallback, useMemo } from 'react'
import {
  Search,
  Download,
  Trash2,
  Package,
  Check,
  Loader2,
  RefreshCw,
  ArrowUpCircle,
  Upload
} from 'lucide-react'
import { toast } from 'sonner'
import useModStore from '../stores/modStore'
import './ModsPage.css'

const GAME_VERSIONS = [
  '1.21.5',
  '1.21.4',
  '1.21.3',
  '1.21.2',
  '1.21.1',
  '1.21',
  '1.20.6',
  '1.20.4',
  '1.20.1'
]

const LOADERS = [
  { value: '', label: 'All loaders' },
  { value: 'fabric', label: 'Fabric' },
  { value: 'forge', label: 'Forge' },
  { value: 'neoforge', label: 'NeoForge' },
  { value: 'quilt', label: 'Quilt' },
  { value: 'paper', label: 'Paper' }
]

const CATEGORIES = [
  { value: '', label: 'All categories' },
  { value: 'optimization', label: 'Optimization' },
  { value: 'worldgen', label: 'Worldgen' },
  { value: 'technology', label: 'Technology' },
  { value: 'magic', label: 'Magic' },
  { value: 'utility', label: 'Utility' },
  { value: 'library', label: 'Library' }
]

const KNOWN_LOADERS = new Set(['fabric', 'forge', 'neoforge', 'quilt', 'paper', 'spigot', 'bukkit'])

function formatDownloads(num) {
  if (!num && num !== 0) return '0'
  if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`
  if (num >= 1000) return `${(num / 1000).toFixed(1)}k`
  return String(num)
}

function getHitBadges(hit) {
  const categories = hit.categories || []
  const loaders = categories.filter((c) => KNOWN_LOADERS.has(c.toLowerCase()))
  const otherCats = categories.filter((c) => !KNOWN_LOADERS.has(c.toLowerCase()))
  const latestVersion =
    hit.latest_version ||
    (Array.isArray(hit.versions) && hit.versions.length > 0
      ? hit.versions[hit.versions.length - 1]
      : null)

  return {
    loaders: loaders.slice(0, 2),
    categories: loaders.length === 0 ? otherCats.slice(0, 2) : otherCats.slice(0, 1),
    latestVersion
  }
}

function ModsPage() {
  const [activeTab, setActiveTab] = useState('browse')
  const {
    searchResults,
    loading,
    installing,
    installedMods,
    availableUpdates,
    checkingUpdates,
    updating
  } = useModStore()

  const search = useModStore((state) => state.search)
  const install = useModStore((state) => state.install)
  const uninstall = useModStore((state) => state.uninstall)
  const loadInstalled = useModStore((state) => state.loadInstalled)
  const setFilters = useModStore((state) => state.setFilters)
  const checkUpdates = useModStore((state) => state.checkUpdates)
  const updateMod = useModStore((state) => state.updateMod)
  const updateAll = useModStore((state) => state.updateAll)

  const [query, setQuery] = useState('')
  const [gameVersion, setGameVersion] = useState('')
  const [loader, setLoader] = useState('')
  const [category, setCategory] = useState('')
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [importing, setImporting] = useState(false)

  useEffect(() => {
    loadInstalled()
    window.api.settings
      .get()
      .then((s) => {
        if (s) {
          if (s.serverVersion) setGameVersion(s.serverVersion)
          if (['fabric', 'forge', 'neoforge', 'quilt', 'paper'].includes(s.serverType)) {
            setLoader(s.serverType)
          }
        }
      })
      .catch((err) => console.error('Failed to load settings', err))
  }, [loadInstalled])

  const handleSearch = useCallback(() => {
    setFilters({ gameVersion, loader })
    search(query, false)
  }, [query, gameVersion, loader, setFilters, search])

  useEffect(() => {
    const timer = setTimeout(() => {
      if (query.length >= 2 || query.length === 0) {
        handleSearch()
      }
    }, 450)
    return () => clearTimeout(timer)
  }, [query, gameVersion, loader, handleSearch])

  const handleInstallDirect = async (projectId, title) => {
    try {
      toast.promise(install(projectId, null), {
        loading: `Installing ${title}...`,
        success: `${title} installed`,
        error: `Failed to install ${title}`
      })
    } catch (err) {
      toast.error(err.message)
    }
  }

  const handleUninstall = async (filename, title) => {
    try {
      await uninstall(filename)
      toast.success(`${title || filename} uninstalled`)
    } catch (err) {
      toast.error(err.message)
    }
  }

  const handleImportMrpack = async () => {
    setImporting(true)
    const toastId = 'import-mrpack-toast'

    const progressHandler = (progress) => {
      if (progress) {
        const percent = progress.percent !== undefined ? progress.percent : 0
        const name = progress.name ? ` (${progress.name})` : ''
        toast.loading(`Importing modpack: ${percent}%${name}`, { id: toastId })
      }
    }

    const handler = window.api.on?.downloadProgress
      ? window.api.on.downloadProgress(progressHandler)
      : null

    try {
      const result = await window.api.mods.importMrpack()
      if (result) {
        await loadInstalled()
        toast.success(`Installed ${result.totalInstalled} mods from ${result.name}`, { id: toastId })
        if (result.warning) {
          toast.warning(result.warning)
        }
      } else {
        toast.dismiss(toastId)
      }
    } catch (err) {
      toast.error(`Failed to import modpack: ${err.message || err}`, { id: toastId })
    } finally {
      setImporting(false)
      if (handler && window.api.removeListener?.downloadProgress) {
        window.api.removeListener.downloadProgress(handler)
      }
    }
  }

  const handleLoadMore = () => {
    search(query, true)
  }

  const clearFilters = () => {
    setQuery('')
    setGameVersion('')
    setLoader('')
    setCategory('')
  }

  const isInstalled = (projectId) => {
    return installedMods.some((m) => m.projectId === projectId)
  }

  const filteredHits = useMemo(() => {
    if (!category) return searchResults.hits
    const target = category.toLowerCase()
    return searchResults.hits.filter((hit) =>
      (hit.categories || []).some((c) => c.toLowerCase() === target)
    )
  }, [searchResults.hits, category])

  const versionOptions = useMemo(() => {
    if (gameVersion && !GAME_VERSIONS.includes(gameVersion)) {
      return [gameVersion, ...GAME_VERSIONS]
    }
    return GAME_VERSIONS
  }, [gameVersion])

  const hasActiveFilters = Boolean(query.trim() || gameVersion || loader || category)

  return (
    <div className="mods-page slide-up">
      {/* ── Page Header ── */}
      <div className="mods-header">
        <div className="mods-header-title">
          <h1>Mods</h1>
          <p>Browse Modrinth packages and manage installed server mods</p>
        </div>

        <div className="mods-header-actions">
          <button
            className="btn btn-secondary btn-sm"
            onClick={checkUpdates}
            disabled={checkingUpdates || installedMods.length === 0}
            title={installedMods.length === 0 ? 'Install mods to check for updates' : 'Check Modrinth for updates'}
          >
            {checkingUpdates ? (
              <>
                <Loader2 size={14} strokeWidth={1.5} className="spin" />
                Checking...
              </>
            ) : (
              <>
                <RefreshCw size={14} strokeWidth={1.5} />
                Check updates
              </>
            )}
          </button>

          {availableUpdates.length > 0 && (
            <button
              className="btn btn-primary btn-sm"
              onClick={updateAll}
              disabled={Object.values(updating).some(Boolean)}
            >
              <ArrowUpCircle size={14} strokeWidth={1.5} />
              Update all ({availableUpdates.length})
            </button>
          )}

          <button
            className="btn btn-secondary btn-sm"
            onClick={handleImportMrpack}
            disabled={importing}
          >
            {importing ? (
              <>
                <Loader2 size={14} strokeWidth={1.5} className="spin" />
                Importing...
              </>
            ) : (
              <>
                <Upload size={14} strokeWidth={1.5} />
                Import .mrpack
              </>
            )}
          </button>
        </div>
      </div>

      {/* ── Tabs ── */}
      <div className="tabs" role="tablist">
        <button
          role="tab"
          aria-selected={activeTab === 'browse'}
          className={`tab ${activeTab === 'browse' ? 'active' : ''}`}
          onClick={() => setActiveTab('browse')}
        >
          Browse Modrinth
        </button>
        <button
          role="tab"
          aria-selected={activeTab === 'installed'}
          className={`tab ${activeTab === 'installed' ? 'active' : ''}`}
          onClick={() => setActiveTab('installed')}
        >
          Installed
          <span className="mods-tab-count">{installedMods.length}</span>
        </button>
      </div>

      {/* ── Browse Modrinth Tab ── */}
      {activeTab === 'browse' && (
        <>
          <div className="mods-filter-bar">
            <div className="mods-search-wrap">
              <Search size={15} strokeWidth={1.5} className="mods-search-icon" />
              <input
                type="text"
                className="mods-search-input"
                placeholder="Search Modrinth mods..."
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setShowSuggestions(true)
                }}
                onFocus={() => setShowSuggestions(true)}
                onBlur={() => setTimeout(() => setShowSuggestions(false), 180)}
                aria-label="Search Modrinth mods"
              />

              {showSuggestions && query.trim().length > 0 && searchResults.hits.length > 0 && (
                <div className="mods-suggestions">
                  {searchResults.hits.slice(0, 6).map((hit) => (
                    <div
                      key={hit.project_id}
                      className="mods-suggestion-item"
                      onMouseDown={() => {
                        setQuery(hit.title)
                        setShowSuggestions(false)
                      }}
                    >
                      {hit.icon_url ? (
                        <img src={hit.icon_url} alt={hit.title} className="mods-suggestion-icon" />
                      ) : (
                        <div className="mods-suggestion-icon">
                          <Package size={14} strokeWidth={1.5} />
                        </div>
                      )}
                      <span className="mods-suggestion-title">{hit.title}</span>
                      <span className="mods-suggestion-downloads">
                        <Download size={12} strokeWidth={1.5} />
                        {formatDownloads(hit.downloads)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <select
              className="mods-filter-select"
              value={gameVersion}
              onChange={(e) => setGameVersion(e.target.value)}
              aria-label="Game Version"
            >
              <option value="">All versions</option>
              {versionOptions.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>

            <select
              className="mods-filter-select"
              value={loader}
              onChange={(e) => setLoader(e.target.value)}
              aria-label="Mod Loader"
            >
              {LOADERS.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
            </select>

            <select
              className="mods-filter-select"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Category"
            >
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          {loading && searchResults.hits.length === 0 ? (
            <div className="mods-list" aria-busy="true" aria-label="Loading mods">
              {Array.from({ length: 7 }).map((_, i) => (
                <div key={i} className="mod-skeleton-row">
                  <div className="skeleton mod-skeleton-icon" />
                  <div className="mod-skeleton-body">
                    <div className="skeleton mod-skeleton-title" />
                    <div className="skeleton mod-skeleton-desc" />
                  </div>
                  <div className="skeleton mod-skeleton-meta" />
                  <div className="skeleton mod-skeleton-btn" />
                </div>
              ))}
            </div>
          ) : filteredHits.length === 0 ? (
            <div className="empty-state mods-empty-state">
              <Package size={28} strokeWidth={1.5} className="mods-empty-icon" />
              <div className="mods-empty-title">No matching mods found</div>
              <p className="mods-empty-desc">
                {category && searchResults.hits.length > 0
                  ? `No loaded results match the "${category}" category. Try clearing the category filter or loading more results.`
                  : 'Try adjusting your search query, game version, or loader filter.'}
              </p>
              {hasActiveFilters && (
                <div className="mods-empty-actions">
                  <button className="btn btn-secondary btn-sm" onClick={clearFilters}>
                    Clear filters
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="mods-results-meta">
                <span className="mods-results-meta-title">
                  {query.trim() ? `Results for "${query.trim()}"` : 'Popular on Modrinth'}
                </span>
                <span className="mods-results-count">
                  {filteredHits.length}
                  {searchResults.totalHits > 0 && !category
                    ? ` of ${searchResults.totalHits.toLocaleString()}`
                    : ''}{' '}
                  mods
                </span>
              </div>

              <div className="mods-list">
                {filteredHits.map((hit) => {
                  const installed = isInstalled(hit.project_id)
                  const updateAvailable = availableUpdates.find(
                    (u) => u.projectId === hit.project_id
                  )
                  const isInstalling = Boolean(installing[hit.project_id])
                  const isUpdating = Boolean(updating[hit.project_id])
                  const { loaders, categories, latestVersion } = getHitBadges(hit)

                  return (
                    <div key={hit.project_id} className="mod-row">
                      {hit.icon_url ? (
                        <img
                          className="mod-row-icon"
                          src={hit.icon_url}
                          alt={hit.title}
                          loading="lazy"
                        />
                      ) : (
                        <div className="mod-row-icon">
                          <Package size={16} strokeWidth={1.5} />
                        </div>
                      )}

                      <div className="mod-row-main">
                        <div className="mod-row-title-line">
                          <span className="mod-row-name">{hit.title}</span>
                          <div className="mod-row-badges">
                            {loaders.map((l) => (
                              <span key={l} className="badge badge-neutral">
                                {l}
                              </span>
                            ))}
                            {categories.map((cat) => (
                              <span key={cat} className="badge badge-neutral">
                                {cat}
                              </span>
                            ))}
                            {latestVersion && (
                              <span className="badge badge-neutral mod-row-version-badge">
                                {latestVersion}
                              </span>
                            )}
                          </div>
                        </div>
                        <p className="mod-row-desc" title={hit.description}>
                          {hit.description || 'No description provided.'}
                        </p>
                      </div>

                      <div className="mod-row-right">
                        <span
                          className="mod-row-downloads"
                          title={`${(hit.downloads || 0).toLocaleString()} downloads`}
                        >
                          <Download size={13} strokeWidth={1.5} />
                          {formatDownloads(hit.downloads)}
                        </span>

                        <div className="mod-row-action">
                          {updateAvailable ? (
                            <button
                              className="btn btn-primary btn-sm"
                              onClick={() => updateMod(updateAvailable)}
                              disabled={isUpdating}
                            >
                              {isUpdating ? (
                                <>
                                  <Loader2 size={14} strokeWidth={1.5} className="spin" />
                                  Updating
                                </>
                              ) : (
                                <>
                                  <ArrowUpCircle size={14} strokeWidth={1.5} />
                                  Update
                                </>
                              )}
                            </button>
                          ) : installed ? (
                            <span className="badge badge-success mod-installed-pill">
                              <Check size={13} strokeWidth={1.75} />
                              Installed
                            </span>
                          ) : isInstalling ? (
                            <button className="btn btn-secondary btn-sm" disabled>
                              <Loader2 size={14} strokeWidth={1.5} className="spin" />
                              Installing
                            </button>
                          ) : (
                            <button
                              className="btn btn-primary btn-sm"
                              onClick={() => handleInstallDirect(hit.project_id, hit.title)}
                            >
                              <Download size={14} strokeWidth={1.5} />
                              Install
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>

              {searchResults.hits.length < searchResults.totalHits && (
                <div className="mods-load-more">
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={handleLoadMore}
                    disabled={loading}
                  >
                    {loading ? (
                      <>
                        <Loader2 size={14} strokeWidth={1.5} className="spin" />
                        Loading more...
                      </>
                    ) : (
                      'Load more'
                    )}
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* ── Installed Mods Tab ── */}
      {activeTab === 'installed' && (
        <>
          {installedMods.length === 0 ? (
            <div className="empty-state mods-empty-state">
              <Package size={28} strokeWidth={1.5} className="mods-empty-icon" />
              <div className="mods-empty-title">No mods installed yet</div>
              <p className="mods-empty-desc">
                No mods installed yet — browse Modrinth or import a .mrpack file
              </p>
              <div className="mods-empty-actions">
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => setActiveTab('browse')}
                >
                  Browse Modrinth
                </button>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={handleImportMrpack}
                  disabled={importing}
                >
                  <Upload size={14} strokeWidth={1.5} />
                  Import .mrpack
                </button>
              </div>
            </div>
          ) : (
            <div className="mods-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Mod</th>
                    <th>Version</th>
                    <th>Loader</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {installedMods.map((mod) => {
                    const updateAvailable = availableUpdates.find(
                      (u) => u.projectId === mod.projectId
                    )
                    const isUpdating = Boolean(updating[mod.projectId])
                    const modLoader = mod.loader || (mod.loaders && mod.loaders[0]) || null

                    return (
                      <tr key={mod.filename}>
                        <td>
                          <div className="mods-table-mod">
                            {mod.iconUrl ? (
                              <img
                                src={mod.iconUrl}
                                alt={mod.title || mod.filename}
                                className="mods-table-icon"
                              />
                            ) : (
                              <div className="mods-table-icon">
                                <Package size={14} strokeWidth={1.5} />
                              </div>
                            )}
                            <div className="mods-table-name-wrap">
                              <span className="mods-table-name">
                                {mod.title || mod.filename}
                              </span>
                              {mod.title && (
                                <span className="mods-table-filename">{mod.filename}</span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="mods-table-version">
                            {mod.versionNumber ? `v${mod.versionNumber}` : '—'}
                          </span>
                        </td>
                        <td>
                          {modLoader ? (
                            <span className="badge badge-neutral" style={{ textTransform: 'capitalize' }}>
                              {modLoader}
                            </span>
                          ) : (
                            <span className="mods-table-version">—</span>
                          )}
                        </td>
                        <td>
                          {updateAvailable ? (
                            <span className="badge badge-warning">
                              Update v{updateAvailable.latestVersionNumber}
                            </span>
                          ) : (
                            <span className="badge badge-success">Up to date</span>
                          )}
                        </td>
                        <td>
                          <div className="mods-table-actions">
                            {updateAvailable && (
                              <button
                                className="btn btn-primary btn-sm"
                                onClick={() => updateMod(updateAvailable)}
                                disabled={isUpdating}
                              >
                                {isUpdating ? (
                                  <>
                                    <Loader2 size={14} strokeWidth={1.5} className="spin" />
                                    Updating
                                  </>
                                ) : (
                                  <>
                                    <ArrowUpCircle size={14} strokeWidth={1.5} />
                                    Update
                                  </>
                                )}
                              </button>
                            )}
                            <button
                              className="btn btn-danger btn-sm"
                              onClick={() => handleUninstall(mod.filename, mod.title)}
                              title={`Uninstall ${mod.title || mod.filename}`}
                            >
                              <Trash2 size={14} strokeWidth={1.5} />
                              Uninstall
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default ModsPage
