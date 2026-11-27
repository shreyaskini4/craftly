import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import {
  Play,
  Square,
  RotateCcw,
  Trash2,
  Terminal as TerminalIcon,
  CornerDownLeft,
  Search,
  X,
  ArrowDownToLine
} from 'lucide-react'
import { toast } from 'sonner'
import useServerStore from '../stores/serverStore'
import './SubPages.css'

const COMMAND_SUGGESTIONS = [
  { cmd: 'help', desc: 'View list of available commands', usage: 'help [command]' },
  { cmd: 'op', desc: 'Grant operator status to a player', usage: 'op <player>' },
  { cmd: 'deop', desc: 'Revoke operator status from a player', usage: 'deop <player>' },
  { cmd: 'whitelist', desc: 'Manage server whitelist', usage: 'whitelist <add|remove|list|on|off|reload>' },
  { cmd: 'ban', desc: 'Ban a player from the server', usage: 'ban <player> [reason]' },
  { cmd: 'ban-ip', desc: 'Ban an IP address', usage: 'ban-ip <ip|player> [reason]' },
  { cmd: 'pardon', desc: 'Unban a player', usage: 'pardon <player>' },
  { cmd: 'pardon-ip', desc: 'Unban an IP address', usage: 'pardon-ip <ip>' },
  { cmd: 'kick', desc: 'Kick a player from the server', usage: 'kick <player> [reason]' },
  { cmd: 'gamemode', desc: 'Set player game mode', usage: 'gamemode <survival|creative|adventure|spectator> [player]' },
  { cmd: 'difficulty', desc: 'Set game difficulty', usage: 'difficulty <peaceful|easy|normal|hard>' },
  { cmd: 'weather', desc: 'Set the weather', usage: 'weather <clear|rain|thunder> [duration]' },
  { cmd: 'time', desc: 'Change or query world time', usage: 'time <set|add|query> <value>' },
  { cmd: 'gamerule', desc: 'Set or query a game rule value', usage: 'gamerule <rule> [value]' },
  { cmd: 'tp', desc: 'Teleport players or coordinates', usage: 'tp [target] <destination>' },
  { cmd: 'teleport', desc: 'Teleport players or coordinates', usage: 'teleport [target] <destination>' },
  { cmd: 'give', desc: 'Give an item to a player', usage: 'give <player> <item> [amount]' },
  { cmd: 'say', desc: 'Broadcast a message to all players', usage: 'say <message>' },
  { cmd: 'tell', desc: 'Send a private message to a player', usage: 'tell <player> <message>' },
  { cmd: 'msg', desc: 'Send a private message to a player', usage: 'msg <player> <message>' },
  { cmd: 'list', desc: 'List players currently on the server', usage: 'list [uuids]' },
  { cmd: 'save-all', desc: 'Save server state to disk', usage: 'save-all [flush]' },
  { cmd: 'save-off', desc: 'Disable automatic server saves', usage: 'save-off' },
  { cmd: 'save-on', desc: 'Enable automatic server saves', usage: 'save-on' },
  { cmd: 'stop', desc: 'Gracefully save and stop the server', usage: 'stop' },
  { cmd: 'restart', desc: 'Restart the server process', usage: 'restart' },
  { cmd: 'reload', desc: 'Reload server configuration and datapacks', usage: 'reload' },
  { cmd: 'seed', desc: 'Display the world seed', usage: 'seed' },
  { cmd: 'tps', desc: 'Display server TPS performance', usage: 'tps' },
  { cmd: 'version', desc: 'Check server software version', usage: 'version' }
]

const LEVEL_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'info', label: 'Info' },
  { id: 'warn', label: 'Warn' },
  { id: 'error', label: 'Error' }
]

