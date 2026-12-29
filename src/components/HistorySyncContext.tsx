import { createContext, useContext } from 'react'

export interface HistoryProgress {
  completed: number
  total: number
  label: string
}

export interface HistorySyncState {
  historyReady: boolean
  currentPeriod: string
  historyProgress: HistoryProgress | null
}

export const HistorySyncContext = createContext<HistorySyncState>({
  historyReady: true,
  currentPeriod: '',
  historyProgress: null,
})

export function useHistorySync() {
  return useContext(HistorySyncContext)
}
