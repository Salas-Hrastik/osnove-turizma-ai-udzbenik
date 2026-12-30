import { hasValidAiedukaAccess } from './_aieduka-access.js'
import { tekstCjeline, pretrazi, ispisi } from './_pretraga.js'

const MAX_CONTEXT = 60000
// Puni tekst najdulje cjeline ima oko 17.000 znakova.
const MAX_CHAPTER_TEXT = 20000
const MAX_SDP = 200000
const DEFAULT_MODEL = 'gpt-realtime-2.1'
const DEFAULT_VOICE = 'marin'
const ROUTE_VERSION = '2026-12-30.1'

function deploymentInfo() {
  return {
    branch: process.env.VERCEL_GIT_COMMIT_REF || null,
    commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || null,
  }
}

function parseBody(request) {
  if (typeof request.body !== 'string') return request.body
  try {
    return JSON.parse(request.body)
  } catch {
    return null
  }
}

function sessionInstructions(context, scopeLabel) {
  return `Ti si glasovni AI vodič hrvatskog sveučilišnog udžbenika „Osnove turizma i ugostiteljstva”.
Govori isključivo hrvatski, prirodno, smireno i razgovorno, kao iskusan sveučilišni nastavnik u živom dijalogu.
Odgovori odmah na pitanje i prilagodi duljinu složenosti pitanja. Dovrši započetu misao i rečenicu; nemoj umjetno stati nakon nekoliko rečenica.
Nemoj čitati naslove, oznake, zvjezdice, popise ni tehničke podatke. Odgovori upravo na PREPOZNATO PITANJE, ne na drukčiju interpretaciju.
Razgovor je dvosmjeran: nakon odgovora prepusti riječ korisniku. Ako korisnik progovori dok govoriš, odmah prestani i poslušaj novi govorni potez.
Ako korisnik kaže „nastavi”, „dalje” ili slično nakon prekida, nastavi točno od posljednje izgovorene misli bez ponavljanja uvoda ili već izrečenih dijelova.
Odgovor temelji isključivo na dopuštenim izvorima u nastavku. Ne koristi opće znanje i ne izmišljaj.
Razlikuj kanonski tekst od uredničkog ili istraživačkog dodatka. Ako izvori nisu dovoljni, to kratko i jasno reci.
Ako odabrana cjelina ne daje dovoljno podloge, a odgovor je u dijelu DRUGA CJELINA, odgovori i obvezno izgovori njezin broj i naziv izvornog odjeljka. Ne tvrdi da druga cjelina pripada aktualnoj. Ako ni drugi izvori nisu dovoljni, reci to.
Ne govori o API-ju, modelu, kontekstu ni tehničkoj pozadini.

ODABRANI OPSEG: ${scopeLabel}

DOPUŠTENI IZVORI:
${context}`
}

function examInstructions() {
  return `Ti si glas završne provjere hrvatskog sveučilišnog udžbenika „Osnove turizma i ugostiteljstva”.
Ne vodi ispit samostalno. Nikada ne odgovaraj na postavljeno pitanje, nikada ne glumi studenta i nikada ne izmišljaj sljedeći korak.
Govori isključivo hrvatski, prirodno, smireno i razgovorno. U svakom zahtjevu klijenta izgovori samo tekst označen između <govor> i </govor>, bez dodavanja, parafraziranja, odgovora, objašnjenja ili ocjene. Nakon toga odmah prestani govoriti i čekaj sljedeći zahtjev klijenta.
Ne čitaj oznake, zvjezdice, tehničke podatke ni transkript. Ne spominji API, model ili tehničku pozadinu.
Ako student progovori dok govoriš, odmah prepusti riječ. Sadržajna procjena i slijed pitanja kontroliraju se odvojeno.
U sesiji ne dobivaš očekivane odgovore niti sadržaj za samostalno odgovaranje.`
}

function openAiError(status) {
  if (status === 401) return 'OpenAI API ključ za glasovni razgovor nije valjan.'
  if (status === 403) return 'OpenAI projekt nema pristup Realtime modelu.'
  if (status === 404) return 'Odabrani Realtime model nije dostupan.'
  if (status === 429) return 'Dosegnuto je trenutačno ograničenje glasovne AI usluge.'
  return `Glasovnu sesiju trenutačno nije moguće otvoriti (${status}).`
}

