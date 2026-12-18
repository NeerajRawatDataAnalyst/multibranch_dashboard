// Generates fictional sample spreadsheets for the demo.
// All branch names and figures are made up. Seeded, so output is reproducible.
//   node scripts/generate-sample-data.mjs
import writeExcelFile from 'write-excel-file/node'
import { mkdirSync } from 'node:fs'

const OUT = 'public/sample-data'
const NEXT = `${OUT}/next-month`
mkdirSync(NEXT, { recursive: true })

// Small seeded RNG (mulberry32)
let seed = 20261218
function rand() {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const noise = (amp) => (rand() * 2 - 1) * amp
const round = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

// Each fictional branch gets a profile so the data tells a story:
// level = overall strength (-1 weak .. +1 strong), trend = monthly drift, size = revenue scale.
const BRANCHES = [
  { name: 'North Ridge',    region: 'North', size: 1.25, level:  0.6, trend:  0.05 },
  { name: 'Harbor Point',   region: 'East',  size: 1.10, level:  0.2, trend: -0.22, weakOnTime: true },
  { name: 'Eastfield',      region: 'East',  size: 0.85, level:  0.1, trend:  0.08 },
  { name: 'Westgate',       region: 'West',  size: 1.00, level: -0.3, trend:  0.18 },
  { name: 'Riverside',      region: 'South', size: 0.95, level:  0.4, trend:  0.00 },
  { name: 'Summit Valley',  region: 'North', size: 1.40, level:  0.9, trend:  0.04 },
  { name: 'Coastal Plains', region: 'South', size: 0.75, level: -0.1, trend: -0.05 },
  { name: 'Ironwood',       region: 'West',  size: 0.90, level:  0.0, trend:  0.02, safetyIssue: true },
  { name: 'Lakeshore',      region: 'North', size: 0.80, level: -0.5, trend:  0.10 },
]
const MONTHS = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']
const NEXT_MONTH = '2027-01'

function baselineFor(b) {
  return {
    Branch: b.name,
    Region: b.region,
    Headcount: Math.round(38 * b.size + noise(4)),
    Revenue: round(420 * b.size + noise(20), 0),
    GrossMarginPct: round(29 + b.level * 2 + noise(1)),
    JobsCompleted: Math.round(310 * b.size + noise(15)),
    OnTimePct: round(88 + b.level * 3 + noise(1)),
    FirstTimeFixPct: round(80 + b.level * 4 + noise(1.5)),
    UtilizationPct: round(74 + b.level * 3 + noise(1.5)),
    SafetyIncidents: Math.max(0, Math.round(1.5 - b.level + noise(0.6))),
    CSAT: round(4.1 + b.level * 0.25 + noise(0.05), 2),
  }
}

function kpisFor(b, base, i, month) {
  const p = b.level + b.trend * i // performance at month i
  const onTime = clamp(base.OnTimePct + p * 2.5 + noise(1.6) + (b.weakOnTime ? -2.2 * i : 0), 60, 99.5)
  return {
    Branch: b.name,
    Month: month,
    Revenue: round(base.Revenue * (1 + p * 0.05 + 0.01 * i + noise(0.04)), 0),
    GrossMarginPct: round(clamp(base.GrossMarginPct + p * 1.4 + noise(1.0), 18, 40)),
    JobsCompleted: Math.round(base.JobsCompleted * (1 + p * 0.04 + noise(0.05))),
    OnTimePct: round(onTime),
    FirstTimeFixPct: round(clamp(base.FirstTimeFixPct + p * 3 + noise(2), 55, 98)),
    UtilizationPct: round(clamp(base.UtilizationPct + p * 2.5 + noise(2), 50, 95)),
    SafetyIncidents: Math.max(0, Math.round((b.safetyIssue ? 2.6 + i * 0.25 : 0.9 - p) + noise(0.9))),
    CSAT: round(clamp(base.CSAT + p * 0.18 + noise(0.12), 3, 5), 2),
  }
}

const CATS = ['Response Time', 'Workmanship Quality', 'Safety Compliance', 'Documentation', 'Customer Communication']
function scorecardFor(b, i, month) {
  const p = b.level + b.trend * i
  const row = { Branch: b.name, Month: month }
  for (const c of CATS) {
    let v = 3.6 + p * 0.6 + noise(0.35)
    if (c === 'Response Time' && b.weakOnTime) v -= 0.12 * i
    if (c === 'Safety Compliance' && b.safetyIssue) v -= 0.9
    row[c] = round(clamp(v, 1, 5), 1)
  }
  return row
}

const baseline = BRANCHES.map(baselineFor)
const kpis = [], scores = [], nextKpis = [], nextScores = []
BRANCHES.forEach((b, bi) => {
  MONTHS.forEach((m, i) => {
    kpis.push(kpisFor(b, baseline[bi], i, m))
    scores.push(scorecardFor(b, i, m))
  })
  nextKpis.push(kpisFor(b, baseline[bi], MONTHS.length, NEXT_MONTH))
  nextScores.push(scorecardFor(b, MONTHS.length, NEXT_MONTH))
})

const cols = (rows) => Object.keys(rows[0]).map((k) => ({ header: k, width: Math.max(10, k.length + 2), value: (o) => o[k] }))
const write = (rows, sheet, path) => writeExcelFile(rows, { columns: cols(rows), sheet }).toFile(path)

await write(baseline, 'Baseline', `${OUT}/baseline.xlsx`)
await write(kpis, 'Monthly KPIs', `${OUT}/monthly_kpis.xlsx`)
await write(scores, 'Service Scorecard', `${OUT}/service_scorecard.xlsx`)
await write(nextKpis, 'Monthly KPIs', `${NEXT}/monthly_kpis_${NEXT_MONTH}.xlsx`)
await write(nextScores, 'Service Scorecard', `${NEXT}/service_scorecard_${NEXT_MONTH}.xlsx`)
console.log(`Wrote ${baseline.length} baseline rows, ${kpis.length} KPI rows, ${scores.length} scorecard rows, plus ${NEXT_MONTH} upload samples.`)
