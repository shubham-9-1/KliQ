// Pure helpers that turn detected headings into a chapter → topic hierarchy
// with page ranges. Kept free of pdf.js so they can be unit tested in Node.

const clean = (value, max = 160) => String(value || '').replace(/\s+/g, ' ').trim().slice(0, max)

export function buildOutlineFromHeadings(headings, pageCount) {
  const sorted = [...headings].filter(({ page }) => Number.isInteger(page) && page >= 1 && page <= pageCount).sort((a, b) => a.page - b.page)
  if (!sorted.length) return []
  const hasTop = sorted.some(({ level }) => level === 1)
  const tops = hasTop ? sorted.filter(({ level }) => level === 1) : [{ text: 'Contents', page: sorted[0].page, level: 1, synthetic: true }]
  const chapters = []
  if (tops[0].page > 1) chapters.push({ title: 'Front matter', pageStart: 1, pageEnd: tops[0].page - 1, topics: [] })
  tops.forEach((top, index) => {
    const next = tops[index + 1]
    const pageStart = top.page
    const pageEnd = next ? Math.max(pageStart, next.page - (next.page > pageStart ? 1 : 0)) : pageCount
    const children = sorted.filter((heading) => heading.level === 2 && heading.page >= pageStart && heading.page <= pageEnd && (!next || heading.page < next.page || (heading.page === next.page && next.page === pageStart)))
    const topics = children.map((child, childIndex) => {
      const following = children[childIndex + 1]
      return { title: clean(child.text), pageStart: child.page, pageEnd: following ? Math.max(child.page, following.page - (following.page > child.page ? 1 : 0)) : pageEnd, prerequisites: [] }
    })
    if (topics.length && topics[0].pageStart > pageStart) topics.unshift({ title: `${clean(top.text, 120)} — overview`, pageStart, pageEnd: topics[0].pageStart - 1, prerequisites: [] })
    chapters.push({ title: clean(top.text), pageStart, pageEnd, topics })
  })
  return chapters
}

function firstLine(text, fallback) {
  const line = String(text || '').split(/\r?\n/).map((item) => item.trim()).find((item) => item.length > 3 && item.length < 90 && /[A-Za-z]/.test(item))
  return line || fallback
}

export function pageGroupOutline(pages, chapterSize = 20, topicSize = 4) {
  const readable = pages.filter(({ text }) => text.trim())
  if (!readable.length) return []
  const last = pages.length
  const chapters = []
  for (let start = 1; start <= last; start += chapterSize) {
    const end = Math.min(last, start + chapterSize - 1)
    const topics = []
    for (let topicStart = start; topicStart <= end; topicStart += topicSize) {
      const topicEnd = Math.min(end, topicStart + topicSize - 1)
      const page = pages.find(({ pageNumber }) => pageNumber === topicStart)
      topics.push({ title: firstLine(page?.text, `Pages ${topicStart}–${topicEnd}`), pageStart: topicStart, pageEnd: topicEnd, prerequisites: [] })
    }
    chapters.push({ title: `Pages ${start}–${end}`, pageStart: start, pageEnd: end, topics })
  }
  return chapters
}

export function finalizeOutline(chapters, idPrefix = '') {
  return chapters.map((chapter, chapterIndex) => {
    const topics = chapter.topics?.length ? chapter.topics : [{ title: chapter.title, pageStart: chapter.pageStart, pageEnd: chapter.pageEnd, prerequisites: [] }]
    return {
      id: `${idPrefix}c${chapterIndex + 1}`,
      title: clean(chapter.title) || `Chapter ${chapterIndex + 1}`,
      pageStart: chapter.pageStart,
      pageEnd: chapter.pageEnd,
      topics: topics.map((topic, topicIndex) => ({ id: `${idPrefix}c${chapterIndex + 1}t${topicIndex + 1}`, title: clean(topic.title) || `Section ${topicIndex + 1}`, pageStart: topic.pageStart, pageEnd: Math.max(topic.pageStart, topic.pageEnd), prerequisites: topic.prerequisites || [] })),
    }
  })
}
