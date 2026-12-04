// Client for the Django API (backend/assessments/urls.py).
// In development, Vite proxies /api to http://127.0.0.1:8000 (vite.config.ts).

import type { PendingAnswer } from './pendingStore'
import { demoLearner } from './demoLearner'
import { extensionFor } from './recorder'

export type Learner = { id: string; name: string; email: string }

export type AssessmentSettings = {
  code: string
  title: string
  module: string
  type: string
  isOpen: boolean
  questionCount: number
  thinkingSeconds: number
  answerSeconds: number
  followUpSeconds: number
  totalMinutes: number
  replaysPerQuestion: number
  typedAnswersEnabled: boolean
}

export type CriterionId = string
export type Criterion = { id: CriterionId; name: string; weight: number; description: string }

/** The assessor's fixed lines (backend/assessments/script.py), so spoken and cached text always match. */
export type AssessorScript = {
  intro: string[]
  practiceQuestion: string
  begin: string
  nextQuestion: string[] // index i is spoken before question i + 1
  welcomeBack: string[]
  interrupted: string[]
  closing: string
  speakerTest: string
}

export type CurrentData = {
  learner: Learner | null // null = demo guest sign-in is on and this browser has not signed in yet
  demoSignin: boolean
  assessment: AssessmentSettings
  criteria: Criterion[]
  session: { id: number; status: 'in_progress' | 'completed' } | null
  script: AssessorScript
  voice: 'openai' | 'browser'
}

export type AnswerData = {
  id: number
  isFollowUp: boolean
  transcript: string
  flagged: boolean
  interrupted: boolean
  transcriptionStatus: 'ok' | 'failed' | 'none' | 'mock'
  hasAudio: boolean
}

export type SessionQuestion = {
  index: number
  code: string
  subject: string
  topic: string
  text: string
  followUpText: string | null
  answers: AnswerData[]
}

export type SessionState = {
  id: number
  status: 'in_progress' | 'completed'
  elapsedSeconds: number
  questions: SessionQuestion[]
  // interruptedRemainingSeconds is set when the current answer was started but never submitted.
  position: { index: number; isFollowUp: boolean; interruptedRemainingSeconds: number | null } | null
}

export type NextStep =
  | { type: 'follow_up'; index: number; text: string }
  | { type: 'question'; index: number }
  | { type: 'complete' }

export type ResultQuestion = {
  index: number
  code: string
  subject: string
  topic: string
  text: string
  answer: string
  followUp: { text: string; answer: string } | null
  scores: Record<CriterionId, number>
  percent: number
  good: string
  missing: string
  needsReview: boolean
}

export type ResultData = {
  status: 'provisional' | 'final'
  overallPercent: number
  grade: string
  summary: string
  strengths: string[]
  improvements: string[]
  nextSteps: string[]
  markedBy: string
  createdAt: string
  flaggedCount: number
  reviewCount: number // answers flagged for educator review (marking disagreement, transcript issues…)
  interruptedCount: number
  questions: ResultQuestion[]
}

export class ApiError extends Error {
  status: number
  fields: Record<string, string>
  constructor(message: string, status: number, fields: Record<string, string> = {}) {
    super(message)
    this.status = status
    this.fields = fields
  }
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    // FormData bodies (uploads) set their own multipart Content-Type.
    const json = !(init?.body instanceof FormData)
    const demoId = demoLearner.id()
    res = await fetch(`/api${path}`, {
      ...init,
      headers: {
        ...(json ? { 'Content-Type': 'application/json' } : {}),
        ...(demoId ? { 'X-Demo-Learner': demoId } : {}),
        ...(init?.headers ?? {}),
      },
    })
  } catch {
    throw new ApiError('We couldn’t reach the assessment server. Check your connection and try again.', 0)
  }
  if (res.status === 204) return undefined as T
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    const fallback =
      res.status >= 500 && res.status !== 503
        ? 'The assessment server isn’t responding. Is the backend running?'
        : `Request failed (${res.status}).`
    const b = body as { detail?: string; errors?: Record<string, string> }
    throw new ApiError(b.detail ?? fallback, res.status, b.errors ?? {})
  }
  return body as T
}

const post = <T>(path: string, data?: unknown) =>
  request<T>(path, { method: 'POST', body: data === undefined ? undefined : JSON.stringify(data) })

export const api = {
  current: () => request<CurrentData>('/current/'),
  startSession: (consent: boolean, integrity: boolean) => post<SessionState>('/sessions/', { consent, integrity }),
  submitAnswer: (p: PendingAnswer) => {
    const form = new FormData()
    form.append('index', String(p.index))
    form.append('isFollowUp', String(p.isFollowUp))
    form.append('clientId', p.clientId)
    form.append('durationMs', String(p.durationMs))
    form.append('mimeType', p.mimeType)
    if (p.blob) form.append('audio', p.blob, `answer.${extensionFor(p.mimeType)}`)
    return request<{ answer: AnswerData; next: NextStep }>(`/sessions/${p.sessionId}/answers/`, {
      method: 'POST',
      body: form,
    })
  },
  practiceTranscribe: (blob: Blob | null, mimeType: string) => {
    const form = new FormData()
    if (blob) form.append('audio', blob, `practice.${extensionFor(mimeType)}`)
    return request<{ transcript: string; mock: boolean }>('/practice/transcribe/', { method: 'POST', body: form })
  },
  recordingStarted: (sessionId: number, index: number, isFollowUp: boolean) =>
    post<{ remainingSeconds: number; interrupted: boolean }>(`/sessions/${sessionId}/recording-started/`, {
      index,
      isFollowUp,
    }),
  flagAnswer: (answerId: number, flagged: boolean) =>
    request<AnswerData>(`/answers/${answerId}/`, { method: 'PATCH', body: JSON.stringify({ flagged }) }),
  complete: (sessionId: number) => post<ResultData>(`/sessions/${sessionId}/complete/`),
  result: (sessionId: number) => request<ResultData>(`/sessions/${sessionId}/result/`),
  devReset: () => post<{ reset: boolean }>('/dev/reset/'),
  demoSignin: (name: string) => post<{ learnerId: string; name: string }>('/demo/signin/', { name }),
  clearDemoLearners: () => post<{ deleted: number }>('/dev/demo-learners/clear/'),
}
