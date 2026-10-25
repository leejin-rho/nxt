import { useState } from 'react'
import { Plus, Search } from 'lucide-react'
import type { Application, Stage, StageCategory } from '../types'
import { addStage, updateApplication, updateStage, useDB } from '../lib/store'
import { openDrawer, openSchedule, useUI } from '../lib/ui'
import { useNow } from '../lib/useNow'
import { APP_STATUS_ORDER, CATEGORY_LABEL, CATEGORY_ORDER, RESULT_ORDER, STAGE_DEFAULT_NAME } from '../lib/labels'
import { displayTitle, effectiveStatus, nextForApplication, pivotOf, relativeLabel } from '../lib/schedule'
import { AppStatusBadge, Menu, MenuItem, ResultBadge, Seg, useMenu } from '../components/ui'
import { NewApplicationModal } from '../components/Modals'

type Filter = 'active' | 'all' | 'closed'

const CLOSED = new Set<Application['status']>(['rejected', 'withdrawn'])

export function TableView() {
  const db = useDB()
  const ui = useUI()
  const now = useNow()
  const [filter, setFilter] = useState<Filter>('active')
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(false)

  const apps = db.applications
    .filter((a) => (filter === 'all' ? true : filter === 'active' ? !CLOSED.has(a.status) : CLOSED.has(a.status)))
    .filter((a) => !q || `${a.company} ${a.position}`.toLowerCase().includes(q.toLowerCase()))
    .map((a) => ({ app: a, next: nextForApplication(db, a.id, now) }))
    .sort((x, y) => {
      // 종료된 지원은 아래로, 나머지는 다음 일정이 가까운 순
      const cx = CLOSED.has(x.app.status) ? 1 : 0
      const cy = CLOSED.has(y.app.status) ? 1 : 0
      if (cx !== cy) return cx - cy
      const px = x.next ? +pivotOf(x.next, now) : Infinity
      const py = y.next ? +pivotOf(y.next, now) : Infinity
      return px - py || x.app.createdAt - y.app.createdAt
    })

  const drawer = ui.drawer?.kind === 'app' ? ui.drawer : null

  return (
    <>
      <div className="toolbar">
        <Seg
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'active', label: '진행 중' },
            { value: 'all', label: '전체' },
            { value: 'closed', label: '종료' },
          ]}
        />
        <span className="grow" />
        <div className="row" style={{ gap: 4, color: 'var(--text-3)' }}>
          <Search size={14} />
          <input className="ghost-input" style={{ width: 140 }} placeholder="기업 · 포지션 검색" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <button className="btn primary" onClick={() => setAdding(true)}>
          <Plus size={14} /> 새 지원
        </button>
      </div>

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th style={{ width: 210 }}>기업 / 포지션</th>
              {CATEGORY_ORDER.map((c) => (
                <th key={c} style={{ width: 104 }}>
                  {CATEGORY_LABEL[c]}
                </th>
              ))}
              <th>다음 일정</th>
              <th style={{ width: 100 }}>전체 상태</th>
            </tr>
          </thead>
          <tbody>
            {apps.map(({ app, next }) => {
              const stages = db.stages.filter((s) => s.applicationId === app.id)
              return (
                <tr key={app.id} className={CLOSED.has(app.status) ? 'dim' : ''}>
                  <td>
                    <div className="company-cell" onClick={() => openDrawer({ kind: 'app', appId: app.id })}>
                      <span className="avatar">{app.company.slice(0, 1)}</span>
                      <div style={{ minWidth: 0 }}>
                        <div className="company ellipsis">{app.company}</div>
                        <div className="muted ellipsis" style={{ fontSize: 12 }}>
                          {app.position || '—'}
                        </div>
                      </div>
                    </div>
                  </td>
                  {CATEGORY_ORDER.map((c) => (
                    <td key={c}>
                      <StageCell
                        app={app}
                        category={c}
                        stages={stages.filter((s) => s.category === c).sort((a, b) => a.order - b.order)}
                        selectedStageId={drawer?.appId === app.id ? drawer.stageId : undefined}
                      />
                    </td>
                  ))}
                  <td>
                    {next ? (
                      <div className="cell" onClick={() => openSchedule(next.id)}>
                        <div style={{ minWidth: 0 }}>
                          <div className="ellipsis" style={{ fontSize: 13, fontWeight: 500 }}>
                            {displayTitle(db, next).replace(`${app.company} `, '')}
                          </div>
                          <div className="muted tabular" style={{ fontSize: 12 }}>
                            {effectiveStatus(next, now) === 'overdue' ? <span className="badge overdue">마감 확인 필요</span> : relativeLabel(next, now)}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <span className="faint">—</span>
                    )}
                  </td>
                  <td>
                    <AppStatusCell app={app} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {apps.length === 0 && <div className="empty">{q ? '검색 결과가 없어요.' : '아직 지원 내역이 없어요. 새 지원을 추가해 보세요.'}</div>}
        <button className="add-row" onClick={() => setAdding(true)}>
          <Plus size={14} /> 새 지원
        </button>
      </div>
      {adding && <NewApplicationModal onClose={() => setAdding(false)} />}
    </>
  )
}

// 공통 전형 컬럼 셀. 배지를 누르면 바로 결과를 바꾸고, 셀을 누르면 상세 드로어가 열린다.
// 같은 분류에 전형이 여러 개면(1차/2차 면접 등) 진행 요약만 보여준다.
function StageCell({ app, category, stages, selectedStageId }: { app: Application; category: StageCategory; stages: Stage[]; selectedStageId?: string }) {
  const menu = useMenu()
  const selected = stages.some((s) => s.id === selectedStageId)

  if (stages.length === 0) {
    return (
      <div
        className="cell"
        onClick={() => {
          const st = addStage(app.id, category, STAGE_DEFAULT_NAME[category])
          openDrawer({ kind: 'app', appId: app.id, stageId: st.id })
        }}
        title={`${CATEGORY_LABEL[category]} 전형 추가`}
      >
        <span className="faint">—</span>
        <span className="cell-add">
          <Plus size={13} />
        </span>
      </div>
    )
  }

  // 여러 전형이면 아직 끝나지 않은 첫 전형을 대표로 보여준다
  const current = stages.find((s) => s.result === 'pending' || s.result === 'progress') ?? stages[stages.length - 1]
  const passed = stages.filter((s) => s.result === 'pass' || s.result === 'skip').length

  return (
    <div className={`cell${selected ? ' selected' : ''}`} onClick={() => openDrawer({ kind: 'app', appId: app.id, stageId: current.id })} title={stages.map((s) => s.name).join(' → ')}>
      <ResultBadge result={current.result} onClick={menu.open} />
      {stages.length > 1 && (
        <span className="faint tabular" style={{ fontSize: 11.5 }}>
          {passed}/{stages.length}
        </span>
      )}
      <Menu anchor={menu.anchor} onClose={menu.close}>
        <div className="menu-head">{current.name}</div>
        {RESULT_ORDER.map((r) => (
          <MenuItem
            key={r}
            selected={r === current.result}
            onClick={() => {
              updateStage(current.id, { result: r })
              menu.close()
            }}
          >
            <ResultBadge result={r} />
          </MenuItem>
        ))}
      </Menu>
    </div>
  )
}

function AppStatusCell({ app }: { app: Application }) {
  const menu = useMenu()
  return (
    <>
      <AppStatusBadge status={app.status} onClick={menu.open} />
      <Menu anchor={menu.anchor} onClose={menu.close}>
        {APP_STATUS_ORDER.map((s) => (
          <MenuItem
            key={s}
            selected={s === app.status}
            onClick={() => {
              updateApplication(app.id, { status: s })
              menu.close()
            }}
          >
            <AppStatusBadge status={s} />
          </MenuItem>
        ))}
      </Menu>
    </>
  )
}
