import type { AppStatus, DocKind, ScheduleType, StageCategory, StageResult } from '../types'

export const CATEGORY_LABEL: Record<StageCategory, string> = {
  DOCUMENT: '서류',
  CODING: '코테',
  APTITUDE: '인적성',
  INTERVIEW: '면접',
  CUSTOM: '기타',
}

export const STAGE_DEFAULT_NAME: Record<StageCategory, string> = {
  DOCUMENT: '서류',
  CODING: '코딩테스트',
  APTITUDE: '인적성 검사',
  INTERVIEW: '면접',
  CUSTOM: '새 전형',
}

export const CATEGORY_ORDER: StageCategory[] = ['DOCUMENT', 'CODING', 'APTITUDE', 'INTERVIEW', 'CUSTOM']

export const RESULT_LABEL: Record<StageResult, string> = {
  pending: '미정',
  progress: '진행 중',
  pass: '합격',
  fail: '불합격',
  skip: '면제',
}

export const RESULT_ORDER: StageResult[] = ['pending', 'progress', 'pass', 'fail', 'skip']

export const APP_STATUS_LABEL: Record<AppStatus, string> = {
  active: '진행 중',
  offer: '최종 합격',
  rejected: '불합격',
  withdrawn: '지원 철회',
  hold: '보류',
}

export const APP_STATUS_ORDER: AppStatus[] = ['active', 'offer', 'rejected', 'withdrawn', 'hold']

export const TYPE_LABEL: Record<ScheduleType, string> = {
  deadline: '마감 · 응시',
  event: '면접 · 참석',
  result: '결과 발표',
  task: '준비',
}

export const TYPE_ORDER: ScheduleType[] = ['deadline', 'event', 'result', 'task']

export const REMINDER_OPTIONS = [10, 30, 60, 180, 1440, 2880, 4320]

export function reminderLabel(min: number) {
  if (min < 60) return `${min}분 전`
  if (min < 1440) return `${min / 60}시간 전`
  return `${min / 1440}일 전`
}

export const DOC_KIND_LABEL: Record<DocKind, string> = {
  cover: '자기소개서',
  resume: '이력서',
  portfolio: '포트폴리오',
  etc: '기타',
}

export const DOC_KIND_ORDER: DocKind[] = ['cover', 'resume', 'portfolio', 'etc']
