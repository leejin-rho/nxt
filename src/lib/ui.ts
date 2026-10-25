import { useSyncExternalStore } from 'react'
import { getDB } from './store'

// 화면 상태(라우트 · 드로어). 데이터와 달리 저장하지 않는다.

export type Page = 'dashboard' | 'apps' | 'docs' | 'alerts' | 'settings'
export type AppsView = 'table' | 'calendar' | 'timeline'

export type Drawer =
  | null
  | { kind: 'app'; appId: string; stageId?: string; scheduleId?: string }
  | { kind: 'schedule'; scheduleId: string } // 개인 일정

interface UI {
  page: Page
  view: AppsView
  drawer: Drawer
  docId: string | null // 서류 탭에서 열려 있는 서류
  nav: boolean // 모바일: 사이드바(메뉴) 화면을 보여주는 중
  docOpen: boolean // 모바일: 서류 목록 대신 서류 본문을 보여주는 중
}

let ui: UI = { page: 'dashboard', view: 'table', drawer: null, docId: null, nav: true, docOpen: false }
const listeners = new Set<() => void>()

function set(patch: Partial<UI>) {
  ui = { ...ui, ...patch }
  listeners.forEach((l) => l())
}

export function useUI() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => ui,
  )
}

export const go = (page: Page) => set({ page, nav: false, docOpen: false })
export const setView = (view: AppsView) => set({ page: 'apps', view, nav: false })
export const showNav = () => set({ nav: true })
export const closeDoc = () => set({ docOpen: false })
export const openDrawer = (drawer: Drawer) => set({ drawer })
export const closeDrawer = () => set({ drawer: null })
export const openDoc = (docId: string | null) => set({ page: 'docs', docId, drawer: null, nav: false, docOpen: docId !== null })

export function openSchedule(scheduleId: string) {
  const s = getDB().schedules.find((x) => x.id === scheduleId)
  if (!s) return
  if (s.applicationId) set({ drawer: { kind: 'app', appId: s.applicationId, stageId: s.stageId ?? undefined, scheduleId } })
  else set({ drawer: { kind: 'schedule', scheduleId } })
}

// 메뉴바 팝오버 → 메인 창으로 넘어오는 이동 요청
export function handleOpenTarget(target: string) {
  const [kind, id] = target.split(':')
  if (kind === 'schedule' && id) openSchedule(id)
  else if (kind === 'page' && id) go(id as Page)
}
