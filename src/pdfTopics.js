export function pageTopics(pages) {
  return pages.filter(({ text }) => text.trim()).map(({ pageNumber, text }) => {
    const firstLine = text.split(/\r?\n/).map((line) => line.trim()).find((line) => line.length > 2)
    const title = firstLine?.length < 100 ? firstLine : `Page ${pageNumber}`
    return { id: `page-${pageNumber}`, title: title || `Page ${pageNumber}`, pageStart: pageNumber, pageEnd: pageNumber, text }
  })
}

export function attachTopicText(topics, pages) {
  return topics.map((topic, index) => {
    const pageStart = Math.max(1, Math.min(pages.length, Number.isInteger(topic.pageStart) ? topic.pageStart : 1))
    const pageEnd = Math.max(pageStart, Math.min(pages.length, Number.isInteger(topic.pageEnd) ? topic.pageEnd : pageStart))
    const text = pages.filter(({ pageNumber }) => pageNumber >= pageStart && pageNumber <= pageEnd).map(({ text: pageText }) => pageText).join('\n\n')
    return {
      id: `topic-${index + 1}`,
      title: typeof topic.title === 'string' && topic.title.trim() ? topic.title.trim().slice(0, 160) : `Topic ${index + 1}`,
      pageStart,
      pageEnd,
      text,
    }
  }).filter(({ text }) => text.trim())
}
