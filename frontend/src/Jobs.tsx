import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Braces, Check, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Clipboard, Clock3, CodeXml, FilterX, RotateCcw, Search, Send, X } from 'lucide-react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { describeError, errorFields, jobApi } from './api';
import { canCancel, canRetry, dateTime, fmt, jobTypes, parsePayload, priorities, priorityLabels, statuses, statusLabels, typeLabels, type Job, type JobStatus, type JobType, type Priority } from './contracts';
import { ActivityRow } from './queue-visuals';
import { CardTitle, Empty, ErrorBox, JobTable, NewJobLink, PageIntro, PriorityBadge, RefreshButton, Skeleton, Spinner, StatusBadge, TypeMark } from './kit';
import { useRequest, useWorkspace } from './state';

type Action = 'cancel' | 'retry';
function ConfirmAction({ job, action, close, onDone }: { job: Job; action: Action; close: () => void; onDone: () => void }) {
  const { notify } = useWorkspace();
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { ref.current?.showModal(); }, []);
  async function run() {
    setBusy(true); setError('');
    try {
      await jobApi[action](job.id);
      notify(action === 'cancel' ? 'Job cancelled.' : 'Job added back to the queue.');
      onDone(); close();
    } catch (cause) { setError(describeError(cause)); } finally { setBusy(false); }
  }
  return <dialog ref={ref} className="dialog" onCancel={e => { e.preventDefault(); if (!busy) close(); }} aria-labelledby="confirmation-title">
    <div className="dialog-top"><span className={`metric-icon tone-${action === 'cancel' ? 'rose' : 'violet'}`}>{action === 'cancel' ? <X size={19} /> : <RotateCcw size={18} />}</span>
      <button className="icon-button" type="button" onClick={close} disabled={busy} aria-label="Close dialog"><X size={18} /></button></div>
    <h2 id="confirmation-title">{action === 'cancel' ? 'Cancel this job?' : 'Retry this job?'}</h2>
    <p>{action === 'cancel' ? 'This job will be removed from the queue and will not run.' : 'This job will be requeued with a fresh retry budget. Its execution history is preserved.'}</p>
    {error && <ErrorBox message={error} />}
    <div className="dialog-actions"><button className="button secondary" type="button" onClick={close} disabled={busy}>Go back</button>
      <button className={`button ${action === 'cancel' ? 'danger' : 'primary'}`} type="button" disabled={busy} onClick={run}>{busy && <Spinner />}{action === 'cancel' ? 'Cancel job' : 'Retry job'}</button></div>
  </dialog>;
}

