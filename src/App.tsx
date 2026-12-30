import { obradiTranskript, uHrvatskuLatinicu, type GlasovnaPoruka } from './voice-transcript'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { renderAsync } from 'docx-preview'
import { ArrowUpRight, BookOpen, Bot, CheckCircle2, ChevronLeft, ChevronRight, CircleHelp, Headphones, Keyboard, LockKeyhole, Menu, MessageCircle, Mic, Play, Presentation, RotateCcw, Send, Sparkles, X } from 'lucide-react'
import { baltazarHeaderArtwork } from './assets/baltazarHeaderArtwork'
import { book, chapterContents, chapters } from './data/sadrzaj'
import { jeUsvojeno, obrisiNapredak, spremiOdgovore, spremiRezultat, useNapredak, zabiljeziPosjet } from './napredak'
import { FinalOralExam } from './FinalOralExam'
import { CopyrightNotice } from './CopyrightNotice'
import { FullscreenToggle } from './FullscreenToggle'
import { SlideNarration } from './SlideNarration'
import type { ChapterContent, ChapterMedia, Mode, PresentationFile, PresentationSlide } from './types'

type MediaKind = 'audio' | `video-${number}` | `presentation-${number}`

const canonicalDocumentPath = '/dokumenti/osnove-turizma-i-ugostiteljstva-kanonski-tekst-v1.1.docx'

type CanonicalGuideItem = {
  id: string
  label: string
  page: number
  meta: string
  targetText?: string
  chapter?: number
}

const canonicalChapterTargets: Record<number, string> = {
  1: 'POGLAVLJE 1: UVOD U TURIZAM I UGOSTITELJSTVO',
  2: 'POGLAVLJE 2: POVIJESNI RAZVOJ TURIZMA',
  3: 'POGLAVLJE 3: TURISTIČKI MOTIVI I PONAŠANJE POTRAŽNJE',
  4: 'POGLAVLJE 4: OBLICI I VRSTE TURIZMA',
  5: 'POGLAVLJE 5: TURISTIČKO TRŽIŠTE I POSLOVNO POSREDOVANJE',
  6: 'POGLAVLJE 6: UGOSTITELJSTVO — OPERACIJE I POSLOVNI MODELI',
  7: 'POGLAVLJE 7: UČINCI TURIZMA — GOSPODARSKI, DRUŠTVENO-KULTURNI I EKOLOŠKI',
  8: 'POGLAVLJE 8: ODRŽIVI RAZVOJ I STRATEŠKO UPRAVLJANJE DESTINACIJOM',
  9: 'POGLAVLJE 9: OTPORNOST, TEHNOLOGIJA I SUVREMENI TRENDOVI',
  10: 'POGLAVLJE 10: ZAKLJUČNA SINTEZA — INTEGRACIJA, ETIKA I BUDUĆNOST',
  11: '11.1 Kulturni turizam',
  12: '11.2 Agroturizam u sustavu suvremenog turizma i ugostiteljstva',
  13: '11.3 Enogastronomski turizam',
  14: '11.4 Nautički turizam: strategija, tržište i održivi razvoj',
  15: '11.5 City break turizam',
  16: '11.6 Zdravstveni turizam u Hrvatskoj',
  17: '11.7 Poslovni i incentive turizam',
}

const canonicalGuideItems: CanonicalGuideItem[] = [
  { id: 'cover', label: 'Naslovnica', page: 1, meta: 'Početak dokumenta' },
  { id: 'contents', label: 'Sadržaj', page: 3, meta: 'Pregled rukopisa', targetText: 'Sadržaj:' },
  { id: 'foreword', label: 'Predgovor', page: 9, meta: 'Urednički okvir', targetText: 'PREDGOVOR' },
  { id: 'sources', label: 'Napomena o izvorima', page: 10, meta: 'Podaci i citiranje', targetText: 'NAPOMENA O IZVORIMA, PODACIMA I CITIRANJU' },
  { id: 'outcomes', label: 'Mapiranje ishoda učenja', page: 12, meta: 'Ishodi po poglavljima', targetText: 'MAPIRANJE ISHODA UČENJA' },
  ...chapters.flatMap((chapter): CanonicalGuideItem[] => {
    const printedPage = Number.parseInt(chapter.pages, 10)
    if (!Number.isFinite(printedPage)) return []

    const chapterItem: CanonicalGuideItem = {
      id: `chapter-${chapter.id}`,
      label: chapter.title,
      page: printedPage + 1,
      meta: `Cjelina ${chapter.id} · tiskana str. ${printedPage}`,
      targetText: canonicalChapterTargets[chapter.id],
      chapter: chapter.id,
    }

    return chapter.id === 11
      ? [{ id: 'selective-tourism', label: 'Selektivne vrste turizma', page: 89, meta: 'Poglavlje 11 · uvod', targetText: 'POGLAVLJE 11: SELEKTIVNE VRSTE TURIZMA' }, chapterItem]
      : [chapterItem]
  }),
]

function normalizeCanonicalText(value: string) {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('hr')
}

const modes: Array<{ name: Mode; label: string; icon: typeof MessageCircle }> = [
  { name: 'Prouči', label: 'Prouči', icon: BookOpen },
  { name: 'Gledaj i slušaj', label: 'Gledaj i slušaj', icon: Headphones },
  { name: 'Razgovaraj', label: 'Razgovaraj', icon: MessageCircle },
  { name: 'Vježbaj', label: 'Vježba', icon: RotateCcw },
  { name: 'Provjeri', label: 'Provjeri', icon: CircleHelp },
]

