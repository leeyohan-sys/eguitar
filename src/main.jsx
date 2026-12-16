import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import AdlibWindow from './AdlibWindow.jsx'
import MelodyWindow from './MelodyWindow.jsx'
import ChordWindow from './ChordWindow.jsx'

// ?adlib=1 로 열리면 4단계 애드립 연습 팝업 창 화면만 띄운다
const params = new URLSearchParams(window.location.search)
const isAdlibWindow = params.has('adlib')
// ?melody=1 로 열리면 3번 키 선택 + 코드 보기 창
const isMelodyWindow = params.has('melody')
// ?chords=1 로 열리면 아무 노래 코드 보기 창
const isChordWindow = params.has('chords')

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {isAdlibWindow ? <AdlibWindow /> : isMelodyWindow ? <MelodyWindow /> : isChordWindow ? <ChordWindow /> : <App />}
  </StrictMode>,
)
