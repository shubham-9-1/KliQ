import { useCallback, useEffect, useMemo, useState } from 'react'
import { completeLesson, completeQuiz, getXp, loadProgress, saveProgress, emptyProgress } from './progress.js'
import './App.css'
import { course as sampleCourse, topics as sampleTopics, nextIncompleteLesson, lessonStatus } from './course.js'
import { getRecommendations } from './learning.js'
import { addContent, createMaterialMetadata, deleteContent, flattenCourse, loadMaterials, loadTeacherCourse, saveMaterials, saveTeacherCourse, updateContent } from './teacherData.js'
import { gameLevels } from './gameLevels.js'
import { completeGameLevel, emptyGameProgress, loadGameProgress, saveGameProgress, saveGameRun, startGameLevel, syncQuizUnlocks } from './gameProgress.js'
import CellCourier from './CellCourier.jsx'
import GameWorlds from './GameWorlds.jsx'
import { getAssignedSubjects, getProgramme, getSemester, loadDemoProfile, removeDemoProfile, saveDemoProfile } from './academic.js'
import { DemoSignIn, StudentProfileEditor } from './StudentProfile.jsx'
import { getAiHealth } from './lib/aiClient.js'
import { loadLearning, saveLearning } from './lib/learningStore.js'
import { analyzePerformance } from './lib/performance.js'
import { allTopics as buildAllTopics, findTopic } from './lib/topicRegistry.js'
import { LearningContext, Icon as KIcon, useLearning as useLearningContext } from './features/shared.jsx'
import HomeDashboard from './features/HomeDashboard.jsx'
import MyUniversity from './features/MyUniversity.jsx'
import LearningStudio from './features/LearningStudio.jsx'
import TopicWorkspace from './features/TopicWorkspace.jsx'
import PracticeExams from './features/PracticeExams.jsx'
import MyPerformance from './features/MyPerformance.jsx'
import GameZone from './features/GameZone.jsx'
import StudyPlanner from './features/StudyPlanner.jsx'
import MyLibrary from './features/MyLibrary.jsx'
import './features/kliq.css'

const STUDENT_PAGES = ['university', 'studio', 'topic', 'practice', 'performance', 'zone', 'planner', 'library']
const STUDENT_NAV = [
  ['dashboard', 'home', 'Dashboard'],
  ['university', 'uni', 'My University'],
  ['studio', 'studio', 'Learning Studio'],
  ['practice', 'practice', 'Practice & Exams'],
  ['performance', 'chart', 'My Performance'],
  ['zone', 'game', 'Game Zone'],
  ['planner', 'calendar', 'Study Planner'],
  ['library', 'library', 'My Library'],
]
const PAGE_TITLES = { university: 'My University', studio: 'Learning Studio', topic: 'Topic workspace', practice: 'Practice & Exams', performance: 'My Performance', zone: 'Game Zone', planner: 'Study Planner', library: 'My Library' }

function Icon({ name, size = 20 }) {
  const paths = {
    home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
    book: <><path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5z" /><path d="M4 4.5v17M8 6h8M8 10h7" /></>,
    sparkle: <><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" /></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>, check: <path d="m5 12 4 4L19 6" />,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    flame: <><path d="M12 22c4.5 0 7-3.2 7-7.2 0-3.1-1.8-5.8-4.7-8.8.1 2.7-1.2 3.8-2.1 4.3C12.4 7.1 10 4.4 8 3c.5 4.2-3 6.7-3 11.4C5 18.8 7.8 22 12 22Z" /><path d="M12 18c1.5 0 2.5-1.1 2.5-2.7 0-1.1-.7-2.1-1.8-3.2-.1 1.1-.7 1.6-1.2 1.9-.1-1.3-1-2.3-1.8-2.9.2 1.7-1 2.7-1 4.3 0 1.6 1.2 2.6 3.3 2.6Z" /></>,
    play: <path d="m8 5 11 7-11 7z" />, back: <><path d="M19 12H5M11 18l-6-6 6-6" /></>,
    reset: <><path d="M3 12a9 9 0 1 0 2.6-6.4L3 8" /><path d="M3 3v5h5" /></>,
  }
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>
}

