export type Confidence = 'High' | 'Medium' | 'Low'
export type Outlook = 'Favourable' | 'Competitive' | 'Hard to fill'

export interface Insight {
  text: string
  basis: string
  confidence: Confidence
  posting_count: number
  evidence_ids: string[]
}

export interface SalaryBand {
  currency: string
  period: string
  p25: number | null
  median: number | null
  p75: number | null
  disclosed_count: number
  note: string
}

export interface RunNotes {
  questions_and_answers: { question: string; answer: string }[]
  assumptions: string[]
  search_plan: Partial<SearchPlan>
  broaden_steps: string[]
  postings_fetched: number
  postings_analysed: number
  salary_audit: Record<string, number>
  skills_dropped_ungrounded: number
  api_errors: string[]
  llm_notes: string[]
}

export interface Brief {
  role: string
  location: string
  summary: string
  insights: Insight[]
  recommendations: { job_title: string; salary_band: SalaryBand; top_skills: string[] }
  hiring_outlook: { label: Outlook; reason: string; score: number; signals: Record<string, number | string> }
  run_notes: RunNotes
}

export interface SearchPlan {
  title_variants: string[]
  location: string
  country_code: string
  max_days_old: number
  target_postings: number
  seniority: string | null
  rationale: string
}

export interface ClarifyQuestion {
  question: string
  options: string[]
}

export type Pause =
  | { type: 'clarify'; reason: string; questions: ClarifyQuestion[] }
  | { type: 'approve_plan'; plan: SearchPlan }

export interface PostingRef {
  title: string
  company: string
  location: string
  url: string
}

export type AgentEvent =
  | { type: 'thread'; thread_id: string }
  | { type: 'node'; node: string; detail: string }
  | { type: 'interrupt'; payload: Pause }
  | { type: 'done'; brief: Brief; markdown: string; postings: Record<string, PostingRef> }
  | { type: 'error'; message: string }

export interface TraceStep {
  node: string
  detail: string
}
