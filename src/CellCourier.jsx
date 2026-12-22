import { useCallback, useEffect, useRef, useState } from 'react'
import { advancePuzzle, gameLevels, newPuzzleState, restorePuzzleState } from './gameLevels.js'
import './CellCourier.css'

const pointFor = (x, y) => ({ x: 90 + x * 180, y: 40 + y * 80 })

function Molecule({ kind, label }) {
  return <div className={`courier-molecule ${kind}`} role="img" aria-label={`${label} molecule`}>
    {kind === 'oxygen' && <><i /><i /></>}
    {kind === 'water' && <><i /><i /><i /></>}
    {kind === 'ion' && <><i /><b>+</b></>}
    <span>{label}</span>
  </div>
}

function TransportProtein({ level, y }) {
  if (level.id === 'cell-courier-oxygen') return <g className="lipid-opening"><circle cx="450" cy={y} r="20" /><text x="450" y={y + 4} textAnchor="middle">BILAYER</text></g>
  if (level.id === 'cell-courier-water') return <g className="aquaporin" transform={`translate(450 ${y})`}>
    <path d="M-19 -72 C-44 -61 -38 -34 -21 -18 C-10 -8 -10 8 -21 18 C-38 34 -44 61 -19 72 L19 72 C44 61 38 34 21 18 C10 8 10 -8 21 -18 C38 -34 44 -61 19 -72 Z" />
    <path className="protein-pore" d="M0 -61 C-9 -35 -9 -18 0 0 C9 18 9 35 0 61" />
    <text x="0" y="91" textAnchor="middle">AQUAPORIN</text>
  </g>
  return <g className="ion-channel" transform={`translate(450 ${y})`}>
    <path d="M-28 -73 L-9 -56 L-15 -27 L-9 -12 L9 -12 L15 -27 L9 -56 L28 -73 L39 -64 L28 -30 L35 -12 L35 12 L28 30 L39 64 L28 73 L9 56 L15 27 L9 12 L-9 12 L-15 27 L-9 56 L-28 73 L-39 64 L-28 30 L-35 12 L-35 -12 L-28 -30 L-39 -64 Z" />
    <path className="protein-pore" d="M0 -57 V57" />
    <circle className="selectivity-ring" cy="0" r="14" />
    <text x="0" y="91" textAnchor="middle">Na⁺ CHANNEL</text>
  </g>
}