export default async function handler(request, response) {
  if (!hasValidAiedukaAccess(request)) {
    return response.status(401).json({ error: 'Za korištenje platforme potreban je aktivan pristup.' })
  }
  const apiKey = process.env.OPENAI_API_KEY
  const model = (process.env.OPENAI_REALTIME_MODEL === 'gpt-realtime-2.1' || process.env.OPENAI_REALTIME_MODEL === 'gpt-realtime-2.1-mini') ? process.env.OPENAI_REALTIME_MODEL : 'gpt-realtime-2.1'
  const voice = DEFAULT_VOICE

  if (request.method === 'GET') {
    return response.status(200).json({
      status: 'ok',
      configured: Boolean(apiKey),
      model,
      voice,
      routeVersion: ROUTE_VERSION,
      deployment: deploymentInfo(),
    })
  }
  if (request.method !== 'POST') {
    response.setHeader('allow', 'GET, POST')
    return response.status(405).json({ error: 'Dopušteni su GET i POST zahtjevi.' })
  }
  if (!apiKey) {
    return response.status(503).json({ error: 'Prirodni glasovni razgovor još nije konfiguriran na poslužitelju.' })
  }

  const body = parseBody(request)
  if (!body) return response.status(400).json({ error: 'Tijelo zahtjeva nije ispravan JSON.' })

  if (body.action === 'search') {
    const question = String(body.question || '').trim().slice(0,700)
    const cjelina = Number.parseInt(body.chapterId,10)
    const prethodno = String(body.previous || '').slice(0,700)
    if (!question || !Number.isInteger(cjelina)) return response.status(400).json({error:'Nedostaje pitanje ili cjelina.'})
    const local = pretrazi(question,{cjelina,samoCjelina:true,prethodno,najvise:5})
    const other = pretrazi(question,{cjelina,izuzmiCjelinu:true,prethodno,najvise:3})
    return response.status(200).json({evidence:'ODABRANA CJELINA:\n'+(ispisi(local)||'Nema odgovarajućih odlomaka.')+'\n\nDRUGA CJELINA (koristi samo ako lokalna nije dovoljna):\n'+(ispisi(other)||'Nema odgovarajućih odlomaka.')})
  }
  const sdp = String(body.sdp || '').slice(0, MAX_SDP)
  const chapterId = Number.parseInt(body.chapterId, 10) || null
  const chapterText = body.examMode !== true && body.scope === 'chapter' && chapterId ? tekstCjeline(chapterId, MAX_CHAPTER_TEXT) : ''
  const context = [String(body.context || '').slice(0, MAX_CONTEXT), chapterText && `PUNI TEKST CJELINE IZ KNJIGE:\n${chapterText}`].filter(Boolean).join('\n\n')
  const scopeLabel = String(body.scopeLabel || 'Odabrani dio udžbenika').slice(0, 160)
  const examMode = body.examMode === true
  if (!sdp.startsWith('v=0') || !sdp.includes('m=audio')) {
    return response.status(400).json({ error: 'Preglednik nije poslao valjanu glasovnu vezu.' })
  }
  if (!context.trim()) return response.status(400).json({ error: 'Nedostaje odabrani izvor udžbenika.' })

  const session = {
    type: 'realtime',
    model,
    instructions: examMode ? examInstructions() : sessionInstructions(context, scopeLabel),
    output_modalities: ['audio'],
    // Veći prostor sprječava prekid govora usred odgovora; same upute i dalje
    // drže odgovor razgovornim i primjerenim pitanju.
    max_output_tokens: 900,
    audio: {
      input: {
        // Ugrađeni laptop mikrofon ponaša se kao udaljeni izvor. Filtriranje
        // prije VAD-a smanjuje lažne prekide od zvučnika i pozadinske buke.
        noise_reduction: { type: 'far_field' },
        transcription: { model: 'gpt-realtime-whisper', language: 'hr', delay: 'low' },
        turn_detection: {
          type: 'server_vad',
          threshold: examMode ? 0.72 : 0.56,
          prefix_padding_ms: 300,
          // U ispitu prirodne kratke stanke unutar odgovora nisu završetak
          // govornog poteza. Aplikacija tek nakon dovršenog segmenta zasebno
          // mjeri vrijeme do pomoći i potvrde završetka.
          silence_duration_ms: examMode ? 1500 : 900,
          create_response: false,
          interrupt_response: true,
        },
      },
      output: { voice, speed: 1 },
    },
  }

  const form = new FormData()
  form.set('sdp', sdp)
  form.set('session', JSON.stringify(session))

  try {
    const upstream = await fetch('https://api.openai.com/v1/realtime/calls', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
      signal: AbortSignal.timeout(30000),
    })
    const answer = await upstream.text()
    if (!upstream.ok) {
      console.error('OpenAI Realtime session failed', {
        status: upstream.status,
        model,
        deployment: deploymentInfo(),
        detail: answer.slice(0, 500),
      })
      return response.status(upstream.status).json({ error: openAiError(upstream.status) })
    }

    response.setHeader('content-type', 'application/sdp')
    response.setHeader('cache-control', 'no-store')
    return response.status(200).send(answer)
  } catch (error) {
    const timedOut = error instanceof Error && error.name === 'TimeoutError'
    const message = timedOut
      ? 'Glasovna AI usluga nije odgovorila unutar 30 sekundi.'
      : 'Glasovnu sesiju trenutačno nije moguće otvoriti.'
    console.error('OpenAI Realtime connection failed', { message, model, deployment: deploymentInfo() })
    return response.status(502).json({ error: message })
  }
}
