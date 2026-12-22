import test from 'node:test'
import assert from 'node:assert/strict'
import { completeLesson, emptyProgress, getXp, loadProgress, saveProgress } from './progress.js'
import { course, topics } from './course.js'
import {
  addContent, createMaterialMetadata, deleteContent, flattenCourse, getMaterialType,
  loadMaterials, loadTeacherCourse, MATERIALS_STORAGE_KEY, normalizeTeacherCourse,
  saveMaterials, saveTeacherCourse, updateContent, COURSE_STORAGE_KEY, validateContentFields,
} from './teacherData.js'

function memoryStorage() {
  const values = new Map()
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), has: (key) => values.has(key) }
}

const newLessonFields = (unitId) => ({ title: 'Membrane review', lesson: 'Membrane practice', unitId, body: 'Compare diffusion with osmosis.', objectives: 'Compare two transport processes', takeaways: 'Both involve movement', published: true })

test('validates required course fields and adds stable subject, unit, and topic/lesson records', () => {
  assert.equal(validateContentFields('topic', {}).valid, false)
  let data = structuredClone(course)
  const subject = addContent(data, 'subject', { title: 'Genetics' })
  assert.equal(subject.error, '')
  data = subject.course
  const subjectId = data.subjects.at(-1).id
  const unit = addContent(data, 'unit', { title: 'Unit 04 · Inheritance', subjectId })
  assert.equal(unit.error, '')
  data = unit.course
  const unitId = data.subjects.at(-1).units[0].id
  const lesson = addContent(data, 'topic', newLessonFields(unitId))
  assert.equal(lesson.error, '')
  const added = flattenCourse(lesson.course).at(-1)
  assert.match(added.id, /^teacher-topic-/)
  assert.equal(added.lesson, 'Membrane practice')
  assert.equal(added.published, true)
})

test('edits preserve stable lesson IDs and publishing controls student visibility', () => {
  const data = structuredClone(course)
  const original = topics[0]
  const edits = { title: 'Edited membrane topic', lesson: 'Updated membrane lesson', body: 'Updated teaching notes', objectives: 'Explain the membrane', takeaways: 'Controls passage', published: false }
  const updated = updateContent(data, 'topic', original.id, edits)
  assert.equal(updated.error, '')
  assert.equal(flattenCourse(updated.course)[0].id, original.id)
  assert.equal(flattenCourse(updated.course)[0].title, edits.title)
  assert.equal(flattenCourse(updated.course, true).some(({ id }) => id === original.id), false)
  const published = updateContent(updated.course, 'topic', original.id, { ...edits, published: true })
  assert.equal(flattenCourse(published.course, true).some(({ id }) => id === original.id), true)
})

test('deletes demo content safely and protects the last subject, unit, or topic', () => {
  let data = structuredClone(course)
  const emptySubject = addContent(data, 'subject', { title: 'Empty subject' }).course
  assert.match(deleteContent(emptySubject, 'subject', course.subjects[0].id).error, /at least one lesson/)
  const unitId = data.subjects[0].units[0].id
  const added = addContent(data, 'topic', newLessonFields(unitId))
  data = added.course
  const addedId = flattenCourse(data).at(-1).id
  const removed = deleteContent(data, 'topic', addedId)
  assert.equal(removed.error, '')
  assert.equal(flattenCourse(removed.course).some(({ id }) => id === addedId), false)
  const removedFirst = deleteContent(removed.course, 'topic', topics[0].id)
  assert.equal(removedFirst.error, '')
  assert.match(deleteContent(removedFirst.course, 'topic', topics[1].id).error, /at least one topic/)
  assert.match(deleteContent(removedFirst.course, 'unit', unitId).error, /at least one unit/)
  assert.match(deleteContent(removedFirst.course, 'subject', course.subjects[0].id).error, /at least one subject/)
})

test('deleting a lesson keeps its earned student progress and XP as history', () => {
  const data = structuredClone(course)
  const unitId = data.subjects[0].units[0].id
  const added = addContent(data, 'topic', newLessonFields(unitId)).course
  const addedTopic = flattenCourse(added).at(-1)
  const progress = completeLesson(emptyProgress, addedTopic.id, flattenCourse(added))
  const removed = deleteContent(added, 'topic', addedTopic.id).course
  const storage = memoryStorage()
  saveProgress(progress, storage, flattenCourse(removed))
  assert.equal(getXp(loadProgress(storage, flattenCourse(removed))), 20)
})

test('stores validated course and material metadata and tolerates malformed storage', () => {
  const storage = memoryStorage()
  const data = normalizeTeacherCourse(structuredClone(course))
  const file = createMaterialMetadata({ name: 'cell-notes.PDF', size: 2048 }, topics[0].id)
  assert.deepEqual(getMaterialType('slides.pptx'), 'PPTX')
  assert.equal(getMaterialType('notes.docx'), null)
  assert.equal(file.material.type, 'PDF')
  assert.equal(createMaterialMetadata({ name: 'bad.docx' }, topics[0].id).error.length > 0, true)
  assert.equal(saveTeacherCourse(data, storage), true)
  assert.equal(saveMaterials([file.material], storage), true)
  assert.equal(loadTeacherCourse(storage).id, course.id)
  assert.equal(loadMaterials(storage)[0].name, 'cell-notes.PDF')
  storage.setItem(COURSE_STORAGE_KEY, '{bad json')
  storage.setItem(MATERIALS_STORAGE_KEY, '{bad json')
  assert.equal(loadTeacherCourse(storage).id, course.id)
  assert.deepEqual(loadMaterials(storage), [])
})

test('editing content preserves existing student completion and XP; student reset keeps teacher stores', () => {
  const storage = memoryStorage()
  const data = structuredClone(course)
  const activeTopics = flattenCourse(data)
  const earned = completeLesson(emptyProgress, topics[0].id, activeTopics)
  const changed = updateContent(data, 'topic', topics[0].id, { ...newLessonFields(data.subjects[0].units[0].id), title: 'Membrane renamed' }).course
  const changedTopics = flattenCourse(changed)
  assert.equal(getXp(earned), 20)
  assert.equal(getXp(loadProgress((saveProgress(earned, storage, changedTopics), storage), changedTopics)), 20)
  saveTeacherCourse(changed, storage)
  saveMaterials([], storage)
  saveProgress(emptyProgress, storage, changedTopics)
  assert.equal(loadTeacherCourse(storage).subjects[0].units[0].topics[0].title, 'Membrane renamed')
  assert.deepEqual(loadMaterials(storage), [])
  assert.equal(getXp(loadProgress(storage, changedTopics)), 0)
  assert.equal(storage.has(COURSE_STORAGE_KEY), true)
  assert.equal(storage.has(MATERIALS_STORAGE_KEY), true)
})
