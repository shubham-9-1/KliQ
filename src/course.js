export const course = {
  id: 'bio-204', code: 'BIO 204', title: 'Foundations of Biology', term: 'Semester 2 · 2025–26',
  subjects: [{ id: 'cell-biology', title: 'Cell biology', units: [{ id: 'unit-03', title: 'Unit 03 · Cell biology', topics: [
    { id: 'cell-membrane', title: 'The cell membrane', lesson: 'Structure & transport', duration: '8 min', objectives: ['Explain how the membrane separates a cell from its surroundings.', 'Describe the fluid mosaic model.', 'Distinguish diffusion, osmosis, and energy-dependent transport.'], sections: [
      { heading: 'A boundary with a purpose', body: 'The cell membrane separates the inside of a cell from its surroundings. It is flexible and selectively permeable: some substances can cross it more easily than others.' },
      { heading: 'The fluid mosaic model', body: 'The membrane is mainly a double layer of phospholipids. Their water-loving heads face the watery environments inside and outside the cell, while their water-repelling tails face inward. Proteins sit within or on this layer and help with transport and communication.' },
      { heading: 'Moving materials', body: 'Small molecules may cross by diffusion, moving from a region of higher concentration to lower concentration. Water can move by osmosis. Some substances need membrane proteins or energy to cross.' },
    ], takeaways: ['The membrane is selectively permeable.', 'Phospholipids form a bilayer with heads toward water and tails inward.', 'Diffusion moves particles down a concentration gradient.'], questions: [
      { id: 'mem-q1', prompt: 'What does selectively permeable mean?', choices: ['The membrane allows every substance through equally', 'The membrane controls which substances can cross', 'The membrane is made only of proteins', 'The membrane cannot change shape'], answer: 1, explanation: 'A selectively permeable membrane allows some substances to pass while limiting others.' },
      { id: 'mem-q2', prompt: 'Which part of a phospholipid faces the watery surroundings?', choices: ['Its water-repelling tails', 'Its water-loving head', 'The membrane protein', 'The cell nucleus'], answer: 1, explanation: 'The hydrophilic, water-loving heads face the watery environments on both sides of the membrane.' },
      { id: 'mem-q3', prompt: 'In diffusion, particles tend to move from…', choices: ['Lower to higher concentration', 'Higher to lower concentration', 'Inside to outside only', 'One cell to another only'], answer: 1, explanation: 'Net diffusion moves particles down their concentration gradient, from higher concentration to lower concentration.' },
    ] },
    { id: 'organelles', title: 'Inside the cell', lesson: 'Organelles & their roles', duration: '7 min', objectives: ['Identify the roles of the nucleus and ribosomes.', 'Describe how mitochondria support cell activity.', 'Explain how cell structures work together.'], sections: [
      { heading: 'Specialized cell structures', body: 'Eukaryotic cells contain structures called organelles. Each organelle has a role that helps the cell carry out its activities.' },
      { heading: 'The nucleus and ribosomes', body: 'The nucleus contains most of a cell’s DNA and helps regulate cell activities. Ribosomes build proteins by joining amino acids according to instructions.' },
      { heading: 'Energy and transport', body: 'Mitochondria are sites of cellular respiration, which transfers energy into a usable form. The endoplasmic reticulum and Golgi apparatus help make, process, and transport materials.' },
    ], takeaways: ['The nucleus stores most of the cell’s DNA.', 'Ribosomes build proteins.', 'Mitochondria are a site of cellular respiration.'], questions: [
      { id: 'org-q1', prompt: 'Which organelle contains most of a eukaryotic cell’s DNA?', choices: ['Ribosome', 'Nucleus', 'Golgi apparatus', 'Cell membrane'], answer: 1, explanation: 'The nucleus contains most of a eukaryotic cell’s DNA and helps regulate its activities.' },
      { id: 'org-q2', prompt: 'What is a key role of ribosomes?', choices: ['Build proteins', 'Store water', 'Control what enters the cell', 'Capture sunlight in all cells'], answer: 0, explanation: 'Ribosomes assemble amino acids into proteins using cellular instructions.' },
      { id: 'org-q3', prompt: 'Mitochondria are closely involved in…', choices: ['Cellular respiration', 'Copying the cell membrane', 'Storing genetic information only', 'Making the cell wall in animals'], answer: 0, explanation: 'Mitochondria are sites of cellular respiration, which transfers energy into a usable form.' },
    ] },
  ] }] }],
}

export const topics = course.subjects.flatMap((subject) => subject.units.flatMap((unit) => unit.topics.map((topic) => ({ ...topic, subjectId: subject.id, subjectTitle: subject.title, unitId: unit.id, unitTitle: unit.title }))))

export function nextIncompleteLesson(allTopics, completedIds) {
  return allTopics.find((topic) => !completedIds.includes(topic.id)) ?? null
}

export function lessonStatus(allTopics, completedIds, topicId) {
  const topicIndex = allTopics.findIndex((topic) => topic.id === topicId)
  if (topicIndex < 0) return 'upcoming'
  if (completedIds.includes(topicId)) return 'completed'
  const next = nextIncompleteLesson(allTopics, completedIds)
  return next?.id === topicId ? 'current' : 'upcoming'
}
