import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, Check, FolderOpen, Video, Pause, Play, Repeat, SkipBack, SkipForward, X } from 'lucide-react'
import {
  CHAPTERS,
  GROUPS,
  KEYS,
  PDF_PAGE_OFFSET,
  PROGRESSIONS,
  canPickFolder,
  chapterDemoLinks,
  classifyTrack,
  dirPermission,
  displayName,
  extractPdfLinks,
  getChapter,
  indexDir,
  indexPickedFiles,
  keepStorage,
  loadAdlibState,
  loadSavedDir,
  pageDemoLinks,
  pickDir,
  saveAdlibState,
  summarizeAdlib,
} from './adlibStore.js'
import { PLAN } from './adlibPlan.js'

const SPEED_MIN = 0.5
const SPEED_MAX = 1
const SPEED_STEP = 0.05

/** 0.05 단위로 반올림해 범위 안에 맞춤 */
function clampSpeed(value) {
  const n = Math.round(Number(value) / SPEED_STEP) * SPEED_STEP
  return Math.min(SPEED_MAX, Math.max(SPEED_MIN, Number(n.toFixed(2))))
}
const GENRE_ORDER = ['팝 록', '팝 발라드', '어쿠스틱 팝']

function genreRank(genre) {
  const i = GENRE_ORDER.indexOf(genre)
  return i < 0 ? GENRE_ORDER.length : i
}

export function AdlibIcon({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </svg>
  )
}

function getFullscreenPopupFeatures() {
  return [
    `width=${window.screen.availWidth}`,
    `height=${window.screen.availHeight}`,
    'left=0',
    'top=0',
    'menubar=no',
    'toolbar=no',
    'location=yes',
    'status=no',
    'scrollbars=yes',
    'resizable=yes',
  ].join(',')
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
}

/** 교재 PDF를 화면 전체 팝업 창으로 열기 (PDF 쪽 번호 = 인쇄 쪽수 + 1) */
function openBookWindow(existingWindow, pdfUrl, chapter, printedPage) {
  const pages = [{ label: `본문 p.${chapter.page}`, page: chapter.page }]
  if (chapter.lickPage) pages.push({ label: `릭 p.${chapter.lickPage}`, page: chapter.lickPage })
  if (!pages.some((p) => p.page === printedPage)) pages.push({ label: `연습 p.${printedPage}`, page: printedPage })
  const src = (page) => `${pdfUrl}#page=${page + PDF_PAGE_OFFSET}&view=FitH`
  const title = `${chapter.title} · 기타 애드립의 공식`
  const html = `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body { width: 100%; height: 100%; overflow: hidden; background: #0c0a09; color: #fafaf9; font-family: "Segoe UI", system-ui, sans-serif; }
    body { display: flex; flex-direction: column; }
    .toolbar { flex-shrink: 0; display: flex; align-items: center; gap: 0.5rem; padding: 0.625rem 1rem; background: #1c1917; border-bottom: 1px solid #44403c; }
    .title-text { margin-right: auto; font-size: 0.875rem; font-weight: 600; color: #fbbf24; }
    .toolbar button { height: 2.25rem; padding: 0 0.75rem; border: 1px solid #57534e; border-radius: 0.5rem; background: #292524; color: #fafaf9; font-size: 0.8125rem; font-weight: 600; cursor: pointer; }
    .toolbar button:hover { border-color: #f59e0b; color: #fbbf24; }
    .toolbar button.active { border-color: #f59e0b; background: rgba(245, 158, 11, 0.15); color: #fbbf24; }
    .toolbar button.close { width: 2.25rem; padding: 0; font-size: 1.125rem; }
    iframe { flex: 1; width: 100%; border: 0; background: #1c1917; }
  </style>
</head>
<body>
  <div class="toolbar">
    <span class="title-text">${escapeHtml(title)}</span>
    ${pages
      .map(
        (p) =>
          `<button type="button" data-src="${escapeHtml(src(p.page))}" class="${p.page === printedPage ? 'active' : ''}">${escapeHtml(p.label)}</button>`,
      )
      .join('')}
    <button type="button" class="close" title="닫기" onclick="window.close()">✕</button>
  </div>
  <iframe id="book" title="기타 애드립의 공식" src="${escapeHtml(src(printedPage))}"></iframe>
  <script>
    document.querySelectorAll('button[data-src]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var frame = document.getElementById('book')
        var next = frame.cloneNode()
        next.src = btn.getAttribute('data-src')
        frame.replaceWith(next)
        document.querySelectorAll('button[data-src]').forEach(function (b) { b.classList.toggle('active', b === btn) })
      })
    })
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') window.close() })
  </script>
</body>
</html>`

  let popup = existingWindow && !existingWindow.closed ? existingWindow : null
  if (!popup) {
    popup = window.open('', 'eguitar-adlib-book', getFullscreenPopupFeatures())
    if (!popup) {
      window.alert('팝업이 차단되었습니다. 주소창 오른쪽에서 이 사이트의 팝업을 허용한 뒤 다시 눌러 주세요.')
      return null
    }
    try {
      popup.moveTo(0, 0)
      popup.resizeTo(window.screen.availWidth, window.screen.availHeight)
    } catch {
      // 일부 브라우저는 창 크기 조절 제한
    }
  }
  popup.document.open()
  popup.document.write(html)
  popup.document.close()
  popup.focus()
  return popup
}

