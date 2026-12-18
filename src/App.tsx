import { useCallback, useEffect, useMemo, useState } from 'react'
import { currentUser, signOut, type User } from './auth'
import {
  clearSavedDataset, formatMonth, loadSampleDataset, loadSavedDataset, mergeIntoDataset, monthsOf, saveDataset,
  type ParsedSheet,
} from './data'
import type { Dataset } from './types'
import { Login } from './components/Login'
import { SummaryView } from './components/SummaryView'
import { BranchView } from './components/BranchView'
import { UploadPanel } from './components/UploadPanel'

const SUMMARY = '__summary__'

function tabFromHash(): string {
  const m = location.hash.match(/^#\/branch\/(.+)$/)
  return m ? decodeURIComponent(m[1]) : SUMMARY
}

export default function App() {
  const [user, setUser] = useState<User | null>(currentUser())
  const [ds, setDs] = useState<Dataset | null>(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState(tabFromHash())
  const [month, setMonth] = useState('')
  const [showUpload, setShowUpload] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [toast, setToast] = useState('')

  useEffect(() => {
    const saved = loadSavedDataset()
    if (saved) setDs(saved)
    else loadSampleDataset().then(setDs).catch((e) => setError(String(e.message ?? e)))
  }, [])

  useEffect(() => {
    const onHash = () => setTab(tabFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const months = useMemo(() => (ds ? monthsOf(ds) : []), [ds])
  useEffect(() => {
    if (months.length && !months.includes(month)) setMonth(months[months.length - 1])
  }, [months, month])

  const branches = ds?.baseline.map((b) => b.Branch) ?? []
  const activeTab = tab !== SUMMARY && !branches.includes(tab) ? SUMMARY : tab

  const openTab = useCallback((t: string) => {
    location.hash = t === SUMMARY ? '' : `#/branch/${encodeURIComponent(t)}`
    setTab(t)
    window.scrollTo({ top: 0 })
  }, [])

  function flash(msg: string) {
    setToast(msg)
    window.setTimeout(() => setToast(''), 4000)
  }

  function applyUpload(sheets: ParsedSheet[]) {
    if (!ds) return
    const next = mergeIntoDataset(ds, sheets)
    setDs(next)
    saveDataset(next)
    setShowUpload(false)
    const newMonths = [...new Set(sheets.flatMap((s) => s.months))].sort()
    if (newMonths.length) setMonth(newMonths[newMonths.length - 1])
    flash(`Data updated from ${sheets.length} file(s)${newMonths.length ? ` · now showing ${formatMonth(newMonths[newMonths.length - 1])}` : ''}.`)
  }

  async function resetData() {
    clearSavedDataset()
    setShowUpload(false)
    const fresh = await loadSampleDataset()
    setDs(fresh)
    setMonth(monthsOf(fresh).at(-1) ?? '')
    flash('Sample data restored.')
  }

  async function exportPdf() {
    if (!ds || activeTab === SUMMARY) return
    setExporting(true)
    try {
      const { exportBranchPdf } = await import('./pdf')
      await exportBranchPdf(ds, activeTab, month, months)
    } catch (e) {
      flash(`PDF export failed: ${String((e as Error).message ?? e)}`)
    } finally {
      setExporting(false)
    }
  }

  if (!user) return <Login onSignIn={setUser} />

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden>▦</span>
          <div>
            <div className="brand-name">Branch Performance</div>
            <div className="brand-sub">Demo · fictional data</div>
          </div>
        </div>
        <div className="topbar-right">
          {months.length > 0 && (
            <label className="month-picker">
              <span className="muted">Month</span>
              <select value={month} onChange={(e) => setMonth(e.target.value)}>
                {[...months].reverse().map((m) => <option key={m} value={m}>{formatMonth(m)}</option>)}
              </select>
            </label>
          )}
          {user.role === 'admin' && (
            <button className="btn" onClick={() => setShowUpload(true)}>⤒ Upload data</button>
          )}
          <div className="user">
            <span className="avatar" aria-hidden>{user.name[0]}</span>
            <span className="user-name">{user.name}<span className="muted"> · {user.role}</span></span>
            <button className="btn btn-ghost" onClick={() => { signOut(); setUser(null) }}>Sign out</button>
          </div>
        </div>
      </header>

      <nav className="tabs" aria-label="Branches">
        <button className={`tab ${activeTab === SUMMARY ? 'active' : ''}`} onClick={() => openTab(SUMMARY)}>All branches</button>
        {branches.map((b) => (
          <button key={b} className={`tab ${activeTab === b ? 'active' : ''}`} onClick={() => openTab(b)}>{b}</button>
        ))}
      </nav>

      <main className="main">
        {error && <div className="notice error">Could not load data: {error}</div>}
        {!ds && !error && <div className="loading">Loading sample data…</div>}
        {ds && month && (activeTab === SUMMARY ? (
          <SummaryView ds={ds} month={month} months={months} onOpenBranch={openTab} />
        ) : (
          <BranchView key={activeTab} ds={ds} branch={activeTab} month={month} months={months} onExport={exportPdf} exporting={exporting} />
        ))}
      </main>

      <footer className="footer muted">
        {ds?.source === 'uploaded' ? 'Showing uploaded data (saved in this browser).' : 'Showing bundled sample data.'} All branch names and figures are fictional.
      </footer>

      {showUpload && ds && (
        <UploadPanel knownBranches={branches} onApply={applyUpload} onReset={resetData} onClose={() => setShowUpload(false)} />
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  )
}