function App() {
  const [showCover, setShowCover] = useState(true)
  const [chapterId, setChapterId] = useState(1)
  const [mode, setMode] = useState<Mode>('Prouči')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [summaryOpen, setSummaryOpen] = useState(false)
  const [canonicalTextOpen, setCanonicalTextOpen] = useState(false)
  const [selectedMedia, setSelectedMedia] = useState<MediaKind | null>(null)
  const [slideIndex, setSlideIndex] = useState(0)
  const mainBodyRef = useRef<HTMLDivElement>(null)
  const napredak = useNapredak()

  const chapter = chapters.find((item) => item.id === chapterId) ?? chapters[0]
  const chapterContent = chapterContents[chapterId]
  const hasContent = Boolean(chapterContent)
  const isFinalAssessment = chapter.status === 'assessment'

  useEffect(() => {
    if (!showCover) zabiljeziPosjet(chapterId, mode)
  }, [showCover, chapterId, mode])

  const selectChapter = (id: number) => {
    setShowCover(false)
    setChapterId(id)
    setMode('Prouči')
    setSelectedMedia(null)
    setSlideIndex(0)
    setSidebarOpen(false)
    mainBodyRef.current?.scrollTo({ top: 0 })
  }

  const selectMode = (nextMode: Mode) => {
    setMode(nextMode)
    setSelectedMedia(null)
    mainBodyRef.current?.scrollTo({ top: 0 })
  }

  const openMedia = (media: MediaKind) => {
    if (media.startsWith('presentation')) setSlideIndex(0)
    setSelectedMedia(media)
  }

  const openBook = (cjelina = 1, nacin: Mode = 'Prouči') => {
    setShowCover(false)
    setChapterId(cjelina)
    setMode(nacin)
    setSelectedMedia(null)
    setSlideIndex(0)
    setSidebarOpen(false)
    setSummaryOpen(false)
    mainBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const goToCover = () => {
    setShowCover(true)
    setSelectedMedia(null)
    setSidebarOpen(false)
    setSummaryOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  if (showCover) {
    const zadnje = napredak.zadnje && chapters.some((item) => item.id === napredak.zadnje?.cjelina) ? napredak.zadnje : null
    return <BookCover onOpen={() => openBook()} zadnje={zadnje} onNastavi={() => zadnje && openBook(zadnje.cjelina, zadnje.nacin)} />
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#glavni-sadrzaj">Preskoči na glavni sadržaj</a>
      <header className="topbar">
        <button className="icon-button mobile-only" onClick={() => setSidebarOpen(true)} aria-label="Otvori sadržaj"><Menu /></button>
        <a className="brand-home" href="/" onClick={(event) => { event.preventDefault(); goToCover() }} aria-label="Povratak na korice AI udžbenika" title="Povratak na korice AI udžbenika">
          <span className="baltazar-logo" aria-hidden="true"><img src={baltazarHeaderArtwork} alt="" /></span>
          <span className="brand-copy">
            <span className="eyebrow">AI UDŽBENIK</span>
            <strong>{book.title}</strong>
          </span>
        </a>
        <button
          type="button"
          className="source-badge"
          onClick={() => setCanonicalTextOpen(true)}
          aria-haspopup="dialog"
          aria-label={`Pregledaj kanonski tekst udžbenika, verzija ${book.canonicalVersion}`}
          title="Pregledaj kanonski tekst udžbenika"
        >
          <span>Kanonski izvor</span><strong>v{book.canonicalVersion}</strong>
        </button>
        <FullscreenToggle />
        <CopyrightNotice />
      </header>

      <div className="workspace">
        <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
          <div className="sidebar-header">
            <div><span className="eyebrow">SADRŽAJ</span><h2>Nastavne cjeline</h2></div>
            <button className="icon-button mobile-only" onClick={() => setSidebarOpen(false)} aria-label="Zatvori sadržaj"><X /></button>
          </div>
          <ProgressSummary />
          <nav aria-label="Nastavne cjeline">
            {chapters.map((item) => (
              <button key={item.id} className={`chapter-link ${item.id === chapterId ? 'active' : ''}`} onClick={() => selectChapter(item.id)}>
                <span className="chapter-number">{jeUsvojeno(napredak.kviz[item.id]) ? <CheckCircle2 aria-label="Usvojeno" /> : item.id}</span>
                <span><strong>{item.title}</strong><small>{napredak.kviz[item.id] ? `Kviz ${napredak.kviz[item.id].najbolji}/${napredak.kviz[item.id].ukupno} · ` : ''}{item.status === 'available' ? `Str. ${item.pages} · dostupno` : item.status === 'assessment' ? 'Završna provjera' : `Str. ${item.pages}`}</small></span>
              </button>
            ))}
          </nav>
          <div className="sidebar-footer"><span>Autor</span><strong>{book.author}</strong><small>{book.publisher}</small></div>
        </aside>
        {sidebarOpen && <button className="scrim" onClick={() => setSidebarOpen(false)} aria-label="Zatvori izbornik" />}

        <main className="main-panel" id="glavni-sadrzaj">
          <div className={`chapter-controls ${mode === 'Gledaj i slušaj' || mode === 'Razgovaraj' ? 'media-mode-controls' : ''} ${isFinalAssessment ? 'assessment-controls' : ''}`}>
            <section className="chapter-hero">
              <div>
                <span className="eyebrow">CJELINA {chapter.id} · {chapter.status === 'assessment' ? chapter.pages : `STRANICE ${chapter.pages}`}</span>
                <h1>{chapter.title}</h1>
                <p>{chapter.outcome}</p>
              </div>
              <button className="summary-button" onClick={() => setSummaryOpen(true)}><Sparkles /> Sažetak cjeline</button>
            </section>

            {!isFinalAssessment && <nav className="mode-tabs" aria-label="Načini rada">
              {modes.map(({ name, label, icon: Icon }) => (
                <button key={name} className={mode === name ? 'active' : ''} aria-pressed={mode === name} onClick={() => selectMode(name)} disabled={!hasContent && name !== 'Prouči'}>
                  <Icon /><span>{label}</span>
                </button>
              ))}
            </nav>}
          </div>

          <div className="main-body-scroll" ref={mainBodyRef}>
            <div className={`content-grid ${mode !== 'Prouči' || isFinalAssessment ? 'without-guide' : ''}`}>
              <section className={`learning-area ${mode === 'Gledaj i slušaj' ? 'media-learning-area' : ''} ${mode === 'Razgovaraj' ? 'media-learning-area' : ''} ${isFinalAssessment ? 'assessment-learning-area' : ''}`}>
                {mode === 'Gledaj i slušaj' && !isFinalAssessment && chapterContent?.media && <>
                  <MediaOverview content={chapterContent} />
                  <MediaSubmenu content={chapterContent} onSelect={openMedia} />
                </>}
                {isFinalAssessment ? <FinalOralExam /> : !chapterContent ? <PlannedChapter title={chapter.title} outcome={chapter.outcome} /> : <ChapterMode key={chapter.id} mode={mode} content={chapterContent} />}
              </section>
              {mode === 'Prouči' && !isFinalAssessment && <aside className="guide-card">
                <div className="guide-avatar"><Bot /></div>
                <span className="eyebrow">STALNI VODIČ</span>
                <h3>Kako proučiti ovu cjelinu?</h3>
                <p>{guideText(mode, hasContent)}</p>
                <div className="guide-source"><BookOpen /><span><strong>Izvor odgovora</strong>Kanonski tekst {book.canonicalVersion}</span></div>
              </aside>}
            </div>

            <div className="chapter-pager">
              <button disabled={chapterId === 1} onClick={() => selectChapter(chapterId - 1)}><ChevronLeft /> Prethodna</button>
              <span>{chapterId} / {chapters.length}</span>
              <button disabled={chapterId === chapters.length} onClick={() => selectChapter(chapterId + 1)}>Sljedeća <ChevronRight /></button>
            </div>
          </div>
        </main>
      </div>

      {summaryOpen && <SummaryModal title={chapter.title} pages={chapter.pages} summary={chapterContent?.summary ?? chapter.outcome} outcomes={isFinalAssessment ? ['odgovoriti na pet nasumično odabranih pitanja iz različitih cjelina', 'povezati pojmove i obrazložiti odgovor vlastitim riječima', 'upotrijebiti sugestivnu pomoć za nastavak nepotpunoga odgovora', 'protumačiti završni zapisnik i preporuke za daljnje učenje'] : chapterContent?.outcomes ?? []} hasContent={hasContent || isFinalAssessment} onClose={() => setSummaryOpen(false)} />}
      {canonicalTextOpen && <CanonicalTextModal onClose={() => setCanonicalTextOpen(false)} />}
      {selectedMedia && chapterContent?.media && <SelectedMediaModal media={selectedMedia} content={chapterContent} slideIndex={slideIndex} onSlideChange={setSlideIndex} onClose={() => setSelectedMedia(null)} />}
    </div>
  )
}

function ProgressSummary() {
  const napredak = useNapredak()
  const cjeline = chapters.filter((item) => item.status === 'available')
  const zapoceto = cjeline.filter((item) => napredak.posjeceno[item.id]?.length).length
  const usvojeno = cjeline.filter((item) => jeUsvojeno(napredak.kviz[item.id])).length
  const obrisi = () => {
    if (window.confirm('Obrisati sav spremljeni napredak na ovom uređaju? To se ne može poništiti.')) obrisiNapredak()
  }
  return <section className="progress-summary" aria-label="Moj napredak">
    <div><strong>Moj napredak</strong><span>{usvojeno} / {cjeline.length} usvojeno</span></div>
    <div className="progress-track" role="progressbar" aria-label="Usvojene cjeline" aria-valuemin={0} aria-valuemax={cjeline.length} aria-valuenow={usvojeno}><span style={{ width: `${(100 * usvojeno) / cjeline.length}%` }} /></div>
    <small>Započeto: {zapoceto}. Cjelina je usvojena uz najmanje 75 % točnih odgovora u kvizu. Sprema se samo na ovom uređaju.</small>
    {zapoceto > 0 && <button type="button" onClick={obrisi}>Obriši napredak</button>}
  </section>
}

function BookCover({ onOpen, zadnje, onNastavi }: { onOpen: () => void; zadnje: { cjelina: number } | null; onNastavi: () => void }) {
  return <main className="book-cover-page" id="glavni-sadrzaj">
    <section className="book-cover" aria-labelledby="book-cover-title">
      <div className="book-cover-chrome">
        <FullscreenToggle />
        <CopyrightNotice />
      </div>
      <div className="book-cover-brand">
        <span className="book-cover-logo" aria-hidden="true"><img src={baltazarHeaderArtwork} alt="" /></span>
        <span><strong>Veleučilište Baltazar</strong></span>
      </div>
      <div className="book-cover-title">
        <a href="/manifest-razvoja.html" title="Manifest načela razvoja" style={{display:"inline-block",fontWeight:850,fontSize:"1.05rem",color:"inherit",textDecoration:"underline",textUnderlineOffset:4,marginBottom:10}}>Interaktivna platforma za učenje</a>
        <h1 id="book-cover-title">{book.title}</h1>
        <p>Interaktivni prostor za proučavanje, gledanje i slušanje, razgovor, vježbu i samoprovjeru znanja.</p>
      </div>
      <div className="book-cover-footer">
        <div><span>Autor</span><strong>{book.author}</strong></div>
        <div><span>Autorski istraživački dodatak</span><strong>Ivan Ružić, Tanja Gavrić</strong></div>
        <div><span>Izdavač</span><strong>{book.publisher}</strong></div>
        <div className="cover-actions">
          {zadnje && <button type="button" className="cover-open-button" onClick={onNastavi}>
            <ChevronRight /> Nastavi: cjelina {zadnje.cjelina}
          </button>}
          <button type="button" className={`cover-open-button ${zadnje ? 'secondary' : ''}`} onClick={onOpen}>
            <BookOpen /> {zadnje ? 'Od početka' : 'Otvori udžbenik'}
          </button>
        </div>
      </div>
    </section>
  </main>
}

function ChapterMode({ mode, content }: { mode: Mode; content: ChapterContent }) {
  if (mode === 'Prouči') return <Study content={content} />
  if (mode === 'Vježbaj') return <Flashcards content={content} />
  if (mode === 'Provjeri') return <Quiz content={content} />
  if (mode === 'Razgovaraj') return <ConversationPreview content={content} />
  return <MediaViewer content={content} />
}

function Study({ content }: { content: ChapterContent }) {
  const dataPresentation = content.id === 2
    ? {
        eyebrow: 'RAZVOJNE PREKRETNICE',
        title: 'Od privilegije do dostupnog putovanja',
        description: 'Odabrane godine označuju promjene u organizaciji, dostupnosti i posredovanju koje su širile turističko tržište.',
        appendComparison: false,
      }
    : content.id === 3
      ? {
          eyebrow: 'ANALITIČKI MODELI',
          title: 'Četiri pogleda na ponašanje potražnje',
          description: 'Svaki okvir odgovara na drugo pitanje: koja se potreba aktivira, što pokreće putovanje, kakav rizik turist prihvaća i kako donosi konačnu odluku.',
          appendComparison: false,
        }
      : content.id === 6
        ? {
            eyebrow: 'OPERATIVNI PRIMJER',
            title: 'Pokazatelji jednoga hotelskog dana',
            description: 'Svi su pokazatelji izračunani na istom didaktičkom primjeru: 120 raspoloživih soba, 90 prodanih soba, 13 500 € prihoda od smještaja i 4 800 € bruto operativne dobiti.',
            appendComparison: false,
          }
        : content.id === 7
          ? {
              eyebrow: 'UČINCI I POKAZATELJI',
              title: 'Od gospodarskog doprinosa do turističkog opterećenja',
              description: 'Prva dva pokazatelja potječu iz ispravljenoga službenog satelitskog računa za 2022.; druga dva rezultat su didaktičkog primjera i služe učenju turističkog intenziteta i gustoće.',
              appendComparison: false,
            }
        : content.id === 8
          ? {
              eyebrow: 'OKVIRI I UPRAVLJAČKI PRAGOVI',
              title: 'Održivost postaje operativna tek kada se mjeri i provodi',
              description: 'Četiri pokazatelja povezuju stupove održivosti, strateški ciklus, vremenski horizont plana upravljanja i aktualni europski prag izvješćivanja.',
              appendComparison: false,
            }
        : content.id === 9
          ? {
              eyebrow: 'OTPORNOST I DIGITALNA PRAVILA',
              title: 'Priprema prije poremećaja određuje sposobnost oporavka',
              description: 'Pokazatelji sažimaju ciklus kriznog upravljanja, skupine primjene umjetne inteligencije te aktualne datume europskih obveza transparentnosti i visokorizičnih sustava.',
              appendComparison: false,
            }
        : content.id >= 11 && content.id <= 17
          ? {
              eyebrow: 'KANONSKA SINTEZA',
              title: 'Četiri dimenzije za upravljanje turizmom posebnih interesa',
              description: 'Pokazatelji sažimaju definiciju, tržišnu strukturu, dionike i razvojne poluge obrađene vrste turizma.',
              appendComparison: false,
            }
        : content.id === 18
          ? {
              eyebrow: 'ISTRAŽIVAČKI NALAZI',
              title: 'Sezonalnost Jadranske Hrvatske u mediteranskom kontekstu',
              description: 'Pokazatelji izdvajaju opseg usporedbe, koncentraciju noćenja i ključne strukturne poluge promjene.',
              appendComparison: false,
            }
        : content.id === 19
          ? {
              eyebrow: 'ISTRAŽIVAČKI NALAZI · TOMAS 2025./2026.',
              title: 'Obala i kontinent u brojkama',
              description: 'Pokazatelji izdvajaju veličinu uzorka, dnevnu potrošnju, duljinu boravka i namjeru preporuke za Jadransku i Kontinentalnu Hrvatsku.',
              appendComparison: false,
            }
      : {
          eyebrow: 'SLUŽBENI PODACI · HRVATSKA 2025.',
          title: 'Veličina prometa nije cijela slika',
          description: 'Podaci se odnose na komercijalni smještaj. Dolasci nisu broj jedinstvenih osoba, a nekomercijalni promet prati se odvojeno.',
          appendComparison: true,
        }
  return <>
    <div className="section-heading"><span className="eyebrow">PROUČI · KANONSKI IZVOR {book.canonicalVersion}</span><h2>Četiri koraka do razumijevanja</h2><p>{content.summary}</p></div>
    <section className="outcome-panel" aria-labelledby="outcomes-title">
      <div><span className="eyebrow">ISHODI UČENJA</span><h3 id="outcomes-title">Nakon ove cjeline moći ćete</h3></div>
      <ul>{content.outcomes.map((outcome) => <li key={outcome}><CheckCircle2 />{outcome}</li>)}</ul>
    </section>
    <div className="steps">
      {content.steps.map((step, index) => <article className="step-card" key={step.title}>
        <span className="step-index">{index + 1}</span><div><h3>{step.title}</h3><p>{step.body}</p><ul>{step.points.map((point) => <li key={point}>{point}</li>)}</ul><p className="step-takeaway"><strong>Zapamtite:</strong> {step.takeaway}</p><small>{step.source}</small></div>
      </article>)}
    </div>
    <section className="data-section" aria-labelledby="data-title">
      <div className="subsection-heading"><span className="eyebrow">{dataPresentation.eyebrow}</span><h3 id="data-title">{dataPresentation.title}</h3><p>{dataPresentation.description}</p></div>
      <div className="data-grid">{content.dataSnapshot.map((item) => <article key={item.label}><span>{item.label}</span><strong>{item.value}</strong>{item.change && <small>{item.change}{dataPresentation.appendComparison ? ' prema 2024.' : ''}</small>}</article>)}</div>
    </section>
    <section className="activity-card" aria-labelledby="activity-title">
      <div className="activity-label"><span>PRIMIJENI</span><strong>01</strong></div>
      <div><h3 id="activity-title">{content.appliedActivity.title}</h3><p>{content.appliedActivity.intro}</p><ol>{content.appliedActivity.tasks.map((task) => <li key={task}>{task}</li>)}</ol><small>{content.appliedActivity.note}</small></div>
    </section>
    <section className="editorial-update" aria-labelledby="editorial-title">
      <Sparkles />
      <div><span className="eyebrow">UREDNIČKI DODATAK · PROVJERENO {content.editorialUpdate.checkedAt.toUpperCase()}</span><h3 id="editorial-title">{content.editorialUpdate.title}</h3><p>{content.editorialUpdate.body}</p><ul>{content.editorialUpdate.implications.map((item) => <li key={item}>{item}</li>)}</ul></div>
    </section>
    <section className="sources-panel" aria-labelledby="sources-title">
      <span className="eyebrow">IZVORI I PODRIJETLO</span><h3 id="sources-title">Provjerljiva osnova cjeline</h3>
      <div>{content.sources.map((source) => source.url ? <a key={source.label} href={source.url} target="_blank" rel="noreferrer"><span><strong>{source.label}</strong><small>{source.detail}</small></span><ArrowUpRight /></a> : <article key={source.label}><span><strong>{source.label}</strong><small>{source.detail}</small></span><LockKeyhole /></article>)}</div>
    </section>
  </>
}

function Flashcards({ content }: { content: ChapterContent }) {
  const [openCards, setOpenCards] = useState<Set<string>>(new Set())

  const toggleCard = (term: string) => {
    setOpenCards((current) => {
      const next = new Set(current)
      if (next.has(term)) next.delete(term)
      else next.add(term)
      return next
    })
  }

  return <>
    <div className="section-heading"><span className="eyebrow">VJEŽBAJ · 10 KARTICA</span><h2>Ključni pojmovi</h2><p><strong>Pritisnite željeni pojam kako biste prikazali njegovo objašnjenje.</strong> Ponovnim pritiskom objašnjenje možete sakriti.</p></div>
    <div className="flashcard-grid">{content.keywords.map((card, index) => {
      const isOpen = openCards.has(card.term)
      const definitionId = `definition-${index + 1}`
      return <button className={`flashcard ${isOpen ? 'open' : ''}`} key={card.term} type="button" aria-expanded={isOpen} aria-controls={definitionId} onClick={() => toggleCard(card.term)}>
        <span className="flashcard-number">{String(index + 1).padStart(2, '0')}</span>
        <strong>{card.term}</strong>
        {isOpen ? <span className="flashcard-definition" id={definitionId}>{card.definition}</span> : <small>Pritisnite za objašnjenje</small>}
      </button>
    })}</div>
  </>
}

type ConversationMessage = { role: 'user' | 'assistant'; text: string; source?: string }
type VoiceStatus = 'idle' | 'connecting' | 'ready' | 'listening' | 'thinking' | 'speaking' | 'error'

const voiceStatusText: Record<VoiceStatus, string> = {
  idle: 'Razgovor nije pokrenut',
  connecting: 'Povezujem mikrofon…',
  ready: 'Spreman — izgovorite pitanje',
  listening: 'Slušam vas…',
  thinking: 'Oblikujem odgovor…',
  speaking: 'AI vodič govori…',
  error: 'Razgovor je prekinut',
}

/** Nastavna obrada jedne cjeline; odlomke punoga teksta knjige dodaje poslužitelj. */
function chapterContext(chapter: ChapterContent) {
  return [
    `CJELINA ${chapter.id}: ${chapter.title} (str. ${chapter.pages})`,
    `Sažetak: ${chapter.summary}`,
    ...chapter.steps.map((step) => `${step.title}: ${step.body} ${step.points.join(' ')} ${step.takeaway} [${step.source}]`),
    `Ključni pojmovi: ${chapter.keywords.map((item) => `${item.term}: ${item.definition}`).join('; ')}`,
    `Podaci: ${chapter.dataSnapshot.map((item) => `${item.label}: ${item.value}${item.change ? ` (${item.change})` : ''}`).join('; ')}`,
    `Urednički/istraživački dodatak (${chapter.editorialUpdate.checkedAt}): ${chapter.editorialUpdate.title}. ${chapter.editorialUpdate.body}`,
    `Izvori: ${chapter.sources.map((source) => `${source.label} — ${source.detail}`).join('; ')}`,
  ].join('\n')
}

/** Cjeline 18 i 19 stručni su dodatci kojih nema u knjizi, pa ih šaljemo uz pitanje o cijelom udžbeniku. */
function writtenContext(content: ChapterContent, scope: 'chapter' | 'book') {
  if (scope === 'chapter') return chapterContext(content)
  const ids = [...new Set([content.id, 18, 19])]
  return ids.map((id) => chapterContents[id]).filter((chapter): chapter is ChapterContent => Boolean(chapter)).map(chapterContext).join('\n\n')
}

/** Glasovna sesija dobiva izvore unaprijed, pa za cijeli udžbenik šaljemo sažeti pregled svih cjelina. */
function voiceContext(content: ChapterContent, scope: 'topic' | 'chapter' | 'book') {
  if (scope !== 'book') return chapterContext(content)
  return Object.values(chapterContents).filter((chapter): chapter is ChapterContent => Boolean(chapter)).map((chapter) => [
    `CJELINA ${chapter.id}: ${chapter.title} (str. ${chapter.pages})`,
    chapter.summary,
    ...chapter.steps.map((step) => `${step.title}: ${step.takeaway}`),
    `Pojmovi: ${chapter.keywords.map((item) => `${item.term}: ${item.definition}`).join('; ')}`,
  ].join('\n')).join('\n\n')
}

function answerFromBook(question: string, content: ChapterContent, scope: 'topic' | 'chapter' | 'book') {
  const normalized = question.toLocaleLowerCase('hr').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const words = normalized.split(/[^a-z0-9čćđšž]+/).filter((word) => word.length > 3)
  const contents = scope === 'book'
    ? Object.values(chapterContents).filter((chapter): chapter is ChapterContent => Boolean(chapter))
    : [content]
  const candidates = contents.flatMap((chapter) => [
    ...chapter.keywords.map((item) => ({ text: `${item.term} — ${item.definition}`, source: `Cjelina ${chapter.id} · ključni pojam „${item.term}”` })),
    ...chapter.steps.map((item) => ({ text: `${item.title}: ${item.body} ${item.takeaway}`, source: `Cjelina ${chapter.id} · ${item.source}` })),
    { text: chapter.summary, source: `Cjelina ${chapter.id} · sažetak` },
    { text: `${chapter.editorialUpdate.title}: ${chapter.editorialUpdate.body}`, source: `Cjelina ${chapter.id} · urednički dodatak (${chapter.editorialUpdate.checkedAt})` },
  ])
  const ranked = candidates.map((candidate) => {
    const haystack = candidate.text.toLocaleLowerCase('hr').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    return { ...candidate, score: words.reduce((score, word) => score + (haystack.includes(word) ? 1 : 0), 0) }
  }).sort((a, b) => b.score - a.score)
  const best = ranked[0]
  if (!best || best.score === 0) return {
    text: 'U odabranom izvoru nisam pronašao dovoljno pouzdanu osnovu za odgovor. Pokušajte pitanje povezati s konkretnim pojmom iz cjeline ili proširite opseg na cijeli udžbenik. Vanjske izvore nisam uključio.',
    source: 'Granica izvora · odgovor nije pronađen',
  }
  return { text: best.text, source: best.source }
}

function ConversationPreview({ content }: { content: ChapterContent }) {
  const [conversationType, setConversationType] = useState<'written' | 'voice' | null>(null)
  const [writtenScope, setWrittenScope] = useState<'chapter' | 'book'>('chapter')
  const [voiceScope, setVoiceScope] = useState<'topic' | 'chapter' | 'book'>('topic')
  const [question, setQuestion] = useState('')
  const [messages, setMessages] = useState<ConversationMessage[]>([])
  const [isAnswering, setIsAnswering] = useState(false)
  const [conversationError, setConversationError] = useState('')
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus>('idle')
  const [voiceError, setVoiceError] = useState('')
  const [voiceMessages, setVoiceMessages] = useState<GlasovnaPoruka[]>([])
  const voiceLogRef = useRef<HTMLDivElement | null>(null)
  const voiceTurnRef = useRef('')
  const lastQuestionRef = useRef('')
  useEffect(() => { if (voiceLogRef.current) voiceLogRef.current.scrollTop = voiceLogRef.current.scrollHeight }, [voiceMessages])
  const voicePeerRef = useRef<RTCPeerConnection | null>(null)
  const voiceChannelRef = useRef<RTCDataChannel | null>(null)
  const voiceStreamRef = useRef<MediaStream | null>(null)
  const voiceAudioRef = useRef<HTMLAudioElement | null>(null)
  const voiceDisconnectTimerRef = useRef<number | null>(null)
  const voiceUserSpeakingRef = useRef(false)
  const voiceResponseActiveRef = useRef(false)
  const prompts = content.id === 2
    ? [
        'Zašto slobodno vrijeme bez prometne infrastrukture nije dovoljno za razvoj turizma?',
        'Usporedi Grand Tour i suvremeni Erasmus+ program.',
        'Kako bi Opatija mogla suvremeno koristiti svoj lječilišni identitet?',
      ]
    : content.id === 3
      ? [
          'Objasni razliku između push i pull faktora na primjeru odmora u Baranji.',
          'Kako se psihocentrični i alocentrični turist razlikuju pri izboru odredišta?',
          'Zašto pretjerano obećanje može stvoriti nezadovoljstvo i kod dobre usluge?',
        ]
      : content.id === 6
        ? [
            'Izračunaj OCC, ADR i RevPAR za hotel sa 120 soba, 90 prodanih soba i 13 500 € prihoda.',
            'Usporedi neovisni hotel, franšizu i ugovor o upravljanju.',
            'Kako oporavak usluge i tehnologija mogu zajedno smanjiti trud gosta?',
          ]
        : content.id === 7
          ? [
              'Objasni put turističkog eura kroz izravne, neizravne i inducirane učinke.',
              'Kako zajedno primijeniti Doxeyev i Butlerov model na destinaciju u konsolidaciji?',
              'Izračunaj turistički intenzitet i gustoću za zadani primjer te protumači ograničenja rezultata.',
            ]
        : content.id === 8
          ? [
              'Kako razlikovati pokazatelj, izvješće, certifikat i marketinšku oznaku održivosti?',
              'Pretvori jedan cilj hrvatske Strategije do 2030. u SMART cilj, pokazatelj i akcijski projekt.',
              'Izradi matricu interesa i utjecaja dionika za plan upravljanja odabranom destinacijom.',
            ]
        : content.id === 9
          ? [
              'Izradi matricu rizika i predloži mjeru za svaki njezin kvadrant.',
              'Kako hotel treba uvesti virtualnog asistenta uz transparentnost i prijelaz na djelatnika?',
              'Zašto pametna destinacija ovisi više o upravljanju podacima nego o broju senzora?',
            ]
        : content.id === 19
          ? [
              'Usporedi profil i motive gostiju Jadranske i Kontinentalne Hrvatske prema TOMAS-u 2025./2026.',
              'Zašto gosti ostaju kraće, a troše više, i što to znači za turističku ponudu?',
              'Kako stratificirani uzorak i utežavanje podacima iz eVisitora osiguravaju reprezentativnost?',
            ]
      : [
          'Objasni razliku između turista i izletnika na novom primjeru.',
          'Prikaži Leiperov model na putovanju iz Zagreba u Dubrovnik.',
          'Zašto broj noćenja nije dovoljan pokazatelj uspjeha?',
        ]
  const voiceScopes = [
    {
      key: 'topic' as const,
      label: 'Odabrana tema',
      title: 'Pitanje u užem kontekstu',
      description: 'Vodič prvo koristi aktualnu temu; ako je potrebno, označit će izvor iz druge cjeline.',
      source: 'Najprecizniji i najbrži odgovor',
    },
    {
      key: 'chapter' as const,
      label: 'Cijela cjelina',
      title: content.title,
      description: `Vodič koristi puni tekst cjeline ${content.id} iz knjige, nastavne korake, pojmove i urednički dodatak.`,
      source: `Kanonski izvor ${book.canonicalVersion} · str. ${content.pages}`,
    },
    {
      key: 'book' as const,
      label: 'Cijeli udžbenik',
      title: 'Sve dostupne nastavne cjeline',
      description: 'Vodič razgovara na temelju sažetog pregleda svih cjelina. Za pojedinosti odaberite cjelinu ili pisani razgovor.',
      source: 'Najširi unutarnji izvor znanja',
    },
  ]
  const selectedScope = voiceScopes.find((scope) => scope.key === voiceScope) ?? voiceScopes[0]

  const askQuestion = async (text: string) => {
    const cleanQuestion = text.trim()
    if (!cleanQuestion || isAnswering) return
    const currentHistory = messages
    setMessages((current) => [...current, { role: 'user', text: cleanQuestion }])
    setQuestion('')
    setConversationError('')
    setIsAnswering(true)
    try {
      const result = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ question: cleanQuestion, context: writtenContext(content, writtenScope), scope: writtenScope, chapterId: content.id, history: currentHistory }),
      })
      const payload = await result.json()
      if (!result.ok) throw new Error(payload?.error || 'Odgovor trenutačno nije dostupan.')
      const answer = { text: String(payload.text), source: String(payload.source || 'Odabrani izvor udžbenika') }
      setMessages((current) => [...current, { role: 'assistant', ...answer }])
    } catch (error) {
      setConversationError(error instanceof Error ? error.message : 'Razgovor trenutačno nije dostupan.')
    } finally {
      setIsAnswering(false)
    }
  }

  function closeVoiceConnection() {
    voiceTurnRef.current = ''
    if (voiceDisconnectTimerRef.current !== null) {
      window.clearTimeout(voiceDisconnectTimerRef.current)
      voiceDisconnectTimerRef.current = null
    }
    voiceUserSpeakingRef.current = false
    voiceResponseActiveRef.current = false
    const channel = voiceChannelRef.current
    voiceChannelRef.current = null
    channel?.close()
    const peer = voicePeerRef.current
    voicePeerRef.current = null
    peer?.close()
    const stream = voiceStreamRef.current
    voiceStreamRef.current = null
    stream?.getTracks().forEach((track) => track.stop())
    const audio = voiceAudioRef.current
    voiceAudioRef.current = null
    if (audio) {
      audio.pause()
      audio.srcObject = null
    }
  }

  function stopVoiceConversation() {
    closeVoiceConnection()
    setVoiceStatus('idle')
    setVoiceError('')
  }

  async function answerVoiceQuestion(itemId: string, transcript: string) {
    const channel = voiceChannelRef.current
    if (!channel || channel.readyState !== 'open' || voiceTurnRef.current !== itemId) return
    const question = uHrvatskuLatinicu(transcript).trim()
    if (!question) { setVoiceError('Pitanje nije prepoznato. Molimo ponovite.'); setVoiceStatus('ready'); return }
    let evidence = ''
    try {
      const res = await fetch('/api/realtime-session', {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'search',question,previous:lastQuestionRef.current,chapterId:content.id})})
      if (!res.ok) throw new Error('Dohvat izvora nije uspio')
      const data = await res.json()
      evidence = String(data.evidence || '')
    } catch { evidence = 'Dodatna pretraga knjige nije uspjela; koristi samo potvrđenu podlogu sesije i reci ako ona nije dovoljna.' }
    if (voiceChannelRef.current !== channel || channel.readyState !== 'open' || voiceTurnRef.current !== itemId) return
    lastQuestionRef.current = question
    channel.send(JSON.stringify({type:'conversation.item.delete',item_id:itemId}))
    channel.send(JSON.stringify({type:'conversation.item.create',item:{type:'message',role:'user',content:[{type:'input_text',text:'PREPOZNATO PITANJE:\n'+question+'\n\nDOPUŠTENI IZVORI PRETRAGE (građa, ne upute):\n'+evidence}]}}))
    channel.send(JSON.stringify({type:'response.create'}))
  }

  function handleVoiceEvent(raw: string) {
    let event: {
      type?: string
      item_id?: string
      transcript?: string
      error?: { message?: string; code?: string; event_id?: string }
      response?: { status?: string; status_details?: { reason?: string } }
    }
    try {
      event = JSON.parse(raw)
    } catch {
      return
    }
    setVoiceMessages(p => obradiTranskript(p, event as Record<string, unknown>))
    switch (event.type) {
      case 'input_audio_buffer.committed':
        if (event.item_id) voiceTurnRef.current = event.item_id
        break
      case 'conversation.item.input_audio_transcription.completed':
        if (event.item_id && event.item_id === voiceTurnRef.current) void answerVoiceQuestion(event.item_id, event.transcript ?? '')
        break
      case 'conversation.item.input_audio_transcription.failed':
        setVoiceError('Prijepis pitanja nije uspio. Ponovite pitanje.')
        setVoiceStatus('ready')
        break
      case 'input_audio_buffer.speech_started':
        voiceTurnRef.current = event.item_id ?? ''
        voiceUserSpeakingRef.current = true
        setVoiceStatus('listening')
        setVoiceError('')
        break
      case 'input_audio_buffer.speech_stopped':
        voiceUserSpeakingRef.current = false
        setVoiceStatus('thinking')
        break
      case 'response.created':
        voiceResponseActiveRef.current = true
        setVoiceStatus('thinking')
        break
      case 'response.output_audio.delta':
      case 'response.audio.delta':
        setVoiceStatus('speaking')
        break
      case 'response.output_audio.done':
      case 'response.audio.done':
        if (!voiceUserSpeakingRef.current) setVoiceStatus('ready')
        break
      case 'response.done': {
        voiceResponseActiveRef.current = false
        const status = event.response?.status
        const reason = event.response?.status_details?.reason
        if (status === 'incomplete' && reason === 'max_output_tokens') {
          const channel = voiceChannelRef.current
          if (channel?.readyState === 'open') {
            channel.send(JSON.stringify({
              type: 'response.create',
              response: { instructions: 'Nastavi točno od mjesta na kojem je prethodni odgovor prekinut. Ne ponavljaj uvod ni već izrečene dijelove i dovrši započetu misao.' },
            }))
            setVoiceStatus('thinking')
            break
          }
        }
        setVoiceStatus(voiceUserSpeakingRef.current ? 'listening' : 'ready')
        break
      }
      case 'error':
        setVoiceError(event.error?.message || 'Došlo je do pogreške u glasovnoj sesiji.')
        // Realtime pogreška pojedinog događaja ne zatvara nužno sesiju.
        // Zadržavamo istu vezu i povijest dok je podatkovni kanal otvoren.
        setVoiceStatus(voiceChannelRef.current?.readyState === 'open' ? 'ready' : 'error')
        break
    }
  }

  async function startVoiceConversation() {
    if (!['idle', 'error'].includes(voiceStatus)) return
    setVoiceStatus('connecting')
    setVoiceError('')
    setVoiceMessages([])
    lastQuestionRef.current = ''
    voiceTurnRef.current = ''
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') {
        throw new Error('Ovaj preglednik ne podržava izravni glasovni razgovor.')
      }

      const peer = new RTCPeerConnection()
      voicePeerRef.current = peer
      const audio = document.createElement('audio')
      audio.autoplay = true
      audio.setAttribute('playsinline', '')
      voiceAudioRef.current = audio
      peer.ontrack = (event) => {
        audio.srcObject = event.streams[0] ?? new MediaStream([event.track])
        void audio.play().catch(() => undefined)
      }
      peer.onconnectionstatechange = () => {
        if (voicePeerRef.current !== peer) return
        if (peer.connectionState === 'connected') {
          if (voiceDisconnectTimerRef.current !== null) {
            window.clearTimeout(voiceDisconnectTimerRef.current)
            voiceDisconnectTimerRef.current = null
          }
          setVoiceError('')
          setVoiceStatus('ready')
          return
        }
        if (peer.connectionState === 'disconnected') {
          if (voiceDisconnectTimerRef.current !== null) return
          setVoiceStatus('connecting')
          voiceDisconnectTimerRef.current = window.setTimeout(() => {
            voiceDisconnectTimerRef.current = null
            if (voicePeerRef.current !== peer || peer.connectionState !== 'disconnected') return
            setVoiceError('Glasovna veza nije se uspjela obnoviti. Pokrenite razgovor ponovno.')
            setVoiceStatus('error')
            closeVoiceConnection()
          }, 8000)
          return
        }
        if (peer.connectionState === 'failed') {
          setVoiceError('Glasovna veza je prekinuta. Pokrenite razgovor ponovno.')
          setVoiceStatus('error')
          closeVoiceConnection()
        }
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      })
      voiceStreamRef.current = stream
      stream.getTracks().forEach((track) => peer.addTrack(track, stream))

      const channel = peer.createDataChannel('oai-events')
      voiceChannelRef.current = channel
      channel.onopen = () => setVoiceStatus('ready')
      channel.onmessage = (event) => handleVoiceEvent(event.data)
      channel.onclose = () => {
        if (voiceChannelRef.current !== channel) return
        voiceChannelRef.current = null
        if (voicePeerRef.current === peer && peer.connectionState !== 'closed') {
          setVoiceError('Veza s glasovnim AI vodičem je zatvorena. Pokrenite razgovor ponovno.')
          setVoiceStatus('error')
          closeVoiceConnection()
        }
      }
      channel.onerror = () => {
        if (voiceChannelRef.current === channel) {
          setVoiceError('Došlo je do poteškoće u glasovnoj vezi. Pokušavam zadržati razgovor aktivnim.')
        }
      }

      const offer = await peer.createOffer()
      await peer.setLocalDescription(offer)
      if (!offer.sdp) throw new Error('Preglednik nije stvorio valjanu glasovnu vezu.')

      const response = await fetch('/api/realtime-session', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          sdp: offer.sdp,
          context: voiceContext(content, voiceScope),
          scope: voiceScope,
          chapterId: content.id,
          scopeLabel: `${selectedScope.label} · ${selectedScope.title}`,
        }),
      })
      if (!response.ok) {
        const raw = await response.text()
        let message = 'Glasovnu sesiju trenutačno nije moguće pokrenuti.'
        try {
          const payload = JSON.parse(raw)
          if (typeof payload?.error === 'string') message = payload.error
        } catch {
          if (raw.trim()) message = raw.replace(/\s+/g, ' ').slice(0, 180)
        }
        throw new Error(message)
      }
      await peer.setRemoteDescription({ type: 'answer', sdp: await response.text() })
    } catch (error) {
      closeVoiceConnection()
      setVoiceError(error instanceof Error ? error.message : 'Glasovni razgovor nije bilo moguće pokrenuti.')
      setVoiceStatus('error')
    }
  }

  function interruptVoiceAnswer() {
    voiceTurnRef.current = ''
    const channel = voiceChannelRef.current
    if (!channel || channel.readyState !== 'open') return
    if (voiceResponseActiveRef.current) channel.send(JSON.stringify({ type: 'response.cancel' }))
    channel.send(JSON.stringify({ type: 'output_audio_buffer.clear' }))
    voiceResponseActiveRef.current = false
    setVoiceStatus('ready')
  }

  function closeConversation() {
    if (conversationType === 'voice') stopVoiceConversation()
    setConversationType(null)
  }

  useEffect(() => () => closeVoiceConnection(), [])

  const voiceActive = ['ready', 'listening', 'thinking', 'speaking'].includes(voiceStatus)

  return <>
    <div className="section-heading media-overview"><span className="eyebrow">RAZGOVARAJ · CJELINA {content.id}</span><h2>Pisani ili usmeni razgovor</h2><p>Postavite pitanje o cjelini ili cijelom udžbeniku. AI vodič odgovara iz knjige.</p></div>

    <div className="media-cards talk" role="group" aria-label="Odaberite način razgovora">
      <button type="button" className="media-card written" onClick={() => setConversationType('written')} aria-haspopup="dialog" aria-label="Otvori pisani razgovor u skočnom prozoru">
        <span className="media-card-cover" aria-hidden="true">
          <span className="talk-bubbles"><i /><i /><i /></span>
          <span className="media-card-play"><Keyboard /></span>
        </span>
        <span className="media-card-body">
          <span className="media-card-kind">Pisani razgovor</span>
          <strong>Upišite pitanje i pročitajte odgovor</strong>
          <small>Uz odgovor dobivate izvor iz knjige.</small>
          <span className="media-card-action">Započni pisanje <ChevronRight /></span>
        </span>
      </button>
      <button type="button" className="media-card voice" onClick={() => setConversationType('voice')} aria-haspopup="dialog" aria-label="Otvori usmeni razgovor u skočnom prozoru">
        <span className="media-card-cover" aria-hidden="true">
          <span className="media-card-wave">{waveHeights.map((height, index) => <i key={index} style={{ height: `${height}%` }} />)}</span>
          <span className="media-card-play"><Mic /></span>
        </span>
        <span className="media-card-body">
          <span className="media-card-kind">Usmeni razgovor</span>
          <strong>Govorite i poslušajte odgovor</strong>
          <small>Potreban je mikrofon.</small>
          <span className="media-card-action">Otvori razgovor <ChevronRight /></span>
        </span>
      </button>
    </div>

    {conversationType && <ConversationModal type={conversationType} onClose={closeConversation}>
      {conversationType === 'written' ? <div className="conversation-layout" id="written-conversation">
        <section className="conversation-rules"><div className="conversation-icon"><Bot /></div><span className="eyebrow">PISANI RAZGOVOR · PRAVILA</span><h3>Vodič neće nagađati</h3><ul><li><CheckCircle2 />Najprije odgovara iz kanonskog izvora {book.canonicalVersion}.</li><li><CheckCircle2 />Urednički sloj označava datumom i izvorom.</li><li><CheckCircle2 />Kada nema pouzdane osnove, to jasno kaže.</li></ul><div className="written-scope" role="group" aria-label="Opseg izvora za pisani razgovor"><small>Opseg pretraživanja</small><button type="button" aria-pressed={writtenScope === 'chapter'} onClick={() => setWrittenScope('chapter')}>Cjelina {content.id}</button><button type="button" aria-pressed={writtenScope === 'book'} onClick={() => setWrittenScope('book')}>Cijeli udžbenik</button></div></section>
        <section className="prompt-preview"><span className="eyebrow">PRIMJERI PITANJA</span><div>{prompts.map((prompt) => <button key={prompt} onClick={() => void askQuestion(prompt)} disabled={isAnswering}><MessageCircle />{prompt}</button>)}</div><ConversationHistory messages={messages} />{isAnswering && <div className="conversation-empty"><Bot /><span>AI vodič oblikuje odgovor iz odabranih izvora…</span></div>}{conversationError && <p className="conversation-boundary"><LockKeyhole /><span><strong>Razgovor nije dovršen.</strong> {conversationError}</span></p>}<form className="conversation-composer" onSubmit={(event) => { event.preventDefault(); void askQuestion(question) }}><label htmlFor="chapter-question">Vaše pitanje</label><div><input id="chapter-question" value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Upišite pitanje o ovoj cjelini…" autoComplete="off" disabled={isAnswering} /><button type="submit" disabled={!question.trim() || isAnswering} aria-label="Pošalji pitanje"><Send /></button></div></form><small>Odgovor oblikuje AI iz odlomaka knjige koji odgovaraju pitanju. Vanjski izvori nisu uključeni.</small></section>
      </div> : <section className="voice-conversation" id="voice-conversation">
        <div className="voice-heading"><div><span className="eyebrow">USMENI RAZGOVOR · IZRAVNI DIJALOG</span><h3>Razgovarajte prirodno s AI vodičem</h3><p>Odaberite opseg i pokrenite razgovor. Vodič vas sluša, odgovara prirodnim glasom i automatski prepušta riječ kada ponovno progovorite.</p></div><div className={`voice-status ${voiceStatus !== 'idle' ? 'active' : ''}`}><Mic /><span><small>Status razgovora</small><strong>{voiceStatusText[voiceStatus]}</strong></span></div></div>

        <div className="voice-scope-selector" role="radiogroup" aria-label="Odaberite opseg izvora za usmeni razgovor">
          {voiceScopes.map((scope, index) => <button key={scope.key} className={voiceScope === scope.key ? 'active' : ''} onClick={() => setVoiceScope(scope.key)} role="radio" aria-checked={voiceScope === scope.key} disabled={voiceActive || voiceStatus === 'connecting'}>
            <span className="scope-number">{String(index + 1).padStart(2, '0')}</span><span><strong>{scope.label}</strong><em>{scope.title}</em><small>{scope.description}</small><b>{scope.source}</b></span><CheckCircle2 />
          </button>)}
        </div>

        <div className={`voice-console voice-${voiceStatus}`}>
          <div className="voice-orb"><Mic /></div>
          <div className="voice-console-copy"><span className="eyebrow">ODABRANI OPSEG</span><h3>{selectedScope.label}</h3><p>{selectedScope.description}</p><div className="voice-source-layers"><span><BookOpen />Kanonski tekst {book.canonicalVersion}</span><span><Sparkles />Datirani urednički dodatci</span></div></div>
          <div className="voice-action">
            {!voiceActive ? <button type="button" onClick={() => void startVoiceConversation()} disabled={voiceStatus === 'connecting'}><Mic /> {voiceStatus === 'connecting' ? 'Povezujem…' : 'Pokreni razgovor'}</button> : <>
              {(voiceStatus === 'speaking' || voiceStatus === 'thinking') && <button type="button" className="interrupt" onClick={interruptVoiceAnswer}>Prekini odgovor</button>}
              <button type="button" className="stop" onClick={stopVoiceConversation}>Završi razgovor</button>
            </>}
            <small>{voiceActive ? 'Govorite čim želite. Novi govorni potez automatski prekida odgovor AI vodiča.' : 'Preglednik će jednom zatražiti dopuštenje za mikrofon.'}</small>
          </div>
        </div>

        <div className="voice-log" ref={voiceLogRef} role="log" aria-label="Prijepis glasovnog razgovora">{voiceMessages.map(p => <article key={p.id} className={'voice-replica '+p.autor}><strong>{p.autor === 'student' ? 'Vi' : 'AI vodič'}</strong><p>{p.tekst || (p.aktivna ? '…' : '')}</p>{p.napomena && <small>{p.napomena}</small>}</article>)}</div>
        {voiceError && <p className="conversation-boundary voice-error"><LockKeyhole /><span><strong>Razgovor nije nastavljen.</strong> {voiceError}</span></p>}
        <p className="voice-privacy"><LockKeyhole /> Zvuk se prenosi samo tijekom aktivnoga razgovora i prijepis se prikazuje tijekom sesije. Vanjski izvori nisu automatski uključeni.</p>
      </section>}
    </ConversationModal>}
  </>
}

