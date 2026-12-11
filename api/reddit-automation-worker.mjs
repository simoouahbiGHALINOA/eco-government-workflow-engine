// SPDX-License-Identifier: MIT

const STORE_ID = 'reddit-automation-primary';
const API_PREFIX = '/api/reddit';
const DEFAULT_TIME = '09:00';
const DEFAULT_TIME_ZONE = 'Africa/Casablanca';
const DEFAULT_PROMPT = [
  'Write one original, useful Reddit text post about universal AI systems, AI agent workflows,',
  'DAG flows, scalable software architecture, and 3D visualization. Use clear, grounded language',
  'for a technical community. Avoid hype, unsupported claims, advertisements, links, and repeated',
  'phrasing. Return only a JSON object with string fields "title" and "selftext".',
].join(' ');
const MAX_BODY_BYTES = 16 * 1024;
const MAX_PROMPT_CHARS = 3000;
const AI_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const encoder = new TextEncoder();

function jsonResponse(status, value, headers = {}) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'Content-Type': 'application/json; charset=utf-8',
      ...headers,
    },
  });
}

function configuredOrigins(env) {
  return new Set((env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim().toLowerCase())
    .filter(Boolean));
}

function cors(response, origin) {
  const headers = new Headers(response.headers);
  headers.set('Access-Control-Allow-Origin', origin);
  headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'Accept, Authorization, Content-Type');
  headers.append('Vary', 'Origin');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function storeStub(env) {
  if (!env.REDDIT_STORE) throw new Error('REDDIT_STORE is not configured.');
  const id = env.REDDIT_STORE.idFromName(STORE_ID);
  return env.REDDIT_STORE.get(id);
}

async function readJson(request) {
  const contentLength = Number(request.headers.get('Content-Length') ?? 0);
  if (contentLength > MAX_BODY_BYTES) throw new RangeError('Request body is too large.');
  const text = await request.text();
  if (encoder.encode(text).byteLength > MAX_BODY_BYTES) throw new RangeError('Request body is too large.');
  return JSON.parse(text);
}

function forwardToStore(request, env, pathname) {
  const url = new URL(request.url);
  const target = new URL(`${pathname}${url.search}`, 'https://reddit-automation-store');
  target.searchParams.set('_worker_origin', url.origin);
  return storeStub(env).fetch(new Request(target, request));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/' || url.pathname === '/healthz') {
      return jsonResponse(200, {
        service: 'ECO Reddit automation',
        status: 'ok',
        callback: '/oauth/callback',
      });
    }

    if (url.pathname.startsWith(API_PREFIX)) {
      const origin = request.headers.get('Origin');
      const origins = configuredOrigins(env);
      if (!origin || !origins.has(origin.toLowerCase())) {
        return jsonResponse(403, { error: 'A configured website origin is required.' });
      }
      if (request.method === 'OPTIONS') {
        return cors(new Response(null, { status: 204 }), origin);
      }
      if (!['GET', 'POST', 'PUT'].includes(request.method)) {
        return cors(jsonResponse(405, { error: 'Method not allowed.' }, {
          Allow: 'GET, POST, PUT, OPTIONS',
        }), origin);
      }
      try {
        return cors(await forwardToStore(request, env, url.pathname), origin);
      } catch (error) {
        console.error('Reddit automation request failed.', error);
        return cors(jsonResponse(503, { error: 'The Reddit automation service is unavailable.' }), origin);
      }
    }

    if (url.pathname === '/oauth/callback') {
      try {
        return await forwardToStore(request, env, url.pathname);
      } catch (error) {
        console.error('Reddit OAuth callback failed.', error);
        return new Response('Reddit connection failed. Check the Worker logs and try again.', { status: 503 });
      }
    }

    return new Response('Not found.', { status: 404 });
  },

  scheduled(_controller, env, ctx) {
    ctx.waitUntil((async () => {
      try {
        const stub = storeStub(env);
        await stub.fetch(new Request('https://reddit-automation-store/internal/scheduled', {
          method: 'POST',
        }));
      } catch (error) {
        console.error('Scheduled Reddit publishing failed.', error);
      }
    })());
  },
};

