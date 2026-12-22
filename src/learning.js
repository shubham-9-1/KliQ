const sampleReplies = {
  'cell-membrane': [
    { terms: ['selective', 'permeable', 'membrane', 'cross'], reply: 'A selectively permeable membrane controls which substances can cross. Some pass through easily, while others need a membrane protein or energy.' },
    { terms: ['phospholipid', 'head', 'tail', 'bilayer'], reply: 'Phospholipids form a double layer. Their water-loving heads face the watery environments, and their water-repelling tails point inward.' },
    { terms: ['diffusion', 'concentration', 'osmosis'], reply: 'Diffusion is the net movement of particles from higher to lower concentration. Osmosis is the movement of water across a selectively permeable membrane.' },
  ],
  organelles: [
    { terms: ['nucleus', 'dna'], reply: 'The nucleus contains most of a eukaryotic cell’s DNA and helps regulate cell activities.' },
    { terms: ['ribosome', 'protein'], reply: 'Ribosomes build proteins by joining amino acids according to cellular instructions.' },
    { terms: ['mitochondria', 'mitochondrion', 'energy', 'respiration'], reply: 'Mitochondria are sites of cellular respiration, a process that transfers energy into a usable form for cell activities.' },
  ],
}

export function getTutorResponse(topicId, question) {
  const normalizedQuestion = typeof question === 'string' ? question.toLowerCase() : ''
  const match = (sampleReplies[topicId] || []).find(({ terms }) => terms.some((term) => normalizedQuestion.includes(term)))
  return match?.reply ?? 'I’m a local KliQ Tutor demo, so I can only answer a few sample questions about this topic. Try asking about the key terms, structures, or processes in the current lesson.'
}

export function getRecommendations(allTopics, quizResults, completedLessonIds) {
  const revision = Object.entries(quizResults || {}).flatMap(([quizId, result]) => {
    const topic = allTopics.find(({ id }) => `${id}-quiz` === quizId)
    if (!topic || !Number.isFinite(result?.score) || !Number.isFinite(result?.total) || result.total <= 0) return []
    const ratio = result.score / result.total
    if (ratio >= 0.8) return []
    return [{ topic, score: result.score, total: result.total, type: ratio <= 0.5 ? 'review' : 'practice' }]
  }).sort((a, b) => a.score / a.total - b.score / b.total)
  const nextLesson = allTopics.find(({ id }) => !completedLessonIds.includes(id)) || null
  return { revision, nextLesson }
}
