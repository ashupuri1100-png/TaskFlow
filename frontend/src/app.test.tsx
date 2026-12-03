import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { api, putToken } from './api';
import TaskFlowApp from './App';
import type { Job, Profile, Session } from './contracts';

const profile: Profile = { id: '52751a21-b9e8-4f00-938d-9a05c5a6b2bc', name: 'Test Owner', email: 'owner@example.test', createdAt: '2026-01-02T10:00:00Z' };
const session: Session = { user: profile, accessToken: 'test-token', expiresAt: '2099-01-02T10:00:00Z', tokenType: 'Bearer' };
const job: Job = { id: '661dca98-ba18-43e7-bc1e-3b9010ad1300', type: 'REPORT', status: 'PENDING', priority: 'MEDIUM', payload: {}, result: null, attemptCount: 0, cycleAttempts: 0, maxAttempts: 3, idempotencyKey: null, createdAt: profile.createdAt, updatedAt: profile.createdAt, availableAt: profile.createdAt, startedAt: null, completedAt: null, lastError: null };
const response = (config: InternalAxiosRequestConfig, data: unknown, status = 200) => ({ config, data, status, statusText: String(status), headers: {} });
const requests: InternalAxiosRequestConfig[] = [];

beforeEach(() => {
  requests.length = 0;
  sessionStorage.clear(); localStorage.clear();
  api.defaults.adapter = async config => {
    requests.push(config);
    if (config.url === '/auth/login') return response(config, session);
    if (config.url === '/auth/me') {
      if (config.headers.Authorization === 'Bearer expired') throw new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, undefined, response(config, {}, 401));
      return response(config, profile);
    }
    if (config.url === '/actuator/health') return response(config, { status: 'UP' });
    if (config.url === '/jobs' && config.method === 'post') return response(config, { ...job, payload: JSON.parse(String(config.data)).payload }, 201);
    if (config.url === '/jobs') return response(config, { items: [], page: 0, size: 10, totalElements: 0, totalPages: 0 });
    if (config.url === `/jobs/${job.id}`) return response(config, job);
    if (config.url?.endsWith('/attempts') || config.url?.endsWith('/events')) return response(config, []);
    throw new Error(`Unexpected request: ${config.method} ${config.url}`);
  };
});

describe('dashboard flows', () => {
  it('protects jobs and returns users to the original page after sign-in', async () => {
    window.history.replaceState({}, '', '/jobs');
    render(<TaskFlowApp />);
    const actor = userEvent.setup();
    await actor.type(await screen.findByLabelText('Email address'), profile.email);
    await actor.type(screen.getByLabelText(/^Password$/), 'an-example-password');
    await actor.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('No jobs to display')).toBeInTheDocument();
    expect(requests.find(request => request.url === '/jobs')?.headers.Authorization).toBe('Bearer test-token');
  });

  it('blocks invalid JSON, then submits a valid payload and opens the job detail', async () => {
    putToken(session.accessToken);
    window.history.replaceState({}, '', '/jobs/new');
    render(<TaskFlowApp />);
    const actor = userEvent.setup();
    const editor = await screen.findByLabelText(/JSON payload/);
    await actor.clear(editor); await actor.type(editor, 'not json');
    await actor.click(screen.getByRole('button', { name: 'Submit job' }));
    expect(await screen.findByText(/Enter valid JSON/)).toBeInTheDocument();
    expect(requests.some(request => request.method === 'post')).toBe(false);
    await actor.click(screen.getByRole('button', { name: /Use example/ }));
    await actor.click(screen.getByRole('button', { name: 'Submit job' }));
    expect(await screen.findByRole('heading', { name: 'Report job' })).toBeInTheDocument();
    expect(JSON.parse(String(requests.find(request => request.method === 'post')?.data)).payload.sections).toEqual(['Overview', 'Results']);
  });

  it('clears an invalid bearer token and requires sign-in', async () => {
    putToken('expired');
    window.history.replaceState({}, '', '/settings');
    render(<TaskFlowApp />);
    expect(await screen.findByRole('heading', { name: 'Sign in to TaskFlow' })).toBeInTheDocument();
    expect(sessionStorage.getItem('taskflow.access-token')).toBeNull();
  });
});
