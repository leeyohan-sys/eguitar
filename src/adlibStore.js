/**
 * 《기타 애드립의 공식》 백킹트랙 저장소
 * - 음원은 유료 교재 자료라 저장소(GitHub)에 올리지 않고,
 *   PC의 음원 폴더 위치만 기억해 두었다가 그 자리에서 바로 읽는다.
 */
import { PLAN } from './adlibPlan.js'

const STATE_KEY = 'eguitar-adlib-state'

export const KEYS = ['C', 'D', 'E', 'G', 'A']

/** PDF 쪽 번호 = 책에 인쇄된 쪽수 + 1 (표지가 1쪽) */
export const PDF_PAGE_OFFSET = 1

/** 교재 챕터 → 추천 트랙 그룹 (page/lickPage는 인쇄된 쪽수) */
export const CHAPTERS = [
  { id: 'ch1', no: '01', title: '기타 지판 암기', sub: '지판 위 루트 위치 익히기', page: 14, groups: ['BT01'] },
  { id: 'ch2', no: '02', title: '애드립 공식 #1', sub: '루트 + 9', page: 20, groups: ['BT01'] },
  { id: 'ch3', no: '03', title: '애드립 공식 #2', sub: '루트 + 9 + 5 · 릭 10', page: 34, lickPage: 36, groups: ['BT01', 'C1'] },
  { id: 'ch4', no: '04', title: '애드립 공식 #3', sub: '루트 + 9 + 5 + 6 · 릭 10', page: 40, lickPage: 42, groups: ['BT01', 'C1'] },
  { id: 'ch5', no: '05', title: '기본 애드립 총정리', sub: '애드립 종합연습곡 1·2', page: 46, groups: ['BT04-1', 'BT04-2', 'BT01'] },
  { id: 'ch6', no: '06', title: '코드와 애드립의 연결 #1', sub: '1번 줄 루트 트라이어드 (1·2·3번 줄)', page: 50, lickPage: 56, groups: ['BT02', 'C1'] },
  { id: 'ch7', no: '07', title: '코드와 애드립의 연결 #2', sub: '2번 줄 루트 트라이어드 (1·2·3번 줄)', page: 59, lickPage: 62, groups: ['BT02', 'C1'] },
  { id: 'ch8', no: '08', title: '코드와 애드립의 연결 #3', sub: '3번 줄 루트 트라이어드 (1·2·3번 줄)', page: 65, lickPage: 68, groups: ['BT02', 'C1'] },
  { id: 'ch9', no: '09', title: '코드와 애드립의 연결 #4', sub: '1·4번 줄 루트 트라이어드 (1·2·3·4번 줄)', page: 71, lickPage: 75, groups: ['BT02', 'C1'] },
  { id: 'ch10', no: '10', title: '코드와 애드립의 연결 #5', sub: '2번 줄 루트 트라이어드 (1·2·3·4번 줄)', page: 78, lickPage: 81, groups: ['BT02', 'C1'] },
  { id: 'ch11', no: '11', title: '코드와 애드립의 연결 #6', sub: '3번 줄 루트 트라이어드 (1·2·3·4번 줄)', page: 84, lickPage: 87, groups: ['BT02', 'C1'] },
  { id: 'minor', no: 'm', title: '마이너 트라이어드', sub: '마이너 트라이어드 + 9 · 릭 9', page: 90, lickPage: 94, groups: ['Cm1', 'BT03'] },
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

/** MP3만 사용 (WAV는 너무 커서 쓰지 않음) */
const AUDIO_EXT = /\.mp3$/i

/** 파일 경로 → { group, key, genre } */
export function classifyTrack(path) {
  const norm = path.normalize('NFC').replace(/\\/g, '/')
  const file = norm.split('/').pop() || norm
  const byFile = classifyName(file)
  if (byFile.group !== 'other') return byFile
  // 파일명만으로 모르면 폴더 이름까지 이어 붙여 다시 시도 (예: BT01/C/1. C F G C 팝락.mp3, BT02/C키/...)
  const byPath = classifyName(norm.split('/').join(' '))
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
  if (/팝\s*[록락]|pop\s*rock/.test(n)) return '팝 록'
  if (/발라드|ballad/.test(n)) return '팝 발라드'
  if (/어쿠스틱|acoustic/.test(n)) return '어쿠스틱 팝'
  return ''
}

/** 표시용 짧은 파일 이름 */
export function displayName(path) {
  const file = path.split('/').pop() || path
  return file.replace(AUDIO_EXT, '')
}

// ───────────────────────── 음원 위치 (폴더 기억) ─────────────────────────
// 음원은 브라우저에 복사하지 않는다. PC 크롬/엣지에서 폴더를 한 번 고르면
// 그 폴더 "위치(핸들)"만 기억하고, 재생할 때마다 거기서 바로 읽는다.
// zip은 압축을 풀지 않고, 필요한 곡 하나만 zip 안에서 꺼내 재생한다.

const DB_NAME = 'eguitar-adlib'
const DB_VERSION = 2
const STORE_HANDLES = 'handles'
const DIR_KEY = 'book-dir'

export const canPickFolder = typeof window !== 'undefined' && 'showDirectoryPicker' in window

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
    request.onupgradeneeded = () => {
      const db = request.result
      // 예전 버전에서 브라우저에 복사해 둔 음원은 지운다
      if (db.objectStoreNames.contains('tracks')) db.deleteObjectStore('tracks')
      if (!db.objectStoreNames.contains(STORE_HANDLES)) db.createObjectStore(STORE_HANDLES)
    }
  })
}

