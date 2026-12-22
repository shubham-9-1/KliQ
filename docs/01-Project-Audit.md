# KliQ: Phase 1, audit of the existing project

Audit date: 19 December 2026. I read the original `KliQ (2).zip` in full before changing anything: 26 source files, about 3,000 lines. I installed it with `npm install` and its own 38 tests passed.

## 1. What already existed

| Area | Implementation | Files |
|---|---|---|
| Frontend | React 19 + Vite 8 single-page app. Navigation is hash-based (`#lesson/<id>`, `#games` …) and handled by hand in `App.jsx`. There is no router library. | `src/App.jsx`, `src/main.jsx` |
| Backend | A small Node `http` server that serves `dist/` and exposes `/api/health` and `/api/tutor`. It has a per-IP rate limit (12 per minute), a body-size limit and a path-traversal-safe static server. | `server.js`, `server/tutorService.js` |
| AI integration | Google Gemini (`gemini-2.5-flash`) is called server-side, so the key never reaches the browser. There are two actions: `analyze` (PDF → up to 30 topics) and `explain` (simple, examples, summary, key terms, quiz, question). Hinglish is the default language. A consent checkbox is required before any text is sent. | `server.js`, `src/tutorApi.js` |
| PDF handling | pdf.js extracts text in the browser. Limits: 20 MB, 300 pages, 60,000 characters (later pages were cut off). There is no OCR, so scanned PDFs are rejected. Topics are one per page, or an AI grouping. | `src/pdfTutor.js`, `src/pdfTopics.js` |
| Authentication | A demo-only profile: name, `@students.example.edu` email, mobile, roll number, department, programme, branch, year and semester. It is validated and stored in `localStorage`. There is no real authentication. | `src/academic.js`, `src/StudentProfile.jsx` |
| University syllabus | A real MCA Semester 1 syllabus: 9 subjects × 5 units × 2 topic lines, with course codes. Departments and programmes (MCA, BTech and its branches) are configurable. Only MCA Sem 1 has content. | `src/academic.js` |
| Academic dashboard | Placement summary, subject cards and a units/topics accordion. It was read-only: topics could not be opened or studied. | `src/AcademicDashboard.jsx` |
| Sample course (guest path) | BIO 204 with 2 lessons, sections, objectives, takeaways and a 3-question quiz each. | `src/course.js` |
| Teacher portal | A local CRUD editor for subjects, units and topics (publish/draft, stable IDs) plus a material metadata list. The metadata list stores no file bytes. | `src/teacherData.js`, `App.jsx` (`TeacherPortal`) |
| Progress and XP | `kliq-demo-progress-v1`: completed lessons and the latest quiz score per topic. XP = 20 per lesson + 30 per quiz + 10 per game level. | `src/progress.js` |
| Games | (a) *Cell Courier*: 3 hand-made maze levels for the BIO sample, unlocked by quiz scores. (b) *Syllabus Quest*: 1 hard-coded Hinglish MCQ per MCA unit (45 in total). Its score is session-only and not saved. | `src/CellCourier.jsx`, `src/GameWorlds.jsx`, `src/academicGame.js`, `src/gameProgress.js` |
| Recommendations | "Review" or "practice" based only on the latest quiz score below 80%. | `src/learning.js` |
| Tests and lint | `node --test` with 38 tests, plus oxlint. | `src/*.test.js` |

## 2. What works well and should be kept

- **Server-side AI proxy, consent and rate limiting.** This is the right security shape, so I extended it rather than replacing it.
- **Prompt-injection hygiene.** PDF text is labelled as untrusted in prompts.
- **Normalisation of stored data.** Every `load*` function validates what it reads back, so old or corrupt `localStorage` data can't crash the app. I kept the same pattern.
- **The real MCA syllabus data and academic configuration model.**
- **The calm visual identity** (warm white, lavender, sage, muted violet, charcoal) and the existing component classes.
- **Honest UI copy.** The app already labels demo data, unverified profiles and local-only storage, and the new work follows that tone.

## 3. What was incomplete or weak

| # | Finding | Impact |
|---|---|---|
| 1 | Syllabus topics could not be studied. The academic dashboard only listed them. | The core university learning loop did not exist for real students. |
| 2 | The PDF Tutor was a single page with one topic dropdown and one flat chat. The topic list was flat, the 60k-character cap dropped most of any textbook, and there was no OCR, no chapters, and no saving of documents or answers. | A 300-page book could not really be studied. |
| 3 | No assessments for syllabus topics. Quizzes existed only for the 2 BIO sample lessons, with a hard-coded 3 questions. | Understanding could not be measured. |
| 4 | Progress stored only the latest score per quiz, with no history, no per-question data and no concepts. | Strengths and weaknesses couldn't be analysed, and improvement couldn't be shown. |
| 5 | Games were not connected to what the student studies. Syllabus Quest had a fixed set of 45 questions whose results were not saved. Cell Courier only works for the biology sample. | This did not meet the topic-to-game mapping requirement. |
| 6 | XP was awarded for completion, not correctness (for example, 20 XP for clicking "complete lesson"). | Rewards encouraged clicking instead of learning. |
| 7 | No planner, flashcards, audio, research or library. | n/a |
| 8 | **Bug:** `server.js` had no MIME type for `.mjs`, so in the production build (`npm run build && npm start`) the pdf.js worker loaded as `application/octet-stream` and PDF reading failed. | Fixed. |
| 9 | **Bug:** the router listened only to `popstate`, so typing a `#hash` URL directly did not navigate. | Fixed (also listens to `hashchange`). |
| 10 | Mojibake in a few strings (`Â·`, `Ã‚Â·`) in `App.jsx`. | Cosmetic. Still present in the guest-only sample course screens, which I left untouched. |
| 11 | On phones (≤620 px) the sidebar was hidden with no replacement, so there was no navigation. | Fixed with a bottom navigation bar. |
| 12 | **Configuration:** the provided `.env` key is valid, but Google returns *"The Gemini API free tier is not available for this project"* (HTTP 403). | AI only works after billing is enabled on that Google project, or with another provider (see the README). |

## 4. Decisions: preserve, extend, redesign

| Keep as is | Extend | Redesign or replace |
|---|---|---|
| Profile and onboarding, academic config, Teacher Portal, BIO sample course with Cell Courier (guest path), `/api/tutor` endpoint and its tests, progress/game storage keys (backward compatible: legacy XP is still counted) | `server.js` (new `/api/ai` endpoint, provider abstraction, `.mjs` MIME), syllabus data (every topic line now opens a full workspace), recommendations, XP | Student dashboard (`AcademicDashboard.jsx` was replaced by `HomeDashboard`), the PDF Tutor page (replaced by **Learning Studio**; `#tutor` redirects there), Game Zone (topic-generated games; *Syllabus Quest* is kept as "Classic") |

Backward compatibility: all four existing `localStorage` keys are read and written unchanged. New data lives in a new key (`kliq-learning-v1`) and in IndexedDB (`kliq-learning-db`), so existing students lose nothing.
