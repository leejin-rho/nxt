import { useEffect, useRef } from 'react'
import { ChevronLeft } from 'lucide-react'
import { useDB } from './lib/store'
import { closeDrawer, handleOpenTarget, showNav, useUI } from './lib/ui'
import { desktop } from './lib/desktop'
import { startEngine } from './lib/engine'
import { Sidebar } from './components/Sidebar'
import { Drawer } from './components/Drawer'
import { Dashboard } from './views/Dashboard'
import { Applications } from './views/Applications'
import { Docs } from './views/Docs'
import { Alerts } from './views/Alerts'
import { Settings } from './views/Settings'

const TITLES = { dashboard: '대시보드', apps: '지원 관리', docs: '서류', alerts: '알림 센터', settings: '설정' }

export function App() {
  const ui = useUI()
  const db = useDB()
  const engine = useRef<ReturnType<typeof startEngine> | null>(null)

  useEffect(() => {
    engine.current = startEngine()
    desktop?.onOpen(handleOpenTarget)
    return () => engine.current?.stop()
  }, [])

  // 데이터가 바뀌면 메뉴바 제목과 알림 예약을 즉시 갱신
  useEffect(() => {
    engine.current?.tick()
  }, [db])

  return (
    <div className={`shell${ui.nav ? ' nav-open' : ''}`}>
      <Sidebar />
      <main className="main">
        <div className="topbar">
          <button className="icon-btn back-btn" onClick={showNav} aria-label="메뉴">
            <ChevronLeft size={20} />
          </button>
          <span className="crumb">
            <b>{TITLES[ui.page]}</b>
          </span>
        </div>
        <div className="content">
          {ui.page === 'dashboard' && <Dashboard />}
          {ui.page === 'apps' && <Applications />}
          {ui.page === 'docs' && <Docs />}
          {ui.page === 'alerts' && <Alerts />}
          {ui.page === 'settings' && <Settings />}
        </div>
      </main>
      {ui.drawer && (
        <>
          <div className="drawer-backdrop" onClick={closeDrawer} />
          <Drawer state={ui.drawer} />
        </>
      )}
    </div>
  )
}
