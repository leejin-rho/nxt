import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { MenubarPopover } from './views/MenubarPopover'
import './styles.css'

// 같은 번들을 메인 창과 메뉴바 팝오버 창이 함께 쓴다. #menubar 면 팝오버.
const isPopover = location.hash === '#menubar'
if (navigator.userAgent.includes('Mac') && window.nxt) document.documentElement.classList.add('desktop-mac')

createRoot(document.getElementById('root')!).render(<StrictMode>{isPopover ? <MenubarPopover /> : <App />}</StrictMode>)
