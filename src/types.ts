// 핵심 엔티티: Application(지원) → Stage(전형) → Schedule(일정)
// 전형 결과(Stage.result)와 일정 완료(Schedule.status)는 서로 독립적으로 관리한다.

export type AppStatus = 'active' | 'offer' | 'rejected' | 'withdrawn' | 'hold'

export type StageCategory = 'DOCUMENT' | 'CODING' | 'APTITUDE' | 'INTERVIEW' | 'CUSTOM'

export type StageResult = 'pending' | 'progress' | 'pass' | 'fail' | 'skip'

// deadline: 마감/응시, event: 면접 등 참석, result: 결과 발표, task: 준비 일정
export type ScheduleType = 'deadline' | 'event' | 'result' | 'task'

// point: 시점형(◆), range: 기간형(막대)
export type ScheduleKind = 'point' | 'range'

export type ScheduleStatus = 'planned' | 'done' | 'canceled'

export interface Application {
  id: string
  company: string
  position: string
  status: AppStatus
  appliedAt: string | null // yyyy-MM-dd
  link: string
  memo: string
  createdAt: number
}

export interface Stage {
  id: string
  applicationId: string
  category: StageCategory
  name: string
  order: number
  result: StageResult
  memo: string
  link: string
}

export interface Schedule {
  id: string
  applicationId: string | null // null 이면 개인 일정
  stageId: string | null
  title: string
  type: ScheduleType
  kind: ScheduleKind
  start: string // 로컬 시각 yyyy-MM-ddTHH:mm
  end: string | null // 기간형일 때 종료 시각
  allDay: boolean
  required: boolean // 필수 일정: 메뉴바/알림 우선순위가 높다
  status: ScheduleStatus
  reminders: number[] // 몇 분 전에 알릴지
  memo: string
}

// 서류: 자기소개서 · 이력서 · 포트폴리오 등. 하나의 서류를 여러 서류 일정에 연결할 수 있다.
export type DocKind = 'cover' | 'resume' | 'portfolio' | 'etc'

export interface Doc {
  id: string
  title: string
  kind: DocKind
  body: string
  link: string
  scheduleIds: string[] // 연결된 일정. 삭제된 일정 id 는 읽을 때 걸러낸다.
  createdAt: number
  updatedAt: number
}

// 메뉴바 표시 방식. full: 제목 + 남은 시간 + 시각, icon: 아이콘만
export type TrayMode = 'full' | 'icon'

export interface Settings {
  notifications: boolean
  trayMode: TrayMode
  reminderDefaults: Record<ScheduleType, number[]>
  template: { category: StageCategory; name: string }[]
}

export interface DB {
  version: 1
  applications: Application[]
  stages: Stage[]
  schedules: Schedule[]
  docs: Doc[]
  settings: Settings
  firedReminders: string[] // `${scheduleId}:${start}:${minutes}` 중복 알림 방지
}
