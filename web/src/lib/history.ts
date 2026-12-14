import type { Brief, PostingRef } from '../types'

export interface SavedBrief {
  id: string
  savedAt: number
  brief: Brief
  markdown: string
  postings: Record<string, PostingRef>
}

const KEY = 'scout-briefs'
const MAX = 6

export function loadHistory(): SavedBrief[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as SavedBrief[]
  } catch {
    return []
  }
}

/** Keep the newest briefs in this browser; drop the oldest if storage is full. */
export function saveHistory(list: SavedBrief[]) {
  for (let n = Math.min(list.length, MAX); n > 0; n--) {
    try {
      localStorage.setItem(KEY, JSON.stringify(list.slice(0, n)))
      return
    } catch {
      /* quota: try fewer */
    }
  }
}
