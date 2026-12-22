import test from 'node:test'
import assert from 'node:assert/strict'
import { buildOutlineFromHeadings, finalizeOutline, pageGroupOutline } from './lib/outline.js'

test('headings become chapters with topic page ranges', () => {
  const chapters = finalizeOutline(buildOutlineFromHeadings([
    { text: 'Chapter 1 Introduction', page: 3, level: 1 },
    { text: '1.1 What is ML', page: 3, level: 2 },
    { text: '1.2 Types of ML', page: 5, level: 2 },
    { text: 'Chapter 2 Regression', page: 8, level: 1 },
    { text: '2.1 Linear Regression', page: 9, level: 2 },
  ], 12))
  assert.equal(chapters[0].title, 'Front matter')
  assert.deepEqual(chapters[1].topics.map(({ title, pageStart, pageEnd }) => [title, pageStart, pageEnd]), [['1.1 What is ML', 3, 4], ['1.2 Types of ML', 5, 7]])
  assert.equal(chapters[2].pageEnd, 12)
  assert.equal(chapters[2].topics[0].title, 'Chapter 2 Regression — overview')
  assert.equal(chapters[1].topics[0].id, 'c2t1')
})

test('documents without headings are grouped by pages', () => {
  const pages = Array.from({ length: 9 }, (_, index) => ({ pageNumber: index + 1, text: index === 0 ? 'Operating Systems Notes\nbody' : 'text' }))
  const chapters = finalizeOutline(pageGroupOutline(pages, 20, 4), 'x')
  assert.equal(chapters.length, 1)
  assert.equal(chapters[0].topics.length, 3)
  assert.equal(chapters[0].topics[0].title, 'Operating Systems Notes')
  assert.equal(chapters[0].topics[0].id, 'xc1t1')
})
