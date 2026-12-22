# KliQ: AI-powered student learning ecosystem

KliQ is one workspace for college students. You can study your **university syllabus** and **any outside material** (PDF textbooks, notes, papers) in 7 learning modes. You can test real understanding, see evidence-based strengths and weaknesses, play games generated from the topics you study, and follow a plan built from your own progress.

Product docs are in [`docs/`](docs/): the audit, competitor research, strategy and architecture, and the implementation report.

## Run locally

Requirements: **Node.js 22 or newer**.

```bash
npm install
npm run dev
```

Open the URL Vite prints (usually http://localhost:5173). `npm run dev` starts the API server (port 3001) and the web app together.

Then create a demo profile with any email ending in `@students.example.edu`, and choose **MCA → Semester 1** to get the full syllabus.

### Turn on AI (pick one)

Copy `.env.example` to `.env` (if you don't have one), then:

**Option A: Google Gemini (recommended; enables cited web research and OCR)**
```text
GEMINI_API_KEY=your-key
GEMINI_MODEL=gemini-2.5-flash
```
Create a key in [Google AI Studio](https://aistudio.google.com/app/apikey). If KliQ says *"needs billing enabled"*, Google has disabled the free tier for that project. Enable billing in [AI Studio billing](https://aistudio.google.com/billing), or use option B.

**Option B: a free local model with Ollama (no key, fully private)**
```text
AI_PROVIDER=openai
OPENAI_BASE_URL=http://localhost:11434/v1
OPENAI_MODEL=llama3.1
```
Install [Ollama](https://ollama.com), then run `ollama pull llama3.1`. Research mode needs Gemini. OCR needs a vision model (`OPENAI_VISION=true` with, for example, `llava`).

**Option C: any OpenAI-compatible service** (OpenAI, Groq, OpenRouter …): set `AI_PROVIDER=openai`, `OPENAI_BASE_URL`, `OPENAI_API_KEY` and `OPENAI_MODEL`.

Restart `npm run dev` after editing `.env`. Without AI, the syllabus, PDF reading and structure, planner, library, analytics and flashcard reviews all still work, and AI buttons explain what is missing.

## Production build

```bash
npm run build
npm start        # serves the app and API on http://127.0.0.1:3001
```

This is a local, single-user build: data is stored in your browser and there are no real accounts. Don't expose it publicly without adding authentication (see `docs/03-Strategy-Architecture-Plan.md`).

## Checks

```bash
npm test         # 68 unit and API tests
npm run lint
```

## Privacy

- PDFs and their text stay in your browser (IndexedDB).
- Only the selected topic's text is sent to the AI provider, through your local server, after you allow it.
- API keys live only in `.env` on the server side and are never sent to the browser. Keep `.env` private.

## Project layout

```
server.js                  HTTP server, /api/health, /api/tutor (legacy), /api/ai
server/aiService.js        13 AI actions: prompts, limits, validation, cache
server/aiProvider.js       Gemini + OpenAI-compatible adapters
src/shared/aiContracts.js  Validation of AI output (shared with the browser)
src/lib/                   Learning store, performance engine, topic registry, PDF processing, IndexedDB, Markdown
src/features/              Dashboard, My University, Learning Studio, Topic Workspace, Assessment,
                           My Performance, Game Zone + games, Study Planner, My Library
src/*.jsx                  Original app shell, profile, teacher portal, sample course, classic games
docs/                      Audit, research, strategy/architecture, implementation report
```
