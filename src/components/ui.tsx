import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check as CheckIcon } from 'lucide-react'
import type { AppStatus, ScheduleType, StageResult } from '../types'
import { APP_STATUS_LABEL, RESULT_LABEL } from '../lib/labels'
import { STATUS_LABEL, type EffectiveStatus } from '../lib/schedule'

export function ResultBadge({ result, onClick }: { result: StageResult; onClick?: (e: React.MouseEvent) => void }) {
  return (
    <span className={`badge ${result}${onClick ? ' btnlike' : ''}`} onClick={onClick}>
      {RESULT_LABEL[result]}
    </span>
  )
}

export function StatusBadge({ status }: { status: EffectiveStatus }) {
  return <span className={`badge ${status}`}>{STATUS_LABEL[status]}</span>
}

export function AppStatusBadge({ status, onClick }: { status: AppStatus; onClick?: (e: React.MouseEvent) => void }) {
  return (
    <span className={`badge app-${status}${onClick ? ' btnlike' : ''}`} onClick={onClick}>
      {APP_STATUS_LABEL[status]}
    </span>
  )
}

export function Mark({ type }: { type: ScheduleType }) {
  return <span className={`mark ${type}`} />
}

export function Check({ on, onChange, title }: { on: boolean; onChange: (v: boolean) => void; title?: string }) {
  return (
    <button
      className={`check${on ? ' on' : ''}`}
      title={title}
      onClick={(e) => {
        e.stopPropagation()
        onChange(!on)
      }}
    >
      {on && <CheckIcon size={12} strokeWidth={3} />}
    </button>
  )
}

export function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return <button className={`toggle${on ? ' on' : ''}`} onClick={() => onChange(!on)} />
}

export function Seg<T extends string>({
  value,
  options,
  onChange,
  block,
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  block?: boolean
}) {
  return (
    <div className={`seg${block ? ' block' : ''}`}>
      {options.map((o) => (
        <button key={o.value} className={o.value === value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

// 앵커 요소 아래에 뜨는 팝오버 메뉴
export function useMenu() {
  const [anchor, setAnchor] = useState<DOMRect | null>(null)
  return {
    anchor,
    open: (e: React.MouseEvent) => {
      e.stopPropagation()
      setAnchor((e.currentTarget as HTMLElement).getBoundingClientRect())
    },
    close: () => setAnchor(null),
  }
}

export function Menu({ anchor, onClose, children }: { anchor: DOMRect | null; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ top: 0, left: 0 })
  useLayoutEffect(() => {
    if (!anchor || !ref.current) return
    const r = ref.current.getBoundingClientRect()
    let top = anchor.bottom + 4
    let left = anchor.left
    if (top + r.height > window.innerHeight - 8) top = Math.max(8, anchor.top - r.height - 4)
    if (left + r.width > window.innerWidth - 8) left = window.innerWidth - r.width - 8
    setPos({ top, left })
  }, [anchor])
  if (!anchor) return null
  return createPortal(
    <>
      <div className="menu-layer" onClick={onClose} onContextMenu={(e) => (e.preventDefault(), onClose())} />
      <div ref={ref} className="menu" style={pos} onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </>,
    document.body,
  )
}

export function MenuItem({
  children,
  onClick,
  selected,
}: {
  children: ReactNode
  onClick: () => void
  selected?: boolean
}) {
  return (
    <button className="menu-item" onClick={onClick}>
      {children}
      {selected && <CheckIcon className="tick" size={14} />}
    </button>
  )
}

export function Modal({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return createPortal(
    <div className="modal-layer" onMouseDown={onClose}>
      <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>,
    document.body,
  )
}

// 포커스를 잃을 때만 저장하는 입력. 타이핑마다 저장소를 갱신하지 않는다.
export function LazyInput({
  value,
  onCommit,
  className = 'input',
  placeholder,
  multiline,
}: {
  value: string
  onCommit: (v: string) => void
  className?: string
  placeholder?: string
  multiline?: boolean
}) {
  const [draft, setDraft] = useState(value)
  const [focused, setFocused] = useState(false)
  const shown = focused ? draft : value
  const props = {
    className,
    placeholder,
    value: shown,
    onFocus: () => {
      setDraft(value)
      setFocused(true)
    },
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft(e.target.value),
    onBlur: () => {
      setFocused(false)
      if (draft !== value) onCommit(draft)
    },
  }
  if (multiline) return <textarea {...props} />
  return <input {...props} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
}