function GameBoard({ level, state }) {
  const start = pointFor(1, 2)
  const routePoints = [start]
  for (const direction of level.route.slice(0, state.step)) {
    const previous = routePoints.at(-1)
    routePoints.push({ x: previous.x + (direction === 'right' ? 180 : direction === 'left' ? -180 : 0), y: previous.y + (direction === 'down' ? 80 : direction === 'up' ? -80 : 0) })
  }
  const current = routePoints.at(-1)
  const destination = pointFor(1 + level.route.reduce((sum, direction) => sum + (direction === 'right' ? 1 : direction === 'left' ? -1 : 0), 0), 2 + level.route.reduce((sum, direction) => sum + (direction === 'down' ? 1 : direction === 'up' ? -1 : 0), 0))
  const gate = pointFor(level.gate.x, level.gate.y)
  const progress = Math.round((state.step / level.route.length) * 100)
  return <section className={`courier-board-section move-${state.feedback}`} aria-label="Cell Courier game board">
    <div className="courier-objective-row"><div><span className="objective-overline">MISSION</span><strong>Reach the destination through {level.mechanism}</strong></div><div className="objective-progress"><span>{state.step} / {level.route.length} route steps</span><i><b style={{ width: `${progress}%` }} /></i></div></div>
    <div className="courier-world-board">
      <div className="world-label outside-label"><strong>EXTRACELLULAR</strong><span>{level.id === 'cell-courier-oxygen' ? 'HIGH O₂ CONCENTRATION' : 'SOURCE'}</span></div>
      <div className="world-label inside-label"><strong>CYTOPLASM</strong><span>DESTINATION</span></div>
      <svg className="membrane-art" viewBox="0 0 900 400" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="cell-fluid" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#55465f" /><stop offset=".55" stopColor="#38363f" /><stop offset="1" stopColor="#302d37" /></linearGradient>
          <radialGradient id="cell-light"><stop stopColor="#8875c9" stopOpacity=".19" /><stop offset="1" stopColor="#8875c9" stopOpacity="0" /></radialGradient>
          <pattern id="cell-grain" width="36" height="36" patternUnits="userSpaceOnUse"><circle cx="4" cy="8" r="1" fill="#e9e4f7" opacity=".11" /><circle cx="27" cy="24" r=".8" fill="#dcece2" opacity=".08" /></pattern>
        </defs>
        <rect width="900" height="400" fill="url(#cell-fluid)" />
        <ellipse cx="210" cy="170" rx="260" ry="260" fill="url(#cell-light)" />
        <ellipse cx="710" cy="250" rx="250" ry="260" fill="url(#cell-light)" opacity=".55" />
        <rect width="900" height="400" fill="url(#cell-grain)" />
        <path className="fluid-current" d="M60 200 H386" />
        <path className="fluid-arrow" d="M356 190 L386 200 L356 210" />
        {level.id === 'cell-courier-oxygen' && <g className="concentration-particles" aria-hidden="true">{[[105,142],[150,171],[197,127],[227,225],[126,257],[292,153],[327,244],[780,118],[754,286]].map(([cx, cy], index) => <circle key={index} cx={cx} cy={cy} r={index < 7 ? 6 : 4} className={index < 7 ? 'source-dot' : 'destination-dot'} />)}</g>}
        <g className="bilayer" aria-label="Phospholipid bilayer">
          <rect x="427" y="26" width="46" height="348" rx="22" />
          {Array.from({ length: 9 }, (_, index) => { const cy = 48 + index * 39; return <g key={index}><circle cx="430" cy={cy} r="8" /><circle cx="470" cy={cy} r="8" /><path d={`M438 ${cy} L446 ${cy + 8} M462 ${cy} L454 ${cy + 8}`} /></g> })}
          <line x1="447" y1="38" x2="447" y2="362" /><line x1="453" y1="38" x2="453" y2="362" />
        </g>
        <TransportProtein level={level} y={gate.y} />
        <path className="traveled-route" d={routePoints.map(({ x, y }, index) => `${index ? 'L' : 'M'} ${x} ${y}`).join(' ')} key={state.step} />
        <circle className="source-ring" cx={start.x} cy={start.y} r="28" />
        <circle className="destination-ring" cx={destination.x} cy={destination.y} r="28" />
        <circle className="destination-core" cx={destination.x} cy={destination.y} r="8" />
        <text className="board-caption" x="450" y="386" textAnchor="middle">SELECTIVE MEMBRANE CROSSING</text>
      </svg>
      <div className={`molecule-position ${state.feedback}`} style={{ left: `${current.x / 9}%`, top: `${current.y / 4}%` }}><Molecule kind={level.id.endsWith('oxygen') ? 'oxygen' : level.id.endsWith('water') ? 'water' : 'ion'} label={level.molecule} /></div>
      <span className="gate-caption" style={{ left: `${gate.x * 20 + 10}%`, top: `${gate.y * 20 + 10}%` }}>{level.gate.label} GATE</span>
    </div>
    <div className="board-legend"><span><i className="legend-token" /> {level.molecule} molecule</span><span><i className="legend-membrane" /> Phospholipid bilayer</span><span><i className="legend-destination" /> Destination</span></div>
  </section>
}

