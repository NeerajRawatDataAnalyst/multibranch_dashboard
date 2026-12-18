import { readSheet } from 'read-excel-file/browser'
import { KPI_RULES, SCORECARD_CATEGORIES, type KpiKey, type ScorecardCategory } from './playbook'
import type { BaselineRow, Dataset, KpiRow, ScorecardRow } from './types'

const STORAGE_KEY = 'branch-dashboard-demo:dataset:v1'
const KPI_KEYS = KPI_RULES.map((r) => r.key)

export type SheetKind = 'baseline' | 'kpis' | 'scorecard'
export const SHEET_LABEL: Record<SheetKind, string> = {
  baseline: 'Baseline',
  kpis: 'Monthly KPIs',
  scorecard: 'Service scorecard',
}

type Cell = string | number | boolean | Date | null
type Grid = Cell[][]

export interface ParsedSheet {
  fileName: string
  kind: SheetKind | null
  rows: number
  months: string[]
  errors: string[]
  warnings: string[]
  baseline?: BaselineRow[]
  kpis?: KpiRow[]
  scorecard?: ScorecardRow[]
}

const norm = (s: unknown) => String(s ?? '').trim().toLowerCase().replace(/[^a-z0-9]/g, '')

/** Accepts '2026-07', a real Excel date, or text like 'Jul 2026'. */
function toMonth(v: Cell): string | null {
  if (v instanceof Date && !isNaN(v.getTime())) {
    return `${v.getUTCFullYear()}-${String(v.getUTCMonth() + 1).padStart(2, '0')}`
  }
  const s = String(v ?? '').trim()
  const m = s.match(/^(\d{4})[-/](\d{1,2})/)
  if (m && +m[2] >= 1 && +m[2] <= 12) return `${m[1]}-${m[2].padStart(2, '0')}`
  const d = new Date(`1 ${s}`)
  if (s && !isNaN(d.getTime())) return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  return null
}

function toNumber(v: Cell): number | null {
  if (typeof v === 'number' && isFinite(v)) return v
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v.replace(/[,%$\s]/g, ''))
    return isFinite(n) ? n : null
  }
  return null
}

function detectKind(header: string[]): SheetKind | null {
  const h = new Set(header.map(norm))
  if (SCORECARD_CATEGORIES.some((c) => h.has(norm(c)))) return 'scorecard'
  if (h.has('revenue') && h.has('month')) return 'kpis'
  if (h.has('revenue') && h.has('branch')) return 'baseline'
  return null
}

/** Turn a raw sheet grid into typed rows, collecting every problem instead of failing on the first. */
export function parseGrid(fileName: string, grid: Grid, knownBranches: string[]): ParsedSheet {
  const out: ParsedSheet = { fileName, kind: null, rows: 0, months: [], errors: [], warnings: [] }
  const headerIdx = grid.findIndex((r) => r.some((c) => norm(c) === 'branch'))
  if (headerIdx < 0) {
    out.errors.push('No "Branch" column found. Is this one of the three monthly sheets?')
    return out
  }
  const header = grid[headerIdx].map((c) => String(c ?? '').trim())
  const kind = detectKind(header)
  out.kind = kind
  if (!kind) {
    out.errors.push('Could not tell which sheet this is (expected Baseline, Monthly KPIs or Service Scorecard columns).')
    return out
  }
  const col = (name: string) => header.findIndex((h) => norm(h) === norm(name))
  const required = [
    'Branch',
    ...(kind !== 'baseline' ? ['Month'] : ['Region']),
    ...(kind === 'scorecard' ? [...SCORECARD_CATEGORIES] : KPI_KEYS),
  ]
  const missing = required.filter((r) => col(r) < 0)
  if (missing.length) {
    out.errors.push(`Missing column(s): ${missing.join(', ')}`)
    return out
  }

  const known = new Set(knownBranches.map(norm))
  const canonical = new Map(knownBranches.map((b) => [norm(b), b]))
  const months = new Set<string>()
  const seen = new Set<string>()
  const body = grid.slice(headerIdx + 1).filter((r) => r.some((c) => c !== null && String(c).trim() !== ''))

  body.forEach((r, i) => {
    const line = headerIdx + i + 2 // 1-based Excel row
    const rawBranch = String(r[col('Branch')] ?? '').trim()
    if (!rawBranch) return out.errors.push(`Row ${line}: branch is empty.`)
    let branch = rawBranch
    if (kind !== 'baseline') {
      if (!known.has(norm(rawBranch))) return out.errors.push(`Row ${line}: unknown branch "${rawBranch}" (not in the baseline).`)
      branch = canonical.get(norm(rawBranch))!
    }
    let month = ''
    if (kind !== 'baseline') {
      const m = toMonth(r[col('Month')])
      if (!m) return out.errors.push(`Row ${line}: month "${r[col('Month')]}" is not a valid month (use YYYY-MM).`)
      month = m
      months.add(m)
    }
    const dupKey = `${norm(branch)}|${month}`
    if (seen.has(dupKey)) return out.errors.push(`Row ${line}: duplicate row for ${branch}${month ? ' ' + month : ''}.`)
    seen.add(dupKey)

    const fields = kind === 'scorecard' ? [...SCORECARD_CATEGORIES] : KPI_KEYS
    const values: Record<string, number> = {}
    for (const f of fields) {
      const n = toNumber(r[col(f)])
      if (n === null) return out.errors.push(`Row ${line}: "${f}" for ${branch} is not a number.`)
      if (kind === 'scorecard' && (n < 1 || n > 5)) return out.errors.push(`Row ${line}: "${f}" for ${branch} must be between 1 and 5.`)
      if (kind !== 'scorecard' && f.endsWith('Pct') && (n < 0 || n > 100)) {
        return out.errors.push(`Row ${line}: "${f}" for ${branch} must be between 0 and 100.`)
      }
      values[f] = n
    }

    if (kind === 'baseline') {
      ;(out.baseline ??= []).push({
        Branch: branch,
        Region: String(r[col('Region')] ?? '').trim() || '—',
        Headcount: col('Headcount') >= 0 ? toNumber(r[col('Headcount')]) ?? 0 : 0,
        ...(values as Record<KpiKey, number>),
      })
    } else if (kind === 'kpis') {
      ;(out.kpis ??= []).push({ Branch: branch, Month: month, ...(values as Record<KpiKey, number>) })
    } else {
      ;(out.scorecard ??= []).push({ Branch: branch, Month: month, scores: values as Record<ScorecardCategory, number> })
    }
    out.rows++
  })

  out.months = [...months].sort()
  if (kind !== 'baseline') {
    for (const m of out.months) {
      const have = new Set(
        (kind === 'kpis' ? out.kpis ?? [] : out.scorecard ?? []).filter((x) => x.Month === m).map((x) => x.Branch),
      )
      const absent = knownBranches.filter((b) => !have.has(b))
      if (absent.length) out.warnings.push(`${m}: no row for ${absent.join(', ')}.`)
    }
  }
  if (!out.rows && !out.errors.length) out.errors.push('The sheet has a header but no data rows.')
  return out
}

