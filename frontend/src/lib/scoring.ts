import { criteria, gradeBands, questions, type CriterionId, type Question } from '../data/mock'

/** Weighted rubric score for one question, as a percentage (plan.md §7.2). */
export function questionPercent(scores: Record<CriterionId, number>): number {
  return criteria.reduce((sum, c) => sum + (scores[c.id] / 4) * c.weight, 0)
}

export function overallPercent(qs: Question[] = questions): number {
  return qs.reduce((sum, q) => sum + questionPercent(q.scores), 0) / qs.length
}

export function gradeFor(percent: number): string {
  return gradeBands.find((b) => percent >= b.min)?.label ?? 'Fail'
}

/** Average score (0–4) per criterion across all questions. */
export function criterionAverages(qs: Question[] = questions): Record<CriterionId, number> {
  const out = {} as Record<CriterionId, number>
  for (const c of criteria) {
    out[c.id] = qs.reduce((sum, q) => sum + q.scores[c.id], 0) / qs.length
  }
  return out
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
