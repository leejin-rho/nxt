// nxt. 서비스 워커: 오프라인에서도 열리게 화면 파일만 캐시한다. 데이터는 localStorage 에 있다.
//  - 화면(index.html): 네트워크 우선 → 실패하면 캐시. 재배포하면 다음 실행에 바로 새 버전이 뜬다.
//  - 해시가 붙은 정적 파일: 캐시 우선
const CACHE = 'nxt-v1'
// 정적 호스팅이 Vary: Origin 을 붙이면 모듈 스크립트 요청(Origin 포함)이 캐시와 맞지 않으므로 Vary 는 무시한다
const MATCH = { ignoreVary: true }

// 설치할 때 화면 파일을 미리 받아 둔다. 첫 방문의 요청은 아직 이 워커를 거치지 않아서 캐시에 없다.
// index.html 에서 해시가 붙은 js/css 주소를 찾아 함께 저장한다.
self.addEventListener('install', (e) => {
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE)
      const html = await (await fetch('./', { cache: 'reload' })).text()
      const assets = [...html.matchAll(/(?:src|href)="(\.?\/?assets\/[^"]+)"/g)].map((m) => m[1])
      await cache.addAll(['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', ...assets])
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== location.origin) return

  const save = (res) => {
    if (res.ok) {
      const copy = res.clone()
      caches.open(CACHE).then((c) => c.put(req, copy))
    }
    return res
  }

  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(save).catch(() => caches.match(req, MATCH).then((r) => r || caches.match('./', MATCH))))
  } else {
    e.respondWith(caches.match(req, MATCH).then((r) => r || fetch(req).then(save)))
  }
})

// 알림을 누르면 열려 있는 창을 앞으로 가져오고, 없으면 새로 연다. 일정 id 는 화면에 넘긴다.
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const id = e.notification.data && e.notification.data.scheduleId
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const c = list[0]
      if (c) {
        if (id) c.postMessage({ type: 'open-schedule', id })
        return c.focus()
      }
      return self.clients.openWindow('./')
    }),
  )
})
