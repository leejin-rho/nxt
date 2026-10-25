import { CalendarDays, GanttChart, Table2 } from 'lucide-react'
import { setView, useUI, type AppsView } from '../lib/ui'
import { TableView } from './TableView'
import { CalendarView } from './CalendarView'
import { TimelineView } from './TimelineView'

const TABS: { view: AppsView; label: string; Icon: typeof Table2 }[] = [
  { view: 'table', label: '지원 현황', Icon: Table2 },
  { view: 'calendar', label: '캘린더', Icon: CalendarDays },
  { view: 'timeline', label: '타임라인', Icon: GanttChart },
]

// 하나의 데이터를 세 가지 관점으로 본다. 어느 탭에서 수정해도 나머지에 바로 반영된다.
export function Applications() {
  const { view } = useUI()
  return (
    <div className="page wide">
      <h1 className="page-title">지원 관리</h1>
      <p className="page-sub">지원부터 최종 결과까지, 놓치는 일정 없이.</p>
      <div className="tabs">
        {TABS.map(({ view: v, label, Icon }) => (
          <button key={v} className={`tab${view === v ? ' on' : ''}`} onClick={() => setView(v)}>
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>
      {view === 'table' && <TableView />}
      {view === 'calendar' && <CalendarView />}
      {view === 'timeline' && <TimelineView />}
    </div>
  )
}
