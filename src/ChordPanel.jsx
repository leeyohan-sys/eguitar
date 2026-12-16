import { useCallback, useEffect, useRef, useState } from 'react'
import { Ear, Square, Volume2, VolumeX } from 'lucide-react'
import { createChordTracker } from './chordDetect.js'

const FFT_SIZE = 16384
const FRAME_MS = 100
const HISTORY_MAX = 8

/**
 * 지금 나오는 코드 패널: YouTube 탭 소리를 공유받아 코드를 추정해 크게 보여준다.
 * 3번 창과 "코드 보기" 메뉴 창이 함께 쓴다.
 */
export default function ChordPanel() {
  const [quiet, setQuiet] = useState(false)
  const [listening, setListening] = useState(false)
  const [chord, setChord] = useState('')
  const [history, setHistory] = useState([])
  /** 곡의 조(키) 추정 결과 */
  const [songKey, setSongKey] = useState(null)
  const [level, setLevel] = useState(0)
  const [message, setMessage] = useState('')
  const [quietSupported, setQuietSupported] = useState(true)

  const streamRef = useRef(null)
  const ctxRef = useRef(null)
  const timerRef = useRef(null)

  useEffect(() => {
    const supported = navigator.mediaDevices?.getSupportedConstraints?.() || {}
    setQuietSupported(Boolean(supported.suppressLocalAudioPlayback))
  }, [])

  const stopListening = useCallback(() => {
    clearInterval(timerRef.current)
    timerRef.current = null
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    ctxRef.current?.close().catch(() => {})
    ctxRef.current = null
    setListening(false)
    setLevel(0)
  }, [])

  useEffect(() => stopListening, [stopListening])

  const startListening = async () => {
    setMessage('')
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setMessage('이 브라우저는 탭 소리 공유를 지원하지 않습니다. PC 크롬이나 엣지를 써 주세요.')
      return
    }
    let stream
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: {
          // 공유하는 동안 그 탭 소리를 스피커로 내보내지 않음 (사무실용)
          suppressLocalAudioPlayback: quiet,
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
        preferCurrentTab: false,
        selfBrowserSurface: 'exclude',
        surfaceSwitching: 'include',
        systemAudio: 'exclude',
      })
    } catch (err) {
      if (err?.name !== 'NotAllowedError' && err?.name !== 'AbortError') {
        setMessage(`공유를 시작하지 못했습니다: ${err?.message || err}`)
      }
      return
    }

    const audioTrack = stream.getAudioTracks()[0]
    if (!audioTrack) {
      stream.getTracks().forEach((t) => t.stop())
      setMessage("소리가 공유되지 않았습니다. 공유 창의 탭 목록에서 YouTube 탭을 고르고 아래 '탭 오디오도 공유'를 켠 채로 공유해 주세요.")
      return
    }

    const ctx = new AudioContext()
    const source = ctx.createMediaStreamSource(new MediaStream([audioTrack]))
    const analyser = ctx.createAnalyser()
    analyser.fftSize = FFT_SIZE
    analyser.smoothingTimeConstant = 0
    // 분석만 하고 스피커(destination)에는 연결하지 않음 → 이 창에서도 소리가 나지 않음
    source.connect(analyser)

    const tracker = createChordTracker()
    const spectrum = new Float32Array(analyser.frequencyBinCount)
    let frame = 0
    timerRef.current = setInterval(() => {
      analyser.getFloatFrequencyData(spectrum)
      const r = tracker.push(spectrum, ctx.sampleRate, FFT_SIZE)
      setLevel(r.level)
      // 조는 1초마다 다시 계산
      frame += 1
      if (frame % 10 === 0) setSongKey(tracker.key())
      if (r.changed) {
        setChord(r.chord)
        if (r.chord) {
          setHistory((prev) => (prev[0] === r.chord ? prev : [r.chord, ...prev].slice(0, HISTORY_MAX)))
        }
      }
    }, FRAME_MS)

    // 사용자가 브라우저의 "공유 중지"를 누르면 같이 멈춤
    stream.getTracks().forEach((t) => t.addEventListener('ended', stopListening))
    streamRef.current = stream
    ctxRef.current = ctx
    setChord('')
    setHistory([])
    setSongKey(null)
    setListening(true)
  }

  // 듣는 중에 "소리 안 내기"를 바꾸면 바로 적용
  const toggleQuiet = async () => {
    const next = !quiet
    setQuiet(next)
    const track = streamRef.current?.getAudioTracks()[0]
    if (track) {
      try {
        await track.applyConstraints({ suppressLocalAudioPlayback: next })
      } catch {
        setMessage('지금은 바꿀 수 없습니다. 코드 보기를 멈췄다가 다시 시작해 주세요.')
      }
    }
  }

  return (
    <section className="rounded-2xl border border-stone-700/70 bg-stone-900/60 px-4 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-stone-200">지금 나오는 코드</h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleQuiet}
            disabled={!quietSupported}
            className={[
              'inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-bold disabled:opacity-40',
              quiet
                ? 'border-sky-500/60 bg-sky-500/15 text-sky-300'
                : 'border-stone-600 text-stone-400',
            ].join(' ')}
            title="공유하는 동안 YouTube 탭 소리를 스피커로 내지 않음"
          >
            {quiet ? <VolumeX size={14} /> : <Volume2 size={14} />}
            {quiet ? '소리 안 냄' : '소리 냄'}
          </button>
          {listening ? (
            <button
              type="button"
              onClick={stopListening}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-stone-600 bg-stone-800 px-2.5 text-xs font-bold text-stone-200 hover:bg-stone-700"
            >
              <Square size={12} />
              멈추기
            </button>
          ) : (
            <button
              type="button"
              onClick={startListening}
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-amber-500 px-2.5 text-xs font-bold text-stone-950 hover:brightness-110"
            >
              <Ear size={14} />
              코드 보기 시작
            </button>
          )}
        </div>
      </div>

      {listening ? (
        <>
          <div className="mt-4 text-center">
            <p className="mb-1 text-sm text-stone-400">
              이 곡의 키:{' '}
              {songKey ? (
                <>
                  <b className="text-lg text-sky-300">
                    {songKey.name} {songKey.mode === 'major' ? '장조' : '단조'}
                  </b>
                  {songKey.close && (
                    <span className="ml-1 text-xs text-stone-500">
                      ({songKey.relative} {songKey.relativeMode === 'major' ? '장조' : '단조'}일 수도)
                    </span>
                  )}
                </>
              ) : (
                <span className="text-xs text-stone-500">듣는 중… (10초쯤 지나면 나옵니다)</span>
              )}
            </p>
            <p className="font-mono text-6xl font-bold tracking-tight text-amber-300 sm:text-7xl">
              {chord || '…'}
            </p>
            <div className="mx-auto mt-3 h-1 w-40 overflow-hidden rounded-full bg-stone-800" aria-hidden>
              <div className="h-full bg-emerald-500 transition-[width]" style={{ width: `${Math.round(level * 100)}%` }} />
            </div>
            {level < 0.02 && (
              <p className="mt-2 text-[11px] text-stone-500">
                소리가 들어오지 않습니다. YouTube 가 재생 중인지, 플레이어 음량이 0이 아닌지 확인해 주세요.
              </p>
            )}
          </div>
          {history.length > 0 && (
            <div className="mt-4 flex flex-wrap justify-center gap-1.5">
              {history.map((c, i) => (
                <span
                  key={`${c}-${i}`}
                  className={[
                    'rounded-md border px-2 py-0.5 font-mono text-sm',
                    i === 0 ? 'border-amber-500/50 text-amber-300' : 'border-stone-700 text-stone-400',
                  ].join(' ')}
                >
                  {c}
                </span>
              ))}
            </div>
          )}
        </>
      ) : (
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-xs leading-relaxed text-stone-400">
          <li>위에서 YouTube 창을 엽니다.</li>
          <li>
            &lsquo;코드 보기 시작&rsquo; → 공유 창에서 <b className="text-stone-200">탭</b>(Edge 탭 / Chrome 탭) 목록에서 YouTube 탭을 고르고{' '}
            <b className="text-stone-200">탭 오디오도 공유</b>를 켠 채 공유를 누릅니다.
          </li>
          <li>
            기본은 소리가 그대로 납니다(이어폰 사용). 스피커·이어폰 모두로 소리를 내지 않으려면 &lsquo;소리 냄&rsquo; 버튼을 눌러 &lsquo;소리 안 냄&rsquo;으로 바꾸세요. YouTube 플레이어 음량은 0으로 내리지 마세요(그러면 인식할 소리도 없어집니다).
          </li>
        </ol>
      )}
      {!quietSupported && (
        <p className="mt-2 text-[11px] text-amber-400/80">
          이 브라우저는 &lsquo;소리 안 냄&rsquo;을 지원하지 않습니다. PC 크롬이나 엣지를 쓰거나 이어폰을 써 주세요.
        </p>
      )}
      {message && <p className="mt-2 text-[11px] text-red-300">{message}</p>}
      <p className="mt-3 text-[10px] leading-relaxed text-stone-500">
        소리만 듣고 추정하는 것이라 노래·드럼이 큰 곳이나 빠른 코드 변화에서는 틀리거나 0.5초쯤 늦을 수 있습니다. 장·단조, 7, m7, maj7 코드를 구분합니다. 곡의 키는 지금까지 들은 소리 전체로 추정해서 10초쯤 뒤부터 나오고, 오래 들을수록 정확해집니다.
      </p>
    </section>
  )
}
