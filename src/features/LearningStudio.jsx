import { useMemo, useRef, useState } from 'react'
import { callAi } from '../lib/aiClient.js'
import { idbDelete, idbDeletePrefix, idbGet, idbSet } from '../lib/idb.js'
import { addDocument, newId, removeDocument, updateDocument } from '../lib/learningStore.js'
import { finalizeOutline, pageGroupOutline } from '../lib/outline.js'
import { documentTopics, findTopic, pageLabel, universityTopics } from '../lib/topicRegistry.js'
import { validateOutline } from '../shared/aiContracts.js'
import { Empty, ErrorNote, Icon, Loading, PageHeader, StatusPill, formatDate, useLearning } from './shared.jsx'
import TopicWorkspace from './TopicWorkspace.jsx'

const STRUCTURE_LABELS = { 'pdf-bookmarks': 'From the PDF’s own bookmarks', headings: 'Detected from heading font sizes', pages: 'Grouped by pages (no headings found)', ai: 'Organised by AI from the document text' }

function UploadCard() {
  const { update, navigate } = useLearning()
  const input = useRef(null)
  const [progress, setProgress] = useState(null)
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)
  async function handle(file) {
    if (!file) return
    setError(''); setProgress({ label: 'Opening PDF…', value: 0 })
    let task
    try {
      const processing = await import('../lib/docProcessing.js')
      const opened = await processing.openPdf(file)
      task = opened.task
      const { pdf } = opened
      const { pages, lines } = await processing.extractPages(pdf, (done, total) => setProgress({ label: `Reading page ${done} of ${total}…`, value: done / total }))
      setProgress({ label: 'Understanding the document structure…', value: 1 })
      const bookmarks = await processing.bookmarkHeadings(pdf)
      const structure = processing.detectStructure({ pages, lines, bookmarks })
      const scannedPages = pages.filter(({ text }) => text.replace(/\s/g, '').length < processing.SCANNED_PAGE_CHARS).map(({ pageNumber }) => pageNumber)
      if (scannedPages.length === pages.length && !structure.chapters.length) structure.chapters = finalizeOutline([{ title: 'Scanned pages', pageStart: 1, pageEnd: pages.length, topics: [] }])
      const id = newId('doc')
      await idbSet(`pages:${id}`, pages)
      await idbSet(`file:${id}`, await file.arrayBuffer()).catch(() => {})
      await idbSet(`headings:${id}`, structure.headings.slice(0, 300)).catch(() => {})
      const doc = { id, filename: file.name, title: file.name.replace(/\.pdf$/i, ''), size: file.size, pageCount: pages.length, addedAt: new Date().toISOString(), structureSource: structure.source, outline: { chapters: structure.chapters }, scannedPages, beyondSyllabus: [], characters: pages.reduce((sum, { text }) => sum + text.length, 0) }
      update((state) => addDocument(state, doc))
      navigate('studio', id)
    } catch (uploadError) {
      setError(uploadError.message || 'Could not process this PDF.')
    } finally {
      await task?.destroy?.()
      setProgress(null)
      if (input.current) input.current.value = ''
    }
  }
  return <section className={`k-upload ${dragging ? 'dragging' : ''}`} onDragOver={(event) => { event.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); handle(event.dataTransfer.files?.[0]) }}>
    <span className="k-upload-icon"><Icon name="upload" size={22} /></span>
    <div><h2>Add a learning resource</h2><p>Upload a textbook, lecture notes or a research paper (PDF, up to 600 pages / 60 MB). KliQ reads it in your browser, finds its chapters and topics, and keeps page references.</p></div>
    <input ref={input} type="file" accept="application/pdf,.pdf" className="sr-only" id="studio-upload" onChange={(event) => handle(event.target.files?.[0])} disabled={Boolean(progress)} />
    <label htmlFor="studio-upload" className={`primary-button ${progress ? 'disabled' : ''}`}>{progress ? 'Processing…' : 'Choose PDF'}</label>
    {progress && <div className="k-upload-progress" role="status"><span>{progress.label}</span><span className="k-bar"><i style={{ width: `${Math.round(progress.value * 100)}%` }} /></span></div>}
    <ErrorNote message={error} />
  </section>
}

