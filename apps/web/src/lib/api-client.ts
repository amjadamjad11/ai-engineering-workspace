import type {
  ApiErrorDetail,
  ApiErrorResponse,
  ApiResponse,
} from '@ai-workspace/shared';
import { getPublicEnv } from './env';
import { getSupabaseBrowserClient } from './supabase/client';

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: ApiErrorDetail[];

  constructor(
    status: number,
    code: string,
    message: string,
    details?: ApiErrorDetail[],
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

export interface ApiRequestOptions {
  method?: HttpMethod;
  body?: unknown;
  headers?: HeadersInit;
  signal?: AbortSignal;
  getAccessToken?: () => Promise<string | null>;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const { apiUrl } = getPublicEnv();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${apiUrl}${normalizedPath}`;

  const headers = new Headers(options.headers);
  const hasBody = options.body !== undefined;

  if (hasBody && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (!headers.has('Authorization')) {
    if (options.getAccessToken) {
      const token = await options.getAccessToken();
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
    } else if (typeof window !== 'undefined') {
      const supabase = getSupabaseBrowserClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (session?.access_token) {
        headers.set('Authorization', `Bearer ${session.access_token}`);
      }
    }
  }

  const response = await fetch(url, {
    method: options.method ?? 'GET',
    headers,
    body: hasBody ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  });

  if (response.status === 204 || response.status === 205) {
    return undefined as T;
  }

  const rawText = await response.text();
  if (rawText.trim() === '') {
    if (response.ok) {
      return undefined as T;
    }
    throw new ApiClientError(
      response.status,
      'EMPTY_ERROR_RESPONSE',
      `Request failed with status ${response.status}.`,
    );
  }

  let parsed: ApiResponse<T> | ApiErrorResponse | null = null;
  try {
    parsed = JSON.parse(rawText) as ApiResponse<T> | ApiErrorResponse;
  } catch {
    throw new ApiClientError(
      response.status,
      'INVALID_RESPONSE',
      response.ok
        ? 'Received malformed JSON response from server.'
        : `Request failed with status ${response.status}.`,
    );
  }

  if (!response.ok || !parsed || parsed.success === false) {
    const errPayload = parsed && 'error' in parsed ? parsed.error : null;
    throw new ApiClientError(
      response.status,
      errPayload?.code ?? 'REQUEST_FAILED',
      errPayload?.message ?? `Request failed with status ${response.status}.`,
      errPayload?.details,
    );
  }

  return parsed.data;
}
