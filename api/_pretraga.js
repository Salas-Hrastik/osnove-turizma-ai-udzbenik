import knjiga from './_knjiga.js'

// Leksička pretraga punog teksta knjige (BM25). Hrvatski se padeži ublažavaju
// skraćivanjem riječi na korijen, pa nije potrebna vanjska usluga ni baza.
const K1 = 1.4
const B = 0.7
const ZAUSTAVNE = new Set(`ako ali bez biti bila bile bili bilo bio bude budu dakle dok gdje hoce hocu ili imaju ima iza jer jesu jesam jest kada kako kao kod koja koje kojem koji kojih kojim koju koliko kroz mene mogu moze moj molim mora moraju nad nakon nam nas nego neka neki nema nije nisu njega njezin njih oko onda ono ovaj ove ovo ovu pod pojam prema prije pri sam samo sto sta sve svi svoj taj tako tebe tek ti to toga tome tko treba tu uz vam vas vec vise vrlo zasto zbog znaci objasni objasnite objasnjenje navedi navedite reci recite opisi opisite pitanje primjer udzbenik udzbeniku knjiga knjizi cjelina cjelini poglavlje poglavlju`.split(' '))

export function korijeni(tekst) {
  return String(tekst || '').toLocaleLowerCase('hr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
    .split(/[^a-z0-9]+/)
    .filter((rijec) => rijec.length > 2 && !ZAUSTAVNE.has(rijec))
    .map((rijec) => (/^\d/.test(rijec) ? rijec : rijec.length > 8 ? rijec.slice(0, 7) : rijec.length > 5 ? rijec.slice(0, rijec.length - 2) : rijec.length > 4 ? rijec.slice(0, 4) : rijec))
}

let indeks
function pripremi() {
  if (indeks) return indeks
  const dokumenti = knjiga.map((odlomak) => {
    const ucestalost = new Map()
    // Naslov vrijedi više jer najbolje opisuje temu odlomka.
    const rijeci = [...korijeni(odlomak.t), ...korijeni(odlomak.n), ...korijeni(odlomak.n)]
    for (const rijec of rijeci) ucestalost.set(rijec, (ucestalost.get(rijec) || 0) + 1)
    return { odlomak, ucestalost, duljina: rijeci.length }
  })
  const uDokumenata = new Map()
  for (const { ucestalost } of dokumenti) for (const rijec of ucestalost.keys()) uDokumenata.set(rijec, (uDokumenata.get(rijec) || 0) + 1)
  indeks = { dokumenti, uDokumenata, prosjek: dokumenti.reduce((zbroj, d) => zbroj + d.duljina, 0) / dokumenti.length }
  return indeks
}

/** Vraća najrelevantnije odlomke; `prethodno` je ranije pitanje, za nastavke poput „a zašto?”. */
export function pretrazi(pitanje, { cjelina = null, samoCjelina = false, izuzmiCjelinu = false, prethodno = '', najvise = 8 } = {}) {
  const { dokumenti, uDokumenata, prosjek } = pripremi()
  const tezine = new Map()
  for (const rijec of korijeni(prethodno)) tezine.set(rijec, 0.35)
  for (const rijec of korijeni(pitanje)) tezine.set(rijec, 1)
  return dokumenti
    .filter(({ odlomak }) => (samoCjelina ? odlomak.c === cjelina : izuzmiCjelinu ? odlomak.c !== cjelina : true))
    .map(({ odlomak, ucestalost, duljina }) => {
      let ocjena = 0
      for (const [rijec, tezina] of tezine) {
        const f = ucestalost.get(rijec)
        if (!f) continue
        const n = uDokumenata.get(rijec)
        ocjena += tezina * Math.log(1 + (dokumenti.length - n + 0.5) / (n + 0.5)) * (f * (K1 + 1)) / (f + K1 * (1 - B + B * duljina / prosjek))
      }
      // Zadaci i predgovor ponavljaju pojmove, ali ih ne objašnjavaju.
      if (/Pitanja i zadaci|^PREDGOVOR/.test(odlomak.n)) ocjena *= 0.6
      if (!samoCjelina && cjelina && odlomak.c === cjelina) ocjena *= 1.1
      return { odlomak, ocjena }
    })
    .filter(({ ocjena }) => ocjena > 0)
    .sort((a, b) => b.ocjena - a.ocjena)
    .slice(0, najvise)
    .map(({ odlomak, ocjena }) => ({ ...odlomak, ocjena }))
}

export function ispisi(odlomci) {
  return odlomci.map((o) => `[${o.c ? `Cjelina ${o.c} · ` : ''}${o.n} · str. ${o.s}]\n${o.t}`).join('\n\n')
}

export function tekstCjeline(cjelina, najviseZnakova) {
  return ispisi(knjiga.filter((o) => o.c === cjelina)).slice(0, najviseZnakova)
}

export function sadrzajKnjige() {
  const cjeline = new Map()
  for (const { c, n } of knjiga) {
    if (!c) continue
    const naslov = n.split(' › ')[0]
    if (!/^\d+\.\d/.test(naslov)) continue
    if (!cjeline.has(c)) cjeline.set(c, new Set())
    cjeline.get(c).add(naslov)
  }
  return [...cjeline].map(([c, naslovi]) => `Cjelina ${c}: ${[...naslovi].join('; ')}`).join('\n')
}
