import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

const BADGES_API_BASE_URL = (
  import.meta.env.VITE_FAMILY_AUTH_API_URL?.trim()
  || 'https://simoouahbi-family-auth.simoouahbi-412.workers.dev'
).replace(/\/+$/, '');
const BADGES_API_URL = `${BADGES_API_BASE_URL}/api/public/client-badges`;

type GitHubProfileState = 'confirmed' | 'not-found' | 'unknown';
type OrganizationState = 'verified' | 'not-member' | 'unknown';
type EcosystemState = 'verified' | 'member' | 'not-member' | 'unknown';
type StarState = 'starred' | 'not-starred' | 'unknown';
type BadgeKind = 'organization' | 'github' | 'ecosystem' | 'stars';

export type ClientBadgeAccount = {
  username: string;
  avatarUrl: string | null;
  profileUrl: string;
  repositoryUrl: string;
  badges: {
    organization: OrganizationState;
    github: GitHubProfileState;
    ecosystem: EcosystemState;
    stars: { state: StarState; count: number | null };
    githubStar?: StarState;
  };
};

type BadgeDirectory = { generatedAt: string; accounts: ClientBadgeAccount[] };
type BadgeContextValue = {
  badgesByUsername: Map<string, ClientBadgeAccount>;
  loading: boolean;
  error: string;
};

const BadgeContext = createContext<BadgeContextValue | null>(null);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isBadgeDirectory(value: unknown): value is BadgeDirectory {
  if (!isRecord(value) || typeof value.generatedAt !== 'string' || !Array.isArray(value.accounts)) {
    return false;
  }

  return value.accounts.every((account) => {
    if (
      !isRecord(account) ||
      typeof account.username !== 'string' ||
      (typeof account.avatarUrl !== 'string' && account.avatarUrl !== null) ||
      typeof account.profileUrl !== 'string' ||
      typeof account.repositoryUrl !== 'string' ||
      !isRecord(account.badges) ||
      !isRecord(account.badges.stars)
    ) {
      return false;
    }

    return (
      ['verified', 'not-member', 'unknown'].includes(String(account.badges.organization)) &&
      ['confirmed', 'not-found', 'unknown'].includes(String(account.badges.github)) &&
      ['verified', 'member', 'not-member', 'unknown'].includes(String(account.badges.ecosystem)) &&
      ['starred', 'not-starred', 'unknown'].includes(String(account.badges.stars.state)) &&
      (typeof account.badges.stars.count === 'number' || account.badges.stars.count === null) &&
      (account.badges.githubStar === undefined ||
        ['starred', 'not-starred', 'unknown'].includes(String(account.badges.githubStar)))
    );
  });
}

export function ClientAccountBadgesProvider({ children }: { children: ReactNode }) {
  const [accounts, setAccounts] = useState<ClientBadgeAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const badgesByUsername = useMemo(
    () => new Map(accounts.map((account) => [account.username.toLowerCase(), account])),
    [accounts],
  );

  useEffect(() => {
    let cancelled = false;
    const loadBadges = async () => {
      try {
        const response = await fetch(BADGES_API_URL, {
          headers: { Accept: 'application/json' },
        });
        if (!response.ok) throw new Error(`Request failed (${response.status}).`);
        const payload: unknown = await response.json();
        if (!isBadgeDirectory(payload)) throw new Error('The account status response was invalid.');
        if (!cancelled) setAccounts(payload.accounts);
      } catch (requestError) {
        if (!cancelled) {
          setError(requestError instanceof Error ? requestError.message : 'Unable to load account badges.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadBadges();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <BadgeContext.Provider value={{ badgesByUsername, loading, error }}>
      {children}
    </BadgeContext.Provider>
  );
}

export function useClientAccountBadges() {
  const context = useContext(BadgeContext);
  if (!context) throw new Error('ClientAccountBadgesProvider is required.');
  return context;
}

function BadgeIcon({ kind }: { kind: BadgeKind }) {
  if (kind === 'organization') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 21h18M5 21V7l7-4 7 4v14M9 10h.01M15 10h.01M9 14h.01M15 14h.01M9 21v-3h6v3" />
      </svg>
    );
  }
  if (kind === 'github') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M9 19c-4.3 1.4-4.3-2.5-6-3m12 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 19 2.77 5.07 5.07 0 0 0 18.91 0S17.73-.35 15 1.48a13.38 13.38 0 0 0-7 0C5.27-.35 4.09 0 4.09 0A5.07 5.07 0 0 0 4 2.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 8 16.13V22" />
      </svg>
    );
  }
  if (kind === 'ecosystem') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="m12 3 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 16l9 5 9-5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m12 2 3.09 6.26 6.91 1-5 4.87 1.18 6.87L12 17.77l-6.18 3.23L7 14.13 2 9.26l6.91-1L12 2Z" />
    </svg>
  );
}

