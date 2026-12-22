# KliQ: Phases 3 to 6, product strategy, architecture, priorities and UX plan

## Phase 3: Product strategy

### Core value proposition
**KliQ is the one place a college student studies *their own* syllabus and *any* outside material, in whichever way they learn best, and always knows, from evidence, what they actually understand and what to do next.**

### Target personas
| Persona | Situation | Main problems | What KliQ gives them |
|---|---|---|---|
| **Riya, MCA Sem 1** | 9 subjects, internal exams every few weeks, notes scattered across PDFs and WhatsApp | Doesn't know which topics are weak until results arrive. Re-reads instead of testing herself. | Syllabus-mapped topics, a short test after every topic, concept-level weak spots, auto-scheduled revision and retest |
| **Arjun, the self-learner** | Learning Machine Learning from a 400-page textbook beside his degree | Large PDFs are overwhelming. Generic chatbots lose context. | Learning Studio turns the book into chapters and topics with page refs. Each topic has 7 learning modes, and links back to related syllabus topics |
| **Meera, placement prep** | Final year, revising fundamentals (OS, DBMS, Java) for interviews | Needs fast recall and honest readiness signals | Flashcards with spaced repetition, Beat-the-Clock and Debug games, hard-difficulty tests, a "strong" status that needs real evidence |
| **Kabir, commuter** | 2 hours of travel a day | Can't read on the bus | Two-teacher audio lessons and audio summaries at adjustable speed |

### USP
1. **Two sources, one workspace, never mixed up.** University topics and document topics share the same 7 learning modes. They stay labelled (`University syllabus` vs `My document`) and can be cross-linked, and AI can suggest the links.
2. **Evidence-based understanding.** Mastery needs multiple questions, multiple attempts and harder questions. Repeated questions are down-weighted. "Not enough data" is a real status. Games are a separate signal.
3. **A closed learning loop.** Study → test → analyse → recommend → revise → retest → measured improvement ("after revision: +40 pts").
4. **Games generated from the topic you are studying**, ranked by what you are studying now, what you just finished and what is weak.

### Feature priorities (summary; details in Phase 5)
MVP = study any topic in multiple modes + test it + see honest analytics + topic-based games + planner. These are all **implemented in this release**.

### Original ideas to make KliQ stand out (proposed)
| Idea | Problem it solves | How it works | Why useful / differentiating | Complexity |
|---|---|---|---|---|
| **Gap Finder** | Students don't know what their textbook covers that the syllabus skips, or the other way round | AI topic mapping (built) marks document topics as "beyond syllabus" and shows syllabus topics with no linked material | Turns two separate sources into one coverage map | Low (the first version is built) |
| **Exam Pattern Profiles** | Each university formats papers differently (2-mark, 5-mark, 10-mark) | An admin configures the paper pattern; mock exams and model answers follow the marks and word limits | University-specific, which global tools can't match | Medium |
| **PYQ Heatmap** | Which topics are repeatedly asked? | Upload previous-year papers → OCR → map each question to syllabus topics → frequency heatmap | Prioritises revision by real exam history | Medium–High |
| **Revision proof** | Students don't know if revising helped | Already built: the revision event plus retest compares accuracy before and after | Rare among competitors: measures the effect of studying | Low (built) |
| **Explain-it-back** | Passive reading feels like learning | The student explains the topic in their own words (text or voice). AI grades it against the source and finds misconceptions | Active recall plus misconception detection | Medium (reuses the grading action) |
| **Confidence calibration** | Overconfidence before exams | Ask "how sure are you?" before each answer and track the calibration curve | Teaches metacognition | Low |
| **Class pulse (opt-in)** | Teachers can't see where a class struggles | Aggregated, anonymised concept gaps per class from the Teacher Portal | Connects to the existing teacher demo | High (needs a backend and auth) |

## Phase 4: Product architecture

### Final navigation (implemented)
I evaluated the suggested 10 items. I merged **AI Tutor** into every topic, because a tutor without topic context is the generic-chatbot trap, and I renamed **Progress & Analytics** to **My Performance**. **Career & Skills** is deferred to Phase 3 rather than shipped as an empty page.

