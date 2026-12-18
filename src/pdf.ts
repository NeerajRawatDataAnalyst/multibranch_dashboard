import { jsPDF } from 'jspdf'
import { KPI_RULES, SCORECARD_GOOD, type Status } from './playbook'
import { evaluate, formatDelta, formatValue, prevMonth, STATUS_COLOR, STATUS_LABEL, targetFor, trend } from './metrics'
import { renderChartImage, trendConfig } from './charts'
import { formatMonth } from './data'
import type { Dataset } from './types'

// The built-in PDF fonts only cover basic Latin, so swap the few symbols we use on screen.
const ascii = (s: string) => s.replace(/−/g, '-').replace(/±/g, '+/-').replace(/—/g, '-').replace(/·/g, '|')

const INK: [number, number, number] = [25, 25, 25]
const INK2: [number, number, number] = [102, 102, 102]
const LINE: [number, number, number] = [228, 230, 234]
const ACCENT: [number, number, number] = [37, 125, 224]

function hex(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Status marker: shape + color + label, so it still reads in black-and-white print. */
function statusMark(doc: jsPDF, s: Status | null, x: number, y: number, withLabel = true) {
  if (!s) {
    doc.setTextColor(...INK2).text('No data', x, y)
    return
  }
  doc.setFillColor(...hex(STATUS_COLOR[s]))
  const r = 1.3
  if (s === 'good') doc.circle(x + r, y - 1.1, r, 'F')
  else if (s === 'warning') doc.triangle(x, y + 0.1, x + 2 * r, y + 0.1, x + r, y - 2.4, 'F')
  else doc.rect(x, y - 2.3, 2.4, 2.4, 'F')
  if (withLabel) doc.setTextColor(...INK).text(STATUS_LABEL[s], x + 4, y)
}

export function buildBranchPdf(ds: Dataset, branch: string, month: string, months: string[]) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true })
  const W = 210, M = 14
  const r = evaluate(ds, branch, month, months)
  const pm = prevMonth(months, month)
  const prevScore = pm ? evaluate(ds, branch, pm, months).score : null
  const base = ds.baseline.find((b) => b.Branch === branch)

  // Header band
  doc.setFillColor(...ACCENT).rect(0, 0, W, 26, 'F')
  doc.setTextColor(255, 255, 255).setFont('helvetica', 'normal').setFontSize(9)
  doc.text('MONTHLY BRANCH REVIEW', M, 9)
  doc.setFont('helvetica', 'bold').setFontSize(18).text(branch, M, 18)
  doc.setFont('helvetica', 'normal').setFontSize(10)
  doc.text(ascii(`${formatMonth(month)}  ·  ${r.region} region${base ? `  ·  ${base.Headcount} staff` : ''}`), M, 23.2)
  doc.setFontSize(8).text(`Generated ${new Date().toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })}`, W - M, 9, { align: 'right' })

  // Score box
  let y = 34
  doc.setDrawColor(...LINE).setLineWidth(0.3).roundedRect(M, y, W - 2 * M, 20, 2, 2, 'S')
  doc.setTextColor(...INK2).setFontSize(8.5).text('OVERALL SCORE', M + 5, y + 6)
  doc.setTextColor(...INK).setFont('helvetica', 'bold').setFontSize(22)
  const scoreTxt = r.score === null ? '-' : r.score.toFixed(0)
  doc.text(scoreTxt, M + 5, y + 15.5)
  const sw = doc.getTextWidth(scoreTxt)
  doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(...INK2).text('/ 100', M + 6.5 + sw, y + 15.5)
  if (r.score !== null && prevScore !== null && pm) {
    const d = r.score - prevScore
    doc.setTextColor(...(d >= 0 ? hex('#006c10') : hex('#b42324')))
    doc.text(`${d >= 0 ? '+' : '-'}${Math.abs(d).toFixed(1)} vs ${formatMonth(pm, 'short')}`, M + 22 + sw, y + 15.5)
  }
  // Status counts
  let cx = W - M - 92
  doc.setFontSize(9.5)
  for (const s of ['good', 'warning', 'critical'] as Status[]) {
    statusMark(doc, s, cx, y + 12, false)
    doc.setTextColor(...INK).text(`${r.counts[s]} ${STATUS_LABEL[s].toLowerCase()}`, cx + 4, y + 12)
    cx += 31
  }

  // KPI table
  y = 62
  doc.setFont('helvetica', 'bold').setFontSize(11).setTextColor(...INK).text('Key performance indicators', M, y)
  y += 6
  const cols = [M, M + 50, M + 74, M + 100, M + 126, M + 156]
  doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(...INK2)
  ;['KPI', 'Actual', 'Target', pm ? `vs ${formatMonth(pm, 'short')}` : 'vs last month', 'vs baseline', 'Status'].forEach((h, i) => {
    const right = i >= 1 && i <= 4
    doc.text(h, right ? cols[i] + 20 : cols[i], y, right ? { align: 'right' } : undefined)
  })
  y += 2
  doc.setDrawColor(...LINE).line(M, y, W - M, y)
  doc.setFontSize(9.5)
  for (const k of r.kpis) {
    y += 6.2
    doc.setTextColor(...INK).setFont('helvetica', 'normal').text(k.rule.label, cols[0], y)
    doc.setFont('helvetica', 'bold').text(ascii(formatValue(k.rule, k.value)), cols[1] + 20, y, { align: 'right' })
    doc.setFont('helvetica', 'normal').setTextColor(...INK2)
    doc.text(ascii(formatValue(k.rule, k.target)), cols[2] + 20, y, { align: 'right' })
    doc.text(ascii(formatDelta(k.rule, k.value, k.previous) || '-'), cols[3] + 20, y, { align: 'right' })
    doc.text(ascii(formatDelta(k.rule, k.value, k.baseline) || '-'), cols[4] + 20, y, { align: 'right' })
    statusMark(doc, k.status, cols[5], y)
    doc.setDrawColor(240, 241, 243).line(M, y + 2.2, W - M, y + 2.2)
  }

  // Trend charts (rendered off-screen, then embedded)
  y += 10
  const visible = months.slice(0, months.indexOf(month) + 1).slice(-12)
  const labels = visible.map((m) => formatMonth(m, 'short'))
  const chartW = (W - 2 * M - 8) / 2
  const chartH = 46
  for (const [i, key] of (['Revenue', 'OnTimePct'] as const).entries()) {
    const rule = KPI_RULES.find((x) => x.key === key)!
    const x = M + i * (chartW + 8)
    doc.setFont('helvetica', 'bold').setFontSize(10).setTextColor(...INK).text(`${rule.label} trend`, x, y)
    doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(...INK2)
    doc.text(ascii(`Solid: actual  ·  dashed: target (${formatValue(rule, targetFor(rule, base))})`), x, y + 4)
    const img = renderChartImage(
      trendConfig(rule, labels, trend(ds, branch, key, visible), visible.map(() => targetFor(rule, base)), true),
      Math.round(chartW * 4.2), Math.round(chartH * 4.2),
    )
    doc.addImage(img, 'PNG', x, y + 6, chartW, chartH, `chart-${key}`, 'FAST')
  }

  // Service scorecard
  y += chartH + 16
  doc.setFont('helvetica', 'bold').setFontSize(11).setTextColor(...INK).text('Service scorecard', M, y)
  doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(...INK2)
  doc.text(`Rated 1-5, target ${SCORECARD_GOOD.toFixed(1)}+${r.scorecardAvg !== null ? `, average ${r.scorecardAvg.toFixed(2)}` : ''}`, M + 38, y)
  const barX = M + 52, barW = 90
  doc.setFontSize(9)
  for (const s of r.scorecard) {
    y += 6.5
    doc.setTextColor(...INK).text(s.category, M, y)
    doc.setFillColor(238, 240, 243).roundedRect(barX, y - 2.6, barW, 3, 1.2, 1.2, 'F')
    if (s.score !== null) doc.setFillColor(...ACCENT).roundedRect(barX, y - 2.6, Math.max(2, ((s.score - 1) / 4) * barW), 3, 1.2, 1.2, 'F')
    const tx = barX + ((SCORECARD_GOOD - 1) / 4) * barW
    doc.setDrawColor(...INK).setLineWidth(0.4).line(tx, y - 3.6, tx, y + 1.2)
    doc.setFont('helvetica', 'bold').text(s.score === null ? '-' : s.score.toFixed(1), barX + barW + 5, y)
    doc.setFont('helvetica', 'normal')
    statusMark(doc, s.status, barX + barW + 15, y)
  }

  // Playbook actions
  y += 11
  const actions = r.kpis.filter((k) => k.status === 'critical' || k.status === 'warning')
    .sort((a, b) => (a.status === 'critical' ? -1 : 1) - (b.status === 'critical' ? -1 : 1))
  doc.setFont('helvetica', 'bold').setFontSize(11).setTextColor(...INK).text('Playbook actions', M, y)
  doc.setFont('helvetica', 'normal').setFontSize(9)
  if (!actions.length) {
    y += 6
    doc.setTextColor(...INK2).text('All KPIs are on target this month. No actions needed.', M, y)
  }
  const bottom = 282
  for (const k of actions) {
    const lines = doc.splitTextToSize(k.rule.action, W - 2 * M - 8) as string[]
    if (y + 6 + lines.length * 4 > bottom) {
      doc.setTextColor(...INK2).text(`+ ${actions.length - actions.indexOf(k)} more in the dashboard`, M, y + 6)
      break
    }
    y += 6
    statusMark(doc, k.status, M, y, false)
    doc.setFont('helvetica', 'bold').setTextColor(...INK).text(ascii(`${k.rule.label}: ${formatValue(k.rule, k.value)} vs target ${formatValue(k.rule, k.target)}`), M + 5, y)
    doc.setFont('helvetica', 'normal').setTextColor(...INK2)
    lines.forEach((ln, i) => doc.text(ln, M + 5, y + 4.2 * (i + 1)))
    y += lines.length * 4.2
  }

  // Footer
  doc.setDrawColor(...LINE).line(M, 287, W - M, 287)
  doc.setFontSize(7.5).setTextColor(...INK2)
  doc.text('Demo report with fictional data. Status: circle = on target, triangle = watch, square = off target.', M, 291.5)
  doc.text('Page 1 of 1', W - M, 291.5, { align: 'right' })

  const file = `${branch.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${month}-review.pdf`
  return { doc, file }
}

export async function exportBranchPdf(ds: Dataset, branch: string, month: string, months: string[]) {
  const { doc, file } = buildBranchPdf(ds, branch, month, months)
  doc.save(file)
  return file
}