function DocumentList() {
  const { learning, navigate, update } = useLearning()
  if (!learning.documents.length) return <Empty title="Your studio is empty.">Upload your first PDF above. Each document becomes a structured learning workspace with every AI learning mode.</Empty>
  return <div className="k-doc-grid">{learning.documents.map((doc) => {
    const topicCount = doc.outline.chapters.reduce((sum, { topics }) => sum + topics.length, 0)
    return <article className="k-doc-card" key={doc.id}>
      <button type="button" className="k-doc-open" onClick={() => navigate('studio', doc.id)}><span className="k-doc-badge">PDF</span><strong>{doc.title}</strong><small>{doc.pageCount} pages · {doc.outline.chapters.length} chapters · {topicCount} topics</small><small>{STRUCTURE_LABELS[doc.structureSource]}{doc.scannedPages.length ? ` · ${doc.scannedPages.length} scanned page${doc.scannedPages.length === 1 ? '' : 's'} need OCR` : ''}</small><small>Added {formatDate(doc.addedAt)}</small></button>
      <button type="button" className="k-icon-button" aria-label={`Delete ${doc.title}`} onClick={() => { if (!window.confirm(`Delete “${doc.title}” and its generated lessons from this browser? Test history stays.`)) return; update((state) => removeDocument(state, doc.id)); idbDelete(`pages:${doc.id}`).catch(() => {}); idbDelete(`file:${doc.id}`).catch(() => {}); idbDelete(`headings:${doc.id}`).catch(() => {}); idbDeletePrefix(`gen:d~${doc.id}~`).catch(() => {}); idbDeletePrefix(`chat:d~${doc.id}~`).catch(() => {}) }}><Icon name="trash" size={16} /></button>
    </article>
  })}</div>
}

