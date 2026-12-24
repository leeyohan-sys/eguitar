import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

/** 글꼴·이미지 해독용 부속 파일 위치 (vite.config.js 의 pdfjsAssets 가 내보냄) */
const ASSETS = new URL(`${import.meta.env.BASE_URL}pdfjs/`, window.location.href).href
const GAP = 8
const ZOOM_KEY = 'eguitar-book-view'
/** 한 쪽 보기 크기. 1 = 창 너비에 꽉 참 */
const ZOOM_STEPS = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.25, 1.5, 2, 2.5, 3]
/** 한 쪽이 위아래로 다 보이는 크기 / 두 쪽이 나란히 다 보이는 크기 */
const WHOLE = 'whole'
const TWO = 'two'

function loadZoom() {
  const saved = localStorage.getItem(ZOOM_KEY)
  if (saved === WHOLE || saved === TWO) return saved
  const n = Number(saved)
  return ZOOM_STEPS.includes(n) ? n : 1
}

/** 두 쪽씩 묶기. left 쪽이 왼쪽에 오도록 짝을 맞춘다 (98 이면 98·99, 100·101 …) */
function toRows(count, twoUp, left) {
  const rows = []
  for (let p = 1; p <= count; ) {
    const row = twoUp && p % 2 === left % 2 && p < count ? [p, p + 1] : [p]
    rows.push(row)
    p += row.length
  }
  return rows
}

/** PDF 한 쪽. 화면 근처에 왔을 때만 그리고, 멀어지면 지워 메모리를 아낀다 */
function BookPage({ doc, number, width, ratio, rootRef }) {
  const boxRef = useRef(null)
  const canvasHostRef = useRef(null)
  const [near, setNear] = useState(false)
  const [links, setLinks] = useState([])

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), {
      root: rootRef.current,
      rootMargin: '100% 0px',
    })
    observer.observe(boxRef.current)
    return () => observer.disconnect()
  }, [rootRef])

  useEffect(() => {
    if (near) return
    canvasHostRef.current?.replaceChildren()
  }, [near])

  useEffect(() => {
    if (!near) return undefined
    let cancelled = false
    let task = null
    // 확대/축소를 연달아 할 때 중간 크기는 그리지 않도록 잠깐 기다림
    const timer = setTimeout(async () => {
      try {
        const page = await doc.getPage(number)
        if (cancelled) return
        const base = page.getViewport({ scale: 1 })
        const viewport = page.getViewport({ scale: (width / base.width) * (window.devicePixelRatio || 1) })
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(viewport.width)
        canvas.height = Math.round(viewport.height)
        canvas.className = 'block h-full w-full'
        task = page.render({ canvas, viewport })
        await task.promise
        if (cancelled) return
        canvasHostRef.current?.replaceChildren(canvas)
        // QR 위에 걸린 시연 영상 링크를 누를 수 있게 유지
        const annotations = await page.getAnnotations()
        if (cancelled) return
        setLinks(
          annotations
            .filter((a) => a.subtype === 'Link' && /^https?:/i.test(a.url || ''))
            .map((a) => {
              const [x1, y1] = base.convertToViewportPoint(a.rect[0], a.rect[1])
              const [x2, y2] = base.convertToViewportPoint(a.rect[2], a.rect[3])
              return {
                id: a.id,
                url: a.url,
                style: {
                  left: `${(Math.min(x1, x2) / base.width) * 100}%`,
                  top: `${(Math.min(y1, y2) / base.height) * 100}%`,
                  width: `${(Math.abs(x2 - x1) / base.width) * 100}%`,
                  height: `${(Math.abs(y2 - y1) / base.height) * 100}%`,
                },
              }
            }),
        )
      } catch (e) {
        if (!cancelled) console.error(`${number}쪽을 그리지 못했습니다.`, e)
      }
    }, 80)
    return () => {
      cancelled = true
      clearTimeout(timer)
      task?.cancel()
    }
  }, [doc, number, width, near])

  return (
    <div ref={boxRef} data-page={number} className="relative shrink-0 bg-white" style={{ width, height: width * ratio }}>
      <div ref={canvasHostRef} className="h-full w-full" />
      {links.map((l) => (
        <a key={l.id} href={l.url} target="_blank" rel="noreferrer" title={l.url} className="absolute" style={l.style} />
      ))}
    </div>
  )
}

