import { useState } from 'react'
import { gameLevels, quizUnlockEligible, validQuiz } from './gameLevels.js'
import { academicGameQuestions } from './academicGame.js'
import './GameWorlds.css'

function LevelEmblem({ level }) {
  const icon = level.id.endsWith('oxygen') ? 'O₂' : level.id.endsWith('water') ? 'H₂O' : 'Na⁺'
  return <span className={`world-emblem ${level.id.split('-').at(-1)}`} aria-hidden="true"><i /><b>{icon}</b></span>
}

export default function GameWorlds({ topics, quizResults, gameProgress, onOpenLevel, onBack, onOpenLesson, onOpenQuiz, subjects }) {
  if (subjects) return <SyllabusGameWorld subjects={subjects} onBack={onBack} />

  const topic = topics.find(({ id }) => id === 'cell-membrane')
  const quizResult = quizResults?.['cell-membrane-quiz']
  const quizValid = validQuiz(topic)
  const eligible = quizUnlockEligible(topic, quizResult)
  const cleared = Object.keys(gameProgress.completedLevels).length
  return <div className="page-content game-worlds-page">
    <button className="back-button" onClick={onBack}><span aria-hidden="true">←</span> Dashboard</button>
    <header className="worlds-hero"><div className="worlds-hero-copy"><p className="worlds-overline">KLIQ · BIO 204 · GAME WORLDS</p><h1>Cell Courier</h1><p>Cross the membrane. Learn what gets through, and how.</p></div><div className="worlds-record"><span>YOUR ROUTE</span><strong>{cleared}<small> / {gameLevels.length}</small></strong><span>levels cleared</span></div><div className="worlds-contours" aria-hidden="true"><i /><b /><em /></div></header>
    <section className="world-map-panel" aria-labelledby="world-map-title"><div className="world-map-heading"><div><p className="worlds-overline">THE MEMBRANE FRONTIER</p><h2 id="world-map-title">Choose your crossing</h2></div><span className="world-data-note">Progress saved on this device</span></div>
      <div className="world-map-track" aria-label="Cell Courier level route"><svg viewBox="0 0 900 120" preserveAspectRatio="none" aria-hidden="true"><path className="route-underlay" d="M125 60 C260 60 270 38 450 60 S640 82 775 60" /><path className="route-trace" d="M125 60 C260 60 270 38 450 60 S640 82 775 60" /></svg>{gameLevels.map((level, index) => {
        const completed = Boolean(gameProgress.completedLevels[level.id])
        const active = gameProgress.activeLevelId === level.id
        const unlocked = gameProgress.unlockedLevelIds.includes(level.id)
        const status = completed ? 'completed' : active ? 'in-progress' : unlocked ? 'available' : 'locked'
        return <button type="button" key={level.id} className={`world-route-node ${status}`} style={{ '--node-x': `${14 + index * 36}%` }} onClick={() => unlocked && onOpenLevel(level.id)} disabled={!unlocked} aria-label={`${level.title}: ${status.replace('-', ' ')}`}><span className="route-node-halo" /><span className="route-node-core">{completed ? '✓' : String(index + 1).padStart(2, '0')}</span><small>{level.molecule}</small></button>
      })}</div>
      <div className="world-level-grid">{gameLevels.map((level, index) => {
        const record = gameProgress.completedLevels[level.id]
        const completed = Boolean(record)
        const active = gameProgress.activeLevelId === level.id
        const unlocked = gameProgress.unlockedLevelIds.includes(level.id)
        const status = completed ? 'COMPLETED' : active ? 'IN PROGRESS' : unlocked ? 'AVAILABLE' : 'LOCKED'
        return <article className={`world-level-card ${unlocked ? 'unlocked' : 'locked'} ${completed ? 'completed' : ''}`} key={level.id}>
          <div className="world-card-art"><span className="world-card-index">CROSSING 0{index + 1}</span><LevelEmblem level={level} /><span className="world-card-state">{status}</span><div className="world-card-rings" aria-hidden="true" /></div>
          <div className="world-card-content"><p className="worlds-overline">{level.mechanism}</p><h3>{level.title}</h3><p>{level.subtitle}</p>{record ? <div className="world-result-line"><span>Best route</span><strong>{record.bestMoves} moves</strong></div> : <div className="world-result-line"><span>Reward</span><strong>{gameProgress.rewardedLevelIds.includes(level.id) ? 'XP already earned' : '+10 XP · first clear'}</strong></div>}
            <button type="button" className={unlocked ? 'world-play-button' : 'world-locked-button'} onClick={() => unlocked && onOpenLevel(level.id)} disabled={!unlocked}>{completed ? 'Replay crossing' : active ? 'Resume crossing' : unlocked ? 'Begin crossing' : 'Complete quiz to unlock'}{unlocked && <span aria-hidden="true">→</span>}</button>
          </div>
        </article>
      })}</div>
      {gameLevels.some(({ id }) => !gameProgress.unlockedLevelIds.includes(id)) && <aside className="world-unlock-panel"><div className="unlock-sigil" aria-hidden="true">{quizValid ? '02/03' : 'BIO'}</div><div><strong>{eligible ? 'Your quiz unlocked Cell Courier.' : 'The membrane quiz unlocks this route.'}</strong><p>{quizValid ? quizResult ? `Latest score: ${quizResult.score}/${quizResult.total}. Earn at least two-thirds correct to open all crossings. ${gameProgress.unlockedLevelIds.length ? 'Already earned access stays open.' : ''}` : 'Score at least two-thirds on the cell membrane quiz. You need at least three valid questions.' : 'This lesson needs a valid quiz with at least three questions before its game route can unlock.'}</p></div><div className="world-unlock-actions"><button className="world-review-button" onClick={() => onOpenLesson('cell-membrane')}>Review lesson</button><button className="world-quiz-button" onClick={() => onOpenQuiz('cell-membrane')}>Open quiz <span aria-hidden="true">→</span></button></div></aside>}
    </section>
  </div>
}

