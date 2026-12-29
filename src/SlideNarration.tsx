import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
// Wait for the newly committed slide image and allow a paint before the perception pause.
function afterSlidePaint(image: HTMLImageElement | null | undefined, callback: () => void) {
  let scheduled = false;
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    window.requestAnimationFrame(() => window.requestAnimationFrame(callback));
  };
  if (image && !image.complete) {
    image.addEventListener("load", schedule, { once: true });
    image.addEventListener("error", schedule, { once: true });
  } else schedule();
}

import { LoaderCircle, Pause, Play, Square } from 'lucide-react'
import type { PresentationSlide } from './types'

const STANKA = 3
// Kratka tišina: Safari dopušta kasniju reprodukciju samo elementu pokrenutom izravno klikom.
const TISINA = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA=='

type Stanje = 'spremno' | 'ucitavanje' | 'svira' | 'pauza' | 'stanka' | 'pregled' | 'kraj' | 'greska'

const natpisi: Record<Stanje, string> = {
  spremno: 'Poslušaj komentar',
  ucitavanje: 'Prekini učitavanje',
  svira: 'Pauziraj',
  pauza: 'Nastavi slušanje',
  stanka: 'Zaustavi prijelaz',
  pregled: 'Zaustavi automatsko pokretanje',
  kraj: 'Poslušaj ponovno',
  greska: 'Pokušaj ponovno',
}

export function SlideNarration({ slides, index, onNext }: { slides: PresentationSlide[]; index: number; onNext: (index: number) => void }) {
  const audio = useRef<HTMLAudioElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const zvukovi = useRef(new Map<string, Promise<string>>())
  const brojac = useRef<number | undefined>(undefined)
  // Slajd na koji je naracija sama prešla; svaka druga promjena slajda prekida slušanje.
  const ocekivani = useRef(index)
  // Raste pri svakom pokretanju ili prekidu, pa zakašnjelo učitavanje ne može zasvirati.
  const zahtjev = useRef(0)
  const [stanje, setStanje] = useState<Stanje>('spremno')
  const [automatski, setAutomatski] = useState(true)
  const [preostalo, setPreostalo] = useState(STANKA)
  const [greska, setGreska] = useState('')
  const naracija = slides[index].narration

  function dohvati(url: string) {
    const postojeci = zvukovi.current.get(url)
    if (postojeci) return postojeci
    const novi = fetch(url, { credentials: 'same-origin' }).then(async (odgovor) => {
      if (!odgovor.ok) {
        const poruka = await odgovor.json().catch(() => null) as { error?: string } | null
        throw new Error(poruka?.error || 'Zvuk se nije mogao učitati.')
      }
      if (!odgovor.headers.get('content-type')?.startsWith('audio/')) throw new Error('Pristup je istekao. Osvježite stranicu i ponovno se prijavite.')
      return URL.createObjectURL(await odgovor.blob())
    })
    zvukovi.current.set(url, novi)
    novi.catch(() => zvukovi.current.delete(url))
    return novi
  }

  function zaustavi() {
    zahtjev.current += 1
    window.clearInterval(brojac.current)
    audio.current?.pause()
  }

  async function pusti(broj: number) {
    const element = audio.current
    const url = slides[broj]?.narration?.url
    if (!element || !url) return
    zaustavi()
    const moj = zahtjev.current
    setStanje('ucitavanje')
    try {
      const izvor = await dohvati(url)
      if (moj !== zahtjev.current) return
      element.src = izvor
      await element.play()
      if (moj !== zahtjev.current) return
      setStanje('svira')
      const sljedeci = slides[broj + 1]?.narration
      if (automatski && sljedeci) void dohvati(sljedeci.url).catch(() => undefined)
    } catch (razlog) {
      if (moj !== zahtjev.current) return
      setGreska(razlog instanceof TypeError || !(razlog instanceof Error) || razlog instanceof DOMException ? 'Zvuk se nije mogao pokrenuti. Provjerite vezu i pokušajte ponovno.' : razlog.message)
      setStanje('greska')
    }
  }

  function zavrsi() {
    if (!automatski || !slides[index + 1]?.narration) {
      setStanje('kraj')
      return
    }
    const pocetak = Date.now()
    setPreostalo(STANKA)
    setStanje('stanka')
    brojac.current = window.setInterval(() => {
      const proslo = Date.now() - pocetak
      if (proslo < STANKA * 1000) {
        setPreostalo(Math.ceil(STANKA - proslo / 1000))
        return
      }
      window.clearInterval(brojac.current)
      ocekivani.current = index + 1
      const moj = zahtjev.current
      flushSync(() => { onNext(index + 1); setStanje('pregled') })
      const image = containerRef.current?.closest('.expanded-presentation')?.querySelector<HTMLImageElement>('.expanded-slide-column img')
      afterSlidePaint(image, () => {
        if (moj !== zahtjev.current) return
        brojac.current = window.setTimeout(() => {
          if (moj === zahtjev.current) void pusti(index + 1)
        }, 1000)
      })
    }, 100)
  }

  function klik() {
    const element = audio.current
    if (!element) return
    if (stanje === 'svira') {
      element.pause()
      setStanje('pauza')
    } else if (stanje === 'pauza') {
      element.play().then(() => setStanje('svira'), () => setStanje('spremno'))
    } else if (stanje === 'ucitavanje' || stanje === 'stanka' || stanje === 'pregled') {
      zaustavi()
      setStanje('spremno')
    } else {
      element.src = TISINA
      void element.play().catch(() => undefined)
      void pusti(index)
    }
  }

  useEffect(() => {
    if (ocekivani.current === index) return
    ocekivani.current = index
    zaustavi()
    setStanje('spremno')
  }, [index])

  useEffect(() => {
    const spremljeni = zvukovi.current
    const element = audio.current
    return () => {
      zahtjev.current += 1
      window.clearInterval(brojac.current)
      element?.pause()
      spremljeni.forEach((zvuk) => void zvuk.then((adresa) => URL.revokeObjectURL(adresa), () => undefined))
      spremljeni.clear()
    }
  }, [])

  if (!naracija) return null
  const zadnji = index === slides.length - 1
  const opis: Record<Stanje, string> = {
    spremno: 'Hrvatski · AI glas Marin',
    ucitavanje: 'Učitavam komentar…',
    svira: 'Hrvatski · AI glas Marin',
    pauza: 'Pauzirano',
    stanka: `Sljedeći slajd za ${preostalo} s`,
    pregled: 'Kratki pregled novog slajda…',
    kraj: zadnji ? 'Prezentacija je završena.' : 'Komentar je završen.',
    greska,
  }
  const Ikona = stanje === 'svira' ? Pause : (stanje === 'stanka' || stanje === 'pregled') ? Square : stanje === 'ucitavanje' ? LoaderCircle : Play

  return <div ref={containerRef} className={`slide-narration ${stanje}`}>
    <button type="button" className="slide-narration-button" onClick={klik}><Ikona aria-hidden="true" /> {natpisi[stanje]}</button>
    <audio ref={audio} preload="none" onEnded={() => { if (stanje === 'svira') zavrsi() }} />
    <label><input type="checkbox" checked={automatski} onChange={(event) => {
      setAutomatski(event.target.checked)
      if (!event.target.checked && (stanje === 'stanka' || stanje === 'pregled')) {
        zaustavi()
        setStanje('kraj')
      }
    }} /> Automatski sljedeći slajd</label>
    <small role="status">{opis[stanje]}</small>
    <details><summary>Tekst usmenog komentara</summary><p>{naracija.text}</p></details>
  </div>
}