function tx(mode, fn) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const t = db.transaction(STORE_HANDLES, mode)
        let result
        const req = fn(t.objectStore(STORE_HANDLES))
        if (req) req.onsuccess = () => (result = req.result)
        t.oncomplete = () => resolve(result)
        t.onerror = () => reject(t.error)
        t.onabort = () => reject(t.error)
      }),
  )
}

/** 기억해 둔 폴더 핸들 */
export async function loadSavedDir() {
  try {
    return (await tx('readonly', (s) => s.get(DIR_KEY))) || null
  } catch {
    return null
  }
}

export function saveDir(handle) {
  return tx('readwrite', (s) => s.put(handle, DIR_KEY))
}

export function forgetDir() {
  return tx('readwrite', (s) => s.delete(DIR_KEY))
}

/** 폴더 읽기 권한: 'granted' | 'prompt' | 'denied' */
export async function dirPermission(handle, request = false) {
  const opts = { mode: 'read' }
  try {
    let state = await handle.queryPermission(opts)
    if (state !== 'granted' && request) state = await handle.requestPermission(opts)
    return state
  } catch {
    return 'denied'
  }
}

export async function pickDir() {
  const handle = await window.showDirectoryPicker({ id: 'eguitar-adlib-book', mode: 'read' })
  await saveDir(handle)
  await keepStorage()
  return handle
}

/** 브라우저가 저장 공간이 부족할 때 기억해 둔 폴더 위치를 지우지 않도록 요청 */
export async function keepStorage() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
      await navigator.storage.persist()
    }
  } catch {
    // 지원하지 않는 브라우저는 무시
  }
}

function mimeFor(path) {
  if (/\.mp3$/i.test(path)) return 'audio/mpeg'
  if (/\.m4a$|\.aac$/i.test(path)) return 'audio/mp4'
  if (/\.wav$/i.test(path)) return 'audio/wav'
  if (/\.ogg$/i.test(path)) return 'audio/ogg'
  if (/\.flac$/i.test(path)) return 'audio/flac'
  return 'application/octet-stream'
}

/** zip 안의 파일명: UTF-8 플래그가 없으면 윈도우 한글(EUC-KR)로 해석 */
function decodeZipName(bytes, utf8) {
  if (!utf8) {
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    } catch {
      try {
        return new TextDecoder('euc-kr').decode(bytes)
      } catch {
        // 아래로
      }
    }
  }
  return new TextDecoder('utf-8').decode(bytes)
}

async function readBytes(file, start, end) {
  return new Uint8Array(await file.slice(start, end).arrayBuffer())
}

