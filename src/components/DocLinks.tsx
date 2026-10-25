import { FileText, Plus } from 'lucide-react'
import type { Schedule } from '../types'
import { addDoc, getDB, linkDoc, useDB } from '../lib/store'
import { docsOf, isDocSchedule } from '../lib/docs'
import { ctxOf } from '../lib/schedule'
import { openDoc } from '../lib/ui'
import { DOC_KIND_LABEL } from '../lib/labels'
import { Menu, MenuItem, useMenu } from './ui'

// 서류 전형 일정에 붙는 서류 칩. 누르면 서류 탭에서 그 서류가 열린다.
export function DocLinks({ s }: { s: Schedule }) {
  const db = useDB()
  const menu = useMenu()
  const linked = docsOf(db, s.id)
  if (!linked.length && !isDocSchedule(db, s)) return null

  function create() {
    const { app, stage } = ctxOf(getDB(), s)
    const doc = addDoc({ title: [app?.company, stage?.name ?? s.title].filter(Boolean).join(' '), scheduleIds: [s.id] })
    menu.close()
    openDoc(doc.id)
  }

  return (
    <div className="doc-links">
      {linked.map((d) => (
        <button key={d.id} className="doc-chip" title={`${DOC_KIND_LABEL[d.kind]} 열기`} onClick={() => openDoc(d.id)}>
          <FileText size={12} />
          <span className="ellipsis">{d.title || '제목 없음'}</span>
        </button>
      ))}
      <button className="doc-chip add" onClick={menu.open}>
        <Plus size={12} /> 서류
      </button>
      <Menu anchor={menu.anchor} onClose={menu.close}>
        <div className="menu-head">연결할 서류</div>
        <div className="menu-scroll">
          {db.docs.map((d) => {
            const on = d.scheduleIds.includes(s.id)
            return (
              <MenuItem key={d.id} selected={on} onClick={() => linkDoc(d.id, s.id, !on)}>
                <span className="faint" style={{ width: 64, flexShrink: 0 }}>
                  {DOC_KIND_LABEL[d.kind]}
                </span>
                <span className="ellipsis">{d.title || '제목 없음'}</span>
              </MenuItem>
            )
          })}
        </div>
        {db.docs.length > 0 && <div className="menu-sep" />}
        <MenuItem onClick={create}>
          <Plus size={14} /> 새 서류 만들고 연결
        </MenuItem>
      </Menu>
    </div>
  )
}