```
Dashboard · My University · Learning Studio · Practice & Exams · My Performance · Game Zone · Study Planner · My Library
More: Classic Syllabus Quest · Teacher demo · Profile & settings
```
On phones this becomes a bottom bar. The Topic Workspace is reached from My University, Learning Studio, search, recommendations and the planner.

### Dashboard structure (implemented)
Welcome and placement header with learning XP → 4 stat tiles (studied, tests and average accuracy, need revision, flashcards due) → *Continue learning* (last opened topics) and *Today* (planner tasks, upcoming exams) → *Recommended for you* (evidence-backed) → *Semester progress* table → *Your learning studio* documents.

### Core workflows

```mermaid
flowchart LR
  subgraph University
    A[My University] --> B[Subject] --> C[Unit] --> D[Topic]
  end
  subgraph External
    U[Upload PDF] --> X[Extract text per page] --> S{Structure}
    S -->|PDF bookmarks| O[Chapters / topics]
    S -->|Heading font sizes| O
    S -->|None found| P[Page groups] --> AI[Improve structure with AI] --> O
    X -->|Pages without text| OCR[OCR via vision model] --> X
  end
  D --> W[Topic Workspace]
  O --> W
  O -. AI or manual link .- D
  W --> M1[Deep explanation]
  W --> M2[AI teacher]
  W --> M3[Research with citations]
  W --> M4[Quick revision]
  W --> M5[Practice & test]
  W --> M6[Flashcards SRS]
  W --> M7[Audio lesson]
  M5 --> R[(Attempts)]
  G[Game Zone] --> R2[(Game attempts)]
  R --> E[Performance engine]
  R2 --> E
  E --> MP[My Performance + AI report]
  E --> REC[Recommendations] --> PL[Study Planner] --> W
```

**PDF processing workflow (built):** browser pdf.js → per-page text and line font sizes → bookmarks (`getOutline`) → heading detection (lines ≥1.18× body size, "Chapter N", "1.2 Title" patterns) → page-group fallback → optional AI outline (page samples + heading candidates → validated JSON with prerequisites) → scanned pages detected (<25 characters) → optional OCR of up to 20 pages per run with a vision model. Page text and the original PDF are stored in IndexedDB. Each topic keeps `pageStart/pageEnd`, and the AI cites `[p. N]`.

**AI teacher workflow (built):** topic material (document pages, or syllabus line + linked document pages) + the last 16 turns + the student's measured weak concepts → teacher persona (re-explain, example, check question) → reply saved per topic in IndexedDB. Voice input uses the Web Speech API (Chrome/Edge); replies can be read aloud.

**Assessment workflow (built):** choose a scope (topic / unit / subject / document chapter / custom / full mock) → settings (difficulty, count, types, timer, focus on weak concepts) → questions are spread evenly across topics, untested and weaker topics first → generated per topic from that topic's material → server validation (schema, answer index, unique choices, allowed types, quota per topic, de-duplicated by hash, previously asked prompts avoided) → one top-up request if short → test → MCQs scored locally, short answers graded by AI (0 / 0.5 / 1 with misconception). Ungraded answers are excluded and the student is told → full review with explanations → the attempt is saved with every question.

**Student progress workflow (built):** see "Assessment integrity" below.

### Technical architecture

**Current release (runs on one laptop):**

| Layer | Choice | Why |
|---|---|---|
| UI | React 19 + Vite (existing) | Preserved. New screens are modular `src/features/*` |
| Local data | `localStorage` (`kliq-learning-v1`: records) + IndexedDB (`kliq-learning-db`: page text, PDFs, generated lessons, chats) | No server database is needed to run locally, and it keeps working with existing keys |
| API | Existing Node `http` server + new `/api/ai` (13 actions) | Keys stay server-side; rate limit of 40/min; 3.5 MB body limit for OCR images; in-memory LRU cache for deterministic actions |
| LLM | Provider adapter: **Gemini** (default; supports Search grounding and vision) or any **OpenAI-compatible** endpoint (OpenAI, Groq, OpenRouter, local **Ollama**/LM Studio) | No lock-in. A local Ollama model gives a free, private fallback |
| Validation | `src/shared/aiContracts.js` is used by both server and client | AI output is never shown unvalidated |

**Recommended production architecture (Phase 2+):**