function u64(view, off) {
  return view.getUint32(off, true) + view.getUint32(off + 4, true) * 2 ** 32
}

/** zip 목차(central directory)만 읽어서 음원 목록 만들기 — 압축 해제 없음 */
async function indexZip(file, zipLabel) {
  const tailLen = Math.min(file.size, 65557 + 20)
  const tailStart = file.size - tailLen
  const tail = await readBytes(file, tailStart, file.size)
  const tv = new DataView(tail.buffer)
  let eocd = -1
  for (let i = tail.length - 22; i >= 0; i--) {
    if (tv.getUint32(i, true) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error(`${file.name}: zip 형식이 아닙니다`)
  let count = tv.getUint16(eocd + 10, true)
  let cdSize = tv.getUint32(eocd + 12, true)
  let cdOff = tv.getUint32(eocd + 16, true)
  // ZIP64 (4GB 넘는 zip)
  if ((cdOff === 0xffffffff || count === 0xffff) && eocd >= 20 && tv.getUint32(eocd - 20, true) === 0x07064b50) {
    const z64Off = u64(tv, eocd - 20 + 8)
    const z = await readBytes(file, z64Off, z64Off + 56)
    const zv = new DataView(z.buffer)
    if (zv.getUint32(0, true) === 0x06064b50) {
      count = u64(zv, 32)
      cdSize = u64(zv, 40)
      cdOff = u64(zv, 48)
    }
  }
  const cd = await readBytes(file, cdOff, cdOff + cdSize)
  const v = new DataView(cd.buffer)
  const entries = []
  let p = 0
  for (let n = 0; n < count && p + 46 <= cd.length; n++) {
    if (v.getUint32(p, true) !== 0x02014b50) break
    const flags = v.getUint16(p + 8, true)
    const method = v.getUint16(p + 10, true)
    let compSize = v.getUint32(p + 20, true)
    let size = v.getUint32(p + 24, true)
    const nameLen = v.getUint16(p + 28, true)
    const extraLen = v.getUint16(p + 30, true)
    const commentLen = v.getUint16(p + 32, true)
    let lho = v.getUint32(p + 42, true)
    // 윈도우 압축 프로그램은 폴더 구분자로 \\ 를 쓰기도 한다
    const name = decodeZipName(cd.subarray(p + 46, p + 46 + nameLen), Boolean(flags & 0x800)).replace(/\\/g, '/')
    // ZIP64 extra field
    let e = p + 46 + nameLen
    const eEnd = e + extraLen
    while (e + 4 <= eEnd) {
      const id = v.getUint16(e, true)
      const len = v.getUint16(e + 2, true)
      if (id === 0x0001) {
        let q = e + 4
        if (size === 0xffffffff) {
          size = u64(v, q)
          q += 8
        }
        if (compSize === 0xffffffff) {
          compSize = u64(v, q)
          q += 8
        }
        if (lho === 0xffffffff) lho = u64(v, q)
      }
      e += 4 + len
    }
    p = eEnd + commentLen
    if (!AUDIO_EXT.test(name) || /(^|\/)__MACOSX\//.test(name)) continue
    entries.push({
      path: `${zipLabel}/${name}`,
      getBlob: () => extractZipEntry(file, { name, method, compSize, lho }),
    })
  }
  return entries
}

async function extractZipEntry(file, { name, method, compSize, lho }) {
  const lh = await readBytes(file, lho, lho + 30)
  const lv = new DataView(lh.buffer)
  const dataStart = lho + 30 + lv.getUint16(26, true) + lv.getUint16(28, true)
  const raw = file.slice(dataStart, dataStart + compSize)
  if (method === 0) return new Blob([raw], { type: mimeFor(name) }) // 무압축: 복사 없이 그대로
  if (method === 8) {
    const { inflateSync } = await import('fflate')
    const out = inflateSync(new Uint8Array(await raw.arrayBuffer()))
    return new Blob([out], { type: mimeFor(name) })
  }
  throw new Error(`지원하지 않는 압축 방식(${method}): ${name}`)
}

/** File 목록(폴더에서 찾은 것 또는 직접 고른 것) → 재생 가능한 트랙 목록 */
async function indexFiles(items) {
  const audio = items.filter((it) => AUDIO_EXT.test(it.path))
  if (audio.length > 0) {
    return audio.map((it) => ({ path: it.path, getBlob: () => it.getFile() }))
  }
  const zips = items.filter((it) => /\.zip$/i.test(it.path))
  if (zips.length === 0) return []
  // MP3 zip이 있으면 그것만 사용 (WAV zip은 너무 큼)
  // WAV zip(약 5GB)은 쓰지 않는다
  const chosen = zips.filter((z) => !/wav/i.test(z.path))
  const all = []
  for (const z of chosen) {
    const file = await z.getFile()
    all.push(...(await indexZip(file, z.path.replace(/\.zip$/i, ''))))
  }
  return all
}

async function walkDir(dir, prefix = '', depth = 0, out = []) {
  for await (const [name, handle] of dir.entries()) {
    const path = prefix ? `${prefix}/${name}` : name
    if (handle.kind === 'file') {
      if (AUDIO_EXT.test(name) || /\.(zip|pdf)$/i.test(name)) {
        out.push({ path, getFile: () => handle.getFile() })
      }
    } else if (depth < 3) {
      await walkDir(handle, path, depth + 1, out)
    }
  }
  return out
}

/** 폴더에서 트랙 목록 읽기 */
export async function indexDir(handle) {
  const items = await walkDir(handle)
  return { tracks: await indexFiles(items), pdf: await findPdf(items) }
}

/** 교재 PDF 찾기 (이름에 '애드립'이 들어간 것 우선) */
async function findPdf(items) {
  const pdfs = items.filter((it) => /\.pdf$/i.test(it.path))
  if (pdfs.length === 0) return null
  const best = pdfs.find((it) => it.path.normalize('NFC').includes('애드립')) || pdfs[0]
  return best.getFile()
}

/**
 * 교재 PDF 안의 링크(QR 코드 위에 걸린 시연 영상 주소)를 쪽별로 읽기.
 * 주소는 코드에 넣지 않고, 사용자 PC의 PDF에서 그때그때 읽는다.
 * 반환: [{ pdfPage: 1부터 시작하는 PDF 쪽, url }]
 */
export async function extractPdfLinks(file) {
  if (!file) return []
  try {
    const text = new TextDecoder('latin1').decode(await file.arrayBuffer())
    // 번호 → 사전(dict) 본문 (stream 데이터는 제외)
    const objs = new Map()
    const objRe = /(\d+) 0 obj/g
    let m
    while ((m = objRe.exec(text))) {
      const start = objRe.lastIndex
      const end = text.indexOf('endobj', start)
      if (end < 0) break
      let body = text.slice(start, end)
      const streamAt = body.indexOf('stream')
      if (streamAt >= 0) body = body.slice(0, streamAt)
      objs.set(Number(m[1]), body)
      objRe.lastIndex = end
    }

    // 링크 주석: 번호 → 주소
    const uris = new Map()
    for (const [n, body] of objs) {
      const u = body.match(/\/URI\s*\(([^)]*)\)/)
      if (u && /\/Subtype\s*\/Link/.test(body)) uris.set(n, u[1])
    }
    if (uris.size === 0) return []

    // 쪽 순서: 페이지 트리를 따라가며 정리
    const isPages = (body) => /\/Type\s*\/Pages\b/.test(body)
    const rootN = [...objs].find(([, body]) => isPages(body) && !/\/Parent\b/.test(body))?.[0]
    const order = []
    const walk = (n, depth) => {
      const body = objs.get(n)
      if (!body || depth > 20) return
      if (isPages(body)) {
        const kids = body.match(/\/Kids\s*\[([^\]]*)\]/)
        if (!kids) return
        for (const k of kids[1].matchAll(/(\d+) 0 R/g)) walk(Number(k[1]), depth + 1)
      } else {
        order.push(n)
      }
    }
    if (rootN !== undefined) walk(rootN, 0)

    const links = []
    order.forEach((n, i) => {
      const annots = objs.get(n)?.match(/\/Annots\s*\[([^\]]*)\]/)
      if (!annots) return
      for (const r of annots[1].matchAll(/(\d+) 0 R/g)) {
        const url = uris.get(Number(r[1]))
        if (url) links.push({ pdfPage: i + 1, url })
      }
    })
    return links
  } catch {
    return []
  }
}

