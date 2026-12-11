// SPDX-License-Identifier: MIT

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import worker, { RedditAutomationStore } from './reddit-automation-worker.mjs';

const origin = 'https://simoouahbighalinoa.github.io';
const ownerSessionToken = 'test-owner-session';

class MemoryStorage {
  values = new Map();

  async get(key) {
    const value = this.values.get(key);
    return value === undefined ? undefined : structuredClone(value);
  }

  async put(key, value) {
    this.values.set(key, structuredClone(value));
  }

  async delete(key) {
    return this.values.delete(key);
  }
}

function createEnvironment(overrides = {}) {
  const ctx = { storage: new MemoryStorage() };
  const env = {
    ALLOWED_ORIGINS: origin,
    FRONTEND_URL: origin,
    REDDIT_OWNER_USERNAME: 'reddit-owner',
    REDDIT_CLIENT_ID: 'test-client-id',
    REDDIT_CLIENT_SECRET: 'test-client-secret',
    REDDIT_STORE: {
      idFromName: (name) => name,
      get: () => ({ fetch: (request) => new RedditAutomationStore(ctx, env).fetch(request) }),
    },
    ...overrides,
  };
  return { env, ctx };
}

function apiRequest(path, { method = 'GET', body, token = ownerSessionToken, headers = {} } = {}) {
  return new Request(`https://worker.example${path}`, {
    method,
    headers: {
      Origin: origin,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function grantOwnerSession(ctx, token = ownerSessionToken) {
  const tokenHash = createHash('sha256').update(token).digest('hex');
  await ctx.storage.put('owner-session', { tokenHash, expiresAt: Date.now() + 60_000 });
}

test('health endpoint is public and reports the OAuth callback route', async () => {
  const response = await worker.fetch(new Request('https://worker.example/healthz'), {});
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    service: 'ECO Reddit automation',
    status: 'ok',
    callback: '/oauth/callback',
  });
});

test('API requires an allowed website origin and handles CORS preflight', async () => {
  const { env } = createEnvironment();
  const rejected = await worker.fetch(new Request('https://worker.example/api/reddit/status', {
    headers: { Origin: 'https://untrusted.example' },
  }), env);
  assert.equal(rejected.status, 403);

  const preflight = await worker.fetch(new Request('https://worker.example/api/reddit/settings', {
    method: 'OPTIONS',
    headers: { Origin: origin },
  }), env);
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), origin);
});

test('settings endpoints require an owner session and never reveal token fields', async () => {
  const { env, ctx } = createEnvironment();
  const unauthorized = await worker.fetch(apiRequest('/api/reddit/status', { token: 'wrong' }), env);
  assert.equal(unauthorized.status, 401);

  await grantOwnerSession(ctx);
  const authorized = await worker.fetch(apiRequest('/api/reddit/status'), env);
  assert.equal(authorized.status, 200);
  const settings = await authorized.json();
  assert.equal(settings.connected, false);
  assert.equal(settings.time, '09:00');
  assert.equal(settings.timeZone, 'Africa/Casablanca');
  assert.equal('refreshTokenEncrypted' in settings, false);
});

test('OAuth start returns a state-bound Reddit authorization URL with only needed scopes', async () => {
  const { env, ctx } = createEnvironment();
  const response = await worker.fetch(apiRequest('/api/reddit/oauth/start', { method: 'POST', token: null }), env);
  assert.equal(response.status, 200);
  const { authorizationUrl } = await response.json();
  const authorization = new URL(authorizationUrl);
  assert.equal(authorization.origin, 'https://www.reddit.com');
  assert.equal(authorization.pathname, '/api/v1/authorize');
  assert.equal(authorization.searchParams.get('scope'), 'identity submit');
  assert.equal(authorization.searchParams.get('duration'), 'permanent');
  assert.equal(authorization.searchParams.get('redirect_uri'), 'https://worker.example/oauth/callback');
  assert.ok(await ctx.storage.get(`oauth-state:${authorization.searchParams.get('state')}`));
});

