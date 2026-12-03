import { useCallback } from 'react';
import { Activity, ArrowRight, ArrowUpRight, Check, CircleCheck, CircleX, Clock3, Inbox, Layers3, Play } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { jobApi } from './api';
import { fmt, priorities, priorityLabels, statusLabels, type JobStatus } from './contracts';
import { CardTitle, Empty, ErrorBox, JobTable, NewJobLink, PageIntro, RefreshButton, Skeleton, statusColors } from './kit';
import { useRequest } from './state';
import { ActivityRow, PipelineArt } from './queue-visuals';

const metricItems = [
  { name: 'Total jobs', key: 'total', icon: Layers3, tone: 'violet' },
  { name: 'Pending', key: 'PENDING', icon: Clock3, tone: 'amber' },
  { name: 'Running', key: 'RUNNING', icon: Play, tone: 'blue' },
  { name: 'Completed', key: 'COMPLETED', icon: CircleCheck, tone: 'green' },
  { name: 'Failed', key: 'FAILED', icon: CircleX, tone: 'rose' },
  { name: 'Dead letter', key: 'DEAD_LETTER', icon: Inbox, tone: 'lilac' },
] as const;
const chartOrder: JobStatus[] = ['COMPLETED', 'RUNNING', 'PENDING', 'RETRY_WAIT', 'FAILED', 'DEAD_LETTER', 'CANCELLED'];
const chartTooltip = { background: 'var(--surface)', border: '1px solid var(--line)', color: 'var(--ink)', borderRadius: 10, boxShadow: 'var(--shadow-float)', fontSize: 12 };
const axis = { fill: 'var(--muted)', fontSize: 11, fontFamily: 'inherit' };
export function Dashboard() {
  const load = useCallback(async () => { const [stats, recent] = await Promise.all([jobApi.stats(), jobApi.recent()]); return { stats, recent }; }, []);
  const { data, busy, error, refresh } = useRequest(load, 10_000);
  const stats = data?.stats;
  const distribution = chartOrder.map(key => ({ name: statusLabels[key], key, count: stats?.byStatus[key] || 0, color: statusColors[key] }));
  const segments = distribution.filter(item => item.count > 0);
  const priorityData = priorities.map((key, i) => ({ name: priorityLabels[key], count: stats?.byPriority[key] || 0, color: ['#c6b9fa','#a68df4','#8868ed','#704be6'][i] }));
  return <>
    <PageIntro title="Overview" description="Monitor and manage your background jobs in one place." actions={<><RefreshButton busy={busy} onClick={refresh} /><NewJobLink /></>} />
    <section className="hero">
      <PipelineArt />
      <div className="hero-copy"><p className="hero-tag"><span /> WORKFLOW MONITOR</p><h2>Keep work moving.</h2><p>Track every job from submission to completion.</p></div>
    </section>
    {error && <ErrorBox message={error} retry={refresh} />}
    <section className="metrics" aria-label="Job totals">{metricItems.map(({ name, key, icon: Icon, tone }) => <Link to={key === 'total' ? '/jobs' : `/jobs?status=${key}`} className="metric card" key={key}>
      <span className={`metric-icon tone-${tone}`}><Icon size={17} strokeWidth={2} /></span><ArrowUpRight className="metric-arrow" size={15} />
      <span className="metric-name">{name}</span><strong>{stats ? fmt(key === 'total' ? stats.total : stats.byStatus[key]) : '—'}</strong>
    </Link>)}</section>
    <div className="chart-grid">
      <section className="card chart-card" aria-label="Job status distribution">
        <CardTitle title="Job status distribution" caption="Breakdown by current job status" extra={<span className="success-chip"><Check size={14} />{stats ? `${stats.successRate}% success` : 'Success rate'}</span>} />
        {!stats ? <Skeleton rows={3} /> : <div className="distribution-body">
          <div className="donut" role="img" aria-label={`${stats.total} total jobs. ${distribution.map(item => `${item.name}: ${item.count}`).join(', ')}`}>
            {segments.length ? <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <PieChart><Pie data={segments} dataKey="count" nameKey="name" cx="50%" cy="50%" innerRadius="74%" outerRadius="96%" startAngle={90} endAngle={-270} paddingAngle={segments.length > 1 ? 2.5 : 0} stroke="none" cornerRadius={3} isAnimationActive={false}>
                {segments.map(item => <Cell key={item.key} fill={item.color} />)}
              </Pie><Tooltip contentStyle={chartTooltip} labelStyle={{ color: 'var(--ink)' }} itemStyle={{ color: 'var(--ink)' }} /></PieChart>
            </ResponsiveContainer> : <div className="empty-donut" />}
            <div className="donut-center"><strong>{fmt(stats.total)}</strong><small>Total jobs</small></div>
          </div>
          <div className="chart-legend">{distribution.map(({ color, name, key, count }) => <Link key={key} to={`/jobs?status=${key}`}><span><i style={{ backgroundColor: color }} />{name}</span><b>{fmt(count)}</b></Link>)}</div>
        </div>}
      </section>
      <section className="card chart-card" aria-label="Job priority distribution">
        <CardTitle title="Job priority distribution" caption="Volume at each priority level" />
        {!stats ? <Skeleton rows={3} /> : <div className="priority-chart" role="img" aria-label={priorityData.map(item => `${item.name}: ${item.count}`).join(', ')}>
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart data={priorityData} margin={{ top: 8, bottom: 0, right: 3, left: -21 }}>
              <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="4 4" />
              <XAxis dataKey="name" tick={axis} axisLine={false} tickLine={false} tickMargin={10} />
              <YAxis tick={axis} axisLine={false} tickLine={false} allowDecimals={false} width={48} tickMargin={7} domain={[0, (m: number) => Math.max(4, Math.ceil(m / 4) * 4)]} tickCount={5} />
              <Tooltip cursor={{ fill: 'var(--hover)' }} contentStyle={chartTooltip} itemStyle={{ color: 'var(--ink)' }} formatter={value => [value, 'Jobs']} />
              <Bar dataKey="count" radius={[5, 5, 0, 0]} maxBarSize={43} isAnimationActive={false}>{priorityData.map(item => <Cell key={item.name} fill={item.color} />)}</Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>}
      </section>
    </div>
    <div className="detail-grid dashboard-bottom">
      <section className="card latest-card">
        <CardTitle title="Recent jobs" caption="The latest jobs in your workspace" extra={<Link to="/jobs" className="text-link">View all jobs <ArrowRight size={15} /></Link>} />
        {!data ? <Skeleton /> : data.recent.length ? <JobTable items={data.recent} compact /> : <Empty title="No jobs yet" description="Create a job to start processing work." action={<NewJobLink />} />}
      </section>
      <section className="card activity-card">
        <CardTitle title="Recent activity" caption="Live updates from your workers" extra={<Activity size={16} className="soft-ink" />} />
        {!stats ? <Skeleton /> : stats.recentActivity.length ? <div className="activity-list">{stats.recentActivity.slice(0, 5).map(event => <ActivityRow key={event.id} event={event} />)}</div> : <Empty title="No activity yet" description="Job events will appear here." activity />}
      </section>
    </div>
  </>;
}
