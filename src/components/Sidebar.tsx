import { Bell, CalendarDays, FileText, GanttChart, LayoutDashboard, Settings, Table2 } from 'lucide-react'
import { useDB } from '../lib/store'
import { go, openSchedule, setView, useUI } from '../lib/ui'
import { useNow } from '../lib/useNow'
import { displayTitle, nextSchedule, overdueSchedules, relativeLabel, timeLabel } from '../lib/schedule'

export function Logo() {
  return <span className="logo">nxt.</span>
}

export function Sidebar() {
  const ui = useUI()
  const db = useDB()
  const now = useNow()
  const next = nextSchedule(db, now)
  const overdue = overdueSchedules(db, now).length
  const active = db.applications.filter((a) => a.status === 'active').length

  const sub = (view: typeof ui.view, label: string, Icon: typeof Table2) => (
    <button className={`nav-item nav-sub${ui.page === 'apps' && ui.view === view ? ' on' : ''}`} onClick={() => setView(view)}>
      <Icon size={15} /> {label}
    </button>
  )

  return (
    <nav className="sidebar">
      <Logo />
      <button className={`nav-item${ui.page === 'dashboard' ? ' on' : ''}`} onClick={() => go('dashboard')}>
        <LayoutDashboard size={16} /> 대시보드
      </button>
      <button className={`nav-item${ui.page === 'alerts' ? ' on' : ''}`} onClick={() => go('alerts')}>
        <Bell size={16} /> 알림 센터
        {overdue > 0 && <span className="count alert">{overdue}</span>}
      </button>

      <div className="side-section">지원 관리</div>
      {sub('table', '지원 현황', Table2)}
      {sub('calendar', '캘린더', CalendarDays)}
      {sub('timeline', '타임라인', GanttChart)}
      <button className={`nav-item nav-sub${ui.page === 'docs' ? ' on' : ''}`} onClick={() => go('docs')}>
        <FileText size={15} /> 서류
        {db.docs.length > 0 && <span className="count">{db.docs.length}</span>}
      </button>
      <div className="side-section" style={{ marginTop: 6, fontWeight: 400 }}>
        진행 중 {active}곳
      </div>

      <button className={`nav-item${ui.page === 'settings' ? ' on' : ''}`} style={{ marginTop: 12 }} onClick={() => go('settings')}>
        <Settings size={16} /> 설정
      </button>

      {next && (
        <button className="side-next" onClick={() => openSchedule(next.id)}>
          <div className="faint" style={{ fontSize: 11.5, fontWeight: 600 }}>
            다음 일정 · {relativeLabel(next, now)}
          </div>
          <div className="ellipsis" style={{ fontWeight: 600, fontSize: 13.5, marginTop: 2 }}>
            {displayTitle(db, next)}
          </div>
          <div className="muted tabular" style={{ fontSize: 12 }}>
            {timeLabel(next)}
          </div>
        </button>
      )}
    </nav>
  )
}