export async function parseFile(file: Blob, fileName: string, knownBranches: string[]): Promise<ParsedSheet> {
  try {
    const grid = (await readSheet(file)) as Grid
    return parseGrid(fileName, grid, knownBranches)
  } catch {
    return {
      fileName, kind: null, rows: 0, months: [], warnings: [],
      errors: ['Could not read this file. Please upload an .xlsx workbook.'],
    }
  }
}

/** New rows replace old rows for the same branch (and month); everything else is kept. */
export function mergeIntoDataset(ds: Dataset, sheets: ParsedSheet[]): Dataset {
  const next: Dataset = { ...ds, source: 'uploaded', updatedAt: new Date().toISOString() }
  for (const s of sheets) {
    if (s.errors.length) continue
    if (s.baseline) {
      const keep = next.baseline.filter((b) => !s.baseline!.some((n) => n.Branch === b.Branch))
      next.baseline = [...keep, ...s.baseline]
    }
    if (s.kpis) {
      const keys = new Set(s.kpis.map((r) => `${r.Branch}|${r.Month}`))
      next.kpis = [...next.kpis.filter((r) => !keys.has(`${r.Branch}|${r.Month}`)), ...s.kpis]
    }
    if (s.scorecard) {
      const keys = new Set(s.scorecard.map((r) => `${r.Branch}|${r.Month}`))
      next.scorecard = [...next.scorecard.filter((r) => !keys.has(`${r.Branch}|${r.Month}`)), ...s.scorecard]
    }
  }
  return next
}

export function sampleUrl(path: string) {
  return `${import.meta.env.BASE_URL}sample-data/${path}`
}

async function fetchSheet(path: string, known: string[]): Promise<ParsedSheet> {
  const res = await fetch(sampleUrl(path))
  if (!res.ok) throw new Error(`Could not load ${path}`)
  const parsed = await parseFile(await res.blob(), path, known)
  if (parsed.errors.length) throw new Error(`${path}: ${parsed.errors[0]}`)
  return parsed
}

/** Loads the bundled sample sheets through the same parser the upload uses. */
export async function loadSampleDataset(): Promise<Dataset> {
  const base = await fetchSheet('baseline.xlsx', [])
  const branches = base.baseline!.map((b) => b.Branch)
  const [k, s] = await Promise.all([
    fetchSheet('monthly_kpis.xlsx', branches),
    fetchSheet('service_scorecard.xlsx', branches),
  ])
  return { baseline: base.baseline!, kpis: k.kpis!, scorecard: s.scorecard!, source: 'sample', updatedAt: new Date().toISOString() }
}

export function saveDataset(ds: Dataset) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ds))
  } catch {
    /* storage full or blocked: the data still works for this visit */
  }
}

export function loadSavedDataset(): Dataset | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as Dataset) : null
  } catch {
    return null
  }
}

export function clearSavedDataset() {
  localStorage.removeItem(STORAGE_KEY)
}

export function monthsOf(ds: Dataset): string[] {
  return [...new Set(ds.kpis.map((r) => r.Month))].sort()
}

export function formatMonth(m: string, style: 'long' | 'short' = 'long') {
  const [y, mo] = m.split('-').map(Number)
  return new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString('en-US', { month: style, year: 'numeric', timeZone: 'UTC' })
}
