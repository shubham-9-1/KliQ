import { useEffect, useRef, useState } from 'react'
import { callAi } from '../lib/aiClient.js'
import { idbGet, idbSet, idbDelete } from '../lib/idb.js'
import Markdown from '../lib/Markdown.jsx'
import { addFlashcards, addNote, addTask, dayKey, markTopic, recordRevision, reviewFlashcard, removeFlashcard, unmarkStudied } from '../lib/learningStore.js'
import { buildTopicContext, findTopic, pageLabel } from '../lib/topicRegistry.js'
import { AiGate, Empty, ErrorNote, Icon, Loading, SourceBadge, StatusPill, formatDate, useAsyncValue, useLearning } from './shared.jsx'
import { TestFlow } from './Assessment.jsx'

export const MODES = [
  { id: 'explain', label: 'Deep explanation', hint: 'Understand it step by step' },
  { id: 'teacher', label: 'AI teacher', hint: 'Ask, discuss, clear doubts' },
  { id: 'research', label: 'Research', hint: 'Go beyond with cited sources' },
  { id: 'revision', label: 'Quick revision', hint: 'Notes, formulas, memory hooks' },
  { id: 'practice', label: 'Practice & test', hint: 'Check real understanding' },
  { id: 'flashcards', label: 'Flashcards', hint: 'Active recall, spaced' },
  { id: 'audio', label: 'Audio lesson', hint: 'Listen on the go' },
]

function useGenerated(cacheKey) {
  const [value, setValue] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    let alive = true
    setLoading(true); setValue(null); setError('')
    idbGet(cacheKey).then((saved) => { if (alive) { setValue(saved || null); setLoading(false) } }).catch(() => alive && setLoading(false))
    return () => { alive = false }
  }, [cacheKey])
  async function generate(run) {
    setBusy(true); setError('')
    try {
      const result = await run()
      const saved = { ...result, generatedAt: new Date().toISOString() }
      setValue(saved)
      await idbSet(cacheKey, saved).catch(() => {})
      return saved
    } catch (requestError) {
      setError(requestError.message)
      return null
    } finally { setBusy(false) }
  }
  return { value, loading, busy, error, generate, setError }
}

