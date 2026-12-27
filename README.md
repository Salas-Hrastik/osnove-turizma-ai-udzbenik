# Osnove turizma i ugostiteljstva — AI udžbenik

Samostalna studentska platforma temeljena na kanonskom izvoru 1.0 autora prof. dr. sc. Drage Ružića.

## Trenutačni opseg

- konfigurabilni profil knjige s 11 sadržajnih cjelina i 12. cjelinom za završni usmeni razgovor
- stručni dodatak u cjelini 19: stanje turizma u Hrvatskoj prema istraživanju TOMAS Hrvatska 2025./2026. (Institut za turizam), s dva videa i tri prezentacije s tumačenjima slajdova (`src/data/tomasChapter.ts`, mediji u `public/media/tomas`)
- generičko sučelje cjeline s načinima rada Razgovaraj, Prouči, Gledaj i slušaj, Vježbaj i Provjeri
- puna obrada cjeline 1 kroz četiri proširena nastavna koraka, ishode, službene pokazatelje, primijenjeni zadatak i urednički dodatak
- deset istodobno vidljivih kartica te provjera s osam pitanja i objašnjenjima po cjelini
- aktivan zasebni multimedijski paket cjeline 1: audio, video i prezentacija s 11 interpretiranih slajdova
- aktivan pisani razgovor i prirodni OpenAI Realtime usmeni razgovor s izborom opsega od teme do cijeloga udžbenika
- završna usmena provjera s pet nasumičnih pitanja iz različitih prethodnih cjelina, sugestivnom pomoći, nevidljivim zapisnikom i neobvezujućim algoritamskim prijedlogom ocjene
- jasna razlika između kanonskog teksta i budućih izvedenih ili uredničkih slojeva
- bez ovisnosti o drugim projektima, bazama i medijskim spremnicima

## Kako radi AI vodič

Pisani vodič (`api/chat.js`) za svako pitanje pretražuje puni tekst knjige (`api/_pretraga.js`) i modelu šalje odgovarajuće odlomke s tiskanom stranicom. Usmeni vodič za opseg „Cijela cjelina” dobiva puni tekst cjeline, a za cijeli udžbenik sažeti pregled.

Nakon izmjene kanonskog dokumenta ponovno izradite indeks: `python3 scripts/izradi-indeks.py`.

## Zaštita sadržaja i napredak

- Sadržaj cjelina uređuje se u `src/data/book.ts`, a pri izgradnji izlazi kao `/sadrzaj/knjiga.json`, koji middleware poslužuje samo uz valjan pristup. Aplikacija ga smije čitati samo preko `src/data/sadrzaj.ts`; izravan uvoz iz `book.ts` vratio bi sadržaj u javne datoteke. Pravilo provjerava `npm run provjeri-zastitu` nakon izgradnje.
- Napredak studenta (`src/napredak.ts`) čuva se samo u njegovu pregledniku.

## Lokalni razvoj

```bash
npm install
npm run dev
```

## Provjera

```bash
npm run check
npm run build
npm run provjeri-zastitu
```

Projekt je u razvojnoj fazi. Grana `main` ostaje produkcijska, a aktivni razvoj odvija se na grani `develop`.
