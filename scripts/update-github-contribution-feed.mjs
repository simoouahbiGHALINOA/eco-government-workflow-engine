import { mkdir, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';

const configuredRepository = process.env.CONTRIBUTION_REPOSITORY?.trim();
const gitRepository = configuredRepository
  ? undefined
  : execFileSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8' })
      .trim()
      .match(/github\.com[:/]([^/]+)\/([^/]+?)(?:\.git)?$/i);
if (!configuredRepository && !gitRepository) {
  throw new Error('Set CONTRIBUTION_REPOSITORY or configure a GitHub origin remote.');
}

const repository = configuredRepository || `${gitRepository[1]}/${gitRepository[2]}`;
const username = process.env.GITHUB_USERNAME?.trim() || repository.split('/')[0];
const site = process.env.CONTRIBUTION_SITE?.trim() || username.toLowerCase();
const branch =
  process.env.CONTRIBUTION_BRANCH?.trim() ||
  execFileSync('git', ['branch', '--show-current'], { encoding: 'utf8' }).trim();

if (!username || !/^[a-z\d-]+$/i.test(username)) {
  throw new Error('Set GITHUB_USERNAME to the target GitHub account.');
}
if (!site || !/^[a-z0-9-]+$/.test(site)) {
  throw new Error('Set CONTRIBUTION_SITE to the client site ID.');
}
if (!repository || !/^[\w.-]+\/[\w.-]+$/.test(repository)) {
  throw new Error('Set CONTRIBUTION_REPOSITORY to the owner/repository for feed metadata.');
}
if (!branch) {
  throw new Error('Set CONTRIBUTION_BRANCH to the branch to count.');
}

const now = new Date();
const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
const dates = Array.from({ length: 7 }, (_, index) => {
  const date = new Date(today);
  date.setUTCDate(today.getUTCDate() - (6 - index));
  return date.toISOString().slice(0, 10);
});
const from = `${dates[0]}T00:00:00Z`;
const contributionCounts = new Map(dates.map((date) => [date, 0]));
let token = process.env.GITHUB_PAT?.trim() || process.env.GITHUB_TOKEN?.trim();
if (!token) {
  try {
    token = execFileSync('gh', ['auth', 'token'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    throw new Error(
      'Set GITHUB_PAT or GITHUB_TOKEN, or authenticate GitHub CLI with `gh auth login`.',
    );
  }
}
if (!token) {
  throw new Error('GitHub CLI returned no token; authenticate with `gh auth login`.');
}

const query = `
  query AccountContributionCalendar($login: String!, $from: DateTime!, $to: DateTime!) {
    user(login: $login) {
      login
      contributionsCollection(from: $from, to: $to) {
        contributionCalendar {
          weeks {
            contributionDays {
              date
              contributionCount
            }
          }
        }
      }
    }
  }
`;
const response = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: {
    accept: 'application/vnd.github+json',
    authorization: `Bearer ${token}`,
    'content-type': 'application/json',
    'user-agent': 'account-github-contribution-feed',
  },
  body: JSON.stringify({
    query,
    variables: { login: username, from, to: now.toISOString() },
  }),
  signal: AbortSignal.timeout(30_000),
});
if (!response.ok) {
  throw new Error(`GitHub contribution calendar request failed with HTTP ${response.status}.`);
}

const result = await response.json();
if (Array.isArray(result.errors) && result.errors.length > 0) {
  throw new Error(
    `GitHub contribution calendar query failed: ${result.errors
      .map((error) => error.message)
      .join('; ')}`,
  );
}

const user = result.data?.user;
const contributionDays =
  user?.contributionsCollection?.contributionCalendar?.weeks?.flatMap(
    (week) => week.contributionDays,
  );
if (
  typeof user?.login !== 'string' ||
  user.login.toLowerCase() !== username.toLowerCase() ||
  !Array.isArray(contributionDays)
) {
  throw new Error(`GitHub returned no contribution calendar for ${username}.`);
}

const receivedDates = new Set();
for (const day of contributionDays) {
  if (
    typeof day?.date !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(day.date) ||
    !Number.isInteger(day.contributionCount) ||
    day.contributionCount < 0
  ) {
    throw new Error('GitHub returned an invalid contribution calendar day.');
  }
  if (contributionCounts.has(day.date)) {
    contributionCounts.set(day.date, day.contributionCount);
    receivedDates.add(day.date);
  }
}
if (receivedDates.size !== dates.length) {
  throw new Error('GitHub returned an incomplete seven-day contribution calendar.');
}

const days = dates.map((date) => ({ date, count: contributionCounts.get(date) }));

const outputPath = resolve(
  process.env.GITHUB_CONTRIBUTION_OUTPUT_PATH ?? 'public/github-contributions.json',
);
await mkdir(dirname(outputPath), { recursive: true });
await writeFile(
  outputPath,
  `${JSON.stringify(
    { scope: 'account', site, username, repository, branch, generatedAt: now.toISOString(), days },
    null,
    2,
  )}\n`,
);
console.log(`Wrote account contribution feed for ${username} to ${outputPath}.`);
