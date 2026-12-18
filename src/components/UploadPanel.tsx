import { useState, type ChangeEvent, type DragEvent } from 'react'
import { formatMonth, parseFile, sampleUrl, SHEET_LABEL, type ParsedSheet } from '../data'

interface Props {
  knownBranches: string[]
  onApply: (sheets: ParsedSheet[]) => void
  onReset: () => void
  onClose: () => void
}

export function UploadPanel({ knownBranches, onApply, onReset, onClose }: Props) {
  const [sheets, setSheets] = useState<ParsedSheet[]>([])
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)

  async function handleFiles(files: FileList | null) {
    if (!files?.length) return
    setBusy(true)
    const parsed = await Promise.all([...files].map((f) => parseFile(f, f.name, knownBranches)))
    setSheets(parsed)
    setBusy(false)
  }

  const valid = sheets.filter((s) => !s.errors.length)
  const onDrop = (e: DragEvent) => { e.preventDefault(); setDrag(false); handleFiles(e.dataTransfer.files) }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="upload-title" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2 id="upload-title">Upload monthly data</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <p className="muted">
          Upload any of the three sheets (baseline, monthly KPIs, service scorecard). Each file is checked before anything changes.
          Rows for a branch and month that already exist are replaced.
        </p>

        <label
          className={`dropzone ${drag ? 'drag' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
          onDragLeave={() => setDrag(false)}
          onDrop={onDrop}
        >
          <input type="file" accept=".xlsx" multiple onChange={(e: ChangeEvent<HTMLInputElement>) => handleFiles(e.target.files)} />
          <span className="dz-icon" aria-hidden>⤒</span>
          <span><strong>Choose .xlsx files</strong> or drop them here</span>
        </label>

        <div className="samples">
          <span className="muted">Try it with next month's sample files:</span>{' '}
          <a href={sampleUrl('next-month/monthly_kpis_2027-01.xlsx')} download>KPIs Jan 2027</a> ·{' '}
          <a href={sampleUrl('next-month/service_scorecard_2027-01.xlsx')} download>Scorecard Jan 2027</a>
          <br />
          <span className="muted">Templates (current sample data):</span>{' '}
          <a href={sampleUrl('baseline.xlsx')} download>Baseline</a> ·{' '}
          <a href={sampleUrl('monthly_kpis.xlsx')} download>Monthly KPIs</a> ·{' '}
          <a href={sampleUrl('service_scorecard.xlsx')} download>Service scorecard</a>
        </div>

        {busy && <p>Checking files…</p>}
        {sheets.length > 0 && (
          <ul className="check-list">
            {sheets.map((s) => (
              <li key={s.fileName} className={s.errors.length ? 'bad' : 'ok'}>
                <div className="check-head">
                  <span aria-hidden>{s.errors.length ? '✕' : '✓'}</span>
                  <strong>{s.fileName}</strong>
                  <span className="muted">
                    {s.kind ? SHEET_LABEL[s.kind] : 'Unknown sheet'}
                    {s.rows ? ` · ${s.rows} rows` : ''}
                    {s.months.length ? ` · ${s.months.map((m) => formatMonth(m, 'short')).join(', ')}` : ''}
                  </span>
                </div>
                {s.errors.slice(0, 5).map((e) => <div key={e} className="check-error">{e}</div>)}
                {s.errors.length > 5 && <div className="check-error">…and {s.errors.length - 5} more problems.</div>}
                {s.warnings.map((w) => <div key={w} className="check-warn">{w}</div>)}
              </li>
            ))}
          </ul>
        )}

        <div className="modal-foot">
          <button className="btn btn-ghost" onClick={() => { if (confirm('Restore the original sample data? Uploaded data will be removed.')) onReset() }}>
            Reset demo data
          </button>
          <div className="spacer" />
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={!valid.length} onClick={() => onApply(valid)}>
            {valid.length && valid.length < sheets.length ? `Apply ${valid.length} valid file(s)` : 'Apply update'}
          </button>
        </div>
      </div>
    </div>
  )
}