```mermaid
flowchart TB
  Web[React app] -->|HTTPS + auth| API[Node API / BFF]
  API --> PG[(PostgreSQL + pgvector)]
  API --> Q[Job queue: BullMQ/Redis]
  Q --> W1[Python FastAPI worker: PyMuPDF, layout, OCR]
  W1 --> OBJ[(Object storage: S3/R2, per-user encrypted)]
  W1 --> EMB[Embeddings] --> PG
  API --> LLM[LLM provider adapter]
  LLM --> G[Gemini / OpenAI / Claude / local]
  API --> TTS[TTS: Gemini TTS / Google Cloud TTS / browser fallback]
```

| Concern | Recommendation | Trade-off |
|---|---|---|
| Large PDFs | Upload → object storage → queue job. Workers parse with **PyMuPDF** (fast, keeps the TOC) and OCR with **Tesseract** (free, CPU) or a **vision LLM / Google Document AI** (better on maths and tables, costs per page) | Python is better at layout and OCR. The current browser pipeline is fine up to ~600 pages |
| Retrieval | Chunk by topic (≈800 tokens, 15% overlap), embed into **pgvector** inside the same Postgres. Hybrid BM25 + vector search; topic filter first | One database to run, versus a dedicated vector DB (Pinecone/Qdrant) only at very large scale |
| RAG | The current release sends the **whole topic text** (≤24k chars), which is accurate for topic-sized units. Use RAG for cross-document questions and for topics longer than the context budget | Simpler and more faithful now; RAG is needed later for "ask the whole library" |
| Web research | Gemini Grounding with Google Search (built). Pricing as of the docs: Gemini 3+ bills per search query after 5,000 free per month; 2.5 bills per prompt [docs] | The alternatives are Perplexity's API or Tavily + any LLM |
| Audio | Now: browser `speechSynthesis` with two voices (free, offline). Later: Gemini multi-speaker TTS or Google Cloud TTS, with generated audio cached in object storage | Browser voices vary by device |
| Speech-to-text | Now: Web Speech API (Chrome/Edge). Later: Whisper / Gemini audio input for every browser | |
| History and progress | Tables: `users, documents, document_pages, topics(source, external_id), topic_links, assessments, questions, question_options, attempts, attempt_answers, concept_stats, topic_mastery, revisions, game_definitions, game_challenges, game_attempts, game_items, xp_transactions, flashcards, reviews, planner_tasks, exam_dates, notes, chat_messages` (this mirrors the current local model 1:1, so migration is a bulk import) | |
| Cost control | Cache deterministic generations (built: server LRU + IndexedDB per topic), cap context per topic, batch multi-topic question generation into one call (built), use flash/lite models for grading, rate limit per user | |
| Privacy and ownership | Documents are private per user. Only the selected topic text goes to the LLM, after consent (built). Use providers with no-training terms; delete on request; encrypt at rest | |
| Copyright | Students upload material they have rights to. KliQ does not publish or share uploads. Sharing features must share *generated notes*, never the source PDF | |
| Security | Real authentication (OIDC / university SSO), per-user authorisation on every record, MIME sniffing and size checks on upload, antivirus scanning in the worker, CSP | The current server binds to 127.0.0.1 and is for local use only |

**What needs external services:** any AI mode needs an LLM key (or local Ollama). Research needs Gemini (Search grounding). OCR needs a vision model (Gemini, or `OPENAI_VISION=true` with a vision model). Everything else (syllabus, planner, library search, analytics, spaced repetition, PDF structure detection) works with no API at all.

### Assessment integrity (built, enforced in `src/lib/performance.js`)
- Opening or reading a topic is recorded but **never** counts as understanding ("Not tested yet").
- Fewer than **5 different questions** gives **Not enough data**.
- **Strong** needs ≥80% weighted accuracy, ≥8 different questions, ≥2 tests and ≥3 medium/hard questions answered at ≥70%. Otherwise the status is "Doing well · needs more evidence".
- Difficulty weights: easy 1, medium 1.5, hard 2. A **repeated identical question counts 30%**, so re-answering can't inflate the score.
- A concept is "weak" only after ≥3 answers below 50%.
- **Games are a separate signal.** They can only trigger "take a short test to confirm" and never set mastery.
- XP is earned for *first-time correct* answers (2/3/5 by difficulty). Games give 1 XP per correct item, need ≥40% accuracy (so guessing earns nothing) and are capped at 15 XP per topic per day. Flashcards give 1 XP per recalled card, up to 10 a day. Legacy XP from the old lessons, quizzes and levels still counts.
- The AI improvement report receives **only** the aggregated numbers, which are shown to the student under "See the exact data the report uses".