const DEMO_URL = /youtube\.com\/(playlist|watch)|youtu\.be\//

/** 인쇄 쪽수 한 쪽에 걸린 시연 영상 링크 */
export function pageDemoLinks(links, printedPage) {
  return links.filter((l) => l.pdfPage === printedPage + PDF_PAGE_OFFSET && DEMO_URL.test(l.url)).slice(0, 1)
}

/** 챕터에 해당하는 시연 영상 링크 (다음 챕터 시작 전까지, YouTube 재생목록만, 중복 제거) */
export function chapterDemoLinks(links, chapterId) {
  const idx = CHAPTERS.findIndex((c) => c.id === chapterId)
  if (idx < 0 || !links?.length) return []
  const sorted = [...CHAPTERS].sort((a, b) => a.page - b.page)
  const ch = CHAPTERS[idx]
  const next = sorted.find((c) => c.page > ch.page)
  const from = ch.page + PDF_PAGE_OFFSET
  const to = next ? next.page + PDF_PAGE_OFFSET : Infinity
  const seen = new Set()
  return links.filter((l) => {
    if (l.pdfPage < from || l.pdfPage >= to) return false
    if (!DEMO_URL.test(l.url)) return false
    if (seen.has(l.url)) return false
    seen.add(l.url)
    return true
  })
}

