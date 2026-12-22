# KliQ: Phase 7, implementation report

## What was built

| Feature | Where | Works without an AI key? |
|---|---|---|
| New dashboard: placement, XP, stats, continue learning, today's tasks, recommendations, semester table | `src/features/HomeDashboard.jsx` | Yes |
| **My University**: every syllabus topic opens a full workspace; unit/subject status from real data | `src/features/MyUniversity.jsx` | Browsing yes; AI modes need a key |
| **Learning Studio**: PDF upload (≤600 pages / 60 MB), text extraction, structure from bookmarks or heading font sizes or page groups, scanned-page detection, OCR, AI outline with prerequisites, open original PDF, AI syllabus linking + "beyond syllabus" flags, delete | `src/features/LearningStudio.jsx`, `src/lib/docProcessing.js`, `src/lib/outline.js` | Upload and structure yes; OCR, AI outline and linking need a key |
| **Topic Workspace with 7 modes**: Deep explanation (beginner/intermediate/advanced × full/simpler/worked examples), AI teacher (memory per topic, voice in/out), Research (Google-grounded, cited, material vs web kept apart), Quick revision ("I revised this" schedules a retest), Practice & test, Flashcards (SM-2 spaced repetition), Audio lesson (two-teacher script, speed control) | `src/features/TopicWorkspace.jsx` | Needs a key; flashcard review works offline once cards exist |
| **Assessments**: topic, unit, subject, document chapter, custom and full mock tests; difficulty; count; MCQ + AI-graded short answers; optional timer; focus on weak concepts; balanced distribution; validation; full answer review | `src/features/Assessment.jsx`, `src/features/PracticeExams.jsx` | Needs a key to generate questions |
| **My Performance**: overview, subject → unit → topic tables, concept gaps, trend, revision effect, games shown separately, evidence-backed recommendations, AI improvement report built from real data only, rules explained | `src/features/MyPerformance.jsx`, `src/lib/performance.js` | Analytics yes; the narrative report needs a key |
| **Game Zone**: topic ranking (studying → recently completed → weak → planned), filters, daily challenge, 5 games (Memory Match, Beat the Clock, Debug the Concept, Build the Concept, Case Challenge), XP rules, history, results feed My Performance | `src/features/GameZone.jsx`, `src/features/games.jsx` | Needs a key to generate a challenge set (saved sets replay offline) |
| **Study Planner**: auto 7-day plan from weak topics, untested studied topics, exam dates and due flashcards; manual tasks; exam countdown | `src/features/StudyPlanner.jsx` | Yes |
| **My Library**: full-text search across documents, notes and syllabus; saved notes; flashcard decks | `src/features/MyLibrary.jsx` | Yes |
| **Server**: `/api/ai` with 13 validated actions; Gemini or OpenAI-compatible provider; cache; clear error messages (including the billing case) | `server/aiService.js`, `server/aiProvider.js`, `server.js` | n/a |

Preserved: student profile and onboarding, Teacher Portal, BIO sample course + Cell Courier (guest path), Syllabus Quest (now "Classic Syllabus Quest"), `/api/tutor`, all existing storage keys and the 38 original tests. `#tutor` links now open Learning Studio.

Fixed along the way: the `.mjs` MIME type (the PDF worker failed in production builds), direct `#hash` URL navigation, and the missing navigation on phones.

## Honest limitations
- **No real accounts or cloud sync.** Data lives in the browser (localStorage + IndexedDB), so clearing site data removes it. Production needs the Postgres architecture in doc 03.
- **Your current Gemini key returns HTTP 403** ("free tier is not available for this project"). Enable billing for that Google project, **or** set `AI_PROVIDER=openai` and point it at a local Ollama model (free) or another provider. KliQ shows this exact reason in the UI.
- **Research mode needs Gemini**, because only Gemini's Search grounding gives real citations here. On other providers it says so and does nothing, rather than inventing sources.
- **OCR** runs up to 20 pages per click with a vision model. Very large scanned books should use the Phase 2 worker.
- **Audio** uses browser voices (free). Quality depends on the device. Voice *input* needs Chrome or Edge.
- **Questions for syllabus-only topics** come from the AI's general academic knowledge of that syllabus line (the UI says so). Link a document to ground them in your material.
- AI output is validated for structure (answer index, unique options, required fields, page ranges, de-duplication), but **factual correctness depends on the model**. Every explanation can be regenerated, and every test review shows the reasoning.
- Not built yet (planned, see doc 03): Concept Quest, Boss Battle and word-puzzle games, knowledge-graph view, PYQ analysis, collaboration, Career & Skills.

## Testing done
- `npm test`: **68 tests pass** (38 original + 30 new) covering AI output validation, outline building, XP/anti-farming rules, spaced repetition, the performance rules (insufficient data, strong criteria, repeated-question weighting, concept gaps, game separation, revision effect), the provider adapters (Gemini Search grounding, OpenAI-compatible JSON mode, honest refusals, billing error, cache) and the `/api/ai` endpoint.
- `npm run lint`: 0 errors (style warnings only).
- **Browser end-to-end** (Playwright + Chrome, against both `npm start` and `npm run dev`, with a stand-in OpenAI-compatible AI server returning schema-correct responses). 22 flows passed with **0 console errors**: dashboard; syllabus topic → explanation; teacher chat; research fallback; revision + "I revised"; topic test with short answers; flashcards review; audio script; unit test; PDF upload with chapters detected from headings and a scanned page flagged; AI syllabus mapping; AI outline; document topic explanation with page refs; Debug, Memory Match and Order games; My Performance + AI report; 7-day planner; library search; classic Syllabus Quest; Teacher Portal; mobile layout.
- **Not tested here:** live Gemini answers, because the provided key is blocked by Google billing.
