// Client for the educator API (backend/assessments/educator_views.py). No login yet: DEBUG only (plan.md D29).

import { request } from '../lib/api'

export type Difficulty = 'Easy' | 'Medium' | 'Hard'
export const DIFFICULTIES: Difficulty[] = ['Easy', 'Medium', 'Hard']

export type BankQuestion = {
  id: number
  code: string
  subject: string
  topic: string
  difficulty: Difficulty
  text: string
  mustHavePoints: string[]
  goodToHavePoints: string[]
  misconceptions: string[]
  followUpPrompt: string
  isActive: boolean
  timesDrawn: number
  voiceReady?: boolean
}

export type QuestionDraft = Omit<BankQuestion, 'id' | 'timesDrawn' | 'voiceReady'>

export type EducatorAssessment = {
  code: string
  title: string
  module: string
  questionCount: number
  easyCount: number
  mediumCount: number
  hardCount: number
  distinctTopics: boolean
  bank: {
    total: number
    active: number
    byDifficulty: Record<Difficulty, number>
    topics: string[]
    subjects: string[]
    problems: string[]
    warnings: string[]
  }
  aiEnabled: boolean
}

export type TryResult = {
  followUp: {
    ask: boolean
    text: string
    situation: string
    reason: string
    points: { point: string; covered: boolean; evidence: string }[]
  }
  marks: {
    scores: Record<string, number>
    percent: number
    good: string
    missing: string
    needsReview: boolean
    reviewReasons: string[]
    criteria: Record<string, { reason: string; evidence: string }>
    includesFollowUp: boolean
  }
}

export type ImportResult = {
  rows: { row: number; code: string; text: string; difficulty: string; action: 'create' | 'update' | 'unchanged'; errors: string[] }[]
  counts: { create: number; update: number; unchanged: number }
  errorCount: number
  saved: number
  committed: boolean
}

/** Error from the server with per-field messages (400 responses). */
export type FieldErrors = Partial<Record<keyof QuestionDraft, string>>

const json = (method: string, data?: unknown): RequestInit => ({ method, body: data === undefined ? undefined : JSON.stringify(data) })

export const educatorApi = {
  assessment: () => request<EducatorAssessment>('/educator/assessment/'),
  saveDrawRules: (rules: Partial<Pick<EducatorAssessment, 'questionCount' | 'easyCount' | 'mediumCount' | 'hardCount' | 'distinctTopics'>>) =>
    request<EducatorAssessment>('/educator/assessment/', json('PATCH', rules)),
  questions: () => request<BankQuestion[]>('/educator/questions/'),
  create: (q: QuestionDraft) => request<BankQuestion>('/educator/questions/', json('POST', q)),
  update: (id: number, q: Partial<QuestionDraft>) => request<BankQuestion>(`/educator/questions/${id}/`, json('PATCH', q)),
  remove: (id: number) => request<unknown>(`/educator/questions/${id}/`, { method: 'DELETE' }),
  tryIt: (question: QuestionDraft, answer: string, followUpAnswer: string) =>
    request<TryResult>('/educator/try/', json('POST', { question, answer, followUpAnswer })),
  importFile: (file: File, commit: boolean) => {
    const form = new FormData()
    form.append('file', file)
    form.append('commit', String(commit))
    return request<ImportResult>('/educator/import/', { method: 'POST', body: form })
  },
  templateUrl: '/api/educator/import/template/',
}
