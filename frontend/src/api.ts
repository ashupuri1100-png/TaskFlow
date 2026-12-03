import axios from 'axios';
import type { Attempt, Job, JobEvent, JobFilters, JobInput, Page, Profile, Session, Stats } from './contracts';

const tokenKey = 'taskflow.access-token';
const explicitKey = 'taskflow.session-started';
export const sessionExpired = 'taskflow-session-expired';
export const getToken = () => sessionStorage.getItem(tokenKey);
export const putToken = (token: string) => { sessionStorage.setItem(tokenKey, token); sessionStorage.setItem(explicitKey, 'yes'); };
export const dropToken = () => { sessionStorage.removeItem(tokenKey); sessionStorage.setItem(explicitKey, 'yes'); };
export const canStartPreview = () => !sessionStorage.getItem(explicitKey);
export const api = axios.create({ baseURL: '/api', timeout: 15_000, headers: { Accept: 'application/json' } });
const publicAuth = (url?: string) => url === '/auth/login' || url === '/auth/register' || url === '/auth/preview';
api.interceptors.request.use(config => {
  const token = getToken();
  if (token && !publicAuth(config.url)) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
api.interceptors.response.use(response => response, (error: unknown) => {
  if (axios.isAxiosError(error) && error.response?.status === 401 && !publicAuth(error.config?.url)) {
    const current = getToken();
    if (current && error.config?.headers.Authorization === `Bearer ${current}`) {
      dropToken();
      window.dispatchEvent(new Event(sessionExpired));
    }
  }
  return Promise.reject(error);
});
export function describeError(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError<{ message?: string }>(error)) {
    return error.response?.data?.message || (!error.response ? 'Could not reach TaskFlow. Check your connection and try again.' : fallback);
  }
  return error instanceof Error ? error.message : fallback;
}
export function errorFields(error: unknown) {
  return axios.isAxiosError<{ fieldErrors?: Record<string, string> }>(error) ? error.response?.data?.fieldErrors || {} : {};
}
export const authApi = {
  login: (body: { email: string; password: string }) => api.post<Session>('/auth/login', body).then(r => r.data),
  register: (body: { name: string; email: string; password: string }) => api.post<Session>('/auth/register', body).then(r => r.data),
  me: () => api.get<Profile>('/auth/me').then(r => r.data),
  preview: () => api.post<Session>('/auth/preview').then(r => r.data),
};
export const jobApi = {
  list: (filters: JobFilters) => api.get<Page<Job>>('/jobs', { params: filters }).then(r => r.data),
  create: (body: JobInput) => api.post<Job>('/jobs', body).then(r => ({ job: r.data, replayed: r.headers['idempotency-replayed'] === 'true' })),
  get: (id: string) => api.get<Job>(`/jobs/${encodeURIComponent(id)}`).then(r => r.data),
  attempts: (id: string) => api.get<Attempt[]>(`/jobs/${encodeURIComponent(id)}/attempts`).then(r => r.data),
  events: (id: string) => api.get<JobEvent[]>(`/jobs/${encodeURIComponent(id)}/events`).then(r => r.data),
  cancel: (id: string) => api.post<Job>(`/jobs/${encodeURIComponent(id)}/cancel`).then(r => r.data),
  retry: (id: string) => api.post<Job>(`/jobs/${encodeURIComponent(id)}/retry`).then(r => r.data),
  stats: () => api.get<Stats>('/dashboard/stats').then(r => r.data),
  recent: () => api.get<Job[]>('/dashboard/recent-jobs', { params: { limit: 5 } }).then(r => r.data),
};
export async function checkHealth(preview: boolean) {
  const { data } = await api.get<{ ok?: boolean; status?: string }>(preview ? '/api/health' : '/actuator/health', { baseURL: '' });
  return data.ok === true || data.status === 'UP';
}