function getBadgeTitle(account: ClientBadgeAccount | undefined, kind: BadgeKind, loading: boolean) {
  if (loading && !account) return 'Checking account status.';
  if (kind === 'organization') {
    return account?.badges.organization === 'verified'
      ? 'Membership in the 0661619230 organization is confirmed.'
      : account?.badges.organization === 'not-member'
        ? 'This account is not a member of the 0661619230 organization.'
        : 'Organization membership is currently unverified.';
  }
  if (kind === 'github') {
    if (account?.badges.github === 'confirmed') return 'Public GitHub account confirmed.';
    if (account?.badges.github === 'not-found') return 'No public GitHub account was found.';
    return 'GitHub account status is currently unavailable.';
  }
  if (kind === 'ecosystem') {
    if (account?.badges.ecosystem === 'verified') return 'Public Ecosystem profile is verified.';
    if (account?.badges.ecosystem === 'member') return 'An Ecosystem account exists; its profile is private or not verified.';
    if (account?.badges.ecosystem === 'not-member') return 'No active Ecosystem profile is linked to this account.';
    return 'Ecosystem account status is currently unavailable.';
  }
  if (account?.badges.githubStar === 'starred') return 'Listed in the official GitHub Stars directory.';
  if (account?.badges.githubStar === 'not-starred') return 'Not listed in the official GitHub Stars directory.';
  return 'GitHub Stars directory status is currently unavailable.';
}

function getBadgeState(account: ClientBadgeAccount | undefined, kind: BadgeKind) {
  if (!account) return 'unknown';
  return kind === 'stars' ? account.badges.githubStar ?? 'unknown' : account.badges[kind];
}

export function AccountBadges({
  username,
  account,
  loading,
}: {
  username: string;
  account?: ClientBadgeAccount;
  loading: boolean;
}) {
  const badges: Array<{ kind: BadgeKind; label: string }> = [
    { kind: 'organization', label: 'Org' },
    { kind: 'github', label: 'GitHub' },
    { kind: 'ecosystem', label: 'ECO' },
    { kind: 'stars', label: 'GitHub Star' },
  ];

  return (
    <div className="social-follow-badges" aria-label={`${username} account statuses`}>
      {badges.map(({ kind, label }) => {
        const title = getBadgeTitle(account, kind, loading);
        const href = kind === 'github'
          ? account?.profileUrl ?? `https://github.com/${encodeURIComponent(username)}`
          : kind === 'stars'
            ? account?.badges.githubStar === 'starred'
              ? `https://stars.github.com/profiles/${encodeURIComponent(username)}`
              : 'https://stars.github.com/profiles'
            : undefined;
        const content = (
          <>
            <BadgeIcon kind={kind} />
            <span>{label}</span>
          </>
        );
        const state = getBadgeState(account, kind);

        return href ? (
          <a
            key={kind}
            className="social-follow-badge"
            data-state={state}
            href={href}
            target="_blank"
            rel="noreferrer"
            title={title}
            aria-label={`${username}: ${title}`}
          >
            {content}
          </a>
        ) : (
          <span
            key={kind}
            className="social-follow-badge"
            data-state={state}
            title={title}
            aria-label={`${username}: ${title}`}
          >
            {content}
          </span>
        );
      })}
    </div>
  );
}

export function getAccountAvatarUrl(
  account: ClientBadgeAccount | undefined,
  fallback: string | null | undefined,
  username: string,
) {
  return account?.avatarUrl || fallback || `https://github.com/${encodeURIComponent(username)}.png?size=80`;
}
