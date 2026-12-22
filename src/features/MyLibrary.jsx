import { useState } from 'react'
import { removeNote } from '../lib/learningStore.js'
import Markdown from '../lib/Markdown.jsx'
import { documentTopics, findTopic, loadPages } from '../lib/topicRegistry.js'
import { Empty, ErrorNote, Icon, Loading, PageHeader, SourceBadge, formatDate, useLearning } from './shared.jsx'

function Search() {
  const { learning, navigate, topics } = useLearning()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run(event) {
    event.preventDefault()
    const term = query.trim().toLowerCase()
    if (term.length < 2) return
    setBusy(true); setError('')
    try {
      const hits = []
      for (const doc of learning.documents) {
        const pages = await loadPages(doc.id)
        const docTopicList = documentTopics([doc])
        for (const page of pages) {
          const at = page.text.toLowerCase().indexOf(term)
          if (at < 0) continue
          const topic = docTopicList.find(({ pageStart, pageEnd }) => page.pageNumber >= pageStart && page.pageNumber <= pageEnd)
          hits.push({ kind: 'page', id: `${doc.id}-${page.pageNumber}`, doc, page: page.pageNumber, topic, snippet: page.text.slice(Math.max(0, at - 90), at + term.length + 140) })
          if (hits.length > 80) break
        }
      }
      for (const note of learning.notes) if (`${note.title} ${note.text}`.toLowerCase().includes(term)) hits.push({ kind: 'note', id: note.id, note, topic: findTopic(topics, note.topicKey) })
      for (const topic of topics) if (topic.source === 'university' && topic.title.toLowerCase().includes(term)) hits.push({ kind: 'syllabus', id: topic.key, topic })
      setResults(hits)
    } catch (searchError) { setError(searchError.message) } finally { setBusy(false) }
  }
  return <section className="k-panel">
    <h2>Search everything</h2>
    <form className="k-inline-form" onSubmit={run}><label className="sr-only" htmlFor="library-search">Search</label><input id="library-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search your documents, saved notes and syllabus…" /><button className="primary-button" type="submit" disabled={busy || query.trim().length < 2}>Search</button></form>
    {busy && <Loading label="Searching…" />}
    <ErrorNote message={error} />
    {results && (results.length ? <ul className="k-search-results">{results.map((hit) => <li key={`${hit.kind}${hit.id}`}>
      {hit.kind === 'page' && <><span className="k-tag">Document · p. {hit.page}</span><button type="button" className="k-link-button" onClick={() => (hit.topic ? navigate('studio', hit.doc.id, hit.topic.key) : navigate('studio', hit.doc.id))}>{hit.doc.title}{hit.topic ? ` › ${hit.topic.title}` : ''}</button><p>…{hit.snippet}…</p></>}
      {hit.kind === 'note' && <><span className="k-tag">Saved note</span><strong>{hit.note.title}</strong><p>{hit.note.text.slice(0, 220)}…</p></>}
      {hit.kind === 'syllabus' && <><span className="k-tag">Syllabus</span><button type="button" className="k-link-button" onClick={() => navigate('topic', hit.topic.key)}>{hit.topic.title}</button><p>{hit.topic.groupLabel}</p></>}
    </li>)}</ul> : <p className="k-help">No matches.</p>)}
  </section>
}

function Notes() {
  const { learning, update, topics, navigate } = useLearning()
  const [open, setOpen] = useState(null)
  if (!learning.notes.length) return <Empty title="No saved notes yet.">Use “Save to My Library” on any explanation, research answer or revision sheet.</Empty>
  return <ul className="k-notes">{learning.notes.map((note) => { const topic = findTopic(topics, note.topicKey); return <li key={note.id}>
    <div className="k-note-head"><div><strong>{note.title}</strong><small className="k-block">{topic ? <><SourceBadge source={topic.source} /> {topic.groupLabel}</> : 'Archived topic'} · {formatDate(note.createdAt)}</small></div><div className="k-row-actions">{topic && <button type="button" className="k-chip" onClick={() => navigate('topic', topic.key)}>Open topic</button>}<button type="button" className="k-chip" onClick={() => setOpen(open === note.id ? null : note.id)}>{open === note.id ? 'Hide' : 'Read'}</button><button type="button" className="k-icon-button" aria-label="Delete note" onClick={() => { if (window.confirm('Delete this saved note?')) update((state) => removeNote(state, note.id)) }}><Icon name="trash" size={15} /></button></div></div>
    {open === note.id && <article className="k-reading"><Markdown text={note.text} /></article>}
  </li> })}</ul>
}

function Cards() {
  const { learning, topics, navigate } = useLearning()
  const cards = Object.values(learning.flashcards)
  if (!cards.length) return <Empty title="No flashcards yet.">Open any topic and choose Flashcards to generate a deck.</Empty>
  const groups = new Map()
  for (const card of cards) groups.set(card.topicKey, [...(groups.get(card.topicKey) || []), card])
  return <table className="k-table"><thead><tr><th>Topic</th><th>Cards</th><th>Due now</th><th>Difficult</th><th /></tr></thead><tbody>{[...groups.entries()].map(([key, items]) => { const topic = findTopic(topics, key); return <tr key={key}><td>{topic?.title || 'Archived topic'}</td><td>{items.length}</td><td>{items.filter((card) => Date.parse(card.due) <= Date.now()).length}</td><td>{items.filter(({ lastRating }) => lastRating === 'again' || lastRating === 'hard').length}</td><td>{topic && <button type="button" className="k-chip" onClick={() => navigate('topic', key, 'flashcards')}>Review</button>}</td></tr> })}</tbody></table>
}

export default function MyLibrary({ tab }) {
  const { navigate } = useLearning()
  const current = ['notes', 'cards', 'search'].includes(tab) ? tab : 'search'
  return <div className="page-content k-page">
    <PageHeader eyebrow="MY LIBRARY" title="Your personal knowledge base" description="Search across every uploaded document, your saved notes and your syllabus. Keep flashcard decks in one place." />
    <div className="k-filter-row" role="tablist">{[['search', 'Search'], ['notes', 'Saved notes'], ['cards', 'Flashcard decks']].map(([id, label]) => <button type="button" role="tab" aria-selected={current === id} className={current === id ? 'active' : ''} key={id} onClick={() => navigate('library', id)}>{label}</button>)}</div>
    {current === 'search' && <Search />}
    {current === 'notes' && <section className="k-panel"><Notes /></section>}
    {current === 'cards' && <section className="k-panel"><Cards /></section>}
  </div>
}
