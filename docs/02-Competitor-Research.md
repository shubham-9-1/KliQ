# KliQ: Phase 2, competitor research

Researched 19 December 2026. Every claim below comes from the linked source. Where a source is a third-party review or a competitor's comparison page, I say so. Prices and features change often, so check them again before quoting externally.

## Comparison table

| Platform | Primary purpose | Major features (sourced) | Learning experience | Strengths | Limitations (sourced or clearly reasoned) | Opportunity for KliQ |
|---|---|---|---|---|---|---|
| **Google NotebookLM** | Source-grounded AI notebook for your own documents | Flashcards and quizzes from your sources with topic/difficulty settings; a "Learning Guide" tutoring chat that asks open-ended questions; Audio Overviews in Brief, Critique and Debate formats; Video Overviews; reports [1][2] | Upload sources → chat, then generate study artefacts | Strong grounding with citations; podcast-style audio is a signature feature | General-purpose: no university syllabus, semester or unit model, and no longitudinal mastery analytics across subjects (from its feature set) | Combine NotebookLM-style grounding with a **university syllabus spine** and **measured understanding over time** |
| **StudyFetch (Spark.E)** | AI study platform from uploaded course material | Spark.E tutor grounded in uploads; notes, flashcards (MCQ, fill-in, audio); quizzes with confidence rating; LiveLecture transcription; spoken TutorMe; study plans; XP/levels/currency; many input types [3] | Upload → generated study set | Very broad feature set and inputs | Per one review: free-plan limits are not published; maths is weak; content seems US-centric; recaps can include material not in the sources; onboarding is overwhelming; billing complaints [3] | Be **trustworthy**: honest limits, grounded answers with page references, curriculum-aware for Indian university syllabi, calm and uncluttered UI |
| **Knowt** | Notes and flashcards, AP-exam oriented | Flashcards from notes/PDF/video, study modes, practice tests, Quizlet import; paid tier adds unlimited AI and auto-graded assessments [4] | Flashcard-first | Generous free tier; Quizlet import | Source is a competing vendor (Fiveable). AP-focused, and free-response grading is limited [4] | University-exam patterns (unit and semester tests with short answers graded by AI) |
| **Quizlet** | Flashcards and practice sets | Flashcards, Learn mode, practice tests, Match, Quizlet Live, offline study; Plus adds AI tutor features [4] | Memorisation drills | Largest public set library; well-known games such as Match | Free-tier caps and ads [4]. Mostly memorisation, with little link to *why* or to a syllabus | Keep recall practice, but tie every card and game to a **topic and concept** and feed it into mastery analytics |
| **Khan Academy (Khanmigo)** | Mastery practice plus an AI tutor | Khanmigo helps when students are stuck, guides through assignments and adapts to first-time learning vs. review [5] | Structured practice; the AI supports it | Pedagogy-led; measures "next-item correctness" | Khan reports that only ~15% of students with access engage with Khanmigo, and that practice, not the AI, drives learning [5]. Content follows Khan's catalogue, not a student's university | Lesson learned: **practice and measurement come first, chat second**. KliQ makes testing and analysis central |
| **Perplexity (Learn Mode)** | Answer engine with a student mode | Step-by-step guidance with hints; mini-quizzes; flashcards and quizzes from topics or uploads; can draw on past chats; for verified students [6] | Search-chat | Fresh web research with sources | Chat-centric. No syllabus structure or cross-subject progress model | KliQ's **Research mode** uses web search with citations *inside* a topic workspace and keeps "from your material" separate from "from the web" |
| **ChatGPT Study Mode / Gemini Guided Learning** | Tutoring behaviour inside a general assistant | Breaks topics into steps, asks guiding questions, checks understanding before revealing more; can be toggled [7] | Conversational | Good Socratic behaviour | Risk of over-reliance; does not replace teacher or peer feedback [7]. No curriculum, no persistent mastery model | KliQ's **Virtual Teacher** knows the topic, the source pages and the student's measured weak concepts |
| **Coursera (Coach)** | Course platform with an AI coach | Coach answers learner questions as a personal tutor. Coursera reports a 9.5% higher first-attempt quiz pass rate and 11.6% more lessons per hour; career guidance was announced [8] | Inside Coursera courses only | Tied to course content | Works only on Coursera's catalogue (the post is from 2024) | Bring the "coach inside your course" idea to **your own university syllabus and textbooks** |
| **Quizizz → Wayground** | Teacher-led quizzes, now a broader supplemental learning platform | Rebranded June 2025; AI Generation Hub turns one file into several interactive formats; difficulty adjustment; translation; accessibility; curriculum alignment [9] | Teacher assigns, class plays | Classroom engagement, accessibility | Teacher-driven, aimed at K-12 | Student-driven **topic-generated games** whose results feed analytics |
| **Anki** | Spaced-repetition flashcards | SM-2-based scheduler plus FSRS (Free Spaced Repetition Scheduler) since Anki 23.10 [10] | Daily review | Best-in-class retention science | Manual card creation; steep learning curve; no teaching or assessment | Auto-generated, topic-linked cards with spaced repetition built in (KliQ uses an SM-2-style scheduler now; FSRS is a Phase 2 upgrade) |