function encodeBase64(value) {
  let binary = '';
  for (const byte of value) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function encodeHex(value) {
  return Array.from(value, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function decodeBase64(value) {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function randomToken(byteLength = 32) {
  return encodeBase64(crypto.getRandomValues(new Uint8Array(byteLength)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

async function digest(value) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
}

async function constantTimeEqual(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return false;
  const [leftHash, rightHash] = await Promise.all([digest(left), digest(right)]);
  let difference = left.length ^ right.length;
  for (let index = 0; index < leftHash.length; index += 1) {
    difference |= leftHash[index] ^ rightHash[index];
  }
  return difference === 0;
}

async function encryptionKey(env) {
  if (!env.REDDIT_ENCRYPTION_KEY) throw new Error('REDDIT_ENCRYPTION_KEY is not configured.');
  const raw = decodeBase64(env.REDDIT_ENCRYPTION_KEY);
  if (raw.byteLength !== 32) throw new Error('REDDIT_ENCRYPTION_KEY must decode to exactly 32 bytes.');
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

async function encryptToken(value, env) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await encryptionKey(env);
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(value));
  return `${encodeBase64(iv)}.${encodeBase64(new Uint8Array(encrypted))}`;
}

async function decryptToken(value, env) {
  if (typeof value !== 'string') throw new Error('No Reddit refresh token is stored.');
  const [encodedIv, encodedCiphertext] = value.split('.');
  if (!encodedIv || !encodedCiphertext) throw new Error('The saved Reddit token is invalid.');
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: decodeBase64(encodedIv) },
    await encryptionKey(env),
    decodeBase64(encodedCiphertext),
  );
  return new TextDecoder().decode(plaintext);
}

function defaultSettings() {
  return {
    connected: false,
    username: null,
    subreddit: '',
    time: DEFAULT_TIME,
    timeZone: DEFAULT_TIME_ZONE,
    prompt: DEFAULT_PROMPT,
    enabled: false,
    lastAttemptDate: null,
    lastStatus: 'not_configured',
    lastMessage: null,
    lastPostUrl: null,
    recentTitles: [],
  };
}

function validSubreddit(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_]{2,21}$/.test(value);
}

function validTime(value) {
  if (typeof value !== 'string' || !/^([01]\d|2[0-3]):(00|15|30|45)$/.test(value)) return false;
  return true;
}

function publicSettings(value) {
  const { refreshTokenEncrypted: _secret, recentTitles: _titles, ...visible } = value;
  return visible;
}

function parseGeneratedPost(response) {
  const text = typeof response === 'string' ? response : response?.response;
  if (typeof text !== 'string') throw new Error('The AI model returned no text.');
  let post;
  try {
    post = JSON.parse(text.trim());
  } catch {
    throw new Error('The AI response was not valid JSON. Review the prompt and try a preview again.');
  }
  if (!post || typeof post.title !== 'string' || typeof post.selftext !== 'string') {
    throw new Error('The AI response must contain string fields named title and selftext.');
  }
  const title = post.title.trim();
  const selftext = post.selftext.trim();
  if (!title || title.length > 300 || !selftext || selftext.length > 40_000) {
    throw new Error('The generated post has an empty or overlong title/body.');
  }
  return { title, selftext };
}

function localDateAndTime(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return {
    date: `${values.year}-${values.month}-${values.day}`,
    time: `${values.hour}:${values.minute}`,
    minutesAfterMidnight: Number(values.hour) * 60 + Number(values.minute),
  };
}

function redditUserAgent(username) {
  return username
    ? `web:eco-reddit-publisher:v1.0 (by /u/${username})`
    : 'web:eco-reddit-publisher:v1.0 (ECO-SYS owner-managed app)';
}

async function redditTokenRequest(env, body, username) {
  const clientId = env.REDDIT_CLIENT_ID;
  const clientSecret = env.REDDIT_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error('Reddit OAuth app credentials are not configured.');
  const response = await fetch('https://www.reddit.com/api/v1/access_token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': redditUserAgent(username),
    },
    body: new URLSearchParams(body),
  });
  const payload = await response.json();
  if (!response.ok || typeof payload.access_token !== 'string') {
    console.error('Reddit OAuth token exchange failed.', response.status, payload.error ?? 'invalid_response');
    throw new Error('Reddit rejected the OAuth token request. Verify the app credentials, callback URL, and API access.');
  }
  return payload;
}

