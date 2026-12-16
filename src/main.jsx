import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import AdlibWindow from './AdlibWindow.jsx'

// ?adlib=1 로 열리면 4단계 애드립 연습 팝업 창 화면만 띄운다
const isAdlibWindow = new URLSearchParams(window.location.search).has('adlib')

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {isAdlibWindow ? <AdlibWindow /> : <App />}
  </StrictMode>,
)