## What is missing for a college student

Here is the pattern across all ten. Each product is strong in **one** layer: grounded document study (NotebookLM), recall (Anki/Quizlet), tutoring chat (ChatGPT/Perplexity/Khanmigo), or classroom games (Wayground). None of them combines:

1. **A university-syllabus spine.** That means subject → unit → topic for *my* programme and semester, alongside **my own external material**, kept separately identifiable but cross-linked.
2. **Measured understanding over time.** Concept-level evidence from many attempts at different difficulties, with explicit rules for when data is "not enough", rather than one quiz score.
3. **A closed learning loop.** Study → test → analyse → recommend → revise → retest → show whether revision actually helped.
4. **Games that are a learning signal, not a separate toy.** Generated from the exact topic, and reported separately from formal tests.
5. **Calm honesty.** Clear about what is AI-generated, what came from the document, what came from the web, and what the app cannot do.

KliQ's positioning comes from this gap (see `03-Strategy-Architecture-Plan.md`).

## Sources

1. Google, "6 ways to use NotebookLM to master any subject" (8 Sep 2025): https://blog.google/technology/google-labs/notebooklm-student-features/
2. Google, "What's new in NotebookLM: Video Overviews and an upgraded Studio": https://blog.google/technology/google-labs/notebooklm-video-overviews-studio-upgrades/
3. tl;dv, "Is StudyFetch worth your money in 2026?" (third-party review): https://tldv.io/blog/studyfetch-review/
4. Fiveable, "Knowt vs Quizlet" (competitor's comparison; prices checked Sep–Nov 2026): https://fiveable.me/knowt-vs-quizlet
5. Khan Academy blog, "Learning in the Open: What AI Is (and Isn't) Changing" (21 Apr 2026): https://blog.khanacademy.org/learning-in-the-open-what-ai-is-and-isnt-changing/
6. Perplexity Help Center, "What is Learn Mode?": https://www.perplexity.ai/help-center/en/articles/12120542-what-is-learn-mode
7. Pearson, "What is Gemini's Guided Learning and ChatGPT's Study mode?" (Feb 2026): https://pearson.com/international-schools/international-schools-blog/2026/02/what-is-gemini_s-guided-learning-and-chatgpts-study-mode-.html
8. Coursera blog, Coursera Coach announcement (17 Sep 2024): https://blog.coursera.org/announcing-ai-powered-capabilities-enabling-educators-to-use-coursera-coach-to-deliver-interactive-personalized-instruction
9. THE Journal, "Quizizz Rebrands as Wayground, Announces New AI Features" (24 Jun 2025): https://thejournal.com/articles/2025/06/24/quizizz-rebrands-as-wayground-announces-new-ai-features.aspx
10. Anki Manual, "What spaced repetition algorithm does Anki use?": https://docs.ankiweb.net/faqs/what-spaced-repetition-algorithm
11. Google AI for Developers, "Grounding with Google Search" (used for KliQ's Research mode): https://ai.google.dev/gemini-api/docs/generate-content/google-search
