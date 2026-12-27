import { useSyncExternalStore } from 'react'
import type { Mode } from './types'

/** Napredak se čuva samo u pregledniku studenta; ništa se ne šalje na poslužitelj. */
export interface RezultatKviza { najbolji: number; ukupno: number; datum: string }
export interface Napredak {
  zadnje: { cjelina: number; nacin: Mode } | null
  posjeceno: Record<number, Mode[]>
  kviz: Record<number, RezultatKviza>
  /** Nedovršeni kviz: odgovori po tekstu pitanja, da izmjena pitanja ne pomiješa odgovore. */
  odgovori: Record<number, Record<string, number>>
}

const KLJUC = 'osnove-turizma.napredak.v1'
export const PRAG_USVOJENOSTI = 0.75
const prazno = (): Napredak => ({ zadnje: null, posjeceno: {}, kviz: {}, odgovori: {} })

function procitaj(): Napredak {
  try {
    const zapis = JSON.parse(localStorage.getItem(KLJUC) || 'null')
    return zapis && typeof zapis === 'object' ? { ...prazno(), ...zapis } : prazno()
  } catch {
    return prazno()
  }
}

let stanje = procitaj()
const slusatelji = new Set<() => void>()

function postavi(novo: Napredak) {
  stanje = novo
  try { localStorage.setItem(KLJUC, JSON.stringify(novo)) } catch { /* privatni način: vrijedi do zatvaranja */ }
  slusatelji.forEach((javi) => javi())
}

export function useNapredak() {
  return useSyncExternalStore((javi) => { slusatelji.add(javi); return () => slusatelji.delete(javi) }, () => stanje)
}

export function zabiljeziPosjet(cjelina: number, nacin: Mode) {
  const nacini = stanje.posjeceno[cjelina] ?? []
  if (stanje.zadnje?.cjelina === cjelina && stanje.zadnje.nacin === nacin && nacini.includes(nacin)) return
  postavi({
    ...stanje,
    zadnje: { cjelina, nacin },
    posjeceno: { ...stanje.posjeceno, [cjelina]: nacini.includes(nacin) ? nacini : [...nacini, nacin] },
  })
}

export function spremiOdgovore(cjelina: number, odgovori: Record<string, number>) {
  postavi({ ...stanje, odgovori: { ...stanje.odgovori, [cjelina]: odgovori } })
}

export function spremiRezultat(cjelina: number, bodovi: number, ukupno: number) {
  const prije = stanje.kviz[cjelina]
  const bolji = !prije || bodovi / ukupno >= prije.najbolji / prije.ukupno
  if (bolji) postavi({ ...stanje, kviz: { ...stanje.kviz, [cjelina]: { najbolji: bodovi, ukupno, datum: new Date().toISOString() } } })
}

export function obrisiNapredak() { postavi(prazno()) }

export function jeUsvojeno(rezultat?: RezultatKviza) {
  return Boolean(rezultat && rezultat.najbolji / rezultat.ukupno >= PRAG_USVOJENOSTI)
}
