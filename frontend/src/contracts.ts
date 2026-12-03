export const statuses = ['PENDING','RUNNING','COMPLETED','RETRY_WAIT','FAILED','DEAD_LETTER','CANCELLED'] as const;
export const priorities = ['LOW','MEDIUM','HIGH','CRITICAL'] as const;
export const jobTypes = ['EMAIL','REPORT','DATA_PROCESSING'] as const;
export type JobStatus = typeof statuses[number];
export type Priority = typeof priorities[number];
export type JobType = typeof jobTypes[number];
export type AttemptStatus = 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'ABANDONED';
export type EventType = 'SUBMITTED' | 'CLAIMED' | 'COMPLETED' | 'RETRY_SCHEDULED' | 'FAILED' | 'DEAD_LETTERED' | 'CANCELLED' | 'MANUAL_RETRY' | 'LEASE_EXPIRED';
export type Payload = Record<string, unknown>;
export interface Profile { id: string; name: string; email: string; createdAt: string }
export interface Session { accessToken: string; tokenType: string; expiresAt: string; user: Profile }
export interface JobInput { type: JobType; priority: Priority; payload: Payload; maxAttempts: number; idempotencyKey?: string }
export interface Job {
  id: string; type: JobType; priority: Priority; status: JobStatus; payload: Payload; result: Payload | null;
  attemptCount: number; cycleAttempts: number; maxAttempts: number; idempotencyKey: string | null;
  createdAt: string; updatedAt: string; availableAt: string; startedAt: string | null; completedAt: string | null; lastError: string | null;
}
export interface Attempt { id: string; number: number; status: AttemptStatus; startedAt: string; finishedAt: string | null; error: string | null }
export interface JobEvent { id: string; jobId: string; jobType: JobType; type: EventType; message: string; createdAt: string }
export interface Stats { total: number; byStatus: Record<JobStatus, number>; byPriority: Record<Priority, number>; successRate: number; recentActivity: JobEvent[] }
export interface Page<T> { items: T[]; page: number; size: number; totalElements: number; totalPages: number }
export interface JobFilters { page: number; size: number; q?: string; status?: JobStatus; priority?: Priority }
export const canCancel = (status: JobStatus) => status === 'PENDING' || status === 'RETRY_WAIT';
export const canRetry = (status: JobStatus) => status === 'FAILED' || status === 'DEAD_LETTER';
export const typeLabels: Record<JobType, string> = { EMAIL: 'Email', REPORT: 'Report', DATA_PROCESSING: 'Data Processing' };
export const statusLabels: Record<JobStatus, string> = {
  PENDING: 'Pending', RUNNING: 'Running', COMPLETED: 'Completed', RETRY_WAIT: 'Retry wait',
  FAILED: 'Failed', DEAD_LETTER: 'Dead letter', CANCELLED: 'Cancelled',
};
export const priorityLabels: Record<Priority, string> = { LOW: 'Low', MEDIUM: 'Medium', HIGH: 'High', CRITICAL: 'Critical' };
export const eventLabels: Record<EventType, string> = {
  SUBMITTED: 'Job submitted', CLAIMED: 'Execution started', COMPLETED: 'Job completed', RETRY_SCHEDULED: 'Retry scheduled',
  FAILED: 'Job failed', DEAD_LETTERED: 'Moved to dead letter', CANCELLED: 'Job cancelled', MANUAL_RETRY: 'Job requeued', LEASE_EXPIRED: 'Worker lease expired',
};
const numberFormat = Intl.NumberFormat();
const dateFormat = Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
export const fmt = (value: number) => numberFormat.format(value);
export const dateTime = (value?: string | null) => value ? dateFormat.format(new Date(value)) : '—';
export function relativeTime(value: string) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}
export function parsePayload(value: string): Payload {
  let parsed: unknown;
  try { parsed = JSON.parse(value); } catch { throw new Error('Enter valid JSON. Check quotes, brackets, and trailing commas.'); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Payload must be a JSON object.');
  const serialized = JSON.stringify(parsed);
  if (new TextEncoder().encode(serialized).length > 32_768) throw new Error('Payload must be 32 KiB or smaller.');
  if (serialized.includes('\\u0000')) throw new Error('Payload cannot contain null characters.');
  return parsed as Payload;
}
