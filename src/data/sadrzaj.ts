import type { ChapterContent, ChapterSummary } from '../types'

/**
 * Sadržaj cjelina ne ulazi u javne JavaScript datoteke, nego u /sadrzaj/knjiga.json
 * koji middleware poslužuje samo uz valjan pristup. main.tsx ga učitava prije
 * prikaza aplikacije, pa su ove vrijednosti popunjene čim se ona pokrene.
 */
interface Sadrzaj {
  book: { title: string; author: string; publisher: string; canonicalVersion: string; canonicalDate: string }
  chapters: ChapterSummary[]
  chapterContents: Partial<Record<number, ChapterContent>>
}

export let book: Sadrzaj['book']
export let chapters: Sadrzaj['chapters'] = []
export let chapterContents: Sadrzaj['chapterContents'] = {}

export const SADRZAJ_URL = '/sadrzaj/knjiga.json'

export async function ucitajSadrzaj() {
  const odgovor = await fetch(SADRZAJ_URL, { credentials: 'same-origin' })
  // Istekao pristup: middleware preusmjerava na aktivaciju, koja nije JSON.
  if (odgovor.redirected || !(odgovor.headers.get('content-type') || '').includes('json')) return 'bez-pristupa' as const
  if (!odgovor.ok) throw new Error(`Sadržaj nije dostupan (${odgovor.status}).`)
  const podaci = await odgovor.json() as Sadrzaj
  book = podaci.book
  chapters = podaci.chapters
  chapterContents = podaci.chapterContents
  return 'ucitano' as const
}
