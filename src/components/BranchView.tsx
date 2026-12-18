import { useMemo, useState } from 'react'
import { Line } from 'react-chartjs-2'
import { KPI_RULES, SCORECARD_GOOD, type KpiKey } from '../playbook'
import { evaluate, formatDelta, formatValue, isImprovement, prevMonth, scoreTrend, trend, targetFor } from '../metrics'
import { trendConfig } from '../charts'
import { formatMonth } from '../data'
import type { Dataset } from '../types'
import { StatusBadge, StatusCounts } from './Status'

interface Props {
  ds: Dataset
  branch: string
  month: string
  months: string[]
  onExport: () => void
  exporting: boolean
}

export function BranchView({ ds, branch, month, months, onExport, exporting }: Props) {
  const [kpi, setKpi] = useState<KpiKey>('OnTimePct')
  const r = useMemo(() => evaluate(ds, branch, month, months), [ds, branch, month, months])
  const pm = prevMonth(months, month)
  const prevScore = useMemo(() => (pm ? evaluate(ds, branch, pm, months).score : null), [ds, branch, pm, months])
  const scores = useMemo(() => scoreTrend(ds, branch, months), [ds, branch, months])

  const rule = KPI_RULES.find((k) => k.key === kpi)!
  const base = ds.baseline.find((b) => b.Branch === branch)
  const visibleMonths = months.slice(0, months.indexOf(month) + 1).slice(-12)
  const chart = trendConfig(
    rule,
    visibleMonths.map((m) => formatMonth(m, 'short')),
    trend(ds, branch, kpi, visibleMonths),
    visibleMonths.map(() => targetFor(rule, base)),
  )
  const actions = r.kpis
    .filter((k) => k.status === 'critical' || k.status === 'warning')
    .sort((a, b) => Number(b.status === 'critical') - Number(a.status === 'critical'))
  const scoreChart = trendConfig(
    { key: 'CSAT', label: 'Overall score', short: 'Score', format: 'int', higherIsBetter: true, target: 70, amberBand: 0, action: '' },
    visibleMonths.map((m) => formatMonth(m, 'short')),
    visibleMonths.map((m) => scores[months.indexOf(m)]),
    visibleMonths.map(() => 70),
  )
  const best = Math.max(...scores.filter((s): s is number => s !== null))

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <h1>{branch}</h1>
          <p className="muted">{r.region} region · {formatMonth(month)}{base ? ` · ${base.Headcount} staff` : ''}</p>
        </div>
        <button className="btn btn-primary" onClick={onExport} disabled={exporting || r.score === null}>
          {exporting ? 'Building PDF…' : '⤓ Export one-page PDF'}
        </button>
      </div>

      {r.score === null && <div className="notice">No data for {branch} in {formatMonth(month)}.</div>}

      <div className="hero-row">
        <div className="tile hero">
          <div className="tile-label">Overall score</div>
          <div className="tile-value big">{r.score === null ? '—' : r.score.toFixed(0)}<span className="tile-unit"> / 100</span></div>
          {r.score !== null && prevScore !== null && pm && (
            <div className={`tile-delta ${r.score >= prevScore ? 'up' : 'down'}`}>
              {r.score >= prevScore ? '↑' : '↓'} {Math.abs(r.score - prevScore).toFixed(1)} vs {formatMonth(pm, 'short')}
              {r.score >= best - 0.01 && scores.filter((s) => s !== null).length > 2 ? ' · best month so far' : ''}
            </div>
          )}
          <StatusCounts counts={r.counts} />
        </div>
        <div className="tile">
          <div className="tile-label">Score trend <span className="muted">· dashed line = 70 (good)</span></div>
          <div className="chart-box" style={{ height: 118 }}>
            <Line data={scoreChart.data} options={scoreChart.options} role="img" aria-label="Overall score by month" />
          </div>
        </div>
      </div>

      <div className="kpi-grid">
        {r.kpis.map((k) => {
          const imp = isImprovement(k.rule, k.value, k.previous)
          return (
            <button
              key={k.rule.key}
              className={`kpi-card ${kpi === k.rule.key ? 'selected' : ''}`}
              onClick={() => setKpi(k.rule.key)}
              aria-pressed={kpi === k.rule.key}
              title="Show trend"
            >
              <div className="kpi-top">
                <span className="kpi-label">{k.rule.label}</span>
                <StatusBadge status={k.status} compact />
              </div>
              <div className="kpi-value">{formatValue(k.rule, k.value)}</div>
              <div className="kpi-meta">
                <span>Target {formatValue(k.rule, k.target)}</span>
                {k.previous !== null && k.value !== null && (
                  <span className={imp === null ? 'muted' : imp ? 'up' : 'down'}>
                    {imp === null ? '→' : (k.value > k.previous ? '↑' : '↓')} {formatDelta(k.rule, k.value, k.previous)}
                  </span>
                )}
              </div>
            </button>
          )
        })}
      </div>

      <div className="grid-2">
        <section className="card">
          <div className="card-head">
            <div>
              <h2>{rule.label} trend</h2>
              <p className="card-sub">
                <span className="key-line" aria-hidden /> Actual &nbsp;
                <span className="key-line dashed" aria-hidden /> Target ({formatValue(rule, targetFor(rule, base))})
              </p>
            </div>
            <select value={kpi} onChange={(e) => setKpi(e.target.value as KpiKey)} aria-label="Choose KPI">
              {KPI_RULES.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
            </select>
          </div>
          <div className="chart-box" style={{ height: 260 }}>
            <Line data={chart.data} options={chart.options} role="img" aria-label={`${rule.label} by month against target`} />
          </div>
        </section>

        <section className="card">
          <h2>Service scorecard</h2>
          <p className="card-sub">Rated 1–5 · target {SCORECARD_GOOD.toFixed(1)}+ · average {r.scorecardAvg === null ? '—' : r.scorecardAvg.toFixed(2)}</p>
          <ul className="meters">
            {r.scorecard.map((s) => (
              <li key={s.category}>
                <div className="meter-top">
                  <span>{s.category}</span>
                  <span className="meter-val">{s.score === null ? '—' : s.score.toFixed(1)} <StatusBadge status={s.status} compact /></span>
                </div>
                <div className="meter" aria-hidden>
                  <div className="meter-fill" style={{ width: `${s.score === null ? 0 : ((s.score - 1) / 4) * 100}%` }} />
                  <div className="meter-target" style={{ left: `${((SCORECARD_GOOD - 1) / 4) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="card">
        <h2>Playbook actions</h2>
        <p className="card-sub">What the service playbook says to do for KPIs that are off target or on watch</p>
        {actions.length === 0 ? (
          <p className="muted">All KPIs are on target this month. No actions needed.</p>
        ) : (
          <ul className="actions">
            {actions.map((k) => (
              <li key={k.rule.key}>
                <StatusBadge status={k.status} />
                <div>
                  <strong>{k.rule.label}</strong>{' '}
                  <span className="muted">{formatValue(k.rule, k.value)} vs target {formatValue(k.rule, k.target)}</span>
                  <div>{k.rule.action}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