function getLineLevel(line) {
  if (!line) return 'default'
  if (line.type === 'error' || line.type === 'stderr') return 'error'
  if (line.type === 'warn') return 'warn'
  if (line.type === 'info') return 'info'

  const upper = (line.text || '').toUpperCase()
  if (upper.includes('ERROR') || upper.includes('SEVERE') || upper.includes('FATAL')) {
    return 'error'
  }
  if (upper.includes('WARN')) {
    return 'warn'
  }
  if (upper.includes('INFO')) {
    return 'info'
  }
  return 'default'
}

function formatTime(ts) {
  if (!ts) return ''
  if (typeof ts === 'string' && /^\d{1,2}:\d{2}(:\d{2})?$/.test(ts.trim())) {
    return ts.trim()
  }
  const d = new Date(ts)
  if (Number.isNaN(d.getTime())) {
    return String(ts)
  }
  return d.toLocaleTimeString('en-US', { hour12: false })
}

function ConsolePage() {
  const { status, consoleLines } = useServerStore()
  const clearConsole = useServerStore(state => state.clearConsole)

  const [command, setCommand] = useState('')
  const [commandHistory, setCommandHistory] = useState([])
  const [historyIndex, setHistoryIndex] = useState(-1)
  const [suggestions, setSuggestions] = useState([])
  const [selectedSuggestionIndex, setSelectedSuggestionIndex] = useState(0)
  const [showSuggestions, setShowSuggestions] = useState(false)

  const [searchQuery, setSearchQuery] = useState('')
  const [levelFilter, setLevelFilter] = useState('all')
  const [autoScroll, setAutoScroll] = useState(true)

  const consoleEndRef = useRef(null)
  const consoleContainerRef = useRef(null)
  const inputRef = useRef(null)

  const filteredLines = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return consoleLines.filter(line => {
      const level = getLineLevel(line)
      if (levelFilter !== 'all' && level !== levelFilter) {
        return false
      }
      if (q && !(line.text || '').toLowerCase().includes(q)) {
        return false
      }
      return true
    })
  }, [consoleLines, searchQuery, levelFilter])

  useEffect(() => {
    if (autoScroll && consoleContainerRef.current) {
      const el = consoleContainerRef.current
      el.scrollTop = el.scrollHeight
    }
  }, [filteredLines, autoScroll])

  // Compute suggestions based on input
  useEffect(() => {
    const raw = command.trimStart()
    if (!raw) {
      setSuggestions([])
      setShowSuggestions(false)
      setSelectedSuggestionIndex(0)
      return
    }

    const clean = raw.startsWith('/') ? raw.slice(1) : raw
    const parts = clean.split(' ')
    const firstWord = parts[0].toLowerCase()

    // Only show command suggestions while typing the first command token
    if (parts.length === 1 && firstWord.length > 0) {
      const matches = COMMAND_SUGGESTIONS.filter(item =>
        item.cmd.toLowerCase().startsWith(firstWord)
      )
      setSuggestions(matches)
      setShowSuggestions(matches.length > 0)
      setSelectedSuggestionIndex(0)
    } else {
      setSuggestions([])
      setShowSuggestions(false)
      setSelectedSuggestionIndex(0)
    }
  }, [command])

  const handleScroll = useCallback(() => {
    const el = consoleContainerRef.current
    if (!el) return
    const isAtBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 50
    setAutoScroll(isAtBottom)
  }, [])

  const handleToggleAutoScroll = () => {
    const next = !autoScroll
    setAutoScroll(next)
    if (next && consoleContainerRef.current) {
      consoleContainerRef.current.scrollTop = consoleContainerRef.current.scrollHeight
    }
  }

  const handleSendCommand = async (textToSend) => {
    const cmd = (textToSend || command).trim()
    if (!cmd) return
    try {
      await window.api.server.sendCommand(cmd)
      setCommandHistory(prev => [cmd, ...prev.slice(0, 99)])
      setCommand('')
      setHistoryIndex(-1)
      setShowSuggestions(false)
      setAutoScroll(true)
    } catch (err) {
      toast.error(err.message || 'Failed to send command')
    }
  }

  const applySuggestion = (suggestion) => {
    if (!suggestion) return
    const isSlash = command.trimStart().startsWith('/')
    const nextVal = (isSlash ? '/' : '') + suggestion.cmd + ' '
    setCommand(nextVal)
    setShowSuggestions(false)
    if (inputRef.current) {
      inputRef.current.focus()
    }
  }

  const handleKeyDown = (e) => {
    if (showSuggestions && suggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setSelectedSuggestionIndex(prev => (prev + 1) % suggestions.length)
        return
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setSelectedSuggestionIndex(prev => (prev - 1 + suggestions.length) % suggestions.length)
        return
      } else if (e.key === 'Tab') {
        e.preventDefault()
        const selected = suggestions[selectedSuggestionIndex] || suggestions[0]
        applySuggestion(selected)
        return
      } else if (e.key === 'Enter') {
        const currentTrimmed = command.trim().replace(/^\//, '').toLowerCase()
        const selected = suggestions[selectedSuggestionIndex]
        if (selected && selected.cmd.toLowerCase() === currentTrimmed) {
          handleSendCommand()
        } else if (selected) {
          e.preventDefault()
          applySuggestion(selected)
          return
        } else {
          handleSendCommand()
        }
        return
      } else if (e.key === 'Escape') {
        e.preventDefault()
        setShowSuggestions(false)
        return
      }
    }

    // Default History navigation when suggestions are not open
    if (e.key === 'Enter') {
      handleSendCommand()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (historyIndex < commandHistory.length - 1) {
        const newIndex = historyIndex + 1
        setHistoryIndex(newIndex)
        setCommand(commandHistory[newIndex])
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (historyIndex > 0) {
        const newIndex = historyIndex - 1
        setHistoryIndex(newIndex)
        setCommand(commandHistory[newIndex])
      } else {
        setHistoryIndex(-1)
        setCommand('')
      }
    }
  }

  const handleStart = async () => {
    try {
      await window.api.server.start()
      toast.success('Server starting...')
    } catch (err) { toast.error(err.message) }
  }

  const handleStop = async () => {
    try {
      await window.api.server.stop()
      toast.success('Server stopping...')
    } catch (err) { toast.error(err.message) }
  }

  const handleRestart = async () => {
    try {
      await window.api.server.restart()
      toast.success('Server restarting...')
    } catch (err) { toast.error(err.message) }
  }

  const isOnline = status === 'online'
  const isOffline = status === 'offline'

  return (
    <div className="console-page slide-up">
      <div className="page-header">
        <div>
          <h1 className="page-title">Console</h1>
          <p className="page-subtitle">Server log output and command input</p>
        </div>
        <div className="page-header-actions">
          {isOffline ? (
            <button className="btn btn-primary btn-sm no-drag" onClick={handleStart}>
              <Play size={14} strokeWidth={1.5} /> Start
            </button>
          ) : (
            <>
              <button className="btn btn-danger btn-sm no-drag" onClick={handleStop} disabled={!isOnline}>
                <Square size={14} strokeWidth={1.5} /> Stop
              </button>
              <button className="btn btn-secondary btn-sm no-drag" onClick={handleRestart} disabled={!isOnline}>
                <RotateCcw size={14} strokeWidth={1.5} /> Restart
              </button>
            </>
          )}
        </div>
      </div>

      <div className="console-panel">
        {/* Toolbar */}
        <div className="console-panel-toolbar">
          <div className="console-toolbar-left">
            <div className="console-search-wrap">
              <span className="console-search-icon">
                <Search size={14} strokeWidth={1.5} />
              </span>
              <input
                type="text"
                className="console-search-input"
                placeholder="Search logs..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                aria-label="Search logs"
              />
              {searchQuery && (
                <button
                  type="button"
                  className="console-search-clear"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                >
                  <X size={12} strokeWidth={1.5} />
                </button>
              )}
            </div>

            <div className="console-filter-pills" role="group" aria-label="Filter log level">
              {LEVEL_FILTERS.map(f => (
                <button
                  key={f.id}
                  type="button"
                  className={`console-filter-pill level-${f.id} ${levelFilter === f.id ? 'active' : ''}`}
                  onClick={() => setLevelFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="console-toolbar-right">
            <button
              type="button"
              className={`console-autoscroll-btn ${autoScroll ? 'active' : ''}`}
              onClick={handleToggleAutoScroll}
              aria-pressed={autoScroll}
            >
              <ArrowDownToLine size={14} strokeWidth={1.5} />
              Auto-scroll
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={clearConsole}
            >
              <Trash2 size={14} strokeWidth={1.5} />
              Clear
            </button>
          </div>
        </div>

        {/* Log Output */}
        <div
          className="console-log-viewport"
          ref={consoleContainerRef}
          onScroll={handleScroll}
        >
          {consoleLines.length === 0 ? (
            <div className="console-log-empty">
              <TerminalIcon size={24} strokeWidth={1.5} style={{ opacity: 0.4 }} />
              <span>No console output yet. Start the server to see logs.</span>
            </div>
          ) : filteredLines.length === 0 ? (
            <div className="console-log-empty">
              <span>No log entries match your current filter.</span>
            </div>
          ) : (
            filteredLines.map(line => {
              const level = getLineLevel(line)
              return (
                <div key={line.id} className={`console-log-row level-${level}`}>
                  <span className="console-log-time">{formatTime(line.timestamp)}</span>
                  <span className="console-log-text">{line.text}</span>
                </div>
              )
            })
          )}
          <div ref={consoleEndRef} />
        </div>

        {/* Command Input pinned to bottom */}
        <div className="console-input-wrap">
          {showSuggestions && suggestions.length > 0 && isOnline && (
            <div
              role="listbox"
              aria-label="Command suggestions"
              id="console-autocomplete-list"
              className="console-autocomplete"
            >
              <div className="console-autocomplete-header">
                <span className="console-autocomplete-title">
                  <TerminalIcon size={12} strokeWidth={1.5} style={{ color: 'var(--color-accent)' }} />
                  Command Suggestions
                </span>
                <span className="console-autocomplete-hint">Tab or Enter to select</span>
              </div>

              {suggestions.map((item, idx) => {
                const isSelected = idx === selectedSuggestionIndex
                return (
                  <div
                    key={item.cmd}
                    role="option"
                    id={`suggestion-${item.cmd}`}
                    aria-selected={isSelected}
                    className={`console-autocomplete-item ${isSelected ? 'selected' : ''}`}
                    onMouseEnter={() => setSelectedSuggestionIndex(idx)}
                    onClick={() => applySuggestion(item)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                      <span className="console-autocomplete-cmd">{item.cmd}</span>
                      <span className="console-autocomplete-desc">{item.desc}</span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                      <code className="console-autocomplete-usage">{item.usage}</code>
                      {isSelected && (
                        <span className="console-autocomplete-tab">
                          Tab <CornerDownLeft size={10} strokeWidth={1.5} />
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          <div className="console-input-bar">
            <span className="console-prompt-char" aria-hidden="true">&gt;</span>
            <input
              ref={inputRef}
              type="text"
              className="console-cmd-field"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={showSuggestions && suggestions.length > 0}
              aria-controls="console-autocomplete-list"
              aria-activedescendant={showSuggestions && suggestions.length > 0 ? `suggestion-${suggestions[selectedSuggestionIndex]?.cmd}` : undefined}
              placeholder={isOnline ? 'Type a command (e.g. op, whitelist, gamemode) and press Enter...' : 'Server is offline'}
              value={command}
              onChange={e => setCommand(e.target.value)}
              onKeyDown={handleKeyDown}
              onFocus={() => {
                if (suggestions.length > 0) setShowSuggestions(true)
              }}
              disabled={!isOnline}
            />
          </div>
        </div>
      </div>
    </div>
  )
}

export default ConsolePage
