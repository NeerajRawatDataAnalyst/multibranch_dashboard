import { useMemo } from 'react'
import { Bar } from 'react-chartjs-2'
import { KPI_RULES } from '../playbook'
import { evaluate, formatValue, prevMonth, STATUS_ICON, STATUS_LABEL } from '../metrics'
import { rankingConfig } from '../charts'
import { formatMonth } from '../data'
import type { Dataset } from '../types'
import { StatusBadge } from './Status'

interface Props {
  ds: Dataset
  month: string
  months: string[]
  onOpenBranch: (b: string) => void
}

export function SummaryView({ ds, month, months, onOpenBranch }: Props) {
  const branches = ds.baseline.map((b) => b.Branch)
  const rows = useMemo(() => branches.map((b) => evaluate(ds, b, month, months)), [ds, month, months])
  const pm = prevMonth(months, month)
  const prevRows = useMemo(() => (pm ? branches.map((b) => evaluate(ds, b, pm, months)) : []), [ds, pm, months])

  const scored = rows.filter((r) => r.score !== null)
  const avg = scored.length ? scored.reduce((a, r) => a + r.score!, 0) / scored.length : null
  const prevScored = prevRows.filter((r) => r.score !== null)
  const prevAvg = prevScored.length ? prevScored.reduce((a, r) => a + r.score!, 0) / prevScored.length : null
  const offTarget = rows.filter((r) => r.counts.critical > 0).length
  const revenue = rows.reduce((a, r) => a + (r.kpis.find((k) => k.rule.key === 'Revenue')?.value ?? 0), 0)
  const revenueTarget = rows.reduce((a, r) => a + (r.kpis.find((k) => k.rule.key === 'Revenue')?.target ?? 0), 0)
  const incidents = rows.reduce((a, r) => a + (r.kpis.find((k) => k.rule.key === 'SafetyIncidents')?.value ?? 0), 0)

  const ranked = [...rows].filter((r) => r.score !== null).sort((a, b) => b.score! - a.score!)
  const chart = rankingConfig(
    ranked.map((r) => r.branch),
    ranked.map((r) => Math.round(r.score!)),
    (i) => onOpenBranch(ranked[i].branch),
  )

  const needsAttention = rows
    .map((r) => ({ branch: r.branch, off: r.kpis.filter((k) => k.status === 'critical') }))
    .filter((x) => x.off.length)
    .sort((a, b) => b.off.length - a.off.length)

  const missing = rows.filter((r) => r.score === null).map((r) => r.branch)

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <h1>All branches</h1>
          <p className="muted">{formatMonth(month)} · {branches.length} branches · click any branch to open its tab</p>
        </div>
      </div>

      {missing.length > 0 && (
        <div className="notice">No data for {formatMonth(month)} yet: {missing.join(', ')}.</div>
      )}

      <div className="tiles">
        <div className="tile">
          <div className="tile-label">Average branch score</div>
          <div className="tile-value">{avg === null ? '—' : avg.toFixed(0)}<span className="tile-unit"> / 100</span></div>
          {avg !== null && prevAvg !== null && pm && (
            <div className={`tile-delta ${avg >= prevAvg ? 'up' : 'down'}`}>
              {avg >= prevAvg ? '↑' : '↓'} {Math.abs(avg - prevAvg).toFixed(1)} vs {formatMonth(pm, 'short')}
            </div>
          )}
        </div>
        <div className="tile">
          <div className="tile-label">Branches with a KPI off target</div>
          <div className="tile-value">{offTarget}<span className="tile-unit"> of {branches.length}</span></div>
          <div className="tile-delta muted">{STATUS_ICON.critical} Off target = outside the playbook's amber band</div>
        </div>
        <div className="tile">
          <div className="tile-label">Total revenue</div>
          <div className="tile-value">{formatValue({ format: 'money' }, revenue)}</div>
          <div className={`tile-delta ${revenue >= revenueTarget ? 'up' : 'down'}`}>
            {revenue >= revenueTarget ? '↑' : '↓'} {((revenue / revenueTarget - 1) * 100).toFixed(1)}% vs target
          </div>
        </div>
        <div className="tile">
          <div className="tile-label">Safety incidents</div>
          <div className="tile-value">{incidents}</div>
          <div className="tile-delta muted">Target: 0 at every branch</div>
        </div>
      </div>

      <div className="grid-2">
        <section className="card">
          <h2>Overall score by branch</h2>
          <p className="card-sub">60% KPIs against playbook targets, 40% service scorecard</p>
          <div className="chart-box" style={{ height: Math.max(220, ranked.length * 34) }}>
            <Bar data={chart.data} options={chart.options} aria-label="Bar chart of overall score by branch" role="img" />
          </div>
        </section>
        <section className="card">
          <h2>Needs attention</h2>
          <p className="card-sub">Branches with KPIs off target in {formatMonth(month)} · actual / target</p>
          {needsAttention.length === 0 ? (
            <p className="muted">Every KPI is on target or within the amber band.</p>
          ) : (
            <ul className="attention-list">
              {needsAttention.map(({ branch, off }) => (
                <li key={branch}>
                  <div>
                    <button className="link" onClick={() => onOpenBranch(branch)}>{branch}</button>
                    <div className="muted">{off.length} off target</div>
                  </div>
                  <div className="attention-kpis">
                    {off.map((k) => (
                      <span key={k.rule.key}>
                        {k.rule.label} <strong>{formatValue(k.rule, k.value)}</strong>{' '}
                        <span className="muted">/ {formatValue(k.rule, k.target)}</span>
                      </span>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="card">
        <h2>KPI matrix</h2>
        <p className="card-sub">
          {STATUS_ICON.good} {STATUS_LABEL.good} · {STATUS_ICON.warning} {STATUS_LABEL.warning} · {STATUS_ICON.critical} {STATUS_LABEL.critical}
        </p>
        <div className="table-wrap">
          <table className="matrix">
            <thead>
              <tr>
                <th>Branch</th>
                <th>Region</th>
                <th className="num">Score</th>
                {KPI_RULES.map((r) => <th key={r.key} className="num">{r.short}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.branch} onClick={() => onOpenBranch(r.branch)} className="clickable">
                  <td><button className="link" onClick={(e) => { e.stopPropagation(); onOpenBranch(r.branch) }}>{r.branch}</button></td>
                  <td className="muted">{r.region}</td>
                  <td className="num strong">{r.score === null ? '—' : r.score.toFixed(0)}</td>
                  {r.kpis.map((k) => (
                    <td key={k.rule.key} className={`num cell-${k.status ?? 'none'}`} title={k.status ? `${STATUS_LABEL[k.status]} · target ${formatValue(k.rule, k.target)}` : 'No data'}>
                      {k.status && <span className="cell-icon" aria-hidden>{STATUS_ICON[k.status]}</span>}
                      {formatValue(k.rule, k.value)}
                      {k.status && <span className="sr-only"> {STATUS_LABEL[k.status]}</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="legend-row">
          <StatusBadge status="good" /> <StatusBadge status="warning" /> <StatusBadge status="critical" />
        </div>
      </section>
    </div>
  )
}
