import {
  Chart, CategoryScale, LinearScale, PointElement, LineElement, BarElement, Tooltip, Filler,
  type ChartConfiguration,
} from 'chart.js'
import type { KpiRule } from './playbook'
import { formatValue } from './metrics'

Chart.register(CategoryScale, LinearScale, PointElement, LineElement, BarElement, Tooltip, Filler)

// Light-mode chart tokens (reference palette).
export const C = {
  series1: '#257de0',
  target: '#8a8a8a',
  grid: '#e7e7e7',
  ink: '#191919',
  ink2: '#666666',
  surface: '#ffffff',
}

Chart.defaults.font.family = 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
Chart.defaults.font.size = 12
Chart.defaults.color = C.ink2

const tooltip = {
  backgroundColor: '#191919',
  titleColor: '#efefef',
  bodyColor: '#efefef',
  padding: 10,
  cornerRadius: 6,
  displayColors: true,
  boxPadding: 4,
}

/** Actual vs target over the months, one axis. */
export function trendConfig(
  rule: KpiRule, labels: string[], actual: (number | null)[], target: number[], forPrint = false,
): ChartConfiguration<'line'> {
  return {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: rule.label,
          data: actual,
          borderColor: C.series1,
          backgroundColor: C.series1,
          borderWidth: 2,
          pointRadius: 4,
          pointHoverRadius: 6,
          pointBorderColor: C.surface,
          pointBorderWidth: 2,
          tension: 0.3,
          cubicInterpolationMode: 'monotone',
          spanGaps: true,
        },
        {
          label: 'Target',
          data: target,
          borderColor: C.target,
          backgroundColor: C.target,
          borderWidth: 1.5,
          borderDash: [5, 4],
          pointRadius: 0,
          pointHoverRadius: 0,
          tension: 0,
        },
      ],
    },
    options: {
      responsive: !forPrint,
      maintainAspectRatio: false,
      animation: forPrint ? false : { duration: 250 },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          ...tooltip,
          enabled: !forPrint,
          callbacks: { label: (ctx) => ` ${ctx.dataset.label}: ${formatValue(rule, ctx.parsed.y)}` },
        },
      },
      scales: {
        x: { grid: { display: false }, border: { color: C.grid }, ticks: { color: C.ink2 } },
        y: {
          grid: { color: C.grid },
          border: { display: false },
          ticks: { color: C.ink2, maxTicksLimit: 5, callback: (v) => formatValue(rule, Number(v)) },
          grace: '8%',
        },
      },
    },
  }
}

/** Overall score per branch, sorted, horizontal bars. */
export function rankingConfig(labels: string[], scores: number[], onClick?: (i: number) => void): ChartConfiguration<'bar'> {
  return {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'Overall score',
        data: scores,
        backgroundColor: C.series1,
        hoverBackgroundColor: '#1b64be',
        borderRadius: 4,
        borderSkipped: 'start',
        barPercentage: 0.7,
        categoryPercentage: 0.9,
      }],
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 250 },
      onClick: (_e, els) => { if (els[0] && onClick) onClick(els[0].index) },
      onHover: (e, els) => {
        const t = e.native?.target as HTMLElement | undefined
        if (t) t.style.cursor = els.length && onClick ? 'pointer' : 'default'
      },
      plugins: {
        legend: { display: false },
        tooltip: { ...tooltip, displayColors: false, callbacks: { label: (ctx) => ` Score: ${Number(ctx.parsed.x).toFixed(0)} / 100` } },
      },
      scales: {
        x: { min: 0, max: 100, grid: { color: C.grid }, border: { display: false }, ticks: { color: C.ink2, stepSize: 25 } },
        y: { grid: { display: false }, border: { color: C.grid }, ticks: { color: C.ink, font: { size: 12 } } },
      },
    },
  }
}

/** Renders a chart off-screen and returns a PNG data URL (for the PDF). */
export function renderChartImage(config: ChartConfiguration, width: number, height: number): string {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.style.width = `${width}px`
  canvas.style.height = `${height}px`
  const host = document.createElement('div')
  host.style.cssText = `position:fixed;left:-10000px;top:0;width:${width}px;height:${height}px`
  host.appendChild(canvas)
  document.body.appendChild(host)
  const chart = new Chart(canvas, {
    ...config,
    options: { ...(config.options ?? {}), responsive: false, animation: false, devicePixelRatio: 2 },
  } as ChartConfiguration)
  const url = chart.toBase64Image('image/png', 1)
  chart.destroy()
  host.remove()
  return url
}
