import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base: './' 로 빌드해야 Electron 에서 file:// 로 로드할 수 있다.
// 빌드본에만 CSP 를 넣는다. 개발 서버는 HMR 용 인라인 스크립트가 필요하다.
const csp = {
  name: 'nxt-csp',
  apply: 'build' as const,
  transformIndexHtml: (html: string) =>
    html.replace(
      '<meta charset="UTF-8" />',
      `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:" />`,
    ),
}

export default defineConfig({
  base: './',
  plugins: [react(), csp],
  server: { port: 5173, strictPort: true },
})
