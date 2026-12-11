// SPDX-License-Identifier: MIT

import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Bot, CheckCircle2, ExternalLink, KeyRound, LoaderCircle, LogOut, Save, Sparkles } from 'lucide-react';

type Settings = {
  connected: boolean;
  username: string | null;
  subreddit: string;
  time: string;
  timeZone: string;
  prompt: string;
  enabled: boolean;
  lastAttemptDate: string | null;
  lastStatus: string;
  lastMessage: string | null;
  lastPostUrl: string | null;
};

type Draft = { title: string; selftext: string };

const API_URL = import.meta.env.VITE_REDDIT_WORKER_URL?.trim().replace(/\/+$/, '') ?? '';
const SESSION_STORAGE = 'eco-reddit-owner-session';
const DEFAULT_PROMPT = [
  'Write one original, useful Reddit text post about universal AI systems, AI agent workflows,',
  'DAG flows, scalable software architecture, and 3D visualization. Use clear, grounded language',
  'for a technical community. Avoid hype, unsupported claims, advertisements, links, and repeated',
  'phrasing. Return only a JSON object with string fields "title" and "selftext".',
].join(' ');
const EMPTY_SETTINGS: Settings = {
  connected: false,
  username: null,
  subreddit: '',
  time: '09:00',
  timeZone: 'Africa/Casablanca',
  prompt: DEFAULT_PROMPT,
  enabled: false,
  lastAttemptDate: null,
  lastStatus: 'not_configured',
  lastMessage: null,
  lastPostUrl: null,
};

async function apiRequest<T>(
  path: string,
  sessionToken: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  if (!API_URL) throw new Error('The Reddit Worker URL is not configured in the GitHub Pages build.');
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${API_URL}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message = typeof payload === 'object' && payload !== null && 'error' in payload
      && typeof payload.error === 'string'
      ? payload.error
      : `The Reddit service returned HTTP ${response.status}.`;
    throw new Error(message);
  }
  return payload as T;
}

