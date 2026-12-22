import test from 'node:test'
import assert from 'node:assert/strict'
import { academicConfiguration, academicSubjects, getAssignedSubjects, loadDemoProfile, normalizeDemoProfile, removeDemoProfile, saveDemoProfile, validateAcademicProfile, validateDemoEmail } from './academic.js'
import { academicGameQuestions } from './academicGame.js'

const validProfile = {
  fullName: 'A Student', email: `a.student@${academicConfiguration.emailDomain}`, mobileNumber: '+91 9876543210', studentNumber: 'MCA-101',
  departmentId: 'department-computing-demo', programmeId: 'programme-mca', branchId: '', academicYearId: 'mca-year-1', semesterId: 'mca-semester-1',
}

test('MCA semester one catalogue contains the requested subjects and five sourced units each', () => {
  assert.deepEqual(academicSubjects.map(({ title }) => title), [
    'AI Fundamental', 'Operating System', 'Communications Skill', 'Frontend Web Developments',
    'ANALYTICAL REASONING & QUANTITATIVE TECHNIQUES', 'SOFTWARE ENGINEERING',
    'MATHEMATICAL FOUNDATION FOR COMPUTER APPLICATIONS',
    'OBJECT ORIENTED PROGRAMMING CONCEPTS USING JAVA LAB', 'OBJECT ORIENTED PROGRAMMING CONCEPTS USING JAVA',
  ])
  assert.ok(academicSubjects.every(({ units, branchId }) => units.length === 5 && branchId === null))
  assert.ok(academicSubjects.every(({ units }) => units.every(({ title, topics }) => title.length > 0 && topics.length > 0)))
  assert.equal(academicSubjects.find(({ courseCode }) => courseCode === '26CA202PCP').units[0].title, 'Java Basics and Program Logic (Sessions 1–3)')
  assert.equal(new Set(academicSubjects.map(({ id }) => id)).size, academicSubjects.length)
})

test('syllabus game has one valid question for each semester-one subject unit', () => {
  assert.equal(academicGameQuestions.length, 45)
  for (const subject of academicSubjects) {
    for (let index = 0; index < subject.units.length; index += 1) {
      const question = academicGameQuestions.find(({ subjectId, unit }) => subjectId === subject.id && unit === index + 1)
      assert.ok(question, `${subject.title}, unit ${index + 1} has a game question`)
      assert.ok(question.prompt.length > 0 && question.explanation.length > 0)
      assert.ok(question.choices.length >= 2 && question.answer >= 0 && question.answer < question.choices.length)
    }
  }
})

test('configuration offers four MCA semesters and branch options for BTech', () => {
  const mca = academicConfiguration.programmes.find(({ code }) => code === 'MCA')
  const btech = academicConfiguration.programmes.find(({ code }) => code === 'BTech')
  assert.equal(mca.semesters.length, 4)
  assert.equal(btech.semesters.length, 8)
  assert.ok(btech.requiresBranch)
  assert.ok(academicConfiguration.branches.some(({ programmeId }) => programmeId === btech.id))
})

test('demo email requires valid syntax and the configured example domain', () => {
  assert.equal(validateDemoEmail(`STUDENT@${academicConfiguration.emailDomain}`).valid, true)
  assert.equal(validateDemoEmail('student@university.edu').valid, false)
  assert.equal(validateDemoEmail('broken-address').valid, false)
})

test('profile validation enforces academic placement and branch requirements', () => {
  assert.equal(validateAcademicProfile(validProfile).valid, true)
  assert.equal(validateAcademicProfile({ ...validProfile, programmeId: 'programme-btech' }).valid, false)
  assert.equal(validateAcademicProfile({ ...validProfile, mobileNumber: '123' }).valid, false)
})

test('assigned subjects come only from configured programme and semester data', () => {
  assert.deepEqual(getAssignedSubjects(validProfile).map(({ id }) => id), academicSubjects.map(({ id }) => id))
  assert.deepEqual(getAssignedSubjects({ ...validProfile, semesterId: 'mca-semester-2' }), [])
  assert.deepEqual(getAssignedSubjects({ ...validProfile, programmeId: 'programme-btech', departmentId: 'department-engineering-demo', branchId: 'branch-cse', academicYearId: 'btech-year-1', semesterId: 'btech-semester-1' }), [])
})

test('saved profile is normalized as unverified local demo data and malformed values are ignored', () => {
  const entries = new Map()
  const storage = { getItem: (key) => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value) }
  assert.equal(saveDemoProfile(validProfile, storage), true)
  const saved = loadDemoProfile(storage)
  assert.equal(saved.profileType, 'demo')
  assert.deepEqual(saved.verification, { email: false, mobileNumber: false, studentNumber: false, academicRecord: false })
  assert.equal(normalizeDemoProfile({ ...validProfile, studentNumber: '' }), null)
  entries.set('kliq-demo-student-profile-v1', '{bad json')
  assert.equal(loadDemoProfile(storage), null)
})

test('logging out removes the local demo profile', () => {
  const entries = new Map()
  const storage = { getItem: (key) => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value), removeItem: (key) => entries.delete(key) }
  saveDemoProfile(validProfile, storage)
  assert.equal(removeDemoProfile(storage), true)
  assert.equal(loadDemoProfile(storage), null)
})
