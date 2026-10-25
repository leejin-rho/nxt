import { addDays, format, setHours, setMinutes, startOfDay } from 'date-fns'
import type { Application, DB, Doc, Schedule, Stage, StageCategory, StageResult } from '../types'

// 첫 실행 시 화면 구성을 바로 볼 수 있도록 오늘 기준 상대 날짜로 샘플 데이터를 만든다.
// 설정 > 데이터에서 언제든 비울 수 있다.

const at = (day: number, h: number, m = 0) =>
  format(setMinutes(setHours(addDays(startOfDay(new Date()), day), h), m), "yyyy-MM-dd'T'HH:mm")

let n = 0
const id = (p: string) => `${p}_seed${n++}`

export function seed(db: DB): DB {
  const applications: Application[] = []
  const stages: Stage[] = []
  const schedules: Schedule[] = []
  const d = db.settings.reminderDefaults

  function app(company: string, position: string, status: Application['status'] = 'active') {
    const a: Application = {
      id: id('app'),
      company,
      position,
      status,
      appliedAt: format(addDays(new Date(), -14), 'yyyy-MM-dd'),
      link: '',
      memo: '',
      createdAt: Date.now() + n,
    }
    applications.push(a)
    return a
  }

  function stage(a: Application, category: StageCategory, name: string, result: StageResult = 'pending') {
    const s: Stage = {
      id: id('stg'),
      applicationId: a.id,
      category,
      name,
      order: stages.filter((x) => x.applicationId === a.id).length,
      result,
      memo: '',
      link: '',
    }
    stages.push(s)
    return s
  }

  function sch(a: Application | null, s: Stage | null, p: Partial<Schedule> & Pick<Schedule, 'title' | 'start'>) {
    const type = p.type ?? 'deadline'
    const item: Schedule = {
      id: id('sch'),
      applicationId: a?.id ?? null,
      stageId: s?.id ?? null,
      kind: 'point',
      end: null,
      allDay: false,
      required: type !== 'task',
      status: 'planned',
      reminders: d[type],
      memo: '',
      ...p,
      type,
    }
    schedules.push(item)
    return item
  }

  const naver = app('네이버', 'Frontend Developer')
  const nDoc = stage(naver, 'DOCUMENT', '서류', 'pass')
  const nCode = stage(naver, 'CODING', '코딩테스트', 'progress')
  const nI1 = stage(naver, 'INTERVIEW', '1차 기술 면접')
  stage(naver, 'INTERVIEW', '2차 임원 면접')
  const nDocSch = sch(naver, nDoc, { title: '서류 접수', kind: 'range', start: at(-12, 10), end: at(-5, 18), status: 'done' })
  sch(naver, nCode, { title: '사전 환경 점검', start: at(0, 18), type: 'task', required: true })
  sch(naver, nCode, { title: '코딩테스트', start: at(1, 14), end: at(1, 17), kind: 'range', type: 'event' })
  sch(naver, nI1, { title: '1차 면접 결과 발표', start: at(9, 10), type: 'result', allDay: true })

  const lgu = app('LG유플러스', 'Frontend')
  const lDoc = stage(lgu, 'DOCUMENT', '서류', 'pass')
  stage(lgu, 'CODING', '코딩테스트', 'skip')
  const lApt = stage(lgu, 'APTITUDE', '인적성 검사', 'pass')
  const lI1 = stage(lgu, 'INTERVIEW', '1차 면접', 'pass')
  const lI2 = stage(lgu, 'INTERVIEW', '최종 면접', 'progress')
  sch(lgu, lDoc, { title: '서류 마감', start: at(-20, 18), status: 'done' })
  sch(lgu, lApt, { title: '온라인 인적성', kind: 'range', start: at(-10, 9), end: at(-8, 23, 59), status: 'done' })
  sch(lgu, lI1, { title: '1차 면접', start: at(-4, 10), type: 'event', status: 'done' })
  sch(lgu, lI2, { title: '최종 면접 준비', start: at(2, 20), type: 'task' })
  sch(lgu, lI2, { title: '최종 면접', start: at(3, 15), type: 'event' })

  const kakao = app('카카오', 'Web Engineer', 'rejected')
  stage(kakao, 'DOCUMENT', '서류', 'pass')
  const kCode = stage(kakao, 'CODING', '코딩테스트', 'fail')
  sch(kakao, kCode, { title: '코딩테스트', start: at(-6, 14), type: 'event', status: 'done' })

  const hyundai = app('현대자동차', 'SW 개발')
  const hDoc = stage(hyundai, 'DOCUMENT', '서류', 'progress')
  stage(hyundai, 'APTITUDE', 'HMAT')
  stage(hyundai, 'CUSTOM', '과제 전형')
  stage(hyundai, 'INTERVIEW', '면접')
  sch(hyundai, hDoc, { title: '자기소개서 최종 검토', start: at(0, 21), type: 'task' })
  const hDocSch = sch(hyundai, hDoc, { title: '서류 접수', kind: 'range', start: at(-3, 10), end: at(4, 18) })

  const toss = app('토스', 'Frontend Developer')
  const tDoc = stage(toss, 'DOCUMENT', '서류', 'pass')
  const tTask = stage(toss, 'CUSTOM', '과제 전형', 'progress')
  stage(toss, 'INTERVIEW', '직무 면접')
  stage(toss, 'INTERVIEW', '컬처핏 면접')
  sch(toss, tDoc, { title: '서류 결과 발표', start: at(-2, 10), type: 'result', status: 'done' })
  sch(toss, tTask, { title: '과제 제출', kind: 'range', start: at(-1, 10), end: at(6, 23, 59) })
  // 완료 체크를 안 한 지난 일정: 메뉴바/대시보드에서 '확인 필요'로 표시된다.
  sch(toss, tTask, { title: '과제 안내 메일 확인', start: at(-1, 12), type: 'task', required: true })

  sch(null, null, { title: '포트폴리오 정리', start: at(1, 20), type: 'task' })

  const doc = (title: string, kind: Doc['kind'], linked: Schedule[], body = ''): Doc => ({
    id: id('doc'),
    title,
    kind,
    body,
    link: '',
    scheduleIds: linked.map((s) => s.id),
    createdAt: Date.now() + n,
    updatedAt: Date.now(),
  })
  // 목록은 최근에 만든 순이라 자기소개서가 맨 위에 온다
  const docs = [
    doc('포트폴리오', 'portfolio', []),
    doc('이력서 2026 하반기', 'resume', [nDocSch, hDocSch]),
    doc(
      '현대자동차 자기소개서',
      'cover',
      [hDocSch],
      '## 1. 지원 동기 (700자)\n\n\n## 2. 직무 역량을 보여 준 경험 (1000자)\n\n- [ ] 수치로 성과 적기\n',
    ),
  ]

  return { ...db, applications, stages, schedules, docs }
}