function speak(text, { rate = 1, voice = null, onEnd } = {}) {
  if (!globalThis.speechSynthesis) return false
  const utterance = new SpeechSynthesisUtterance(text.replace(/[#*`|>]/g, ''))
  utterance.rate = rate
  if (voice) utterance.voice = voice
  if (onEnd) utterance.onend = onEnd
  speechSynthesis.speak(utterance)
  return true
}

function SaveNoteButton({ topic, title, text }) {
  const { update } = useLearning()
  const [saved, setSaved] = useState(false)
  return <button type="button" className="k-ghost-button" disabled={saved} onClick={() => { update((state) => addNote(state, { topicKey: topic.key, title, text, source: topic.source })); setSaved(true) }}><Icon name="bookmark" size={15} />{saved ? 'Saved to My Library' : 'Save to My Library'}</button>
}

function GeneratedMeta({ value, onRegenerate, busy }) {
  if (!value) return null
  return <div className="k-gen-meta"><span>Generated {formatDate(value.generatedAt, true)}{value.cached ? ' · from server cache' : ''}</span><button type="button" className="k-ghost-button" onClick={onRegenerate} disabled={busy}><Icon name="refresh" size={14} />Regenerate</button></div>
}

function ExplainMode({ topic, source }) {
  const { learning, update } = useLearning()
  const [level, setLevel] = useState(learning.settings.level)
  const [style, setStyle] = useState('deep')
  const language = learning.settings.language
  const generated = useGenerated(`gen:${topic.key}:explain:${level}:${style}:${language}`)
  const run = () => generated.generate(() => callAi('explain', { topic: topic.title, context: source.context, sourceType: source.sourceType, level, style, language }))
  return <div className="k-mode">
    <div className="k-mode-controls">
      <div className="k-segmented" role="group" aria-label="Explanation level">{['beginner', 'intermediate', 'advanced'].map((item) => <button type="button" key={item} aria-pressed={level === item} onClick={() => { setLevel(item); update((state) => ({ ...state, settings: { ...state.settings, level: item } })) }}>{item[0].toUpperCase() + item.slice(1)}</button>)}</div>
      <div className="k-segmented" role="group" aria-label="Explanation style">{[['deep', 'Full lesson'], ['simpler', 'Simpler'], ['examples', 'Worked examples']].map(([id, label]) => <button type="button" key={id} aria-pressed={style === id} onClick={() => setStyle(id)}>{label}</button>)}</div>
    </div>
    {generated.loading ? <Loading label="Loading saved explanation…" /> : generated.value ? <>
      <GeneratedMeta value={generated.value} busy={generated.busy} onRegenerate={run} />
      <article className="k-reading"><Markdown text={generated.value.text} /></article>
      <div className="k-row-actions"><SaveNoteButton topic={topic} title={`${topic.title} — ${style === 'deep' ? 'explanation' : style} (${level})`} text={generated.value.text} /><button type="button" className="k-ghost-button" onClick={() => { speechSynthesis?.cancel(); speak(generated.value.text) }} disabled={!globalThis.speechSynthesis}><Icon name="speaker" size={15} />Read aloud</button></div>
    </> : <div className="k-generate-card"><p>KliQ will teach <strong>{topic.title}</strong> at <strong>{level}</strong> level{source.sourceType === 'document' ? ', grounded in your document with page references' : source.hasMaterial ? ', using the syllabus and your linked material' : ', aligned to your syllabus line'}.</p><button type="button" className="primary-button" onClick={run} disabled={generated.busy}>{generated.busy ? 'Preparing your lesson…' : 'Generate explanation'}</button></div>}
    {generated.busy && <Loading label="Writing a step-by-step explanation. Long topics can take up to a minute…" />}
    <ErrorNote message={generated.error} onRetry={run} />
  </div>
}

function ResearchMode({ topic, source }) {
  const { health, learning } = useLearning()
  const [question, setQuestion] = useState('')
  const generated = useGenerated(`gen:${topic.key}:research`)
  const run = () => generated.generate(() => callAi('research', { topic: topic.title, context: source.context, sourceType: source.sourceType, question, language: learning.settings.language }))
  if (!health.research) return <Empty title="Web research is not available with the current AI provider.">Research mode uses Gemini's Grounding with Google Search to cite real web sources. Switch to Gemini in <code>.env</code> to enable it. KliQ will not show uncited "research".</Empty>
  return <div className="k-mode">
    <form className="k-inline-form" onSubmit={(event) => { event.preventDefault(); run() }}><label className="sr-only" htmlFor="research-focus">Research focus</label><input id="research-focus" value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Optional focus, e.g. recent applications in healthcare" maxLength={500} /><button className="primary-button" type="submit" disabled={generated.busy}>{generated.busy ? 'Researching…' : generated.value ? 'Research again' : 'Research this topic'}</button></form>
    <p className="k-help">Answers keep two parts apart: what your {source.sourceType === 'document' ? 'document' : 'syllabus material'} says, and what was found on the web. Each web claim links to its source.</p>
    {generated.busy && <Loading label="Searching the web and reading sources…" />}
    <ErrorNote message={generated.error} onRetry={run} />
    {generated.value && !generated.busy && <>
      <GeneratedMeta value={generated.value} busy={generated.busy} onRegenerate={run} />
      <article className="k-reading"><Markdown text={generated.value.text} /></article>
      <section className="k-sources"><h3>Web sources</h3>{generated.value.sources?.length ? <ol>{generated.value.sources.map((item) => <li key={item.uri}><a href={item.uri} target="_blank" rel="noreferrer noopener">{item.title}</a></li>)}</ol> : <p className="k-help">The model did not return any web sources for this answer, so treat its web section with caution.</p>}{generated.value.queries?.length > 0 && <p className="k-help">Searches used: {generated.value.queries.join(' · ')}</p>}</section>
      <SaveNoteButton topic={topic} title={`${topic.title} — research`} text={`${generated.value.text}\n\nSources:\n${(generated.value.sources || []).map(({ title, uri }) => `- [${title}](${uri})`).join('\n')}`} />
    </>}
  </div>
}

function TeacherMode({ topic, source, stats }) {
  const { learning } = useLearning()
  const [messages, setMessages] = useState([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [listening, setListening] = useState(false)
  const [voiceReplies, setVoiceReplies] = useState(false)
  const recognition = useRef(null)
  const endRef = useRef(null)
  const chatKey = `chat:${topic.key}`
  const SpeechRecognition = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition
  useEffect(() => { idbGet(chatKey).then((saved) => setMessages(Array.isArray(saved) ? saved : [])).catch(() => setMessages([])) }, [chatKey])
  useEffect(() => { endRef.current?.scrollIntoView?.({ block: 'nearest' }) }, [messages, busy])
  const progressNote = stats?.unique ? `formal accuracy ${Math.round(stats.accuracy * 100)}% over ${stats.unique} questions; weak concepts: ${stats.concepts.filter(({ status }) => status === 'weak').map(({ concept }) => concept).join(', ') || 'none detected'}` : 'no test data yet'
  async function send(text) {
    const message = text.trim()
    if (!message || busy) return
    const history = messages.slice(-16)
    const next = [...messages, { role: 'learner', text: message, at: new Date().toISOString() }]
    setMessages(next); setDraft(''); setBusy(true); setError('')
    try {
      const result = await callAi('teacher', { topic: topic.title, context: source.context, sourceType: source.sourceType, history, message, level: learning.settings.level, language: learning.settings.language, progressNote })
      const withReply = [...next, { role: 'tutor', text: result.text, at: new Date().toISOString() }]
      setMessages(withReply)
      idbSet(chatKey, withReply.slice(-60)).catch(() => {})
      if (voiceReplies) { speechSynthesis?.cancel(); speak(result.text) }
    } catch (requestError) {
      setError(requestError.message)
      setMessages(messages)
      setDraft(message)
    } finally { setBusy(false) }
  }
  function toggleVoice() {
    if (listening) { recognition.current?.stop(); return }
    const instance = new SpeechRecognition()
    instance.lang = learning.settings.language === 'hinglish' ? 'en-IN' : 'en-US'
    instance.interimResults = true
    instance.onresult = (event) => setDraft([...event.results].map((result) => result[0].transcript).join(' '))
    instance.onend = () => setListening(false)
    instance.onerror = (event) => { setListening(false); setError(event.error === 'not-allowed' ? 'Microphone permission was denied.' : 'Voice input stopped. You can type your question instead.') }
    recognition.current = instance
    instance.start()
    setListening(true)
  }
  return <div className="k-mode k-teacher">
    <div className="k-chat" aria-live="polite">
      {!messages.length && <div className="k-chat-intro"><strong>Your teacher for “{topic.title}”</strong><p>Ask anything: a doubt, a follow-up, “explain that more simply”, or “give me an example”. The conversation is saved for this topic, so you can come back later.</p></div>}
      {messages.map((message, index) => <div key={index} className={`k-bubble ${message.role}`}><span>{message.role === 'learner' ? 'You' : 'KliQ teacher'}</span>{message.role === 'tutor' ? <Markdown text={message.text} /> : <p>{message.text}</p>}</div>)}
      {busy && <div className="k-bubble tutor"><span>KliQ teacher</span><Loading label="Thinking…" /></div>}
      <div ref={endRef} />
    </div>
    <div className="k-quick-prompts">{['Explain this more simply', 'Give me a real-world example', 'Explain it again in a different way', 'Ask me a question to check my understanding'].map((prompt) => <button type="button" key={prompt} onClick={() => send(prompt)} disabled={busy}>{prompt}</button>)}</div>
    <ErrorNote message={error} />
    <form className="k-compose" onSubmit={(event) => { event.preventDefault(); send(draft) }}>
      <label className="sr-only" htmlFor="teacher-input">Ask your teacher</label>
      <textarea id="teacher-input" rows={2} value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); send(draft) } }} placeholder={`Ask about ${topic.title}…`} maxLength={1500} />
      {SpeechRecognition && <button type="button" className={`k-icon-button ${listening ? 'active' : ''}`} onClick={toggleVoice} aria-label={listening ? 'Stop voice input' : 'Speak your question'}><Icon name="mic" /></button>}
      <button className="primary-button" type="submit" disabled={busy || !draft.trim()}>Send</button>
    </form>
    <div className="k-row-actions"><label className="k-check"><input type="checkbox" checked={voiceReplies} onChange={(event) => setVoiceReplies(event.target.checked)} disabled={!globalThis.speechSynthesis} />Read replies aloud</label>{!SpeechRecognition && <span className="k-help">Voice input needs Chrome or Edge.</span>}{messages.length > 0 && <button type="button" className="k-ghost-button" onClick={() => { if (window.confirm('Clear this topic conversation?')) { setMessages([]); idbDelete(chatKey).catch(() => {}) } }}>Clear conversation</button>}</div>
  </div>
}

function RevisionMode({ topic, source }) {
  const { learning, update } = useLearning()
  const generated = useGenerated(`gen:${topic.key}:revision:${learning.settings.language}`)
  const [marked, setMarked] = useState(false)
  const run = () => generated.generate(() => callAi('revision', { topic: topic.title, context: source.context, sourceType: source.sourceType, language: learning.settings.language }))
  function markRevised() {
    const today = dayKey()
    update((state) => {
      let next = recordRevision(state, topic.key, 'revision-notes')
      next = { ...next, planner: { ...next.planner, tasks: next.planner.tasks.map((task) => (task.topicKey === topic.key && task.type === 'revise' && !task.done && task.date <= today ? { ...task, done: true, doneAt: new Date().toISOString() } : task)) } }
      return addTask(next, { date: dayKey(Date.now() + 2 * 86400000), title: `Retest: ${topic.title}`, topicKey: topic.key, type: 'retest', source: 'recommendation', reason: 'Retest two days after revising to check the improvement holds.' })
    })
    setMarked(true)
  }
  return <div className="k-mode">
    {generated.loading ? <Loading label="Loading saved notes…" /> : generated.value ? <>
      <GeneratedMeta value={generated.value} busy={generated.busy} onRegenerate={run} />
      <article className="k-reading k-revision"><Markdown text={generated.value.text} /></article>
      <div className="k-row-actions"><SaveNoteButton topic={topic} title={`${topic.title} — revision notes`} text={generated.value.text} /><button type="button" className="secondary-button" onClick={markRevised} disabled={marked}>{marked ? 'Revision recorded · retest scheduled' : 'I revised this topic'}</button></div>
      <p className="k-help">Recording a revision lets My Performance compare your scores before and after revising.</p>
    </> : <div className="k-generate-card"><p>Get key points, definitions, a formula sheet, memory hooks and a 60-second summary for <strong>{topic.title}</strong>.</p><button type="button" className="primary-button" onClick={run} disabled={generated.busy}>{generated.busy ? 'Preparing notes…' : 'Create revision notes'}</button></div>}
    <ErrorNote message={generated.error} onRetry={run} />
  </div>
}

function FlashcardsMode({ topic, source }) {
  const { learning, update } = useLearning()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [session, setSession] = useState(null)
  const [flipped, setFlipped] = useState(false)
  const cards = Object.values(learning.flashcards).filter((card) => card.topicKey === topic.key)
  const due = cards.filter((card) => Date.parse(card.due) <= Date.now())
  async function generate() {
    setBusy(true); setError('')
    try {
      const result = await callAi('flashcards', { topic: topic.title, context: source.context, sourceType: source.sourceType, count: 10, language: learning.settings.language })
      update((state) => addFlashcards(state, topic.key, result.cards))
    } catch (requestError) { setError(requestError.message) } finally { setBusy(false) }
  }
  const current = session && learning.flashcards[session.queue[session.index]]
  function rate(rating) {
    update((state) => reviewFlashcard(state, current.id, rating))
    setFlipped(false)
    setSession((value) => ({ ...value, index: value.index + 1, reviewed: value.reviewed + 1, again: rating === 'again' ? [...value.again, current.id] : value.again }))
  }
  if (session) {
    if (!current) return <div className="k-mode"><div className="k-generate-card"><strong>Session complete</strong><p>You reviewed {session.reviewed} card{session.reviewed === 1 ? '' : 's'}. {session.again.length ? `${session.again.length} marked “needs revision” will come back in about 10 minutes.` : 'Each card is now scheduled for its next review.'}</p><button type="button" className="secondary-button" onClick={() => setSession(null)}>Back to deck</button></div></div>
    return <div className="k-mode">
      <p className="k-help">Card {session.index + 1} of {session.queue.length}{current.concept ? ` · ${current.concept}` : ''}</p>
      <button type="button" className={`k-flashcard ${flipped ? 'flipped' : ''}`} onClick={() => setFlipped((value) => !value)} aria-label={flipped ? 'Show question' : 'Reveal answer'}><span className="k-flash-label">{flipped ? 'Answer' : 'Question — try to recall, then tap'}</span><span className="k-flash-text">{flipped ? current.back : current.front}</span></button>
      {flipped ? <div className="k-rating" role="group" aria-label="How well did you recall it?"><button type="button" onClick={() => rate('again')}>Needs revision</button><button type="button" onClick={() => rate('hard')}>Difficult</button><button type="button" onClick={() => rate('good')}>Good</button><button type="button" onClick={() => rate('easy')}>Easy</button></div> : <button type="button" className="primary-button" onClick={() => setFlipped(true)}>Show answer</button>}
      <button type="button" className="k-ghost-button" onClick={() => setSession(null)}>End session</button>
    </div>
  }
  return <div className="k-mode">
    <div className="k-deck-summary"><div><strong>{cards.length}</strong><span>cards in this topic</span></div><div><strong>{due.length}</strong><span>due now</span></div><div><strong>{cards.filter(({ lastRating }) => lastRating === 'again' || lastRating === 'hard').length}</strong><span>marked difficult</span></div></div>
    <div className="k-row-actions">
      <button type="button" className="primary-button" disabled={!due.length} onClick={() => { setSession({ queue: due.map(({ id }) => id), index: 0, reviewed: 0, again: [] }); setFlipped(false) }}>Review {due.length} due</button>
      <button type="button" className="secondary-button" disabled={!cards.length} onClick={() => { const difficult = cards.filter(({ lastRating }) => lastRating === 'again' || lastRating === 'hard'); const queue = (difficult.length ? difficult : cards).map(({ id }) => id); setSession({ queue, index: 0, reviewed: 0, again: [] }); setFlipped(false) }}>Practise difficult cards</button>
      <button type="button" className="secondary-button" onClick={generate} disabled={busy}>{busy ? 'Creating cards…' : cards.length ? 'Add more cards' : 'Generate flashcards'}</button>
    </div>
    {busy && <Loading label="Creating recall questions from this topic…" />}
    <ErrorNote message={error} onRetry={generate} />
    {cards.length > 0 ? <ul className="k-card-list">{cards.map((card) => <li key={card.id}><div><strong>{card.front}</strong><p>{card.back}</p><small>Next review {formatDate(card.due, true)}{card.lastRating ? ` · last: ${card.lastRating}` : ''}</small></div><button type="button" className="k-icon-button" aria-label="Delete card" onClick={() => update((state) => removeFlashcard(state, card.id))}><Icon name="trash" size={15} /></button></li>)}</ul> : !busy && <p className="k-help">No cards yet. Generate a deck and KliQ will schedule reviews with spaced repetition.</p>}
  </div>
}

function AudioMode({ topic, source }) {
  const { learning } = useLearning()
  const [format, setFormat] = useState('lesson')
  const [rate, setRate] = useState(1)
  const [playing, setPlaying] = useState(null)
  const generated = useGenerated(`gen:${topic.key}:podcast:${format}:${learning.settings.language}`)
  const stopRef = useRef(false)
  useEffect(() => () => { stopRef.current = true; globalThis.speechSynthesis?.cancel() }, [])
  const run = () => generated.generate(() => callAi('podcast', { topic: topic.title, context: source.context, sourceType: source.sourceType, format, language: learning.settings.language }))
  function playFrom(index) {
    const turns = generated.value?.turns || []
    if (!globalThis.speechSynthesis || index >= turns.length) { setPlaying(null); return }
    stopRef.current = false
    setPlaying(index)
    const voices = (speechSynthesis.getVoices?.() || []).filter((item) => /^en/i.test(item.lang))
    const voice = turns[index].speaker === 'A' ? voices[0] : voices[1] || voices[0]
    speak(turns[index].text, { rate, voice, onEnd: () => { if (!stopRef.current) playFrom(index + 1) } })
  }
  function stop() { stopRef.current = true; speechSynthesis.cancel(); setPlaying(null) }
  if (!globalThis.speechSynthesis) return <Empty title="Audio playback is not supported in this browser.">Use a recent Chrome, Edge or Safari to listen to lessons.</Empty>
  return <div className="k-mode">
    <div className="k-mode-controls"><div className="k-segmented" role="group" aria-label="Audio format">{[['lesson', 'Two-teacher lesson (~5 min)'], ['summary', 'Audio summary (~2 min)']].map(([id, label]) => <button type="button" key={id} aria-pressed={format === id} onClick={() => { stop(); setFormat(id) }}>{label}</button>)}</div>
      <label className="k-inline-label">Speed<select value={rate} onChange={(event) => setRate(Number(event.target.value))}>{[0.75, 1, 1.25, 1.5, 1.75, 2].map((value) => <option key={value} value={value}>{value}×</option>)}</select></label></div>
    {generated.loading ? <Loading label="Loading saved audio script…" /> : generated.value ? <>
      <div className="k-player"><button type="button" className="primary-button" onClick={() => (playing === null ? playFrom(0) : stop())}><Icon name={playing === null ? 'play' : 'stop'} size={15} />{playing === null ? 'Play lesson' : 'Stop'}</button><span className="k-help">Voiced by your browser's built-in speech voices. Asha explains; Ravi asks the questions a student would.</span></div>
      <ol className="k-transcript">{generated.value.turns.map((turn, index) => <li key={index} className={playing === index ? 'active' : ''}><button type="button" onClick={() => { stop(); playFrom(index) }}><strong>{turn.speaker === 'A' ? 'Asha' : 'Ravi'}</strong>{turn.text}</button></li>)}</ol>
      <GeneratedMeta value={generated.value} busy={generated.busy} onRegenerate={() => { stop(); run() }} />
    </> : <div className="k-generate-card"><p>Turn <strong>{topic.title}</strong> into a conversational audio lesson between two virtual teachers.</p><button type="button" className="primary-button" onClick={run} disabled={generated.busy}>{generated.busy ? 'Writing the script…' : 'Create audio lesson'}</button></div>}
    <ErrorNote message={generated.error} onRetry={run} />
  </div>
}

function LinkPanel({ topic }) {
  const { learning, update, topics, navigate } = useLearning()
  const [choice, setChoice] = useState('')
  if (topic.source === 'university') {
    const linked = learning.links.filter(({ uniKey }) => uniKey === topic.key).map((link) => ({ link, docTopic: findTopic(topics, link.docKey) })).filter(({ docTopic }) => docTopic)
    return <section className="k-side-card"><h3>Your linked material</h3>{linked.length ? <ul className="k-link-list">{linked.map(({ link, docTopic }) => <li key={link.id}><button type="button" className="k-link-button" onClick={() => navigate('studio', docTopic.docId, docTopic.key)}>{docTopic.title}</button><small>{docTopic.docTitle} · {pageLabel(docTopic)}{link.by === 'ai' ? ' · suggested by AI' : ''}</small></li>)}</ul> : <p className="k-help">No document is linked yet. In Learning Studio, open a document and link its topics to this syllabus topic. AI modes will then use that material too.</p>}</section>
  }
  const uniTopics = topics.filter(({ source }) => source === 'university')
  const linked = learning.links.filter(({ docKey }) => docKey === topic.key).map((link) => ({ link, uniTopic: findTopic(topics, link.uniKey) })).filter(({ uniTopic }) => uniTopic)
  return <section className="k-side-card"><h3>Connect to your syllabus</h3>{linked.length > 0 && <ul className="k-link-list">{linked.map(({ link, uniTopic }) => <li key={link.id}><button type="button" className="k-link-button" onClick={() => navigate('topic', uniTopic.key)}>{uniTopic.title}</button><small>{uniTopic.groupLabel}{link.by === 'ai' ? ` · AI (${link.confidence})` : ''}</small><button type="button" className="k-ghost-button" onClick={() => update((state) => ({ ...state, links: state.links.filter(({ id }) => id !== link.id) }))}>Unlink</button></li>)}</ul>}
    {uniTopics.length ? <div className="k-link-form"><label className="sr-only" htmlFor={`link-${topic.key}`}>Syllabus topic</label><select id={`link-${topic.key}`} value={choice} onChange={(event) => setChoice(event.target.value)}><option value="">Choose a syllabus topic…</option>{uniTopics.map((item) => <option key={item.key} value={item.key}>{item.courseCode} · U{item.unitNumber} · {item.title.slice(0, 70)}</option>)}</select><button type="button" className="secondary-button" disabled={!choice} onClick={() => { update((state) => (state.links.some((link) => link.docKey === topic.key && link.uniKey === choice) ? state : { ...state, links: [...state.links, { id: `link-${Date.now()}`, docKey: topic.key, uniKey: choice, by: 'student', createdAt: new Date().toISOString() }] })); setChoice('') }}>Link</button></div> : <p className="k-help">Set up your student profile to see syllabus topics to link.</p>}
  </section>
}

export default function TopicWorkspace({ topic, initialMode = 'explain' }) {
  const { learning, update, topics, analysis, navigate } = useLearning()
  const [mode, setMode] = useState(initialMode)
  const linkSignature = learning.links.filter(({ uniKey }) => uniKey === topic.key).map(({ docKey }) => docKey).join('|')
  const source = useAsyncValue(() => buildTopicContext(topic, { links: learning.links, topics }), [topic.key, linkSignature])
  const stats = analysis.topics[topic.key]
  const state = learning.topicState[topic.key] || {}
  useEffect(() => { update((current) => markTopic(current, topic.key, 'openedAt')) }, [topic.key, update])
  const modeInfo = MODES.find(({ id }) => id === mode)
  return <div className="k-workspace">
    <div className="k-workspace-main">
      <header className="k-topic-header">
        <div className="k-topic-crumbs"><SourceBadge source={topic.source} /><span>{topic.source === 'document' ? `${topic.docTitle} · ${topic.chapterTitle} · ${pageLabel(topic)}` : `${topic.subjectTitle} · Unit ${topic.unitNumber}: ${topic.unitTitle}`}</span></div>
        <h2>{topic.title}</h2>
        {topic.prerequisites?.length > 0 && <p className="k-help">Builds on: {topic.prerequisites.join(' · ')}</p>}
        <div className="k-topic-status">{stats ? <StatusPill status={stats.status} /> : <StatusPill status="untested" />}{state.studiedAt ? <button type="button" className="k-ghost-button" onClick={() => update((current) => unmarkStudied(current, topic.key))}><Icon name="check" size={14} />Studied {formatDate(state.studiedAt)} · undo</button> : <button type="button" className="secondary-button" onClick={() => update((current) => markTopic(current, topic.key, 'studiedAt'))}>Mark as studied</button>}<button type="button" className="k-ghost-button" onClick={() => navigate('zone', topic.key)}><Icon name="game" size={15} />Topic games</button></div>
      </header>
      <nav className="k-mode-tabs" aria-label="Learning modes">{MODES.map((item) => <button type="button" key={item.id} aria-current={mode === item.id ? 'page' : undefined} className={mode === item.id ? 'active' : ''} onClick={() => setMode(item.id)}><strong>{item.label}</strong><small>{item.hint}</small></button>)}</nav>
      <section className="k-mode-panel" aria-label={modeInfo.label}>
        {source.loading ? <Loading label="Loading topic material…" /> : source.error ? <ErrorNote message={`Could not load this topic's material: ${source.error}`} /> : source.value.sourceType === 'document' && !source.value.hasMaterial ? <Empty title="This topic has no readable text yet.">Its pages look scanned. Run OCR for this document in Learning Studio first.</Empty> : mode === 'practice' ? <TestFlow key={topic.key} scope={{ type: 'topic', keys: [topic.key], label: topic.title }} compact /> : <AiGate>
          {mode === 'explain' && <ExplainMode topic={topic} source={source.value} />}
          {mode === 'research' && <ResearchMode topic={topic} source={source.value} />}
          {mode === 'teacher' && <TeacherMode topic={topic} source={source.value} stats={stats} />}
          {mode === 'revision' && <RevisionMode topic={topic} source={source.value} />}
          {mode === 'flashcards' && <FlashcardsMode topic={topic} source={source.value} />}
          {mode === 'audio' && <AudioMode topic={topic} source={source.value} />}
        </AiGate>}
      </section>
    </div>
    <aside className="k-workspace-side">
      <section className="k-side-card"><h3>Your understanding</h3>{stats?.unique ? <><p className="k-big-number">{Math.round(stats.accuracy * 100)}%</p><p className="k-help">{stats.statusReason}</p>{stats.concepts.length > 0 && <ul className="k-concept-list">{stats.concepts.slice(0, 6).map((concept) => <li key={concept.concept}><span>{concept.concept}</span><small className={`k-concept-${concept.status}`}>{concept.correct}/{concept.answered}</small></li>)}</ul>}</> : <p className="k-help">No test data yet. Opening or reading a topic does not count as understanding. Take a short test in Practice & test.</p>}{stats?.game && <p className="k-help">Games (separate signal): {Math.round(stats.game.accuracy * 100)}% over {stats.game.attempts} game{stats.game.attempts === 1 ? '' : 's'}.</p>}</section>
      <section className="k-side-card"><h3>Source</h3>{source.value ? <p className="k-help">{source.value.sourceType === 'document' ? 'AI answers are grounded in the pages of your document and cite page numbers.' : source.value.hasMaterial ? `Syllabus topic with ${source.value.linkedCount} linked document section${source.value.linkedCount === 1 ? '' : 's'}.` : 'Syllabus outline only. AI teaches from standard academic knowledge for this syllabus line and says so.'}</p> : <Loading label="Checking…" />}{source.value?.sourceType === 'document' && <details className="k-source-preview"><summary>Read the extracted page text</summary><pre>{source.value.context.slice(0, 12000)}</pre></details>}</section>
      <LinkPanel topic={topic} />
    </aside>
  </div>
}
