import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { CircleCheck, TriangleAlert, X } from 'lucide-react';
import { authApi, canStartPreview, describeError, dropToken, getToken, putToken, sessionExpired } from './api';
import type { Profile, Session } from './contracts';

type Theme = 'light' | 'dark' | 'system';
type Notice = { id: number; message: string; tone: 'success' | 'error' };
interface Workspace {
  preview: boolean; user: Profile | null; starting: boolean; theme: Theme;
  accept: (session: Session) => void; logout: () => void; setTheme: (theme: Theme) => void;
  notify: (message: string, tone?: Notice['tone']) => void;
}
const WorkspaceContext = createContext<Workspace | null>(null);
export function useWorkspace() {
  const state = useContext(WorkspaceContext);
  if (!state) throw new Error('Workspace provider is missing.');
  return state;
}
let previewRequest: Promise<Session> | null = null;
export function WorkspaceProvider({ children, preview = false }: { children: ReactNode; preview?: boolean }) {
  const [user, setUser] = useState<Profile | null>(null);
  const [starting, setStarting] = useState(true);
  const [theme, setTheme] = useState<Theme>(() => {
    const value = localStorage.getItem('taskflow.theme');
    return value === 'dark' || value === 'system' ? value : 'light';
  });
  const [notices, setNotices] = useState<Notice[]>([]);
  const latest = useRef(0);
  const notify = useCallback((message: string, tone: Notice['tone'] = 'success') => {
    const id = ++latest.current;
    setNotices(items => [...items.slice(-2), { id, message, tone }]);
    window.setTimeout(() => setNotices(items => items.filter(item => item.id !== id)), 4500);
  }, []);
  const accept = useCallback((session: Session) => { putToken(session.accessToken); setUser(session.user); }, []);
  const logout = useCallback(() => { dropToken(); setUser(null); }, []);
  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => { document.documentElement.dataset.theme = theme === 'system' ? (query.matches ? 'dark' : 'light') : theme; };
    localStorage.setItem('taskflow.theme', theme);
    apply(); query.addEventListener('change', apply);
    return () => query.removeEventListener('change', apply);
  }, [theme]);
  useEffect(() => {
    let active = true;
    const expired = () => { setUser(null); notify('Your session has expired. Sign in again.', 'error'); };
    window.addEventListener(sessionExpired, expired);
    async function restore() {
      try {
        if (getToken()) {
          const profile = await authApi.me();
          if (active) setUser(profile);
        } else if (preview && canStartPreview() && !/^\/(login|register)\/?$/.test(window.location.pathname)) {
          previewRequest ??= authApi.preview().finally(() => { previewRequest = null; });
          const session = await previewRequest;
          if (active) accept(session);
        }
      } catch (error) {
        if (active && getToken()) { dropToken(); notify(describeError(error), 'error'); }
      } finally { if (active) setStarting(false); }
    }
    void restore();
    return () => { active = false; window.removeEventListener(sessionExpired, expired); };
  }, [preview, accept, notify]);
  return <WorkspaceContext.Provider value={{ preview, user, starting, theme, accept, logout, setTheme, notify }}>
    {children}
    <div className="toast-region" aria-live="polite">{notices.map(({ id, message, tone }) => <div className={`toast ${tone}`} key={id}>
      {tone === 'success' ? <CircleCheck size={19} /> : <TriangleAlert size={19} />}<span>{message}</span>
      <button type="button" className="icon-button" aria-label="Dismiss notification" onClick={() => setNotices(items => items.filter(item => item.id !== id))}><X size={15} /></button>
    </div>)}</div>
  </WorkspaceContext.Provider>;
}

export function useRequest<T>(loader: () => Promise<T>, interval = 0) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const generation = useRef(0);
  const pending = useRef(false);
  const refresh = useCallback(async () => {
    const ticket = ++generation.current;
    pending.current = true;
    setBusy(true);
    try {
      const result = await loader();
      if (ticket === generation.current) { setData(result); setError(''); }
    } catch (cause) {
      if (ticket === generation.current) setError(describeError(cause));
    } finally {
      if (ticket === generation.current) { pending.current = false; setBusy(false); }
    }
  }, [loader]);
  useEffect(() => {
    setData(undefined); setError(''); void refresh();
    const timer = interval ? window.setInterval(() => { if (!document.hidden && !pending.current) void refresh(); }, interval) : undefined;
    return () => { generation.current++; pending.current = false; if (timer !== undefined) window.clearInterval(timer); };
  }, [refresh, interval]);
  return { data, error, busy, refresh };
}
