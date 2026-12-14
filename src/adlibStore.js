/**
 * 《기타 애드립의 공식》 백킹트랙 저장소
 * - 음원은 유료 교재 자료라 저장소(GitHub)에 올리지 않고,
 *   사용자가 고른 파일을 이 기기 브라우저(IndexedDB)에만 저장한다.
 */
import { Unzip, UnzipInflate } from 'fflate'

const DB_NAME = 'eguitar-adlib'
const DB_VERSION = 1
const STORE_TRACKS = 'tracks'
const STATE_KEY = 'eguitar-adlib-state'

export const KEYS = ['C', 'D', 'E', 'G', 'A']

/** 교재 챕터 → 추천 트랙 그룹 */
export const CHAPTERS = [
  { id: 'ch1', no: '01', title: '기타 지판 암기', sub: '지판 위 루트 위치 익히기', page: 14, groups: ['BT01'] },
  { id: 'ch2', no: '02', title: '애드립 공식 #1', sub: '루트 + 9', page: 20, groups: ['BT01'] },
  { id: 'ch3', no: '03', title: '애드립 공식 #2', sub: '루트 + 9 + 5 · 릭 10', page: 34, groups: ['BT01', 'C1'] },
  { id: 'ch4', no: '04', title: '애드립 공식 #3', sub: '루트 + 9 + 5 + 6 · 릭 10', page: 40, groups: ['BT01', 'C1'] },
  { id: 'ch5', no: '05', title: '기본 애드립 총정리', sub: '애드립 종합연습곡 1·2', page: 46, groups: ['BT04-1', 'BT04-2', 'BT01'] },
  { id: 'ch6', no: '06', title: '코드와 애드립의 연결 #1', sub: '1번 줄 루트 트라이어드 (1·2·3번 줄)', page: 50, groups: ['BT02', 'C1'] },
  { id: 'ch7', no: '07', title: '코드와 애드립의 연결 #2', sub: '2번 줄 루트 트라이어드 (1·2·3번 줄)', page: 59, groups: ['BT02', 'C1'] },
  { id: 'ch8', no: '08', title: '코드와 애드립의 연결 #3', sub: '3번 줄 루트 트라이어드 (1·2·3번 줄)', page: 65, groups: ['BT02', 'C1'] },
  { id: 'ch9', no: '09', title: '코드와 애드립의 연결 #4', sub: '1·4번 줄 루트 트라이어드 (1·2·3·4번 줄)', page: 71, groups: ['BT02', 'C1'] },
  { id: 'ch10', no: '10', title: '코드와 애드립의 연결 #5', sub: '2번 줄 루트 트라이어드 (1·2·3·4번 줄)', page: 78, groups: ['BT02', 'C1'] },
  { id: 'ch11', no: '11', title: '코드와 애드립의 연결 #6', sub: '3번 줄 루트 트라이어드 (1·2·3·4번 줄)', page: 84, groups: ['BT02', 'C1'] },
  { id: 'minor', no: 'm', title: '마이너 트라이어드', sub: '마이너 트라이어드 + 9 · 릭 9', page: 90, groups: ['Cm1', 'BT03'] },
  { id: 'ch12', no: '12', title: '애드립 총정리', sub: '종합연습곡 3·4', page: 97, groups: ['BT04-3', 'BT04-4'] },
]

/** 트랙 그룹 표시 정보 */
export const GROUPS = {
  BT01: { label: 'BT01', desc: 'I–IV–V–I · 코드당 1마디', keyed: true },
  BT02: { label: 'BT02', desc: 'I–IV–V–I · 코드당 2마디', keyed: true },
  BT03: { label: 'BT03', desc: 'I–ii–vi–I · 코드당 2마디', keyed: true },
  C1: { label: 'C ONE CHORD', desc: 'C 메이저 한 코드', keyed: false },
  Cm1: { label: 'Cm ONE CHORD', desc: 'Cm 마이너 한 코드', keyed: false },
  'BT04-1': { label: '종합연습곡 1', desc: 'G–C–D–G · 8마디', keyed: false },
  'BT04-2': { label: '종합연습곡 2', desc: 'C–Dm–Am–G / C–F–G–C', keyed: false },
  'BT04-3': { label: '종합연습곡 3', desc: 'C–G–Am–F / C–G–F–C', keyed: false },
  'BT04-4': { label: '종합연습곡 4', desc: 'A–E–F#m–D / Bm–D–E–A', keyed: false },
  other: { label: '기타 트랙', desc: '자동 분류되지 않은 파일', keyed: false },
}

