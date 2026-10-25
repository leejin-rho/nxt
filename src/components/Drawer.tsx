import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, ExternalLink, MoreHorizontal, Plus, Trash2, X } from 'lucide-react'
import { addDays, format } from 'date-fns'
import type { Schedule, ScheduleType, Stage, StageCategory } from '../types'
import {
  addSchedule,
  addStage,
  deleteApplication,
  deleteSchedule,
  deleteStage,
  moveStage,
  updateApplication,
  updateSchedule,
  updateStage,
  useDB,
} from '../lib/store'
import { closeDrawer, type Drawer as DrawerState } from '../lib/ui'
import { useNow } from '../lib/useNow'
import { APP_STATUS_ORDER, CATEGORY_LABEL, CATEGORY_ORDER, RESULT_LABEL, RESULT_ORDER, STAGE_DEFAULT_NAME } from '../lib/labels'
import { startOf } from '../lib/schedule'
import { ScheduleEditor, ScheduleItem } from './ScheduleItem'
import { AppStatusBadge, Check, LazyInput, Menu, MenuItem, ResultBadge, useMenu } from './ui'

const DEFAULT_TYPE: Record<StageCategory, ScheduleType> = {
  DOCUMENT: 'deadline',
  CODING: 'event',
  APTITUDE: 'deadline',
  INTERVIEW: 'event',
  CUSTOM: 'deadline',
}

export function newScheduleStart(day = addDays(new Date(), 1), hour = 10) {
  return `${format(day, 'yyyy-MM-dd')}T${String(hour).padStart(2, '0')}:00`
}

export function Drawer({ state }: { state: NonNullable<DrawerState> }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !(e.target instanceof HTMLInputElement) && closeDrawer()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  if (state.kind === 'schedule') return <PersonalDrawer key={state.scheduleId} id={state.scheduleId} />
  return <AppDrawer key={state.appId} appId={state.appId} stageId={state.stageId} scheduleId={state.scheduleId} />
}

