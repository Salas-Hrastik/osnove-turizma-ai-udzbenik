import WebSocket from 'ws'
import { createHash } from 'node:crypto'
import { hasValidAiedukaAccess } from './_aieduka-access.js'
import { VERZIJA, naracije } from './_naracija.js'
import snimke from './_naracije/snimke.json' with { type: 'json' }

// Služi samo za snimanje novih ili promijenjenih komentara: slušatelji dobivaju
// gotove snimke iz public/media/naracija, bez poziva OpenAI-ju.
// OpenAI gasi modele za /v1/audio/speech (gpt-4o-mini-tts) 6. siječnja 2027.,
// pa se naracija čita modelom za glasovni razgovor preko Realtime API-ja.
const DEFAULT_MODEL = 'gpt-realtime-2.1-mini'
const DEFAULT_VOICE = 'marin'
const UZORAKA = 24000
const ROK = 75000
const NAJMANJA_PODUDARNOST = 0.8

export const config = { maxDuration: 170 }

const UPUTE = `Ti si profesionalni hrvatski narator sveučilišnog udžbenika.
Pročitaj naglas točno tekst između oznaka <govor> i </govor>, od prve do posljednje riječi. Ništa ne dodaj, ne izostavi, ne sažmi i ne komentiraj. Oznake ne čitaj.
Govori standardnim hrvatskim jezikom, tečno i prirodno, s ispravnim hrvatskim naglascima i izgovorom glasova č, ć, đ, š i ž, bez stranog naglaska.
Ton je topao, smiren i uvjerljiv, kao kod iskusnog sveučilišnog nastavnika. Tempo je umjeren, s kratkim predahom između rečenica.
Nakon posljednje riječi odmah završi.`

const rijeci = (tekst) => tekst.toLocaleLowerCase('hr').match(/\p{L}+/gu) || []

/** Udio riječi zadanog teksta koje su izgovorene istim redom (najdulji zajednički podniz). */
export function podudarnost(zadano, izgovoreno) {
  const a = rijeci(zadano)
  const b = rijeci(izgovoreno)
  let red = new Array(b.length + 1).fill(0)
  for (const rijec of a) {
    const novi = [0]
    for (let j = 1; j <= b.length; j++) novi[j] = rijec === b[j - 1] ? red[j - 1] + 1 : Math.max(red[j], novi[j - 1])
    red = novi
  }
  return red[b.length] / Math.max(a.length, b.length, 1)
}

function uWav(pcm) {
  const zaglavlje = Buffer.alloc(44)
  zaglavlje.write('RIFF', 0)
  zaglavlje.writeUInt32LE(36 + pcm.length, 4)
  zaglavlje.write('WAVEfmt ', 8)
  zaglavlje.writeUInt32LE(16, 16)
  zaglavlje.writeUInt16LE(1, 20)
  zaglavlje.writeUInt16LE(1, 22)
  zaglavlje.writeUInt32LE(UZORAKA, 24)
  zaglavlje.writeUInt32LE(UZORAKA * 2, 28)
  zaglavlje.writeUInt16LE(2, 32)
  zaglavlje.writeUInt16LE(16, 34)
  zaglavlje.write('data', 36)
  zaglavlje.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([zaglavlje, pcm])
}

