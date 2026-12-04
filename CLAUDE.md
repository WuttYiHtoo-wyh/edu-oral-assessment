# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

AI Online Assessor for eduCLaaS: a summative, spoken (oral) assessment where an AI assessor asks module questions aloud, the learner answers by voice, and answers are marked against a rubric. **`plan.md` is the source of truth** for product decisions (logged as D1, D2, …), screen designs (§5), rubric (§7) and phases (§14). Check it before changing behaviour, and record new decisions there.

Working rules agreed with the user:
- Ask clarification questions **one at a time**, in plain language.
- Learner experience comes before admin features.
- Don't move to the next phase without the user's approval of the current one.

## Status

Phase 1 (clickable prototype) is in `frontend/`. AI, transcription and TTS are **mocked**; there is no backend yet. Planned stack for later phases: Django + DRF backend, PostgreSQL, OpenAI API (transcription, TTS, LLM), free hosting.

## Commands (run in `frontend/`)

```
npm install
npm run dev       # Vite dev server, http://localhost:5173
npm run build     # tsc -b type-check + production build
npm run lint      # oxlint
```

There is no test suite yet.

## Frontend architecture

React 19 + TypeScript (Vite), Tailwind CSS v4 (via `@tailwindcss/vite`, no tailwind.config), Motion (`motion/react`) for animation. No router: `App.tsx` holds a `screen` state and switches between the 7 screens in `src/screens/` (access → welcome → device → meet → room → marking → results).

- `src/index.css`: the `@theme` block is the whole brand theme (navy `#193E6B`, gold `#B3A125` from the logo). Gold fails text contrast on white, so use `gold-700` for gold text.
- `src/data/mock.ts`: all sample data (learner, assessment settings, questions with mock answers, follow-ups and rubric scores). Later replaced by the Django API.
- `src/lib/mic.tsx`: `MicProvider` requests the microphone once (on the device check) and shares the stream. `useLevel('mic' | 'synthetic' | 'off')` drives the orb and waveforms, simulating levels when there is no microphone.
- `src/lib/speech.ts`: the assessor voice uses browser `speechSynthesis` as a stand-in for OpenAI TTS. `speak()` always resolves (it falls back to the estimated reading time) so flows never stall.
- `src/screens/AssessmentRoom.tsx`: the core state machine: `speaking → thinking → recording → transcribing → considering → (follow-up | next question | closing)`. Async steps run in effects keyed on `phase` with cancellation, so they are safe under StrictMode. `ControlBar` is remounted per phase (React `key`) so its `useCountdown` timer restarts cleanly.
- Design direction is the immersive "exam studio" (plan.md D21): `PageShell tone="dark"` on every screen. The `@media print` block in `index.css` turns the results page back into a light document for the PDF. PageShell provides `ToneContext`, so `Card`, `Checkbox` and `Eyebrow` adapt automatically; buttons on dark pages use the `gold` (main action), `light`, `onDark` and `ghostDark` variants.
- `src/components/AssessorOrb.tsx`: the assessor presence, a fluid blob drawn on `<canvas>` (states idle, speaking, listening, thinking). Props are read through a ref, so the animation loop isn't restarted on every level update.
- `src/components/SpokenText.tsx` + the `onWord` callback of `speak()`: word-by-word captions. `RecordButton.tsx`: the morphing record button with a circular timer ring.
- `src/components/PrototypePanel.tsx`: a review-only tool for jumping between screens, simulating errors and muting the voice. Remove it before production.

Key product rules reflected in the UI: one recording per answer (no re-record), fixed question order, at most one follow-up and only when needed, results shown as "Provisional", and typed answers shown as a disabled "Coming soon" placeholder.