/**
 * 교재 PDF 창 (?book=1). 한 쪽이 다 보일 때까지 줄어들고, 더 줄이면 두 쪽씩 나란히 보여 준다.
 * 주소 값: src(PDF blob 주소), title, page(처음 볼 PDF 쪽), pages(이동 버튼 [{label, page}])
 */
export default function BookWindow() {
  const { src, title, startPage, buttons } = useMemo(() => {
    const params = new URLSearchParams(window.location.search)
    let list = []
    try {
      list = JSON.parse(params.get('pages') || '[]')
    } catch {
      // 잘못된 값이면 버튼 없이 표시
    }
    const url = params.get('src') || ''
    return {
      // 이 앱이 만든 blob 주소만 연다
      src: url.startsWith(`blob:${window.location.origin}/`) ? url : '',
      title: params.get('title') || '기타 애드립의 공식',
      startPage: Number(params.get('page')) || 1,
      buttons: Array.isArray(list) ? list : [],
    }
  }, [])
  const rootRef = useRef(null)
  const [doc, setDoc] = useState(null)
  const [ratios, setRatios] = useState([])
  const [failed, setFailed] = useState(!src)
  const [zoom, setZoom] = useState(loadZoom)
  const [box, setBox] = useState({ width: 0, height: 0 })
  const [active, setActive] = useState(startPage)
  /** 두 쪽 보기에서 왼쪽에 둘 쪽 */
  const [leftPage, setLeftPage] = useState(startPage)
  /** 크기가 바뀌어도 보던 곳을 유지하기 위한 기준 (쪽, 그 쪽 안에서의 비율) */
  const anchorRef = useRef({ page: startPage, offset: 0 })

  useEffect(() => {
    document.title = title
    if (!src) return undefined
    let cancelled = false
    const task = pdfjs.getDocument({
      url: src,
      cMapUrl: `${ASSETS}cmaps/`,
      standardFontDataUrl: `${ASSETS}standard_fonts/`,
      wasmUrl: `${ASSETS}wasm/`,
      iccUrl: `${ASSETS}iccs/`,
    })
    task.promise
      .then(async (pdf) => {
        const sizes = await Promise.all(
          Array.from({ length: pdf.numPages }, async (_, i) => {
            const v = (await pdf.getPage(i + 1)).getViewport({ scale: 1 })
            return v.height / v.width
          }),
        )
        if (cancelled) return
        setRatios(sizes)
        setDoc(pdf)
      })
      .catch((e) => {
        if (cancelled) return
        console.error(e)
        setFailed(true)
      })
    return () => {
      cancelled = true
      void task.destroy()
    }
  }, [src, title])

  useLayoutEffect(() => {
    const root = rootRef.current
    const measure = () => setBox({ width: root.clientWidth, height: root.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    return () => observer.disconnect()
  }, [])

  const maxRatio = ratios.length ? Math.max(...ratios) : 1
  const wholeWidth = Math.min(box.width, Math.floor(box.height / maxRatio))
  // 작은 것부터: 두 쪽 → 한 쪽 전체 → 그보다 큰 크기들
  const levels = useMemo(
    () => [TWO, WHOLE, ...ZOOM_STEPS.filter((z) => z > 1 || z * box.width > wholeWidth * 1.03)],
    [box.width, wholeWidth],
  )
  // 창이 바뀌어 한 쪽 전체보다 작아진 크기는 한 쪽 전체로 본다
  const level = levels.includes(zoom) ? zoom : WHOLE
  const twoUp = level === TWO
  const fitsHeight = twoUp || level === WHOLE
  const pageWidth = Math.max(
    50,
    twoUp ? Math.min(wholeWidth, Math.floor((box.width - GAP) / 2)) : level === WHOLE ? wholeWidth : Math.floor(level * box.width),
  )
  const rows = useMemo(() => toRows(ratios.length, twoUp, leftPage), [ratios, twoUp, leftPage])

  const scrollToAnchor = useCallback(() => {
    const root = rootRef.current
    const { page, offset } = anchorRef.current
    const el = root.querySelector(`[data-page="${page}"]`)
    if (!el) return
    root.scrollTop += el.getBoundingClientRect().top - root.getBoundingClientRect().top + offset * el.offsetHeight
    root.scrollLeft = (root.scrollWidth - root.clientWidth) / 2
  }, [])

  // 크기·배치가 바뀌면 보던 쪽으로 다시 맞춤
  useLayoutEffect(() => {
    if (!doc) return
    if (fitsHeight) {
      // 쪽 전체가 보이도록 쪽 맨 위에 맞춤 (절반 넘게 내려가 있었으면 다음 쪽)
      const { page, offset } = anchorRef.current
      anchorRef.current = { page: offset > 0.5 ? Math.min(doc.numPages, page + 1) : page, offset: 0 }
    }
    scrollToAnchor()
    rootRef.current.focus({ preventScroll: true })
  }, [doc, pageWidth, rows, fitsHeight, scrollToAnchor])

  /** 지금 화면 맨 위에 걸친 쪽을 기억. 두 쪽 보기에서는 보던 쪽이 그 줄에 있으면 그대로 둔다 */
  const rememberPlace = () => {
    const root = rootRef.current
    const top = root.getBoundingClientRect().top
    const visible = [...root.querySelectorAll('[data-page]')].filter((el) => el.getBoundingClientRect().bottom > top + 1)
    if (visible.length === 0) return
    const rowTop = visible[0].offsetTop
    const el = visible.find((v) => v.offsetTop === rowTop && Number(v.dataset.page) === anchorRef.current.page) || visible[0]
    anchorRef.current = {
      page: Number(el.dataset.page),
      offset: (top - el.getBoundingClientRect().top) / el.offsetHeight,
    }
  }

  const goTo = useCallback(
    (page) => {
      setActive(page)
      setLeftPage(page)
      anchorRef.current = { page, offset: 0 }
      scrollToAnchor()
      rootRef.current.focus({ preventScroll: true })
    },
    [scrollToAnchor],
  )

  /** 두 쪽 보기에서 쪽을 마우스로 끌어 자리 옮기기: 끈 쪽이 놓은 쪽 자리에 오고, 옆은 이어지는 쪽으로 채운다 */
  const startDrag = (e) => {
    if (!twoUp || e.button !== 0 || e.pointerType === 'touch') return
    const el = e.target.closest('[data-page]')
    if (!el) return
    const page = Number(el.dataset.page)
    const isRight = rows.some((row) => row[1] === page)
    const startX = e.clientX
    let dx = 0
    let dragging = false
    const onMove = (ev) => {
      dx = ev.clientX - startX
      if (!dragging && Math.abs(dx) < 6) return
      dragging = true
      el.style.transform = `translateX(${dx}px)`
      el.style.zIndex = '10'
      el.style.opacity = '0.85'
    }
    const finish = (ev) => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', finish)
      window.removeEventListener('blur', finish)
      el.style.transform = ''
      el.style.zIndex = ''
      el.style.opacity = ''
      if (!dragging) return
      // 끌고 난 뒤 QR 링크가 눌리지 않게 막음
      const stopClick = (ce) => {
        ce.preventDefault()
        ce.stopPropagation()
      }
      window.addEventListener('click', stopClick, { capture: true, once: true })
      setTimeout(() => window.removeEventListener('click', stopClick, { capture: true }), 0)
      if (ev.type !== 'pointerup' || Math.abs(dx) < el.offsetWidth * 0.2) return
      if (isRight && dx < 0) goTo(page)
      else if (!isRight && dx > 0 && page > 1) goTo(page - 1)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', finish)
    window.addEventListener('blur', finish)
  }

  // 브라우저 확대 대신 책 크기를 바꾼다 (Ctrl+휠, Ctrl +/-/0). 쪽 전체 보기에서는 ←/→ 로 한 쪽씩 이동
  useEffect(() => {
    const change = (next) => {
      localStorage.setItem(ZOOM_KEY, String(next))
      setZoom(next)
    }
    const step = (dir) => change(levels[Math.min(levels.length - 1, Math.max(0, levels.indexOf(level) + dir))])
    let wheel = 0
    const onWheel = (e) => {
      if (!e.ctrlKey) return
      e.preventDefault()
      // 터치패드는 잘게 나눠 오므로 모아서 한 단계로 친다
      wheel += e.deltaMode === 0 ? e.deltaY : e.deltaY * 40
      if (Math.abs(wheel) < 60) return
      step(wheel > 0 ? -1 : 1)
      wheel = 0
    }
    const onKey = (e) => {
      if (e.key === 'Escape') window.close()
      const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
      if (move && fitsHeight && !e.ctrlKey && !e.altKey && !e.shiftKey) {
        const row = rows.find((pages) => pages.includes(anchorRef.current.page))
        if (row) goTo(Math.min(ratios.length, Math.max(1, row[0] + move)))
        e.preventDefault()
      }
      if (!e.ctrlKey) return
      if (e.key === '-') step(-1)
      else if (e.key === '+' || e.key === '=') step(1)
      else if (e.key === '0') change(1)
      else return
      e.preventDefault()
    }
    window.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('wheel', onWheel)
      window.removeEventListener('keydown', onKey)
    }
  }, [level, levels, fitsHeight, rows, ratios.length, goTo])

  return (
    <div className="flex h-dvh flex-col bg-stone-900">
      {/* 이동할 쪽이 하나뿐이면 버튼 줄도 넣지 않음 */}
      {buttons.length > 1 && (
        <div className="flex shrink-0 justify-end gap-1 px-2 py-0.5">
          {buttons.map((b) => (
            <button
              key={b.page}
              type="button"
              onClick={() => goTo(b.page)}
              className={`h-[22px] rounded-md border px-2.5 text-xs font-semibold hover:border-amber-500 hover:text-amber-400 ${
                active === b.page ? 'border-amber-500 bg-amber-500/15 text-amber-400' : 'border-stone-600 bg-stone-800 text-stone-50'
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>
      )}
      <div
        ref={rootRef}
        tabIndex={-1}
        onScroll={rememberPlace}
        onPointerDown={startDrag}
        onDragStart={(e) => e.preventDefault()}
        className={`relative min-h-0 flex-1 overflow-auto outline-none ${twoUp ? 'cursor-grab select-none active:cursor-grabbing' : ''}`}
        style={{ scrollbarGutter: 'stable', overflowAnchor: 'none' }}
      >
        {!doc && (
          <p className="p-8 text-center text-stone-300">
            {failed ? '교재를 열지 못했습니다. 이 창을 닫고 Step 4 창에서 책 버튼을 다시 눌러 주세요.' : '교재를 여는 중…'}
          </p>
        )}
        {doc && box.width > 0 && (
          <div className="mx-auto flex w-max min-w-full flex-col items-center" style={{ gap: GAP }}>
            {rows.map((row) => (
              <div key={row[0]} className="flex items-start" style={{ gap: GAP }}>
                {row.map((n) => (
                  <BookPage key={n} doc={doc} number={n} width={pageWidth} ratio={ratios[n - 1]} rootRef={rootRef} />
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
