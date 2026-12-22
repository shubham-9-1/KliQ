import test from 'node:test'
import assert from 'node:assert/strict'
import { attachTopicText, pageTopics } from './pdfTopics.js'

test('PDF fallback topics use the extracted document pages', () => {
  const pages = [
    { pageNumber: 1, text: 'Operating Systems\nProcess management notes' },
    { pageNumber: 2, text: 'Memory Management\nPaging and segmentation' },
  ]

  const topics = pageTopics(pages)
  assert.deepEqual(topics.map(({ title }) => title), ['Operating Systems', 'Memory Management'])
  assert.deepEqual(topics.map(({ text }) => text), pages.map(({ text }) => text))
})

test('organized PDF topics attach only their selected page ranges', () => {
  const pages = [
    { pageNumber: 1, text: 'Network basics' },
    { pageNumber: 2, text: 'Routing protocols' },
  ]

  const topics = attachTopicText([{ title: 'Routing', pageStart: 2, pageEnd: 2 }], pages)
  assert.equal(topics[0].title, 'Routing')
  assert.equal(topics[0].text, 'Routing protocols')
})
