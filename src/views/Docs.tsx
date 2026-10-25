import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ChevronLeft, ExternalLink, FileText, Link2, Plus, Trash2, X } from 'lucide-react'
import { format } from 'date-fns'
import type { Doc, DocKind } from '../types'
import { addDoc, deleteDoc, getDB, linkDoc, updateDoc, useDB } from '../lib/store'
import { charCount, docTargets, linkedSchedules } from '../lib/docs'
import { ctxOf, effectiveStatus, startOf, timeLabel } from '../lib/schedule'
import { closeDoc, openDoc, openSchedule, useUI } from '../lib/ui'
import { useNow } from '../lib/useNow'
import { DOC_KIND_LABEL, DOC_KIND_ORDER } from '../lib/labels'
import { LazyInput, Menu, MenuItem, Seg, StatusBadge, useMenu } from '../components/ui'
import { Markdown, plainText } from '../components/Markdown'

// 서류 탭: 왼쪽 목록 + 오른쪽 편집. 서류는 여러 서류 전형 일정에 연결할 수 있다.
export function Docs() {
  const db = useDB()
  const { docId, docOpen } = useUI()
  const [kind, setKind] = useState<DocKind | 'all'>('all')
  // 편집 중에 순서가 바뀌지 않도록 수정 시각이 아니라 만든 순서로 정렬한다
  const list = db.docs.filter((d) => kind === 'all' || d.kind === kind).sort((a, b) => b.createdAt - a.createdAt)
  const current = db.docs.find((d) => d.id === docId) ?? list[0] ?? null

  function create() {
    const doc = addDoc({ kind: kind === 'all' ? 'cover' : kind })
    openDoc(doc.id)
  }

  return (
    <div className={`page wide${docOpen ? ' doc-open' : ''}`}>
      <h1 className="page-title">서류</h1>
      <p className="page-sub">자기소개서 · 이력서 · 포트폴리오를 모아 두고, 서류 전형 일정에 연결하세요.</p>
      <div className="toolbar">
        <Seg
          value={kind}
          onChange={setKind}
          options={[{ value: 'all' as const, label: '전체' }, ...DOC_KIND_ORDER.map((k) => ({ value: k, label: DOC_KIND_LABEL[k] }))]}
        />
        <span className="grow" />
        <button className="btn primary" onClick={create}>
          <Plus size={14} /> 새 서류
        </button>
      </div>

      <div className={`docs${docOpen ? ' open' : ''}`}>
        <div className="doc-list">
          {list.length === 0 && <div className="empty">아직 서류가 없어요.</div>}
          {list.map((d) => {
            const companies = [...new Set(linkedSchedules(db, d).map((s) => ctxOf(db, s).app?.company).filter(Boolean))]
            return (
              <button key={d.id} className={`doc-item${current?.id === d.id ? ' on' : ''}`} onClick={() => openDoc(d.id)}>
                <div className="row">
                  <FileText size={14} className="faint" />
                  <span className="grow ellipsis" style={{ fontWeight: 500 }}>
                    {d.title || '제목 없음'}
                  </span>
                </div>
                <div className="faint ellipsis" style={{ fontSize: 12, marginTop: 2, paddingLeft: 22 }}>
                  {DOC_KIND_LABEL[d.kind]} · {companies.length ? companies.join(', ') : '연결 없음'}
                </div>
              </button>
            )
          })}
        </div>
        {current ? <DocEditor key={current.id} doc={current} /> : <div className="doc-editor empty">왼쪽에서 서류를 고르거나 새로 만드세요.</div>}
      </div>
    </div>
  )
}