export function Jobs() {
  const [params, setParams] = useSearchParams();
  const rawPage = Number(params.get('page') || 0);
  const page = Number.isInteger(rawPage) && rawPage >= 0 && rawPage <= 1000000 ? rawPage : 0;
  const q = (params.get('q') || '').slice(0, 100);
  const rawStatus = params.get('status') as JobStatus | null;
  const rawPriority = params.get('priority') as Priority | null;
  const status = rawStatus && statuses.includes(rawStatus) ? rawStatus : undefined;
  const priority = rawPriority && priorities.includes(rawPriority) ? rawPriority : undefined;
  const load = useCallback(() => jobApi.list({ page, size: 10, q: q || undefined, status, priority }), [page, q, status, priority]);
  const { data, busy, error, refresh } = useRequest(load, 8000);
  const [selected, setSelected] = useState<{ job: Job; action: Action } | null>(null);
  function filter(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value && (key !== 'page' || value !== '0')) next.set(key, value); else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next, { replace: key === 'q' });
  }
  return <>
    <PageIntro title="Jobs" description="Search, monitor, and manage every job in your queue." actions={<><RefreshButton busy={busy} onClick={refresh} /><NewJobLink /></>} />
    <section className="card jobs-card">
      <CardTitle title="All jobs" caption={data ? `${fmt(data.totalElements)} ${data.totalElements === 1 ? 'job' : 'jobs'} found` : 'Your workspace queue'} />
      <div className="job-filters">
        <label className="search-control"><Search size={17} /><span className="sr-only">Search by job type</span><input value={q} placeholder="Search by job type…" maxLength={100} onChange={e => filter('q', e.target.value)} />{q && <button className="icon-button" type="button" aria-label="Clear search" onClick={() => filter('q', '')}><X size={15} /></button>}</label>
        <label className="select-wrap"><span className="sr-only">Status</span><select value={status || ''} onChange={e => filter('status', e.target.value)}><option value="">All statuses</option>{statuses.map(item => <option value={item} key={item}>{statusLabels[item]}</option>)}</select><ChevronDown size={15} /></label>
        <label className="select-wrap"><span className="sr-only">Priority</span><select value={priority || ''} onChange={e => filter('priority', e.target.value)}><option value="">All priorities</option>{priorities.map(item => <option value={item} key={item}>{priorityLabels[item]}</option>)}</select><ChevronDown size={15} /></label>
        {(q || status || priority) && <button type="button" className="button ghost" onClick={() => setParams({})}><FilterX size={15} />Clear filters</button>}
      </div>
      {error && <ErrorBox message={error} retry={refresh} />}
      {data ? data.items.length ? <JobTable items={data.items} actions={job => <>
        {canCancel(job.status) && <button className="icon-button" type="button" title="Cancel job" aria-label={`Cancel job ${job.id.slice(0, 8)}`} onClick={() => setSelected({ job, action: 'cancel' })}><X size={16} /></button>}
        {canRetry(job.status) && <button className="icon-button" type="button" title="Retry job" aria-label={`Retry job ${job.id.slice(0, 8)}`} onClick={() => setSelected({ job, action: 'retry' })}><RotateCcw size={15} /></button>}
      </>} /> : <Empty title={q || status || priority ? 'No matching jobs' : 'No jobs to display'} description={q || status || priority ? 'Try a different search or clear your filters.' : 'Submit a new job to see it appear in this queue.'} action={q || status || priority ? <button className="button secondary" onClick={() => setParams({})}>Clear filters</button> : <NewJobLink />} /> : busy ? <Skeleton rows={6} /> : null}
      {data && (data.totalPages > 1 || page > 0) && <div className="pagination"><span>Page {page + 1} of {Math.max(1, data.totalPages)}</span><div><button type="button" className="button secondary small" disabled={!page} onClick={() => filter('page', String(page - 1))}><ChevronLeft size={16} />Previous</button><button type="button" className="button secondary small" disabled={page + 1 >= data.totalPages} onClick={() => filter('page', String(page + 1))}>Next<ChevronRight size={16} /></button></div></div>}
    </section>
    {selected && <ConfirmAction {...selected} close={() => setSelected(null)} onDone={refresh} />}
  </>;
}