## Phase 5: Feature prioritisation

| Release | Features | Status |
|---|---|---|
| **MVP** | Learning Studio (upload, structure, OCR, AI outline, original PDF, delete) · Topic Workspace with 7 modes · syllabus topics studyable · AI and manual syllabus links + beyond-syllabus flag · topic/unit/subject/chapter/custom/mock tests with timer, difficulty, types and AI grading · performance engine + My Performance + AI report · recommendations · Study Planner (auto 7-day plan, exam dates) · flashcards with SRS · Game Zone with 5 game types + daily challenge · My Library (search, notes, decks) · XP rules · mobile nav | **Built in this release** |
| **Phase 2** | Accounts and cloud sync (Postgres), background processing queue, pgvector RAG "ask my whole library", FSRS scheduler, Gemini TTS audio, Whisper voice input on every browser, PYQ upload and heatmap, exam-pattern profiles, Explain-it-back, Boss Battle and Concept Quest games, word puzzles, knowledge-graph visualisation (prerequisites already captured) | Planned |
| **Phase 3** | Collaborative learning (study groups, shared notes, flashcards and quizzes), Career & Skills (placement tracks, aptitude, coding practice, interview simulator, resume review), teacher class pulse, LMS/SSO integration, offline PWA | Planned |

## Phase 6: UI/UX implementation plan

| Screen | Layout | Key components | Loading / empty / error states |
|---|---|---|---|
| Dashboard | Hero, 4 stats, 2 columns (continue, today), recommendations, semester table | `HomeDashboard`, `RecommendationList` | AI-not-configured banner; "No recommendations yet… KliQ never guesses" |
| My University | Subject cards → unit sections → topic rows with status pills | `MyUniversity`, `StatusPill`, `rollup` | "No syllabus configured" empty state |
| Learning Studio | Upload dropzone + document grid. The document view has **left: chapter/topic tree with filter + status dots**, **main: overview or topic**, and tools above | `LearningStudio`, `DocumentTools` | Per-page progress bar; scanned-page notice; PDF errors (password, too large, damaged) |
| Topic Workspace | **Left/main: topic header + mode tabs + mode panel; right: understanding, source, links** | `TopicWorkspace`, 7 mode components | Consent gate; "Generate" card; spinner with time hint; retry on error; "no readable text, run OCR" |
| Practice & Exams | Scope lists, custom picker, history | `TestFlow`, `TestSetup`, `TestRunner`, `TestResult` | "Generating and validating…"; note when fewer valid questions came back; ungraded answers excluded |
| My Performance | 6 stats, recommendations and trend/concept gaps, subject table → unit drill-down, document tables, AI report, rules | `MyPerformance`, `TopicTable` | "No assessment data yet" call to action; report disabled without data |
| Game Zone | Daily challenge, filter chips, topic cards → 5 game cards, history | `GameZone`, `games.jsx` | "No recommended topics yet" explanation; validation failure message ("no clear process for ordering") |
| Study Planner | Tasks by day (overdue first) + add task; exam dates | `StudyPlanner`, `buildWeekPlan` | Empty plan prompt |
| My Library | Tabs: search, notes, decks | `MyLibrary` | No matches; no notes; no cards |

**Responsive behaviour:** the sidebar narrows at 1100px and collapses to icons at 820px. At 620px it becomes a bottom bar. The workspace's right panel moves under the content below 1100px, and the Studio tree stacks on top below 900px. Reading text is 15.5px with a 1.75 line height and a 760px measure, for long sessions. **Interaction patterns:** tabs instead of crowded panels, one question at a time in tests, explicit "Regenerate", generated content saved per topic so revisits are instant and cost nothing.

[docs]: https://ai.google.dev/gemini-api/docs/generate-content/google-search
