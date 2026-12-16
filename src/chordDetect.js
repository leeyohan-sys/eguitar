// 소리(주파수 스펙트럼)에서 지금 울리는 코드를 추정한다.
// 방식: 스펙트럼 → 12음(크로마) 세기 → 코드 틀(장·단·7화음)과 비교 → 시간에 따라 부드럽게.
// 노래(보컬)·드럼이 섞이면 틀릴 수 있어 "대략 이 코드" 정도로 본다.

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

/** 코드 종류: 이름 뒤에 붙는 글자와 구성음(루트로부터 반음 수, 무게) */
const CHORD_TYPES = [
  { suffix: '', tones: [[0, 1], [4, 0.9], [7, 0.8]] },
  { suffix: 'm', tones: [[0, 1], [3, 0.9], [7, 0.8]] },
  { suffix: '7', tones: [[0, 1], [4, 0.85], [7, 0.7], [10, 0.6]] },
  { suffix: 'm7', tones: [[0, 1], [3, 0.85], [7, 0.7], [10, 0.6]] },
  { suffix: 'maj7', tones: [[0, 1], [4, 0.85], [7, 0.7], [11, 0.6]] },
]
// 3화음을 조금 더 우선 (7화음 틀이 너무 자주 이기지 않도록)
const TYPE_BIAS = { '': 1, m: 1, 7: 0.96, m7: 0.96, maj7: 0.95 }

/** 모든 코드 틀 (정규화된 12칸 벡터) */
export const CHORD_TEMPLATES = (() => {
  const list = []
  for (let root = 0; root < 12; root += 1) {
    for (const type of CHORD_TYPES) {
      const v = new Array(12).fill(0)
      for (const [iv, w] of type.tones) v[(root + iv) % 12] = w
      const norm = Math.hypot(...v)
      list.push({
        name: NOTE_NAMES[root] + type.suffix,
        root,
        suffix: type.suffix,
        vec: v.map((x) => x / norm),
        bias: TYPE_BIAS[type.suffix] ?? 1,
      })
    }
  }
  return list
})()

/**
 * 스펙트럼(dB, AnalyserNode.getFloatFrequencyData 결과)을 12음 세기로 바꾼다.
 * 65Hz(C2) ~ 2100Hz 사이만 보고, 각 FFT 칸을 가장 가까운 반음에 더한다.
 */
export function chromaFromSpectrumDb(spectrumDb, sampleRate, fftSize) {
  const chroma = new Array(12).fill(0)
  const binHz = sampleRate / fftSize
  const minBin = Math.max(1, Math.floor(65 / binHz))
  const maxBin = Math.min(spectrumDb.length - 1, Math.ceil(2100 / binHz))
  let energy = 0
  for (let i = minBin; i <= maxBin; i += 1) {
    const db = spectrumDb[i]
    if (!Number.isFinite(db) || db < -100) continue
    const mag = Math.pow(10, db / 20)
    const freq = i * binHz
    const midi = 69 + 12 * Math.log2(freq / 440)
    const nearest = Math.round(midi)
    // 반음 사이 애매한 칸(배음·잡음)은 덜 반영
    const off = Math.abs(midi - nearest)
    const w = off < 0.25 ? 1 : off < 0.4 ? 0.4 : 0
    if (w === 0) continue
    // 낮은 음(베이스)에 조금 더 무게 → 루트를 잘 잡도록
    const bassBoost = freq < 260 ? 1.5 : 1
    const p = mag * mag * w * bassBoost
    chroma[((nearest % 12) + 12) % 12] += p
    energy += p
  }
  return { chroma: chroma.map((x) => Math.sqrt(x)), energy }
}

/** 크로마와 가장 비슷한 코드 (점수 0~1) */
export function matchChord(chroma) {
  const norm = Math.hypot(...chroma)
  if (!norm) return { name: '', score: 0 }
  const c = chroma.map((x) => x / norm)
  let best = { name: '', score: 0 }
  for (const t of CHORD_TEMPLATES) {
    let dot = 0
    for (let i = 0; i < 12; i += 1) dot += c[i] * t.vec[i]
    const score = dot * t.bias
    if (score > best.score) best = { name: t.name, score }
  }
  return best
}

// Krumhansl-Kessler 조성 프로필 (C 장조·C 단조 기준, 12음별 어울림 정도)
const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88]
const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]

// 조 이름은 악보에서 흔히 쓰는 표기로 (예: A# 장조 → Bb 장조)
const MAJOR_KEY_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
const MINOR_KEY_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B']
const keyName = (tonic, mode) => (mode === 'major' ? MAJOR_KEY_NAMES : MINOR_KEY_NAMES)[tonic]

