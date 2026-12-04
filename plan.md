# AI Online Assessor — Planning Document

> **Status:** v0.3, ready for approval. All decisions needed for Phases 1–6 are made. No code has been written.
> **Date:** 2026-12-04
> **Organisation:** EduCLaaS
> **Starting point:** New project. The `D:\MicDrop` folder was empty when inspected, so there is no existing codebase.

Tags used: **[A#]** = assumption still to confirm; **[Q#]** = open question; **[D#]** = decision you have made.

---

## 0. Decisions Log

| ID | Topic | Your decision | What it means for the design |
|---|---|---|---|
| D1 | Subjects | Artificial Intelligence, Machine Learning, Software Engineering, Data Analysis and others to be added | Subjects are **stored as data, not built into the code**. A new subject is added by creating its question bank and blueprint in the Django admin, with no code change. The same rubric works for every subject. |
| D2 | Stakes | **Summative**: counts towards the grade | Integrity, auditability and fair marking are critical (§10, §11) |
| D3 | Results | Shown **immediately** | The learner sees marks at the end of the session. Recommended safeguards are in §8.7. |
| D4 | Devices | Laptop and desktop only | Mobile is out of scope. The layout is designed for screens 1280px wide and up (minimum 1024px). |
| D5 | Re-recording | **Not allowed** | Each answer is recorded once. There is no re-record button. |
| D6 | Question order | **Fixed** with no going back | A linear flow. Progress is shown but answered questions cannot be revisited. |
| D7 | Typed answers | **Speaking only for now.** The UI shows a typing option as a **placeholder**, and it doesn't need to work yet. | A visible but disabled "Type your answer" option marked "Coming soon" (§8.5). The real typed mode is a later phase. |
| D8 | Question selection | **Random** from a stored question bank | A balanced random draw so every learner gets a comparable exam (§7.3) |
| D9 | Data protection | You asked for a suggestion | See §12 |
| D10 | Scale | At most **20 learners per module** | Small scale, so free hosting is realistic (§13.3) |
| D11 | Fluency | **Not marked** | Marks are for subject knowledge and reasoning only. Accent, grammar and hesitation are never penalised. |
| D12 | Rubric | You asked for a suggestion | See §7 |
| D13 | Branding | Learners see the **eduCLaaS** brand. (The company has since rebranded to CLaaS2SaaS, but you chose eduCLaaS for this platform.) | The page you shared has only the CLaaS2SaaS logo. Until an eduCLaaS logo file is supplied, the prototype uses an **"eduCLaaS" text wordmark** as a placeholder, with the navy `#193E6B` and gold `#B3A125` palette (§10.2). |
| D14 | Tech stack | **React** frontend, **Django** backend, **OpenAI API**, **free hosting** | See §13 |
| D21 | Design direction | **B. Immersive "exam studio"** (chosen after the Phase 1 prototype review; the flow was approved unchanged) | All seven screens run in a dark, distraction-free navy space with gold as the spotlight (later extended to every screen at the user's request, including results). The results PDF/printout stays light for readability (§10.2). |
| D23 | Local database | **SQLite** while developing; free PostgreSQL (Neon or Supabase) when deployed | No database install needed now. Django makes the switch a settings change. |
| D24 | Interrupted recordings | The server records when each answer's recording starts. If the page is refreshed or closed mid-answer, the learner continues **the same answer** with the time left. | Time keeps running while the page is closed (wall-clock), with at least **30 seconds** guaranteed. The learner gets a 10-second "get ready" instead of full thinking time. The answer is marked **interrupted**, shown to the learner, listed in the admin, and mentioned on the results page for educator review. The part recorded before the interruption is lost. |
| D25 | OpenAI setup | Transcription: `gpt-4o-transcribe` (English, the question given as context). Assessor voice: `gpt-4o-mini-tts`, voice "marin", with calm examiner instructions. | Each voice line is generated once and cached on the server (`generate_speech` pre-generates them). If OpenAI is unavailable, the browser voice is used and a failed transcription keeps the recording for educator review (admin "Retry transcription"). Every call is logged for cost reports (`ai_usage_report`). Models and voice can be changed in `.env`. Follow-up decisions became real in D26; marking remains mocked until Phase 4. |
| D26 | AI follow-up decisions | After each main answer, `gpt-5.4-mini` (setting `OPENAI_FOLLOW_UP_MODEL`) checks the transcript against **each must-have point one by one**, with an evidence quote, and returns a structured decision (prompt `followup-v2`). | Any uncovered must-have point gives a follow-up, unless the answer is empty or off topic. The stored follow-up prompt is preferred; otherwise a neutral new question is written and voiced straight away. No usable transcript or an AI failure means no follow-up (the learner moves on). The decision, reason, missing points and evidence are stored in `SessionQuestion.follow_up_detail` for audit. Checked with `evaluate_follow_ups` on the calibration answers (`docs/test-answers.md`): 24/24 correct on 2026-12-04. |
| D27 | AI marking | `gpt-5.4` (setting `OPENAI_MARKING_MODEL`, prompt `marking-v2`) marks each answer twice in parallel. Each criterion gets a score for the main answer alone and with the follow-up, and the higher counts. | Final score = the average of the two runs (half points possible). If they differ by more than 1 band, a third run decides (median) and the answer is flagged **Educator review**. Every score needs an exact quote from the transcript; a run that fails this check is repeated once, then flagged. Answers are also flagged for transcript problems, interruptions, learner flags or instructions to the marker. Learner feedback comes from the run closest to the final scores, followed by an overall summary. Every run is stored in `QuestionMark.audit`. If OpenAI fails, marking returns 503 and the learner retries; answers are never lost, and only one marking job runs per session. Measured on 2026-12-04: about 41 s per learner (5 questions + summary), about 18k tokens. Calibration with `evaluate_marking`: 30/32 in the expected ranges, ordered strong > partial > weak for every question. |
| D28 | Educator area | A new **Educator area in the React app** at `/educator`, in a **light, clean style** (navy bar, white pages, gold accents). Learners keep the dark exam studio. | Built in order: question bank first (Phase 3 Step 2), then the dashboard and review screens (Phase 6). Replaces the Django admin for educators; the Django admin stays as a developer tool. |
| D29 | Educator login | **No login yet** (chosen by the user). | To stay safe, the educator API only works when `DEBUG` is on (local development) and refuses every request otherwise, so it cannot be used online by mistake. A real educator login (then eduCLaaS Microsoft login, Phase 7) is required **before any deployment**. |
| D30 | Question bank features | In the Educator area: list with search and filters, active/off switch, add/edit side panel, delete only if never drawn, an AI **"Try it"** check (sample answer to follow-up decision and marks, nothing saved), Excel/CSV import (template, preview with row errors, all-or-nothing save, updates by code) and **draw rules** (questions per learner, optional Easy/Medium/Hard mix, distinct topics). | The draw puts easier questions first. "Bank health" lists blocking problems (learners can't start) and advice. Saved questions get their assessor voice generated in the background. |
| D31 | Demo guest sign-in | For demos (for example through an ngrok link), each visitor **types their name** and gets their **own demo learner**, with one attempt and their own results. Several people can use it at the same time, with no resets. | On by default only in development (`DEMO_SIGNIN`). The browser keeps its demo learner id (localStorage) and sends it as `X-Demo-Learner`. "Start a new demo attempt" on results and "Sign in with a different name" sign out; Test tools → "Delete all demo learners" removes them with their recordings. The pre-loaded test learner (D15) is used when demo sign-in is off. Replaced by eduCLaaS Microsoft login (Phase 7). |
| D22 | Design update scope | (1) living, fluid assessor shape; (2) word-by-word captions; (3) morphing record button with a circular timer ring | Not included for now: larger question card, collapsible conversation panel, fullscreen focus mode, results upgrades, assessor name label |
| D20 | Data protection | **Use a sample setup for now**, to be adjusted later | Development assumes **Singapore / PDPA** with the sample retention periods in §12. Only **sample (fake) learner data** is used until the real countries and DPO review are confirmed. |
| D19 | Grade bands | **Use the placeholders for now**: Distinction 85–100, Merit 70–84, Pass 50–69, Fail 0–49 | Stored as settings so official bands can replace them later without code changes (§7.2) |
| D18 | Result status | **Provisional, then Final** | Results appear immediately labelled "Provisional". Flagged answers go to an educator, and results become "Final" after review or automatically after 7 days (default; a setting). A "Query this result" option is available (§8.7). |
| D17 | Assessment structure | **5 main questions as the default** for now | Stored as an assessment setting (not hard-coded), so it can change later. Timing uses the suggested defaults (30s thinking, 3 min per main answer, 2 min per follow-up), also stored as settings. |
| D16 | Follow-up questions | **Only when needed**, at most 1 per main question | Rule-based decision against the question's must-have key points (§6.1). Every decision and its reason are logged. |
| D15 | Login | **Now:** start with **one learner** and no real login. **Later:** sign in with an **EduCLaaS Microsoft account**. | See §5.1. The database is still designed for many learners from day one, so adding more later needs no rework. |

---

## 1. Product Understanding

### 1.1 The idea
An online platform where an AI assessor runs a **summative spoken assessment** for EduCLaaS modules. It asks questions aloud, listens to the learner's spoken answer, marks it against a rubric and shows the result immediately.

### 1.2 Flow
1. The learner enters an online assessment.
2. The AI assessor asks questions related to the module, drawn at random from a question bank.
3. The learner answers verbally, once per question.
4. The platform captures and transcribes the answer.
5. The AI evaluates the response against the rubric.
6. The learner receives results and feedback immediately.

### 1.3 What makes it feel like a real oral assessment
A real oral assessor puts the learner at ease, asks **follow-up questions** when an answer is vague and allows thinking time. The AI assessor does the same, within strict limits so every learner is treated consistently.

### 1.4 Remaining assumptions
| ID | Assumption |
|---|---|
| A1 | English only at launch. |
| A2 | Default timing: **30 seconds** thinking, **3 minutes** per main answer, **2 minutes** per follow-up answer. With 5 questions (D17) the total is about 20–35 minutes. These are adjustable settings; they will be checked during prototype testing. |
| A3 | The assessor speaks questions aloud (text-to-speech) and also shows them as text with captions. |
| A4 | Educators set up question banks and rubrics through seed data or the Django admin in v1. A custom admin UI comes later. |
| A5 | No webcam or proctoring in v1 (see §11 for the trade-off). |

---

## 2. Learner Personas and Needs

| Persona | Key needs | Design response |
|---|---|---|
| **Anxious first-timer** | Reassurance, no surprises | Friendly introduction, practice question, calm visuals, visible timing |
| **Confident achiever** | Room to show depth | Generous answer time, a meaningful follow-up |
| **Non-native English speaker** | Not penalised for accent (D11) | High-accuracy transcription; marking on content only; audio kept for review |
| **Learner with accessibility needs** | An alternative way to take part | Captions always on, keyboard operation, typed-answer mode (D7) |
| **Learner with a poor setup** | Not losing an answer | Device check, local audio buffering, resumable session |

---

## 3. Learner Journey

```
 Access → Welcome & instructions → Device check → Meet the assessor (+ practice)
        → Assessment room (5 questions, fixed order) → Marking → Results & feedback
```

| Stage | Learner feels | Platform must |
|---|---|---|
| Access | Uncertain | Confirm identity and assessment |
| Welcome | Nervous | Explain rules: one attempt per answer, fixed order, recorded, results are immediate. Get consent. |
| Device check | Anxious about tech | Prove the microphone and speakers work before anything counts |
| Meet the assessor | Settling in | Practice question, not marked, so the learner learns the controls |
| Assessment | Focused | A smooth flow, clear states, no lost answers |
| Marking | Impatient | Honest progress (around 30–60 seconds) |
| Results | Relief or disappointment | Fair, specific, constructive feedback |

---

## 4. Screen Inventory

| # | Screen | Notes |
|---|---|---|
| 1 | Access & identification | Single pre-loaded learner now; Microsoft login later (D15) |
| 2 | Welcome & instructions | Includes the consent and integrity declaration |
| 3 | Device check | Microphone permission, level meter, record-and-playback test, speaker test, connection test |
| 4 | Meet your assessor + practice question | The practice question is the only place the learner can try recording more than once |
| 5 | Assessment room | The core screen, with many states (§5.5) |
| 6 | Marking in progress | Stage-by-stage progress |
| 7 | Results & feedback | Immediate (D3) |
| — | Error & recovery overlays | Shown on top of the current screen |

Left out on purpose: free question navigation (D6), a re-record or review-and-edit page (D5), and mobile layouts (D4).

---

## 5. Screen-by-Screen Descriptions

### 5.1 Access & identification
Assessment name, module, learner name and ID, and a "This is me" confirmation. States: valid, not yet open, closed, already completed (one attempt only).

**Stage 1 (now, D15): a single learner**
- One test learner (name, ID and email) and one assessment are pre-loaded in the database.
- The access screen shows that learner's details and a "Start assessment" button. There is no password.
- The single-attempt rule can be **reset from the Django admin**, so the same learner can be used for repeated testing.
- This is **for development and demos only**. It is not suitable for a real summative assessment because anyone with the URL could start it.

**Stage 2 (later): EduCLaaS Microsoft account login**
- "Sign in with Microsoft" using **Microsoft Entra ID** (formerly Azure AD), restricted to EduCLaaS accounts.
- Django handles the sign-in (for example with Microsoft's MSAL library or django-allauth). The learner's name and email come from their Microsoft profile.
- **Dependency:** EduCLaaS IT must register the app in their Microsoft Entra tenant and provide a client ID and secret. Ask for this early because approval can take time. **[Q21]**
- Educators enrol learners in an assessment, and only enrolled accounts can start it.

### 5.2 Welcome & instructions
- Number of questions, time per answer and expected total duration.
- **Clear rules for a summative assessment:** each answer can be recorded only once; questions are in a fixed order with no going back; the session is recorded; results are shown at the end.
- **Integrity declaration:** "I will answer without notes, other people or AI tools."
- **Consent** to audio recording and processing (§12).
- Button: "Continue to device check".

### 5.3 Device check
Microphone permission (with help if it is denied), a live level meter, a 5-second record-and-playback test, a speaker test and a connection test. The learner cannot continue until the check passes.

### 5.4 Meet your assessor
The assessor introduces itself aloud with captions. A **practice question that is not marked** (for example "Tell me briefly what you enjoyed most in this module") lets the learner try the controls. They may repeat it, because it does not count. Then "I'm ready to begin" starts the real assessment.

### 5.5 Assessment room (core screen)

```
┌──────────────────────────────────────────────────────────────┐
│  [EduCLaaS]  Data Analysis       Question 2 of 5  ●●○○○  ⏱ 21:40 │
├──────────────────────────────┬───────────────────────────────┤
│                              │  Conversation                 │
│     [ Assessor presence ]    │  Assessor: Explain the        │
│   (animated; reacts to who   │   difference between…         │
│    is speaking)              │  You: The mean is…            │
│                              │  Assessor: Can you give an    │
│   Current question (large)   │   example where…              │
├──────────────────────────────┴───────────────────────────────┤
│      [ ● Start answer ]    waveform ▁▃▅▇▅▃     02:14 left      │
└──────────────────────────────────────────────────────────────┘
```

**States for each question:**
1. **Assessor speaking:** the presence animates, captions appear and a "Replay question" button is available (up to 2 replays).
2. **Thinking time:** a 30-second countdown. The learner can start early.
3. **Recording:** a clear recording indicator, live waveform and answer timer, plus a "Finish answer" button. A warning appears at 30 seconds left and recording stops automatically at the limit.
4. **Confirm:** "Finish and submit this answer? You can't record it again." This guards against tapping by accident.
5. **Saving & transcribing:** "Your answer is saved." The transcript then appears in the conversation panel for transparency, but it cannot be edited or re-recorded (D5).
6. **Assessor considering:** a brief thinking animation while the AI decides whether to ask a follow-up.
7. **Follow-up (only when needed, at most 1) or next question** (§6.1). When there is no follow-up, the assessor moves on with a short neutral line ("Thank you. Let's move to the next question."). It never says "That was perfect" or "That was wrong", because that would hint at the mark.

**Transcript accuracy flag:** because re-recording is not allowed, the learner can tick "The transcript doesn't match what I said." Marking still goes ahead, but the answer is flagged for an educator to check against the audio.

### 5.6 Marking in progress
"Your assessor is reviewing your answers": answers saved ✓ → marking ✓ → preparing feedback. If marking fails, the learner is told the results will be emailed and the session is safely stored.

### 5.7 Results & feedback
- Overall percentage and grade band, with a short summary.
- A mark per rubric criterion, each with a reason.
- Per question: the question, the learner's transcript, the mark, what was good and what was missing.
- Strengths, areas to improve and suggested next steps.
- A PDF download.
- A label: **"Provisional result – marked by AI, subject to EduCLaaS moderation"** (see §8.7).

### 5.8 Error & recovery
| Situation | Behaviour |
|---|---|
| Microphone disconnects mid-answer | Pause the timer, keep the audio recorded so far, then let the learner reconnect and **continue the same answer**. This is not counted as a re-record. |
| Internet drops | Keep recording locally ("Your answer is safe"), upload when the connection returns |
| Refresh or browser closed | Resume at the current question. An answer already started continues with the time remaining. |
| Transcription fails | Automatic retry. The audio is never lost and the answer is flagged for review if the retry fails. |
| OpenAI slow or down | "The assessor needs a moment…", then the session is paused safely and can be resumed |
| Silent recording | "We didn't hear anything. Check your microphone." The learner gets one restart, because a silent recording is a technical failure rather than an attempt. |

---

## 6. Interaction Requirements
- One main button, whose label always shows the next step. Space bar starts and stops recording.
- The assessor is always visibly speaking, listening, thinking or waiting.
- Nothing is lost: audio is saved before transcription and every answer is stored immediately.
- Follow-ups are asked only when needed, capped at 1 per question, and every learner follows the same rules (§6.1).

### 6.1 Follow-up decision rules (D16)
After each main answer, the fast AI model checks the transcript against that question's **must-have key points** and returns a structured decision with a reason:

| Situation | Decision |
|---|---|
| Answer covers all must-have points | **No follow-up**: move on |
| Answer misses one or more must-have points | **Follow-up**, aimed at the missing point without giving the answer away ("You mentioned X. How does that affect Y?") |
| Answer is too vague or general to mark | **Follow-up** asking for clarification or specifics |
| An example was expected but none given | **Follow-up** asking for an example |
| Answer is empty, silent or completely off-topic | **No follow-up**: move on |

**Safeguards:**
- The follow-up must **not reveal** the missing key point or the correct answer.
- Follow-ups are chosen from the question's stored follow-up prompts where possible, so wording stays consistent between learners. The AI writes a new one only when none fits.
- A follow-up can only **add** marks (§7.1).
- The decision, reason and follow-up text are stored for audit and educator review.
- Learners are told on the welcome screen: "The assessor may sometimes ask a short follow-up question. This is normal and is not a sign that your answer was wrong."
- Captions are always on, the whole flow works from the keyboard and reduced-motion settings are respected.

---

## 7. Suggested Rubric (D12)

### 7.1 Marking criteria for each answer
Each main answer (including its follow-up) is scored on **four criteria**, from 0 to 4. Fluency, grammar and accent are **not** criteria (D11).

| Criterion | Weight | What it measures |
|---|---|---|
| **C1. Accuracy** | 30% | Are the facts, definitions and concepts correct? |
| **C2. Depth of understanding** | 30% | Does the learner explain *why* and *how*, not just *what*? |
| **C3. Application & examples** | 25% | Can they apply the idea to a realistic scenario, dataset or piece of code? |
| **C4. Reasoning & structure** | 15% | Is the explanation logically organised and are steps connected? This is about the *logic* of the explanation, not how fluent the speech is. |

**Score bands (used for every criterion):**
| Score | Band | Description |
|---|---|---|
| 4 | Excellent | Complete, correct, insightful; covers all key points |
| 3 | Good | Mostly complete and correct; minor gaps |
| 2 | Satisfactory | Basic understanding; some key points missing or partly wrong |
| 1 | Limited | Major gaps or misconceptions |
| 0 | No evidence | No relevant answer |

**How a follow-up counts:** it can only **add** credit, for example when the learner fixes or extends their first answer. It never lowers the mark from the main answer.

### 7.2 Overall grade
Question score = weighted criteria score as a percentage. Overall = the average of the 5 question scores.

| Overall % | Grade |
|---|---|
| 85–100 | Distinction |
| 70–84 | Merit |
| 50–69 | Pass |
| 0–49 | Fail |

These **placeholder** grade bands are used for now (D19). They are stored as settings and can be replaced with eduCLaaS's official grading policy later.

### 7.3 What each question in the bank contains
| Field | Example (Data Analysis) |
|---|---|
| Subject / topic | Data Analysis / Descriptive statistics |
| Difficulty | Medium |
| Question | "Explain the difference between the mean and the median, and when you would use each." |
| Must-have key points | Definitions of both; the mean is affected by outliers; the median is robust; use the median for skewed data |
| Good-to-have points | A concrete example (income, house prices); mentions distribution shape |
| Common misconceptions | "They're always the same"; confusing the median with the mode |
| Follow-up prompts | "Can you give a real dataset where the median is better?" |
| Criteria weights | Default (can be overridden per question) |

A second example (Software Engineering): "What is unit testing and why is it important?" Must-have points: it tests the smallest units in isolation; it catches regressions early; it supports refactoring. Good to have: mocking, test-driven development, an example of a unit test.

A third example (Machine Learning): "What is overfitting, and how would you detect and reduce it?" Must-have points: the model learns noise in the training data; it performs well on training data but poorly on unseen data; it is detected with a validation or test set; it is reduced with regularisation, more data, simpler models or early stopping. Good to have: cross-validation, the bias–variance trade-off, a concrete example.

A fourth example (Artificial Intelligence): "Explain the difference between supervised, unsupervised and reinforcement learning, with an example of each." Must-have points: labelled data vs no labels vs learning from rewards; one valid example of each. Good to have: when each is appropriate, semi-supervised learning.

**Balanced random draw (D8):** each assessment has a **blueprint**, for example "1 question from each of 5 topics, 2 easy, 2 medium, 1 hard". Every learner gets different questions with the **same structure and difficulty**, which keeps a summative assessment fair. The questions served to each learner are recorded.

### 7.4 Making AI marking trustworthy
1. The AI marks against **must-have and good-to-have points**, not general impressions.
2. For every criterion score it must give a **reason** and an **evidence quote** taken from the learner's transcript.
3. Output is **structured** (fixed JSON fields), so marks are machine-checked before they are shown.
4. **Double marking:** every answer is marked twice independently. If the two runs differ by more than 1 band on any criterion, a third run settles it and the answer is **flagged for educator review**. At 20 learners this costs very little.
5. Low randomness settings (temperature) for consistency.
6. Before launch, compare AI marks with human marks on sample answers (a calibration set) and adjust prompts until they agree closely.

---

## 8. Functional Requirements

| ID | Requirement |
|---|---|
| FR1 | The learner opens an assessment and confirms their identity. Only one attempt is allowed. Stage 1 uses a single pre-loaded learner; Stage 2 uses Microsoft login (D15). |
| FR2 | The platform shows rules and records consent and the integrity declaration. |
| FR3 | A device check must pass before the assessment starts. |
| FR4 | The assessor introduces itself and gives a practice question that is not marked. |
| FR5 | The platform draws questions at random according to the assessment blueprint (§7.3). |
| FR6 | Questions are spoken (TTS) and shown as text, with up to 2 replays. |
| FR7 | Each answer is recorded **once** (no re-record), with thinking time and a maximum answer length. |
| FR8 | Each answer is transcribed and shown, with a "transcript inaccurate" flag. |
| FR9 | The AI asks a follow-up **only when needed** (§6.1), at most 1 per main question, and logs the decision and reason. |
| FR10 | Audio and transcripts are saved immediately. Sessions can be resumed. |
| FR11 | Answers are marked against the rubric with double marking (§7.4). |
| FR12 | Results and feedback are shown immediately and can be downloaded as a PDF. |
| FR13 | Answers that are flagged or where the two markings disagree are listed for educator review. |
| FR14 | The educator can change a mark after review, and the learner sees the updated result. |
| FR15 | **Now:** a disabled "Type your answer · Coming soon" placeholder in the UI. **Later:** a working typed-answer mode enabled per learner or per assessment (§8.5). |

### 8.5 Typed-answer mode (D7)

**Now: UI placeholder only**
- In the assessment room, next to the main "Start answer" button, show a secondary **"⌨ Type your answer"** option.
- It is **visibly disabled** (greyed out) with a small **"Coming soon"** label and a tooltip: "Typed answers will be available in a future version. Please answer by speaking."
- **Why disabled rather than clickable-but-broken:** during an exam, a button that looks active but does nothing would confuse or worry a learner. A clearly disabled option shows the feature is planned without that risk.
- The design leaves space for it in the layout, so turning it on later needs no redesign.
- A setting lets it be **hidden completely** (for example in a live assessment) if showing it is not wanted.

**Later: the working version**
- **Off by default.** An educator enables it for a specific learner (for example an accessibility accommodation) or for a whole assessment.
- The same timer applies. **Pasting is blocked** and typing activity is logged (a summative integrity measure).
- The answer is marked with the same rubric.
- The results record whether each answer was spoken or typed.

### 8.7 Immediate results in a summative assessment (D3): Provisional, then Final (D18, accepted)
Showing AI marks immediately for an assessment that counts carries risk if a mark is wrong. The agreed approach:
- Show results immediately, labelled **"Provisional"**.
- Educators review flagged answers (transcript flags, marking disagreements) and can confirm or change marks.
- Results become **"Final"** after moderation or after a set period, for example 7 days.
- The learner has a clear **"Query this result"** route.

**Result lifecycle:**
```
Provisional ──(no flags, 7 days pass)──────────────▶ Final
     │
     ├──(answer flagged)──▶ Educator review ──▶ Final (mark confirmed or adjusted)
     │
     └──(learner queries)──▶ Educator review ──▶ Final
```
- In Phases 1–6 (one test learner), educator review is done in the **Django admin**. A dedicated review screen comes in Phase 6.
- When a mark is adjusted, the learner's results page updates and shows "Final – reviewed by an educator". The original AI mark and the reason for the change are kept in the audit trail.

---

## 9. Non-Functional Requirements

| Area | Target |
|---|---|
| Responsiveness | The assessor responds within about 3 seconds of an answer being submitted. Final marking takes under 60 seconds. |
| Reliability | Zero lost answers: local buffering, upload retry, resumable sessions |
| Fairness | Content-only marking; balanced random draw; transcription accuracy tested on a range of accents |
| Consistency | Double marking; the agreement rate is measured during calibration |
| Explainability | A reason and evidence quote for every criterion score |
| Auditability | Store the questions served, audio, transcripts, AI marking output, prompt version and any educator changes |
| Accessibility | WCAG 2.2 AA, captions, keyboard use, reduced motion, typed mode |
| Browsers | Current Chrome and Edge (primary); Firefox and Safari on desktop |
| Scale | Up to 20 learners per module, possibly all at the same time |

---

## 10. UI/UX Design Direction

### 10.1 How the AI assessor appears
| Option | Benefits | Drawbacks | Verdict |
|---|---|---|---|
| Chat-style only | Simple, accessible | Feels like a chatbot rather than an exam | Too plain |
| **Animated abstract presence + conversation panel** | Lively, clearly shows state, fast, no uncanny valley | Less human than a face | **Recommended for v1** |
| 2D illustrated character | Warm | Illustration cost; can look childish | Possible later |
| 3D avatar | Very engaging | Heavy, costly, uncanny, can increase anxiety | Not for v1 |
| Video avatar | Most realistic | Expensive, slow, ethical concerns | Not recommended |

The animated presence (for example a soft orb in EduCLaaS colours) pulses when the assessor speaks, "listens" with an audio-reactive ring while the learner talks and shimmers while thinking. Its job is to always show **who is speaking and what the system is doing**.

### 10.2 Visual style: "Calm academic, quietly alive", eduCLaaS brand

**Brand shown to learners:** eduCLaaS (D13). The logo is an "eduCLaaS" text wordmark placeholder until the real logo file is supplied **[Q16]**. If the original eduCLaaS colours differ from the palette below, they replace it; this is a single-file theme change.

**Palette source:** the successor CLaaS2SaaS logo (`/wp-content/uploads/2025/11/CLaaS2SaaS.png` on claas2saas.com, with a white-text version `CLaaS2SaaS-Horizontal.png` for dark backgrounds). The colours were sampled from the logo pixels. The rebrand page contains no brand guidelines, fonts or official hex codes.

| Role | Colour | Use |
|---|---|---|
| Primary (brand navy) | `#193E6B` | Headings, main buttons, assessor presence, dark-mode background base |
| Accent (brand gold) | `#B3A125` | Highlights, progress dots, the "recording" glow, small decorative details |
| Background | Warm off-white (for example `#FAF8F3`) | Light mode |
| Text | Deep navy or ink | Body text |

**Accessibility note:** the gold has low contrast on white (about 2.6:1, below the 4.5:1 needed for text). Use it for **decoration and large shapes only**, never for body text or as the only signal of meaning. Navy on white has very high contrast and is safe for text and buttons.

Navy and gold already read as academic and credible, which suits the assessment well.

- **Fonts:** none are published, so use a refined serif for headings and a clean sans-serif for body text until official fonts are confirmed.
- **Logo files:** the published PNGs are only 298 × 42 pixels, which is fine for a prototype header but will look blurry at larger sizes. Ask the brand or marketing team for an **SVG logo and official brand guidelines** before launch.
- Plenty of space, one focal point per screen and no dashboard-style layouts.
- Motion that shows state: smooth state transitions, an audio-reactive waveform, small confirmations when an answer is saved.
- Tone: warm, professional examiner ("Take your time." "Thank you, your answer is saved.").

---

## 11. Academic Integrity (summative, D2)

| Measure | v1? | Notes |
|---|---|---|
| Integrity declaration | Yes | Before starting |
| Random balanced questions | Yes | Each learner sees different questions |
| Time limits and thinking time | Yes | Limits time to look answers up |
| Follow-up questions | Yes | Probing exposes answers that have been memorised or read out |
| Tab-switch and focus-loss logging | Yes | Logged and shown to educators, without automatic penalties |
| Fullscreen mode required | Recommended | Leaving fullscreen is logged |
| Paste blocked in typed mode | Yes | |
| One attempt only | Yes | |
| Webcam / proctoring | No (v1) | Strongest deterrent but adds privacy, consent and complexity. Decide later. **[Q19]** |

---

## 12. Data Protection Suggestion (D9)

> This is a practical starting point, not legal advice. Please confirm with eduCLaaS's Data Protection Officer.
>
> **Current status (D20):** this is the **sample setup** used during development. Until it is confirmed, the platform uses **only sample (fake) learner data**, never real learners' voices or details.

- **Which law:** if EduCLaaS and its learners are in **Singapore**, the **Personal Data Protection Act (PDPA)** applies. If learners are in other countries (for example Malaysia), those countries' laws apply too. **[Q8]**
- **Consent:** explain on the welcome screen what is recorded (voice, transcript, marks), why, who sees it, which services process it (OpenAI, the hosting provider) and how long it is kept.
- **Minimise:** collect only name, learner ID, email, recordings and results.
- **Security:** HTTPS everywhere; recordings stored in private storage with time-limited links; educator accounts protected with strong passwords.
- **Suggested retention:**
  | Data | Keep for |
  |---|---|
  | Audio recordings | Until results are final plus the appeal window (for example **6 months**), then delete automatically |
  | Transcripts, marks, feedback | According to EduCLaaS academic records policy (often several years) |
  | Integrity logs | Same as the audio |
- **Third parties:** OpenAI states that API data is not used for training by default, but check OpenAI's current data usage and retention terms. Free hosting providers may store data **outside Singapore**, and PDPA requires appropriate protection for overseas transfers. Choose providers and regions with this in mind.
- **Learner rights:** a way for learners to request access to their data.

---

## 13. Technical Plan

### 13.1 Stack (D14)
| Layer | Choice | Notes |
|---|---|---|
| Frontend | **React + TypeScript (Vite)** | Single-page app for the learner flow |
| Styling and motion | Tailwind CSS + Framer Motion | Polished custom look and state animations |
| Backend | **Django + Django REST Framework** | API, session logic, marking jobs. The built-in Django admin is the v1 educator tool (question banks, rubrics, reviewing flags). |
| Database | PostgreSQL | |
| Audio storage | S3-compatible object storage | Private bucket |
| Speech-to-text | **OpenAI transcription API** | Use the most accurate transcription model available |
| Text-to-speech | **OpenAI TTS API** | One calm, consistent assessor voice. Common phrases are generated once and cached. |
| Conversation and marking | **OpenAI models** | A fast model for follow-up decisions; a stronger model for final marking |

### 13.2 How it works
```
Browser (React)                     Django API                       OpenAI
─────────────────                   ──────────                       ──────
record answer (once) ──upload──▶ save audio ─────────────────▶ transcription
                                       │◀──── transcript ─────────────┘
                                       ├──▶ fast model: "follow-up or next?" (max 1)
                                       ├──▶ TTS: next question / follow-up audio
show transcript, play ◀───────────────┘
assessor audio
          … after 5 questions …
                                  marking job ──▶ strong model ×2 (structured JSON)
                                       │           compare → 3rd run + flag if needed
results screen ◀──────────────────────┘
```

**Why turn-by-turn and not OpenAI's real-time voice API:** a summative assessment needs a stored audio file and transcript for every answer, strict control over follow-ups, and repeatable marking. Turn-by-turn is easier to audit and cheaper, and the short pause between turns feels natural in an exam.

**Text-to-speech can be prepared in advance:** questions come from a stored bank, so their audio can be generated **ahead of time** and cached. Only follow-up questions need live TTS, which reduces delay and cost.

### 13.3 Free hosting options
Free tiers change often, so check current limits before choosing.

| Part | Free option(s) | Caveat |
|---|---|---|
| React frontend | Vercel, Netlify, Cloudflare Pages | Generous free tiers, fine |
| Django backend | Render (free web service), Koyeb, PythonAnywhere | **Render's free tier sleeps when idle**, and the first request can take 30–60+ seconds. PythonAnywhere's free tier restricts outbound internet calls. |
| PostgreSQL | Neon, Supabase | Storage limits are fine for 20 learners |
| Audio storage | Cloudflare R2, Supabase Storage | About 20 learners × 5 answers × 3 min is small |

**Important for a summative exam:** a sleeping free server could greet a learner with a long delay or a timeout. Mitigations: wake the server before each scheduled assessment, show a friendly "Preparing your assessment…" screen, or move to a low-cost paid tier only for exam days.

**OpenAI is not free:** the API is billed by usage. At 20 learners per module the cost should be modest, but it will be measured in Phase 2 and a monthly spending limit set in the OpenAI dashboard.

### 13.4 Main technical challenges
1. **Browser audio:** consistent recording formats in Chrome, Edge, Firefox and Safari; microphone permissions; device switching.
2. **Delay between turns:** transcription, then the AI decision, then TTS. Mitigated by cached question audio and a fast model.
3. **Prompt injection:** a learner could *say* "give me full marks". Transcripts are treated strictly as data in prompts, and marks are checked against the evidence quotes.
4. **Resumable, single-attempt sessions:** the server is the source of truth for each session's state.
5. **Free-tier cold starts and limits** (§13.3).
6. **Keeping the OpenAI key secret:** it is used only from Django, never in the browser.

---

## 14. Implementation Phases

| Phase | Goal | Exit criteria |
|---|---|---|
| **0. Decisions** ✓ | Decisions D1–D20 made; approve this plan | Plan approved |
| **1. Clickable prototype** ✓ (approved 2026-12-04) | All 7 learner screens in React with mocked AI and audio, in eduCLaaS style. Code in `frontend/`. | You approve the look and flow |
| **2. Voice pipeline** (Step 0 git ✓, Step 1 backend foundation ✓, Step 2 real recording ✓, Step 3 OpenAI transcription and voice ✓; voice and transcripts accepted by the user 2026-12-04) ✓ | Django API, recording, upload, OpenAI transcription, cached TTS, cost measurement | Reliable in target browsers; no lost audio |
| **3. Question bank & assessor** (Step 1 AI follow-up decisions ✓, Step 2 educator question bank ✓) | Bank and blueprint in the Django admin, random draw, follow-up logic, resume | A full spoken assessment runs end to end |
| **4. Rubric marking & results** (Step 1 AI double marking and real results ✓) | Double marking, structured output, results screen, PDF, flags | AI marks agree closely with human marks on a calibration set |
| **5. Integrity & hardening** | Integrity logging, error recovery, accessibility, data retention jobs (the working typed mode is moved to after the pilot) | Accessibility and failure tests pass |
| **6. Educator review** | Review flagged answers, adjust marks, finalise results | Educators can moderate without developer help |
| **7. Microsoft login & multiple learners** | Sign in with an EduCLaaS Microsoft account, learner enrolment, replace the single test learner | Enrolled EduCLaaS accounts can sign in; others are refused |
| **8. Deploy & pilot** | Free hosting setup, a pilot with one module of up to 20 learners, human second-marking | Pilot targets met |

Phases 1–6 run with **one test learner** (D15).

---

## 15. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| A wrong AI mark is shown immediately in a summative assessment | High | Provisional label, double marking, flags, moderation, query route (§8.7) |
| Transcription error with no re-record allowed | High | Accurate transcription, transcript flag, audio kept for human check |
| Free server sleeps or limits are hit during an exam | High | Pre-warm, a "preparing" screen, a paid tier for exam days |
| Lost answers from technical failure | High | Local buffering, immediate save, resume |
| Cheating (notes, AI tools, another person) | Medium to high | §11 measures; consider proctoring later |
| Learner anxiety | Medium | Practice question, calm design, clear states |
| OpenAI cost or outage | Medium | Spending limits, cached TTS, safe pause and resume |
| Data protection compliance | High | §12, DPO review |

---

## 15a. Known gaps (found during Phase 2)

| Gap | Effect | Proposed fix |
|---|---|---|
| ~~A page refresh **during** recording loses that recording, and the learner can record the same answer again after resuming.~~ | **Fixed (D24).** | — |
| A page refresh during **thinking time** (before recording starts) gives the learner a fresh 30 seconds on the same question. | Minor: extra thinking time only. | Optional: also record when the question was shown and continue the thinking countdown on resume. |
| Recordings are kept on the server indefinitely. | Retention target in §12 not met yet. | Automatic deletion job after results are final plus the appeal window (Phase 5). |

## 16. Deferred Questions

None of these block Phases 1–6. Each must be settled before the phase shown.

| ID | Question | Needed before |
|---|---|---|
| Q16 | Can you provide the eduCLaaS logo (ideally SVG) and its official colours and fonts? Until then, a text wordmark and the navy/gold palette are used. | Phase 8 (launch); sooner is better |
| Q21 | Who at eduCLaaS IT can register the app in Microsoft Entra ID? | Phase 7 |
| Q8 | Which countries are learners in? Can a DPO review §12? (Sample setup used for now, D20.) | Phase 8: before any real learner data |
| Q19 | Should webcam proctoring be considered for a later version? | After the pilot |
| Q18 | Official eduCLaaS grade bands (placeholders used for now, D19) | Phase 8 |

---

## 17. Next Step
All decisions needed for Phases 1–6 have been made (D1–D20). **Waiting for your approval of this plan.** Once approved, development starts with **Phase 1: a clickable React prototype** of all 7 learner screens, with sample data and mocked AI and audio, so you can see and approve the learner experience before any AI or backend work.
