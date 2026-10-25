import { useState } from 'react'
import { ChevronDown, ChevronUp, Trash2 } from 'lucide-react'
import type { Schedule, ScheduleType } from '../types'
import { deleteSchedule, getDB, updateSchedule } from '../lib/store'
import { DEFAULT_DURATION, effectiveStatus, shiftLocal, timeLabel } from '../lib/schedule'
import { REMINDER_OPTIONS, TYPE_LABEL, TYPE_ORDER, reminderLabel } from '../lib/labels'
import { Check, LazyInput, Mark, Seg, StatusBadge, Toggle } from './ui'
import { DocLinks } from './DocLinks'

// datetime-local 과 date 입력 사이 변환
const datePart = (v: string) => v.slice(0, 10)
const toAllDay = (v: string) => `${datePart(v)}T00:00`

export function ScheduleItem({ s, now, focus, defaultOpen }: { s: Schedule; now: Date; focus?: boolean; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(!!defaultOpen)
  const status = effectiveStatus(s, now)
  const set = (patch: Partial<Schedule>) => updateSchedule(s.id, patch)

  return (
    <div className={`sched${focus ? ' focus' : ''}${s.status === 'done' ? ' is-done' : ''}`}>
      <div style={{ paddingTop: 2 }}>
        <Check on={s.status === 'done'} onChange={(v) => set({ status: v ? 'done' : 'planned' })} title="완료 표시" />
      </div>
      <div className="grow">
        <div className="row" style={{ cursor: 'pointer' }} onClick={() => setOpen(!open)}>
          <Mark type={s.type} />
          <span className="sched-title grow ellipsis">{s.title || '제목 없음'}</span>
          <StatusBadge status={status} />
          {open ? <ChevronUp size={14} className="faint" /> : <ChevronDown size={14} className="faint" />}
        </div>
        <div className="muted tabular" style={{ fontSize: 12.5, marginTop: 2 }} onClick={() => setOpen(!open)}>
          {timeLabel(s)}
          {s.required && <span className="faint"> · 필수</span>}
        </div>
        <DocLinks s={s} />
        {open && <ScheduleEditor s={s} />}
      </div>
    </div>
  )
}

export function ScheduleEditor({ s, onDeleted }: { s: Schedule; onDeleted?: () => void }) {
  const set = (patch: Partial<Schedule>) => updateSchedule(s.id, patch)

  function setKind(kind: Schedule['kind']) {
    if (kind === 'range' && (!s.end || s.end <= s.start)) set({ kind, end: shiftLocal(s.start, s.allDay ? 0 : DEFAULT_DURATION) })
    else set({ kind })
  }

  // 기간형에서 시작을 옮기면 길이를 유지한 채 종료도 함께 옮긴다
  function setStart(start: string) {
    if (s.kind !== 'range' || !s.end) return set({ start })
    const len = (+new Date(s.end) - +new Date(s.start)) / 60_000
    set({ start, end: shiftLocal(start, Math.max(len, 0)) })
  }

  // 종료가 시작보다 앞서지 않게 맞춘다
  function setEnd(end: string) {
    set({ end: end < s.start ? s.start : end })
  }

  function setType(type: ScheduleType) {
    set({ type, reminders: getDB().settings.reminderDefaults[type] })
  }

  function toggleReminder(m: number) {
    const has = s.reminders.includes(m)
    set({ reminders: has ? s.reminders.filter((x) => x !== m) : [...s.reminders, m].sort((a, b) => b - a) })
  }

  const inputType = s.allDay ? 'date' : 'datetime-local'
  const view = (v: string) => (s.allDay ? datePart(v) : v)
  const save = (v: string) => (s.allDay ? `${v}T00:00` : v)

  return (
    <div className="sched-edit">
      <div className="field">
        <span className="label">제목</span>
        <LazyInput value={s.title} onCommit={(title) => set({ title })} />
      </div>
      <div className="edit-grid">
        <div className="field">
          <span className="label">유형</span>
          <select className="select" value={s.type} onChange={(e) => setType(e.target.value as ScheduleType)}>
            {TYPE_ORDER.map((t) => (
              <option key={t} value={t}>
                {TYPE_LABEL[t]}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <span className="label">형태</span>
          <Seg
            block
            value={s.kind}
            onChange={setKind}
            options={[
              { value: 'range', label: '▬ 기간' },
              { value: 'point', label: '◆ 시점' },
            ]}
          />
        </div>
      </div>
      {/* 드로어가 좁아 날짜 입력은 한 줄에 하나씩 둔다 */}
      <div className="field">
        <span className="label">{s.kind === 'range' ? '시작' : '일시'}</span>
        <input className="input" type={inputType} value={view(s.start)} onChange={(e) => e.target.value && setStart(save(e.target.value))} />
      </div>
      {s.kind === 'range' && (
        <div className="field">
          <span className="label">종료</span>
          <input
            className="input"
            type={inputType}
            min={view(s.start)}
            value={view(s.end ?? s.start)}
            onChange={(e) => e.target.value && setEnd(save(e.target.value))}
          />
        </div>
      )}
      <div className="row" style={{ gap: 18 }}>
        <label className="row" style={{ gap: 8, fontSize: 13 }}>
          <Toggle
            on={s.allDay}
            onChange={(allDay) => set({ allDay, start: allDay ? toAllDay(s.start) : s.start, end: s.end && allDay ? toAllDay(s.end) : s.end })}
          />
          종일
        </label>
        <label className="row" style={{ gap: 8, fontSize: 13 }}>
          <Toggle on={s.required} onChange={(required) => set({ required })} />
          필수 일정
        </label>
      </div>
      <div className="field">
        <span className="label">알림</span>
        <div className="row" style={{ flexWrap: 'wrap', gap: 5 }}>
          <button className={`chip-toggle${s.reminders.includes(0) ? ' on' : ''}`} onClick={() => toggleReminder(0)}>
            정각
          </button>
          {REMINDER_OPTIONS.map((m) => (
            <button key={m} className={`chip-toggle${s.reminders.includes(m) ? ' on' : ''}`} onClick={() => toggleReminder(m)}>
              {reminderLabel(m)}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span className="label">메모</span>
        <LazyInput multiline className="textarea" value={s.memo} placeholder="응시 URL, 준비물, 유의사항 등" onCommit={(memo) => set({ memo })} />
      </div>
      <div className="row">
        <button className="btn sm" onClick={() => set({ status: s.status === 'canceled' ? 'planned' : 'canceled' })}>
          {s.status === 'canceled' ? '취소 해제' : '일정 취소'}
        </button>
        <span className="grow" />
        <button
          className="btn sm danger"
          onClick={() => {
            deleteSchedule(s.id)
            onDeleted?.()
          }}
        >
          <Trash2 size={13} /> 삭제
        </button>
      </div>
    </div>
  )
}