/** BT 그룹별 키 코드 진행 */
export const PROGRESSIONS = {
  BT01: { C: 'C–F–G–C', D: 'D–G–A–D', E: 'E–A–B–E', G: 'G–C–D–G', A: 'A–D–E–A' },
  BT02: { C: 'C–F–G–C', D: 'D–G–A–D', E: 'E–A–B–E', G: 'G–C–D–G', A: 'A–D–E–A' },
  BT03: { C: 'C–Dm–Am–C', D: 'D–Em–Bm–D', E: 'E–F#m–C#m–E', G: 'G–Am–Em–G', A: 'A–Bm–F#m–A' },
}

const AUDIO_EXT = /\.(mp3|m4a|aac|wav|ogg|flac)$/i

/** 파일 경로 → { group, key, genre } */
export function classifyTrack(path) {
  const norm = path.normalize('NFC')
  const file = norm.split('/').pop() || norm
  const byFile = classifyName(file)
  if (byFile.group !== 'other') return byFile
  // 파일명만으로 모르면 폴더 이름까지 포함해 다시 시도 (예: BT01-C/팝록.mp3)
  const byPath = classifyName(norm.split('/').reverse().join(' '))
  return byPath.group !== 'other' ? byPath : byFile
}

function classifyName(base) {
  const up = base.toUpperCase().replace(/[_]+/g, ' ')
  const genre = detectGenre(base)

  const bt = up.match(/BT\s*0?([1-4])(?![0-9])/)
  if (bt && bt[1] === '4') {
    const n = base.match(/(?:종합\s*연습곡|ETUDE|연습곡)\s*([1-4])/i) || up.match(/BT\s*0?4\D*([1-4])/)
    if (n) return { group: `BT04-${n[1]}`, key: null, genre }
  }
  if (!bt) {
    const n = base.match(/종합\s*연습곡\s*([1-4])/)
    if (n) return { group: `BT04-${n[1]}`, key: null, genre }
  }
  if (bt && bt[1] !== '4') {
    const after = up.slice(up.indexOf(bt[0]) + bt[0].length)
    const k = after.match(/^[\s\-–.]*([CDEGA])(?![A-Z#])/)
    if (k) return { group: `BT0${bt[1]}`, key: k[1], genre }
  }
  if (/ONE\s*-?\s*CHORD|원\s*코드/i.test(base)) {
    const minor = /(^|[^A-Za-z])Cm([^A-Za-z]|$)|C\s*MINOR|마이너/.test(base)
    return { group: minor ? 'Cm1' : 'C1', key: null, genre }
  }
  return { group: 'other', key: null, genre }
}

function detectGenre(name) {
  const n = name.toLowerCase()
  if (/팝\s*록|pop\s*rock/.test(n)) return '팝 록'
  if (/발라드|ballad/.test(n)) return '팝 발라드'
  if (/어쿠스틱|acoustic/.test(n)) return '어쿠스틱 팝'
  return ''
}

/** 표시용 짧은 파일 이름 */
export function displayName(path) {
  const file = path.split('/').pop() || path
  return file.replace(AUDIO_EXT, '')
}

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_TRACKS)) {
        db.createObjectStore(STORE_TRACKS)
      }
    }
  })
}

function tx(mode, fn) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const t = db.transaction(STORE_TRACKS, mode)
        const store = t.objectStore(STORE_TRACKS)
        let result
        const req = fn(store)
        if (req) req.onsuccess = () => (result = req.result)
        t.oncomplete = () => resolve(result)
        t.onerror = () => reject(t.error)
        t.onabort = () => reject(t.error)
      }),
  )
}

/** 저장된 트랙 경로 목록 */
export async function listTrackPaths() {
  try {
    const keys = await tx('readonly', (s) => s.getAllKeys())
    return (keys || []).map(String)
  } catch {
    return []
  }
}

export function getTrackBlob(path) {
  return tx('readonly', (s) => s.get(path))
}

function putTrack(path, blob) {
  return tx('readwrite', (s) => s.put(blob, path))
}

