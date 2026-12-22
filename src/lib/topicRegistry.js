// One topic model for both learning sources. University topics come from the
// configured syllabus; document topics come from a student's uploaded PDFs.
// Keys stay source-specific so the two are never mixed up:
//   u~<unitId>~<topicIndex>     university syllabus topic
//   d~<documentId>~<topicId>    topic extracted from an uploaded document
import { idbGet } from './idb.js'

export const CONTEXT_LIMIT = 24000

export function universityTopics(subjects) {
  return subjects.flatMap((subject) => subject.units.flatMap((unit, unitIndex) => unit.topics.map((title, index) => ({
    key: `u~${unit.id}~${index}`,
    source: 'university',
    title,
    subjectId: subject.id,
    subjectTitle: subject.courseTitle || subject.title,
    courseCode: subject.courseCode,
    unitId: unit.id,
    unitNumber: unitIndex + 1,
    unitTitle: unit.title,
    groupLabel: `${subject.courseTitle || subject.title} · Unit ${unitIndex + 1}`,
  }))))
}

export function documentTopics(documents) {
  return documents.flatMap((doc) => doc.outline.chapters.flatMap((chapter, chapterIndex) => chapter.topics.map((topic) => ({
    key: `d~${doc.id}~${topic.id}`,
    source: 'document',
    title: topic.title,
    docId: doc.id,
    docTitle: doc.title || doc.filename,
    chapterId: chapter.id,
    chapterNumber: chapterIndex + 1,
    chapterTitle: chapter.title,
    pageStart: topic.pageStart,
    pageEnd: topic.pageEnd,
    prerequisites: topic.prerequisites || [],
    groupLabel: `${doc.title || doc.filename} · ${chapter.title}`,
  }))))
}

export function allTopics(subjects, documents) {
  return [...universityTopics(subjects), ...documentTopics(documents)]
}

export const findTopic = (topics, key) => topics.find((topic) => topic.key === key) || null
export const pageLabel = ({ pageStart, pageEnd }) => (pageStart === pageEnd ? `p. ${pageStart}` : `pp. ${pageStart}–${pageEnd}`)

export function pagesText(pages, start, end, limit = CONTEXT_LIMIT) {
  let remaining = limit
  const parts = []
  for (const page of pages) {
    if (page.pageNumber < start || page.pageNumber > end || !page.text.trim()) continue
    const excerpt = page.text.trim().slice(0, remaining)
    parts.push(`[Page ${page.pageNumber}]\n${excerpt}`)
    remaining -= excerpt.length
    if (remaining <= 0) break
  }
  return parts.join('\n\n')
}

export async function loadPages(docId) {
  return (await idbGet(`pages:${docId}`)) || []
}

// Builds the text the AI receives for a topic, with its source made explicit.
export async function buildTopicContext(topic, { links = [], topics = [] } = {}, limit = CONTEXT_LIMIT) {
  if (topic.source === 'document') {
    const pages = await loadPages(topic.docId)
    const text = pagesText(pages, topic.pageStart, topic.pageEnd, limit)
    return { sourceType: 'document', context: `Document: ${topic.docTitle}\nChapter: ${topic.chapterTitle}\nTopic: ${topic.title} (${pageLabel(topic)})\n\n${text}`, hasMaterial: Boolean(text.trim()) }
  }
  const header = `University syllabus\nSubject: ${topic.subjectTitle} (${topic.courseCode})\nUnit ${topic.unitNumber}: ${topic.unitTitle}\nTopic: ${topic.title}`
  const linked = links.filter(({ uniKey }) => uniKey === topic.key).map(({ docKey }) => findTopic(topics, docKey)).filter(Boolean)
  let remaining = limit - header.length - 200
  const parts = []
  for (const docTopic of linked) {
    if (remaining <= 500) break
    const pages = await loadPages(docTopic.docId)
    const text = pagesText(pages, docTopic.pageStart, docTopic.pageEnd, Math.floor(remaining / Math.max(1, linked.length - parts.length)))
    if (!text) continue
    parts.push(`Linked study material from the student's document "${docTopic.docTitle}" — ${docTopic.title}:\n${text}`)
    remaining -= text.length
  }
  return { sourceType: 'syllabus', context: parts.length ? `${header}\n\n${parts.join('\n\n')}` : header, hasMaterial: parts.length > 0, linkedCount: parts.length }
}