function izgovori(tekst, { apiKey, model, voice }) {
  return new Promise((resolve, reject) => {
    const adresa = process.env.OPENAI_REALTIME_WS_URL || 'wss://api.openai.com/v1/realtime'
    const veza = new WebSocket(`${adresa}?model=${encodeURIComponent(model)}`, { headers: { Authorization: `Bearer ${apiKey}` } })
    const dijelovi = []
    let izgovoreno = ''
    const zavrsi = (posao, vrijednost) => {
      clearTimeout(rok)
      veza.close()
      posao(vrijednost)
    }
    const rok = setTimeout(() => zavrsi(reject, new Error('isteklo vrijeme')), ROK)
    const posalji = (dogadaj) => veza.send(JSON.stringify(dogadaj))

    veza.on('error', (greska) => zavrsi(reject, greska))
    veza.on('close', () => zavrsi(reject, new Error('veza zatvorena prije kraja')))
    veza.on('message', (poruka) => {
      const dogadaj = JSON.parse(poruka.toString())
      if (dogadaj.type === 'session.created') {
        posalji({
          type: 'session.update',
          session: {
            type: 'realtime',
            model,
            output_modalities: ['audio'],
            audio: { output: { format: { type: 'audio/pcm', rate: UZORAKA }, voice } },
            instructions: UPUTE,
          },
        })
      } else if (dogadaj.type === 'session.updated') {
        posalji({ type: 'conversation.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text: `<govor>${tekst}</govor>` }] } })
        posalji({ type: 'response.create' })
      } else if (dogadaj.type === 'response.output_audio.delta') {
        dijelovi.push(Buffer.from(dogadaj.delta, 'base64'))
      } else if (dogadaj.type === 'response.output_audio_transcript.done') {
        izgovoreno += ` ${dogadaj.transcript}`
      } else if (dogadaj.type === 'response.done') {
        const { status, status_details: detalji } = dogadaj.response
        if (status !== 'completed' || !dijelovi.length) zavrsi(reject, new Error(`odgovor ${status}: ${JSON.stringify(detalji?.error || detalji?.reason || '')}`))
        else zavrsi(resolve, { pcm: Buffer.concat(dijelovi), izgovoreno })
      } else if (dogadaj.type === 'error') {
        zavrsi(reject, new Error(dogadaj.error?.message || 'nepoznata greška'))
      }
    })
  })
}

export default async function handler(request, response) {
  if (!hasValidAiedukaAccess(request)) {
    return response.status(401).json({ error: 'Za korištenje platforme potreban je aktivan pristup.' })
  }
  if (request.method !== 'GET') {
    response.setHeader('allow', 'GET')
    return response.status(405).json({ error: 'Dopušten je samo GET zahtjev.' })
  }
  // Prihvaća se samo točna adresa, pa dodatni parametri ne mogu zaobići
  // predmemoriju i bez potrebe trošiti OpenAI račun.
  const upit = new URL(request.url, 'http://localhost').search
  const [, cjelina, slajd] = upit.match(/^\?cjelina=(\d{1,2}(?:-\d)?)&slajd=(\d{1,2})&v=\d+$/) || []
  const tekst = upit.endsWith(`&v=${VERZIJA}`) ? naracije[cjelina]?.[Number(slajd) - 1] : undefined
  if (!tekst) return response.status(400).json({ error: 'Za ovaj slajd nema naracije.' })

  // Legacy API links must serve the existing versioned MP3, not synthesize it.
  // Authorization was checked above; the static media route is also protected.
  const snimka = snimke[`${cjelina}/${slajd}`]
  if (typeof snimka === 'string' && snimka === createHash('sha1').update(tekst).digest('hex').slice(0, 12)) {
    response.setHeader('Location', `/media/naracija/${cjelina}/${slajd}.mp3?v=${snimka}`)
    response.setHeader('Cache-Control', 'private, max-age=3600')
    response.setHeader('X-Narration-Source', 'recorded-mp3')
    return response.status(307).end()
  }

  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) return response.status(503).json({ error: 'Glasovna naracija još nije konfigurirana na poslužitelju.' })
  const postavke = {
    apiKey,
    model: DEFAULT_MODEL,
    voice: DEFAULT_VOICE,
  }

  // Model govor stvara, a ne samo čita, pa se izgovoreno uspoređuje sa zadanim tekstom.
  for (let pokusaj = 1; pokusaj <= 2; pokusaj++) {
    try {
      const { pcm, izgovoreno } = await izgovori(tekst, postavke)
      const omjer = podudarnost(tekst, izgovoreno)
      if (omjer >= NAJMANJA_PODUDARNOST) {
        const zvuk = uWav(pcm)
        response.setHeader('content-type', 'audio/wav')
        response.setHeader('content-length', String(zvuk.length))
        // Middleware provjerava pristup prije Vercelove predmemorije.
        response.setHeader('cache-control', 'max-age=604800, s-maxage=31536000')
        return response.status(200).send(zvuk)
      }
      console.error(`Naracija ${cjelina}/${slajd}: podudarnost ${omjer.toFixed(2)}, pokušaj ${pokusaj}`)
    } catch (greska) {
      console.error(`Naracija ${cjelina}/${slajd}, pokušaj ${pokusaj}:`, greska.message)
    }
  }
  return response.status(502).json({ error: 'Naraciju trenutačno nije moguće pripremiti. Pokušajte ponovno.' })
}