function DocEditor({ doc }: { doc: Doc }) {
  const db = useDB()
  const now = useNow()
  const linkMenu = useMenu()
  const linked = linkedSchedules(db, doc)
  const targets = docTargets(db)

  return (
    <div className="doc-editor">
      <button className="btn sm doc-back" onClick={closeDoc}>
        <ChevronLeft size={14} /> 서류 목록
      </button>
      <div className="row">
        <LazyInput className="ghost-input title-input grow" value={doc.title} placeholder="제목 없음" onCommit={(title) => updateDoc(doc.id, { title })} />
        <button
          className="icon-btn"
          title="서류 삭제"
          onClick={() => {
            if (!confirm(`'${doc.title || '제목 없음'}' 서류를 삭제할까요? 연결된 일정은 그대로 남습니다.`)) return
            deleteDoc(doc.id)
            openDoc(null)
          }}
        >
          <Trash2 size={15} />
        </button>
      </div>

      <div style={{ marginTop: 10 }}>
        <div className="prop">
          <span className="k">종류</span>
          <select className="select" style={{ width: 140, minHeight: 28 }} value={doc.kind} onChange={(e) => updateDoc(doc.id, { kind: e.target.value as DocKind })}>
            {DOC_KIND_ORDER.map((k) => (
              <option key={k} value={k}>
                {DOC_KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </div>
        <div className="prop" style={{ alignItems: 'start' }}>
          <span className="k" style={{ minHeight: 32 }}>
            연결된 일정
          </span>
          <div className="col" style={{ gap: 2, padding: '4px 0' }}>
            {linked.map((s) => (
              <div key={s.id} className="doc-sched">
                <button className="grow row" style={{ minWidth: 0 }} onClick={() => openSchedule(s.id)}>
                  <span className="ellipsis" style={{ fontWeight: 500 }}>
                    {ctxOf(db, s).app?.company ?? '개인'} · {s.title}
                  </span>
                  <span className="muted tabular" style={{ fontSize: 12.5, flexShrink: 0 }}>
                    {timeLabel(s)}
                  </span>
                </button>
                <StatusBadge status={effectiveStatus(s, now)} />
                <button className="icon-btn" title="연결 해제" onClick={() => linkDoc(doc.id, s.id, false)}>
                  <X size={13} />
                </button>
              </div>
            ))}
            <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={linkMenu.open}>
              <Link2 size={13} /> 서류 일정 연결
            </button>
          </div>
        </div>
        <Menu anchor={linkMenu.anchor} onClose={linkMenu.close}>
          <div className="menu-head">서류 전형 일정</div>
          {targets.length === 0 && <div className="menu-head">지원 관리에서 서류 전형에 일정을 먼저 추가하세요.</div>}
          <div className="menu-scroll">
            {targets.map((s) => {
              const on = doc.scheduleIds.includes(s.id)
              return (
                <MenuItem key={s.id} selected={on} onClick={() => linkDoc(doc.id, s.id, !on)}>
                  <span className="ellipsis" style={{ maxWidth: 220 }}>
                    {ctxOf(db, s).app?.company} · {s.title}
                  </span>
                  <span className="faint tabular" style={{ fontSize: 12 }}>
                    {format(startOf(s), 'M/d')}
                  </span>
                </MenuItem>
              )
            })}
          </div>
        </Menu>
        <div className="prop">
          <span className="k">링크</span>
          <div className="row">
            <LazyInput className="ghost-input grow" value={doc.link} placeholder="원본 파일, 노션, 구글 문서 주소" onCommit={(link) => updateDoc(doc.id, { link })} />
            {doc.link && (
              <a className="icon-btn" href={doc.link} target="_blank" rel="noreferrer">
                <ExternalLink size={14} />
              </a>
            )}
          </div>
        </div>
        <div className="prop">
          <span className="k">수정</span>
          <span className="muted tabular" style={{ fontSize: 13 }}>
            {format(doc.updatedAt, 'yyyy. M. d. HH:mm')}
          </span>
        </div>
      </div>

      <div className="divider" />
      <DocBody doc={doc} />
    </div>
  )
}

// 본문은 마크다운. 평소에는 그려진 모습으로 보여 주고, 누른 줄에서 원문 편집을 시작한다(Esc 또는 바깥 클릭으로 끝).
// 입력을 멈추면 잠시 뒤 저장하고, 다른 서류로 옮기거나 창을 벗어나도 바로 저장한다.
function DocBody({ doc }: { doc: Doc }) {
  const [text, setText] = useState(doc.body)
  const [caret, setCaret] = useState<number | null>(null) // null 이면 보기 모드
  const latest = useRef(text)
  const timer = useRef<number>()
  const area = useRef<HTMLTextAreaElement>(null)

  const flush = () => {
    window.clearTimeout(timer.current)
    const saved = getDB().docs.find((d) => d.id === doc.id)
    if (saved && saved.body !== latest.current) updateDoc(doc.id, { body: latest.current })
  }

  useEffect(() => {
    window.addEventListener('beforeunload', flush)
    return () => {
      window.removeEventListener('beforeunload', flush)
      flush()
    }
  }, [doc.id])

  // 편집을 시작하면 누른 줄로 커서를 옮긴다
  useEffect(() => {
    const el = area.current
    if (!el || caret === null) return
    el.focus()
    el.setSelectionRange(caret, caret)
  }, [caret])

  // 내용만큼 늘어나게 해 보기 ↔ 편집 전환 때 화면이 덜 튀게 한다
  useLayoutEffect(() => {
    const el = area.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [text, caret])

  function change(v: string) {
    setText(v)
    latest.current = v
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(flush, 500)
  }

  function editAt(line: number) {
    const lines = text.split('\n')
    setCaret(lines.slice(0, line + 1).join('\n').length)
  }

  function toggle(line: number) {
    const lines = text.split('\n')
    lines[line] = lines[line].replace(/\[( |x|X)\]/, (m) => (m === '[ ]' ? '[x]' : '[ ]'))
    change(lines.join('\n'))
  }

  const c = charCount(plainText(text))
  return (
    <>
      {caret === null ? (
        text.trim() ? (
          <Markdown text={text} onEditAt={editAt} onToggle={toggle} />
        ) : (
          <div className="md md-empty" onClick={() => setCaret(0)}>
            눌러서 작성하세요. 마크다운을 쓸 수 있어요 — <code>## 문항</code> <code>- 목록</code> <code>- [ ] 할 일</code> <code>**굵게**</code>
          </div>
        )
      ) : (
        <textarea
          ref={area}
          className="doc-body"
          value={text}
          placeholder="## 1. 지원 동기 (700자)"
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && e.currentTarget.blur()}
          onBlur={() => {
            flush()
            setCaret(null)
          }}
        />
      )}
      <div className="doc-count faint tabular row">
        <span className="grow">{caret !== null && '## 제목 · - 목록 · 1. 번호 · - [ ] 할 일 · > 인용 · **굵게** · Esc 로 완료'}</span>
        공백 포함 {c.all.toLocaleString()}자 · 공백 제외 {c.noSpace.toLocaleString()}자
      </div>
    </>
  )
}