export default function CellCourier({ level, gameProgress, onBack, onComplete, onSaveRun, onOpenLevel }) {
  const [state, setState] = useState(() => restorePuzzleState(level, gameProgress.activeRun))
  const [firstClear, setFirstClear] = useState(false)
  const completionHandled = useRef(false)
  const move = useCallback((direction) => {
    if (!level) return
    const next = advancePuzzle(level, state, direction)
    setState(next)
    if (next.status === 'won' && !completionHandled.current) {
      completionHandled.current = true
      setFirstClear(!gameProgress.completedLevels[level.id])
      onComplete(level.id, next.moves)
    } else if (next.moves !== state.moves) onSaveRun(level.id, next)
  }, [level, state, gameProgress.completedLevels, onComplete, onSaveRun])
  useEffect(() => {
    function onKeyDown(event) {
      const directions = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }
      if (level && directions[event.key] && state.status === 'playing') { event.preventDefault(); move(directions[event.key]) }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [level, state.status, move])
  if (!level) return <div className="page-content"><section className="panel teacher-empty">That game level is unavailable.<button className="secondary-button" onClick={onBack}>Back to Game Worlds</button></section></div>
  if (!gameProgress.unlockedLevelIds.includes(level.id)) return <div className="page-content"><section className="panel teacher-empty">This level is locked. Complete the cell membrane quiz with at least two-thirds correct to unlock it.<button className="secondary-button" onClick={onBack}>Back to Game Worlds</button></section></div>
  const completed = gameProgress.completedLevels[level.id]
  const reset = () => { completionHandled.current = false; setFirstClear(false); const fresh = newPuzzleState(); setState(fresh); onSaveRun(level.id, fresh) }
  const levelIndex = gameLevels.findIndex(({ id }) => id === level.id)
  const nextLevel = gameLevels[levelIndex + 1]
  if (state.status === 'won') return <div className="page-content completion-page"><section className="completion-card"><div className="completion-orbit"><span className="completion-molecule">{level.molecule}</span><i /><b /></div><p className="completion-kicker">MEMBRANE CROSSING COMPLETE</p><h1>{level.title}</h1><p className="completion-science">{level.explanation}</p><div className="completion-stats"><span><strong>{state.moves}</strong><small>moves used</small></span><span><strong>{completed?.bestMoves ?? state.moves}</strong><small>personal best</small></span><span><strong>{firstClear ? '+10' : '✓'}</strong><small>{firstClear ? 'XP earned' : 'XP already earned'}</small></span></div><p className="completion-next">{nextLevel ? `Next: ${nextLevel.title} · ${gameProgress.unlockedLevelIds.includes(nextLevel.id) ? 'Available now' : 'Locked'}` : 'You have reached the end of the Cell Courier route.'}</p><div className="completion-actions">{nextLevel && gameProgress.unlockedLevelIds.includes(nextLevel.id) && <button className="game-launch-button" onClick={() => onOpenLevel(nextLevel.id)}>Continue to next level <span aria-hidden="true">→</span></button>}<button className="completion-secondary" onClick={onBack}>Return to world map</button><button className="completion-secondary" onClick={reset}>Replay level</button></div></section></div>
  return <div className="page-content courier-play-page"><button className="back-button" onClick={onBack}><span aria-hidden="true">←</span> Game Worlds</button><div className="courier-game-shell"><header className="courier-game-header"><div><p className="courier-overline">CELL COURIER <span>·</span> LEVEL {String(levelIndex + 1).padStart(2, '0')}</p><h1>{level.title}</h1><p>{level.subtitle} <span className="mechanism-chip">{level.mechanism}</span></p></div><div className="courier-moves"><strong>{Math.max(0, level.maxMoves - state.moves)}</strong><span>moves left</span><small>{state.moves} used</small></div></header><GameBoard level={level} state={state} /><div className={`courier-feedback ${state.feedback}`} role="status" aria-live="polite"><span className="feedback-mark">{state.feedback === 'incorrect' ? '!' : state.feedback === 'correct' ? '✓' : 'i'}</span><p>{state.status === 'failed' ? state.message : state.feedback === 'neutral' ? `Guide ${level.molecule} through the ${level.gate.label.toLowerCase()} gate and reach the destination. Incorrect choices use one move.` : state.message}</p></div><div className="courier-controls-row"><div><span className="courier-overline">MOVE THE MOLECULE</span><p>Use your arrow keys or the directional controls. Reset any time.</p></div><div className="courier-direction-pad" aria-label="Molecule movement controls"><button aria-label="Move up" onClick={() => move('up')} disabled={state.status !== 'playing'}>↑</button><div><button aria-label="Move left" onClick={() => move('left')} disabled={state.status !== 'playing'}>←</button><button aria-label="Move down" onClick={() => move('down')} disabled={state.status !== 'playing'}>↓</button><button aria-label="Move right" onClick={() => move('right')} disabled={state.status !== 'playing'}>→</button></div></div><button className="courier-reset" onClick={reset}>Reset route</button></div>{state.status === 'failed' && <div className="failed-actions"><button className="game-launch-button" onClick={reset}>Retry level <span aria-hidden="true">↻</span></button><button className="completion-secondary" onClick={onBack}>Return to world map</button></div>}</div></div>
}