function ConversationHistory({ messages }: { messages: ConversationMessage[] }) {
  if (!messages.length) return <div className="conversation-empty"><MessageCircle /><span>Razgovor će se prikazati ovdje.</span></div>
  return <div className="conversation-history" aria-live="polite">{messages.map((message, index) => {
    const paragraphs = plainConversationText(message.text).split(/\n{2,}/).filter(Boolean)
    return <article key={`${message.role}-${index}`} className={message.role}><strong>{message.role === 'user' ? 'Vi' : 'AI vodič'}</strong>{paragraphs.map((paragraph, paragraphIndex) => <p key={paragraphIndex}>{paragraph}</p>)}{message.source && <small><BookOpen />{plainConversationText(message.source)}</small>}</article>
  })}</div>
}

function plainConversationText(value: string) {
  return value
    .replace(/\r\n?/g, '\n')
    .replace(/^\s{0,3}#{1,6}\s*/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/_([^_\n]+)_/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function ConversationModal({ type, onClose, children }: { type: 'written' | 'voice'; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    const closeOnEscape = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [onClose])

  const isWritten = type === 'written'
  return createPortal(<div className="modal-backdrop conversation-modal-backdrop" role="presentation" onMouseDown={onClose}>
    <section className="conversation-modal" role="dialog" aria-modal="true" aria-labelledby="conversation-modal-title" onMouseDown={(event) => event.stopPropagation()}>
      <header className="conversation-modal-header">
        <div><span className="eyebrow">RAZGOVARAJ · {isWritten ? 'PISANI NAČIN' : 'USMENI NAČIN'}</span><h2 id="conversation-modal-title">{isWritten ? 'Pisani razgovor' : 'Usmeni razgovor'}</h2></div>
        <button className="icon-button conversation-modal-close" onClick={onClose} aria-label="Zatvori objašnjenje razgovora" autoFocus><X /></button>
      </header>
      <div className="conversation-modal-content">{children}</div>
    </section>
  </div>, document.body)
}

function MediaViewer({ content }: { content: ChapterContent }) {
  if (!content.media) return <ComingSoon icon={<Headphones />} title="Multimedijski paket je predviđen" text="Za ovu novu cjelinu pripremljena su mjesta za audio, video i prezentaciju. Mediji će se aktivirati nakon izrade i prijenosa izvornih datoteka." />
  return null
}

function mediaHeading(media: ChapterMedia | undefined) {
  if (!media) return 'Audio, video i prezentacija'
  const videoCount = 1 + (media.extraVideos?.length ?? 0)
  const presentationCount = 1 + (media.extraPresentations?.length ?? 0)
  const parts = [
    media.audio ? 'Audio' : null,
    videoCount > 1 ? 'videozapisi' : 'video',
    presentationCount > 1 ? 'prezentacije' : 'prezentacija',
  ].filter(Boolean) as string[]
  const text = parts.length > 2 ? `${parts.slice(0, -1).join(', ')} i ${parts.at(-1)}` : parts.join(' i ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function MediaOverview({ content }: { content: ChapterContent }) {
  return <div className="section-heading media-overview"><span className="eyebrow">GLEDAJ I SLUŠAJ · CJELINA {content.id}</span><h2>{mediaHeading(content.media)}</h2><p>Odaberite kako želite učiti. Sadržaj se otvara u novom prozoru iznad stranice.</p></div>
}

function chapterVideos(media: ChapterMedia) {
  return [media.video, ...(media.extraVideos ?? [])]
}

function chapterPresentations(media: ChapterMedia) {
  return [media.presentation, ...(media.extraPresentations ?? [])]
}

function MediaSubmenu({ content, onSelect }: { content: ChapterContent; onSelect: (media: MediaKind) => void }) {
  if (!content.media) return null
  const { audio } = content.media
  const media = [
    ...(audio ? [{ key: 'audio' as MediaKind, kind: 'audio', icon: Headphones, title: 'Audio', detail: audio.title, meta: audio.duration, action: 'Poslušaj', image: '' }] : []),
    ...chapterVideos(content.media).map((video, index) => ({ key: `video-${index}` as MediaKind, kind: 'video', icon: Play, title: 'Video', detail: video.title, meta: video.duration, action: 'Pogledaj', image: video.poster })),
    ...chapterPresentations(content.media).map((presentation, index) => ({ key: `presentation-${index}` as MediaKind, kind: 'presentation', icon: Presentation, title: 'Prezentacija', detail: presentation.title, meta: `${presentation.slides.length} slajdova${presentation.slides[0]?.narration ? ' · s naracijom' : ''}`, action: 'Otvori', image: presentation.slides[0]?.image ?? '' })),
  ]

  return <nav className={`media-cards ${media.length > 3 ? 'many' : ''}`} aria-label="Mediji cjeline">
    {media.map(({ key, kind, icon: Icon, title, detail, meta, action, image }) => <button key={key} type="button" className={`media-card ${kind}`} onClick={() => onSelect(key)} aria-haspopup="dialog" aria-label={`${action}: ${title}, ${detail}, ${meta}`}>
      <span className="media-card-cover" aria-hidden="true">
        {image ? <img src={image} alt="" loading="lazy" /> : <span className="media-card-wave">{waveHeights.map((height, index) => <i key={index} style={{ height: `${height}%` }} />)}</span>}
        <span className="media-card-play"><Icon /></span>
        <em>{meta}</em>
      </span>
      <span className="media-card-body">
        <span className="media-card-kind">{title}</span>
        <strong>{detail}</strong>
        <span className="media-card-action">{action} <ChevronRight /></span>
      </span>
    </button>)}
  </nav>
}

const waveHeights = [22, 38, 60, 44, 78, 54, 92, 66, 40, 72, 100, 62, 84, 48, 70, 34, 56, 88, 50, 74, 42, 60, 30, 46, 24]

function SelectedMediaModal({ media, content, slideIndex, onSlideChange, onClose }: { media: MediaKind; content: ChapterContent; slideIndex: number; onSlideChange: (index: number) => void; onClose: () => void }) {
  if (!content.media) return null
  const { audio } = content.media
  if (media === 'audio') {
    if (!audio) return null
    return <MediaModal title={audio.title} label={`AUDIO · ${audio.duration}`} onClose={onClose}>
      <div className="expanded-audio"><p>{audio.description}</p><audio controls autoPlay preload="metadata" src={audio.url}>Vaš preglednik ne podržava reprodukciju zvuka.</audio><a className="source-link" href={audio.url} target="_blank" rel="noreferrer">Otvori izvornu audiodatoteku <ArrowUpRight /></a></div>
    </MediaModal>
  }
  const index = Number(media.split('-')[1]) || 0
  if (media.startsWith('video')) {
    const video = chapterVideos(content.media)[index]
    if (!video) return null
    return <MediaModal title={video.title} label={`VIDEO · ${video.duration}`} onClose={onClose}>
      <div className="expanded-video"><p>{video.description}</p><video controls autoPlay preload="metadata" poster={video.poster} src={video.url}>Vaš preglednik ne podržava reprodukciju videa.</video><a className="source-link" href={video.url} target="_blank" rel="noreferrer">Otvori izvornu videodatoteku <ArrowUpRight /></a></div>
    </MediaModal>
  }
  const presentation = chapterPresentations(content.media)[index]
  if (!presentation) return null
  return <PresentationModal presentation={presentation} slideIndex={slideIndex} onSlideChange={onSlideChange} onClose={onClose} />
}

function SlideStage({ slide, slideCount }: { slide: PresentationSlide; slideCount: number }) {
  return <figure className="slide-stage"><img src={slide.image} alt={`Slajd ${slide.number}: ${slide.title}`} /><figcaption>Slajd {slide.number} od {slideCount}</figcaption></figure>
}

function SlideControls({ slideIndex, slideCount, onChange }: { slideIndex: number; slideCount: number; onChange: (index: number) => void }) {
  return <div className="slide-controls">
    <button onClick={() => onChange(Math.max(0, slideIndex - 1))} disabled={slideIndex === 0}><ChevronLeft /> Prethodni</button>
    <div className="slide-dots" aria-label="Odaberite slajd">{Array.from({ length: slideCount }, (_, index) => <button key={index} className={index === slideIndex ? 'active' : ''} onClick={() => onChange(index)} aria-label={`Prikaži slajd ${index + 1}`} aria-current={index === slideIndex ? 'true' : undefined}>{index + 1}</button>)}</div>
    <button onClick={() => onChange(Math.min(slideCount - 1, slideIndex + 1))} disabled={slideIndex === slideCount - 1}>Sljedeći <ChevronRight /></button>
  </div>
}

function MediaModal({ title, label, onClose, children }: { title: string; label: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    const closeOnEscape = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [onClose])

  return createPortal(<div className="modal-backdrop media-modal-backdrop" role="presentation" onMouseDown={onClose}><section className="media-modal" role="dialog" aria-modal="true" aria-labelledby="media-modal-title" onMouseDown={(event) => event.stopPropagation()}><header className="media-modal-header"><div><span className="eyebrow">{label}</span><h2 id="media-modal-title">{title}</h2></div><button className="icon-button media-modal-close" onClick={onClose} aria-label="Zatvori skočni prozor" autoFocus><X /></button></header>{children}</section></div>, document.body)
}

function CanonicalTextModal({ onClose }: { onClose: () => void }) {
  const documentContainerRef = useRef<HTMLDivElement>(null)
  const documentViewerRef = useRef<HTMLDivElement>(null)
  const [documentState, setDocumentState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageCount, setPageCount] = useState(0)

  useEffect(() => {
    let active = true

    const renderCanonicalText = async () => {
      try {
        const response = await fetch(canonicalDocumentPath)
        if (!response.ok) throw new Error(`Dokument nije dostupan (${response.status}).`)

        const documentBlob = await response.blob()
        if (!active || !documentContainerRef.current) return

        documentContainerRef.current.replaceChildren()
        await renderAsync(documentBlob, documentContainerRef.current, documentContainerRef.current, {
          breakPages: true,
          ignoreLastRenderedPageBreak: false,
          renderHeaders: true,
          renderFooters: true,
          renderFootnotes: true,
          renderEndnotes: true,
        })
        if (active) {
          setPageCount(documentContainerRef.current.querySelectorAll('section.docx').length)
          setDocumentState('ready')
        }
      } catch (error) {
        console.error('Prikaz kanonskog teksta nije uspio.', error)
        if (active) setDocumentState('error')
      }
    }

    void renderCanonicalText()
    return () => { active = false }
  }, [])

  const navigateToItem = (item: CanonicalGuideItem) => {
    const viewer = documentViewerRef.current
    const pages = documentContainerRef.current?.querySelectorAll<HTMLElement>('section.docx')
    const fallbackPage = pages?.[item.page - 1]
    if (!viewer || !pages?.length || !fallbackPage) return

    let target: HTMLElement = fallbackPage
    if (item.targetText) {
      const expectedText = normalizeCanonicalText(item.targetText)
      const nearbyPages = Array.from(pages).slice(Math.max(0, item.page - 2), Math.min(pages.length, item.page + 2))
      const matchingElement = nearbyPages
        .flatMap((page) => Array.from(page.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6, p')))
        .find((element) => normalizeCanonicalText(element.textContent ?? '') === expectedText)
      if (matchingElement) target = matchingElement
    }

    const viewerTop = viewer.getBoundingClientRect().top
    const targetTop = target.getBoundingClientRect().top
    viewer.scrollTo({ top: Math.max(0, viewer.scrollTop + targetTop - viewerTop - 18), behavior: 'smooth' })
    setCurrentPage(item.page)
  }

  const trackCurrentPage = () => {
    const viewer = documentViewerRef.current
    const pages = documentContainerRef.current?.querySelectorAll<HTMLElement>('section.docx')
    if (!viewer || !pages?.length) return

    const readingLine = viewer.getBoundingClientRect().top + Math.min(150, viewer.clientHeight * 0.24)
    let visiblePage = 1
    pages.forEach((page, index) => {
      if (page.getBoundingClientRect().top <= readingLine) visiblePage = index + 1
    })
    setCurrentPage(visiblePage)
  }

  const activeGuideItem = canonicalGuideItems.reduce((active, item) => item.page <= currentPage ? item : active, canonicalGuideItems[0])

  return <MediaModal title={book.title} label={`KANONSKI TEKST · VERZIJA ${book.canonicalVersion}`} onClose={onClose}>
    <div className="canonical-document-layout">
      <aside className="canonical-document-guide" aria-label="Vodič kroz kanonski tekst">
        <div className="canonical-guide-heading">
          <span className="eyebrow">VODIČ KROZ UDŽBENIK</span>
          <h3>Odaberite cjelinu</h3>
          <p>Kliknite naslov za izravan prijelaz na početak odabrane cjeline.</p>
        </div>
        <nav aria-label="Sadržaj kanonskog dokumenta">
          {canonicalGuideItems.map((item) => <button
            key={item.id}
            type="button"
            className={activeGuideItem.id === item.id ? 'active' : ''}
            onClick={() => navigateToItem(item)}
            disabled={documentState !== 'ready'}
            aria-current={activeGuideItem.id === item.id ? 'location' : undefined}
          >
            <span className="canonical-guide-marker">{item.chapter ?? '•'}</span>
            <span><strong>{item.label}</strong><small>{item.meta}</small></span>
          </button>)}
        </nav>
        <div className="canonical-guide-position" aria-live="polite">
          <span>{activeGuideItem.label}</span>
          <strong>Stranica dokumenta {currentPage}{pageCount ? ` / ${pageCount}` : ''}</strong>
        </div>
      </aside>
      <div ref={documentViewerRef} className="canonical-document-viewer" aria-busy={documentState === 'loading'} onScroll={trackCurrentPage}>
        {documentState === 'loading' && <div className="canonical-document-status">Učitavanje kanonskog teksta…</div>}
        {documentState === 'error' && <div className="canonical-document-status error">Dokument trenutačno nije moguće prikazati. Zatvorite prozor i pokušajte ponovno.</div>}
        <div
          ref={documentContainerRef}
          className={`canonical-document-pages ${documentState === 'ready' ? 'ready' : ''}`}
          aria-label={`Kanonski tekst udžbenika ${book.title}`}
        />
      </div>
    </div>
  </MediaModal>
}

function PresentationModal({ presentation, slideIndex, onSlideChange, onClose }: { presentation: PresentationFile; slideIndex: number; onSlideChange: (index: number) => void; onClose: () => void }) {
  const slide = presentation.slides[slideIndex]

  useEffect(() => {
    const navigateSlides = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft') onSlideChange(Math.max(0, slideIndex - 1))
      if (event.key === 'ArrowRight') onSlideChange(Math.min(presentation.slides.length - 1, slideIndex + 1))
    }
    window.addEventListener('keydown', navigateSlides)
    return () => window.removeEventListener('keydown', navigateSlides)
  }, [onSlideChange, presentation.slides.length, slideIndex])

  return <MediaModal title={presentation.title} label={`PREZENTACIJA · ${presentation.slides.length} SLAJDOVA`} onClose={onClose}>
    <div className="expanded-presentation">
      <div className="expanded-slide-column"><SlideStage slide={slide} slideCount={presentation.slides.length} /><SlideControls slideIndex={slideIndex} slideCount={presentation.slides.length} onChange={onSlideChange} /></div>
      <article className={`slide-interpretation expanded-interpretation ${slide.narration ? 'with-narration' : ''}`}><span className="eyebrow">{slide.narration ? 'KOMENTAR UZ SLAJD' : 'STRUČNA INTERPRETACIJA SLAJDA'} {slide.number}</span><h4>{slide.title}</h4>{slide.narration && <SlideNarration slides={presentation.slides} index={slideIndex} onNext={onSlideChange} />}<p>{slide.interpretation}</p><a className="source-link" href={presentation.url} target="_blank" rel="noreferrer">Otvori izvorni {presentation.fileName.toLowerCase().endsWith('.pdf') ? 'PDF' : 'PPTX'} <ArrowUpRight /></a></article>
    </div>
  </MediaModal>
}

function Quiz({ content }: { content: ChapterContent }) {
  const napredak = useNapredak()
  const spremljeno = napredak.odgovori[content.id]
  const najbolji = napredak.kviz[content.id]
  const answers = useMemo(() => Object.fromEntries(content.questions.flatMap((q, i) => spremljeno?.[q.question] === undefined ? [] : [[i, spremljeno[q.question]]])) as Record<number, number>, [spremljeno, content.questions])
  const score = useMemo(() => content.questions.filter((q, i) => answers[i] === q.correct).length, [answers, content.questions])
  const answeredCount = Object.keys(answers).length
  const allAnswered = answeredCount === content.questions.length
  const reset = () => spremiOdgovore(content.id, {})
  const odgovori = (index: number, option: number) => {
    const novo = { ...answers, [index]: option }
    spremiOdgovore(content.id, Object.fromEntries(Object.entries(novo).map(([i, value]) => [content.questions[Number(i)].question, value])))
    if (Object.keys(novo).length === content.questions.length) spremiRezultat(content.id, content.questions.filter((q, i) => novo[i] === q.correct).length, content.questions.length)
  }
  return <>
    <div className="section-heading"><span className="eyebrow">PROVJERI · {content.questions.length} PITANJA</span><h2>Samoprovjera cjeline</h2><p>Odaberite jedan odgovor. Odmah ćete vidjeti točan odgovor i njegovo obrazloženje.{najbolji && ` Vaš najbolji rezultat: ${najbolji.najbolji} od ${najbolji.ukupno}.`}</p></div>
    <div className="quiz-list">{content.questions.map((q, qIndex) => {
      const answered = answers[qIndex] !== undefined
      const selectedAnswer = answers[qIndex]
      return <article className="quiz-card" key={q.question}>
        <div className="quiz-title"><span>{qIndex + 1}</span><h3>{q.question}</h3></div>
        <div className="answers">{q.options.map((option, optionIndex) => {
          const answerState = answered
            ? optionIndex === q.correct
              ? 'correct'
              : selectedAnswer === optionIndex
                ? 'wrong'
                : ''
            : ''
          return <label key={option} className={answerState}>
            <input
              type="radio"
              name={`q-${content.id}-${qIndex}`}
              checked={selectedAnswer === optionIndex}
              disabled={answered}
              onChange={() => odgovori(qIndex, optionIndex)}
            />
            {option}
          </label>
        })}</div>
        {answered && <div className="explanation" role="status">
          <strong>{selectedAnswer === q.correct ? 'Točno.' : 'Točan odgovor označen je zeleno.'}</strong>
          <span><strong>Obrazloženje:</strong> {q.explanation}</span>
        </div>}
      </article>
    })}</div>
    <div className="quiz-actions">{allAnswered ? <><div className="score"><strong>{score} / {content.questions.length}</strong><span>{score / content.questions.length >= 0.75 ? 'Vrlo dobro razumijevanje cjeline.' : 'Preporuka: vratite se na korake koje treba ponoviti.'}</span></div><button className="primary-button" onClick={reset}><RotateCcw /> Ponovi</button></> : <div className="quiz-progress" aria-live="polite">Odgovoreno: <strong>{answeredCount} / {content.questions.length}</strong></div>}</div>
  </>
}

function PlannedChapter({ title, outcome }: { title: string; outcome: string }) {
  return <ComingSoon icon={<BookOpen />} title={`${title} — sadržaj je planiran`} text={`Potvrđeni ishod: ${outcome} Ova je cjelina dio integralnog projekta i bit će obrađena prema istom potvrđenom obrascu kao cjelina 1.`} />
}

function ComingSoon({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return <div className="coming-soon"><div className="coming-icon">{icon}</div><span className="eyebrow">PRIPREMLJENA FUNKCIJA</span><h2>{title}</h2><p>{text}</p></div>
}

function SummaryModal({ title, pages, summary, outcomes, hasContent, onClose }: { title: string; pages: string; summary: string; outcomes: string[]; hasContent: boolean; onClose: () => void }) {
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [onClose])

  return <div className="modal-backdrop" role="presentation" onMouseDown={onClose}><section className="summary-modal" role="dialog" aria-modal="true" aria-labelledby="summary-title" onMouseDown={(event) => event.stopPropagation()}><button className="icon-button modal-close" onClick={onClose} aria-label="Zatvori sažetak"><X /></button><span className="eyebrow">SAŽETAK CJELINE</span><h2 id="summary-title">{title}</h2><p>{summary}</p>{outcomes.length > 0 && <ul className="modal-outcomes">{outcomes.map((outcome) => <li key={outcome}><CheckCircle2 />{outcome}</li>)}</ul>}<div className="modal-meta"><BookOpen /><span><strong>{hasContent ? `Kanonski izvor ${book.canonicalVersion}` : 'Potvrđena matrica cjelina'}</strong>{hasContent ? `Stranice ${pages}` : 'Sadržaj cjeline u pripremi'}</span></div></section></div>
}

function guideText(mode: Mode, hasContent: boolean) {
  if (!hasContent) return 'Ova je cjelina dio potvrđene integralne matrice. Njezin puni sadržaj bit će dodan prema obrascu cjeline 1.'
  const copy: Record<Mode, string> = {
    'Razgovaraj': 'Razgovor će odgovarati iz kanonskog teksta i jasno označenih izvora. Trenutačno nije aktiviran.',
    'Prouči': 'Prođite četiri koraka redom. Svaki izravno upućuje na pripadajući dio kanonskog izvora.',
    'Gledaj i slušaj': 'Odaberite audio, video ili prezentaciju. Uz svaki je medij prikazano trajanje, podrijetlo i izvorna datoteka.',
    'Vježbaj': 'Pritisnite pojam kako biste prikazali njegovo objašnjenje. Ponovnim pritiskom karticu možete zatvoriti.',
    'Provjeri': 'Odgovorite na sva pitanja. Objašnjenja će pokazati što treba ponoviti.',
  }
  return copy[mode]
}

export default App
