import { useState } from 'react'
import type { ScheduleType } from '../types'
import { addApplication, addSchedule, useDB } from '../lib/store'
import { openDrawer, openSchedule } from '../lib/ui'
import { CATEGORY_LABEL, TYPE_LABEL, TYPE_ORDER } from '../lib/labels'
import { DEFAULT_DURATION, shiftLocal } from '../lib/schedule'
import { Modal } from './ui'

export function NewApplicationModal({ onClose }: { onClose: () => void }) {
  const db = useDB()
  const [company, setCompany] = useState('')
  const [position, setPosition] = useState('')
  const [useTemplate, setUseTemplate] = useState(true)

  function submit() {
    if (!company.trim()) return
    const app = addApplication({ company: company.trim(), position: position.trim() }, useTemplate)
    onClose()
    openDrawer({ kind: 'app', appId: app.id })
  }

  return (
    <Modal onClose={onClose}>
      <div className="h2">새 지원</div>
      <div className="field">
        <span className="label">기업명</span>
        <input className="input" autoFocus value={company} onChange={(e) => setCompany(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} placeholder="예: 네이버" />
      </div>
      <div className="field">
        <span className="label">포지션</span>
        <input className="input" value={position} onChange={(e) => setPosition(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} placeholder="예: Frontend Developer" />
      </div>
      <label className="row" style={{ fontSize: 13, cursor: 'pointer' }}>
        <input type="checkbox" checked={useTemplate} onChange={(e) => setUseTemplate(e.target.checked)} />
        기본 전형 템플릿 적용
        <span className="faint ellipsis">({db.settings.template.map((t) => t.name || CATEGORY_LABEL[t.category]).join(' → ')})</span>
      </label>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onClose}>
          취소
        </button>
        <button className="btn primary" onClick={submit} disabled={!company.trim()}>
          추가
        </button>
      </div>
    </Modal>
  )
}

// 캘린더/대시보드에서 바로 일정 추가. 지원 건과 전형을 고르거나 개인 일정으로 둘 수 있다.
export function NewScheduleModal({ date, onClose }: { date: string; onClose: () => void }) {
  const db = useDB()
  const [title, setTitle] = useState('')
  const [target, setTarget] = useState('') // "" = 개인 일정, "appId" 또는 "appId/stageId"
  const [type, setType] = useState<ScheduleType>('deadline')
  const [start, setStart] = useState(`${date}T10:00`)
  const [end, setEnd] = useState(() => shiftLocal(`${date}T10:00`, DEFAULT_DURATION))

  // 시작을 옮기면 길이를 유지한 채 종료도 함께 옮긴다
  function moveStart(next: string) {
    const len = Math.max((+new Date(end) - +new Date(start)) / 60_000, 0)
    setStart(next)
    setEnd(shiftLocal(next, len))
  }

  const options = db.applications
    .filter((a) => a.status === 'active' || a.status === 'hold')
    .flatMap((a) => [
      { value: a.id, label: `${a.company} — 전형 미지정` },
      ...db.stages
        .filter((s) => s.applicationId === a.id)
        .sort((x, y) => x.order - y.order)
        .map((s) => ({ value: `${a.id}/${s.id}`, label: `${a.company} · ${s.name}` })),
    ])

  function submit() {
    if (!title.trim()) return
    const [applicationId, stageId] = target ? target.split('/') : [null, null]
    const s = addSchedule({ title: title.trim(), type, start, end, applicationId: applicationId ?? null, stageId: stageId ?? null })
    onClose()
    openSchedule(s.id)
  }

  return (
    <Modal onClose={onClose}>
      <div className="h2">새 일정</div>
      <div className="field">
        <span className="label">제목</span>
        <input className="input" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} placeholder="예: 코딩테스트, 자소서 수정" />
      </div>
      <div className="field">
        <span className="label">연결할 지원 · 전형</span>
        <select className="select" value={target} onChange={(e) => setTarget(e.target.value)}>
          <option value="">개인 일정 (지원과 무관)</option>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <span className="label">유형</span>
        <select className="select" value={type} onChange={(e) => setType(e.target.value as ScheduleType)}>
          {TYPE_ORDER.map((t) => (
            <option key={t} value={t}>
              {TYPE_LABEL[t]}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <span className="label">시작</span>
        <input className="input" type="datetime-local" value={start} onChange={(e) => e.target.value && moveStart(e.target.value)} />
      </div>
      <div className="field">
        <span className="label">종료</span>
        <input
          className="input"
          type="datetime-local"
          min={start}
          value={end}
          onChange={(e) => e.target.value && setEnd(e.target.value < start ? start : e.target.value)}
        />
      </div>
      <span className="faint" style={{ fontSize: 12 }}>
        면접·발표처럼 한 시점만 있는 일정은 추가 후 ‘◆ 시점’으로 바꿀 수 있어요.
      </span>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onClose}>
          취소
        </button>
        <button className="btn primary" onClick={submit}>
          추가
        </button>
      </div>
    </Modal>
  )
}