function correlation(a, b) {
  const n = a.length
  const ma = a.reduce((x, y) => x + y, 0) / n
  const mb = b.reduce((x, y) => x + y, 0) / n
  let num = 0
  let da = 0
  let db = 0
  for (let i = 0; i < n; i += 1) {
    num += (a[i] - ma) * (b[i] - mb)
    da += (a[i] - ma) ** 2
    db += (b[i] - mb) ** 2
  }
  return da && db ? num / Math.sqrt(da * db) : 0
}

/**
 * 오래 쌓인 12음 분포로 곡의 조(키) 추정.
 * 반환: { tonic: 0~11, mode: 'major'|'minor', name: 'G', score, relative: 나란한조 이름, close: 나란한조와 점수가 비슷한지 }
 */
export function estimateKey(profile) {
  const scores = []
  for (let tonic = 0; tonic < 12; tonic += 1) {
    const rotated = profile.map((_, i) => profile[(i + tonic) % 12])
    scores.push({ tonic, mode: 'major', score: correlation(rotated, MAJOR_PROFILE) })
    scores.push({ tonic, mode: 'minor', score: correlation(rotated, MINOR_PROFILE) })
  }
  scores.sort((x, y) => y.score - x.score)
  const best = scores[0]
  // 나란한조: 장조 → 3반음 아래 단조, 단조 → 3반음 위 장조 (예: G 장조 ↔ E 단조)
  const relTonic = best.mode === 'major' ? (best.tonic + 9) % 12 : (best.tonic + 3) % 12
  const relMode = best.mode === 'major' ? 'minor' : 'major'
  const rel = scores.find((k) => k.tonic === relTonic && k.mode === relMode)
  return {
    tonic: best.tonic,
    mode: best.mode,
    name: keyName(best.tonic, best.mode),
    score: best.score,
    relative: keyName(relTonic, relMode),
    relativeMode: relMode,
    close: Boolean(rel && best.score - rel.score < 0.04),
  }
}

/**
 * 실시간 코드 추정기: 프레임마다 스펙트럼을 넣으면
 * 크로마를 시간 평균하고, 같은 코드가 몇 번 이어질 때만 바꾼다.
 */
export function createChordTracker({ smoothing = 0.75, holdFrames = 4, minScore = 0.72 } = {}) {
  let avg = new Array(12).fill(0)
  let candidate = ''
  let candidateCount = 0
  let current = ''
  let silentFrames = 0
  // 조 추정용: 소리 12음 분포(천천히 잊음) + 확정된 코드 구성음
  let keyProfile = new Array(12).fill(0)
  let soundFrames = 0

  return {
    /** 반환: { chord: 지금 확정된 코드(없으면 ''), changed: 이번에 바뀌었는지, level: 0~1 소리 크기 } */
    push(spectrumDb, sampleRate, fftSize) {
      const { chroma, energy } = chromaFromSpectrumDb(spectrumDb, sampleRate, fftSize)
      const level = Math.min(1, Math.sqrt(energy) * 20)
      if (energy < 1e-7) {
        silentFrames += 1
        if (silentFrames > 8 && current) {
          current = ''
          candidate = ''
          candidateCount = 0
          return { chord: '', changed: true, level }
        }
        return { chord: current, changed: false, level }
      }
      silentFrames = 0
      soundFrames += 1
      avg = avg.map((v, i) => v * smoothing + chroma[i] * (1 - smoothing))
      // 약 1분 정도의 흐름을 기억 (프레임 0.1초 기준)
      const cNorm = Math.hypot(...chroma) || 1
      keyProfile = keyProfile.map((v, i) => v * 0.998 + chroma[i] / cNorm)
      if (current) {
        const tpl = CHORD_TEMPLATES.find((t) => t.name === current)
        if (tpl) keyProfile = keyProfile.map((v, i) => v + tpl.vec[i] * 0.5)
      }
      const { name, score } = matchChord(avg)
      const next = score >= minScore ? name : ''
      if (next === candidate) candidateCount += 1
      else {
        candidate = next
        candidateCount = 1
      }
      if (candidate && candidate !== current && candidateCount >= holdFrames) {
        current = candidate
        return { chord: current, changed: true, level }
      }
      return { chord: current, changed: false, level }
    },
    /** 지금까지 들은 소리로 조 추정 (소리가 8초 미만이면 null) */
    key() {
      if (soundFrames < 80) return null
      return estimateKey(keyProfile)
    },
    reset() {
      avg = new Array(12).fill(0)
      candidate = ''
      candidateCount = 0
      current = ''
      silentFrames = 0
      keyProfile = new Array(12).fill(0)
      soundFrames = 0
    },
  }
}