function AppDrawer({ appId, stageId, scheduleId }: { appId: string; stageId?: string; scheduleId?: string }) {
  const db = useDB()
  const now = useNow()
  const app = db.applications.find((a) => a.id === appId)
  const [selected, setSelected] = useState<string | null>(stageId ?? null)
  const statusMenu = useMenu()
  const moreMenu = useMenu()
  const addMenu = useMenu()

  useEffect(() => setSelected(stageId ?? null), [stageId])

  if (!app) return null
  const stages = db.stages.filter((s) => s.applicationId === appId).sort((a, b) => a.order - b.order)
  const personal = db.schedules.filter((s) => s.applicationId === appId && !s.stageId)

  return (
    <aside className="drawer">
      <div className="drawer-head">
        <span className="muted ellipsis grow" style={{ fontSize: 13 }}>
          지원 관리 / {app.company}
        </span>
        <button className="icon-btn" onClick={moreMenu.open}>
          <MoreHorizontal size={16} />
        </button>
        <button className="icon-btn" onClick={closeDrawer} title="닫기 (Esc)">
          <X size={16} />
        </button>
        <Menu anchor={moreMenu.anchor} onClose={moreMenu.close}>
          <MenuItem
            onClick={() => {
              if (confirm(`${app.company} 지원 내역과 모든 전형·일정을 삭제할까요?`)) {
                deleteApplication(app.id)
                closeDrawer()
              }
              moreMenu.close()
            }}
          >
            <Trash2 size={14} /> 지원 삭제
          </MenuItem>
        </Menu>
      </div>

      <div className="drawer-body">
        <LazyInput className="ghost-input title-input" value={app.company} placeholder="기업명" onCommit={(company) => updateApplication(app.id, { company })} />
        <LazyInput className="ghost-input muted" value={app.position} placeholder="포지션" onCommit={(position) => updateApplication(app.id, { position })} />

        <div style={{ marginTop: 14 }}>
          <div className="prop">
            <span className="k">전체 상태</span>
            <span>
              <AppStatusBadge status={app.status} onClick={statusMenu.open} />
            </span>
          </div>
          <div className="prop">
            <span className="k">지원일</span>
            <input
              className="ghost-input tabular"
              type="date"
              value={app.appliedAt ?? ''}
              onChange={(e) => updateApplication(app.id, { appliedAt: e.target.value || null })}
            />
          </div>
          <div className="prop">
            <span className="k">공고 링크</span>
            <div className="row">
              <LazyInput className="ghost-input grow" value={app.link} placeholder="https://..." onCommit={(link) => updateApplication(app.id, { link })} />
              {app.link && (
                <a className="icon-btn" href={app.link} target="_blank" rel="noreferrer">
                  <ExternalLink size={14} />
                </a>
              )}
            </div>
          </div>
        </div>
        <Menu anchor={statusMenu.anchor} onClose={statusMenu.close}>
          {APP_STATUS_ORDER.map((s) => (
            <MenuItem
              key={s}
              selected={s === app.status}
              onClick={() => {
                updateApplication(app.id, { status: s })
                statusMenu.close()
              }}
            >
              <AppStatusBadge status={s} />
            </MenuItem>
          ))}
        </Menu>

        <div className="divider" />

        <div className="row" style={{ marginBottom: 6 }}>
          <span className="h2 grow">전형</span>
          <button className="btn sm" onClick={addMenu.open}>
            <Plus size={13} /> 전형 추가
          </button>
        </div>
        <Menu anchor={addMenu.anchor} onClose={addMenu.close}>
          <div className="menu-head">어떤 전형을 추가할까요?</div>
          {CATEGORY_ORDER.map((c) => (
            <MenuItem
              key={c}
              onClick={() => {
                const st = addStage(app.id, c, STAGE_DEFAULT_NAME[c])
                setSelected(st.id)
                addMenu.close()
              }}
            >
              {CATEGORY_LABEL[c]}
            </MenuItem>
          ))}
        </Menu>

        {stages.length === 0 && <div className="empty">아직 전형이 없어요. 기업별 실제 전형 순서대로 추가해 보세요.</div>}
        {stages.map((st, i) => (
          <StageBlock
            key={st.id}
            stage={st}
            first={i === 0}
            last={i === stages.length - 1}
            open={selected === st.id}
            onToggle={() => setSelected(selected === st.id ? null : st.id)}
            schedules={db.schedules.filter((s) => s.stageId === st.id).sort((a, b) => +startOf(a) - +startOf(b))}
            now={now}
            focusId={scheduleId}
          />
        ))}

        {personal.length > 0 && (
          <>
            <div className="divider" />
            <div className="h2" style={{ marginBottom: 8 }}>
              전형 외 일정
            </div>
            {personal.map((s) => (
              <ScheduleItem key={s.id} s={s} now={now} focus={s.id === scheduleId} />
            ))}
          </>
        )}

        <div className="divider" />
        <div className="field">
          <span className="h2" style={{ marginBottom: 4 }}>
            메모
          </span>
          <LazyInput multiline className="textarea" value={app.memo} placeholder="회사 정보, 지원 동기, 연락처 등" onCommit={(memo) => updateApplication(app.id, { memo })} />
        </div>
      </div>
    </aside>
  )
}

