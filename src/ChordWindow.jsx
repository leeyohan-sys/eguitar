import { useEffect, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import ChordPanel from './ChordPanel.jsx'
import { openVideoPopup } from './videoPopup.js'

const VIDEO_WINDOW = 'eguitar-chord-video'

/** 입력이 YouTube 주소면 그대로, 아니면 YouTube 검색 결과 주소로 */
function toYoutubeUrl(text) {
  const t = text.trim()
  if (!t) return ''
  if (/^https?:\/\/(www\.|m\.|music\.)?(youtube\.com|youtu\.be)\//i.test(t)) return t
  if (/^(www\.)?(youtube\.com|youtu\.be)\//i.test(t)) return `https://${t}`
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(t)}`
}

/**
 * 아무 노래나 YouTube 로 띄우고 지금 나오는 코드를 보는 창 (?chords=1)
 */
export default function ChordWindow() {
  const [query, setQuery] = useState('')
  const videoWinRef = useRef(null)

  useEffect(() => {
    document.title = '코드 보기'
  }, [])

  const openVideo = (e) => {
    e.preventDefault()
    const url = toYoutubeUrl(query)
    if (url) openVideoPopup(url, videoWinRef, VIDEO_WINDOW)
  }

  return (
    <main className="min-h-screen bg-stone-950 text-stone-100">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-6 sm:px-8">
        <header className="text-center">
          <h1 className="text-xl font-bold text-amber-300">코드 보기</h1>
          <p className="mt-1 text-xs text-stone-500">
            아무 노래나 YouTube 로 띄우고, 지금 나오는 코드를 봅니다.
          </p>
        </header>

        <form onSubmit={openVideo} className="flex gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="노래 제목으로 검색하거나 YouTube 주소를 붙여 넣기"
            className="min-w-0 flex-1 rounded-xl border border-stone-600 bg-stone-900 px-3 py-2.5 text-sm text-stone-100 outline-none placeholder:text-stone-500 focus:border-amber-500"
            aria-label="노래 제목 또는 YouTube 주소"
            autoFocus
          />
          <button
            type="submit"
            disabled={!query.trim()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-500 px-4 text-sm font-bold text-stone-950 hover:brightness-110 disabled:opacity-40"
          >
            <Search size={16} />
            YouTube 열기
          </button>
        </form>

        <ChordPanel />
      </div>
    </main>
  )
}
