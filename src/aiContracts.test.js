import test from 'node:test'
import assert from 'node:assert/strict'
import { hashText, validateGame, validateOutline, validateQuestionSet, validateGrade, validateLinks } from './shared/aiContracts.js'

const mcq = (overrides = {}) => ({ topicKey: 'u~a~0', type: 'mcq', concept: 'Round Robin', difficulty: 'medium', prompt: 'What does the time quantum control?', choices: ['Slice length', 'Disk size', 'Page size', 'Bus width'], answer: 0, explanation: 'The quantum is the CPU time slice.', ...overrides })

test('question sets drop invalid, duplicate and over-quota questions', () => {
  const raw = { questions: [mcq(), mcq(), mcq({ prompt: 'Second valid question about RR?', answer: 9 }), mcq({ prompt: 'Duplicate choices question here?', choices: ['A', 'A', 'B', 'C'] }), mcq({ prompt: 'Unknown topic question text?', topicKey: 'x' }), mcq({ prompt: 'Another valid one for quota?' }), mcq({ prompt: 'Over quota question number three?' })] }
  const { questions, perTopic } = validateQuestionSet(raw, [{ key: 'u~a~0', count: 2 }])
  assert.equal(questions.length, 2)
  assert.equal(perTopic['u~a~0'], 2)
  assert.ok(questions.every(({ hash }) => typeof hash === 'string'))
})

test('short answers need a model answer', () => {
  const { questions } = validateQuestionSet({ questions: [{ topicKey: 't', type: 'short', concept: 'c', prompt: 'Explain thrashing briefly.', explanation: 'e' }, { topicKey: 't', type: 'short', concept: 'c', prompt: 'Explain paging briefly.', explanation: 'e', modelAnswer: 'Fixed-size pages' }] }, [{ key: 't', count: 5 }])
  assert.deepEqual(questions.map(({ prompt }) => prompt), ['Explain paging briefly.'])
})

test('hashText ignores case and punctuation', () => {
  assert.equal(hashText('What is RAM?'), hashText('what is ram'))
  assert.notEqual(hashText('What is RAM?'), hashText('What is ROM?'))
})

test('games are validated per type and reject weak content', () => {
  assert.equal(validateGame('match', { pairs: [{ term: 'A', definition: 'a' }] }), null)
  assert.equal(validateGame('match', { pairs: ['A', 'B', 'C', 'D'].map((term) => ({ term, definition: `${term} meaning` })) }).pairs.length, 4)
  assert.equal(validateGame('debug', { items: Array.from({ length: 6 }, (_, index) => ({ statement: `s${index}`, isCorrect: true })) }), null, 'needs some wrong statements')
  assert.equal(validateGame('order', { sequences: [{ title: 'SDLC', steps: ['Req', 'Design', 'Req'] }] }), null, 'duplicate steps rejected')
  assert.ok(validateGame('order', { sequences: [{ title: 'SDLC', steps: ['Requirements', 'Design', 'Implementation', 'Testing'] }] }))
  assert.equal(validateGame('nope', {}), null)
})

test('outline keeps page ranges inside the document and chapter', () => {
  const chapters = validateOutline({ chapters: [{ title: 'Intro', pageStart: 1, pageEnd: 5, topics: [{ title: 'What is ML', pageStart: 1, pageEnd: 2 }, { title: 'Outside', pageStart: 4, pageEnd: 9 }] }, { title: 'Bad', pageStart: 8, pageEnd: 40 }] }, 10)
  assert.equal(chapters.length, 1)
  assert.deepEqual(chapters[0].topics.map(({ title }) => title), ['What is ML'])
})

test('grades and links are validated', () => {
  assert.equal(validateGrade({ score: 0.7, feedback: 'x' }), null)
  assert.equal(validateGrade({ score: 0.5, feedback: 'Partly right' }).score, 0.5)
  const { links, beyondSyllabus } = validateLinks({ links: [{ docKey: 'd1', uniKey: 'u1', confidence: 'high' }, { docKey: 'zz', uniKey: 'u1' }], beyondSyllabus: ['d1', 'd2', 'bad'] }, ['d1', 'd2'], ['u1'])
  assert.equal(links.length, 1)
  assert.deepEqual(beyondSyllabus, ['d2'])
})

test('question sets only keep allowed question types', () => {
  const raw = { questions: [{ topicKey: 't', type: 'short', concept: 'c', prompt: 'Explain paging briefly.', explanation: 'e', modelAnswer: 'Pages' }, mcq({ topicKey: 't' })] }
  const { questions } = validateQuestionSet(raw, [{ key: 't', count: 5 }], ['mcq'])
  assert.deepEqual(questions.map(({ type }) => type), ['mcq'])
})
