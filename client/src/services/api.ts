import type { ApiErrorPayload, Meeting, MeetingHistoryItem, User } from '../types';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export class ApiError extends Error {
  status: number;
  code: string;
  details?: Array<{ field: string; message: string }>;

  constructor(message: string, status: number, code = 'API_ERROR', details?: Array<{ field: string; message: string }>) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers || {})
    }
  });

  const text = await res.text();
  const data = text ? (JSON.parse(text) as T & ApiErrorPayload) : ({} as T & ApiErrorPayload);

  if (!res.ok) {
    const err = data?.error;
    throw new ApiError(
      err?.message || `Request failed (${res.status})`,
      res.status,
      err?.code || 'REQUEST_FAILED',
      err?.details
    );
  }

  return data;
}

export const authApi = {
  register: (payload: { name: string; email: string; password: string }) =>
    request<{ user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  login: (payload: { email: string; password: string }) =>
    request<{ user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  logout: () =>
    request<{ message: string }>('/api/auth/logout', { method: 'POST' }),

  me: () =>
    request<{ user: User }>('/api/auth/me'),

  updateProfile: (payload: { name: string }) =>
    request<{ user: User }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload)
    })
};

export const meetingApi = {
  create: (payload?: { title?: string }) =>
    request<{ meeting: Meeting }>('/api/meetings', {
      method: 'POST',
      body: JSON.stringify(payload || {})
    }),

  getByCode: (code: string) =>
    request<{ meeting: Meeting }>(`/api/meetings/${encodeURIComponent(code)}`),

  joinAsGuest: (payload: { displayName: string; meetingCode: string }) =>
    request<{ guest: { guestId: string; displayName: string; meetingCode: string }; meeting: Meeting }>(
      '/api/meetings/guest-join',
      {
        method: 'POST',
        body: JSON.stringify(payload)
      }
    ),

  end: (code: string) =>
    request<{ meeting: Meeting }>(`/api/meetings/${encodeURIComponent(code)}/end`, {
      method: 'POST'
    }),

  reopen: (code: string) =>
    request<{ meeting: Meeting }>(`/api/meetings/${encodeURIComponent(code)}/reopen`, {
      method: 'POST'
    }),

  setLock: (code: string, isLocked: boolean) =>
    request<{ meeting: Meeting }>(`/api/meetings/${encodeURIComponent(code)}/lock`, {
      method: 'PATCH',
      body: JSON.stringify({ isLocked })
    }),

  history: () =>
    request<{ history: MeetingHistoryItem[] }>('/api/meetings/history'),

  iceServers: () =>
    request<{ iceServers: RTCIceServer[] }>('/api/meetings/ice-servers')
};