function pageFromHash() {
  const [head, ...rest] = window.location.hash.slice(1).split('/')
  if (STUDENT_PAGES.includes(head)) return { page: head, topicId: sampleTopics[0].id, args: rest.map((part) => { try { return decodeURIComponent(part) } catch { return '' } }) }
  if (head === 'tutor') return { page: 'studio', topicId: sampleTopics[0].id, args: [] }
  const [, type, id] = window.location.hash.match(/^#(lesson|quiz|game)\/([\w-]+)$/) || []
  if (['#profile', '#signin', '#onboarding', '#sample'].includes(window.location.hash)) return { page: window.location.hash.slice(1), topicId: sampleTopics[0].id }
  if (window.location.hash === '#games') return { page: 'games', topicId: sampleTopics[0].id }
  if (window.location.hash === '#teacher') return { page: 'teacher', topicId: sampleTopics[0].id }
  return type ? { page: type, topicId: id } : { page: 'dashboard', topicId: sampleTopics[0].id }
}

const guestPages = new Set(['dashboard', 'signin', 'onboarding', 'profile'])

function App() {
  const [studentProfile, setStudentProfile] = useState(loadDemoProfile)
  const [location, setLocation] = useState(() => {
    const page = pageFromHash()
    return studentProfile || guestPages.has(page.page) ? page : { ...page, page: 'dashboard' }
  })
  const [profileEmail, setProfileEmail] = useState('')
  const [managedCourse, setManagedCourse] = useState(loadTeacherCourse)
  const allTopics = useMemo(() => flattenCourse(managedCourse), [managedCourse])
  const topics = useMemo(() => flattenCourse(managedCourse, true), [managedCourse])
  const [progress, setProgress] = useState(() => loadProgress(undefined, flattenCourse(loadTeacherCourse())))
  const [gameProgress, setGameProgress] = useState(() => syncQuizUnlocks(loadGameProgress(), sampleTopics, loadProgress(undefined, flattenCourse(loadTeacherCourse())).quizResults))
  const [materials, setMaterials] = useState(loadMaterials)
  const [learning, setLearning] = useState(loadLearning)
  const [aiHealth, setAiHealth] = useState(null)
  const [storageWarning, setStorageWarning] = useState('')
  const updateLearning = useCallback((updater) => setLearning((current) => updater(current)), [])
  const assignedSubjects = useMemo(() => (studentProfile ? getAssignedSubjects(studentProfile) : []), [studentProfile])
  const learningTopics = useMemo(() => buildAllTopics(assignedSubjects, learning.documents), [assignedSubjects, learning.documents])
  const analysis = useMemo(() => analyzePerformance(learning, learningTopics), [learning, learningTopics])
  useEffect(() => { getAiHealth().then(setAiHealth) }, [])
  useEffect(() => { setStorageWarning(saveLearning(learning) ? '' : 'Your browser storage is full, so recent progress could not be saved. Delete a document or old notes to free space.') }, [learning])
  useEffect(() => {
    const onPopState = () => {
      const page = pageFromHash()
      if (!studentProfile && !guestPages.has(page.page)) {
        window.history.replaceState({ page: 'dashboard' }, '', '#dashboard')
        setLocation({ ...page, page: 'dashboard' })
        return
      }
      setLocation(page)
    }
    window.addEventListener('popstate', onPopState)
    window.addEventListener('hashchange', onPopState)
    return () => { window.removeEventListener('popstate', onPopState); window.removeEventListener('hashchange', onPopState) }
  }, [studentProfile])
  useEffect(() => { saveProgress(progress, undefined, allTopics) }, [progress, allTopics])
  useEffect(() => { saveGameProgress(gameProgress) }, [gameProgress])
  useEffect(() => { saveTeacherCourse(managedCourse) }, [managedCourse])
  useEffect(() => { saveMaterials(materials) }, [materials])

  const topic = topics.find((item) => item.id === location.topicId) || topics[0] || allTopics[0] || sampleTopics[0]
  const completedCount = topics.filter((item) => progress.completedLessons.includes(item.id)).length
  const percentage = topics.length ? Math.round((completedCount / topics.length) * 100) : 0
  const nextTopic = nextIncompleteLesson(topics, progress.completedLessons)
  const topbarContext = studentProfile ? `${getProgramme(studentProfile.programmeId)?.code || 'Programme'} · ${getSemester(studentProfile.programmeId, studentProfile.semesterId)?.label || 'Semester'}` : sampleCourse.term
  function go(page, ...rawArgs) {
    if (!studentProfile && !guestPages.has(page)) page = 'dashboard'
    if (!STUDENT_PAGES.includes(page)) return navigate(page)
    const args = rawArgs.filter((value) => typeof value === 'string' && value)
    const hash = [`#${page}`, ...args.map(encodeURIComponent)].join('/')
    if (window.location.hash !== hash) window.history.pushState({ page }, '', hash)
    setLocation({ page, topicId: topic.id, args })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  function navigate(page, topicId = topic.id, ...rest) {
    if (!studentProfile && !guestPages.has(page)) page = 'dashboard'
    if (STUDENT_PAGES.includes(page)) return go(page, ...[topicId, ...rest].filter((value) => typeof value === 'string' && value.includes('~')))
    const hash = ['dashboard', 'games', 'tutor', 'teacher', 'profile', 'signin', 'onboarding', 'sample'].includes(page) ? `#${page}` : `#${page}/${topicId}`
    if (window.location.hash !== hash) window.history.pushState({ page, topicId }, '', hash)
    setLocation({ page, topicId }); window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  function markLessonComplete(topicId) {
    setProgress((current) => completeLesson(current, topicId, topics))
  }
  function saveQuizResult(topicId, score, total) {
    const quizId = `${topicId}-quiz`
    const result = { score, total, completedAt: new Date().toISOString() }
    setProgress((current) => completeQuiz(current, quizId, score, total, result.completedAt, topics))
    const matchingTopic = topics.find(({ id }) => id === topicId)
    if (matchingTopic) setGameProgress((current) => syncQuizUnlocks(current, topics, { ...progress.quizResults, [quizId]: result }))
  }
  function resetProgress() {
    if (!window.confirm('Reset all learning progress: lessons, tests, games, XP, studied topics, revisions and planner tasks? Your profile, uploaded documents, saved notes, flashcards, exam dates and teacher records are kept. This cannot be undone.')) return
    setProgress(emptyProgress); setGameProgress(emptyGameProgress)
    setLearning((current) => ({ ...current, attempts: [], gameAttempts: [], xp: [], topicState: {}, revisions: [], planner: { ...current.planner, tasks: [] } })); navigate('dashboard', topics[0]?.id || allTopics[0]?.id || sampleTopics[0].id)
  }
  function openGame(levelId) {
    setGameProgress((current) => startGameLevel(current, levelId))
    navigate('game', levelId)
  }
  function finishGame(levelId, moves) {
    setGameProgress((current) => completeGameLevel(current, levelId, moves))
  }
  function saveGameRunSnapshot(levelId, state) {
    setGameProgress((current) => saveGameRun(current, levelId, state))
  }
  function handleProfileSave(value) {
    if (!saveDemoProfile(value)) return false
    setStudentProfile(loadDemoProfile())
    navigate('dashboard')
    return true
  }
  function logout() {
    if (!removeDemoProfile()) {
      setStorageWarning('Your demo profile could not be cleared from this browser. Please try again.')
      return
    }
    setStudentProfile(null)
    setProfileEmail('')
    navigate('signin')
  }
  const learningContext = { learning, update: updateLearning, topics: learningTopics, subjects: assignedSubjects, analysis, health: aiHealth, navigate: go, profile: studentProfile, hasClassic: Boolean(studentProfile), profileLabel: topbarContext }
  const showAcademicSyllabus = Boolean(studentProfile) && ['dashboard', 'sample', 'lesson', 'quiz'].includes(location.page)
  const pageTitle = PAGE_TITLES[location.page] ? PAGE_TITLES[location.page] : showAcademicSyllabus ? 'Dashboard' : location.page === 'dashboard' ? 'Dashboard' : location.page === 'sample' ? 'BIO 204 sample course' : location.page === 'profile' ? 'Student profile' : location.page === 'signin' ? 'Demo sign-in' : location.page === 'onboarding' ? 'Profile onboarding' : location.page === 'games' ? 'Game Worlds' : location.page === 'game' ? studentProfile ? 'Syllabus Quest' : 'Cell Courier' : location.page === 'teacher' ? 'Teacher Portal Demo' : `${topic.title} Â· ${location.page === 'quiz' ? 'Quiz Arena' : topic.lesson}`

  return <div className={`app-shell ${studentProfile ? '' : 'auth-shell'}`}>
    <aside className="sidebar" aria-label="Main navigation"><button className="brand" onClick={() => navigate('dashboard')} aria-label="KliQ dashboard"><span className="brand-mark">k</span><span>KliQ<span className="brand-dot">.</span></span></button><p className="nav-label">YOUR SPACE</p><nav className="side-nav">{STUDENT_NAV.map(([page, icon, label]) => <button key={page} className={`nav-item ${location.page === page || (page === 'dashboard' && showAcademicSyllabus) || (page === 'university' && location.page === 'topic') ? 'active' : ''}`} aria-current={location.page === page ? 'page' : undefined} onClick={() => go(page)}><KIcon name={icon} /><span>{label}</span></button>)}<p className="nav-label nav-label-more">MORE</p><button className={`nav-item ${['games', 'game'].includes(location.page) ? 'active' : ''}`} onClick={() => navigate('games')}><Icon name="play" /><span>Classic Syllabus Quest</span></button><button className={`nav-item ${location.page === 'teacher' ? 'active' : ''}`} aria-label="Teacher portal demo" onClick={() => navigate('teacher')}><Icon name="book" /><span>Teacher demo</span></button><button className={`nav-item ${location.page === 'profile' ? 'active' : ''}`} onClick={() => studentProfile ? navigate('profile') : navigate('signin')}><KIcon name="user" /><span>Profile & settings</span></button></nav><div className="sidebar-course"><span className="course-mini-icon"><Icon name="book" size={17} /></span><div><strong>{studentProfile?.programmeId ? 'ACADEMIC DEMO' : sampleCourse.code}</strong><small>{studentProfile?.programmeId ? studentProfile.fullName : sampleCourse.title}</small></div><span className="course-online" aria-label="Demo course context" /></div><div className="sidebar-bottom"><div className="avatar">{studentProfile?.fullName?.[0]?.toUpperCase() || 'S'}</div><div className="student-meta"><strong>{studentProfile?.fullName || 'Student'}</strong><small>{studentProfile ? 'Local demo profile' : 'Demo profile needed'}</small></div><span className="demo-label">DEMO</span></div></aside>
    <LearningContext.Provider value={learningContext}><main className="main-area"><header className="topbar"><div className="mobile-brand"><span className="brand-mark">k</span><strong>KliQ<span className="brand-dot">.</span></strong></div><div className="breadcrumb"><span>My learning</span><span className="crumb-slash">/</span><strong>{pageTitle}</strong></div><div className="topbar-right"><span className="term-pill">{topbarContext}</span>{studentProfile && <button type="button" className="logout-button" onClick={logout}>Log out</button>}<button type="button" className="top-avatar profile-avatar-button" aria-label={studentProfile ? `Edit profile for ${studentProfile.fullName}` : 'Set up demo profile'} onClick={() => navigate(studentProfile ? 'profile' : 'signin')}>{studentProfile?.fullName?.[0]?.toUpperCase() || 'S'}</button></div></header>
      {showAcademicSyllabus && <HomeDashboard legacyXp={getXp(progress, gameProgress)} onEditProfile={() => navigate('profile')} onReset={resetProgress} />}
      {location.page === 'dashboard' && !studentProfile && <DemoSignIn onContinue={(email) => { setProfileEmail(email); navigate('onboarding') }} />}
      {location.page === 'signin' && <DemoSignIn onContinue={(email) => { setProfileEmail(email); navigate('onboarding') }} />}
      {location.page === 'onboarding' && <StudentProfileEditor initialEmail={profileEmail} onSave={handleProfileSave} onCancel={() => navigate(studentProfile ? 'dashboard' : 'signin')} />}
      {location.page === 'profile' && studentProfile && <StudentProfileEditor profile={studentProfile} onSave={handleProfileSave} onCancel={() => navigate('dashboard')} />}
      {location.page === 'profile' && !studentProfile && <DemoSignIn onContinue={(email) => { setProfileEmail(email); navigate('onboarding') }} />}
      {!studentProfile && (location.page === 'sample' || (['lesson', 'quiz'].includes(location.page) && !topics.some(({ id }) => id === location.topicId))) && <Dashboard courseData={managedCourse} topics={topics} progress={progress} percentage={percentage} xp={getXp(progress, gameProgress)} gameProgress={gameProgress} onOpenGames={() => navigate('games')} onOpenTopic={(id) => navigate('lesson', id)} onOpenQuiz={(id) => navigate('quiz', id)} onOpenTutor={() => navigate('tutor', (nextTopic || topic).id)} onOpenTeacher={() => navigate('teacher')} onReset={resetProgress} />}
      {location.page === 'games' && <GameWorlds topics={topics} quizResults={progress.quizResults} gameProgress={gameProgress} onOpenLevel={openGame} onBack={() => navigate('dashboard')} onOpenLesson={(id) => navigate('lesson', id)} onOpenQuiz={(id) => navigate('quiz', id)} subjects={studentProfile ? getAssignedSubjects(studentProfile) : null} />}
      {location.page === 'game' && !studentProfile && <CellCourier key={location.topicId} level={gameLevels.find(({ id }) => id === location.topicId)} gameProgress={gameProgress} onBack={() => navigate('games')} onComplete={finishGame} onSaveRun={saveGameRunSnapshot} onOpenLevel={openGame} />}
      {location.page === 'game' && studentProfile && <GameWorlds topics={topics} quizResults={progress.quizResults} gameProgress={gameProgress} onOpenLevel={openGame} onBack={() => navigate('dashboard')} onOpenLesson={(id) => navigate('lesson', id)} onOpenQuiz={(id) => navigate('quiz', id)} subjects={getAssignedSubjects(studentProfile)} />}
      {!studentProfile && location.page === 'lesson' && topics.some(({ id }) => id === location.topicId) && <Lesson topic={topic} status={lessonStatus(topics, progress.completedLessons, topic.id)} nextTopic={nextTopic} isComplete={progress.completedLessons.includes(topic.id)} isQuizComplete={progress.completedQuizzes.includes(`${topic.id}-quiz`)} result={progress.quizResults[`${topic.id}-quiz`]} onBack={() => navigate('dashboard')} onComplete={() => markLessonComplete(topic.id)} onQuiz={() => navigate('quiz', topic.id)} onNext={() => nextTopic && navigate('lesson', nextTopic.id)} />}
      {!studentProfile && location.page === 'quiz' && topics.some(({ id }) => id === location.topicId) && topic.questions?.length > 0 && <Quiz key={topic.id} topic={topic} savedResult={progress.quizResults[`${topic.id}-quiz`]} onBack={() => navigate('lesson', topic.id)} onComplete={(score, total) => saveQuizResult(topic.id, score, total)} />}
      {!studentProfile && location.page === 'quiz' && topics.some(({ id }) => id === location.topicId) && !topic.questions?.length && <div className="page-content"><section className="panel teacher-empty">No quiz has been added for this lesson yet. You can still study the lesson and mark it complete.</section></div>}
      {studentProfile && storageWarning && <p className="k-error k-storage-warning" role="alert">{storageWarning}</p>}
      {studentProfile && location.page === 'university' && <MyUniversity subjectId={location.args?.[0]} />}
      {studentProfile && location.page === 'studio' && <LearningStudio docId={location.args?.[0]} topicKey={location.args?.[1]} />}
      {studentProfile && location.page === 'topic' && <TopicPage topicKey={location.args?.[0]} mode={location.args?.[1]} />}
      {studentProfile && location.page === 'practice' && <PracticeExams kind={location.args?.[0]} id={location.args?.[1]} />}
      {studentProfile && location.page === 'performance' && <MyPerformance />}
      {studentProfile && location.page === 'zone' && <GameZone topicKey={location.args?.[0]} gameType={location.args?.[1]} />}
      {studentProfile && location.page === 'planner' && <StudyPlanner />}
      {studentProfile && location.page === 'library' && <MyLibrary tab={location.args?.[0]} />}
      {location.page === 'teacher' && <TeacherPortal courseData={managedCourse} allTopics={allTopics} materials={materials} onCourseChange={setManagedCourse} onMaterialsChange={setMaterials} onBack={() => navigate('dashboard')} />}
    </main></LearningContext.Provider>
  </div>
}

function Dashboard({ courseData, topics, progress, percentage, xp, gameProgress, onOpenGames, onOpenTopic, onOpenQuiz, onOpenTutor, onOpenTeacher, onReset }) {
  const nextTopic = nextIncompleteLesson(topics, progress.completedLessons)
  const isLessonsComplete = topics.length > 0 && !nextTopic
  const reviewTopic = nextTopic || topics[0] || null
  const challengeTopic = nextTopic?.questions?.length > 0 ? nextTopic : topics.find((topic) => topic.questions?.length > 0)
  const focusTopic = reviewTopic
  const completedLessons = topics.filter((item) => progress.completedLessons.includes(item.id)).length
  const completedQuizzes = topics.filter((item) => progress.completedQuizzes.includes(`${item.id}-quiz`)).length
  const gameClears = Object.keys(gameProgress.completedLevels).length
  const courseTitle = courseData.title || sampleCourse.title
  const welcomeMessage = nextTopic
    ? 'Your next lesson is ready. Keep building understanding one idea at a time.'
    : isLessonsComplete
      ? 'You have completed every published lesson. Review a topic or practice a quiz to keep learning.'
      : 'Choose a lesson from your course to begin your learning path.'
  return <div className="page-content dashboard-page">
    <section className="dashboard-welcome"><div><p className="eyebrow">YOUR STUDY SPACE</p><h1>Welcome back</h1><p>{welcomeMessage}</p></div></section>
    <section className={`dashboard-continue${isLessonsComplete ? ' lessons-complete' : ''}`} aria-labelledby="continue-title"><div className="dashboard-continue-copy"><p className="continue-kicker">{nextTopic ? 'CONTINUE YOUR LEARNING' : isLessonsComplete ? 'PUBLISHED LESSONS COMPLETE' : 'YOUR NEXT STEP'}</p><p className="continue-course">{sampleCourse.code}<span aria-hidden="true">/</span>{focusTopic?.subjectTitle || 'Foundations of Biology'}</p><h2 id="continue-title">{isLessonsComplete ? 'All published lessons complete' : focusTopic?.title || 'No published lessons yet'}</h2><p className="continue-description">{nextTopic?.lesson || (isLessonsComplete ? `You completed all ${topics.length} published lessons in ${courseTitle}. Revisit a topic or strengthen your understanding with another quiz.` : 'Published course lessons will appear here when they are ready.')}</p><div className="continue-course-context"><span>{courseTitle}</span><span aria-hidden="true">/</span><span>{focusTopic?.unitTitle || 'Learning path'}</span></div><div className="continue-actions">{reviewTopic ? <button className="primary-button continue-action" onClick={() => onOpenTopic(reviewTopic.id)}>{nextTopic ? 'Continue learning' : 'Review a lesson'} <Icon name="arrow" size={17}/></button> : <button className="primary-button continue-action" onClick={onOpenTeacher}>Explore course setup <Icon name="arrow" size={17}/></button>}{isLessonsComplete && challengeTopic && <button className="continue-secondary-action" onClick={() => onOpenQuiz(challengeTopic.id)}>Practice a quiz <Icon name="arrow" size={15}/></button>}</div></div><div className="dashboard-continue-art" aria-hidden="true"><svg viewBox="0 0 180 180" role="presentation"><circle className="dash-orbit dash-orbit-outer" cx="90" cy="90" r="76"/><circle className="dash-orbit dash-orbit-inner" cx="90" cy="90" r="59"/><path className="dash-learning-path" d="M35 91 C52 91 56 57 90 57 S127 121 145 91"/><circle className="dash-path-node" cx="35" cy="91" r="6"/><circle className="dash-path-node" cx="145" cy="91" r="6"/><path className="dash-cell-outline" d="M62 77 C65 61 82 55 97 62 C111 68 120 84 116 101 C112 118 94 127 78 119 C63 112 57 94 62 77Z"/><circle className="dash-cell-nucleus" cx="89" cy="90" r="13"/><circle className="dash-cell-core" cx="89" cy="90" r="4"/><text className="dash-art-label" x="90" y="157" textAnchor="middle">BIO 204 · CELL BIOLOGY</text></svg></div></section>
    <section className="learning-overview" aria-label="Learning progress"><article className="overview-stat overview-progress"><span className="overview-stat-icon"><Icon name="book" size={18}/></span><div className="overview-stat-body"><span className="overview-label">COURSE PROGRESS</span><strong>{percentage}%</strong><small>{completedLessons} of {topics.length} published lessons</small><div className="overview-progress-track" role="progressbar" aria-label="Course progress" aria-valuenow={percentage} aria-valuemin="0" aria-valuemax="100"><i style={{ width: `${percentage}%` }}/></div></div></article><article className="overview-stat"><span className="overview-stat-icon sage"><Icon name="check" size={18}/></span><div className="overview-stat-body"><span className="overview-label">LESSONS COMPLETE</span><strong>{completedLessons}<small className="overview-total"> / {topics.length}</small></strong><small>Saved on this device</small></div></article><article className="overview-stat"><span className="overview-stat-icon gold"><Icon name="sparkle" size={18}/></span><div className="overview-stat-body"><span className="overview-label">TOTAL XP</span><strong>{xp}</strong><small>{completedQuizzes} quiz{completedQuizzes === 1 ? '' : 'zes'} completed · activity based</small></div></article></section>
    <section className="dashboard-quick-access" aria-labelledby="quick-access-heading"><div className="dashboard-section-heading"><div><p className="eyebrow">YOUR TOOLS</p><h2 id="quick-access-heading">Quick access</h2></div><span>Choose what you need today</span></div><div className="quick-access-grid"><button className="quick-access-link" onClick={() => reviewTopic && onOpenTopic(reviewTopic.id)} disabled={!reviewTopic}><span className="quick-access-icon lavender"><Icon name="book" size={19}/></span><span className="quick-access-copy"><strong>My Course</strong><small>{nextTopic ? `Continue: ${nextTopic.title}` : topics.length ? 'Review your lessons' : 'No lessons available'}</small></span><span className="quick-access-arrow"><Icon name="arrow" size={15}/></span></button><button className="quick-access-link" onClick={() => challengeTopic && onOpenQuiz(challengeTopic.id)} disabled={!challengeTopic}><span className="quick-access-icon sage"><Icon name="check" size={19}/></span><span className="quick-access-copy"><strong>Challenges</strong><small>{challengeTopic ? 'Practice a course quiz' : 'No quiz available yet'}</small></span><span className="quick-access-arrow"><Icon name="arrow" size={15}/></span></button><button className="quick-access-link" onClick={onOpenTutor} disabled={!topics.length}><span className="quick-access-icon violet"><Icon name="sparkle" size={19}/></span><span className="quick-access-copy"><strong>Tutor Demo</strong><small>Explore local sample explanations</small></span><span className="quick-access-arrow"><Icon name="arrow" size={15}/></span></button><button className="quick-access-link" onClick={onOpenGames}><span className="quick-access-icon plum"><Icon name="play" size={19}/></span><span className="quick-access-copy"><strong>Game Worlds</strong><small>{gameProgress.unlockedLevelIds.length} available · {gameClears} cleared</small></span><span className="quick-access-arrow"><Icon name="arrow" size={15}/></span></button></div></section>
    <div className="dashboard-learning-grid"><section className="panel course-panel" aria-labelledby="course-heading"><div className="section-heading"><div><p className="eyebrow">YOUR LEARNING PATH</p><h2 id="course-heading">My course</h2></div><span className="course-code-tag">{sampleCourse.code} · DEMO</span></div><div className="course-summary"><div className="subject-icon"><Icon name="book" size={22}/></div><div className="subject-info"><h3>{courseTitle}</h3><p>{sampleCourse.term}</p></div><span className="completion-count">{completedLessons}/{topics.length} lessons</span></div><div className="course-progress-row"><div className="progress-track"><span style={{ width: `${percentage}%` }}/></div><span>{percentage}%</span></div><CourseOutline courseData={courseData} topics={topics} completedLessons={progress.completedLessons} onOpenTopic={onOpenTopic}/>{reviewTopic?.questions?.length > 0 && <button className="text-button" onClick={() => onOpenQuiz(reviewTopic.id)}>Open Quiz Arena <Icon name="arrow" size={16}/></button>}</section><Recommendations topics={topics} quizResults={progress.quizResults} completedLessons={progress.completedLessons} onOpenTopic={onOpenTopic} onOpenQuiz={onOpenQuiz}/></div>
    <div className="dashboard-secondary-actions"><QuizHistory results={progress.quizResults} topics={topics}/><button className="text-button" onClick={onOpenTeacher}>Teacher portal demo <Icon name="arrow" size={16}/></button><button className="reset-button" onClick={onReset}><Icon name="reset" size={15}/> Reset student progress</button></div><footer className="page-footer">Small steps. Strong understanding.</footer>
  </div>
}

function CourseOutline({ courseData, topics, completedLessons, onOpenTopic }) {
  return <div className="unit-list">{courseData.subjects.map((subject) => {
    const visibleUnits = subject.units.map((unit) => ({ unit, lessons: unit.topics.filter((item) => item.published !== false) })).filter(({ lessons }) => lessons.length)
    if (!visibleUnits.length) return null
    return <section key={subject.id}><div className="unit-row unit-heading"><span className="unit-check current"><span /></span><span className="unit-name">{subject.title}<small>Subject</small></span></div>{visibleUnits.map(({ unit, lessons }) => <div key={unit.id}><div className="unit-row unit-heading"><span className="unit-check current"><span /></span><span className="unit-name">{unit.title}<small>Unit</small></span></div>{lessons.map((item) => { const status = lessonStatus(topics, completedLessons, item.id); const number = String(topics.findIndex(({ id }) => id === item.id) + 1).padStart(2, '0'); return <button className={`unit-row current-unit topic-row ${status}-topic`} key={item.id} aria-current={status === 'current' ? 'step' : undefined} onClick={() => onOpenTopic(item.id)}><span className={`unit-check ${status === 'completed' ? 'complete' : 'current'}`}>{status === 'completed' ? <Icon name="check" size={14} /> : <span />}</span><span className="unit-name">Topic {number} <small>{item.title}</small></span><span className="unit-status">{status === 'completed' ? 'Completed' : status === 'current' ? 'Current' : 'Upcoming'}</span></button>})}</div>)}</section>
  })}</div>
}

function Recommendations({ topics: courseTopics, quizResults, completedLessons, onOpenTopic, onOpenQuiz }) {
  const { revision, nextLesson } = getRecommendations(courseTopics, quizResults, completedLessons)
  const hasQuizResults = Object.keys(quizResults || {}).length > 0
  return <section className="panel recommendations-panel" aria-labelledby="recommendations-heading"><div className="section-heading"><div><p className="eyebrow">PERSONALIZED LEARNING DEMO</p><h2 id="recommendations-heading">A useful next step</h2></div><span className="course-code-tag">LOCAL PROGRESS</span></div><p className="recommendation-note">Suggestions use only saved lesson completion and latest quiz scores on this device.</p>{revision.length ? <div className="recommendation-list">{revision.map(({ topic, score, total, type }) => <article className="recommendation-item" key={topic.id}><div><strong>{type === 'review' ? 'Review this topic' : 'Try a little more practice'}</strong><p>{topic.title} Â· latest quiz score {score}/{total}</p></div><button className="secondary-button" onClick={() => onOpenQuiz(topic.id)}>Practice topic</button></article>)}</div> : <p className="recommendation-empty">{hasQuizResults ? 'Your saved quiz scores do not currently suggest a topic for extra revision.' : 'Complete a quiz to see topic practice suggestions. No weak areas are assumed.'}</p>}{nextLesson && <div className="recommendation-next"><span><strong>Next incomplete lesson</strong><small>{nextLesson.title}</small></span><button className="primary-button" onClick={() => onOpenTopic(nextLesson.id)}>Continue lesson <Icon name="arrow" size={16} /></button></div>}</section>
}

function TopicPage({ topicKey, mode }) {
  const { topics, navigate } = useLearningContext()
  const topic = topicKey ? findTopic(topics, topicKey) : null
  if (!topic) return <div className="page-content k-page"><section className="k-empty"><strong>This topic is not available.</strong><p>It may belong to a removed document or a different semester.</p><button type="button" className="secondary-button" onClick={() => navigate('university')}>Open My University</button></section></div>
  return <div className="page-content k-page k-topic-page"><button type="button" className="back-button" onClick={() => (topic.source === 'document' ? navigate('studio', topic.docId) : navigate('university', topic.subjectId))}><KIcon name="back" size={16} /> {topic.source === 'document' ? topic.docTitle : topic.subjectTitle}</button><TopicWorkspace key={`${topic.key}-${mode || ''}`} topic={topic} initialMode={mode || 'explain'} /></div>
}

function QuizHistory({ results, topics }) {
  const entries = Object.entries(results).sort(([, left], [, right]) => right.completedAt.localeCompare(left.completedAt))
  if (!entries.length) return <p className="results-summary">Quiz history will appear after your first practice round.</p>
  return <div className="quiz-history" aria-label="Quiz history"><strong>Quiz history</strong>{entries.map(([id, result]) => {
    const topic = topics.find((item) => `${item.id}-quiz` === id)
    const date = new Date(result.completedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
    return <span key={id}>{topic?.title || 'Archived topic'}: {result.score}/{result.total} <small>{date}</small></span>
  })}</div>
}

function TeacherPortal({ courseData, allTopics, materials, onCourseChange, onMaterialsChange, onBack }) {
  const [section, setSection] = useState('overview')
  const subjectCount = courseData.subjects.length
  const units = courseData.subjects.flatMap(({ units: subjectUnits }) => subjectUnits)
  const recentMaterials = [...materials].sort((a, b) => b.addedAt.localeCompare(a.addedAt)).slice(0, 3)
  return <div className="page-content teacher-content"><button className="back-button" onClick={onBack}><Icon name="back" size={18} /> Back to dashboard</button><div className="lesson-heading"><p className="eyebrow">TEACHER WORKSPACE Â· DEMO MODE</p><h1>Teacher Portal</h1><p>Manage sample course content and local material records. No teacher account or server is connected.</p></div><div className="teacher-tabs" role="tablist" aria-label="Teacher tools"><button role="tab" aria-selected={section === 'overview'} className={section === 'overview' ? 'active' : ''} onClick={() => setSection('overview')}>Overview</button><button role="tab" aria-selected={section === 'courses'} className={section === 'courses' ? 'active' : ''} onClick={() => setSection('courses')}>Course & syllabus</button><button role="tab" aria-selected={section === 'materials'} className={section === 'materials' ? 'active' : ''} onClick={() => setSection('materials')}>Materials</button></div>
    {section === 'overview' && <><section className="teacher-summary"><article className="panel teacher-course-card"><p className="eyebrow">COURSE OVERVIEW</p><h2>{courseData.code} Â· {courseData.title}</h2><p>{subjectCount} subject{subjectCount === 1 ? '' : 's'} Â· {units.length} units Â· {allTopics.length} topics Â· {allTopics.length} lessons</p>{courseData.subjects.map((subject) => <div className="teacher-subject-row" key={subject.id}><strong>{subject.title}</strong><span>{subject.units.length} units</span></div>)}</article><article className="panel teacher-course-card"><p className="eyebrow">QUICK ACTIONS</p><h2>Manage learning content</h2><p>Update the demo syllabus or keep material details linked to a topic.</p><div className="teacher-quick-actions"><button className="primary-button" onClick={() => setSection('courses')}>Manage course content</button><button className="secondary-button" onClick={() => setSection('materials')}>Add course material</button></div></article></section><section className="panel teacher-recent"><div className="section-heading"><div><p className="eyebrow">LOCAL RECORDS</p><h2>Recent materials</h2></div><button className="text-button" onClick={() => setSection('materials')}>View all</button></div>{recentMaterials.length ? <ul className="teacher-material-list">{recentMaterials.map((item) => <li key={item.id}><strong>{item.name}</strong><span>{item.type} Â· {allTopics.find(({ id }) => id === item.topicId)?.title || 'Topic removed'}</span></li>)}</ul> : <p className="teacher-empty">No material records yet. Add a PDF or PowerPoint in the Materials section.</p>}</section></>}
    {section === 'courses' && <CourseContentManager courseData={courseData} onCourseChange={onCourseChange} />}
    {section === 'materials' && <MaterialManager courseCode={courseData.code} allTopics={allTopics} materials={materials} onMaterialsChange={onMaterialsChange} />}
  </div>
}

function CourseContentManager({ courseData, onCourseChange }) {
  const [type, setType] = useState('topic')
  const [editing, setEditing] = useState(null)
  const [fields, setFields] = useState({ title: '', lesson: '', subjectId: '', unitId: '', body: '', objectives: '', takeaways: '', published: true })
  const [feedback, setFeedback] = useState('')
  function editItem(itemType, item) {
    setType(itemType)
    setEditing({ type: itemType, id: item.id })
    setFields({ title: item.title, lesson: item.lesson || '', subjectId: item.subjectId || courseData.subjects[0]?.id || '', unitId: item.unitId || courseData.subjects.flatMap(({ units }) => units)[0]?.id || '', body: item.sections?.[0]?.body || '', objectives: (item.objectives || []).join('\n'), takeaways: (item.takeaways || []).join('\n'), published: item.published !== false })
    setFeedback('Editing selected content. Save to keep your changes.')
  }
  function cancelEdit() {
    setEditing(null)
    setFields({ title: '', lesson: '', subjectId: courseData.subjects[0]?.id || '', unitId: courseData.subjects.flatMap(({ units }) => units)[0]?.id || '', body: '', objectives: '', takeaways: '', published: true })
    setFeedback('Edit cancelled.')
  }
  function save(event) {
    event.preventDefault()
    const result = editing ? updateContent(courseData, editing.type, editing.id, fields) : addContent(courseData, type, fields)
    if (result.error) { setFeedback(result.error); return }
    onCourseChange(result.course)
    setEditing(null)
    setFields({ title: '', lesson: '', subjectId: courseData.subjects[0]?.id || '', unitId: courseData.subjects.flatMap(({ units }) => units)[0]?.id || '', body: '', objectives: '', takeaways: '', published: true })
    setFeedback(editing ? 'Changes saved. Student views update immediately.' : 'Content added with a new stable ID.')
  }
  function remove(itemType, item) {
    if (!window.confirm(`Delete â€œ${item.title}â€ and its nested demo content? Existing learner progress records will remain as history.`)) return
    const result = deleteContent(courseData, itemType, item.id)
    if (result.error) { setFeedback(result.error); return }
    onCourseChange(result.course)
    if (editing) {
      setEditing(null)
      setFields({ title: '', lesson: '', subjectId: courseData.subjects[0]?.id || '', unitId: courseData.subjects.flatMap(({ units }) => units)[0]?.id || '', body: '', objectives: '', takeaways: '', published: true })
    }
    setFeedback('Demo content deleted. Student views update immediately.')
  }
  function togglePublished(item) {
    const result = updateContent(courseData, 'topic', item.id, { ...fieldsFromTopic(item), published: item.published === false })
    if (result.error) { setFeedback(result.error); return }
    onCourseChange(result.course)
    setFeedback(item.published === false ? 'Topic published to student course views.' : 'Topic set to draft and hidden from student course views.')
  }
  return <div className="course-manager"><section className="panel manager-form-panel"><div className="section-heading"><div><p className="eyebrow">SYLLABUS EDITOR</p><h2>{editing ? 'Edit content' : 'Add course content'}</h2></div><span className="course-code-tag">DEMO COURSE</span></div><p className="teacher-help">In this course model, each topic contains one lesson. Existing topic IDs stay the same when edited.</p><form className="manager-form" onSubmit={save}><label>Content type<select value={type} disabled={Boolean(editing)} onChange={(event) => { setType(event.target.value); setEditing(null); setFeedback('') }}><option value="subject">Subject</option><option value="unit">Unit</option><option value="topic">Topic + lesson</option></select></label>{type === 'unit' && <label>Subject<select required value={fields.subjectId} onChange={(event) => setFields({ ...fields, subjectId: event.target.value })}><option value="">Choose a subject</option>{courseData.subjects.map((subject) => <option value={subject.id} key={subject.id}>{subject.title}</option>)}</select></label>}{['topic', 'lesson'].includes(type) && <label>Unit<select required value={fields.unitId} onChange={(event) => setFields({ ...fields, unitId: event.target.value })}><option value="">Choose a unit</option>{courseData.subjects.flatMap(({ units: subjectUnits }) => subjectUnits).map((unit) => <option value={unit.id} key={unit.id}>{unit.title}</option>)}</select></label>}<label>{type === 'subject' ? 'Subject name' : type === 'unit' ? 'Unit name' : 'Topic name'}<input required value={fields.title} onChange={(event) => setFields({ ...fields, title: event.target.value })} /></label>{['topic', 'lesson'].includes(type) && <><label>Lesson title<input required value={fields.lesson} onChange={(event) => setFields({ ...fields, lesson: event.target.value })} /></label><label>Lesson notes<textarea required rows="4" value={fields.body} onChange={(event) => setFields({ ...fields, body: event.target.value })} /></label><label>Learning objectives <small>(one per line, optional)</small><textarea rows="2" value={fields.objectives} onChange={(event) => setFields({ ...fields, objectives: event.target.value })} /></label><label>Key takeaways <small>(one per line, optional)</small><textarea rows="2" value={fields.takeaways} onChange={(event) => setFields({ ...fields, takeaways: event.target.value })} /></label><label className="publish-check"><input type="checkbox" checked={fields.published} onChange={(event) => setFields({ ...fields, published: event.target.checked })} /> Publish for students</label></>}<div className="manager-form-actions"><button className="primary-button" type="submit">{editing ? 'Save changes' : 'Add content'}</button>{editing && <button className="secondary-button" type="button" onClick={cancelEdit}>Cancel edit</button>}</div>{feedback && <p className="teacher-feedback" role="status">{feedback}</p>}</form></section><section className="panel syllabus-list-panel"><p className="eyebrow">CURRENT SYLLABUS</p><h2>{courseData.title}</h2>{courseData.subjects.map((subject) => <div className="syllabus-group" key={subject.id}><div className="syllabus-row"><strong>Subject Â· {subject.title}</strong><span><button type="button" onClick={() => editItem('subject', subject)}>Edit</button><button type="button" onClick={() => remove('subject', subject)}>Delete</button></span></div>{subject.units.map((unit) => <div className="syllabus-unit" key={unit.id}><div className="syllabus-row"><strong>Unit Â· {unit.title}</strong><span><button type="button" onClick={() => editItem('unit', unit)}>Edit</button><button type="button" onClick={() => remove('unit', unit)}>Delete</button></span></div>{unit.topics.map((item) => <div className="syllabus-topic" key={item.id}><span><strong>{item.title}</strong><small>{item.lesson} Â· {item.published === false ? 'Draft' : 'Published'}</small></span><span><button type="button" onClick={() => editItem('topic', { ...item, unitId: unit.id, subjectId: subject.id })}>Edit</button><button type="button" onClick={() => togglePublished(item)}>{item.published === false ? 'Publish' : 'Set draft'}</button><button type="button" onClick={() => remove('topic', item)}>Delete</button></span></div>)}</div>)}</div>)}</section></div>
}

function fieldsFromTopic(topic) {
  return { title: topic.title, lesson: topic.lesson, body: topic.sections?.[0]?.body || '', objectives: (topic.objectives || []).join('\n'), takeaways: (topic.takeaways || []).join('\n'), published: topic.published !== false }
}

function MaterialManager({ courseCode, allTopics, materials, onMaterialsChange }) {
  const [topicId, setTopicId] = useState(allTopics[0]?.id || '')
  const [feedback, setFeedback] = useState('')
  function addFile(event) {
    const file = event.target.files?.[0]
    if (!file) return
    const result = createMaterialMetadata(file, topicId)
    if (result.error) { setFeedback(result.error); event.target.value = ''; return }
    onMaterialsChange((current) => [result.material, ...current])
    setFeedback('Material details saved on this device. The file itself is not uploaded or stored by this demo.')
    event.target.value = ''
  }
  function removeMaterial(material) {
    if (!window.confirm(`Remove the material record for â€œ${material.name}â€?`)) return
    onMaterialsChange((current) => current.filter(({ id }) => id !== material.id))
    setFeedback('Material record removed.')
  }
  return <section className="panel materials-panel"><div className="section-heading"><div><p className="eyebrow">MATERIAL MANAGEMENT</p><h2>Course materials</h2></div><span className="course-code-tag">LOCAL METADATA</span></div><p className="teacher-help">Select PDF, PPT, or PPTX files and link their details to a topic. This prototype saves only name, type, size, and topic; it does not store file bytes or extract content. The browser does not keep a file copy; choose the original file again when you need to add its details.</p><div className="material-upload"><label>Link to topic<select value={topicId} onChange={(event) => setTopicId(event.target.value)} disabled={!allTopics.length}><option value="">Choose a topic</option>{allTopics.map((topic) => <option key={topic.id} value={topic.id}>{topic.title}{topic.published === false ? ' (Draft)' : ''}</option>)}</select></label><label className="file-picker">Choose PDF or PowerPoint<input type="file" accept=".pdf,.ppt,.pptx,application/pdf,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation" onChange={addFile} disabled={!allTopics.length} /></label></div>{feedback && <p className="teacher-feedback" role="status">{feedback}</p>}{materials.length ? <ul className="teacher-material-list">{materials.map((material) => <li key={material.id}><div><strong>{material.name}</strong><span>{material.type} Â· {formatFileSize(material.size)} Â· {courseCode} Â· {allTopics.find(({ id }) => id === material.topicId)?.title || 'Topic removed'} Â· {new Date(material.addedAt).toLocaleDateString()}</span></div><button type="button" className="reset-button" onClick={() => removeMaterial(material)}>Remove</button></li>)}</ul> : <p className="teacher-empty">No materials yet. Choose a PDF, PPT, or PPTX file to add a local demo record.</p>}</section>
}

function formatFileSize(size) {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

function Lesson({ topic, status, nextTopic, isComplete, isQuizComplete, result, onBack, onComplete, onQuiz, onNext }) {
  return <div className="page-content lesson-content"><button className="back-button" onClick={onBack}><Icon name="back" size={18} /> Back to dashboard</button><div className="lesson-heading"><p className="eyebrow">{sampleCourse.code} <span>Â·</span> {topic.unitTitle}</p><h1>{topic.title}</h1><p>{topic.lesson}</p></div><article className="panel lesson-panel"><div className="lesson-topline"><span className="lesson-tag"><Icon name="clock" size={15} /> {topic.duration} read</span><span className={isComplete ? 'completed-tag' : 'lesson-tag'}>{isComplete ? 'Lesson complete Â· +20 XP' : `Lesson ${status}`}</span></div><section className="lesson-objectives"><h2>Learning objectives</h2><ul>{topic.objectives.map((objective) => <li key={objective}>{objective}</li>)}</ul></section>{topic.sections.map((section, index) => <section className="lesson-section" key={section.heading}><h2><span>{String(index + 1).padStart(2, '0')}</span>{section.heading}</h2><p>{section.body}</p></section>)}{topic.takeaways?.length > 0 && <section className="lesson-takeaways"><h2>Key takeaways</h2><ul>{topic.takeaways.map((takeaway) => <li key={takeaway}>{takeaway}</li>)}</ul></section>}<div className="lesson-actions"><button className="primary-button" onClick={onComplete} disabled={isComplete}>{isComplete ? 'Lesson completed' : 'Mark as complete'} <Icon name="check" size={17} /></button>{isComplete && topic.questions?.length > 0 && <button className="secondary-button" onClick={onQuiz}>Continue to Quiz Arena <Icon name="arrow" size={17} /></button>}{isComplete && !topic.questions?.length && <span className="teacher-help">Quiz Arena is not configured for this lesson yet.</span>}{isComplete && nextTopic && <button className="secondary-button" onClick={onNext}>Next lesson: {nextTopic.title} <Icon name="arrow" size={17} /></button>}{isComplete && !nextTopic && <button className="secondary-button" onClick={onBack}>Back to course dashboard <Icon name="arrow" size={17} /></button>}</div>{isQuizComplete && result && <p className="saved-result">Your saved quiz result: {result.score} out of {result.total} correct.</p>}</article></div>
}
function Quiz({ topic, savedResult, onBack, onComplete }) {
  const [answers, setAnswers] = useState({})
  const [finished, setFinished] = useState(false)
  const [rewardAlreadyEarned, setRewardAlreadyEarned] = useState(Boolean(savedResult))
  const [rewardJustEarned, setRewardJustEarned] = useState(false)
  const [questionIndex, setQuestionIndex] = useState(0)
  const questions = topic.questions
  const score = useMemo(() => questions.reduce((count, question) => count + (answers[question.id] === question.answer ? 1 : 0), 0), [answers, questions])
  const question = questions[questionIndex]
  const chosen = answers[question.id]
  const answered = chosen !== undefined
  function advance() {
    if (!answered) return
    if (questionIndex === questions.length - 1) {
      onComplete(score, questions.length)
      setRewardJustEarned(!rewardAlreadyEarned)
      setRewardAlreadyEarned(true)
      setFinished(true)
      return
    }
    setQuestionIndex((current) => current + 1)
  }
  function retry() { setAnswers({}); setQuestionIndex(0); setFinished(false) }
  return <div className="page-content quiz-content"><button className="back-button" onClick={onBack}><Icon name="back" size={18} /> Back to lesson</button><div className="lesson-heading"><p className="eyebrow">{sampleCourse.code} <span>Ã‚Â·</span> {sampleCourse.subjects[0].units[0].title}</p><h1>Quiz Arena</h1><p>{topic.title} Ã‚Â· {questions.length} questions</p></div>
    {finished ? <section className="panel quiz-result" aria-live="polite"><div className="result-icon"><Icon name="sparkle" size={25} /></div><p className="eyebrow">ROUND COMPLETE</p><h2>{score === questions.length ? 'Beautiful work!' : 'Good practice!'}</h2><p className="result-score">{score}<span> / {questions.length}</span></p><p className="result-copy">{score === questions.length ? 'You got every question right.' : 'Review the explanations, then try again when youÃ¢â‚¬â„¢re ready.'}</p><p className="result-reward">{rewardJustEarned ? '+30 XP added to your progress' : 'XP was awarded on your first quiz attempt.'}</p><div className="quiz-result-actions"><button className="primary-button" onClick={retry}>Try again <Icon name="reset" size={16} /></button><button className="secondary-button" onClick={onBack}>Back to lesson</button></div></section>
      : <div className="quiz-question-list"><section className="panel quiz-question" key={question.id}><div className="question-number">QUESTION {String(questionIndex + 1).padStart(2, '0')} <span>{questionIndex + 1} / {questions.length}</span></div><h2>{question.prompt}</h2><div className="answer-list" role="group" aria-label={`Answers for question ${questionIndex + 1}`}>{question.choices.map((choice, choiceIndex) => { const selected = chosen === choiceIndex; const correct = question.answer === choiceIndex; const stateClass = answered && correct ? ' answer-correct' : answered && selected ? ' answer-incorrect' : ''; return <button key={choice} type="button" aria-pressed={selected} className={`answer-option${selected ? ' selected' : ''}${stateClass}`} onClick={() => !answered && setAnswers((current) => ({ ...current, [question.id]: choiceIndex }))} disabled={answered}><span className="answer-letter">{String.fromCharCode(65 + choiceIndex)}</span><span>{choice}</span>{answered && correct && <Icon name="check" size={17} />}</button> })}</div>{answered && <div className={`answer-feedback ${chosen === question.answer ? 'feedback-correct' : 'feedback-incorrect'}`} aria-live="polite"><strong>{chosen === question.answer ? 'Correct' : 'Not quite'}</strong><p>{question.explanation}</p></div>}</section><div className="quiz-submit-row"><span>{questionIndex + 1} of {questions.length} questions</span><button className="primary-button" onClick={advance} disabled={!answered}>{questionIndex === questions.length - 1 ? 'Finish quiz' : 'Next question'} <Icon name="arrow" size={17} /></button></div></div>}
    {savedResult && !finished && <p className="prior-result">Previous result: {savedResult.score} of {savedResult.total}. Replaying updates the result but does not award XP again.</p>}
  </div>
}

export default App
