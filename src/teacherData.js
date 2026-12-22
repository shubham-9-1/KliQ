import { course as sampleCourse } from './course.js'

export const COURSE_STORAGE_KEY = 'kliq-teacher-course-v1'
export const MATERIALS_STORAGE_KEY = 'kliq-teacher-materials-v1'
const supportedTypes = new Map([['pdf', 'PDF'], ['ppt', 'PPT'], ['pptx', 'PPTX']])

const isText = (value) => typeof value === 'string' && value.trim().length > 0

export function flattenCourse(courseData, publishedOnly = false) {
  return (courseData?.subjects || []).flatMap((subject) => (subject.units || []).flatMap((unit) => (unit.topics || [])
    .filter((topic) => !publishedOnly || topic.published !== false)
    .map((topic) => ({ ...topic, subjectId: subject.id, subjectTitle: subject.title, unitId: unit.id, unitTitle: unit.title }))))
}

export function validateContentFields(type, fields) {
  const required = type === 'subject' ? ['title'] : type === 'unit' ? ['title', 'subjectId'] : ['title', 'lesson', 'unitId', 'body']
  const missing = required.filter((key) => !isText(fields?.[key]))
  return { valid: missing.length === 0, missing }
}

function uniqueId(type) {
  return `${type}-${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`}`
}

function makeTopic(fields, id = uniqueId('teacher-topic')) {
  return {
    id, title: fields.title.trim(), lesson: fields.lesson.trim(), duration: '5 min', published: fields.published !== false,
    objectives: isText(fields.objectives) ? fields.objectives.split('\n').map((value) => value.trim()).filter(Boolean) : [],
    sections: [{ heading: 'Lesson notes', body: fields.body.trim() }],
    takeaways: isText(fields.takeaways) ? fields.takeaways.split('\n').map((value) => value.trim()).filter(Boolean) : [],
    questions: [],
  }
}

export function normalizeTeacherCourse(value) {
  if (!value || typeof value !== 'object' || !isText(value.id) || !isText(value.code) || !isText(value.title) || !Array.isArray(value.subjects)) return sampleCourse
  const subjects = value.subjects.filter((item) => item && isText(item.id) && isText(item.title) && Array.isArray(item.units)).map((subject) => ({
    ...subject,
    units: subject.units.filter((unit) => unit && isText(unit.id) && isText(unit.title) && Array.isArray(unit.topics)).map((unit) => ({
      ...unit,
      topics: unit.topics.filter((topic) => topic && isText(topic.id) && isText(topic.title) && isText(topic.lesson) && Array.isArray(topic.sections)).map((topic) => ({
        ...topic,
        published: topic.published !== false,
        duration: isText(topic.duration) ? topic.duration : '5 min',
        objectives: Array.isArray(topic.objectives) ? topic.objectives.filter(isText) : [],
        sections: topic.sections.filter((section) => section && isText(section.heading) && isText(section.body)),
        takeaways: Array.isArray(topic.takeaways) ? topic.takeaways.filter(isText) : [],
        questions: Array.isArray(topic.questions) ? topic.questions.filter((question) => question && isText(question.id) && isText(question.prompt) && Array.isArray(question.choices) && question.choices.length > 1 && Number.isInteger(question.answer) && question.answer >= 0 && question.answer < question.choices.length && isText(question.explanation)) : [],
      })),
    })),
  }))
  if (!subjects.length) return sampleCourse
  const ids = [value.id, ...subjects.flatMap((subject) => [subject.id, ...subject.units.flatMap((unit) => [unit.id, ...unit.topics.map(({ id }) => id)])])]
  if (new Set(ids).size !== ids.length) return sampleCourse
  return { ...value, term: isText(value.term) ? value.term : '', subjects }
}

export function loadTeacherCourse(storage) {
  try { const target = storage ?? globalThis.localStorage; return normalizeTeacherCourse(JSON.parse(target?.getItem(COURSE_STORAGE_KEY) ?? 'null')) } catch { return sampleCourse }
}

export function saveTeacherCourse(courseData, storage) {
  try { const target = storage ?? globalThis.localStorage; target?.setItem(COURSE_STORAGE_KEY, JSON.stringify(normalizeTeacherCourse(courseData))); return true } catch { return false }
}

export function addContent(courseData, type, fields) {
  const validationType = type === 'lesson' ? 'topic' : type
  if (!['subject', 'unit', 'topic'].includes(validationType) || !validateContentFields(validationType, fields).valid) return { course: courseData, error: 'Complete all required fields before saving.' }
  const next = structuredClone(courseData)
  if (type === 'subject') next.subjects.push({ id: uniqueId('subject'), title: fields.title.trim(), units: [] })
  else if (type === 'unit') {
    const subject = next.subjects.find(({ id }) => id === fields.subjectId)
    if (!subject) return { course: courseData, error: 'Choose an existing subject.' }
    subject.units.push({ id: uniqueId('unit'), title: fields.title.trim(), topics: [] })
  } else {
    const unit = next.subjects.flatMap(({ units }) => units).find(({ id }) => id === fields.unitId)
    if (!unit) return { course: courseData, error: 'Choose an existing unit.' }
    unit.topics.push(makeTopic(fields))
  }
  return { course: normalizeTeacherCourse(next), error: '' }
}

export function updateContent(courseData, type, id, fields) {
  const next = structuredClone(courseData)
  const group = type === 'subject' ? next.subjects : type === 'unit' ? next.subjects.flatMap(({ units }) => units) : next.subjects.flatMap(({ units }) => units).flatMap(({ topics }) => topics)
  const item = group.find((entry) => entry.id === id)
  if (!item || !isText(fields.title)) return { course: courseData, error: 'A title is required.' }
  if (type === 'topic' || type === 'lesson') {
    if (!isText(fields.lesson) || !isText(fields.body)) return { course: courseData, error: 'Lesson title and lesson notes are required.' }
    item.title = fields.title.trim()
    item.lesson = fields.lesson.trim()
    item.sections = [{ heading: 'Lesson notes', body: fields.body.trim() }, ...item.sections.slice(1)]
    item.objectives = isText(fields.objectives) ? fields.objectives.split('\n').map((value) => value.trim()).filter(Boolean) : []
    item.takeaways = isText(fields.takeaways) ? fields.takeaways.split('\n').map((value) => value.trim()).filter(Boolean) : []
    item.published = fields.published !== false
  } else item.title = fields.title.trim()
  return { course: normalizeTeacherCourse(next), error: '' }
}

export function deleteContent(courseData, type, id) {
  const next = structuredClone(courseData)
  if (type === 'subject') {
    if (next.subjects.length <= 1) return { course: courseData, error: 'Keep at least one subject in the demo course.' }
    const selected = next.subjects.find((subject) => subject.id === id)
    if (!selected) return { course: courseData, error: 'The selected subject was not found.' }
    const remainingTopicCount = next.subjects.filter((subject) => subject.id !== id).reduce((sum, subject) => sum + subject.units.reduce((unitSum, unit) => unitSum + unit.topics.length, 0), 0)
    if (!remainingTopicCount) return { course: courseData, error: 'Keep at least one lesson in the demo course.' }
    next.subjects = next.subjects.filter((subject) => subject.id !== id)
  } else if (type === 'unit') {
    const owner = next.subjects.find(({ units }) => units.some((unit) => unit.id === id))
    if (!owner || owner.units.length <= 1) return { course: courseData, error: 'Keep at least one unit in each subject.' }
    const remainingTopicCount = next.subjects.reduce((sum, subject) => sum + subject.units.filter((unit) => unit.id !== id).reduce((unitSum, unit) => unitSum + unit.topics.length, 0), 0)
    if (!remainingTopicCount) return { course: courseData, error: 'Keep at least one lesson in the demo course.' }
    owner.units = owner.units.filter((unit) => unit.id !== id)
  } else {
    const owner = next.subjects.flatMap(({ units }) => units).find(({ topics }) => topics.some((topic) => topic.id === id))
    if (!owner) return { course: courseData, error: 'The selected lesson was not found.' }
    if (owner.topics.length <= 1) return { course: courseData, error: 'Keep at least one topic in each unit.' }
    owner.topics = owner.topics.filter((topic) => topic.id !== id)
  }
  return { course: normalizeTeacherCourse(next), error: '' }
}

export function getMaterialType(fileName) {
  const extension = String(fileName || '').split('.').pop()?.toLowerCase()
  return supportedTypes.get(extension) || null
}

export function createMaterialMetadata(file, topicId) {
  const type = getMaterialType(file?.name)
  if (!type) return { material: null, error: 'Choose a PDF, PPT, or PPTX file.' }
  if (!isText(topicId)) return { material: null, error: 'Choose a topic for this material.' }
  return { material: { id: uniqueId('material'), name: file.name.trim(), type, topicId, size: Number.isFinite(file.size) ? file.size : 0, addedAt: new Date().toISOString() }, error: '' }
}

export function normalizeMaterials(value) {
  if (!Array.isArray(value)) return []
  return value.filter((item) => item && isText(item.id) && isText(item.name) && getMaterialType(item.name) && isText(item.topicId) && isText(item.addedAt))
    .map((item) => ({ id: item.id, name: item.name, type: getMaterialType(item.name), topicId: item.topicId, size: Number.isFinite(item.size) ? item.size : 0, addedAt: item.addedAt }))
}

export function loadMaterials(storage) {
  try { const target = storage ?? globalThis.localStorage; return normalizeMaterials(JSON.parse(target?.getItem(MATERIALS_STORAGE_KEY) ?? '[]')) } catch { return [] }
}

export function saveMaterials(materials, storage) {
  try { const target = storage ?? globalThis.localStorage; target?.setItem(MATERIALS_STORAGE_KEY, JSON.stringify(normalizeMaterials(materials))); return true } catch { return false }
}
