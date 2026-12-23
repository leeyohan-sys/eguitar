import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import AdlibWindow from './AdlibWindow.jsx'
import MelodyWindow from './MelodyWindow.jsx'
import ChordWindow from './ChordWindow.jsx'

// PDF 라이브러리가 커서 책 창을 열 때만 불러온다
const BookWindow = lazy(() => import('./BookWindow.jsx'))

// ?adlib=1 로 열리면 4단계 애드립 연습 팝업 창 화면만 띄운다
const params = new URLSearchParams(window.location.search)
const isAdlibWindow = params.has('adlib')
// ?melody=1 로 열리면 3번 키 선택 + 코드 보기 창
const isMelodyWindow = params.has('melody')
// ?chords=1 로 열리면 아무 노래 코드 보기 창
const isChordWindow = params.has('chords')
// ?book=1 로 열리면 애드립 교재 PDF 창
const isBookWindow = params.has('book')

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {isBookWindow ? (
      <Suspense fallback={null}>
        <BookWindow />
      </Suspense>
    ) : isAdlibWindow ? (
      <AdlibWindow />
    ) : isMelodyWindow ? (
      <MelodyWindow />
    ) : isChordWindow ? (
      <ChordWindow />
    ) : (
      <App />
    )}
  </StrictMode>,
)