/** 속도 직접 입력 (Enter 또는 칸을 벗어나면 적용) */
function SpeedInput({ value, onChange }) {
  const [text, setText] = useState(value.toFixed(2))
  const [editing, setEditing] = useState(false)
  const shown = editing ? text : value.toFixed(2)
  const commit = () => {
    setEditing(false)
    const n = Number(text)
    if (Number.isFinite(n) && text.trim() !== '') onChange(clampSpeed(n))
  }
  return (
    <label className="flex h-7 items-center rounded-md border border-amber-500/60 bg-amber-500/10 px-1" title="재생 속도">
      <input
        type="text"
        inputMode="decimal"
        value={shown}
        onFocus={(e) => {
          setText(value.toFixed(2))
          setEditing(true)
          e.target.select()
        }}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
        className="w-8 bg-transparent text-center text-xs font-bold tabular-nums text-amber-300 outline-none"
        aria-label="재생 속도 (0.50~1.00)"
      />
      <span className="text-[10px] font-bold text-amber-300/80">x</span>
    </label>
  )
}

function formatClock(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00'
  const s = Math.floor(sec)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/**
 * 4단계 — 《기타 애드립의 공식》 백킹트랙 연습
 * 음원은 이 기기 브라우저에만 저장된다 (저장소에 올리지 않음).
 */
export default function AdlibPractice({ open, onClose, onSummaryChange, timerText, timerRunning, standalone = false }) {
  const [state, setState] = useState(loadAdlibState)
  const [rawTracks, setRawTracks] = useState([])
  const [pdfUrl, setPdfUrl] = useState('')
  const pdfUrlRef = useRef('')
  /** 교재 PDF에서 읽은 시연 영상 링크 [{ pdfPage, url }] */
  const [pdfLinks, setPdfLinks] = useState([])
  // none: 아직 위치 없음 / loading / reconnect: 권한 다시 필요 / ready / error
  const [source, setSource] = useState({ status: 'loading', name: '', handle: null, error: '' })
  const [playing, setPlaying] = useState(false)
  const [currentPath, setCurrentPath] = useState('')
  const [time, setTime] = useState({ cur: 0, dur: 0 })
  const audioRef = useRef(null)
  const urlRef = useRef('')
  const fileRef = useRef(null)

  const update = useCallback((patch) => {
    setState((prev) => {
      const next = { ...prev, ...patch }
      saveAdlibState(next)
      return next
    })
  }, [])

  useEffect(() => {
    onSummaryChange?.(summarizeAdlib(state))
  }, [state, onSummaryChange])

  const startedRef = useRef(false)

  // 교재 PDF는 파일을 복사하지 않고 그 자리의 파일을 가리키는 주소만 만든다
  const setPdf = useCallback((file) => {
    if (pdfUrlRef.current) URL.revokeObjectURL(pdfUrlRef.current)
    pdfUrlRef.current = file ? URL.createObjectURL(new Blob([file], { type: 'application/pdf' })) : ''
    setPdfUrl(pdfUrlRef.current)
    setPdfLinks([])
    if (file) void extractPdfLinks(file).then(setPdfLinks)
  }, [])

  // 책은 1·2단계 참고 이미지처럼 화면 전체 크기 팝업 창으로 연다
  const bookWindowRef = useRef(null)
  const openBookPage = (printedPage, bookChapter = chapter) => {
    if (!pdfUrl) return
    const win = openBookWindow(bookWindowRef.current, pdfUrl, bookChapter, printedPage)
    bookWindowRef.current = win
  }

  const loadFromDir = useCallback(async (handle) => {
    setSource({ status: 'loading', name: handle.name, handle, error: '' })
    try {
      const { tracks: list, pdf } = await indexDir(handle)
      list.sort((a, b) => a.path.localeCompare(b.path, 'ko'))
      setRawTracks(list)
      setPdf(pdf)
      setSource({ status: 'ready', name: handle.name, handle, error: '' })
    } catch (err) {
      setRawTracks([])
      setSource({ status: 'error', name: handle.name, handle, error: err?.message || String(err) })
    }
  }, [setPdf])

  // 처음 열 때: 기억해 둔 폴더가 있으면 바로 읽기
  useEffect(() => {
    if (!open || startedRef.current) return
    startedRef.current = true
    void (async () => {
      const handle = canPickFolder ? await loadSavedDir() : null
      if (!handle) {
        setSource({ status: 'none', name: '', handle: null, error: '' })
        return
      }
      void keepStorage()
      const perm = await dirPermission(handle)
      if (perm === 'granted') await loadFromDir(handle)
      else setSource({ status: 'reconnect', name: handle.name, handle, error: '' })
    })()
  }, [open, loadFromDir])

  const choosePlace = async () => {
    try {
      const handle = await pickDir()
      await loadFromDir(handle)
    } catch (err) {
      if (err?.name !== 'AbortError') window.alert(`폴더를 열 수 없습니다: ${err?.message || err}`)
    }
  }

  const reconnect = async () => {
    if (!source.handle) return
    const perm = await dirPermission(source.handle, true)
    if (perm === 'granted') await loadFromDir(source.handle)
  }

  const selectSource = () => (canPickFolder ? void choosePlace() : fileRef.current?.click())

  const handlePickFiles = async (event) => {
    const files = event.target.files
    if (!files || files.length === 0) return
    setSource({ status: 'loading', name: '', handle: null, error: '' })
    try {
      const { tracks: list, pdf } = await indexPickedFiles(files)
      list.sort((a, b) => a.path.localeCompare(b.path, 'ko'))
      setRawTracks(list)
      setPdf(pdf)
      setSource({ status: 'ready', name: files[0].name, handle: null, error: '' })
    } catch (err) {
      setSource({ status: 'error', name: '', handle: null, error: err?.message || String(err) })
    } finally {
      event.target.value = ''
    }
  }

  // 오디오 엘리먼트 1개를 계속 사용
  useEffect(() => {
    const audio = new Audio()
    audio.preload = 'auto'
    audioRef.current = audio
    const onTime = () => setTime({ cur: audio.currentTime, dur: audio.duration || 0 })
    const onPlay = () => setPlaying(true)
    const onPause = () => setPlaying(false)
    audio.addEventListener('timeupdate', onTime)
    audio.addEventListener('loadedmetadata', onTime)
    audio.addEventListener('play', onPlay)
    audio.addEventListener('pause', onPause)
    audio.addEventListener('ended', onPause)
    return () => {
      audio.pause()
      audio.removeAttribute('src')
      if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    }
  }, [])

  // 창을 닫으면 음원도 멈춤
  useEffect(() => {
    if (!open) audioRef.current?.pause()
  }, [open])

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    audio.loop = state.loop
    audio.playbackRate = state.speed
    audio.preservesPitch = true
  }, [state.loop, state.speed, currentPath])

  const tracks = useMemo(
    () => rawTracks.map((t) => ({ ...t, ...classifyTrack(t.path) })),
    [rawTracks],
  )

  const chapter = getChapter(state.chapterId)
  const group = chapter.groups.includes(state.group) || state.group === 'other' ? state.group : chapter.groups[0]
  const groupInfo = GROUPS[group]

  const groupTracks = useMemo(
    () =>
      tracks
        .filter((t) => t.group === group && (!groupInfo.keyed || t.key === state.key))
        .sort((x, y) => genreRank(x.genre) - genreRank(y.genre)),
    [tracks, group, groupInfo, state.key],
  )
  const otherCount = useMemo(() => tracks.filter((t) => t.group === 'other').length, [tracks])

  const trackIdx = Math.min(state.genreIdx, Math.max(0, groupTracks.length - 1))
  const selected = groupTracks[trackIdx]

  const loadTrack = useCallback(async (track, autoplay) => {
    const audio = audioRef.current
    if (!audio || !track) return
    const path = track.path
    let blob
    try {
      blob = await track.getBlob()
    } catch (err) {
      window.alert(`음원을 읽지 못했습니다. 폴더 위치가 바뀌었으면 다시 선택해 주세요.\n${err?.message || err}`)
      return
    }
    if (!blob) return
    if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    urlRef.current = URL.createObjectURL(blob)
    audio.src = urlRef.current
    audio.loop = state.loop
    audio.playbackRate = state.speed
    setCurrentPath(path)
    setTime({ cur: 0, dur: 0 })
    if (autoplay) {
      try {
        await audio.play()
      } catch {
        // 자동재생 차단 시 사용자가 재생 버튼을 누르면 됨
      }
    }
  }, [state.loop, state.speed])

  // 선택이 바뀌면 트랙 교체 (재생 중이었거나 '이 블록 재생'을 눌렀으면 이어서 재생)
  const autoplayRef = useRef(false)
  useEffect(() => {
    if (!selected) return
    if (selected.path === currentPath) return
    const autoplay = autoplayRef.current || (audioRef.current && !audioRef.current.paused)
    autoplayRef.current = false
    void loadTrack(selected, autoplay)
  }, [selected, currentPath, loadTrack])

  const togglePlay = async () => {
    const audio = audioRef.current
    if (!audio || !selected) return
    if (selected.path !== currentPath) {
      await loadTrack(selected, true)
      return
    }
    if (audio.paused) {
      try {
        await audio.play()
      } catch {
        // 무시
      }
    } else {
      audio.pause()
    }
  }

  const stepTrack = (delta) => {
    if (groupTracks.length === 0) return
    const next = (trackIdx + delta + groupTracks.length) % groupTracks.length
    update({ genreIdx: next })
  }

  const chooseChapter = (id) => {
    const ch = getChapter(id)
    update({ chapterId: id, group: ch.groups[0], genreIdx: 0 })
  }

  // 연습 블록: 고르면 그 블록의 챕터·트랙을 열고, 마스터는 표시만 한다 (자동으로 넘기지 않음)
  const plan = PLAN.find((d) => d.id === state.planId) || PLAN[0]
  const planChapter = getChapter(plan.chapterId)
  const planMastered = state.planMastered.includes(plan.id)
  const choosePlan = (d) => {
    update({ planId: d.id, chapterId: d.chapterId, group: d.group, key: d.key, genreIdx: 0 })
  }
  const onPlanTrack =
    chapter.id === plan.chapterId && group === plan.group && (!groupInfo.keyed || state.key === plan.key)
  const hasTracks = rawTracks.length > 0
  // 블록을 연습하는 동안은 그 블록의 트랙만, 챕터를 직접 골랐을 때는 챕터의 트랙을 모두 고를 수 있다
  const onPlanGroup = chapter.id === plan.chapterId && group === plan.group
  const groupChoices = [...(onPlanGroup ? [plan.group] : chapter.groups), ...(otherCount > 0 ? ['other'] : [])]
  const playPlanTrack = () => {
    if (onPlanTrack) {
      void togglePlay()
    } else {
      autoplayRef.current = tracks.some((t) => t.group === plan.group)
      choosePlan(plan)
    }
  }
  const togglePlanMastered = () => {
    update({
      planMastered: planMastered ? state.planMastered.filter((id) => id !== plan.id) : [...state.planMastered, plan.id],
    })
  }

  /** 책 쪽·시연 영상 버튼. 연습 블록은 그 연습 쪽만, 챕터 직접 고르기는 챕터 전체를 보여 준다 */
  const renderMaterials = (ch, practicePage, demoLinks, showChapterPage) => {
    return (
      <>
        {pdfUrl && practicePage && (
          <button
            type="button"
            onClick={() => openBookPage(practicePage, ch)}
            className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-amber-500/50 bg-amber-500/10 px-2.5 text-xs font-bold text-amber-300 hover:bg-amber-500/20"
          >
            <BookOpen size={14} />
            연습 p.{practicePage}
          </button>
        )}
        {pdfUrl && showChapterPage && (
          <button
            type="button"
            onClick={() => openBookPage(ch.page, ch)}
            className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-stone-600 px-2.5 text-xs font-bold text-stone-300 hover:bg-stone-800"
          >
            <BookOpen size={14} />
            본문 p.{ch.page}
          </button>
        )}
        {demoLinks.map((link, i) => (
          <button
            key={link.url}
            type="button"
            onClick={() => {
              const win = window.open(link.url, 'eguitar-adlib-demo')
              if (!win) window.alert('팝업이 차단되었습니다. 주소창의 팝업 차단 아이콘에서 이 사이트를 허용해 주세요.')
            }}
            className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 text-xs font-bold text-red-300 hover:bg-red-500/20"
            title={`책 p.${link.pdfPage - PDF_PAGE_OFFSET} QR 시연 영상`}
          >
            <Video size={14} />
            시연 영상 {demoLinks.length > 1 ? i + 1 : ''} · p.{link.pdfPage - PDF_PAGE_OFFSET}
          </button>
        ))}
      </>
    )
  }

  if (!open) return null


  return (
    <div
      className={
        standalone
          ? 'min-h-screen bg-stone-950'
          : 'fixed inset-0 z-[60] flex items-end justify-center bg-black/80 px-3 py-3 sm:items-center sm:px-6'
      }
      style={
        standalone
          ? undefined
          : {
              paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
              paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
            }
      }
      role={standalone ? 'main' : 'dialog'}
      aria-modal={standalone ? undefined : 'true'}
      aria-label="애드립 공식 연습"
    >
      {/* 팝업 창(standalone)에서는 카드 틀 없이 창 전체를 화면으로 쓴다 */}
      <div
        className={
          standalone
            ? 'mx-auto flex w-full max-w-3xl flex-col'
            : 'flex max-h-full w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-stone-600 bg-stone-950 shadow-2xl'
        }
      >
        {/* 헤더 */}
        <div
          className={[
            'flex items-start justify-between gap-3 border-b border-stone-800',
            standalone
              ? 'sticky top-0 z-10 bg-stone-950/95 px-4 py-4 backdrop-blur sm:px-8'
              : 'px-4 py-3 sm:px-5',
          ].join(' ')}
        >
          <div className="min-w-0">
            <p className={['font-bold text-amber-300', standalone ? 'text-lg sm:text-xl' : 'text-sm sm:text-base'].join(' ')}>Step 4 · 애드립 공식</p>
            <p className="mt-0.5 text-[11px] text-stone-500 sm:text-xs">
              마스터 {state.planMastered.length}/{PLAN.length}개
            </p>
          </div>
          <div className="flex items-center gap-2">
            {timerText && (
              <span
                className={[
                  'rounded-lg border px-2 py-1 font-mono text-xs tabular-nums',
                  timerRunning
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                    : 'border-stone-700 text-stone-400',
                ].join(' ')}
              >
                {timerText}
              </span>
            )}
            {!standalone && (
              <button
                type="button"
                onClick={onClose}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-stone-600 text-stone-300 hover:bg-stone-800"
                aria-label="Close"
              >
                <X size={18} />
              </button>
            )}
          </div>
        </div>

        <div
          className={
            standalone
              ? 'flex flex-col gap-4 px-4 py-5 sm:px-8'
              : 'flex flex-col gap-4 overflow-y-auto px-4 py-4 sm:px-5'
          }
        >
          {/* 연습 블록 */}
          <section className="rounded-2xl border border-stone-700/70 bg-stone-900/60 px-4 py-3" aria-label="연습 블록">
            <p className="text-xs font-bold text-stone-200">연습 블록 {PLAN.length}개</p>
            <div className="mt-2 grid grid-cols-10 gap-1">
              {PLAN.map((d, i) => {
                // 장이 바뀌는 첫 블록에는 장 이름표를 붙인다
                const startsChapter = d.chapterId !== PLAN[i - 1]?.chapterId
                const chapterNo = getChapter(d.chapterId).no
                const chapterLabel = chapterNo === 'm' ? '마이너' : `${Number(chapterNo)}장`
                const mastered = state.planMastered.includes(d.id)
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => choosePlan(d)}
                    title={`블록 ${d.no} · ${getChapter(d.chapterId).title} · ${d.title}`}
                    aria-label={`블록 ${d.no}${startsChapter ? ` ${chapterLabel} 시작` : ''}${mastered ? ' 마스터함' : ''}`}
                    aria-pressed={d.id === plan.id}
                    className={[
                      'relative flex h-10 flex-col items-center justify-center rounded-lg border text-xs font-bold leading-tight tabular-nums',
                      mastered
                        ? 'border-emerald-500/40 bg-emerald-500/20 text-emerald-300'
                        : startsChapter
                          ? 'border-sky-500/60 bg-sky-500/10 text-stone-200'
                          : 'border-stone-700 bg-stone-900 text-stone-400',
                      d.id === plan.id ? 'ring-2 ring-amber-500' : '',
                    ].join(' ')}
                  >
                    {startsChapter && <span className="whitespace-nowrap text-[8px] tracking-tighter text-sky-300 sm:text-[10px]">{chapterLabel}</span>}
                    {d.no}
                    {mastered && (
                      <span className="absolute -bottom-1 -right-1 rounded-full bg-emerald-500 p-0.5 text-stone-950">
                        <Check size={8} strokeWidth={4} />
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
            <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold text-stone-100">
                  <span className="text-amber-300">블록 {plan.no}</span> · {plan.title}
                </p>
                <p className="mt-0.5 text-xs text-stone-400">
                  {planChapter.no === 'm' ? '' : `${Number(planChapter.no)}장 `}
                  {planChapter.title} · 책 p.{plan.page}
                  {plan.pageEnd ? `–${plan.pageEnd}` : ''}
                </p>
                <p className="mt-0.5 text-xs text-stone-400">
                  {GROUPS[plan.group].label}
                  {GROUPS[plan.group].keyed ? `-${plan.key}` : ''} 트랙에 맞춰 연주
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {hasTracks && (
                    <button
                      type="button"
                      onClick={playPlanTrack}
                      className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-stone-600 px-2.5 text-xs font-bold text-stone-300 hover:bg-stone-800"
                    >
                      {onPlanTrack && playing ? <Pause size={14} /> : <Play size={14} />}
                      {onPlanTrack && playing ? '일시정지' : '이 블록 재생'}
                    </button>
                  )}
                  {renderMaterials(planChapter, plan.page, pageDemoLinks(pdfLinks, plan.page), false)}
                </div>
              </div>
              <button
                type="button"
                onClick={togglePlanMastered}
                aria-pressed={planMastered}
                className={[
                  'inline-flex min-h-10 shrink-0 items-center gap-1 rounded-xl border px-3 text-xs font-bold',
                  planMastered
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                    : 'border-stone-600 text-stone-300 hover:bg-stone-800',
                ].join(' ')}
              >
                <Check size={14} strokeWidth={2.5} />
                {planMastered ? '마스터함' : '마스터 표시'}
              </button>
            </div>
          </section>

          {/* 트랙 그룹: 고를 것이 하나뿐이면 숨긴다 */}
          {groupChoices.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {groupChoices.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => update({ group: g, genreIdx: 0 })}
                  className={[
                    'rounded-xl border px-3 py-2 text-xs font-bold',
                    g === group
                      ? 'border-sky-500/60 bg-sky-500/15 text-sky-300'
                      : 'border-stone-700 bg-stone-900 text-stone-400',
                  ].join(' ')}
                >
                  {GROUPS[g].label}
                </button>
              ))}
            </div>
          )}

          {groupInfo.keyed && (
            <div>
              <div className="grid grid-cols-5 gap-1.5">
                {KEYS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => update({ key: k, genreIdx: 0 })}
                    className={[
                      'h-11 rounded-xl border text-base font-bold',
                      k === state.key
                        ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                        : 'border-stone-700 bg-stone-900 text-stone-300',
                    ].join(' ')}
                  >
                    {k}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-center text-xs text-stone-400">
                {groupInfo.label}-{state.key} · {PROGRESSIONS[group]?.[state.key]} · {groupInfo.desc}
              </p>
            </div>
          )}
          {!groupInfo.keyed && (
            <p className="text-center text-xs text-stone-400">{groupInfo.desc}</p>
          )}

          {/* 플레이어 */}
          <div className="rounded-xl border border-stone-700/70 bg-stone-900/60 px-3 py-2">
            {source.status === 'loading' ? (
              <p className="text-center text-sm text-stone-400">음원 목록 읽는 중…</p>
            ) : source.status === 'reconnect' ? (
              <div className="text-center">
                <p className="text-sm text-stone-300">
                  &lsquo;{source.name}&rsquo; 폴더를 다시 열려면 허락이 필요합니다.
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-stone-500">
                  브라우저를 다시 켜면 한 번 더 묻습니다. 크롬이 물을 때 &lsquo;방문할 때마다 허용&rsquo;을 고르면 다음부터는 묻지 않습니다.
                </p>
                <button
                  type="button"
                  onClick={reconnect}
                  className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-amber-500 px-4 text-sm font-bold text-stone-950 hover:brightness-110"
                >
                  <FolderOpen size={16} />
                  음원 폴더 다시 연결
                </button>
              </div>
            ) : !hasTracks ? (
              <div className="text-center">
                <p className="text-sm text-stone-300">
                  {source.status === 'error'
                    ? `읽기 실패: ${source.error}`
                    : source.status === 'ready'
                      ? '이 폴더에서 음원(mp3 또는 zip)을 찾지 못했습니다.'
                      : '아직 음원 위치를 정하지 않았습니다.'}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-stone-500">
                  백킹트랙 zip과 교재 PDF가 있는 {canPickFolder ? '폴더를' : '곳에서 파일을'} 선택하세요.
                </p>
                <button
                  type="button"
                  onClick={selectSource}
                  className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-amber-500 px-4 text-sm font-bold text-stone-950 hover:brightness-110"
                >
                  <FolderOpen size={16} />
                  {canPickFolder ? '음원 폴더 선택' : '음원 파일 선택'}
                </button>
              </div>
            ) : groupTracks.length === 0 ? (
              <p className="text-center text-sm text-stone-400">
                이 조합의 트랙을 찾지 못했습니다.
                <br />
                <span className="text-xs text-stone-500">다른 키나 &lsquo;기타 트랙&rsquo;을 확인해 보세요.</span>
              </p>
            ) : (
              <>
                {/* 한 줄 요약: 곡 이름 · 장르 · 순서 */}
                <p className="truncate text-xs text-stone-400">
                  <span className="font-semibold text-stone-100">{displayName(selected.path)}</span>
                  {' · '}
                  {selected.genre || `트랙 ${trackIdx + 1}`} · {trackIdx + 1}/{groupTracks.length}
                </p>

                {/* 재생 버튼 + 진행 막대 + 반복·속도를 한 줄에 */}
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1.5">
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => stepTrack(-1)}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-stone-700 text-stone-300 hover:bg-stone-800"
                      aria-label="이전 트랙"
                    >
                      <SkipBack size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={togglePlay}
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-500 text-stone-950 hover:brightness-110"
                      aria-label={playing ? '일시정지' : '재생'}
                    >
                      {playing ? <Pause size={15} /> : <Play size={15} className="ml-0.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => stepTrack(1)}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-stone-700 text-stone-300 hover:bg-stone-800"
                      aria-label="다음 트랙"
                    >
                      <SkipForward size={13} />
                    </button>
                  </div>

                  <div className="flex min-w-[10rem] flex-1 items-center gap-1.5 text-[10px] tabular-nums text-stone-500">
                    <span>{formatClock(selected.path === currentPath ? time.cur : 0)}</span>
                    <input
                      type="range"
                      min={0}
                      max={time.dur || 0}
                      step={0.1}
                      value={selected.path === currentPath ? time.cur : 0}
                      onChange={(e) => {
                        const audio = audioRef.current
                        if (audio && selected.path === currentPath) audio.currentTime = Number(e.target.value)
                      }}
                      className="h-1 min-w-0 flex-1 accent-amber-500"
                      aria-label="재생 위치"
                    />
                    <span>{formatClock(selected.path === currentPath ? time.dur : 0)}</span>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => update({ loop: !state.loop })}
                      className={[
                        'inline-flex h-7 shrink-0 items-center gap-1 rounded-md border px-1.5 text-[11px] font-bold',
                        state.loop
                          ? 'border-sky-500/60 bg-sky-500/15 text-sky-300'
                          : 'border-stone-700 text-stone-400',
                      ].join(' ')}
                    >
                      <Repeat size={12} />
                      반복
                    </button>
                    {/* 재생 속도: −/+ 버튼과 직접 입력 (음높이 유지) */}
                    <button
                      type="button"
                      onClick={() => update({ speed: clampSpeed(state.speed - SPEED_STEP) })}
                      className="ml-1 flex h-7 w-6 shrink-0 items-center justify-center rounded-md border border-stone-700 text-xs text-stone-300 hover:bg-stone-800"
                      aria-label="느리게"
                    >
                      −
                    </button>
                    <SpeedInput value={state.speed} onChange={(v) => update({ speed: v })} />
                    <button
                      type="button"
                      onClick={() => update({ speed: clampSpeed(state.speed + SPEED_STEP) })}
                      className="flex h-7 w-6 shrink-0 items-center justify-center rounded-md border border-stone-700 text-xs text-stone-300 hover:bg-stone-800"
                      aria-label="빠르게"
                    >
                      +
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* 챕터 직접 고르기: 연습 블록에 없는 1·2장도 여기서 연다 */}
          <details className="rounded-xl border border-stone-700/70 bg-stone-900/60 px-3 py-2">
            <summary className="cursor-pointer text-xs font-semibold text-stone-400">
              챕터 직접 고르기 · 지금 {chapter.no === 'm' ? '마이너' : `${Number(chapter.no)}장`}
            </summary>
            <div className="mt-2 grid grid-cols-7 gap-1.5">
              {CHAPTERS.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => chooseChapter(ch.id)}
                  aria-label={ch.title}
                  aria-pressed={ch.id === chapter.id}
                  className={[
                    'flex h-10 items-center justify-center rounded-xl border text-sm font-bold tabular-nums',
                    ch.id === chapter.id
                      ? 'border-amber-500 bg-amber-500 text-stone-950'
                      : 'border-stone-700 bg-stone-900 text-stone-300',
                  ].join(' ')}
                >
                  {ch.no === 'm' ? 'm' : Number(ch.no)}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-stone-400">
              {chapter.title} · {chapter.sub}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {renderMaterials(chapter, chapter.lickPage, chapterDemoLinks(pdfLinks, chapter.id), true)}
            </div>
          </details>

          {/* 음원 위치: 연결된 뒤에만 '바꾸기'를 보여 준다 (연결 전 버튼은 재생기 자리에 하나) */}
          {hasTracks && source.status === 'ready' && (
            <button
              type="button"
              onClick={selectSource}
              className="inline-flex h-7 items-center justify-center gap-1 self-start rounded-md border border-stone-700 bg-stone-800/70 px-2 text-[11px] font-semibold text-stone-300 hover:bg-stone-700"
            >
              <FolderOpen size={12} />
              {source.name} · {rawTracks.length}곡 · 바꾸기
            </button>
          )}
          <input
            ref={fileRef}
            type="file"
            multiple
            accept=".mp3,.zip,.pdf,audio/mpeg,application/zip,application/pdf"
            className="hidden"
            onChange={handlePickFiles}
          />
          <p className="text-[10px] leading-relaxed text-stone-500">
            {canPickFolder
              ? '음원과 교재 PDF는 복사하지 않고 고른 폴더에서 바로 읽습니다. zip도 압축을 풀 필요 없습니다. 폴더 위치는 이 PC 브라우저가 기억합니다.'
              : '이 브라우저는 폴더 기억을 지원하지 않아 접속할 때마다 파일을 골라야 합니다. PC 크롬이나 엣지를 쓰면 한 번만 고르면 됩니다.'}
          </p>
        </div>
      </div>
    </div>
  )
}
