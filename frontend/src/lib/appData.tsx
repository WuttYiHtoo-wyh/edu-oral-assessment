// Data loaded once from GET /api/current/ and shared with every screen.

import { createContext, useContext } from 'react'
import type { CurrentData } from './api'

export const AppDataContext = createContext<CurrentData | null>(null)

export function useAppData(): CurrentData {
  const data = useContext(AppDataContext)
  if (!data) throw new Error('useAppData must be used after the app data has loaded')
  return data
}
