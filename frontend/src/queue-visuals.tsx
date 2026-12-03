import { ArrowDownRight, Box, Check, Clock3, GitFork, Play, Plus, RotateCcw, TriangleAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { eventLabels, relativeTime, typeLabels, type EventType, type JobEvent } from './contracts';

export function PipelineArt() {
  return <svg className="pipeline-art" viewBox="0 0 540 192" fill="none" aria-hidden="true" focusable="false">
    <defs>
      <pattern id="pipeline-grid" width="30" height="30" patternUnits="userSpaceOnUse"><path d="M30 0H0V30" stroke="#a791ff" strokeOpacity=".24" strokeWidth=".7" /></pattern>
      <linearGradient id="pipeline-line" x1="55" y1="82" x2="490" y2="108" gradientUnits="userSpaceOnUse"><stop stopColor="#8e72ff" stopOpacity="0" /><stop offset=".45" stopColor="#b2a0ff" /><stop offset="1" stopColor="#b6a5ff" stopOpacity=".12" /></linearGradient>
      <radialGradient id="pipeline-glow"><stop stopColor="#8662fd" stopOpacity=".44" /><stop offset="1" stopColor="#5131b2" stopOpacity="0" /></radialGradient>
      <linearGradient id="pipeline-node" x1="276" y1="67" x2="320" y2="128" gradientUnits="userSpaceOnUse"><stop stopColor="#865cff" /><stop offset="1" stopColor="#5334b4" /></linearGradient>
      <linearGradient id="pipeline-mask-gradient"><stop stopColor="white" stopOpacity="0" /><stop offset=".32" stopColor="white" /><stop offset=".82" stopColor="white" /><stop offset="1" stopColor="white" stopOpacity="0" /></linearGradient>
      <mask id="pipeline-mask"><rect width="540" height="192" fill="url(#pipeline-mask-gradient)" /></mask>
    </defs>
    <ellipse cx="298" cy="96" rx="220" ry="94" fill="url(#pipeline-glow)" />
    <rect width="540" height="192" fill="url(#pipeline-grid)" mask="url(#pipeline-mask)" />
    <path d="M22 96H468M162 96h49q13 0 21-11l31-35q7-8 18-8h110M190 96q18 0 28 13l30 35q7 8 22 8h178M326 96h26q10 0 18-9l29-31q8-9 21-9h53M326 96h26q10 0 18 9l29 31q8 9 21 9h44" stroke="url(#pipeline-line)" strokeWidth="1" strokeDasharray="4 5" />
    <path d="M180 96h84m61 0h79" stroke="#9c80fa" strokeOpacity=".83" strokeWidth="1.2" />
    <path d="m241 92 4 4-4 4m-5-8 4 4-4 4m146-8 4 4-4 4m-5-8 4 4-4 4" stroke="#baa7ff" strokeOpacity=".82" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="203" cy="96" r="2.7" fill="#c3b2ff" /><circle cx="353" cy="96" r="2.7" fill="#c3b2ff" /><circle cx="391" cy="42" r="2" fill="#987bf5" /><circle cx="443" cy="145" r="2" fill="#987bf5" />
    <rect x="149" y="72" width="48" height="48" rx="12" fill="#251852" stroke="#8a6ed1" strokeOpacity=".74" />
    <rect x="154" y="77" width="38" height="38" rx="8" fill="#7458ba" fillOpacity=".19" />
    <path d="m163 91 10-5 10 5-10 5-10-5Zm0 5 10 5 10-5m-20 5 10 5 10-5" stroke="#c9b7ff" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" />
    <rect x="261" y="61" width="70" height="70" rx="20" fill="#7f58f4" fillOpacity=".14" stroke="#a280ff" strokeOpacity=".43" />
    <rect x="268" y="68" width="56" height="56" rx="15" fill="url(#pipeline-node)" stroke="#b79aff" />
    <path d="m299 81-12 17h9l-2 13 12-18h-9l2-12Z" stroke="#f7f1ff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <rect x="396" y="72" width="48" height="48" rx="12" fill="#251852" stroke="#8a6ed1" strokeOpacity=".74" />
    <rect x="401" y="77" width="38" height="38" rx="8" fill="#7458ba" fillOpacity=".19" />
    <circle cx="420" cy="96" r="9" stroke="#95f4ce" strokeWidth="1.5" /><path d="m416 96 2.6 2.6 5-5" stroke="#95f4ce" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M113 56h10m-5-5v10m340 26h8m-4-4v8m-104 63h8m-4-4v8" stroke="#9f84f5" strokeOpacity=".53" strokeLinecap="round" />
  </svg>;
}
const eventIcons: Record<EventType, { icon: typeof Check; tone: string }> = {
  SUBMITTED: { icon: Plus, tone: 'violet' }, CLAIMED: { icon: Play, tone: 'blue' }, COMPLETED: { icon: Check, tone: 'green' },
  RETRY_SCHEDULED: { icon: RotateCcw, tone: 'amber' }, FAILED: { icon: TriangleAlert, tone: 'rose' }, DEAD_LETTERED: { icon: Box, tone: 'lilac' },
  CANCELLED: { icon: ArrowDownRight, tone: 'gray' }, MANUAL_RETRY: { icon: GitFork, tone: 'violet' }, LEASE_EXPIRED: { icon: Clock3, tone: 'amber' },
};
export function ActivityRow({ event, detailed = false }: { event: JobEvent; detailed?: boolean }) {
  const { icon: Icon, tone } = eventIcons[event.type];
  const content = <><span className={`activity-icon tone-${tone}`}><Icon size={15} strokeWidth={2.2} /></span><span className="activity-text"><strong>{eventLabels[event.type]}</strong><small>{detailed ? event.message : `${typeLabels[event.jobType]} · #${event.jobId.slice(0, 8)}`}</small></span><time dateTime={event.createdAt} title={new Date(event.createdAt).toLocaleString()}>{relativeTime(event.createdAt)}</time></>;
  return detailed ? <div className="activity-row">{content}</div> : <Link className="activity-row" to={`/jobs/${event.jobId}`}>{content}</Link>;
}
