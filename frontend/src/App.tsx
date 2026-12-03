import { lazy, Suspense, useCallback, useEffect, useState, type FormEvent } from 'react';
import { Activity, ArrowRight, BookOpen, Check, ChevronDown, ChevronRight, CircleHelp, Download, Eye, EyeOff, Gauge, Layers3, ListTodo, LogOut, Menu, Monitor, Moon, Plus, Settings2, ShieldCheck, Sun, X } from 'lucide-react';
import { BrowserRouter, Link, Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { authApi, checkHealth, describeError, errorFields } from './api';
import { dateTime } from './contracts';
import { PipelineArt } from './queue-visuals';
import { CreateJob, JobDetails, Jobs } from './Jobs';
import { Brand, CardTitle, Empty, ErrorBox, PageIntro, Skeleton, Spinner, initials } from './kit';
import { useRequest, useWorkspace, WorkspaceProvider } from './state';

const Dashboard = lazy(() => import('./Dashboard').then(module => ({ default: module.Dashboard })));

const nav = [
  { label: 'Overview', icon: Gauge, to: '/', end: true },
  { label: 'Jobs', icon: ListTodo, to: '/jobs', end: false },
  { label: 'Create job', icon: Plus, to: '/jobs/new', end: true },
];
const pages: Record<string, string> = { '/': 'Overview', '/jobs': 'Jobs', '/jobs/new': 'Create job', '/settings': 'Settings', '/docs': 'API documentation' };

function AppShell() {
  const { user, preview, starting, setTheme } = useWorkspace();
  const { pathname } = useLocation();
  const [mobile, setMobile] = useState(false);
  const [isDark, setIsDark] = useState(() => document.documentElement.dataset.theme === 'dark');
  const healthLoader = useCallback(() => checkHealth(preview), [preview]);
  useEffect(() => { setMobile(false); window.scrollTo(0, 0); }, [pathname]);
  useEffect(() => {
    const update = () => setIsDark(document.documentElement.dataset.theme === 'dark');
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    update();
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!mobile) return;
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setMobile(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [mobile]);
  if (starting) return <LoadingScreen />;
  if (!user) return <Navigate to="/login" replace state={{ from: pathname }} />;
  const page = pages[pathname] || (pathname.startsWith('/jobs/') ? 'Job details' : 'Workspace');
  return <div className="workspace">
    <a className="skip-link" href="#main">Skip to content</a>
    {mobile && <button type="button" className="mobile-scrim" aria-label="Close navigation" onClick={() => setMobile(false)} />}
    <aside className={`sidebar${mobile ? ' open' : ''}`} id="workspace-navigation">
      <div className="sidebar-brand"><Link to="/" aria-label="TaskFlow overview"><Brand /></Link><button type="button" className="icon-button mobile-only" aria-label="Close navigation" onClick={() => setMobile(false)}><X size={20} /></button></div>
      <Link to="/settings" className="workspace-switch"><span className="workspace-mark"><Layers3 size={17} /></span><span><strong>TaskFlow Queue</strong><small>{user.email.endsWith('@preview.taskflow.invalid') ? 'Demo workspace' : 'Personal workspace'}</small></span><ChevronDown size={14} className="switch-chevron" /></Link>
      <nav className="sidenav" aria-label="Main navigation">
        <p>Workspace</p>{nav.map(({ label, icon: Icon, to, end }) => <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-link${isActive && !(to === '/jobs' && pathname === '/jobs/new') ? ' active' : ''}`}><Icon size={18} strokeWidth={1.9} /><span>{label}</span></NavLink>)}
        <p className="nav-section">Preferences</p><NavLink to="/settings" className="nav-link"><Settings2 size={18} strokeWidth={1.9} /><span>Settings</span></NavLink>
      </nav>
      <div className="sidebar-bottom">
        <SystemHealth loader={healthLoader} />
        <Link className="sidebar-profile" to="/settings"><span className="avatar">{initials(user.name)}</span><span><strong>{user.name}</strong><small>{user.email.endsWith('@preview.taskflow.invalid') ? 'Demo account' : user.email}</small></span><ChevronRight size={15} /></Link>
      </div>
    </aside>
    <div className="workspace-body">
      <header className="topbar"><div className="breadcrumb"><button type="button" className="icon-button mobile-only" aria-label="Open navigation" aria-expanded={mobile} aria-controls="workspace-navigation" onClick={() => setMobile(value => !value)}><Menu size={21} /></button><span>Workspace</span><ChevronRight size={13} /><strong>{page}</strong></div>
        <div className="top-actions">{preview ? <Link to="/docs" className="top-docs"><BookOpen size={16} />API docs</Link> : <a className="top-docs" href="/swagger-ui/index.html" target="_blank" rel="noreferrer"><BookOpen size={16} />API docs</a>}<span className="top-separator" /><button className="icon-button theme-toggle" type="button" aria-label={`Switch to ${isDark ? 'light' : 'dark'} theme`} title={`Switch to ${isDark ? 'light' : 'dark'} theme`} onClick={() => setTheme(isDark ? 'light' : 'dark')}>{isDark ? <Sun size={18} /> : <Moon size={18} />}</button></div>
      </header>
      <main id="main" className="main-content"><Outlet /></main>
    </div>
  </div>;
}

function SystemHealth({ loader }: { loader: () => Promise<boolean> }) {
  const { data, error } = useRequest(loader, 35_000);
  const label = error || data === false ? 'Service unavailable' : data ? 'System operational' : 'Checking status';
  return <div className="system-health"><span className={`health-indicator ${data && !error ? 'up' : error || data === false ? 'down' : ''}`} /><span>{label}</span></div>;
}

export function LoadingScreen() {
  return <div className="boot-screen"><Brand /><span className="boot-message"><Spinner />Opening workspace…</span></div>;
}

type AuthField = 'name' | 'email' | 'password' | 'confirm';
function AuthPage({ register = false }: { register?: boolean }) {
  const { user, starting, accept, notify, preview } = useWorkspace();
  const navigate = useNavigate();
  const location = useLocation();
  const [values, setValues] = useState<Record<AuthField, string>>({ name: '', email: '', password: '', confirm: '' });
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const from = (location.state as { from?: string } | null)?.from;
  if (starting) return <LoadingScreen />;
  if (user) return <Navigate to={from || '/'} replace />;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError('');
    const next: Record<string, string> = {};
    if (register && !values.name.trim()) next.name = 'Enter your name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) next.email = 'Enter a valid email address.';
    if (!values.password || (register && values.password.length < 8)) next.password = register ? 'Use at least 8 characters.' : 'Enter your password.';
    if (new TextEncoder().encode(values.password).length > 72) next.password = 'Password must be at most 72 UTF-8 bytes.';
    if (register && values.confirm !== values.password) next.confirm = 'Passwords do not match.';
    setFields(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const creds = { email: values.email.trim(), password: values.password };
      accept(await (register ? authApi.register({ name: values.name.trim(), ...creds }) : authApi.login(creds)));
      notify(register ? 'Your workspace is ready.' : 'Welcome back.');
      navigate(from || '/', { replace: true });
    } catch (cause) { setError(describeError(cause)); setFields(errorFields(cause)); }
    finally { setBusy(false); }
  }
  async function demo() {
    setBusy(true); setError('');
    try { accept(await authApi.preview()); navigate('/', { replace: true }); }
    catch (cause) { setError(describeError(cause)); } finally { setBusy(false); }
  }
  function input(name: AuthField, label: string, meta: { type?: string; placeholder: string; autoComplete: string; max: number }) {
    return <label className="field" htmlFor={name}><span>{label}</span><span className={name === 'password' ? 'password-control' : 'input-wrap'}>
      <input id={name} value={values[name]} onChange={e => { setValues(prev => ({ ...prev, [name]: e.target.value })); setFields(prev => ({ ...prev, [name]: '' })); }} type={meta.type} autoComplete={meta.autoComplete} maxLength={meta.max} placeholder={meta.placeholder} aria-invalid={!!fields[name]} aria-describedby={fields[name] ? `${name}-error` : undefined} />
      {name === 'password' && <button type="button" className="icon-button" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(value => !value)}>{visible ? <EyeOff size={17} /> : <Eye size={17} />}</button>}
    </span>{fields[name] && <small className="field-error" id={`${name}-error`}>{fields[name]}</small>}</label>;
  }
  return <main className="auth-layout">
    <div className="auth-panel"><Brand /><div className="auth-pitch"><span className="hero-tag"><span /> BACKGROUND JOB PROCESSING</span><h2>Put work in motion.</h2><p>A reliable home for the work happening behind the scenes.</p><div className="auth-art"><PipelineArt /></div><div className="auth-feature"><ShieldCheck size={18} /> Safe retries and execution history <span /><Activity size={18} /> Live queue visibility</div></div><small className="auth-foot">TaskFlow · Background job processing</small></div>
    <section className="auth-main"><div className="auth-form-wrap"><div className="auth-mobile-brand"><Brand /></div><span className="eyebrow">{register ? 'Get started' : 'Welcome back'}</span><h1>{register ? 'Create your account' : 'Sign in to TaskFlow'}</h1><p>{register ? 'Create a workspace to start running background jobs.' : 'Enter your credentials to access your workspace.'}</p>
      <form className="auth-form" onSubmit={submit} noValidate>{error && <ErrorBox message={error} />}
        {register && input('name', 'Full name', { placeholder: 'Alex Morgan', autoComplete: 'name', max: 100 })}
        {input('email', 'Email address', { type: 'email', placeholder: 'you@example.com', autoComplete: 'email', max: 254 })}
        {input('password', 'Password', { type: visible ? 'text' : 'password', placeholder: register ? 'At least 8 characters' : 'Enter your password', autoComplete: register ? 'new-password' : 'current-password', max: 72 })}
        {register && input('confirm', 'Confirm password', { type: visible ? 'text' : 'password', placeholder: 'Re-enter your password', autoComplete: 'new-password', max: 72 })}
        <button type="submit" className="button primary submit-auth" disabled={busy}>{busy && <Spinner />}{register ? 'Create account' : 'Sign in'} {!busy && <ArrowRight size={17} />}</button>
      </form>
      <p className="auth-link">{register ? 'Already have an account?' : 'New to TaskFlow?'} <Link to={register ? '/login' : '/register'} state={location.state}>{register ? 'Sign in' : 'Create an account'}</Link></p>
      {preview && !register && <button type="button" className="button secondary preview-button" onClick={demo} disabled={busy}>Open demo workspace<ArrowRight size={15} /></button>}
    </div></section>
  </main>;
}

const modes = [{ key: 'light', label: 'Light', icon: Sun }, { key: 'dark', label: 'Dark', icon: Moon }, { key: 'system', label: 'System', icon: Monitor }] as const;
function Settings() {
  const { user, theme, setTheme, logout, preview } = useWorkspace();
  if (!user) return null;
  return <><PageIntro title="Settings" description="Manage your profile, appearance, and session." />
    <div className="settings-layout">
      <section className="card form-card"><CardTitle title="Account profile" caption="Your workspace identity and account information" /><div className="profile-large"><span className="avatar">{initials(user.name)}</span><span><strong>{user.name}</strong><small>{user.email}</small></span></div><dl className="definition-grid"><div><dt>Name</dt><dd>{user.name}</dd></div><div><dt>Email address</dt><dd className="break-any">{user.email}</dd></div><div><dt>Member since</dt><dd>{dateTime(user.createdAt)}</dd></div><div><dt>Account ID</dt><dd><code>{user.id}</code></dd></div></dl></section>
      <section className="card form-card"><CardTitle title="Appearance" caption="Choose how TaskFlow looks on this device" /><div className="theme-options" role="group" aria-label="Theme">{modes.map(({ key, label, icon: Icon }) => <button type="button" key={key} className={`theme-option${theme === key ? ' selected' : ''}`} onClick={() => setTheme(key)} aria-pressed={theme === key}><Icon size={20} />{label}{theme === key && <Check size={14} className="option-check" />}</button>)}</div></section>
      <section className="card form-card"><CardTitle title="Session" caption="Sign out of TaskFlow on this device" /><button type="button" className="button danger-outline" onClick={logout}><LogOut size={16} />Sign out</button></section>
      {preview && <section className="card form-card"><CardTitle title="Run TaskFlow locally" caption="Download the standalone Spring Boot and Vite source project" /><a className="button secondary" href="/TaskFlow-Full-Stack.zip" download><Download size={16} />Download source ZIP</a></section>}
    </div></>;
}

const endpoints = [
  ['POST', '/api/auth/register', 'Create an account and issue an access token'], ['POST', '/api/auth/login', 'Sign in and issue an access token'], ['GET', '/api/auth/me', 'View the authenticated profile'],
  ['POST', '/api/jobs', 'Submit an idempotent background job'], ['GET', '/api/jobs', 'List jobs with filters and pagination'], ['GET', '/api/jobs/{id}', 'Get job details and its last error'],
  ['POST', '/api/jobs/{id}/cancel', 'Cancel a queued job'], ['POST', '/api/jobs/{id}/retry', 'Requeue a failed job'], ['GET', '/api/jobs/{id}/attempts', 'List execution attempts'], ['GET', '/api/jobs/{id}/events', 'List lifecycle events'],
  ['GET', '/api/dashboard/stats', 'Get workspace totals and activity'], ['GET', '/api/dashboard/recent-jobs', 'List the newest jobs in a workspace'], ['GET', '/actuator/health', 'Check standalone service health'],
];
function Docs() {
  const { preview } = useWorkspace();
  return <><PageIntro title="API documentation" description="Use the TaskFlow REST API to submit, manage, and observe jobs." actions={preview ? <a href="/TaskFlow-Full-Stack.zip" download className="button primary"><Download size={16} />Source ZIP</a> : <a href="/swagger-ui/index.html" className="button primary"><BookOpen size={16} />Open Swagger UI</a>} />
    <div className="info-callout docs-note"><CircleHelp size={18} /><div><strong>Bearer authentication</strong><p>Pass the access token from login or registration as <code>Authorization: Bearer &lt;token&gt;</code>. Job endpoints return only jobs you own.</p></div></div>
    <section className="card latest-card"><CardTitle title="Endpoints" caption="Available routes in the standalone API" /><div className="table-scroll"><table className="job-table docs-table"><thead><tr><th scope="col">Method</th><th scope="col">Path</th><th scope="col">Description</th></tr></thead><tbody>{endpoints.map(([method, path, text]) => <tr key={`${method}${path}`}><td><span className={`badge status-${method === 'POST' ? 'dead_letter' : 'running'}`}>{method}</span></td><td><code>{path}</code></td><td>{text}</td></tr>)}</tbody></table></div></section>
  </>;
}

function NotFound() { return <section className="card"><Empty title="Page not found" description="The page you’re looking for isn’t available." action={<Link className="button primary" to="/">Back to overview</Link>} /></section>; }
export default function TaskFlowApp({ preview = false }: { preview?: boolean }) {
  return <BrowserRouter><WorkspaceProvider preview={preview}><Routes>
    <Route path="/login" element={<AuthPage key="login" />} /><Route path="/register" element={<AuthPage key="register" register />} />
    <Route element={<AppShell />}><Route index element={<Suspense fallback={<Skeleton rows={5} />}><Dashboard /></Suspense>} /><Route path="jobs" element={<Jobs />} /><Route path="jobs/new" element={<CreateJob />} /><Route path="jobs/:id" element={<JobDetails />} /><Route path="settings" element={<Settings />} /><Route path="docs" element={<Docs />} /><Route path="*" element={<NotFound />} /></Route>
  </Routes></WorkspaceProvider></BrowserRouter>;
}
