import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const PDFJS_DIR = fileURLToPath(new URL('./node_modules/pdfjs-dist/', import.meta.url))
const PDFJS_FOLDERS = ['cmaps', 'standard_fonts', 'wasm', 'iccs']

/** 교재 PDF 표시에 필요한 글꼴·이미지 해독 파일을 /pdfjs/ 아래로 내보낸다 */
function pdfjsAssets() {
  return {
    name: 'pdfjs-assets',
    configureServer(server) {
      server.middlewares.use('/pdfjs/', (req, res, next) => {
        const match = /^\/?([a-z_]+)\/([\w.-]+)$/.exec((req.url || '').split('?')[0])
        const file = match && PDFJS_FOLDERS.includes(match[1]) ? `${PDFJS_DIR}${match[1]}/${match[2]}` : ''
        if (!file || !existsSync(file)) return next()
        const type = file.endsWith('.wasm') ? 'application/wasm' : file.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'
        res.setHeader('Content-Type', type)
        res.end(readFileSync(file))
      })
    },
    generateBundle() {
      for (const folder of PDFJS_FOLDERS) {
        for (const name of readdirSync(PDFJS_DIR + folder)) {
          this.emitFile({ type: 'asset', fileName: `pdfjs/${folder}/${name}`, source: readFileSync(`${PDFJS_DIR}${folder}/${name}`) })
        }
      }
    },
  }
}

// GitHub Pages 배포 빌드만 /eguitar/ base, 로컬 개발은 /
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/eguitar/' : '/',
  plugins: [react(), tailwindcss(), pdfjsAssets()],
}))
