// Provjerava ima li svaki komentar trajnu snimku i odgovara li ona sadašnjem tekstu.
// Nakon ponovnog snimanja: node scripts/provjeri-snimke.mjs --zapisi
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { naracije } from '../api/_naracija.js'

const POPIS = 'api/_naracije/snimke.json'
const stari = existsSync(POPIS) ? JSON.parse(readFileSync(POPIS, 'utf8')) : {}
const novi = {}
const nedostaje = []
let ukupno = 0
for (const [cjelina, tekstovi] of Object.entries(naracije)) {
  tekstovi.forEach((tekst, index) => {
    const slajd = `${cjelina}/${index + 1}`
    const snimka = `public/media/naracija/${slajd}.mp3`
    ukupno += 1
    const otisak = createHash('sha1').update(tekst).digest('hex').slice(0, 12)
    if (!existsSync(snimka) || statSync(snimka).size < 20000) nedostaje.push(`${slajd} (nema snimke)`)
    else novi[slajd] = otisak
    if (novi[slajd] && !process.argv.includes('--zapisi') && stari[slajd] !== otisak) nedostaje.push(`${slajd} (tekst je promijenjen)`)
  })
}
console.log(`Komentara: ${ukupno}; za snimiti: ${nedostaje.length}`)
if (process.argv.includes('--zapisi')) writeFileSync(POPIS, JSON.stringify(novi, null, 1) + '\n')
if (nedostaje.length) { console.error(nedostaje.join('\n')); process.exit(1) }