export function clearTracks() {
  return tx('readwrite', (s) => s.clear())
}

function mimeFor(path) {
  if (/\.mp3$/i.test(path)) return 'audio/mpeg'
  if (/\.m4a$|\.aac$/i.test(path)) return 'audio/mp4'
  if (/\.wav$/i.test(path)) return 'audio/wav'
  if (/\.ogg$/i.test(path)) return 'audio/ogg'
  if (/\.flac$/i.test(path)) return 'audio/flac'
  return 'application/octet-stream'
}

/** zip 안의 파일명: UTF-8이 아니면 윈도우 한글(EUC-KR)로 해석 */
function decodeZipName(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    try {
      return new TextDecoder('euc-kr').decode(bytes)
    } catch {
      return new TextDecoder('latin1').decode(bytes)
    }
  }
}

/** zip 파일을 스트리밍으로 풀어 음원만 저장 (큰 zip도 메모리에 다 올리지 않음) */
async function importZip(file, onProgress) {
  let saved = 0
  let pending = Promise.resolve()
  let failed = null
  const unzip = new Unzip((entry) => {
    if (!AUDIO_EXT.test(entry.name) || /(^|\/)__MACOSX\//.test(entry.name)) {
      // 음원이 아닌 파일은 버린다 (시작하지 않으면 내부 버퍼에 쌓임)
      entry.ondata = () => {}
      entry.start()
      return
    }
    const chunks = []
    entry.ondata = (err, data, final) => {
      if (err) {
        failed = err
        return
      }
      if (data && data.length) chunks.push(data)
      if (final) {
        const blob = new Blob(chunks, { type: mimeFor(entry.name) })
        chunks.length = 0
        pending = pending.then(() => putTrack(entry.name, blob)).then(() => {
          saved += 1
        })
      }
    }
    entry.start()
  })
  unzip.register(UnzipInflate)
  unzip.filenameDecoder = decodeZipName

  const reader = file.stream().getReader()
  let read = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    unzip.push(value, false)
    read += value.length
    onProgress?.({ read, total: file.size, saved })
    // 저장이 밀리지 않게 대기 (메모리 보호)
    await pending
    if (failed) throw failed
  }
  unzip.push(new Uint8Array(0), true)
  await pending
  if (failed) throw failed
  return saved
}

/** 선택한 파일(mp3 여러 개 또는 zip)을 기기에 저장 */
export async function importFiles(fileList, onProgress) {
  const files = Array.from(fileList || [])
  let saved = 0
  for (const file of files) {
    if (/\.zip$/i.test(file.name)) {
      saved += await importZip(file, (p) => onProgress?.({ ...p, saved: saved + p.saved, name: file.name }))
    } else if (AUDIO_EXT.test(file.name) || file.type.startsWith('audio/')) {
      const path = file.webkitRelativePath || file.name
      await putTrack(path, file)
      saved += 1
      onProgress?.({ read: 0, total: 0, saved, name: file.name })
    }
  }
  try {
    await navigator.storage?.persist?.()
  } catch {
    // 무시
  }
  return saved
}

/** 진행 상태 (챕터·키·완료 목록) */
export function loadAdlibState() {
  const fallback = { chapterId: 'ch1', group: 'BT01', key: 'C', genreIdx: 0, done: [], speed: 1, loop: true }
  try {
    const raw = JSON.parse(localStorage.getItem(STATE_KEY) || 'null')
    if (!raw || typeof raw !== 'object') return fallback
    return { ...fallback, ...raw, done: Array.isArray(raw.done) ? raw.done : [] }
  } catch {
    return fallback
  }
}

export function saveAdlibState(state) {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state))
  } catch {
    // 무시
  }
}

export function getChapter(id) {
  return CHAPTERS.find((c) => c.id === id) || CHAPTERS[0]
}

/** 4단계 카드에 보여줄 한 줄 요약 */
export function summarizeAdlib(state) {
  const ch = getChapter(state.chapterId)
  const g = GROUPS[state.group]
  const track = g ? (g.keyed ? `${g.label}-${state.key}` : g.label) : ''
  const no = ch.no === 'm' ? '마이너' : `Ch.${ch.no}`
  return `${no} ${ch.title} · ${track}`
}
