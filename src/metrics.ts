import {
  KPI_RULES, SCORECARD_CATEGORIES, SCORECARD_GOOD, SCORECARD_WARN, SCORE_WEIGHTS,
  type KpiKey, type KpiRule, type ScorecardCategory, type Status,
} from './playbook'
import type { BaselineRow, Dataset, KpiRow } from './types'

export interface KpiResult {
  rule: KpiRule
  value: number | null
  target: number
  baseline: number | null
  previous: number | null
  status: Status | null
}

export interface BranchMonth {
  branch: string
  region: string
  month: string
  kpis: KpiResult[]
  scorecard: { category: ScorecardCategory; score: number | null; status: Status | null }[]
  scorecardAvg: number | null
  score: number | null
  counts: Record<Status, number>
}

export function targetFor(rule: KpiRule, base: BaselineRow | undefined): number {
  if (rule.target !== 'baseline') return rule.target
  const b = base?.[rule.key] ?? 0
  return b * (1 + (rule.upliftVsBaseline ?? 0))
}

export function statusFor(rule: KpiRule, value: number, target: number): Status {
  const band = rule.target === 'baseline' ? Math.abs(target) * rule.amberBand : rule.amberBand
  const gap = rule.higherIsBetter ? value - target : target - value // >= 0 means on target
  if (gap >= 0) return 'good'
  if (gap >= -band) return 'warning'
  return 'critical'
}

export function scorecardStatus(score: number): Status {
  return score >= SCORECARD_GOOD ? 'good' : score >= SCORECARD_WARN ? 'warning' : 'critical'
}

const POINTS: Record<Status, number> = { good: 100, warning: 60, critical: 20 }

export function prevMonth(months: string[], m: string) {
  const i = months.indexOf(m)
  return i > 0 ? months[i - 1] : null
}

export function evaluate(ds: Dataset, branch: string, month: string, months: string[]): BranchMonth {
  const base = ds.baseline.find((b) => b.Branch === branch)
  const row = ds.kpis.find((r) => r.Branch === branch && r.Month === month)
  const pm = prevMonth(months, month)
  const prev = pm ? ds.kpis.find((r) => r.Branch === branch && r.Month === pm) : undefined
  const sc = ds.scorecard.find((r) => r.Branch === branch && r.Month === month)

  const kpis: KpiResult[] = KPI_RULES.map((rule) => {
    const target = targetFor(rule, base)
    const value = row ? row[rule.key] : null
    return {
      rule, value, target,
      baseline: base ? base[rule.key] : null,
      previous: prev ? prev[rule.key] : null,
      status: value === null ? null : statusFor(rule, value, target),
    }
  })
  const scorecard = SCORECARD_CATEGORIES.map((category) => {
    const score = sc ? sc.scores[category] : null
    return { category, score, status: score === null ? null : scorecardStatus(score) }
  })
  const scored = scorecard.filter((s) => s.score !== null)
  const scorecardAvg = scored.length ? scored.reduce((a, s) => a + s.score!, 0) / scored.length : null

  const rated = kpis.filter((k) => k.status)
  const kpiPart = rated.length ? rated.reduce((a, k) => a + POINTS[k.status!], 0) / rated.length : null
  const scPart = scorecardAvg === null ? null : ((scorecardAvg - 1) / 4) * 100
  let score: number | null = null
  if (kpiPart !== null && scPart !== null) score = kpiPart * SCORE_WEIGHTS.kpis + scPart * SCORE_WEIGHTS.scorecard
  else score = kpiPart ?? scPart

  const counts: Record<Status, number> = { good: 0, warning: 0, critical: 0 }
  for (const k of rated) counts[k.status!]++

  return { branch, region: base?.Region ?? '—', month, kpis, scorecard, scorecardAvg, score, counts }
}

export function trend(ds: Dataset, branch: string, key: KpiKey, months: string[]): (number | null)[] {
  return months.map((m) => {
    const r: KpiRow | undefined = ds.kpis.find((x) => x.Branch === branch && x.Month === m)
    return r ? r[key] : null
  })
}

export function scoreTrend(ds: Dataset, branch: string, months: string[]) {
  return months.map((m) => evaluate(ds, branch, m, months).score)
}

export function formatValue(rule: Pick<KpiRule, 'format'>, v: number | null): string {
  if (v === null || !isFinite(v)) return '—'
  switch (rule.format) {
    case 'money': return `$${Math.round(v).toLocaleString('en-US')}k`
    case 'pct': return `${v.toFixed(1)}%`
    case 'int': return Math.round(v).toLocaleString('en-US')
    case 'score': return v.toFixed(2)
  }
}

export function formatDelta(rule: KpiRule, v: number | null, ref: number | null): string {
  if (v === null || ref === null) return ''
  const d = v - ref
  const sign = d > 0 ? '+' : d < 0 ? '−' : '±'
  const a = Math.abs(d)
  switch (rule.format) {
    case 'money': return `${sign}$${Math.round(a).toLocaleString('en-US')}k`
    case 'pct': return `${sign}${a.toFixed(1)} pts`
    case 'int': return `${sign}${Math.round(a)}`
    case 'score': return `${sign}${a.toFixed(2)}`
  }
}

/** True when the change since last month is an improvement under this KPI's direction. */
export function isImprovement(rule: KpiRule, v: number | null, ref: number | null): boolean | null {
  if (v === null || ref === null || v === ref) return null
  return rule.higherIsBetter ? v > ref : v < ref
}

export const STATUS_LABEL: Record<Status, string> = { good: 'On target', warning: 'Watch', critical: 'Off target' }
export const STATUS_ICON: Record<Status, string> = { good: '●', warning: '▲', critical: '■' }
export const STATUS_COLOR: Record<Status, string> = { good: '#0aac23', warning: '#fbb315', critical: '#dc3c3d' }
