#!/usr/bin/env python3
"""Izrađuje api/_knjiga.js: puni tekst knjige podijeljen na odlomke za AI vodiča.

Pokreni nakon svake izmjene kanonskog dokumenta:
    pip install python-docx
    python3 scripts/izradi-indeks.py
Potrebni su i LibreOffice (soffice) i pdftotext, radi tiskanih brojeva stranica.
"""
import json, re, subprocess, tempfile
from pathlib import Path
import docx
from docx.table import Table
from docx.text.paragraph import Paragraph

ROOT = Path(__file__).resolve().parent.parent
IZVOR = ROOT / 'public/dokumenti/osnove-turizma-i-ugostiteljstva-kanonski-tekst-v1.1.docx'
CILJ = ROOT / 'api/_knjiga.js'
NAJVISE = 1300  # znakova po odlomku
PRESKOCI = ('preporučeno daljnje čitanje', 'popis literature', 'dodatak c', 'dodatak d', 'dodatak e', 'mapiranje ishoda')

def cist(s): return re.sub(r'\s+', ' ', s).strip()
def kljuc(s): return re.sub(r'[^0-9a-zčćđšž]', '', s.lower())

with tempfile.TemporaryDirectory() as t:
    subprocess.run(['soffice', '--headless', '--convert-to', 'pdf', '--outdir', t, str(IZVOR)], check=True, capture_output=True)
    pdf = next(Path(t).glob('*.pdf'))
    stranice = [kljuc(p) for p in subprocess.run(['pdftotext', '-layout', str(pdf), '-'], check=True, capture_output=True, text=True).stdout.split('\f')]

dok = docx.Document(str(IZVOR))
odlomci, cjelina, putanja, poc = [], 0, {}, 8  # sadržaj na početku se preskače
preskoci, zapoceto, preskoci_razina = False, False, 0
medjuspremnik, duljina = [], 0
str_odl = 0

def stranica(tekst):
    """Tiskani broj stranice: traži početak odlomka od posljednje poznate stranice nadalje."""
    global poc
    k = kljuc(tekst)[:45]
    if len(k) >= 12:
        for i in range(poc, min(len(stranice), poc + 12)):
            if k in stranice[i]:
                poc = i
                break
    return poc  # PDF-stranica (od 1) = indeks + 1; tiskani broj = PDF-stranica - 1

def isprazni():
    global medjuspremnik, duljina
    if medjuspremnik and sum(map(len, medjuspremnik)) > 40:
        naslov = [putanja[r] for r in sorted(putanja) if r > 1]
        odlomci.append({'c': cjelina, 'n': ' › '.join(naslov) or putanja.get(1, ''), 's': str_odl, 't': '\n'.join(medjuspremnik)})
    medjuspremnik, duljina = [], 0

def dodaj(tekst):
    global duljina, str_odl
    if duljina and duljina + len(tekst) > NAJVISE: isprazni()
    if not medjuspremnik: str_odl = stranica(tekst)
    else: stranica(tekst)
    medjuspremnik.append(tekst); duljina += len(tekst)

for el in dok.element.body.iterchildren():
    if el.tag.endswith('}p'):
        p = Paragraph(el, dok); tekst = cist(p.text)
        if not tekst: continue
        m = re.match(r'Heading (\d)', p.style.name)
        if m:
            isprazni(); r = int(m[1])
            pog = re.match(r'POGLAVLJE (\d+):', tekst)
            if r == 1:
                zapoceto = zapoceto or tekst.startswith('PREDGOVOR')
                cjelina = int(pog[1]) if pog else 0
            sel = re.match(r'11\.(\d) ', tekst)
            if r == 2 and sel: cjelina = 10 + int(sel[1]) if int(sel[1]) <= 7 else 11
            if preskoci and r <= preskoci_razina: preskoci = False
            if tekst.lower().startswith(PRESKOCI): preskoci, preskoci_razina = True, r
            putanja = {k: v for k, v in putanja.items() if k < r}; putanja[r] = tekst
            stranica(tekst)
            continue
        if zapoceto and not preskoci: dodaj(tekst)
    elif el.tag.endswith('}tbl') and zapoceto and not preskoci:
        for red in Table(el, dok).rows:
            celije = []
            for c in red.cells:
                v = cist(c.text)
                if not celije or celije[-1] != v: celije.append(v)
            if any(celije): dodaj(' | '.join(celije))
isprazni()

CILJ.write_text('// Generirano: scripts/izradi-indeks.py — ne uređivati ručno.\n// c = cjelina (0 = izvan cjelina), n = naslov, s = tiskana stranica, t = tekst\nexport default '
    + json.dumps(odlomci, ensure_ascii=False, separators=(',', ':')).replace('},{', '},\n{') + '\n', encoding='utf-8')
print(len(odlomci), 'odlomaka,', sum(len(o['t'].split()) for o in odlomci), 'riječi,', CILJ.stat().st_size // 1024, 'KB')
