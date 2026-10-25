import { useSyncExternalStore } from 'react'
import type { Application, DB, Doc, Schedule, Settings, Stage, StageCategory } from '../types'
import { seed } from './seed'
import { DEFAULT_DURATION, shiftLocal } from './schedule'

// 서버 없이 모든 데이터를 localStorage 한 곳에 저장한다.
// 메인 창과 메뉴바 팝오버 창은 같은 origin 이라 storage 이벤트로 서로 동기화된다.
const KEY = 'nxt.db.v1'

export const DEFAULT_SETTINGS: Settings = {
  notifications: true,
  trayMode: 'full',
  reminderDefaults: {
    deadline: [4320, 1440, 60],
    event: [1440, 60],
    result: [0],
    task: [30],
  },
  template: [
    { category: 'DOCUMENT', name: '서류' },
    { category: 'CODING', name: '코딩테스트' },
    { category: 'INTERVIEW', name: '1차 면접' },
    { category: 'INTERVIEW', name: '최종 면접' },
  ],
}

function empty(): DB {
  return { version: 1, applications: [], stages: [], schedules: [], docs: [], settings: DEFAULT_SETTINGS, firedReminders: [] }
}

// 예전 버전 데이터에 없는 필드를 채우고, 없어진 설정값('short' 메뉴바 모드)은 기본값으로 돌린다.
function normalize(db: DB): DB {
  const settings = { ...DEFAULT_SETTINGS, ...db.settings }
  if (settings.trayMode !== 'icon') settings.trayMode = 'full'
  return { ...empty(), ...db, settings }
}

function load(): DB {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) {
      const db = seed(empty())
      localStorage.setItem(KEY, JSON.stringify(db))
      return db
    }
    return normalize(JSON.parse(raw) as DB)
  } catch {
    return empty()
  }
}

let state: DB = load()
const listeners = new Set<() => void>()

function emit() {
  listeners.forEach((l) => l())
}

function commit(next: DB) {
  state = next
  localStorage.setItem(KEY, JSON.stringify(next))
  emit()
}

window.addEventListener('storage', (e) => {
  if (e.key !== KEY) return
  state = load()
  emit()
})

export function getDB() {
  return state
}

export function useDB() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)

// ── Application ─────────────────────────────────────────────

export function addApplication(input: Pick<Application, 'company' | 'position'>, withTemplate = true) {
  const app: Application = {
    id: uid(),
    company: input.company,
    position: input.position,
    status: 'active',
    appliedAt: null,
    link: '',
    memo: '',
    createdAt: Date.now(),
  }
  const stages: Stage[] = withTemplate
    ? state.settings.template.map((t, i) => newStage(app.id, t.category, t.name, i))
    : []
  commit({ ...state, applications: [...state.applications, app], stages: [...state.stages, ...stages] })
  return app
}

export function updateApplication(id: string, patch: Partial<Application>) {
  commit({ ...state, applications: state.applications.map((a) => (a.id === id ? { ...a, ...patch } : a)) })
}

export function deleteApplication(id: string) {
  commit({
    ...state,
    applications: state.applications.filter((a) => a.id !== id),
    stages: state.stages.filter((s) => s.applicationId !== id),
    schedules: state.schedules.filter((s) => s.applicationId !== id),
  })
}

// ── Stage ───────────────────────────────────────────────────

function newStage(applicationId: string, category: StageCategory, name: string, order: number): Stage {
  return { id: uid(), applicationId, category, name, order, result: 'pending', memo: '', link: '' }
}

export function addStage(applicationId: string, category: StageCategory, name: string) {
  const siblings = state.stages.filter((s) => s.applicationId === applicationId)
  const order = siblings.reduce((m, s) => Math.max(m, s.order), -1) + 1
  const stage = newStage(applicationId, category, name, order)
  commit({ ...state, stages: [...state.stages, stage] })
  return stage
}

