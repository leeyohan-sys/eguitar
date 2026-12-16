import { useEffect, useState } from 'react'
import AdlibPractice from './AdlibPractice.jsx'

/** 메인 화면 스톱워치 표시를 받는 채널 이름 (App.jsx 와 같아야 함) */
export const TIMER_CHANNEL = 'eguitar-timer'

/**
 * 4단계 애드립 공식 연습을 별도 팝업 창으로 띄울 때의 화면 (?adlib=1).
 * 폴더 선택·음원 재생·책/영상 열기가 모두 이 창 안에서 동작한다.
 * 진도는 localStorage 에 저장되어 메인 화면 4번 카드 요약에 반영된다.
 */
export default function AdlibWindow() {
  const [timer, setTimer] = useState({ text: '', running: false })

  useEffect(() => {
    document.title = 'Step 4 · 애드립 공식'
    if (typeof BroadcastChannel === 'undefined') return undefined
    const channel = new BroadcastChannel(TIMER_CHANNEL)
    channel.onmessage = (e) => {
      if (e.data && typeof e.data.text === 'string') {
        setTimer({ text: e.data.text, running: Boolean(e.data.running) })
      }
    }
    // 창이 막 열렸을 때 현재 시간을 한 번 요청
    channel.postMessage({ type: 'request' })
    return () => channel.close()
  }, [])

  return (
    <AdlibPractice
      open
      standalone
      onClose={() => window.close()}
      timerText={timer.text}
      timerRunning={timer.running}
    />
  )
}
