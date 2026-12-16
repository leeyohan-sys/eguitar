import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Bell,
  CalendarDays,
  Check,
  Guitar,
  ImagePlus,
  Pause,
  Play,
  RotateCcw,
  Music2,
  Video,
} from 'lucide-react'
import FretboardQuiz, { FretboardIcon } from './FretboardQuiz.jsx'
import GuitarTuner, { TunerIcon } from './GuitarTuner.jsx'
import TabConvert, { TabConvertIcon } from './TabConvert.jsx'
import PlaylistPdf, { PlaylistPdfIcon } from './PlaylistPdf.jsx'
import { AdlibIcon } from './AdlibPractice.jsx'
import { TIMER_CHANNEL } from './AdlibWindow.jsx'
import { loadAdlibState, summarizeAdlib } from './adlibStore.js'
import {
  loadAllStepImages,
  loadCompletedDates,
  loadPracticeLogs,
  saveCompletedDates,
  savePracticeLog,
  saveStepImage,
} from './practiceStore.js'

/** 3번(Melody Line) 연습에서 고르는 키 */
const MELODY_PRACTICE_KEYS = ['C', 'D', 'E', 'F', 'G', 'A']

/** 이미지 업로드를 지원하는 단계 */
const STEP_IMAGE_CONFIG = {
  0: { windowName: 'eguitar-stroke-image' },
  1: { windowName: 'eguitar-scale-image' },
}
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** YYYY-MM-DD 형식으로 날짜 키 생성 */
function toDateKey(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** 달력 상세 보기에 쓰는 연습 기록 객체 생성 (스톱워치 경과 분) */
function buildPracticeLog(elapsedSec, completedAt = Date.now()) {
  return {
    completedAt,
    totalMinutes: Math.round((Number(elapsedSec) || 0) / 60),
  }
}

/** YYYY-MM-DD 키를 짧은 날짜 문자열(Dec 12)로 변환 */
function formatShortDate(dateKey) {
  if (!dateKey) return ''
  const [y, m, d] = dateKey.split('-').map(Number)
  if (!y || !m || !d) return dateKey
  const date = new Date(y, m - 1, d)
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  })
}

