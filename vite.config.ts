import { defineConfig, runnerImport, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

const PUTANJA = 'sadrzaj/knjiga.json'

/**
 * Sadržaj cjelina iz src/data/book.ts izdaje kao /sadrzaj/knjiga.json. Mapa
 * assets/ javno je dostupna, a ova putanja prolazi kroz provjeru pristupa.
 */
function zasticeniSadrzaj(): Plugin {
  const izradi = async () => {
    const { module } = await runnerImport<Record<'book' | 'chapters' | 'chapterContents', unknown>>('./src/data/book.ts')
    return JSON.stringify({ book: module.book, chapters: module.chapters, chapterContents: module.chapterContents })
  }
  return {
    name: 'zasticeni-sadrzaj',
    configureServer(server) {
      server.middlewares.use(`/${PUTANJA}`, async (_zahtjev, odgovor) => {
        odgovor.setHeader('content-type', 'application/json; charset=utf-8')
        odgovor.end(await izradi())
      })
    },
    async generateBundle() {
      this.emitFile({ type: 'asset', fileName: PUTANJA, source: await izradi() })
    },
  }
}

export default defineConfig({
  plugins: [react(), zasticeniSadrzaj()],
})
