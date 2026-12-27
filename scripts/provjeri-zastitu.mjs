// Nakon izgradnje provjerava da tekst cjelina nije završio u javnoj mapi assets/.
import { readFileSync, readdirSync } from 'node:fs'

const { chapters, chapterContents } = JSON.parse(readFileSync('dist/sadrzaj/knjiga.json', 'utf8'))
const javno = readdirSync('dist/assets').filter((ime) => /\.(js|css)$/.test(ime)).map((ime) => readFileSync(`dist/assets/${ime}`, 'utf8')).join('\n')
const tekstovi = []
const skupi = (vrijednost) => {
  if (typeof vrijednost === 'string') { if (vrijednost.length > 45) tekstovi.push(vrijednost) }
  else if (vrijednost && typeof vrijednost === 'object') Object.values(vrijednost).forEach(skupi)
}
skupi(chapters)
skupi(chapterContents)
const procurilo = tekstovi.filter((tekst) => javno.includes(tekst))
console.log(`Provjereno tekstova: ${tekstovi.length}; u javnim datotekama: ${procurilo.length}`)
if (procurilo.length) { console.error(procurilo.slice(0, 5).join('\n')); process.exit(1) }