export default function RedditAutomationPage() {
  const [sessionToken, setSessionToken] = useState('');
  const [settings, setSettings] = useState<Settings>(EMPTY_SETTINGS);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);

  async function loadSettings(token: string) {
    setBusy(true);
    setError('');
    try {
      const current = await apiRequest<Settings>('/api/reddit/status', token);
      setSettings(current);
      setLoaded(true);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load Reddit settings.');
      setLoaded(true);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const result = new URLSearchParams(window.location.search).get('reddit');
    const callbackSession = new URLSearchParams(window.location.hash.slice(1)).get('reddit-session');
    const savedSession = callbackSession ?? window.sessionStorage.getItem(SESSION_STORAGE) ?? '';
    if (callbackSession) window.sessionStorage.setItem(SESSION_STORAGE, callbackSession);
    if (result === 'connected') {
      setNotice('Reddit connected. Configure your subreddit and schedule below.');
      window.history.replaceState(null, '', window.location.pathname);
    } else if (result === 'wrong_reddit_account') {
      setError('Connect with the Reddit account configured as the scheduler owner.');
      window.history.replaceState(null, '', window.location.pathname);
    } else if (result) {
      setError(`Reddit connection did not finish (${result}). Check Worker logs and try again.`);
      window.history.replaceState(null, '', window.location.pathname);
    }
    if (savedSession) {
      setSessionToken(savedSession);
      void loadSettings(savedSession);
    }
  }, []);

  async function connectReddit() {
    setBusy(true);
    setError('');
    try {
      const result = await apiRequest<{ authorizationUrl: string }>(
        '/api/reddit/oauth/start',
        '',
        { method: 'POST' },
      );
      window.location.assign(result.authorizationUrl);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to start Reddit authorization.');
      setBusy(false);
    }
  }

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const saved = await apiRequest<Settings>('/api/reddit/settings', sessionToken, {
        method: 'PUT',
        body: {
          subreddit: settings.subreddit.trim().replace(/^r\//i, ''),
          time: settings.time,
          prompt: settings.prompt,
          enabled: settings.enabled,
        },
      });
      setSettings(saved);
      setNotice(saved.enabled ? 'Automatic daily posting is enabled.' : 'Your settings were saved; posting remains paused.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to save Reddit settings.');
    } finally {
      setBusy(false);
    }
  }

  async function generatePreview() {
    setBusy(true);
    setError('');
    setNotice('');
    setDraft(null);
    try {
      const result = await apiRequest<Draft>('/api/reddit/preview', sessionToken, {
        method: 'POST',
        body: { prompt: settings.prompt },
      });
      setDraft(result);
      setNotice('Preview generated. This did not publish anything.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to generate a preview.');
    } finally {
      setBusy(false);
    }
  }

  async function disconnectReddit() {
    if (!window.confirm('Disconnect Reddit and stop all scheduled posts?')) return;
    setBusy(true);
    setError('');
    try {
      const result = await apiRequest<Settings>('/api/reddit/disconnect', sessionToken, { method: 'POST' });
      window.sessionStorage.removeItem(SESSION_STORAGE);
      setSessionToken('');
      setSettings(result);
      setDraft(null);
      setNotice('Reddit disconnected. Scheduled posting is now off.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to disconnect Reddit.');
    } finally {
      setBusy(false);
    }
  }

  const canManage = Boolean(sessionToken);

  return (
    <main id="main" className="page-main reddit-automation-page" tabIndex={-1}>
      <a className="reddit-back-link" href="/"><ArrowLeft size={16} /> Back to ECO</a>
      <header className="reddit-page-heading">
        <span className="eyebrow">ECO · REDDIT CONNECTOR</span>
        <h1><span className="gradient-text">Reddit Agent</span> Scheduler</h1>
        <p>Connect your Reddit account, preview AI-written posts, and optionally schedule one original post per day.</p>
      </header>

      {!API_URL && (
        <section className="reddit-alert" role="alert">
          Set the GitHub Actions variable <code>VITE_REDDIT_WORKER_URL</code> to the deployed Worker URL, then rebuild the Pages site.
        </section>
      )}
      {notice && <p className="reddit-notice" role="status"><CheckCircle2 size={17} />{notice}</p>}
      {error && <p className="reddit-alert" role="alert">{error}</p>}

      <section className="reddit-card">
        <div className="reddit-card-heading">
          <KeyRound size={20} />
          <div><h2>Owner-only access</h2><p>Connect the configured Reddit owner account to manage this scheduler. No Worker admin key is needed.</p></div>
        </div>
        <p className="reddit-status-line">The Worker grants access only after Reddit confirms your account. The session stays in this browser tab; credentials remain on the Worker.</p>
      </section>

      <section className="reddit-card">
        <div className="reddit-card-heading">
          <Bot size={20} />
          <div>
            <h2>Reddit account</h2>
            <p>{settings.connected ? `Connected as u/${settings.username}.` : 'Authorize only the identity and submit permissions required for your posts.'}</p>
          </div>
        </div>
        <div className="reddit-action-row">
          <button className="primary-button" type="button" onClick={connectReddit} disabled={!API_URL || busy}>
            {busy ? <LoaderCircle className="spin" size={16} /> : <ExternalLink size={16} />}
            {settings.connected ? 'Reconnect Reddit' : 'Connect Reddit'}
          </button>
          <button className="secondary-button" type="button" onClick={() => void loadSettings(sessionToken)} disabled={!canManage || busy}>
            Refresh status
          </button>
          {settings.connected && (
            <button className="secondary-button" type="button" onClick={disconnectReddit} disabled={busy}>
              <LogOut size={16} /> Disconnect
            </button>
          )}
        </div>
      </section>

      <section className="reddit-card">
        <div className="reddit-card-heading">
          <Sparkles size={20} />
          <div><h2>Daily post settings</h2><p>Default time is 09:00 in Beni Mellal’s Morocco timezone. Publishing starts only after you connect and enable it here.</p></div>
        </div>
        <form className="reddit-settings-form" onSubmit={saveSettings}>
          <label className="reddit-field">
            <span>Subreddit</span>
            <input value={settings.subreddit} onChange={(event) => setSettings({ ...settings, subreddit: event.target.value })} placeholder="technology (without r/)" maxLength={23} />
            <small>Choose a community where your Reddit account is allowed to post.</small>
          </label>
          <label className="reddit-field">
            <span>Daily post time · Africa/Casablanca</span>
            <input type="time" step={900} value={settings.time} onChange={(event) => setSettings({ ...settings, time: event.target.value })} />
            <small>Runs on 15-minute boundaries to follow Morocco local time.</small>
          </label>
          <label className="reddit-field">
            <span>Agent instructions</span>
            <textarea rows={5} value={settings.prompt} onChange={(event) => setSettings({ ...settings, prompt: event.target.value })} maxLength={3000} />
            <small>Workers AI uses this editable prompt to draft original text posts. Previews never publish.</small>
          </label>
          <label className="reddit-toggle">
            <input type="checkbox" checked={settings.enabled} onChange={(event) => setSettings({ ...settings, enabled: event.target.checked })} />
            <span><strong>Automatically publish one post each day</strong><small>Keep this off until the account, subreddit, prompt, and preview are correct.</small></span>
          </label>
          <div className="reddit-action-row">
            <button className="primary-button" type="submit" disabled={!canManage || busy}>
              {busy ? <LoaderCircle className="spin" size={16} /> : <Save size={16} />} Save settings
            </button>
            <button className="secondary-button" type="button" onClick={generatePreview} disabled={!canManage || busy}>
              {busy ? <LoaderCircle className="spin" size={16} /> : <Sparkles size={16} />} Generate preview
            </button>
          </div>
        </form>
      </section>

      {draft && (
        <section className="reddit-card reddit-preview" aria-live="polite">
          <p className="eyebrow">PREVIEW · NOT PUBLISHED</p>
          <h2>{draft.title}</h2>
          <p>{draft.selftext}</p>
        </section>
      )}

      <section className="reddit-card reddit-status-card">
        <h2>Automation status</h2>
        {!canManage && <p>Connect the configured Reddit owner account to load automation status.</p>}
        {canManage && !loaded && <p>Loading status…</p>}
        {loaded && (
          <>
            <p><strong>Reddit:</strong> {settings.connected ? `Connected as u/${settings.username}` : 'Not connected'}</p>
            <p><strong>Daily posting:</strong> {settings.enabled ? `On · ${settings.time} ${settings.timeZone} · r/${settings.subreddit}` : 'Off'}</p>
            <p><strong>Last result:</strong> {settings.lastMessage ?? settings.lastStatus}</p>
            {settings.lastPostUrl && <a href={settings.lastPostUrl} target="_blank" rel="noreferrer">Open most recent post <ExternalLink size={14} /></a>}
          </>
        )}
      </section>

      <p className="reddit-legal-note">
        Reddit API access and community rules apply. This page never stores Reddit credentials in its static files; the Worker encrypts the refresh token. You are responsible for reviewing AI drafts and complying with Reddit’s policies.
      </p>
    </main>
  );
}
