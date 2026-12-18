import type { KpiKey, ScorecardCategory } from './playbook'

export type KpiValues = Record<KpiKey, number>

export interface BaselineRow extends KpiValues {
  Branch: string
  Region: string
  Headcount: number
}

export interface KpiRow extends KpiValues {
  Branch: string
  Month: string // YYYY-MM
}

export interface ScorecardRow {
  Branch: string
  Month: string
  scores: Record<ScorecardCategory, number>
}

export interface Dataset {
  baseline: BaselineRow[]
  kpis: KpiRow[]
  scorecard: ScorecardRow[]
  /** Where the data came from, shown in the header. */
  source: 'sample' | 'uploaded'
  updatedAt: string
}