function DocumentTools({ doc }) {
  const { update, health, learning, subjects } = useLearning()
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const aiReady = health?.configured && learning.settings.aiConsent
  async function organise() {
    setBusy('organise'); setError(''); setMessage('')
    try {
      const pages = (await idbGet(`pages:${doc.id}`)) || []
      const headings = (await idbGet(`headings:${doc.id}`)) || []
      const result = await callAi('outline', { filename: doc.filename, pageCount: doc.pageCount, pages: pages.filter(({ text }) => text.trim()).map(({ pageNumber, text }) => ({ pageNumber, text: text.slice(0, Math.max(300, Math.floor(70000 / Math.max(1, pages.length)))) })), headings })
      const chapters = finalizeOutline(validateOutline(result, doc.pageCount), `r${Date.now().toString(36)}`)
      if (!chapters.length) throw new Error('The AI outline was not usable. Your current structure was kept.')
      if (!window.confirm(`AI found ${chapters.length} chapters and ${chapters.reduce((sum, { topics }) => sum + topics.length, 0)} topics. Replace the current structure? Links to old topics will be removed; your test history is kept.`)) return
      update((state) => ({ ...updateDocument(state, doc.id, { outline: { chapters }, structureSource: 'ai' }), links: state.links.filter(({ docKey }) => !docKey.startsWith(`d~${doc.id}~`)) }))
      setMessage('Structure updated by AI.')
    } catch (requestError) { setError(requestError.message) } finally { setBusy('') }
  }
  async function runOcr() {
    setBusy('ocr'); setError(''); setMessage('')
    let task
    try {
      const buffer = await idbGet(`file:${doc.id}`)
      if (!buffer) throw new Error('The original PDF is not stored in this browser, so OCR cannot run. Upload the PDF again.')
      const { getDocument } = await import('pdfjs-dist')
      const processing = await import('../lib/docProcessing.js')
      task = getDocument({ data: new Uint8Array(buffer.slice(0)) })
      const pdf = await task.promise
      const pages = (await idbGet(`pages:${doc.id}`)) || []
      const batch = doc.scannedPages.slice(0, 20)
      const done = []
      for (const [index, pageNumber] of batch.entries()) {
        setMessage(`Reading scanned page ${pageNumber} (${index + 1} of ${batch.length})…`)
        const image = await processing.renderPageJpeg(pdf, pageNumber)
        const { text } = await callAi('ocr', { image })
        const page = pages.find((item) => item.pageNumber === pageNumber)
        if (page) { page.text = text; page.ocr = true }
        done.push(pageNumber)
        await idbSet(`pages:${doc.id}`, pages)
      }
      const remaining = doc.scannedPages.filter((page) => !done.includes(page))
      let patch = { scannedPages: remaining, ocrPages: [...(doc.ocrPages || []), ...done] }
      if (doc.structureSource === 'pages' || doc.outline.chapters[0]?.title === 'Scanned pages') {
        patch = { ...patch, outline: { chapters: finalizeOutline(pageGroupOutline(pages), `o${Date.now().toString(36)}`) }, structureSource: 'pages' }
      }
      update((state) => updateDocument(state, doc.id, patch))
      setMessage(`OCR finished for ${done.length} page${done.length === 1 ? '' : 's'}.${remaining.length ? ` ${remaining.length} remain; run OCR again to continue.` : ' You can now ask AI to organise the structure.'}`)
    } catch (requestError) { setError(requestError.message) } finally { await task?.destroy?.(); setBusy('') }
  }
  async function connect() {
    setBusy('map'); setError(''); setMessage('')
    try {
      const docTopics = documentTopics([doc]).map(({ key, title, chapterTitle }) => ({ key, title: `${chapterTitle} › ${title}` }))
      const uniTopics = universityTopics(subjects).map(({ key, title, subjectTitle }) => ({ key, title, subject: subjectTitle }))
      const result = await callAi('map', { docTopics, uniTopics })
      update((state) => {
        let next = updateDocument(state, doc.id, { beyondSyllabus: result.beyondSyllabus })
        const existing = new Set(next.links.map(({ docKey, uniKey }) => `${docKey}|${uniKey}`))
        const added = result.links.filter(({ docKey, uniKey }) => !existing.has(`${docKey}|${uniKey}`)).map((link) => ({ id: newId('link'), ...link, by: 'ai', createdAt: new Date().toISOString() }))
        next = { ...next, links: [...next.links, ...added] }
        return next
      })
      setMessage(`AI suggested ${result.links.length} syllabus link${result.links.length === 1 ? '' : 's'} and found ${result.beyondSyllabus.length} topic${result.beyondSyllabus.length === 1 ? '' : 's'} beyond your syllabus. Review or remove links from each topic.`)
    } catch (requestError) { setError(requestError.message) } finally { setBusy('') }
  }
  async function openOriginal(page = 1) {
    const buffer = await idbGet(`file:${doc.id}`)
    if (!buffer) { setError('The original PDF is not stored in this browser.'); return }
    const url = URL.createObjectURL(new Blob([buffer], { type: 'application/pdf' }))
    window.open(`${url}#page=${page}`, '_blank', 'noopener')
    setTimeout(() => URL.revokeObjectURL(url), 60000)
  }
  return <div className="k-doc-tools">
    <button type="button" className="secondary-button" onClick={() => openOriginal()}>Open original PDF</button>
    <button type="button" className="secondary-button" onClick={organise} disabled={!aiReady || Boolean(busy)} title={aiReady ? '' : 'Allow AI in any learning mode first'}>{busy === 'organise' ? 'Organising…' : 'Improve structure with AI'}</button>
    {doc.scannedPages.length > 0 && <button type="button" className="secondary-button" onClick={runOcr} disabled={!aiReady || !health?.ocr || Boolean(busy)}>{busy === 'ocr' ? 'Running OCR…' : `OCR ${Math.min(20, doc.scannedPages.length)} scanned page${doc.scannedPages.length === 1 ? '' : 's'}`}</button>}
    {subjects.length > 0 && <button type="button" className="secondary-button" onClick={connect} disabled={!aiReady || Boolean(busy)}>{busy === 'map' ? 'Connecting…' : 'Connect to my syllabus (AI)'}</button>}
    {!aiReady && <span className="k-help">AI tools unlock once AI is configured and allowed.</span>}
    {busy && <Loading label={message || 'Working…'} />}
    {!busy && message && <p className="k-note">{message}</p>}
    <ErrorNote message={error} />
  </div>
}