const jobTypeHelp: Record<JobType, string> = { EMAIL: 'Simulate email delivery', REPORT: 'Generate a simulated report', DATA_PROCESSING: 'Summarize a list of values' };
const examplePayload: Record<JobType, object> = {
  EMAIL: { subject: 'Weekly update', scenario: 'success' },
  REPORT: { title: 'Weekly activity', sections: ['Overview', 'Results'] },
  DATA_PROCESSING: { values: [10, 20, 30] },
};
export function CreateJob() {
  const navigate = useNavigate();
  const { notify } = useWorkspace();
  const [type, setType] = useState<JobType>('REPORT');
  const [priority, setPriority] = useState<Priority>('MEDIUM');
  const [payload, setPayload] = useState('{\n  \n}');
  const [maxAttempts, setMax] = useState('3');
  const [key, setKey] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  function payloadChange(value: string) { setPayload(value); setFields(prev => ({ ...prev, payload: '' })); }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError('');
    const next: Record<string, string> = {};
    let parsed: ReturnType<typeof parsePayload> = {};
    try { parsed = parsePayload(payload); } catch (cause) { next.payload = describeError(cause); }
    const max = Number(maxAttempts);
    if (!Number.isInteger(max) || max < 1 || max > 10) next.maxAttempts = 'Enter a whole number from 1 to 10.';
    if (key.trim() && !/^[!-~]{1,128}$/.test(key.trim())) next.idempotencyKey = 'Use up to 128 printable ASCII characters without spaces.';
    setFields(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const result = await jobApi.create({ type, priority, payload: parsed, maxAttempts: max, idempotencyKey: key.trim() || undefined });
      notify(result.replayed ? 'Existing job returned for this idempotency key.' : 'Job queued successfully.');
      navigate(`/jobs/${result.job.id}`);
    } catch (cause) { setError(describeError(cause)); setFields(errorFields(cause)); }
    finally { setBusy(false); }
  }
  return <>
    <PageIntro title="Create job" description="Configure a background task and submit it to your queue." eyebrow={<Link className="back-link" to="/jobs"><ArrowLeft size={15} />Back to jobs</Link>} />
    <form className="create-layout" onSubmit={submit} noValidate>
      <section className="card form-card">
        <CardTitle title="Job configuration" caption="Choose your task type and provide the information it needs." />
        {error && <ErrorBox message={error} />}
        <fieldset><legend>Job type <span className="required">*</span></legend><div className="type-options">{jobTypes.map(value => <label className={`type-option${type === value ? ' selected' : ''}`} key={value}>
          <input type="radio" name="job-type" value={value} checked={type === value} onChange={() => setType(value)} /><TypeMark type={value} /><strong>{typeLabels[value]}</strong><small>{jobTypeHelp[value]}</small>{type === value && <Check className="option-check" size={15} />}
        </label>)}</div></fieldset>
        <div className="field"><div className="label-row"><label htmlFor="payload">JSON payload <span className="required">*</span></label><button type="button" className="text-link" onClick={() => payloadChange(JSON.stringify(examplePayload[type], null, 2))}><CodeXml size={15} />Use example</button></div>
          <div className="editor"><div className="editor-top"><Braces size={15} /> payload.json</div><textarea id="payload" aria-invalid={!!fields.payload} aria-describedby={fields.payload ? 'payload-error' : undefined} value={payload} onChange={e => payloadChange(e.target.value)} spellCheck={false} rows={9} maxLength={65536} /></div>
          {fields.payload ? <span id="payload-error" className="field-error" role="alert">{fields.payload}</span> : <small>Enter a valid JSON object. Maximum size: 32 KiB.</small>}
        </div>
        <div className="form-footer"><Link to="/jobs" className="button secondary">Cancel</Link><button type="submit" className="button primary" disabled={busy}>{busy ? <Spinner /> : <Send size={16} />}{busy ? 'Submitting…' : 'Submit job'}</button></div>
      </section>
      <div className="form-side">
        <section className="card form-card"><CardTitle title="Queue settings" caption="Control job priority and retries." />
          <label className="field"><span>Priority</span><span className="select-wrap"><select value={priority} onChange={e => setPriority(e.target.value as Priority)}>{priorities.map(item => <option value={item} key={item}>{priorityLabels[item]}</option>)}</select><ChevronDown size={16} /></span><small>Higher priorities are handled first, with aging for older jobs.</small></label>
          <label className="field"><span>Maximum attempts</span><input value={maxAttempts} onChange={e => setMax(e.target.value)} type="number" min={1} max={10} aria-invalid={!!fields.maxAttempts} />{fields.maxAttempts ? <small className="field-error">{fields.maxAttempts}</small> : <small>Includes the first run and automatic retries.</small>}</label>
          <label className="field"><span>Idempotency key <small>Optional</small></span><input value={key} onChange={e => setKey(e.target.value)} maxLength={128} placeholder="e.g. report-2026-01" aria-invalid={!!fields.idempotencyKey} />{fields.idempotencyKey ? <small className="field-error">{fields.idempotencyKey}</small> : <small>Reuse a key to retrieve the same job instead of creating another.</small>}</label>
        </section>
        <div className="info-callout"><CircleHelp size={18} /><div><strong>Simulation mode</strong><p>Handlers run safely without sending email or connecting to production services.</p></div></div>
      </div>
    </form>
  </>;
}

