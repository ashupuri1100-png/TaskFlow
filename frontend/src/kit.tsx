import { ArrowDown, ArrowRight, ArrowUp, ChevronsUp, CircleAlert, Clock3, Database, FileText, Inbox, Layers3, LoaderCircle, Mail, Minus, Plus, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import { dateTime, priorityLabels, statusLabels, typeLabels, type Job, type JobStatus, type JobType, type Priority } from './contracts';

export const typeIcons = { EMAIL: Mail, REPORT: FileText, DATA_PROCESSING: Database };
export const statusColors: Record<JobStatus, string> = {
  COMPLETED: '#28b88a', RUNNING: '#5287ef', PENDING: '#eaa447', RETRY_WAIT: '#f0c36c',
  FAILED: '#ee6c7d', DEAD_LETTER: '#9a72eb', CANCELLED: '#a6adbf',
};
export const initials = (name: string) => name.split(/\s+/).slice(0, 2).map(piece => piece[0]?.toUpperCase()).join('');
export function Brand() { return <span className="brand"><span className="logo-mark"><Layers3 size={21} strokeWidth={2.1} /></span><span>TaskFlow</span></span>; }
export function PageIntro({ title, description, actions, eyebrow }: { title: string; description: string; actions?: ReactNode; eyebrow?: ReactNode }) {
  return <div className="page-intro"><div>{eyebrow}<h1>{title}</h1><p>{description}</p></div>{actions && <div className="intro-actions">{actions}</div>}</div>;
}
export function NewJobLink({ label = 'New job' }: { label?: string }) { return <Link className="button primary" to="/jobs/new"><Plus size={17} />{label}</Link>; }
export function RefreshButton({ busy, onClick }: { busy: boolean; onClick: () => void }) {
  return <button type="button" className="button secondary" onClick={onClick} disabled={busy}><RefreshCw size={15} className={busy ? 'spin' : ''} />Refresh</button>;
}
export function StatusBadge({ status }: { status: JobStatus }) { return <span className={`badge status-${status.toLowerCase()}`}><i />{statusLabels[status]}</span>; }
export function PriorityBadge({ priority }: { priority: Priority }) {
  const Icon = { LOW: ArrowDown, MEDIUM: Minus, HIGH: ArrowUp, CRITICAL: ChevronsUp }[priority];
  return <span className={`priority priority-${priority.toLowerCase()}`}><Icon size={13} strokeWidth={2.35} />{priorityLabels[priority]}</span>;
}
export function TypeMark({ type }: { type: JobType }) { const Icon = typeIcons[type]; return <span className={`type-mark type-${type.toLowerCase()}`}><Icon size={16} /></span>; }
export function CardTitle({ title, caption, extra }: { title: string; caption?: string; extra?: ReactNode }) {
  return <div className="card-heading"><div><h2>{title}</h2>{caption && <p>{caption}</p>}</div>{extra}</div>;
}
export function Empty({ title, description, action, activity }: { title: string; description: string; action?: ReactNode; activity?: boolean }) {
  const Icon = activity ? Clock3 : Inbox;
  return <div className="empty"><span className="empty-icon"><Icon size={23} /></span><strong>{title}</strong><p>{description}</p>{action}</div>;
}
export function ErrorBox({ message, retry }: { message: string; retry?: () => void }) {
  return <div className="error-box" role="alert"><CircleAlert size={18} /><span>{message}</span>{retry && <button type="button" className="button small secondary" onClick={retry}>Try again</button>}</div>;
}
export function Skeleton({ rows = 3 }: { rows?: number }) { return <div className="skeleton-group" role="status" aria-label="Loading">{Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton" />)}</div>; }
export function Spinner() { return <LoaderCircle size={18} className="spin" aria-hidden="true" />; }
export function JobTable({ items, actions, compact = false }: { items: Job[]; actions?: (job: Job) => ReactNode; compact?: boolean }) {
  return <div className="table-scroll"><table className={`job-table${compact ? ' compact' : ''}`}>
    <thead><tr><th scope="col">Job type</th><th scope="col">Status</th><th scope="col">Priority</th>{!compact && <th scope="col">Attempts</th>}<th scope="col">Created</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
    <tbody>{items.map(job => <tr key={job.id}>
      <td><Link className="type-cell" to={`/jobs/${job.id}`}><TypeMark type={job.type} /><span><strong>{typeLabels[job.type]}</strong><small>#{job.id.slice(0, 8)}</small></span></Link></td>
      <td><StatusBadge status={job.status} /></td><td><PriorityBadge priority={job.priority} /></td>
      {!compact && <td className="muted tabular">{job.cycleAttempts} / {job.maxAttempts}</td>}
      <td className="muted nowrap"><time dateTime={job.createdAt}>{dateTime(job.createdAt)}</time></td>
      <td><div className="row-actions">{actions?.(job)}<Link to={`/jobs/${job.id}`} className="icon-button" title="View job details" aria-label={`View ${typeLabels[job.type]} job ${job.id.slice(0, 8)}`}><ArrowRight size={16} /></Link></div></td>
    </tr>)}</tbody>
  </table></div>;
}
