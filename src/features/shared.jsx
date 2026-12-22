import { createContext, useContext, useEffect, useState } from 'react'
import { STATUS_LABELS } from '../lib/performance.js'

export const LearningContext = createContext(null)
export const useLearning = () => useContext(LearningContext)

const ICONS = {
  home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
  uni: <><path d="m2 9 10-5 10 5-10 5z" /><path d="M6 11v5c3 2 9 2 12 0v-5" /></>,
  studio: <><path d="M4 4h10l6 6v10H4z" /><path d="M14 4v6h6M8 14h8M8 17h5" /></>,
  practice: <><path d="M9 11l3 3 8-8" /><path d="M20 12v7a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h11" /></>,
  chart: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>,
  game: <><rect x="2" y="7" width="20" height="11" rx="5" /><path d="M7 11v3M5.5 12.5h3M16 12h.01M18 14h.01" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  library: <><path d="M5 4v16M10 4v16M15 5l4 15" /></>,
  sparkle: <><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /></>,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  back: <path d="M19 12H5M11 18l-6-6 6-6" />,
  upload: <><path d="M12 16V4M6 10l6-6 6 6" /><path d="M4 20h16" /></>,
  trash: <><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></>,
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>,
  speaker: <><path d="M4 9h4l5-4v14l-5-4H4z" /><path d="M16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12" /></>,
  link: <><path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1" /><path d="M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1" /></>,
  check: <path d="m5 12 4 4L19 6" />,
  play: <path d="m8 5 11 7-11 7z" />,
  pause: <><path d="M8 5v14M16 5v14" /></>,
  stop: <rect x="6" y="6" width="12" height="12" rx="1" />,
  book: <><path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5z" /><path d="M4 4.5v17" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  teacher: <><path d="M3 5h18v10H3z" /><path d="M8 21l4-6 4 6" /></>,
  refresh: <><path d="M3 12a9 9 0 1 0 2.6-6.4L3 8" /><path d="M3 3v5h5" /></>,
  bookmark: <path d="M6 3h12v18l-6-4-6 4z" />,
}

export function Icon({ name, size = 18 }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{ICONS[name] || ICONS.sparkle}</svg>
}

export function PageHeader({ eyebrow, title, description, actions }) {
  return <header className="k-page-header"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1>{description && <p>{description}</p>}</div>{actions && <div className="k-header-actions">{actions}</div>}</header>
}

export function StatusPill({ status }) {
  return <span className={`k-status k-status-${status}`}>{STATUS_LABELS[status] || status}</span>
}

export function SourceBadge({ source }) {
  return <span className={`k-source k-source-${source}`}>{source === 'document' ? 'My document' : 'University syllabus'}</span>
}

export function Loading({ label }) {
  return <div className="k-loading" role="status"><span className="k-spinner" aria-hidden="true" />{label}</div>
}

export function ErrorNote({ message, onRetry }) {
  if (!message) return null
  return <div className="k-error" role="alert"><p>{message}</p>{onRetry && <button type="button" className="secondary-button" onClick={onRetry}>Try again</button>}</div>
}

export function Empty({ title, children, action }) {
  return <div className="k-empty"><strong>{title}</strong>{children && <p>{children}</p>}{action}</div>
}

export function Percent({ value }) {
  return value === null || value === undefined ? <span className="k-muted">—</span> : <>{Math.round(value * 100)}%</>
}

export function Bar({ value, tone = 'violet' }) {
  const width = value === null || value === undefined ? 0 : Math.max(2, Math.round(value * 100))
  return <span className={`k-bar k-bar-${tone}`} aria-hidden="true"><i style={{ width: `${width}%` }} /></span>
}

// Shows whether AI is usable and asks once for consent to send study text to it.
export function AiGate({ children, compact = false }) {
  const { health, learning, update } = useLearning()
  if (!health) return <Loading label="Checking the AI service…" />
  if (!health.reachable) return <div className="k-ai-banner warn"><strong>The KliQ server is not running.</strong><p>AI features need the local server. Start KliQ with <code>npm run dev</code> and reload this page.</p></div>
  if (!health.configured) return <div className="k-ai-banner warn"><strong>AI is not configured yet.</strong><p>Add <code>GEMINI_API_KEY</code> (or the <code>OPENAI_*</code> settings for a local Ollama model) to the <code>.env</code> file and restart. Everything else in KliQ keeps working.</p></div>
  if (!learning.settings.aiConsent) return <div className={`k-ai-banner ${compact ? 'compact' : ''}`}><strong>Allow AI help for your study material?</strong><p>When you use an AI mode, KliQ sends the selected topic's text (never the whole PDF file) to {health.provider}{health.model ? ` (${health.model})` : ''} through your local server. Your files and progress stay in this browser.</p><button type="button" className="primary-button" onClick={() => update((state) => ({ ...state, settings: { ...state.settings, aiConsent: true } }))}>Allow AI processing</button></div>
  return children
}

export function useAsyncValue(loader, deps) {
  const [state, setState] = useState({ loading: true, value: null, error: '' })
  useEffect(() => {
    let alive = true
    setState((current) => ({ ...current, loading: true, error: '' }))
    Promise.resolve().then(loader).then((value) => alive && setState({ loading: false, value, error: '' })).catch((error) => alive && setState({ loading: false, value: null, error: error.message }))
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return state
}

export function formatDate(value, withTime = false) {
  if (!value) return '—'
  return new Date(value).toLocaleString(undefined, withTime ? { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' } : { month: 'short', day: 'numeric', year: 'numeric' })
}
