// The service playbook, turned into rules the dashboard can apply.
// In a client build this is filled in from the client's playbook document.

export type KpiKey =
  | 'Revenue'
  | 'GrossMarginPct'
  | 'JobsCompleted'
  | 'OnTimePct'
  | 'FirstTimeFixPct'
  | 'UtilizationPct'
  | 'SafetyIncidents'
  | 'CSAT'

export type Status = 'good' | 'warning' | 'critical'

export interface KpiRule {
  key: KpiKey
  label: string
  short: string
  format: 'money' | 'pct' | 'int' | 'score'
  higherIsBetter: boolean
  /** Fixed target, or 'baseline' to compare against the branch's own baseline. */
  target: number | 'baseline'
  /** For 'baseline' targets: required change vs baseline, e.g. 0.03 = +3%. */
  upliftVsBaseline?: number
  /** How far from target (in the KPI's own units, or share of target for baseline targets) still counts as amber. */
  amberBand: number
  /** What the playbook says to do when this KPI is off target. */
  action: string
}

export const KPI_RULES: KpiRule[] = [
  {
    key: 'Revenue', label: 'Revenue', short: 'Revenue', format: 'money', higherIsBetter: true,
    target: 'baseline', upliftVsBaseline: 0.03, amberBand: 0.04,
    action: 'Review the open quote pipeline and recurring contracts due for renewal; escalate stalled quotes over 30 days.',
  },
  {
    key: 'GrossMarginPct', label: 'Gross margin', short: 'Margin', format: 'pct', higherIsBetter: true,
    target: 30, amberBand: 2,
    action: 'Check overtime hours, subcontractor spend and parts pricing on the 10 largest jobs.',
  },
  {
    key: 'JobsCompleted', label: 'Jobs completed', short: 'Jobs', format: 'int', higherIsBetter: true,
    target: 'baseline', upliftVsBaseline: 0, amberBand: 0.05,
    action: 'Compare scheduled vs completed jobs; look for backlog caused by parts or technician availability.',
  },
  {
    key: 'OnTimePct', label: 'On-time completion', short: 'On-time', format: 'pct', higherIsBetter: true,
    target: 90, amberBand: 3,
    action: 'Review dispatch scheduling and travel routing; add a same-day reschedule check for late jobs.',
  },
  {
    key: 'FirstTimeFixPct', label: 'First-time fix rate', short: 'First fix', format: 'pct', higherIsBetter: true,
    target: 82, amberBand: 3,
    action: 'Audit repeat visits for missing parts or skills; update van stock lists and pairing of junior technicians.',
  },
  {
    key: 'UtilizationPct', label: 'Technician utilization', short: 'Utilization', format: 'pct', higherIsBetter: true,
    target: 75, amberBand: 4,
    action: 'Rebalance technician schedules across nearby branches; reduce non-billable admin time.',
  },
  {
    key: 'SafetyIncidents', label: 'Safety incidents', short: 'Safety', format: 'int', higherIsBetter: false,
    target: 0, amberBand: 1,
    action: 'Hold a safety stand-down within 7 days; review incident reports and refresh site risk assessments.',
  },
  {
    key: 'CSAT', label: 'Customer satisfaction', short: 'CSAT', format: 'score', higherIsBetter: true,
    target: 4.3, amberBand: 0.2,
    action: 'Call back every customer who scored 3 or below within 48 hours; share themes at the monthly review.',
  },
]

export const SCORECARD_CATEGORIES = [
  'Response Time',
  'Workmanship Quality',
  'Safety Compliance',
  'Documentation',
  'Customer Communication',
] as const
export type ScorecardCategory = (typeof SCORECARD_CATEGORIES)[number]

/** Scorecard categories are rated 1-5; below these thresholds they are amber / red. */
export const SCORECARD_GOOD = 3.8
export const SCORECARD_WARN = 3.2

/** Weighting of the overall branch score (0-100). */
export const SCORE_WEIGHTS = { kpis: 0.6, scorecard: 0.4 }
