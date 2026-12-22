import { rollup } from '../lib/performance.js'
import { Bar, Empty, Icon, PageHeader, Percent, StatusPill, formatDate, useLearning } from './shared.jsx'

export default function MyUniversity({ subjectId }) {
  const { subjects, topics, analysis, learning, navigate, profileLabel } = useLearning()
  const uniTopics = topics.filter(({ source }) => source === 'university')
  if (!subjects.length) return <div className="page-content k-page"><PageHeader eyebrow="MY UNIVERSITY" title="Your semester syllabus" /><Empty title="No syllabus is configured for your programme and semester yet.">KliQ only shows subjects that your institution configured. You can still learn from your own material in Learning Studio.</Empty></div>
  const subject = subjects.find(({ id }) => id === subjectId)
  if (!subject) {
    return <div className="page-content k-page">
      <PageHeader eyebrow={`MY UNIVERSITY · ${profileLabel}`} title="Your semester syllabus" description="Study every subject unit by unit. Each topic opens in a workspace with all AI learning modes, and your linked documents add depth." />
      <div className="k-subject-grid">{subjects.map((item, index) => {
        const keys = uniTopics.filter(({ subjectId: id }) => id === item.id).map(({ key }) => key)
        const summary = rollup(analysis, keys)
        const studied = keys.filter((key) => learning.topicState[key]?.studiedAt).length
        return <button type="button" className="k-subject-card" key={item.id} onClick={() => navigate('university', item.id)}>
          <span className="k-subject-index">{String(index + 1).padStart(2, '0')}</span>
          <strong>{item.courseTitle || item.title}</strong>
          <small>{item.courseCode} · {item.units.length} units · {keys.length} topics</small>
          <span className="k-subject-progress"><span>Studied {studied}/{keys.length}</span><Bar value={keys.length ? studied / keys.length : 0} tone="sage" /></span>
          <span className="k-subject-progress"><span>Tested accuracy <Percent value={summary.accuracy} /></span><StatusPill status={summary.status} /></span>
        </button>
      })}</div>
    </div>
  }
  const subjectKeys = uniTopics.filter(({ subjectId: id }) => id === subject.id).map(({ key }) => key)
  const subjectSummary = rollup(analysis, subjectKeys)
  return <div className="page-content k-page">
    <button type="button" className="back-button" onClick={() => navigate('university')}><Icon name="back" size={16} /> All subjects</button>
    <PageHeader eyebrow={`${subject.courseCode} · MY UNIVERSITY`} title={subject.courseTitle || subject.title} description={`${subject.units.length} units · ${subjectKeys.length} topics · tested accuracy ${subjectSummary.accuracy === null ? 'not available yet' : `${Math.round(subjectSummary.accuracy * 100)}%`}`} actions={<button type="button" className="primary-button" onClick={() => navigate('practice', 'subject', subject.id)}>Subject test</button>} />
    <div className="k-unit-list">{subject.units.map((unit, unitIndex) => {
      const unitTopics = uniTopics.filter(({ unitId }) => unitId === unit.id)
      const summary = rollup(analysis, unitTopics.map(({ key }) => key))
      return <section className="k-unit" key={unit.id}>
        <header><div><p className="eyebrow">UNIT {unitIndex + 1}</p><h2>{unit.title}</h2></div><div className="k-unit-meta"><StatusPill status={summary.status} /><span><Percent value={summary.accuracy} /> · {summary.assessedTopics}/{summary.totalTopics} topics tested</span><button type="button" className="secondary-button" onClick={() => navigate('practice', 'unit', unit.id)}>Unit test</button></div></header>
        <ul className="k-topic-rows">{unitTopics.map((topic, index) => {
          const stats = analysis.topics[topic.key]
          const state = learning.topicState[topic.key] || {}
          const linked = learning.links.filter(({ uniKey }) => uniKey === topic.key).length
          return <li key={topic.key}><button type="button" onClick={() => navigate('topic', topic.key)}>
            <span className="k-topic-num">{unitIndex + 1}.{index + 1}</span>
            <span className="k-topic-title">{topic.title}<small>{state.studiedAt ? `Studied ${formatDate(state.studiedAt)}` : state.openedAt ? 'Opened' : 'Not started'}{linked ? ` · ${linked} linked document section${linked === 1 ? '' : 's'}` : ''}</small></span>
            <StatusPill status={stats?.status || 'untested'} />
            <Icon name="arrow" size={15} />
          </button></li>
        })}</ul>
      </section>
    })}</div>
  </div>
}
