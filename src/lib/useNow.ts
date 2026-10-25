import { useEffect, useState } from 'react'

// 남은 시간 표기가 흘러가도록 주기적으로 현재 시각을 갱신한다.
export function useNow(interval = 30_000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), interval)
    return () => window.clearInterval(t)
  }, [interval])
  return now
}