test('OAuth callback consumes state and stores only an encrypted refresh token', async () => {
  const encryptionKey = Buffer.alloc(32, 7).toString('base64');
  const { env, ctx } = createEnvironment({ REDDIT_ENCRYPTION_KEY: encryptionKey });
  await ctx.storage.put('oauth-state:valid-state', {
    expiresAt: Date.now() + 60_000,
    redirectUri: 'https://worker.example/oauth/callback',
  });
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (input, init) => {
    calls.push({ url: String(input), init });
    if (String(input).endsWith('/api/v1/access_token')) {
      return Response.json({ access_token: 'short-lived-access', refresh_token: 'long-lived-refresh' });
    }
    if (String(input).endsWith('/api/v1/me')) {
      return Response.json({ name: 'reddit-owner' });
    }
    throw new Error('Unexpected mocked Reddit endpoint.');
  };

  try {
    const store = new RedditAutomationStore(ctx, env);
    const response = await store.fetch(new Request(
      'https://reddit-automation-store/oauth/callback?state=valid-state&code=oauth-code',
    ));
    assert.equal(response.status, 302);
    assert.match(response.headers.get('Location'), /reddit=connected/);
    assert.match(response.headers.get('Location'), /#reddit-session=/);
    assert.equal(await ctx.storage.get('oauth-state:valid-state'), undefined);
    assert.ok(await ctx.storage.get('owner-session'));
    const saved = await store.readSettings();
    assert.equal(saved.username, 'reddit-owner');
    assert.notEqual(saved.refreshTokenEncrypted, 'long-lived-refresh');
    assert.match(saved.refreshTokenEncrypted, /^\S+\.\S+$/);
    assert.equal(calls.length, 2);
    assert.match(calls[0].init.body.toString(), /redirect_uri=https%3A%2F%2Fworker\.example%2Foauth%2Fcallback/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('OAuth rejects accounts other than the configured owner', async () => {
  const { env, ctx } = createEnvironment({ REDDIT_OWNER_USERNAME: 'expected-owner' });
  await ctx.storage.put('oauth-state:valid-state', {
    expiresAt: Date.now() + 60_000,
    redirectUri: 'https://worker.example/oauth/callback',
  });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    if (String(input).endsWith('/api/v1/access_token')) {
      return Response.json({ access_token: 'short-lived-access', refresh_token: 'long-lived-refresh' });
    }
    if (String(input).endsWith('/api/v1/me')) return Response.json({ name: 'different-account' });
    throw new Error('Unexpected mocked Reddit endpoint.');
  };

  try {
    const store = new RedditAutomationStore(ctx, env);
    const response = await store.fetch(new Request(
      'https://reddit-automation-store/oauth/callback?state=valid-state&code=oauth-code',
    ));
    assert.match(response.headers.get('Location'), /reddit=wrong_reddit_account/);
    assert.equal((await store.readSettings()).connected, false);
    assert.equal(await ctx.storage.get('owner-session'), undefined);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('settings validate subreddit, quarter-hour schedule, and connected-account requirement', async () => {
  const { env, ctx } = createEnvironment();
  await grantOwnerSession(ctx);
  const invalidTime = await worker.fetch(apiRequest('/api/reddit/settings', {
    method: 'PUT',
    body: { subreddit: 'technology', time: '09:07', prompt: 'Write a post', enabled: false },
  }), env);
  assert.equal(invalidTime.status, 400);

  const cannotEnableWithoutConnection = await worker.fetch(apiRequest('/api/reddit/settings', {
    method: 'PUT',
    body: { subreddit: 'technology', time: '09:00', prompt: 'Write a post', enabled: true },
  }), env);
  assert.equal(cannotEnableWithoutConnection.status, 400);

  const accepted = await worker.fetch(apiRequest('/api/reddit/settings', {
    method: 'PUT',
    body: { subreddit: 'technology', time: '09:15', prompt: 'Write a useful post', enabled: false },
  }), env);
  assert.equal(accepted.status, 200);
  assert.equal((await accepted.json()).subreddit, 'technology');
});

test('scheduled handler does not publish when automation is disabled', async () => {
  const { env, ctx } = createEnvironment();
  const store = new RedditAutomationStore(ctx, env);
  await store.saveSettings({
    connected: true,
    username: 'test-user',
    subreddit: 'technology',
    time: '09:00',
    timeZone: 'Africa/Casablanca',
    prompt: 'Write a post',
    enabled: false,
    refreshTokenEncrypted: 'not-used',
    recentTitles: [],
    lastAttemptDate: null,
  });
  await store.runScheduled(new Date('2026-12-10T08:00:00.000Z'));
  const settings = await store.readSettings();
  assert.equal(settings.lastAttemptDate, null);
});

test('scheduled handler waits until the configured Morocco time', async () => {
  const { env, ctx } = createEnvironment();
  const store = new RedditAutomationStore(ctx, env);
  await store.saveSettings({
    connected: true,
    username: 'test-user',
    subreddit: 'technology',
    time: '10:00',
    timeZone: 'Africa/Casablanca',
    prompt: 'Write a post',
    enabled: true,
    refreshTokenEncrypted: 'not-used',
    recentTitles: [],
    lastAttemptDate: null,
  });
  await store.runScheduled(new Date('2026-12-10T08:00:00.000Z'));
  const settings = await store.readSettings();
  assert.equal(settings.lastAttemptDate, null);
});
