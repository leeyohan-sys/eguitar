import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Check, FolderOpen, Pause, Play, Repeat, SkipBack, SkipForward, Trash2, X } from 'lucide-react'
import {
  CHAPTERS,
  GROUPS,
  KEYS,
  PROGRESSIONS,
  classifyTrack,
  clearTracks,
  displayName,
  getChapter,
  getTrackBlob,
  importFiles,
  listTrackPaths,
  loadAdlibState,
  saveAdlibState,
  summarizeAdlib,
} from './adlibStore.js'

const SPEEDS = [0.8, 0.9, 1]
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

function formatClock(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00'
  const s = Math.floor(sec)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/**
 * 4단계 — 《기타 애드립의 공식》 백킹트랙 연습
 * 음원은 이 기기 브라우저에만 저장된다 (저장소에 올리지 않음).
 */
export default function AdlibPractice({ open, onClose, onSummaryChange, timerText, timerRunning }) {
  const [state, setState] = useState(loadAdlibState)
  const [paths, setPaths] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [importing, setImporting] = useState(null)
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

  const refreshPaths = useCallback(async () => {
    const list = await listTrackPaths()
    list.sort((a, b) => a.localeCompare(b, 'ko'))
    setPaths(list)
    setLoaded(true)
  }, [])

  useEffect(() => {
    if (open && !loaded) void refreshPaths()
  }, [open, loaded, refreshPaths])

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
    () => paths.map((path) => ({ path, ...classifyTrack(path) })),
    [paths],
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

  const loadTrack = useCallback(async (path, autoplay) => {
    const audio = audioRef.current
    if (!audio || !path) return
    const blob = await getTrackBlob(path)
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

  // 선택이 바뀌면 트랙 교체 (재생 중이었으면 이어서 재생)
  useEffect(() => {
    if (!selected) return
    if (selected.path === currentPath) return
    const wasPlaying = audioRef.current && !audioRef.current.paused
    void loadTrack(selected.path, wasPlaying)
  }, [selected, currentPath, loadTrack])

  const togglePlay = async () => {
    const audio = audioRef.current
    if (!audio || !selected) return
    if (selected.path !== currentPath) {
      await loadTrack(selected.path, true)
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

  const handleImport = async (event) => {
    const files = event.target.files
    if (!files || files.length === 0) return
    setImporting({ read: 0, total: 0, saved: 0 })
    try {
      const saved = await importFiles(files, setImporting)
      await refreshPaths()
      setImporting(null)
      window.alert(saved > 0 ? `음원 ${saved}개를 이 기기에 저장했습니다.` : '음원 파일을 찾지 못했습니다. mp3 또는 zip 파일을 선택해 주세요.')
    } catch (err) {
      setImporting(null)
      await refreshPaths()
      window.alert(`불러오기 실패: ${err?.message || err}\n저장 공간이 부족하면 MP3 zip(약 700MB)을 사용하세요.`)
    } finally {
      event.target.value = ''
    }
  }

  const handleClear = async () => {
    if (!window.confirm('이 기기에 저장된 백킹트랙을 모두 지울까요?')) return
    audioRef.current?.pause()
    await clearTracks()
    setCurrentPath('')
    await refreshPaths()
  }

  const chooseChapter = (id) => {
    const ch = getChapter(id)
    update({ chapterId: id, group: ch.groups[0], genreIdx: 0 })
  }

  const isDone = state.done.includes(chapter.id)
  const toggleDone = () => {
    update({
      done: isDone ? state.done.filter((d) => d !== chapter.id) : [...state.done, chapter.id],
    })
  }

  if (!open) return null

  const importPct = importing && importing.total > 0 ? Math.round((importing.read / importing.total) * 100) : null

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/80 px-3 py-3 sm:items-center sm:px-6"
      style={{
        paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
      }}
      role="dialog"
      aria-modal="true"
      aria-label="애드립 공식 연습"
    >
      <div className="flex max-h-full w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-stone-600 bg-stone-950 shadow-2xl">
        {/* 헤더 */}
        <div className="flex items-start justify-between gap-3 border-b border-stone-800 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <p className="text-sm font-bold text-amber-300 sm:text-base">Step 4 · 애드립 공식</p>
            <p className="mt-0.5 text-[11px] text-stone-500 sm:text-xs">
              진도 {state.done.length}/{CHAPTERS.length} 완료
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
            <button
              type="button"
              onClick={onClose}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-stone-600 text-stone-300 hover:bg-stone-800"
              aria-label="Close"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-4 overflow-y-auto px-4 py-4 sm:px-5">
          {/* 챕터 선택 */}
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
            {CHAPTERS.map((ch) => {
              const active = ch.id === chapter.id
              const done = state.done.includes(ch.id)
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => chooseChapter(ch.id)}
                  className={[
                    'flex h-10 min-w-10 shrink-0 items-center justify-center rounded-xl border px-2 text-sm font-bold tabular-nums',
                    active
                      ? 'border-amber-500 bg-amber-500 text-stone-950'
                      : done
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                        : 'border-stone-700 bg-stone-900 text-stone-300',
                  ].join(' ')}
                  aria-label={ch.title}
                >
                  {ch.no === 'm' ? 'm' : Number(ch.no)}
                </button>
              )
            })}
          </div>

          <div className="rounded-2xl border border-stone-700/70 bg-stone-900/60 px-4 py-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] text-stone-500">
                  {chapter.no === 'm' ? '마이너' : `CHAPTER ${chapter.no}`} · 책 p.{chapter.page}
                </p>
                <p className="mt-0.5 text-base font-bold text-stone-100">{chapter.title}</p>
                <p className="mt-0.5 text-xs text-stone-400">{chapter.sub}</p>
              </div>
              <button
                type="button"
                onClick={toggleDone}
                className={[
                  'inline-flex shrink-0 items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-bold',
                  isDone
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                    : 'border-stone-600 text-stone-300 hover:bg-stone-800',
                ].join(' ')}
              >
                <Check size={14} strokeWidth={2.5} />
                {isDone ? '완료' : '완료 체크'}
              </button>
            </div>
          </div>

          {/* 트랙 그룹 */}
          <div className="flex flex-wrap gap-1.5">
            {[...chapter.groups, ...(otherCount > 0 ? ['other'] : [])].map((g) => (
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
          <div className="rounded-2xl border border-stone-700/70 bg-stone-900/60 px-4 py-4">
            {paths.length === 0 ? (
              <p className="text-center text-sm leading-relaxed text-stone-400">
                {loaded ? '아직 이 기기에 저장된 백킹트랙이 없습니다.' : '불러오는 중…'}
                <br />
                <span className="text-xs text-stone-500">
                  아래 &lsquo;음원 불러오기&rsquo;에서 백킹트랙 MP3 zip 또는 mp3 파일들을 선택하세요.
                </span>
              </p>
            ) : groupTracks.length === 0 ? (
              <p className="text-center text-sm text-stone-400">
                이 조합의 트랙을 찾지 못했습니다.
                <br />
                <span className="text-xs text-stone-500">다른 키나 &lsquo;기타 트랙&rsquo;을 확인해 보세요.</span>
              </p>
            ) : (
              <>
                <p className="truncate text-center text-sm font-semibold text-stone-100">
                  {displayName(selected.path)}
                </p>
                <p className="mt-0.5 text-center text-[11px] text-stone-500">
                  {selected.genre || `트랙 ${trackIdx + 1}`} · {trackIdx + 1}/{groupTracks.length}
                </p>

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
                  className="mt-3 w-full accent-amber-500"
                  aria-label="재생 위치"
                />
                <div className="flex justify-between text-[11px] tabular-nums text-stone-500">
                  <span>{formatClock(selected.path === currentPath ? time.cur : 0)}</span>
                  <span>{formatClock(selected.path === currentPath ? time.dur : 0)}</span>
                </div>

                <div className="mt-2 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => stepTrack(-1)}
                    className="flex h-11 w-11 items-center justify-center rounded-xl border border-stone-700 text-stone-300 hover:bg-stone-800"
                    aria-label="이전 트랙"
                  >
                    <SkipBack size={18} />
                  </button>
                  <button
                    type="button"
                    onClick={togglePlay}
                    className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-500 text-stone-950 shadow-lg hover:brightness-110"
                    aria-label={playing ? '일시정지' : '재생'}
                  >
                    {playing ? <Pause size={24} /> : <Play size={24} className="ml-0.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => stepTrack(1)}
                    className="flex h-11 w-11 items-center justify-center rounded-xl border border-stone-700 text-stone-300 hover:bg-stone-800"
                    aria-label="다음 트랙"
                  >
                    <SkipForward size={18} />
                  </button>
                </div>

                <div className="mt-3 flex items-center justify-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => update({ loop: !state.loop })}
                    className={[
                      'inline-flex h-9 items-center gap-1 rounded-lg border px-2.5 text-xs font-bold',
                      state.loop
                        ? 'border-sky-500/60 bg-sky-500/15 text-sky-300'
                        : 'border-stone-700 text-stone-400',
                    ].join(' ')}
                  >
                    <Repeat size={14} />
                    반복
                  </button>
                  {SPEEDS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => update({ speed: s })}
                      className={[
                        'h-9 rounded-lg border px-2.5 text-xs font-bold tabular-nums',
                        state.speed === s
                          ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                          : 'border-stone-700 text-stone-400',
                      ].join(' ')}
                    >
                      {s === 1 ? '1.0x' : `${s}x`}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* 음원 관리 */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={Boolean(importing)}
              onClick={() => fileRef.current?.click()}
              className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-stone-600 bg-stone-800 px-3 py-2 text-xs font-bold text-stone-200 hover:bg-stone-700 disabled:opacity-60"
            >
              <FolderOpen size={15} />
              {importing
                ? `저장 중… ${importing.saved}개${importPct != null ? ` (${importPct}%)` : ''}`
                : `음원 불러오기 · ${paths.length}개 저장됨`}
            </button>
            {paths.length > 0 && !importing && (
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex min-h-10 items-center justify-center gap-1 rounded-xl border border-stone-700 px-3 py-2 text-xs text-stone-400 hover:bg-stone-800 hover:text-red-300"
              >
                <Trash2 size={14} />
                지우기
              </button>
            )}
            <input
              ref={fileRef}
              type="file"
              multiple
              accept=".mp3,.zip,.m4a,.wav,audio/*,application/zip"
              className="hidden"
              onChange={handleImport}
            />
          </div>
          <p className="-mt-2 text-[10px] leading-relaxed text-stone-500">
            음원은 이 기기의 브라우저에만 저장되고 인터넷에 올라가지 않습니다. 폰과 PC는 각각 한 번씩 불러와야 합니다.
          </p>
        </div>
      </div>
    </div>
  )
}
