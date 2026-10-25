// Electron preload 가 노출하는 브리지. 브라우저에서 실행하면 undefined 이고 모든 호출은 무시된다.
export interface NotifyResult {
  ok: boolean
  via: 'native' | 'script' | 'none'
  error?: string
  nativeError?: string // 네이티브 알림이 실패해 대체 경로로 보냈을 때 그 원인
}

export interface NxtBridge {
  setTray(title: string, tooltip: string, alert: boolean, visible: boolean): void
  openMain(target: string): void
  hidePopover(): void
  onOpen(cb: (target: string) => void): void
  notify(title: string, body: string, target?: string): Promise<NotifyResult>
  quit(): void
}

declare global {
  interface Window {
    nxt?: NxtBridge
  }
}

export const desktop = window.nxt
export const isDesktop = !!desktop
