import { useRef } from 'react'
import { ArrowDown, ArrowUp, Download, Plus, Trash2, Upload } from 'lucide-react'
import { format } from 'date-fns'
import type { ScheduleType, StageCategory } from '../types'
import { exportJSON, importJSON, resetAll, updateSettings, useDB } from '../lib/store'
import { CATEGORY_LABEL, CATEGORY_ORDER, REMINDER_OPTIONS, TYPE_LABEL, TYPE_ORDER, reminderLabel } from '../lib/labels'
import { isDesktop } from '../lib/desktop'
import { LazyInput, Mark, Seg } from '../components/ui'
import { trayText } from '../lib/engine'

export function Settings() {
  const db = useDB()
  const file = useRef<HTMLInputElement>(null)
  const { template, reminderDefaults } = db.settings
  const tray = trayText()

  function setTemplate(next: typeof template) {
    updateSettings({ template: next })
  }

  function move(i: number, dir: -1 | 1) {
    const next = [...template]
    ;[next[i], next[i + dir]] = [next[i + dir], next[i]]
    setTemplate(next)
  }

  function toggleDefault(type: ScheduleType, m: number) {
    const cur = reminderDefaults[type]
    const next = cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m].sort((a, b) => b - a)
    updateSettings({ reminderDefaults: { ...reminderDefaults, [type]: next } })
  }

  function download() {
    const blob = new Blob([exportJSON()], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `nxt-backup-${format(new Date(), 'yyyyMMdd-HHmm')}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  async function upload(f: File) {
    try {
      importJSON(await f.text())
      alert('백업을 불러왔어요.')
    } catch (e) {
      alert(`불러오지 못했어요: ${(e as Error).message}`)
    }
  }

  return (
    <div className="page">
      <h1 className="page-title">설정</h1>
      <p className="page-sub">모든 데이터는 이 기기에만 저장됩니다. 서버로 전송되지 않아요.</p>

      <div className="section">
        <div className="section-head">
          <span className="h2 grow">전형 템플릿</span>
          <span className="muted" style={{ fontSize: 12.5 }}>
            새 지원을 추가할 때 기본으로 만들어지는 전형
          </span>
        </div>
        {template.map((t, i) => (
          <div key={i} className="stage-row" style={{ cursor: 'default' }}>
            <span className="faint tabular" style={{ width: 18 }}>
              {i + 1}
            </span>
            <select
              className="select"
              style={{ width: 100, minHeight: 28 }}
              value={t.category}
              onChange={(e) => setTemplate(template.map((x, k) => (k === i ? { ...x, category: e.target.value as StageCategory } : x)))}
            >
              {CATEGORY_ORDER.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABEL[c]}
                </option>
              ))}
            </select>
            <LazyInput className="ghost-input grow" value={t.name} onCommit={(name) => setTemplate(template.map((x, k) => (k === i ? { ...x, name } : x)))} />
            <span className="tools">
              <button className="icon-btn" disabled={i === 0} onClick={() => move(i, -1)}>
                <ArrowUp size={13} />
              </button>
              <button className="icon-btn" disabled={i === template.length - 1} onClick={() => move(i, 1)}>
                <ArrowDown size={13} />
              </button>
              <button className="icon-btn" onClick={() => setTemplate(template.filter((_, k) => k !== i))}>
                <Trash2 size={13} />
              </button>
            </span>
          </div>
        ))}
        <button className="add-row" onClick={() => setTemplate([...template, { category: 'CUSTOM', name: '새 전형' }])}>
          <Plus size={14} /> 전형 추가
        </button>
      </div>

      <div className="section">
        <div className="section-head">
          <span className="h2 grow">메뉴바 표시</span>
          <span className="muted" style={{ fontSize: 12.5 }}>
            현재: <b className="tabular">{tray.visible ? tray.title || '(아이콘만)' : '(일정 없음 · 표시 안 함)'}</b>
          </span>
        </div>
        <div className="row" style={{ padding: '10px 0', flexWrap: 'wrap' }}>
          <Seg
            value={db.settings.trayMode}
            onChange={(trayMode) => updateSettings({ trayMode })}
            options={[
              { value: 'full', label: '일정 + 시간' },
              { value: 'icon', label: '아이콘만' },
            ]}
          />
          <span className="muted" style={{ fontSize: 12.5 }}>
            예 <span className="faint">네이버 코딩테스트 · 내일 14:00</span> · <span className="faint">오늘 14:00 · 45분 후</span>
          </span>
        </div>
        <div className="muted" style={{ fontSize: 12.5, lineHeight: 1.7 }}>
          확인이 필요한 일정이 있으면 아이콘이 꽉 찬 원으로 바뀝니다. 메뉴바에서 안 보이면 <b>⌘ 키를 누른 채 nxt를 끌어</b> 옮겨 보세요.
        </div>
      </div>

      <div className="section">
        <div className="section-head">
          <span className="h2 grow">알림 기본값</span>
          <span className="muted" style={{ fontSize: 12.5 }}>
            일정 유형별로 새 일정에 적용됩니다
          </span>
        </div>
        {TYPE_ORDER.map((type) => (
          <div key={type} className="prop" style={{ gridTemplateColumns: '130px 1fr', padding: '8px 0' }}>
            <span className="k">
              <Mark type={type} /> {TYPE_LABEL[type]}
            </span>
            <div className="row" style={{ flexWrap: 'wrap', gap: 5 }}>
              {[0, ...REMINDER_OPTIONS].map((m) => (
                <button key={m} className={`chip-toggle${reminderDefaults[type].includes(m) ? ' on' : ''}`} onClick={() => toggleDefault(type, m)}>
                  {m === 0 ? '정각' : reminderLabel(m)}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="section">
        <div className="section-head">
          <span className="h2 grow">데이터</span>
        </div>
        <div className="row" style={{ flexWrap: 'wrap', padding: '10px 0' }}>
          <button className="btn outline" onClick={download}>
            <Download size={14} /> 백업 내보내기
          </button>
          <button className="btn outline" onClick={() => file.current?.click()}>
            <Upload size={14} /> 백업 불러오기
          </button>
          <input ref={file} type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          <span className="grow" />
          <button className="btn" onClick={() => confirm('현재 데이터를 지우고 샘플 데이터로 바꿀까요?') && resetAll(true)}>
            샘플 데이터로 초기화
          </button>
          <button className="btn danger" onClick={() => confirm('모든 지원 내역과 일정을 삭제할까요? 되돌릴 수 없어요.') && resetAll(false)}>
            <Trash2 size={14} /> 전체 삭제
          </button>
        </div>
        <div className="muted" style={{ fontSize: 12.5 }}>
          지원 {db.applications.length}개 · 전형 {db.stages.length}개 · 일정 {db.schedules.length}개 · {isDesktop ? '데스크톱 앱' : '브라우저'} 로컬 저장소
        </div>
      </div>

      <div className="section">
        <div className="section-head">
          <span className="h2 grow">정보</span>
        </div>
        <div className="row" style={{ padding: '10px 0', gap: 14 }}>
          <span className="logo" style={{ margin: 0 }}>nxt.</span>
          <div>
            <div style={{ fontWeight: 600 }}>Never miss what's next.</div>
            <div className="muted" style={{ fontSize: 12.5 }}>다음 기회를 놓치지 않도록. · v0.1.0</div>
          </div>
        </div>
      </div>
    </div>
  )
}