export function updateStage(id: string, patch: Partial<Stage>) {
  commit({ ...state, stages: state.stages.map((s) => (s.id === id ? { ...s, ...patch } : s)) })
}

export function deleteStage(id: string) {
  commit({
    ...state,
    stages: state.stages.filter((s) => s.id !== id),
    schedules: state.schedules.filter((s) => s.stageId !== id),
  })
}

export function moveStage(id: string, dir: -1 | 1) {
  const stage = state.stages.find((s) => s.id === id)
  if (!stage) return
  const list = state.stages.filter((s) => s.applicationId === stage.applicationId).sort((a, b) => a.order - b.order)
  const i = list.findIndex((s) => s.id === id)
  const j = i + dir
  if (j < 0 || j >= list.length) return
  ;[list[i], list[j]] = [list[j], list[i]]
  const orders = new Map(list.map((s, k) => [s.id, k]))
  commit({ ...state, stages: state.stages.map((s) => (orders.has(s.id) ? { ...s, order: orders.get(s.id)! } : s)) })
}

// ── Schedule ────────────────────────────────────────────────

export function addSchedule(input: Partial<Schedule> & Pick<Schedule, 'title' | 'start'>) {
  const type = input.type ?? 'deadline'
  const schedule: Schedule = {
    id: uid(),
    applicationId: null,
    stageId: null,
    kind: 'range',
    end: shiftLocal(input.start, DEFAULT_DURATION),
    allDay: false,
    required: type !== 'task',
    status: 'planned',
    reminders: state.settings.reminderDefaults[type],
    memo: '',
    ...input,
    type,
  }
  commit({ ...state, schedules: [...state.schedules, schedule] })
  return schedule
}

export function updateSchedule(id: string, patch: Partial<Schedule>) {
  commit({ ...state, schedules: state.schedules.map((s) => (s.id === id ? { ...s, ...patch } : s)) })
}

export function deleteSchedule(id: string) {
  commit({ ...state, schedules: state.schedules.filter((s) => s.id !== id) })
}

// ── Doc ──────────────────────────────────────────────────────────

export function addDoc(input: Partial<Doc> = {}) {
  const doc: Doc = {
    id: uid(),
    title: '',
    kind: 'cover',
    body: '',
    link: '',
    scheduleIds: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
    ...input,
  }
  commit({ ...state, docs: [...state.docs, doc] })
  return doc
}

export function updateDoc(id: string, patch: Partial<Doc>) {
  commit({ ...state, docs: state.docs.map((d) => (d.id === id ? { ...d, ...patch, updatedAt: Date.now() } : d)) })
}

export function deleteDoc(id: string) {
  commit({ ...state, docs: state.docs.filter((d) => d.id !== id) })
}

// 서류 ↔ 일정 연결을 켜거나 끈다
export function linkDoc(docId: string, scheduleId: string, on: boolean) {
  const doc = state.docs.find((d) => d.id === docId)
  if (!doc) return
  const rest = doc.scheduleIds.filter((x) => x !== scheduleId)
  updateDoc(docId, { scheduleIds: on ? [...rest, scheduleId] : rest })
}

// ── Settings / 기타 ─────────────────────────────────────────

export function updateSettings(patch: Partial<Settings>) {
  commit({ ...state, settings: { ...state.settings, ...patch } })
}

export function markFired(keys: string[]) {
  if (!keys.length) return
  // 오래된 키가 끝없이 쌓이지 않도록 최근 500개만 유지
  commit({ ...state, firedReminders: [...state.firedReminders, ...keys].slice(-500) })
}

export function exportJSON() {
  return JSON.stringify(state, null, 2)
}

export function importJSON(raw: string) {
  const db = JSON.parse(raw) as DB
  if (!Array.isArray(db.applications) || !Array.isArray(db.schedules)) throw new Error('nxt 백업 파일이 아닙니다.')
  commit(normalize(db))
}

export function resetAll(withSample: boolean) {
  const base = { ...empty(), settings: state.settings }
  commit(withSample ? seed(base) : base)
}
