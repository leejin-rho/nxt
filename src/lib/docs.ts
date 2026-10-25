import type { DB, Doc, Schedule } from '../types'
import { ctxOf, startOf } from './schedule'

// 서류 ↔ 일정 연결 조회. 연결은 Doc.scheduleIds 한 곳에만 저장하고,
// 일정이 삭제되면 여기서 걸러 낸다.

export function linkedSchedules(db: DB, doc: Doc) {
  return db.schedules.filter((s) => doc.scheduleIds.includes(s.id)).sort((a, b) => +startOf(a) - +startOf(b))
}

export function docsOf(db: DB, scheduleId: string) {
  return db.docs.filter((d) => d.scheduleIds.includes(scheduleId))
}

// 서류 전형에 속한 일정만 연결 대상이다
export function isDocSchedule(db: DB, s: Schedule) {
  return ctxOf(db, s).stage?.category === 'DOCUMENT'
}

// 연결 후보: 서류 전형 일정, 최근 일정부터
export function docTargets(db: DB) {
  return db.schedules.filter((s) => isDocSchedule(db, s)).sort((a, b) => +startOf(b) - +startOf(a))
}

// 자기소개서 글자 수. 공백 포함 / 제외 둘 다 본다.
export function charCount(text: string) {
  return { all: text.length, noSpace: text.replace(/\s/g, '').length }
}