/** 초 → mm:ss 또는 hh:mm:ss */
function formatTime(totalSec) {
  const s = Math.max(0, Math.ceil(totalSec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
  }
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
}

/** 날짜의 일의 자리 + 홀짝일에 따른 코드 쌍 (순서 포함) */
function getMelodyChordPair(dayOfMonth) {
  const digit = dayOfMonth % 10
  if (digit === 0) return []

  let pair
  if ([1, 4, 7].includes(digit)) pair = ['C', 'G']
  else if ([2, 5, 8].includes(digit)) pair = ['D', 'A']
  else pair = ['E', 'F']

  // 홀수일: 첫 번째 코드 먼저 / 짝수일: 두 번째 코드 먼저 (21일→C,G / 24일→G,C)
  if (dayOfMonth % 2 === 0) pair = [pair[1], pair[0]]
  return pair
}

/** 날짜의 일의 자리에 따른 멜로디 연습 안내 */
function getMelodyGuide(dayOfMonth) {
  const pair = getMelodyChordPair(dayOfMonth)
  // 날짜별 코드(F, E 등) 표시는 하지 않음 — 키는 YouTube 연습 창에서 직접 고름
  return pair.length === 0 ? 'Scale Focus Practice' : ''
}

/** 10·20·30일 스케일 집중 연습 유튜브 */
const SCALE_FOCUS_YOUTUBE =
  'https://www.youtube.com/watch?v=EFCvyjXUFM0&list=PL-bWLXECK9oQB8l_cwZ6lQMuTHmXMppXP'

/** 코드별 유튜브 연습 링크 */
const MELODY_YOUTUBE = {
  C: 'https://www.youtube.com/watch?v=-z7Km5RUqOI&list=PLNOQEpM6CkBpETRGUzFauQoIvMaIVTF1J',
  D: 'https://www.youtube.com/watch?v=dQnGFlJSz2E&list=PLNOQEpM6CkBr-yIn-Fh7cJ-q4fG-mOyGV',
  E: 'https://www.youtube.com/watch?v=Vrfk2aJj2Fo&list=PLNOQEpM6CkBqran86XI_vACdV96DFxKRB',
  F: 'https://www.youtube.com/watch?v=vt5mir1oXU4&list=PLNOQEpM6CkBoQhtm1GgIuL8hSNZVsBTsO',
  G: 'https://www.youtube.com/watch?v=OuFk61490aE&list=PLNOQEpM6CkBocaUPCbzjbTYjkEX5bCyX2',
  A: 'https://www.youtube.com/watch?v=kgM3PD0ytsI&list=PLNOQEpM6CkBqtd99EWsPvKcEck1I0JD7J',
}

const POPUP_BLOCKED_MSG =
  'Pop-up blocked.\n\nClick the pop-up blocker icon in the address bar,\nallow pop-ups for this site (localhost), then try again.'

/** 10·20·30일 스케일 집중일 */
function isScaleFocusDay(dayOfMonth) {
  return dayOfMonth % 10 === 0
}

/** 멜로디 연습에 유튜브가 있는 날 */
function hasMelodyYoutube(dayOfMonth) {
  return isScaleFocusDay(dayOfMonth) || getMelodyChordPair(dayOfMonth).length > 0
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

/** 유튜브 watch 페이지를 일반 브라우저 창(탭)으로 열기 (플레이리스트 표시) */
function openYoutubeWatchWindow(existingWindow, watchUrl, windowName = 'eguitar-youtube') {
  if (existingWindow && !existingWindow.closed) {
    existingWindow.location.href = watchUrl
    existingWindow.focus()
    return existingWindow
  }

  const popup = window.open(watchUrl, windowName)
  if (!popup) {
    window.alert(POPUP_BLOCKED_MSG)
    return null
  }

  popup.focus()
  return popup
}

/** 3번 연습 창: C~A 키 버튼 (누르면 횟수 +1 후 해당 코드 YouTube로 이동) */
function openMelodyYoutubeWindow(existingWindow) {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Melody Line Playing</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body {
      width: 100%;
      height: 100%;
      background: #0c0a09;
      color: #fafaf9;
      font-family: "Segoe UI", system-ui, sans-serif;
    }
    .wrap {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      height: 100vh;
      padding: 2rem;
      gap: 1.25rem;
      text-align: center;
    }
    .title {
      font-size: 1.25rem;
      font-weight: 700;
      color: #fbbf24;
    }
    .hint {
      font-size: 0.8125rem;
      color: #57534e;
      line-height: 1.6;
    }
    .keys-box {
      margin-top: 0.75rem;
      width: 100%;
      max-width: 30rem;
      padding-top: 1.25rem;
      border-top: 1px solid #292524;
    }
    .keys-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      margin-bottom: 0.75rem;
      font-size: 0.8125rem;
      color: #a8a29e;
    }
    .keys-total b { color: #fbbf24; font-variant-numeric: tabular-nums; }
    .undo-btn {
      margin-left: 0.5rem;
      padding: 0.2rem 0.5rem;
      border-radius: 0.4rem;
      border: 1px solid #57534e;
      background: transparent;
      color: #a8a29e;
      font-size: 0.75rem;
      cursor: pointer;
    }
    .undo-btn:hover { color: #fafaf9; border-color: #a8a29e; }
    .undo-btn[hidden] { display: none; }
    .keys {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      gap: 0.5rem;
    }
    .key-btn {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.3rem;
      padding: 0.7rem 0.25rem;
      border-radius: 0.75rem;
      border: 1px solid #57534e;
      background: #292524;
      color: #fafaf9;
      cursor: pointer;
    }
    .key-btn:hover { border-color: #f59e0b; color: #fbbf24; }
    .key-btn.last {
      border-color: #f59e0b;
      background: rgba(245, 158, 11, 0.15);
      color: #fbbf24;
    }
    .key-name { font-size: 1.25rem; font-weight: 700; line-height: 1; }
    .key-count { font-size: 0.75rem; color: #a8a29e; font-variant-numeric: tabular-nums; }
  </style>
</head>
<body>
  <div class="wrap">
    <p class="title">Melody Line Playing</p>
    <p class="hint">키를 누르면 그 코드의 YouTube 영상이 열리고 연습 횟수가 1 올라가요.<br>Esc 로 닫기</p>
    <div class="keys-box">
      <div class="keys-head">
        <span>키별 누적 연습 횟수</span>
        <span class="keys-total">총 <b id="keys-total">0</b>회<button type="button" class="undo-btn" id="undo-btn" hidden></button></span>
      </div>
      <div class="keys" id="keys"></div>
    </div>
  </div>
  <script>
    // 키별 누적 연습 횟수: 앱과 같은 IndexedDB(eguitar-practice / app-state)에 저장
    const PRACTICE_KEYS = ${JSON.stringify(MELODY_PRACTICE_KEYS)};
    const KEY_YOUTUBE = ${JSON.stringify(MELODY_YOUTUBE)};
    const COUNTS_KEY = "melody-key-counts";
    let counts = {};
    let lastKey = null;
    function openDb() {
      return new Promise((resolve, reject) => {
        const req = indexedDB.open("eguitar-practice", 2);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains("step-images")) db.createObjectStore("step-images");
          if (!db.objectStoreNames.contains("app-state")) db.createObjectStore("app-state");
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    async function loadCounts() {
      try {
        const db = await openDb();
        const value = await new Promise((resolve, reject) => {
          const req = db.transaction("app-state", "readonly").objectStore("app-state").get(COUNTS_KEY);
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
        return value && typeof value === "object" && !Array.isArray(value) ? value : {};
      } catch {
        return {};
      }
    }
    async function saveCounts() {
      try {
        const db = await openDb();
        await new Promise((resolve, reject) => {
          const tx = db.transaction("app-state", "readwrite");
          tx.objectStore("app-state").put(counts, COUNTS_KEY);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      } catch {
        // 저장 실패 시 무시
      }
    }
    const keysEl = document.getElementById("keys");
    const totalEl = document.getElementById("keys-total");
    const undoBtn = document.getElementById("undo-btn");
    function render() {
      keysEl.innerHTML = "";
      let total = 0;
      PRACTICE_KEYS.forEach((key) => {
        const count = Number(counts[key]) || 0;
        total += count;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "key-btn" + (key === lastKey ? " last" : "");
        btn.setAttribute("aria-label", key + " 코드 YouTube 열기, 연습 1회 추가 (현재 " + count + "회)");
        btn.innerHTML = '<span class="key-name">' + key + '</span><span class="key-count">' + count + "회</span>";
        btn.addEventListener("click", async () => {
          await change(key, 1);
          // embed 대신 YouTube watch 페이지로 이동 → 오른쪽 플레이리스트 표시
          if (KEY_YOUTUBE[key]) window.location.href = KEY_YOUTUBE[key];
        });
        keysEl.appendChild(btn);
      });
      totalEl.textContent = String(total);
      undoBtn.hidden = !lastKey;
      if (lastKey) undoBtn.textContent = lastKey + " −1 되돌리기";
    }
    async function change(key, delta) {
      // 다른 창에서 바뀐 값도 반영하도록 저장 직전에 다시 읽음
      counts = await loadCounts();
      counts = { ...counts, [key]: Math.max(0, (Number(counts[key]) || 0) + delta) };
      lastKey = delta > 0 ? key : null;
      render();
      await saveCounts();
    }
    undoBtn.addEventListener("click", () => {
      if (lastKey) change(lastKey, -1);
    });
    render();
    loadCounts().then((value) => {
      counts = value;
      render();
    });

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") window.close();
    });
  </script>
</body>
</html>`

  const windowName = 'eguitar-melody-youtube'

  if (existingWindow && !existingWindow.closed) {
    existingWindow.document.open()
    existingWindow.document.write(html)
    existingWindow.document.close()
    existingWindow.focus()
    try {
      existingWindow.moveTo(0, 0)
      existingWindow.resizeTo(window.screen.availWidth, window.screen.availHeight)
    } catch {
      // 일부 브라우저는 창 크기 조절 제한
    }
    return existingWindow
  }

  const features = getFullscreenPopupFeatures()

  const popup = window.open('', windowName, features)
  if (!popup) {
    window.alert(POPUP_BLOCKED_MSG)
    return null
  }

  popup.document.open()
  popup.document.write(html)
  popup.document.close()
  popup.focus()

  try {
    popup.moveTo(0, 0)
    popup.resizeTo(window.screen.availWidth, window.screen.availHeight)
  } catch {
    // 일부 브라우저는 창 크기 조절 제한
  }

  return popup
}

/** 업로드 이미지를 적당히 축소 (IndexedDB 저장용) */
function resizeImageFile(file, maxWidth = 1400, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read the file.'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('Could not load the image.'))
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width)
        const w = Math.round(img.width * scale)
        const h = Math.round(img.height * scale)
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0, w, h)
        resolve(canvas.toDataURL('image/jpeg', quality))
      }
      img.src = reader.result
    }
    reader.readAsDataURL(file)
  })
}

/** 연습 참고 이미지를 새 창(모니터 전체)으로 표시 — 확대/이동 지원 */
function openStepImageWindow(existingWindow, dataUrl, title, windowName) {
  const html = `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body {
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: #0c0a09;
      color: #fafaf9;
      font-family: "Segoe UI", system-ui, sans-serif;
    }
    body {
      display: flex;
      flex-direction: column;
    }
    .toolbar {
      flex-shrink: 0;
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.625rem 1rem;
      background: #1c1917;
      border-bottom: 1px solid #44403c;
    }
    .toolbar button {
      width: 2.25rem;
      height: 2.25rem;
      border: 1px solid #57534e;
      border-radius: 0.5rem;
      background: #292524;
      color: #fafaf9;
      font-size: 1.125rem;
      line-height: 1;
      cursor: pointer;
    }
    .toolbar button:hover {
      border-color: #f59e0b;
      color: #fbbf24;
    }
    .toolbar button.active {
      border-color: #f59e0b;
      background: rgba(245, 158, 11, 0.15);
      color: #fbbf24;
    }
    #zoom-level {
      min-width: 3.5rem;
      text-align: center;
      font-size: 0.8125rem;
      color: #a8a29e;
      font-variant-numeric: tabular-nums;
    }
    .title-text {
      margin-right: auto;
      font-size: 0.875rem;
      font-weight: 600;
      color: #fbbf24;
    }
    .hint {
      font-size: 0.75rem;
      color: #78716c;
    }
    .viewport {
      flex: 1;
      position: relative;
      overflow: hidden;
      background: #000;
      cursor: grab;
      touch-action: none;
    }
    .viewport.dragging { cursor: grabbing; }
    .viewport.zoom-mode { cursor: zoom-in; }
    .stage {
      position: absolute;
      top: 50%;
      left: 50%;
      transform-origin: center center;
      will-change: transform;
    }
    #viewer-img {
      display: block;
      max-width: none;
      max-height: none;
      user-select: none;
      -webkit-user-drag: none;
      pointer-events: none;
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span class="title-text">${title}</span>
    <button type="button" id="zoom-out" title="Zoom Out">−</button>
    <span id="zoom-level">100%</span>
    <button type="button" id="zoom-in" title="Zoom In">+</button>
    <button type="button" id="zoom-fit" title="Fit to Screen">⛶</button>
    <button type="button" id="zoom-reset" title="Actual Size">1:1</button>
    <button type="button" id="zoom-lens" title="Magnifier">🔍</button>
    <span class="hint">Drag to pan · Wheel / click (magnifier): zoom · Esc: close</span>
  </div>
  <div class="viewport" id="viewport">
    <div class="stage" id="stage">
      <img id="viewer-img" src="${dataUrl}" alt="${title} reference chart" />
    </div>
  </div>
  <script>
    (function () {
      const viewport = document.getElementById("viewport");
      const stage = document.getElementById("stage");
      const img = document.getElementById("viewer-img");
      const zoomLabel = document.getElementById("zoom-level");
      const lensBtn = document.getElementById("zoom-lens");

      let scale = 1;
      let tx = 0;
      let ty = 0;
      let fitScale = 1;
      let dragging = false;
      let startX = 0;
      let startY = 0;
      let startTx = 0;
      let startTy = 0;
      let lensMode = false;

      function clampScale(v) {
        return Math.min(8, Math.max(0.2, v));
      }

      function applyTransform() {
        stage.style.transform = "translate(calc(-50% + " + tx + "px), calc(-50% + " + ty + "px)) scale(" + scale + ")";
        zoomLabel.textContent = Math.round(scale * 100) + "%";
      }

      function calcFitScale() {
        const vw = viewport.clientWidth;
        const vh = viewport.clientHeight;
        const iw = img.naturalWidth || img.width;
        const ih = img.naturalHeight || img.height;
        if (!iw || !ih) return 1;
        return Math.min(vw / iw, vh / ih, 1);
      }

      function fitToScreen() {
        scale = calcFitScale();
        fitScale = scale;
        tx = 0;
        ty = 0;
        applyTransform();
      }

      function resetOneToOne() {
        scale = 1;
        tx = 0;
        ty = 0;
        applyTransform();
      }

      function zoomAt(factor, cx, cy) {
        const prev = scale;
        const next = clampScale(scale * factor);
        if (next === prev) return;
        const rect = viewport.getBoundingClientRect();
        const px = (cx ?? rect.left + rect.width / 2) - rect.left - rect.width / 2;
        const py = (cy ?? rect.top + rect.height / 2) - rect.top - rect.height / 2;
        const ratio = next / prev;
        tx = px - (px - tx) * ratio;
        ty = py - (py - ty) * ratio;
        scale = next;
        applyTransform();
      }

      img.addEventListener("load", fitToScreen);
      if (img.complete) fitToScreen();

      viewport.addEventListener("mousedown", (e) => {
        if (e.button !== 0) return;
        dragging = true;
        startX = e.clientX;
        startY = e.clientY;
        startTx = tx;
        startTy = ty;
        viewport.classList.add("dragging");
      });

      window.addEventListener("mousemove", (e) => {
        if (!dragging) return;
        tx = startTx + (e.clientX - startX);
        ty = startTy + (e.clientY - startY);
        applyTransform();
      });

      window.addEventListener("mouseup", () => {
        dragging = false;
        viewport.classList.remove("dragging");
      });

      viewport.addEventListener("click", (e) => {
        if (!lensMode) return;
        zoomAt(1.4, e.clientX, e.clientY);
      });

      viewport.addEventListener("wheel", (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
        zoomAt(factor, e.clientX, e.clientY);
      }, { passive: false });

      document.getElementById("zoom-in").addEventListener("click", () => zoomAt(1.25));
      document.getElementById("zoom-out").addEventListener("click", () => zoomAt(1 / 1.25));
      document.getElementById("zoom-fit").addEventListener("click", fitToScreen);
      document.getElementById("zoom-reset").addEventListener("click", resetOneToOne);

      lensBtn.addEventListener("click", () => {
        lensMode = !lensMode;
        lensBtn.classList.toggle("active", lensMode);
        viewport.classList.toggle("zoom-mode", lensMode);
      });

      window.addEventListener("keydown", (e) => {
        if (e.key === "Escape") window.close();
        if (e.key === "+" || e.key === "=") zoomAt(1.2);
        if (e.key === "-") zoomAt(1 / 1.2);
        if (e.key === "0") fitToScreen();
      });

      window.addEventListener("resize", fitToScreen);
    })();
  </script>
</body>
</html>`

  // 이미 열린 창이 있으면 뷰어 전체 갱신
  if (existingWindow && !existingWindow.closed) {
    existingWindow.document.open()
    existingWindow.document.write(html)
    existingWindow.document.close()
    existingWindow.focus()
    try {
      existingWindow.moveTo(0, 0)
      existingWindow.resizeTo(window.screen.availWidth, window.screen.availHeight)
    } catch {
      // 일부 브라우저는 창 크기 조절 제한
    }
    return existingWindow
  }

  const features = getFullscreenPopupFeatures()

  const popup = window.open('', windowName, features)
  if (!popup) {
    window.alert(POPUP_BLOCKED_MSG)
    return null
  }

  popup.document.open()
  popup.document.write(html)
  popup.document.close()
  popup.focus()

  try {
    popup.moveTo(0, 0)
    popup.resizeTo(window.screen.availWidth, window.screen.availHeight)
  } catch {
    // 일부 브라우저는 창 크기 조절 제한
  }

  return popup
}

export default function App() {
  // 앱을 켜 둔 채 자정이 지나도 '오늘'이 갱신되도록 상태로 관리
  const [today, setToday] = useState(() => new Date())
  const todayKey = toDateKey(today)
  useEffect(() => {
    const refresh = () => {
      setToday((prev) => {
        const now = new Date()
        return toDateKey(now) === toDateKey(prev) ? prev : now
      })
    }
    const id = setInterval(refresh, 60 * 1000)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [])
  const melodyGuide = getMelodyGuide(today.getDate())
  const scaleFocusDay = useMemo(() => isScaleFocusDay(today.getDate()), [today])
  const melodyYoutubeAvailable = useMemo(
    () => hasMelodyYoutube(today.getDate()),
    [today],
  )

  const [adlibSummary, setAdlibSummary] = useState(() => summarizeAdlib(loadAdlibState()))
  const adlibWindowRef = useRef(null)

  // 애드립 팝업 창에서 진도를 바꾸면 4번 카드 요약도 갱신
  useEffect(() => {
    const refresh = () => setAdlibSummary(summarizeAdlib(loadAdlibState()))
    const onStorage = (e) => {
      if (!e.key || e.key === 'eguitar-adlib-state') refresh()
    }
    window.addEventListener('storage', onStorage)
    window.addEventListener('focus', refresh)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('focus', refresh)
    }
  }, [])

  const steps = useMemo(
    () => [
      { id: 0, label: 'Step 1', title: 'Stroke Practice', detail: 'Rhythm & picking accuracy' },
      { id: 1, label: 'Step 2', title: 'Scale Practice', detail: 'Position shifts & fretting' },
      { id: 2, label: 'Step 3', title: 'Melody Line Playing', detail: melodyGuide },
      { id: 3, label: 'Step 4', title: 'Ad-lib Formula', detail: adlibSummary },
    ],
    [melodyGuide, adlibSummary],
  )

  // 스톱워치: Start 후 계속 흐름. 단계(1~4)는 카드를 눌러 직접 고르고 시간은 건드리지 않음
  const [elapsed, setElapsed] = useState(0)
  const [running, setRunning] = useState(false)
  /** 실행 중일 때 경과 0초에 해당하는 시각 (elapsed = (now - runStartAt) / 1000) */
  const [runStartAt, setRunStartAt] = useState(null)
  const [activeStep, setActiveStep] = useState(0)
  const [completedDates, setCompletedDates] = useState([])
  const [showCelebrate, setShowCelebrate] = useState(false)
  const [showCompleteSuggest, setShowCompleteSuggest] = useState(false)
  const [alarmToast, setAlarmToast] = useState(null)
  const [popupNotice, setPopupNotice] = useState(null)
  const [stepImages, setStepImages] = useState({ 0: '', 1: '' })
  const [viewYear, setViewYear] = useState(today.getFullYear())
  const [viewMonth, setViewMonth] = useState(today.getMonth())
  const [showFretboardQuiz, setShowFretboardQuiz] = useState(false)
  const [showTuner, setShowTuner] = useState(false)
  const [showTabConvert, setShowTabConvert] = useState(false)
  const [showPlaylistPdf, setShowPlaylistPdf] = useState(false)
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey)
  const [, setPracticeLogs] = useState({})

  const stepFileRefs = useRef({})
  const stepImageWindowRefs = useRef({})
  const melodyYoutubeWindowRef = useRef(null)
  const prevActiveStepRef = useRef(0)

  const isTodayDone = completedDates.includes(todayKey)
  const elapsedRef = useRef(elapsed)
  elapsedRef.current = elapsed

  /** IndexedDB에서 저장 데이터 불러오기 (기존 localStorage 데이터 자동 이전) */
  useEffect(() => {
    let cancelled = false
    Promise.all([
      loadAllStepImages(),
      loadCompletedDates(),
      loadPracticeLogs(),
    ])
      .then(([images, dates, logs]) => {
        if (cancelled) return
        setStepImages(images)
        setCompletedDates(dates)
        setPracticeLogs(logs)
        // 새로고침/첫 진입: 오늘 날짜 + Step 1, 스톱워치 00:00:00
        setSelectedDateKey(todayKey)
        setViewYear(today.getFullYear())
        setViewMonth(today.getMonth())
        setElapsed(0)
        setRunning(false)
        setRunStartAt(null)
        setActiveStep(0)
        prevActiveStepRef.current = 0
      })
      .catch(() => {
        // 불러오기 실패 시 기본값으로 진행
      })
    return () => {
      cancelled = true
    }
  }, [])

  /** 벽시계 기준으로 경과 시간 동기화 */
  const syncFromClock = useCallback(() => {
    if (!running || !runStartAt) return
    setElapsed(Math.max(0, (Date.now() - runStartAt) / 1000))
  }, [running, runStartAt])

  // 실행 중: 짧은 간격으로 벽시계 동기화 (백그라운드 복귀 시에도 정확)
  useEffect(() => {
    if (!running || !runStartAt) return undefined
    syncFromClock()
    const id = setInterval(syncFromClock, 250)
    return () => clearInterval(id)
  }, [running, runStartAt, syncFromClock])

  // 애드립 팝업 창에 스톱워치 표시 전달
  const timerChannelRef = useRef(null)
  const timerMsgRef = useRef({ text: '00:00', running: false })
  timerMsgRef.current = { text: formatTime(elapsed), running }
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return undefined
    const channel = new BroadcastChannel(TIMER_CHANNEL)
    timerChannelRef.current = channel
    channel.onmessage = (e) => {
      if (e.data?.type === 'request') channel.postMessage(timerMsgRef.current)
    }
    return () => {
      channel.close()
      timerChannelRef.current = null
    }
  }, [])
  useEffect(() => {
    timerChannelRef.current?.postMessage(timerMsgRef.current)
  }, [elapsed, running])

  // 탭 복귀 / 화면 켜짐 시 즉시 동기화
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') syncFromClock()
    }
    const onFocus = () => syncFromClock()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onFocus)
    window.addEventListener('pageshow', onFocus)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('pageshow', onFocus)
    }
  }, [syncFromClock])

  // 알람 토스트 자동 닫기
  useEffect(() => {
    if (!alarmToast) return undefined
    const t = setTimeout(() => setAlarmToast(null), 4000)
    return () => clearTimeout(t)
  }, [alarmToast])

  // 축하 오버레이 자동 닫기
  useEffect(() => {
    if (!showCelebrate) return undefined
    const t = setTimeout(() => setShowCelebrate(false), 2400)
    return () => clearTimeout(t)
  }, [showCelebrate])

  // 팝업 차단 안내 자동 닫기
  useEffect(() => {
    if (!popupNotice) return undefined
    const t = setTimeout(() => setPopupNotice(null), 6000)
    return () => clearTimeout(t)
  }, [popupNotice])

  const notifyPopupBlocked = useCallback(() => {
    setPopupNotice({
      title: 'Pop-up blocked',
      body: 'Address bar → pop-up blocker icon → Allow for this site, then try again.',
    })
  }, [])

  const showStepImage = useCallback((stepId, dataUrl, title) => {
    if (!dataUrl || !STEP_IMAGE_CONFIG[stepId]) return
    const config = STEP_IMAGE_CONFIG[stepId]
    const win = openStepImageWindow(
      stepImageWindowRefs.current[stepId],
      dataUrl,
      title,
      config.windowName,
    )
    stepImageWindowRefs.current[stepId] = win
    if (!win) notifyPopupBlocked()
  }, [notifyPopupBlocked])

  /** 멜로디 연습 창 열기 (스케일 집중일은 스케일 영상, 그 외는 C~A 키 선택 창) */
  const showMelodyYoutube = useCallback(() => {
    const day = today.getDate()
    if (!hasMelodyYoutube(day)) return

    if (scaleFocusDay) {
      const win = openYoutubeWatchWindow(
        melodyYoutubeWindowRef.current,
        SCALE_FOCUS_YOUTUBE,
        'eguitar-melody-youtube',
      )
      melodyYoutubeWindowRef.current = win
      if (!win) notifyPopupBlocked()
      return
    }

    const win = openMelodyYoutubeWindow(melodyYoutubeWindowRef.current)
    melodyYoutubeWindowRef.current = win
    if (!win) notifyPopupBlocked()
  }, [today, scaleFocusDay, notifyPopupBlocked])

  /** 4단계 애드립 공식 연습 창 열기 (앱 안 화면이라 팝업 차단 없음) */
  const showAdlibPractice = useCallback(() => {
    const existing = adlibWindowRef.current
    if (existing && !existing.closed) {
      existing.focus()
      return
    }
    const url = `${window.location.pathname}?adlib=1`
    const win = window.open(url, 'eguitar-adlib', getFullscreenPopupFeatures())
    adlibWindowRef.current = win
    if (!win) notifyPopupBlocked()
  }, [notifyPopupBlocked])

  // 스톱워치 진행 중 카드로 단계를 바꾸면: 그 단계 자료를 열고, 기존 팝업은 유지
  useEffect(() => {
    if (!running) {
      prevActiveStepRef.current = activeStep
      return
    }

    const prev = prevActiveStepRef.current
    if (prev === activeStep) return

    // 1단계 진입: 스트로크 이미지 열기
    if (activeStep === 0 && prev !== 0) {
      const img = stepImages[0]
      if (img) showStepImage(0, img, steps[0].title)
    }

    // 2단계 진입: 스케일 이미지 열기 (1단계 창은 그대로)
    if (activeStep === 1 && prev !== 1) {
      const img = stepImages[1]
      if (img) showStepImage(1, img, steps[1].title)
    }

    // 3단계 진입: 멜로디 연습 창(키 선택) 열기
    if (activeStep === 2 && prev !== 2) {
      showMelodyYoutube()
    }

    // 4단계 진입: 애드립 공식 연습 열기
    if (activeStep === 3 && prev !== 3) {
      showAdlibPractice()
    }

    prevActiveStepRef.current = activeStep
  }, [
    activeStep,
    running,
    stepImages,
    steps,
    showStepImage,
    showMelodyYoutube,
    showAdlibPractice,
  ])

  const handleStartPause = () => {
    if (!running) {
      const currentStep = activeStep
      const stepImage = stepImages[currentStep]

      setRunStartAt(Date.now() - elapsed * 1000)
      setRunning(true)

      // 현재 단계 참고 창 열기 (이미 열린 이전 단계 창은 닫지 않음)
      if (currentStep === 0) {
        if (stepImage) showStepImage(0, stepImage, steps[0].title)
      } else if (currentStep === 1) {
        if (stepImage) showStepImage(1, stepImage, steps[1].title)
      } else if (currentStep === 2) {
        showMelodyYoutube()
      } else if (currentStep === 3) {
        showAdlibPractice()
      }
    } else {
      // 일시정지: 벽시계 기준으로 경과 시간 확정
      const now = runStartAt ? Math.max(0, (Date.now() - runStartAt) / 1000) : elapsed
      setElapsed(now)
      setRunStartAt(null)
      setRunning(false)
    }
  }

  /** 단계별 참고 이미지 업로드 (덮어쓰기 저장) */
  const handleStepImageUpload = async (stepId, event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !file.type.startsWith('image/')) return
    try {
      const dataUrl = await resizeImageFile(file)
      await saveStepImage(stepId, dataUrl)
      setStepImages((prev) => ({ ...prev, [stepId]: dataUrl }))
      // 이미지 창이 열려 있으면 새 이미지로 즉시 갱신
      const win = stepImageWindowRefs.current[stepId]
      if (win && !win.closed) {
        showStepImage(stepId, dataUrl, steps[stepId].title)
      }
    } catch (err) {
      window.alert(err.message || 'Could not save the image. Please try again.')
    }
  }

  const handleReset = () => {
    setRunning(false)
    setRunStartAt(null)
    setElapsed(0)
    setActiveStep(0)
  }

  /** 카드 선택: 현재 단계만 바꾸고 스톱워치는 그대로 흐름 */
  const selectStep = (step) => {
    setActiveStep(step.id)
  }

  /** 특정 날짜를 연습 완료로 기록 (오늘·지난 날짜 모두) */
  const markDateComplete = useCallback(
    (dateKey, completedAt = Date.now(), { celebrate = true } = {}) => {
      if (!dateKey) return
      setCompletedDates((prev) => {
        if (prev.includes(dateKey)) return prev
        const next = [...prev, dateKey]
        saveCompletedDates(next)
        return next
      })
      // 날짜별 연습 기록 저장 (달력 상세 보기용), 기존 기록은 유지
      const log = buildPracticeLog(elapsedRef.current, completedAt)
      setPracticeLogs((prev) => {
        if (prev[dateKey]) return prev
        void savePracticeLog(dateKey, log)
        return { ...prev, [dateKey]: log }
      })
      setShowCompleteSuggest(false)
      if (celebrate) setShowCelebrate(true)
    },
    [],
  )

  /** 특정 날짜의 연습 완료 표시 해제 */
  const unmarkDateComplete = useCallback((dateKey) => {
    setCompletedDates((prev) => {
      if (!prev.includes(dateKey)) return prev
      const next = prev.filter((d) => d !== dateKey)
      saveCompletedDates(next)
      return next
    })
  }, [])

  const markTodayComplete = useCallback(() => {
    if (isTodayDone) return
    markDateComplete(todayKey)
  }, [isTodayDone, todayKey, markDateComplete])


  const calendarCells = useMemo(() => {
    const first = new Date(viewYear, viewMonth, 1)
    const startWeekday = first.getDay()
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
    const cells = []

    for (let i = 0; i < startWeekday; i += 1) {
      cells.push({ type: 'empty', key: `e-${i}` })
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      const date = new Date(viewYear, viewMonth, day)
      const key = toDateKey(date)
      cells.push({
        type: 'day',
        key,
        day,
        isToday: key === todayKey,
        isDone: completedDates.includes(key),
      })
    }
    return cells
  }, [viewYear, viewMonth, todayKey, completedDates])

  const monthLabel = new Date(viewYear, viewMonth).toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
  })
  const selectedIsToday = selectedDateKey === todayKey
  const selectedIsFuture = selectedDateKey > todayKey
  const selectedShortLabel = formatShortDate(selectedDateKey)
  const selectedDone = completedDates.includes(selectedDateKey)

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1)
      setViewMonth(11)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1)
      setViewMonth(0)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  return (
    <div className="app-shell min-h-dvh w-full">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 sm:gap-6">
        {/* 헤더 */}
        <header className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 sm:h-12 sm:w-12 sm:rounded-2xl">
              <Guitar size={22} strokeWidth={2} className="sm:hidden" />
              <Guitar size={26} strokeWidth={2} className="hidden sm:block" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold tracking-tight text-stone-50 sm:text-2xl">
                E-Guitar 60-Min Routine
              </h1>
              <p className="text-xs text-stone-400 sm:text-sm">
                One hour a day, steady practice
              </p>
            </div>
          </div>
          <p className="hidden shrink-0 pt-1 text-sm text-stone-500 sm:block">
            {today.getFullYear()}.
            {String(today.getMonth() + 1).padStart(2, '0')}.
            {String(today.getDate()).padStart(2, '0')}
          </p>
        </header>

        {/* 모바일: 타이머 먼저 / PC: 달력 | 타이머 */}
        <div className="grid gap-4 sm:gap-6 lg:grid-cols-[340px_1fr] lg:items-start">
          {/* 달력 — 모바일에서는 아래로 */}
          <aside className="order-3 flex flex-col gap-3 sm:gap-4 lg:order-1">
            <section className="rounded-2xl border border-stone-700/80 bg-stone-900/80 p-4 shadow-lg shadow-black/20 sm:p-5">
              <div className="mb-3 flex items-center justify-between sm:mb-4">
                <button
                  type="button"
                  onClick={goPrevMonth}
                  className="flex h-11 w-11 items-center justify-center rounded-xl text-xl text-stone-400 hover:bg-stone-800 hover:text-stone-200"
                  aria-label="Previous month"
                >
                  ‹
                </button>
                <div className="flex items-center gap-2 text-sm font-semibold text-stone-100 sm:text-base">
                  <CalendarDays size={18} className="text-amber-400" />
                  {monthLabel}
                </div>
                <button
                  type="button"
                  onClick={goNextMonth}
                  className="flex h-11 w-11 items-center justify-center rounded-xl text-xl text-stone-400 hover:bg-stone-800 hover:text-stone-200"
                  aria-label="Next month"
                >
                  ›
                </button>
              </div>

              <div className="mb-1 grid grid-cols-7 gap-0.5 text-center text-[11px] font-medium text-stone-500 sm:gap-1 sm:text-xs">
                {WEEKDAYS.map((w) => (
                  <div key={w} className="py-1.5">
                    {w}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-0.5 sm:gap-1">
                {calendarCells.map((cell) => {
                  if (cell.type === 'empty') {
                    return <div key={cell.key} className="aspect-square" />
                  }
                  return (
                    <button
                      type="button"
                      key={cell.key}
                      onClick={() => setSelectedDateKey(cell.key)}
                      className={[
                        'relative flex aspect-square w-full flex-col items-center justify-center rounded-lg text-xs transition sm:text-sm',
                        selectedDateKey === cell.key
                          ? 'ring-2 ring-sky-400/70'
                          : 'ring-0',
                        cell.isToday
                          ? 'bg-amber-500/20 font-bold text-amber-300 ring-1 ring-amber-500/60'
                          : 'text-stone-300 hover:bg-stone-800/60',
                      ].join(' ')}
                    >
                      <span>{cell.day}</span>
                      {cell.isDone && (
                        <span
                          className="absolute bottom-0.5 text-[9px] leading-none sm:text-[10px]"
                          title="Practiced"
                        >
                          ✅
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </section>

            {/* 달력에서 선택한 날짜 완료/해제 (오늘이 기본 선택) */}
            <button
              type="button"
              disabled={selectedIsFuture}
              onClick={() =>
                selectedDone
                  ? unmarkDateComplete(selectedDateKey)
                  : markDateComplete(selectedDateKey, Date.now(), {
                      celebrate: selectedIsToday,
                    })
              }
              className={[
                'flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl px-3 py-3.5 text-sm font-bold shadow-lg transition-all hover:brightness-110 sm:py-4 sm:text-base',
                selectedIsFuture
                  ? 'cursor-not-allowed border border-stone-700 bg-stone-800/60 text-stone-500 shadow-none hover:brightness-100'
                  : selectedDone
                    ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                    : 'bg-emerald-500 text-stone-950 shadow-emerald-900/30',
              ].join(' ')}
            >
              <Check size={22} strokeWidth={2.5} />
              {selectedIsFuture
                ? `${selectedShortLabel} · Not yet`
                : selectedDone
                  ? selectedIsToday
                    ? 'Practiced today · Unmark'
                    : `Practiced ${selectedShortLabel} · Unmark`
                  : selectedIsToday
                    ? 'Mark Practice Done'
                    : `Mark ${selectedShortLabel} Done`}
            </button>

            {/* 기타 자판 외우기 퀴즈 */}
            <button
              type="button"
              onClick={() => setShowFretboardQuiz(true)}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-3 py-3 text-sm font-bold text-amber-300 transition hover:bg-amber-500/20"
            >
              <FretboardIcon size={20} />
              Fretboard Drill
            </button>

            {/* 6현 동시 튜너 */}
            <button
              type="button"
              onClick={() => setShowTuner(true)}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-sky-500/40 bg-sky-500/10 px-3 py-3 text-sm font-bold text-sky-300 transition hover:bg-sky-500/20"
            >
              <TunerIcon size={20} />
              Tuner
            </button>

            {/* 악보플레이 TAB 변환 */}
            <button
              type="button"
              onClick={() => setShowTabConvert(true)}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-3 py-3 text-sm font-bold text-amber-300 transition hover:bg-amber-500/20"
            >
              <TabConvertIcon size={20} />
              TAB 변환
            </button>

            {/* 악보플레이 재생목록 → 악보 PDF */}
            <button
              type="button"
              onClick={() => setShowPlaylistPdf(true)}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-3 py-3 text-sm font-bold text-amber-300 transition hover:bg-amber-500/20"
            >
              <PlaylistPdfIcon size={20} />
              PDF 만들기
            </button>
          </aside>

          {/* 타이머 + 루틴 — 모바일에서 최상단 */}
          <main className="order-1 flex flex-col gap-4 sm:gap-5 lg:order-2">
            <section className="rounded-2xl border border-stone-700/80 bg-gradient-to-b from-stone-900 to-stone-950 px-4 py-6 text-center shadow-lg shadow-black/25 sm:px-8 sm:py-10">
              <p className="mb-2 text-[10px] font-medium uppercase tracking-[0.2em] text-stone-500 sm:text-xs">
                Total Session
              </p>
              <div
                className={[
                  'timer-display font-mono font-bold tabular-nums text-stone-50',
                  running ? 'timer-running' : '',
                ].join(' ')}
              >
                {formatTime(elapsed)}
              </div>

              <p className="mt-3 px-1 text-sm text-stone-400">
                {steps[activeStep].label} · {steps[activeStep].title}
              </p>

              <div className="mt-6 flex items-center justify-center gap-3 sm:mt-8 sm:gap-4">
                <button
                  type="button"
                  onClick={handleStartPause}
                  className="flex h-14 min-w-[148px] flex-1 items-center justify-center gap-2 rounded-2xl bg-amber-500 px-6 text-base font-bold text-stone-950 shadow-md shadow-amber-900/40 hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40 sm:min-w-[160px] sm:flex-none sm:px-8"
                >
                  {running ? (
                    <>
                      <Pause size={22} fill="currentColor" />
                      Pause
                    </>
                  ) : (
                    <>
                      <Play size={22} fill="currentColor" />
                      Start
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-stone-600 bg-stone-800 text-stone-200 hover:bg-stone-700"
                  aria-label="Reset"
                >
                  <RotateCcw size={22} />
                </button>
              </div>
            </section>

            <section>
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <Music2 size={18} className="shrink-0 text-amber-400" />
                  <h2 className="text-sm font-semibold text-stone-200 sm:text-base">
                    Practice Blocks
                  </h2>
                </div>
              </div>

              <ul className="grid gap-3 lg:grid-cols-2">
                {steps.map((step) => {
                  const isActive = activeStep === step.id
                  const hasImageUpload = Boolean(STEP_IMAGE_CONFIG[step.id])
                  const stepImage = stepImages[step.id]
                  return (
                    <li key={step.id}>
                      <div
                        className={[
                          'flex h-full w-full flex-col gap-3 rounded-xl border px-3.5 py-3.5 transition-colors sm:flex-row sm:items-start sm:gap-3 sm:px-4 sm:py-4',
                          isActive
                            ? 'border-amber-500/50 bg-amber-500/10'
                            : 'border-stone-700/70 bg-stone-900/60 hover:border-stone-500',
                        ].join(' ')}
                      >
                        <button
                          type="button"
                          onClick={() => selectStep(step)}
                          className="flex min-w-0 flex-1 items-start gap-3 text-left"
                        >
                          <span
                            className={[
                              'mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-sm font-bold sm:h-9 sm:w-9',
                              isActive
                                ? 'bg-amber-500 text-stone-950'
                                : 'bg-stone-800 text-stone-400',
                            ].join(' ')}
                          >
                            {step.id + 1}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                              <span
                                className={[
                                  'text-sm font-semibold',
                                  isActive ? 'text-amber-300' : 'text-stone-200',
                                ].join(' ')}
                              >
                                {step.title}
                              </span>
                            </span>
                            {step.detail && (
                              <span className="mt-1 block text-xs leading-relaxed text-stone-400">
                                {step.detail}
                              </span>
                            )}
                          </span>
                          {isActive && (
                            <span className="mt-1.5 hidden h-2.5 w-2.5 shrink-0 rounded-full bg-amber-400 sm:block" />
                          )}
                        </button>

                        <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:flex-col sm:items-end sm:gap-1.5">
                          {hasImageUpload && (
                            <>
                              <button
                                type="button"
                                onClick={() => stepFileRefs.current[step.id]?.click()}
                                className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-stone-600 bg-stone-800 px-2.5 py-1.5 text-[11px] font-medium text-stone-200 hover:border-amber-500/50 hover:bg-stone-700 hover:text-amber-300"
                                title={`Upload ${step.title} reference chart`}
                              >
                                <ImagePlus size={14} />
                                {stepImage ? 'Change Chart' : 'Upload Chart'}
                              </button>
                              {stepImage && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    showStepImage(step.id, stepImage, step.title)
                                  }
                                  className="px-1 text-[10px] text-amber-400/80 hover:text-amber-300"
                                >
                                  Open Chart
                                </button>
                              )}
                            </>
                          )}

                          {step.id === 2 && melodyYoutubeAvailable && (
                            <>
                              <button
                                type="button"
                                onClick={() => showMelodyYoutube(false)}
                                className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-stone-600 bg-stone-800 px-2.5 py-1.5 text-[11px] font-medium text-stone-200 hover:border-red-500/50 hover:bg-stone-700 hover:text-red-300"
                                title="Today's melody line / scale YouTube drill"
                              >
                                <Video size={14} />
                                Watch on YouTube
                              </button>
                              {scaleFocusDay && (
                                <span className="text-[10px] text-stone-500">
                                  Scale Focus
                                </span>
                              )}
                            </>
                          )}

                          {step.id === 3 && (
                            <>
                              <button
                                type="button"
                                onClick={showAdlibPractice}
                                className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-amber-500/50 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-bold text-amber-300 hover:bg-amber-500/20"
                                title="애드립 공식 백킹트랙 연습 열기"
                              >
                                <AdlibIcon size={14} />
                                백킹트랙 연습
                              </button>
                              <span className="text-[10px] text-stone-500">
                                기타 애드립의 공식
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ul>

              {[0, 1].map((stepId) => (
                <input
                  key={stepId}
                  ref={(el) => {
                    stepFileRefs.current[stepId] = el
                  }}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(event) => handleStepImageUpload(stepId, event)}
                />
              ))}
            </section>
          </main>
        </div>
      </div>

      <FretboardQuiz
        open={showFretboardQuiz}
        onClose={() => setShowFretboardQuiz(false)}
      />
      <GuitarTuner open={showTuner} onClose={() => setShowTuner(false)} />
      <TabConvert
        open={showTabConvert}
        onClose={() => setShowTabConvert(false)}
      />
      <PlaylistPdf
        open={showPlaylistPdf}
        onClose={() => setShowPlaylistPdf(false)}
      />

      {/* 팝업 차단 안내 */}
      {popupNotice && (
        <div className="animate-celebrate fixed inset-x-0 bottom-[max(1.5rem,env(safe-area-inset-bottom))] z-50 mx-auto flex w-[calc(100%-2rem)] max-w-md items-start gap-3 rounded-2xl border border-red-500/40 bg-stone-900 px-4 py-3 shadow-xl shadow-black/40">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-500/20 text-red-400">
            !
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-red-300">{popupNotice.title}</p>
            <p className="mt-0.5 text-xs text-stone-400">{popupNotice.body}</p>
          </div>
          <button
            type="button"
            onClick={() => setPopupNotice(null)}
            className="text-stone-500 hover:text-stone-300"
            aria-label="Close"
          >
            ✕
          </button>
        </div>
      )}

      {/* 60분 완료 시 출석 제안 */}
      {showCompleteSuggest && !isTodayDone && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4 sm:px-6" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
          <div className="animate-celebrate w-full max-w-sm rounded-3xl border border-emerald-500/30 bg-stone-900 px-6 py-8 text-center shadow-2xl sm:px-8 sm:py-10">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/20 text-3xl">
              🎸
            </div>
            <p className="text-xl font-bold text-emerald-300">
              {Math.round(elapsed / 60)}-min practice complete!
            </p>
            <p className="mt-2 text-sm text-stone-400">
              Log today&apos;s session on the practice calendar?
            </p>
            <div className="mt-6 flex flex-col gap-2">
              <button
                type="button"
                onClick={markTodayComplete}
                className="rounded-2xl bg-emerald-500 py-3 text-base font-bold text-stone-950 hover:bg-emerald-400"
              >
                Mark Complete
              </button>
              <button
                type="button"
                onClick={() => setShowCompleteSuggest(false)}
                className="rounded-2xl border border-stone-600 py-3 text-sm text-stone-300 hover:bg-stone-800"
              >
                Later
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 단계 종료 토스트 */}
      {alarmToast && (
        <div className="animate-celebrate fixed right-3 top-[max(1rem,env(safe-area-inset-top))] z-50 flex w-[calc(100%-1.5rem)] max-w-sm items-start gap-3 rounded-2xl border border-amber-500/40 bg-stone-900 px-4 py-3 shadow-xl shadow-black/40 sm:right-6">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
            <Bell size={18} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-amber-300">{alarmToast.title}</p>
            <p className="mt-0.5 text-xs text-stone-400">{alarmToast.body}</p>
          </div>
          <button
            type="button"
            onClick={() => setAlarmToast(null)}
            className="text-stone-500 hover:text-stone-300"
            aria-label="Close"
          >
            ✕
          </button>
        </div>
      )}

      {/* 축하 오버레이 */}
      {showCelebrate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-6"
          role="dialog"
          aria-live="polite"
          onClick={() => setShowCelebrate(false)}
        >
          <div className="animate-celebrate max-w-[360px] rounded-3xl border border-amber-500/30 bg-stone-900 px-10 py-12 text-center shadow-2xl">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-amber-500/20 text-3xl">
              🎸
            </div>
            <p className="text-2xl font-bold text-amber-300">
              Today&apos;s practice complete!
            </p>
            <p className="mt-2 text-sm text-stone-400">
              Logged on your practice calendar.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
