import type { Status } from '../playbook'
import { STATUS_ICON, STATUS_LABEL } from '../metrics'

/** Status is never color alone: icon + label + color. */
export function StatusBadge({ status, compact = false }: { status: Status | null; compact?: boolean }) {
  if (!status) return <span className="badge badge-none">No data</span>
  return (
    <span className={`badge badge-${status}`} title={STATUS_LABEL[status]}>
      <span className="badge-icon" aria-hidden>{STATUS_ICON[status]}</span>
      {compact ? <span className="sr-only">{STATUS_LABEL[status]}</span> : STATUS_LABEL[status]}
    </span>
  )
}

export function StatusCounts({ counts }: { counts: Record<Status, number> }) {
  return (
    <div className="status-counts">
      {(['good', 'warning', 'critical'] as Status[]).map((s) => (
        <span key={s} className={`count count-${s}`}>
          <span className="badge-icon" aria-hidden>{STATUS_ICON[s]}</span> {counts[s]} {STATUS_LABEL[s].toLowerCase()}
        </span>
      ))}
    </div>
  )
}
