import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
require('ts-node').register({
  transpileOnly: true,
  compilerOptions: { module: 'commonjs', moduleResolution: 'node' },
});
const { ApiClientError, apiRequest } = require('../src/lib/api-client.ts');

function withEnv(fn) {
  return async () => {
    const prevApi = process.env.NEXT_PUBLIC_API_URL;
    const prevSupa = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const prevKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const prevFetch = globalThis.fetch;

    process.env.NEXT_PUBLIC_API_URL = 'http://localhost:4000/api/v1';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';

    try {
      await fn();
    } finally {
      globalThis.fetch = prevFetch;
      process.env.NEXT_PUBLIC_API_URL = prevApi;
      process.env.NEXT_PUBLIC_SUPABASE_URL = prevSupa;
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = prevKey;
    }
  };
}

test(
  '1. unwraps successful ApiResponse envelope',
  withEnv(async () => {
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          success: true,
          data: { id: 'org-1', name: 'Acme' },
          meta: null,
          error: null,
        }),
        { status: 200 },
      );

    const data = await apiRequest('/organizations');
    assert.deepEqual(data, { id: 'org-1', name: 'Acme' });
  }),
);

test(
  '2. attaches Authorization header when getAccessToken returns a token',
  withEnv(async () => {
    let capturedAuth = null;
    globalThis.fetch = async (_url, init) => {
      capturedAuth = new Headers(init.headers).get('Authorization');
      return new Response(JSON.stringify({ success: true, data: {}, meta: null, error: null }), { status: 200 });
    };

    await apiRequest('/organizations', { getAccessToken: async () => 'test-jwt' });
    assert.equal(capturedAuth, 'Bearer test-jwt');
  }),
);

test(
  '3. omits Authorization header when getAccessToken returns null',
  withEnv(async () => {
    let hasAuth = true;
    globalThis.fetch = async (_url, init) => {
      hasAuth = new Headers(init.headers).has('Authorization');
      return new Response(JSON.stringify({ success: true, data: {}, meta: null, error: null }), { status: 200 });
    };

    await apiRequest('/organizations', { getAccessToken: async () => null });
    assert.equal(hasAuth, false);
  }),
);

test(
  '4. preserves caller-supplied Authorization header',
  withEnv(async () => {
    let capturedAuth = null;
    globalThis.fetch = async (_url, init) => {
      capturedAuth = new Headers(init.headers).get('Authorization');
      return new Response(JSON.stringify({ success: true, data: {}, meta: null, error: null }), { status: 200 });
    };

    await apiRequest('/organizations', {
      headers: { Authorization: 'Bearer caller-token' },
      getAccessToken: async () => 'ignored-token',
    });
    assert.equal(capturedAuth, 'Bearer caller-token');
  }),
);

test(
  '5. sets Content-Type only when body exists',
  withEnv(async () => {
    let getContentType = 'unset';
    let postContentType = 'unset';
    globalThis.fetch = async (_url, init) => {
      const ct = new Headers(init.headers).get('Content-Type');
      if (init.method === 'GET') getContentType = ct;
      if (init.method === 'POST') postContentType = ct;
      return new Response(JSON.stringify({ success: true, data: {}, meta: null, error: null }), { status: 200 });
    };

    await apiRequest('/organizations');
    await apiRequest('/organizations', { method: 'POST', body: { name: 'Acme' } });
    assert.equal(getContentType, null);
    assert.equal(postContentType, 'application/json');
  }),
);

test(
  '6. 204 and 205 responses return undefined',
  withEnv(async () => {
    globalThis.fetch = async () => new Response(null, { status: 204 });
    assert.equal(await apiRequest('/organizations/1', { method: 'DELETE' }), undefined);

    globalThis.fetch = async () => new Response(null, { status: 205 });
    assert.equal(await apiRequest('/organizations/1', { method: 'DELETE' }), undefined);
  }),
);

test(
  '7. empty 200 and 201 responses return undefined',
  withEnv(async () => {
    globalThis.fetch = async () => new Response('', { status: 200 });
    assert.equal(await apiRequest('/health'), undefined);

    globalThis.fetch = async () => new Response('   ', { status: 201 });
    assert.equal(await apiRequest('/health', { method: 'POST' }), undefined);
  }),
);

test(
  '8. ApiErrorResponse preserves status, code, message, and details',
  withEnv(async () => {
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          success: false,
          data: null,
          meta: null,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Validation failed',
            details: [{ field: 'name', message: 'too short' }],
            timestamp: '2026-12-21T00:00:00Z',
            path: '/api/v1/organizations',
          },
        }),
        { status: 400 },
      );

    await assert.rejects(
      () => apiRequest('/organizations', { method: 'POST', body: { name: 'a' } }),
      (err) => {
        assert.ok(err instanceof ApiClientError);
        assert.equal(err.status, 400);
        assert.equal(err.code, 'VALIDATION_ERROR');
        assert.equal(err.message, 'Validation failed');
        assert.deepEqual(err.details, [{ field: 'name', message: 'too short' }]);
        return true;
      },
    );
  }),
);

test(
  '9. malformed JSON success and error responses produce INVALID_RESPONSE',
  withEnv(async () => {
    globalThis.fetch = async () => new Response('{not-json', { status: 200 });
    await assert.rejects(
      () => apiRequest('/organizations'),
      (err) => err instanceof ApiClientError && err.code === 'INVALID_RESPONSE' && err.status === 200,
    );

    globalThis.fetch = async () => new Response('<html>Bad Gateway</html>', { status: 502 });
    await assert.rejects(
      () => apiRequest('/organizations'),
      (err) => err instanceof ApiClientError && err.code === 'INVALID_RESPONSE' && err.status === 502,
    );
  }),
);

test(
  '10. network failures propagate without exposing tokens',
  withEnv(async () => {
    globalThis.fetch = async () => {
      throw new TypeError('fetch failed');
    };

    await assert.rejects(
      () => apiRequest('/organizations', { getAccessToken: async () => 'secret-jwt-token' }),
      (err) => err instanceof TypeError && !err.message.includes('secret-jwt-token'),
    );
  }),
);
