import assert from 'node:assert/strict';
import test from 'node:test';
import { getPublicEnv } from '../src/lib/env.ts';
import { sanitizeRedirectPath } from '../src/lib/redirect.ts';

test('getPublicEnv validates required variables and http/https protocols', () => {
  const prevApi = process.env.NEXT_PUBLIC_API_URL;
  const prevSupa = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  try {
    delete process.env.NEXT_PUBLIC_API_URL;
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
    assert.throws(() => getPublicEnv(), /NEXT_PUBLIC_API_URL/);

    process.env.NEXT_PUBLIC_API_URL = 'ftp://invalid.local/api/v1';
    assert.throws(() => getPublicEnv(), /http or https/);

    process.env.NEXT_PUBLIC_API_URL = 'http://localhost:4000/api/v1/';
    const env = getPublicEnv();
    assert.equal(env.apiUrl, 'http://localhost:4000/api/v1');
    assert.equal(env.supabaseUrl, 'https://example.supabase.co');
    assert.equal(env.supabaseAnonKey, 'anon-key');
  } finally {
    process.env.NEXT_PUBLIC_API_URL = prevApi;
    process.env.NEXT_PUBLIC_SUPABASE_URL = prevSupa;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = prevKey;
  }
});

test('sanitizeRedirectPath blocks open redirects and preserves safe local paths', () => {
  assert.equal(sanitizeRedirectPath('/dashboard'), '/dashboard');
  assert.equal(
    sanitizeRedirectPath('/organizations/123?tab=projects'),
    '/organizations/123?tab=projects',
  );
  assert.equal(sanitizeRedirectPath('https://evil.com'), '/dashboard');
  assert.equal(sanitizeRedirectPath('//evil.com'), '/dashboard');
  assert.equal(sanitizeRedirectPath('/\\evil.com'), '/dashboard');
  assert.equal(sanitizeRedirectPath(null), '/dashboard');
});