/** 직접 고른 파일(폴더 기억이 안 되는 브라우저용, 이번 접속 동안만) */
export function indexPickedFiles(fileList) {
  const items = Array.from(fileList || []).map((f) => ({
    path: f.webkitRelativePath || f.name,
    getFile: async () => f,
  }))
  return Promise.all([indexFiles(items), findPdf(items)]).then(([tracks, pdf]) => ({ tracks, pdf }))
}

/**
 * 마스터 표시 읽기. 없어진 블록의 표시는 세지 않는다.
 * 예전에 단계로 나뉘었던 종합연습곡은 마지막 단계까지 마친 것만 한 곡의 표시로 옮긴다.
 */
function loadMastered(ids) {
  if (!Array.isArray(ids)) return []
  const now = ids.map((id) => String(id).replace(/ · (원래 속도로 연결|전체 연결)$/, ''))
  return PLAN.filter((d) => now.includes(d.id)).map((d) => d.id)
}

/** 블록별 연습 횟수 읽기: { 블록 id: 1 이상의 정수 } */
function loadCounts(counts) {
  if (!counts || typeof counts !== 'object' || Array.isArray(counts)) return {}
  return Object.fromEntries(Object.entries(counts).filter(([, n]) => Number.isInteger(n) && n > 0))
}

/** 진행 상태 (챕터·키·완료 목록) */
export function loadAdlibState() {
  // 처음 열거나 블록이 생기기 전 기록이면 첫 블록의 챕터·트랙에서 시작
  const { chapterId, group, key } = PLAN[0]
  const start = { chapterId, group, key, genreIdx: 0 }
  const fallback = { ...start, done: [], planId: PLAN[0].id, planMastered: [], planCounts: {}, speed: 1, loop: true }
  try {
    const raw = JSON.parse(localStorage.getItem(STATE_KEY) || 'null')
    if (!raw || typeof raw !== 'object') return fallback
    return {
      ...fallback,
      ...raw,
      ...(raw.planId ? null : start),
      done: Array.isArray(raw.done) ? raw.done : [],
      planId: String(raw.planId || PLAN[0].id).replace(/^(ch\d+:종합연습곡 \d) · .+$/, '$1'),
      planMastered: loadMastered(raw.planMastered),
      planCounts: loadCounts(raw.planCounts),
      // 속도는 저장하지 않고 앱을 열 때마다 1.00x에서 시작
      speed: 1,
    }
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
