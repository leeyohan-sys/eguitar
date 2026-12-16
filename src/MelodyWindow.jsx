import { useCallback, useEffect, useRef, useState } from 'react'
import { MELODY_PRACTICE_KEYS, MELODY_YOUTUBE } from './melodyKeys.js'
import { loadMelodyKeyCounts, saveMelodyKeyCounts } from './practiceStore.js'
import ChordPanel from './ChordPanel.jsx'
import { openVideoPopup } from './videoPopup.js'

const VIDEO_WINDOW = 'eguitar-melody-video'

/**
 * 3번(Melody Line) 연습 창 (?melody=1)
 * - C~A 키를 누르면 키별 누적 횟수 +1, 그 코드의 YouTube 를 옆 창으로 연다.
 * - "코드 보기"를 켜면 YouTube 탭 소리를 공유받아 지금 나오는 코드를 추정해 보여준다.
 *   사무실용: 공유하는 동안 그 탭 소리가 스피커로 나오지 않게 할 수 있다(크롬·엣지).
 */
export default function MelodyWindow() {
  const [counts, setCounts] = useState({})
  const [lastKey, setLastKey] = useState(null)
  const videoWinRef = useRef(null)

  useEffect(() => {
    document.title = 'Melody Line Playing'
    let cancelled = false
    loadMelodyKeyCounts().then((value) => {
      if (!cancelled) setCounts(value)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const changeCount = useCallback(async (key, delta) => {
    // 다른 창에서 바뀐 값도 반영하도록 저장 직전에 다시 읽음
    const latest = await loadMelodyKeyCounts()
    const next = { ...latest, [key]: Math.max(0, (Number(latest[key]) || 0) + delta) }
    setCounts(next)
    await saveMelodyKeyCounts(next)
  }, [])

  const pressKey = (key) => {
    setLastKey(key)
    void changeCount(key, 1)
    const url = MELODY_YOUTUBE[key]
    if (!url) return
    // 이 창은 코드 표시용으로 남겨 두고 YouTube 는 팝업 창(같은 창 재사용)으로
    openVideoPopup(url, videoWinRef, VIDEO_WINDOW)
  }

  const undo = () => {
    if (!lastKey) return
    void changeCount(lastKey, -1)
    setLastKey(null)
  }

  const total = MELODY_PRACTICE_KEYS.reduce((sum, k) => sum + (Number(counts[k]) || 0), 0)

  return (
    <main className="min-h-screen bg-stone-950 text-stone-100">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-6 sm:px-8">
        <header className="text-center">
          <h1 className="text-xl font-bold text-amber-300">Melody Line Playing</h1>
          <p className="mt-1 text-xs text-stone-500">
            키를 누르면 연습 횟수가 1 올라가고 그 코드의 YouTube 가 팝업 창으로 열립니다.
          </p>
        </header>

        {/* 키 버튼 + 누적 횟수 */}
        <section>
          <div className="mb-2 flex items-center justify-between text-xs text-stone-400">
            <span>키별 누적 연습 횟수</span>
            <span className="flex items-center gap-2">
              <span>
                총 <b className="tabular-nums text-amber-300">{total}</b>회
              </span>
              {lastKey && (
                <button
                  type="button"
                  onClick={undo}
                  className="rounded-md border border-stone-600 px-1.5 py-0.5 text-[11px] text-stone-400 hover:border-stone-400 hover:text-stone-200"
                >
                  {lastKey} −1 되돌리기
                </button>
              )}
            </span>
          </div>
          <div className="grid grid-cols-6 gap-2">
            {MELODY_PRACTICE_KEYS.map((key) => {
              const count = Number(counts[key]) || 0
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => pressKey(key)}
                  className={[
                    'flex flex-col items-center gap-1 rounded-xl border px-1 py-2.5',
                    key === lastKey
                      ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                      : 'border-stone-600 bg-stone-800 text-stone-100 hover:border-amber-500 hover:text-amber-300',
                  ].join(' ')}
                  aria-label={`${key} 코드 YouTube 열기, 연습 1회 추가 (현재 ${count}회)`}
                >
                  <span className="text-xl font-bold leading-none">{key}</span>
                  <span className="text-[11px] tabular-nums text-stone-400">{count}회</span>
                </button>
              )
            })}
          </div>
        </section>

        {/* 지금 나오는 코드 */}
        <ChordPanel />
      </div>
    </main>
  )
}
