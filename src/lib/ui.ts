import { useSyncExternalStore } from 'react'
import { getDB } from './store'

// 화면 상태(라우트 · 드로어). 데이터와 달리 저장하지 않는다.

export type Page = 'dashboard' | 'apps' | 'alerts' | 'settings'
export type AppsView = 'table' | 'calendar' | 'timeline'

export type Drawer =
  | null
  | { kind: 'app'; appId: string; stageId?: string; scheduleId?: string }
  | { kind: 'schedule'; scheduleId: string } // 개인 일정

interface UI {
  page: Page
  view: AppsView
  drawer: Drawer
}

let ui: UI = { page: 'dashboard', view: 'table', drawer: null }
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

export const go = (page: Page) => set({ page })
export const setView = (view: AppsView) => set({ page: 'apps', view })
export const openDrawer = (drawer: Drawer) => set({ drawer })
export const closeDrawer = () => set({ drawer: null })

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
