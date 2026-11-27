import { useState, useEffect } from 'react'
import { Toaster } from 'sonner'
import Sidebar from './components/layout/Sidebar'
import TopBar from './components/layout/TopBar'
import './components/layout/Shell.css'
import ErrorBoundary from './components/common/ErrorBoundary'
import DashboardPage from './pages/DashboardPage'
import ConsolePage from './pages/ConsolePage'
import ModsPage from './pages/ModsPage'
import BackupsPage from './pages/BackupsPage'
import LogsPage from './pages/LogsPage'
import SettingsPage from './pages/SettingsPage'
import ServerPropertiesPage from './pages/ServerPropertiesPage'
import WelcomePage from './pages/WelcomePage'
import FaqPage from './pages/FaqPage'
import FilesPage from './pages/FilesPage'
import PlayersPage from './pages/PlayersPage'
import useServerStore from './stores/serverStore'

function App() {
  const [activePage, setActivePage] = useState('dashboard')
  const [settings, setSettings] = useState(null)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const initListeners = useServerStore(state => state.initListeners)

  useEffect(() => {
    initListeners()
    window.api.settings.get().then(s => {
      setSettings(s)
    })
  }, [])

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard': return <DashboardPage onNavigate={setActivePage} />
      case 'players': return <PlayersPage />
      case 'console': return <ConsolePage />
      case 'files': return <FilesPage />
      case 'mods': return <ModsPage />
      case 'backups': return <BackupsPage />
      case 'logs': return <LogsPage />
      case 'settings': return <SettingsPage />
      case 'properties': return <ServerPropertiesPage />
      case 'faq': return <FaqPage />
      default: return <DashboardPage onNavigate={setActivePage} />
    }
  }

  if (!settings) {
    return <div className="loading-spinner" style={{ margin: 'auto', marginTop: '45vh' }} />
  }

  if (!settings.onboardingComplete) {
    return (
      <div className="app-layout" style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
        <ErrorBoundary onReset={() => window.location.reload()}>
          <WelcomePage onComplete={() => setSettings(prev => ({ ...prev, onboardingComplete: true }))} />
        </ErrorBoundary>
        <Toaster theme="dark" position="bottom-right" richColors closeButton />
      </div>
    )
  }

  return (
    <div className={`app-layout ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(prev => !prev)}
        settings={settings}
      />
      <div className="app-main-column">
        <TopBar activePage={activePage} showControls={true} />
        <main className="main-content">
          <ErrorBoundary key={activePage} onReset={() => setActivePage('dashboard')}>
            {renderPage()}
          </ErrorBoundary>
        </main>
      </div>
      <Toaster theme="dark" position="bottom-right" richColors closeButton />
    </div>
  )
}

export default App