function DocumentView({ doc, topicKey }) {
  const { navigate, topics, analysis, learning } = useLearning()
  const [filter, setFilter] = useState('')
  const docTopicList = useMemo(() => documentTopics([doc]), [doc])
  const topic = topicKey ? findTopic(topics, topicKey) : null
  const query = filter.trim().toLowerCase()
  return <div className="k-studio">
    <aside className="k-tree" aria-label="Document chapters and topics">
      <button type="button" className="back-button" onClick={() => navigate('studio')}><Icon name="back" size={16} /> All documents</button>
      <button type="button" className={`k-tree-doc ${!topic ? 'active' : ''}`} onClick={() => navigate('studio', doc.id)}><strong>{doc.title}</strong><small>{doc.pageCount} pages · {docTopicList.length} topics</small></button>
      <label className="sr-only" htmlFor="tree-filter">Filter topics</label><input id="tree-filter" className="k-tree-filter" placeholder="Filter topics…" value={filter} onChange={(event) => setFilter(event.target.value)} />
      <ol className="k-tree-list">{doc.outline.chapters.map((chapter, chapterIndex) => {
        const visible = chapter.topics.filter((item) => !query || item.title.toLowerCase().includes(query) || chapter.title.toLowerCase().includes(query))
        if (!visible.length) return null
        return <li key={chapter.id}><p className="k-tree-chapter"><span>{String(chapterIndex + 1).padStart(2, '0')}</span>{chapter.title}<small>{pageLabel(chapter)}</small></p><ul>{visible.map((item) => {
          const key = `d~${doc.id}~${item.id}`
          const stats = analysis.topics[key]
          const studied = learning.topicState[key]?.studiedAt
          return <li key={item.id}><button type="button" className={key === topicKey ? 'active' : ''} onClick={() => navigate('studio', doc.id, key)}><span className={`k-dot ${stats?.status || (studied ? 'studied' : '')}`} aria-hidden="true" />{item.title}<small>{pageLabel(item)}</small></button></li>
        })}</ul></li>
      })}</ol>
    </aside>
    <div className="k-studio-main">{topic ? <TopicWorkspace topic={topic} /> : <div className="k-doc-overview">
      <PageHeader eyebrow="LEARNING STUDIO · DOCUMENT" title={doc.title} description={`${doc.pageCount} pages · ${doc.outline.chapters.length} chapters · ${docTopicList.length} topics · ${STRUCTURE_LABELS[doc.structureSource]}`} />
      <DocumentTools doc={doc} />
      {doc.scannedPages.length > 0 && <p className="k-note">{doc.scannedPages.length} page{doc.scannedPages.length === 1 ? '' : 's'} had no selectable text (likely scanned): pages {doc.scannedPages.slice(0, 12).join(', ')}{doc.scannedPages.length > 12 ? '…' : ''}. Run OCR to make them studyable.</p>}
      <section className="k-chapter-grid">{doc.outline.chapters.map((chapter, chapterIndex) => <article key={chapter.id} className="k-chapter-card"><p className="eyebrow">CHAPTER {chapterIndex + 1} · {pageLabel(chapter)}</p><h3>{chapter.title}</h3><ul>{chapter.topics.map((item) => { const key = `d~${doc.id}~${item.id}`; const stats = analysis.topics[key]; const beyond = doc.beyondSyllabus?.includes(key); const linked = learning.links.some(({ docKey }) => docKey === key); return <li key={item.id}><button type="button" className="k-link-button" onClick={() => navigate('studio', doc.id, key)}>{item.title}</button>{stats && <StatusPill status={stats.status} />}{linked && <span className="k-tag">in syllabus</span>}{beyond && <span className="k-tag beyond">beyond syllabus</span>}</li> })}</ul></article>)}</section>
    </div>}</div>
  </div>
}

export default function LearningStudio({ docId, topicKey }) {
  const { learning } = useLearning()
  const doc = docId ? learning.documents.find(({ id }) => id === docId) : null
  if (doc) return <DocumentView doc={doc} topicKey={topicKey} />
  return <div className="page-content k-page">
    <PageHeader eyebrow="LEARNING STUDIO" title="Learn anything from your own material" description="Upload a PDF and KliQ turns it into chapters and topics. Every topic gets deep explanations, a virtual teacher, web research with citations, revision notes, tests, flashcards and audio lessons." />
    {docId && <ErrorNote message="That document is not in this browser any more." />}
    <UploadCard />
    <h2 className="k-section-title">Your documents</h2>
    <DocumentList />
    <p className="k-help k-privacy">Your PDFs and extracted text are stored only in this browser (IndexedDB). When you use an AI mode, only the selected topic's text is sent to the AI provider through your local KliQ server. Upload only material you have the right to use for your own study.</p>
  </div>
}

export { Loading }