function SyllabusGameWorld({ subjects, onBack }) {
  const [activeUnit, setActiveUnit] = useState(null)
  const [selectedAnswer, setSelectedAnswer] = useState(null)
  const [answers, setAnswers] = useState({})
  const challenges = subjects.flatMap((subject) => subject.units.map((unit, index) => {
    const challenge = academicGameQuestions.find(({ subjectId, unit: unitNumber }) => subjectId === subject.id && unitNumber === index + 1)
    return challenge ? { ...challenge, subject, unit } : null
  })).filter(Boolean)
  const answeredCount = challenges.filter(({ unit }) => Object.hasOwn(answers, unit.id)).length
  const correctCount = challenges.filter(({ unit, answer }) => answers[unit.id] === answer).length
  const activeChallenge = activeUnit && challenges.find(({ unit }) => unit.id === activeUnit.id)
  const savedAnswer = activeChallenge && answers[activeChallenge.unit.id]

  function openChallenge(unit) {
    setActiveUnit(unit)
    setSelectedAnswer(answers[unit.id] ?? null)
  }

  function submitAnswer() {
    if (!activeChallenge || selectedAnswer === null || Object.hasOwn(answers, activeChallenge.unit.id)) return
    setAnswers((current) => ({ ...current, [activeChallenge.unit.id]: selectedAnswer }))
  }

  return <div className="page-content dashboard-page syllabus-game-page">
    <button className="back-button" onClick={onBack}><span aria-hidden="true">←</span> Dashboard</button>
    <header className="dashboard-welcome"><div><p className="eyebrow">GAME WORLDS · MCA SEMESTER 1</p><h1>Syllabus Quest</h1><p>Har subject ke unit par ek challenge solve karke apna syllabus explore karein.</p></div></header>
    <section className="learning-overview syllabus-game-overview" aria-label="Game session summary">
      <article className="overview-stat"><span className="overview-stat-icon gold" aria-hidden="true">✧</span><div className="overview-stat-body"><span className="overview-label">SESSION XP</span><strong>{correctCount * 10}</strong><small>10 XP per correct answer</small></div></article>
      <article className="overview-stat"><span className="overview-stat-icon sage" aria-hidden="true">✓</span><div className="overview-stat-body"><span className="overview-label">CHALLENGES TRIED</span><strong>{answeredCount}<small className="overview-total"> / {challenges.length}</small></strong><small>One challenge per syllabus unit</small></div></article>
      <article className="overview-stat"><span className="overview-stat-icon" aria-hidden="true">◎</span><div className="overview-stat-body"><span className="overview-label">CORRECT ANSWERS</span><strong>{correctCount}</strong><small>Across {subjects.length} semester subjects</small></div></article>
    </section>
    {activeChallenge ? <section className="syllabus-challenge panel" aria-labelledby="syllabus-question">
      <p className="worlds-overline">{activeChallenge.subject.courseCode} · {activeChallenge.subject.title}</p>
      <h2>{activeChallenge.unit.title}</h2>
      <p className="syllabus-question-text" id="syllabus-question">{activeChallenge.prompt}</p>
      <div className="syllabus-answer-options">{activeChallenge.choices.map((choice, index) => <button type="button" key={choice} aria-pressed={selectedAnswer === index} disabled={savedAnswer !== undefined} className={`syllabus-answer-option ${savedAnswer !== undefined && index === activeChallenge.answer ? 'correct' : ''} ${savedAnswer === index && savedAnswer !== activeChallenge.answer ? 'incorrect' : ''}`} onClick={() => setSelectedAnswer(index)}><span>{String.fromCharCode(65 + index)}</span>{choice}</button>)}</div>
      {savedAnswer !== undefined ? <div className={`syllabus-answer-feedback ${savedAnswer === activeChallenge.answer ? 'correct' : 'incorrect'}`} role="status"><strong>{savedAnswer === activeChallenge.answer ? 'Sahi jawab · +10 XP' : 'Is baar jawab sahi nahi tha'}</strong><p>{activeChallenge.explanation}</p></div> : <button type="button" className="world-play-button syllabus-submit-button" onClick={submitAnswer} disabled={selectedAnswer === null}>Submit answer <span aria-hidden="true">→</span></button>}
      <button type="button" className="text-button syllabus-back-link" onClick={() => setActiveUnit(null)}>Back to subject worlds</button>
    </section> : subjects.length ? <section className="dashboard-quick-access syllabus-world-map" aria-labelledby="syllabus-world-title">
      <div className="dashboard-section-heading syllabus-world-heading"><div><p className="eyebrow">YOUR SEMESTER SYLLABUS</p><h2 id="syllabus-world-title">Choose a subject challenge</h2></div><span>Score is for this session</span></div>
      <div className="syllabus-world-grid">{subjects.map((subject, subjectIndex) => <article className="panel syllabus-world-card" key={subject.id}>
        <div className="syllabus-world-card-heading"><span className="subject-sequence">{String(subjectIndex + 1).padStart(2, '0')}</span><div><h3>{subject.title}</h3><p>{subject.courseCode} · {subject.units.length} units</p></div></div>
        <div className="syllabus-world-units">{subject.units.map((unit, unitIndex) => {
          const challenge = challenges.find(({ unit: candidate }) => candidate.id === unit.id)
          const answered = Object.hasOwn(answers, unit.id)
          const isCorrect = answered && answers[unit.id] === challenge?.answer
          return <button type="button" key={unit.id} className={`syllabus-world-unit ${isCorrect ? 'cleared' : answered ? 'missed' : ''}`} onClick={() => openChallenge(unit)} disabled={!challenge}><span><small>UNIT {unitIndex + 1}</small><strong>{unit.title}</strong></span><b>{isCorrect ? '✓' : answered ? '↻' : '→'}</b></button>
        })}</div>
      </article>)}</div>
    </section> : <section className="panel syllabus-challenge"><div className="academic-empty"><strong>Is selection ke liye syllabus game available nahi hai.</strong><p>Abhi Game Worlds me MCA Semester 1 ke syllabus challenges configured hain.</p></div></section>}
  </div>
}