async function redditRequest(path, accessToken, username, init = {}) {
  const response = await fetch(`https://oauth.reddit.com${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'User-Agent': redditUserAgent(username),
      ...(init.body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
      ...init.headers,
    },
  });
  const payload = await response.json();
  if (!response.ok) {
    const reason = Array.isArray(payload?.json?.errors)
      ? payload.json.errors.map((entry) => entry.join(': ')).join('; ')
      : `Reddit returned HTTP ${response.status}.`;
    throw new Error(reason || 'Reddit API request failed.');
  }
  return payload;
}

function callbackUrl(workerOrigin) {
  if (!workerOrigin) throw new Error('The public Worker origin is missing.');
  const base = new URL(workerOrigin);
  if (base.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(base.hostname)) {
    throw new Error('The Worker origin must use HTTPS outside local development.');
  }
  return new URL('/oauth/callback', base).toString();
}

function frontendReturnUrl(env, status, sessionToken) {
  const frontend = new URL(env.FRONTEND_URL ?? 'https://simoouahbighalinoa.github.io');
  const result = new URL('/reddit-automation.html', frontend);
  result.searchParams.set('reddit', status);
  if (sessionToken) {
    result.hash = new URLSearchParams({ 'reddit-session': sessionToken }).toString();
  }
  return result.toString();
}

export class RedditAutomationStore {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }

  async fetch(request) {
    try {
      return await this.route(request);
    } catch (error) {
      if (error instanceof SyntaxError) {
        return jsonResponse(400, { error: 'Request body must be valid JSON.' });
      }
      if (error instanceof RangeError) {
        return jsonResponse(413, { error: error.message });
      }
      console.error('Reddit automation store request failed.', error);
      return jsonResponse(500, { error: error instanceof Error ? error.message : 'The request failed.' });
    }
  }

  async readSettings() {
    return { ...defaultSettings(), ...((await this.ctx.storage.get('settings')) ?? {}) };
  }

  async saveSettings(settings) {
    await this.ctx.storage.put('settings', settings);
  }

  async requireOwnerSession(request) {
    const suppliedToken = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
    const storedSession = await this.ctx.storage.get('owner-session');
    if (!suppliedToken || !storedSession || storedSession.expiresAt <= Date.now()) {
      if (storedSession?.expiresAt <= Date.now()) await this.ctx.storage.delete('owner-session');
      return jsonResponse(401, { error: 'Connect the configured Reddit owner account to manage automation.' });
    }
    const suppliedHash = encodeHex(await digest(suppliedToken));
    if (!await constantTimeEqual(suppliedHash, storedSession.tokenHash)) {
      return jsonResponse(401, { error: 'The Reddit management session is invalid. Reconnect Reddit.' });
    }
    return null;
  }

  async route(request) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname === '/oauth/callback' && request.method === 'GET') {
      return this.completeOAuth(url);
    }
    if (pathname === '/internal/scheduled' && request.method === 'POST') {
      await this.runScheduled();
      return jsonResponse(200, { ok: true });
    }
    if (!pathname.startsWith(API_PREFIX)) return jsonResponse(404, { error: 'Not found.' });

    if (pathname === `${API_PREFIX}/oauth/start` && request.method === 'POST') {
      return this.startOAuth(request);
    }

    const authorizationError = await this.requireOwnerSession(request);
    if (authorizationError) return authorizationError;

    if (pathname === `${API_PREFIX}/status` && request.method === 'GET') {
      return jsonResponse(200, publicSettings(await this.readSettings()));
    }
    if (pathname === `${API_PREFIX}/settings` && request.method === 'PUT') {
      return this.updateSettings(request);
    }
    if (pathname === `${API_PREFIX}/preview` && request.method === 'POST') {
      return this.preview(request);
    }
    if (pathname === `${API_PREFIX}/disconnect` && request.method === 'POST') {
      return this.disconnect();
    }
    return jsonResponse(404, { error: 'Not found.' });
  }

  async startOAuth(request) {
    if (!this.env.REDDIT_CLIENT_ID || !this.env.REDDIT_CLIENT_SECRET) {
      return jsonResponse(503, { error: 'Set REDDIT_CLIENT_ID and REDDIT_CLIENT_SECRET on the Worker first.' });
    }
    let redirectUri;
    try {
      redirectUri = callbackUrl(new URL(request.url).searchParams.get('_worker_origin'));
    } catch (error) {
      return jsonResponse(503, { error: error.message });
    }
    const state = randomToken();
    await this.ctx.storage.put(`oauth-state:${state}`, {
      expiresAt: Date.now() + 10 * 60 * 1000,
      redirectUri,
    });
    const authorizationUrl = new URL('https://www.reddit.com/api/v1/authorize');
    authorizationUrl.searchParams.set('client_id', this.env.REDDIT_CLIENT_ID);
    authorizationUrl.searchParams.set('response_type', 'code');
    authorizationUrl.searchParams.set('state', state);
    authorizationUrl.searchParams.set('redirect_uri', redirectUri);
    authorizationUrl.searchParams.set('duration', 'permanent');
    authorizationUrl.searchParams.set('scope', 'identity submit');
    return jsonResponse(200, { authorizationUrl: authorizationUrl.toString() });
  }

  async completeOAuth(url) {
    const state = url.searchParams.get('state');
    const status = (value, sessionToken) => Response.redirect(frontendReturnUrl(this.env, value, sessionToken), 302);
    if (url.searchParams.has('error') || !state) return status('authorization_cancelled');
    const storedState = await this.ctx.storage.get(`oauth-state:${state}`);
    await this.ctx.storage.delete(`oauth-state:${state}`);
    if (!storedState || storedState.expiresAt < Date.now()) return status('invalid_state');

    const code = url.searchParams.get('code');
    if (!code) return status('authorization_failed');
    if (typeof storedState.redirectUri !== 'string') return status('invalid_state');
    const redirectUri = storedState.redirectUri;
    const tokenPayload = await redditTokenRequest(this.env, {
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
    });
    if (typeof tokenPayload.refresh_token !== 'string') {
      return status('missing_refresh_token');
    }

    const profileResponse = await fetch('https://oauth.reddit.com/api/v1/me', {
      headers: {
        Authorization: `Bearer ${tokenPayload.access_token}`,
        'User-Agent': redditUserAgent(),
      },
    });
    const profile = await profileResponse.json();
    if (!profileResponse.ok || typeof profile.name !== 'string') {
      console.error('Reddit identity lookup failed.', profileResponse.status);
      return status('identity_failed');
    }
    if (
      !this.env.REDDIT_OWNER_USERNAME
      || profile.name.toLowerCase() !== this.env.REDDIT_OWNER_USERNAME.trim().toLowerCase()
    ) {
      return status('wrong_reddit_account');
    }

    const settings = await this.readSettings();
    settings.connected = true;
    settings.username = profile.name;
    settings.refreshTokenEncrypted = await encryptToken(tokenPayload.refresh_token, this.env);
    settings.enabled = false;
    settings.lastStatus = 'connected';
    settings.lastMessage = 'Reddit account connected. Configure a subreddit and schedule before enabling posts.';
    await this.saveSettings(settings);
    const sessionToken = randomToken();
    await this.ctx.storage.put('owner-session', {
      tokenHash: encodeHex(await digest(sessionToken)),
      expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
    });
    return status('connected', sessionToken);
  }

  async updateSettings(request) {
    const body = await readJson(request);
    const settings = await this.readSettings();
    if (typeof body.subreddit !== 'string' || (body.subreddit !== '' && !validSubreddit(body.subreddit))) {
      return jsonResponse(400, { error: 'Enter a subreddit name using 2–21 letters, numbers, or underscores; omit the r/ prefix.' });
    }
    if (!validTime(body.time)) {
      return jsonResponse(400, { error: 'Choose a posting time on a 15-minute boundary (for example 09:00, 09:15, 09:30, or 09:45).' });
    }
    if (typeof body.prompt !== 'string' || !body.prompt.trim() || body.prompt.length > MAX_PROMPT_CHARS) {
      return jsonResponse(400, { error: `The prompt must contain 1–${MAX_PROMPT_CHARS} characters.` });
    }
    if (typeof body.enabled !== 'boolean') {
      return jsonResponse(400, { error: 'The enabled setting must be true or false.' });
    }
    if (body.enabled && (!settings.connected || !validSubreddit(body.subreddit))) {
      return jsonResponse(400, { error: 'Connect Reddit and enter a valid subreddit before enabling automatic posts.' });
    }
    settings.subreddit = body.subreddit;
    settings.time = body.time;
    settings.timeZone = DEFAULT_TIME_ZONE;
    settings.prompt = body.prompt.trim();
    settings.enabled = body.enabled;
    settings.lastMessage = body.enabled
      ? `Automatic posts are enabled for r/${settings.subreddit} at ${settings.time} ${DEFAULT_TIME_ZONE}.`
      : 'Settings saved. Automatic posting is paused.';
    await this.saveSettings(settings);
    return jsonResponse(200, publicSettings(settings));
  }

  async accessToken(settings) {
    const refreshToken = await decryptToken(settings.refreshTokenEncrypted, this.env);
    const tokenPayload = await redditTokenRequest(this.env, {
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    }, settings.username ?? undefined);
    if (typeof tokenPayload.refresh_token === 'string') {
      settings.refreshTokenEncrypted = await encryptToken(tokenPayload.refresh_token, this.env);
      await this.saveSettings(settings);
    }
    return tokenPayload.access_token;
  }

  async generatePost(settings) {
    if (!this.env.AI) throw new Error('Workers AI is not enabled for this Worker.');
    const recentTitles = settings.recentTitles.length
      ? ` Avoid repeating these recent titles: ${settings.recentTitles.join(' | ')}.`
      : '';
    const result = await this.env.AI.run(AI_MODEL, {
      messages: [
        {
          role: 'system',
          content: 'You write original, non-spammy Reddit posts. Follow the user prompt. Never invent sources or claim real-world actions. Output only valid JSON with title and selftext string fields.',
        },
        { role: 'user', content: `${settings.prompt}${recentTitles}` },
      ],
    });
    return parseGeneratedPost(result);
  }

  async preview(request) {
    const body = await readJson(request);
    const settings = await this.readSettings();
    if (typeof body.prompt === 'string') {
      if (!body.prompt.trim() || body.prompt.length > MAX_PROMPT_CHARS) {
        return jsonResponse(400, { error: `The prompt must contain 1–${MAX_PROMPT_CHARS} characters.` });
      }
      settings.prompt = body.prompt.trim();
    }
    const post = await this.generatePost(settings);
    return jsonResponse(200, post);
  }

  async disconnect() {
    const settings = defaultSettings();
    settings.lastStatus = 'disconnected';
    settings.lastMessage = 'Reddit was disconnected and scheduled posting was disabled.';
    await this.saveSettings(settings);
    await this.ctx.storage.delete('owner-session');
    return jsonResponse(200, publicSettings(settings));
  }

  async publish(settings) {
    const accessToken = await this.accessToken(settings);
    const post = await this.generatePost(settings);
    const body = new URLSearchParams({
      api_type: 'json',
      kind: 'self',
      sr: settings.subreddit,
      title: post.title,
      text: post.selftext,
      resubmit: 'false',
      sendreplies: 'true',
    });
    const result = await redditRequest('/api/submit', accessToken, settings.username, {
      method: 'POST',
      body,
    });
    const errors = result?.json?.errors;
    if (Array.isArray(errors) && errors.length) {
      throw new Error(errors.map((entry) => entry.join(': ')).join('; '));
    }
    const data = result?.json?.data;
    if (typeof data?.url !== 'string') throw new Error('Reddit did not confirm the submitted post.');
    settings.recentTitles = [post.title, ...settings.recentTitles].slice(0, 10);
    settings.lastPostUrl = data.url;
    return data.url;
  }

  async runScheduled(now = new Date()) {
    const settings = await this.readSettings();
    if (!settings.enabled || !settings.connected || !validSubreddit(settings.subreddit)) return;
    const local = localDateAndTime(now, settings.timeZone);
    const scheduledMinutes = Number(settings.time.slice(0, 2)) * 60 + Number(settings.time.slice(3, 5));
    if (
      local.minutesAfterMidnight < scheduledMinutes
      || local.minutesAfterMidnight >= scheduledMinutes + 15
      || settings.lastAttemptDate === local.date
    ) return;

    settings.lastAttemptDate = local.date;
    settings.lastStatus = 'publishing';
    settings.lastMessage = `Creating today’s post for r/${settings.subreddit}.`;
    await this.saveSettings(settings);

    try {
      const postUrl = await this.publish(settings);
      settings.lastStatus = 'posted';
      settings.lastMessage = `Post published to r/${settings.subreddit}.`;
      settings.lastPostUrl = postUrl;
    } catch (error) {
      settings.lastStatus = 'failed';
      settings.lastMessage = error instanceof Error ? error.message : 'Posting failed.';
      console.error('Reddit scheduled post was not published.', error);
    }
    await this.saveSettings(settings);
  }
}
