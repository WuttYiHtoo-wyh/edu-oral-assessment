// Data loaded once from GET /api/current/ and shared with every screen.

import { createContext, useContext } from 'react'
import type { CurrentData, Learner } from './api'

/** App data once a learner is known (after demo guest sign-in, when that is on). */
export type SignedInData = CurrentData & { learner: Learner }

export const AppDataContext = createContext<SignedInData | null>(null)

export function useAppData(): SignedInData {
  const data = useContext(AppDataContext)
  if (!data) throw new Error('useAppData must be used after the app data has loaded')
  return data
}