export function JobDetails() {
  const { id = '' } = useParams();
  const { notify } = useWorkspace();
  const [action, setAction] = useState<Action | null>(null);
  const load = useCallback(async () => {
    const [job, attempts, events] = await Promise.all([jobApi.get(id), jobApi.attempts(id), jobApi.events(id)]);
    return { job, attempts, events };
  }, [id]);
  const { data, busy, error, refresh } = useRequest(load, 3500);
  const job = data?.job;
  const back = <Link className="back-link" to="/jobs"><ArrowLeft size={15} />Back to jobs</Link>;
  async function copy() {
    try { await navigator.clipboard.writeText(id); notify('Job ID copied.'); }
    catch { notify('Could not copy the job ID. Select the ID to copy it manually.', 'error'); }
  }
  return <>
    <PageIntro title={job ? `${typeLabels[job.type]} job` : 'Job details'} description={job ? 'Inspect the job, its payload and every execution attempt.' : 'View the current status and execution history.'} eyebrow={back} actions={<><RefreshButton busy={busy} onClick={refresh} />{job && canCancel(job.status) && <button className="button danger-outline" type="button" onClick={() => setAction('cancel')}><X size={16} />Cancel job</button>}{job && canRetry(job.status) && <button className="button primary" type="button" onClick={() => setAction('retry')}><RotateCcw size={16} />Retry job</button>}</>} />
    {error && <ErrorBox message={error} retry={refresh} />}
    {!job && busy && <section className="card form-card"><Skeleton rows={5} /></section>}
    {job && data && <>
      <section className="card form-card job-overview"><CardTitle title="Job overview" caption="State and timing information" extra={<StatusBadge status={job.status} />} />
        <dl className="definition-grid">
          <div className="wide"><dt>Job ID</dt><dd><code>{job.id}</code><button className="icon-button" onClick={copy} type="button" aria-label="Copy job ID"><Clipboard size={15} /></button></dd></div>
          <div><dt>Job type</dt><dd>{typeLabels[job.type]}</dd></div><div><dt>Priority</dt><dd><PriorityBadge priority={job.priority} /></dd></div>
          <div><dt>Created</dt><dd>{dateTime(job.createdAt)}</dd></div><div><dt>Last updated</dt><dd>{dateTime(job.updatedAt)}</dd></div>
          <div><dt>Started</dt><dd>{dateTime(job.startedAt)}</dd></div><div><dt>Completed / closed</dt><dd>{dateTime(job.completedAt)}</dd></div>
          <div><dt>Total attempts</dt><dd>{job.attemptCount}</dd></div><div><dt>Current cycle budget</dt><dd>{job.cycleAttempts} / {job.maxAttempts} attempts</dd></div>
          <div><dt>Idempotency key</dt><dd className="break-any">{job.idempotencyKey || '—'}</dd></div><div><dt>Available at</dt><dd>{dateTime(job.availableAt)}</dd></div>
        </dl>
        {job.lastError && <ErrorBox message={`Last error: ${job.lastError}`} />}
        {job.status === 'RETRY_WAIT' && <div className="info-callout"><Clock3 size={17} /><span>Next retry is available {dateTime(job.availableAt)}.</span></div>}
      </section>
      <div className="detail-grid detail-columns">
        <section className="card form-card"><CardTitle title="Payload" caption="JSON submitted with the job" /><pre className="json-block">{JSON.stringify(job.payload, null, 2)}</pre>{job.result && <><h3 className="section-subheading">Result</h3><pre className="json-block">{JSON.stringify(job.result, null, 2)}</pre></>}</section>
        <section className="card activity-card"><CardTitle title="Event timeline" caption="Audit trail for this job" />{data.events.length ? <div className="activity-list">{[...data.events].reverse().map(event => <ActivityRow key={event.id} event={event} detailed />)}</div> : <Empty title="No events yet" description="Timeline entries will appear here." activity />}</section>
      </div>
      <section className="card latest-card details-history"><CardTitle title="Execution history" caption="All attempts across every retry cycle" />{data.attempts.length ? <div className="table-scroll"><table className="job-table"><thead><tr>{['Attempt', 'Status', 'Started', 'Finished', 'Error'].map(title => <th scope="col" key={title}>{title}</th>)}</tr></thead><tbody>{data.attempts.map(value => <tr key={value.id}><td>#{value.number}</td><td><span className={`badge status-${value.status === 'SUCCEEDED' ? 'completed' : value.status.toLowerCase()}`}><i />{value.status.charAt(0) + value.status.slice(1).toLowerCase()}</span></td><td className="nowrap">{dateTime(value.startedAt)}</td><td className="nowrap">{dateTime(value.finishedAt)}</td><td>{value.error || '—'}</td></tr>)}</tbody></table></div> : <Empty title="No attempts yet" description="Attempts will appear after a worker claims the job." />}</section>
      {action && <ConfirmAction job={job} action={action} close={() => setAction(null)} onDone={refresh} />}
    </>}
  </>;
}