function StageBlock({
  stage,
  first,
  last,
  open,
  onToggle,
  schedules,
  now,
  focusId,
}: {
  stage: Stage
  first: boolean
  last: boolean
  open: boolean
  onToggle: () => void
  schedules: Schedule[]
  now: Date
  focusId?: string
}) {
  const resultMenu = useMenu()
  const [fresh, setFresh] = useState<string | null>(null)
  const done = schedules.filter((s) => s.status === 'done').length

  return (
    <>
      <div className={`stage-row${open ? ' on' : ''}`} onClick={onToggle}>
        <span className="stage-cat">{CATEGORY_LABEL[stage.category]}</span>
        <span className="grow ellipsis" style={{ fontWeight: 500 }}>
          {stage.name}
        </span>
        {schedules.length > 0 && (
          <span className="faint tabular" style={{ fontSize: 12 }}>
            일정 {done}/{schedules.length}
          </span>
        )}
        <span className="tools" onClick={(e) => e.stopPropagation()}>
          <button className="icon-btn" disabled={first} onClick={() => moveStage(stage.id, -1)} title="위로">
            <ArrowUp size={13} />
          </button>
          <button className="icon-btn" disabled={last} onClick={() => moveStage(stage.id, 1)} title="아래로">
            <ArrowDown size={13} />
          </button>
          <button
            className="icon-btn"
            title="전형 삭제"
            onClick={() => confirm(`'${stage.name}' 전형과 관련 일정을 삭제할까요?`) && deleteStage(stage.id)}
          >
            <Trash2 size={13} />
          </button>
        </span>
        <ResultBadge result={stage.result} onClick={resultMenu.open} />
      </div>
      <Menu anchor={resultMenu.anchor} onClose={resultMenu.close}>
        {RESULT_ORDER.map((r) => (
          <MenuItem
            key={r}
            selected={r === stage.result}
            onClick={() => {
              updateStage(stage.id, { result: r })
              resultMenu.close()
            }}
          >
            <ResultBadge result={r} />
          </MenuItem>
        ))}
      </Menu>

      {open && (
        <div className="stage-panel">
          <div className="row" style={{ gap: 10 }}>
            <div className="field grow">
              <span className="label">전형명</span>
              <LazyInput value={stage.name} onCommit={(name) => updateStage(stage.id, { name })} />
            </div>
            <div className="field" style={{ width: 110 }}>
              <span className="label">분류</span>
              <select className="select" value={stage.category} onChange={(e) => updateStage(stage.id, { category: e.target.value as StageCategory })}>
                {CATEGORY_ORDER.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABEL[c]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="field" style={{ marginTop: 12 }}>
            <span className="label">전형 결과</span>
            <div className="row" style={{ flexWrap: 'wrap', gap: 5 }}>
              {RESULT_ORDER.map((r) => (
                <button key={r} className={`chip-toggle${stage.result === r ? ' on' : ''}`} onClick={() => updateStage(stage.id, { result: r })}>
                  {RESULT_LABEL[r]}
                </button>
              ))}
            </div>
          </div>

          <div className="row" style={{ marginTop: 16, marginBottom: 6 }}>
            <span className="label grow">관련 일정</span>
            <button
              className="btn sm"
              onClick={() => {
                const s = addSchedule({
                  applicationId: stage.applicationId,
                  stageId: stage.id,
                  title: stage.name,
                  type: DEFAULT_TYPE[stage.category],
                  start: newScheduleStart(),
                })
                setFresh(s.id)
              }}
            >
              <Plus size={13} /> 일정 추가
            </button>
          </div>
          {schedules.length === 0 && <div className="faint" style={{ fontSize: 12.5, padding: '4px 0' }}>응시일, 마감, 결과 발표일 등을 추가하세요.</div>}
          {schedules.map((s) => (
            <ScheduleItem key={s.id} s={s} now={now} focus={s.id === focusId} defaultOpen={s.id === fresh || s.id === focusId} />
          ))}

          <div className="field" style={{ marginTop: 14 }}>
            <span className="label">메모</span>
            <LazyInput multiline className="textarea" value={stage.memo} placeholder="응시 URL, 준비물, 유의사항 등" onCommit={(memo) => updateStage(stage.id, { memo })} />
          </div>
          <div className="field" style={{ marginTop: 10 }}>
            <span className="label">관련 링크</span>
            <LazyInput value={stage.link} placeholder="https://..." onCommit={(link) => updateStage(stage.id, { link })} />
          </div>
        </div>
      )}
    </>
  )
}

function PersonalDrawer({ id }: { id: string }) {
  const db = useDB()
  const s = db.schedules.find((x) => x.id === id)
  if (!s) return null
  return (
    <aside className="drawer">
      <div className="drawer-head">
        <span className="muted grow" style={{ fontSize: 13 }}>
          개인 일정
        </span>
        <button className="icon-btn" onClick={() => (deleteSchedule(s.id), closeDrawer())} title="삭제">
          <Trash2 size={15} />
        </button>
        <button className="icon-btn" onClick={closeDrawer}>
          <X size={16} />
        </button>
      </div>
      <div className="drawer-body">
        <div className="row" style={{ gap: 12 }}>
          <Check on={s.status === 'done'} onChange={(v) => updateSchedule(s.id, { status: v ? 'done' : 'planned' })} />
          <span className="page-title grow" style={{ fontSize: 24 }}>
            {s.title || '제목 없음'}
          </span>
        </div>
        <ScheduleEditor s={s} onDeleted={closeDrawer} />
      </div>
    </aside>
  )
}
