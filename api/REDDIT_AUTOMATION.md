# Reddit automation setup

The GitHub Pages site is static. OAuth, encrypted Reddit-token storage, AI generation, and the daily scheduler run in a separate Cloudflare Worker. The Worker does not need the Vercel deployment for `0661619230.com`.

The implementation reuses the repository's MIT-licensed patterns. It is not a copy of the full Ecosystem application. The Reddit integration requests only `identity submit`; it does not request moderator permissions. Drafts use Cloudflare Workers AI model `@cf/meta/llama-3.3-70b-instruct-fp8-fast`.

## Current setup status

| Service | Setting | Current value or location | Status |
|---|---|---|---|
| GitHub Pages → Actions variables | `VITE_REDDIT_WORKER_URL` | `https://eco-reddit-automation.simoouahbi-483.workers.dev` | Already set |
| GitHub Pages → Actions secrets | Reddit credentials | None should be added here | Correct; keep Reddit credentials on the Worker |
| Cloudflare Worker → Variables | `REDDIT_OWNER_USERNAME` | `simoouahbiGHALINOA` | Already set; must match the Reddit account used to connect |
| Cloudflare Worker → Variables | `FRONTEND_URL`, `ALLOWED_ORIGINS` | Set in `wrangler.reddit.jsonc` | Already set |
| Cloudflare Worker → Bindings | Workers AI, Durable Object, 15-minute cron | Set in `wrangler.reddit.jsonc` | Already set |
| Cloudflare Worker → Secrets | `REDDIT_ENCRYPTION_KEY` | Random 32-byte key | Already set; do not replace |
| Cloudflare Worker → Secrets | `REDDIT_CLIENT_ID` | From the Reddit web app | Still needed |
| Cloudflare Worker → Secrets | `REDDIT_CLIENT_SECRET` | From the Reddit web app | Still needed |
| Reddit | OAuth web app and API-use registration | Reddit app preferences | Still needed; the verification challenge and required terms acceptance must be completed by the account owner |
| Vercel (`0661619230.com`) | Reddit settings | Separate site; not the scheduler's frontend | Nothing to add for this GitHub Pages integration |

The GitHub Actions variable is public build configuration, not a credential. Do not put either Reddit credential or the encryption key in GitHub Actions variables, GitHub Pages, source code, or a committed `.env` file. No `REDDIT_ADMIN_TOKEN` is needed: access is granted after Reddit confirms the configured owner account.

## 1. Deploy the Worker

From the repository root, authenticate Wrangler with your Cloudflare account and deploy the separate Reddit Worker:

```powershell
npx --yes wrangler@4.168.0 login
npm run reddit:deploy
```

Wrangler prints the public `workers.dev` URL. The Reddit OAuth callback is that exact origin plus `/oauth/callback`, for example:

```text
https://eco-reddit-automation.YOUR-CLOUDFLARE-SUBDOMAIN.workers.dev/oauth/callback
```

Do not use the GitHub Pages URL or the Cloudflare dashboard URL as the callback. The Worker cron runs every 15 minutes and checks the configured `Africa/Casablanca` local time.

Current deployed Worker URL:

```text
https://eco-reddit-automation.simoouahbi-483.workers.dev
```

Its exact Reddit callback URL is:

```text
https://eco-reddit-automation.simoouahbi-483.workers.dev/oauth/callback
```

## 2. Create the Reddit web app and get its credentials

At [Reddit app preferences](https://www.reddit.com/prefs/apps/), create a **web app** (not an installed app or script). Use these fields:

| Reddit form field | Value |
|---|---|
| Name | `ECO Ecosystem Reddit Connector` (or another recognizable name) |
| App type | **web app** |
| Description | For example: `Connect my Reddit account to the ECO daily-post scheduler.` |
| About URL | `https://0661619230.com` |
| Redirect URI | `https://eco-reddit-automation.simoouahbi-483.workers.dev/oauth/callback` |

Complete Reddit's verification challenge yourself and review/accept its Developer Terms and Data API Terms before submitting. If the challenge says “Incorrect response,” retry it or use Reddit's supported account/browser flow; do not try to bypass it. Complete Reddit's separate API-use registration if requested. Reddit may require approval before API use.

After Reddit creates the app, find it under **Developer Applications** on the same preferences page:

| Reddit app value | Where to find it | Goes into |
|---|---|---|
| Client ID | The short value shown beneath the app name, commonly beside “personal use script” | Cloudflare secret `REDDIT_CLIENT_ID` |
| Client secret | The value labeled **secret** in the app details; use Reddit's reveal control if one is shown | Cloudflare secret `REDDIT_CLIENT_SECRET` |

The Reddit **client secret** is the “secret key from Reddit.” It is different from `REDDIT_ENCRYPTION_KEY`: the client secret comes from Reddit, while the encryption key is a random key already generated and stored privately in Cloudflare. Do not paste either value into chat, GitHub, a public webpage, or a committed file.

### If Reddit says “Max clients have been reached”

Do not keep submitting the create form. Reddit is enforcing an app/client limit on this account.

1. Return to the **Developer Applications** list and check the types of the two existing entries.
2. If one is a **web app** that you own and can repurpose, use that existing app. Edit its **redirect URI** to `https://eco-reddit-automation.simoouahbi-483.workers.dev/oauth/callback`, save it, and use that app's client ID and secret. If its credentials are already in Cloudflare, you do not need to add them again.
3. If neither entry is a suitable web app, delete only an app that you personally own and have confirmed is unused. Deleting an app can break any integration that uses its credentials. Then create the web app above.
4. If both existing apps are in use, or you do not recognize one, do not delete or modify them. Contact Reddit support about the app limit or ask whether an existing web app can be repurposed.

An existing **script** or **installed app** is not a substitute for the web app flow described here. Do not share screenshots that show client IDs or secrets; if you need help choosing, share only the app types and whether either is unused.

## 3. Add Worker secrets

Only the two Reddit app credentials remain to be added. In PowerShell, run these commands from `C:\ECO-SYS-master\simoouahbiGHALINOA.github.io`. Wrangler prompts privately for each value:

```powershell
npx --yes --package=wrangler@4.168.0 --package=@napi-rs/keyring@1.3.0 wrangler secret put REDDIT_CLIENT_ID --config wrangler.reddit.jsonc
npx --yes --package=wrangler@4.168.0 --package=@napi-rs/keyring@1.3.0 wrangler secret put REDDIT_CLIENT_SECRET --config wrangler.reddit.jsonc
```

Do **not** run `wrangler secret put REDDIT_ENCRYPTION_KEY` again. It is already configured; changing it later would make previously encrypted Reddit tokens unreadable. You can list configured secret names (not their values) with:

```powershell
npx --yes --package=wrangler@4.168.0 --package=@napi-rs/keyring@1.3.0 wrangler secret list --config wrangler.reddit.jsonc
```

Secret values are never displayed by that command. Adding a Worker secret publishes the updated secret configuration; no GitHub Pages variable change is needed.

## 4. Configure the Pages frontend

This has already been configured. To check it, open the GitHub repository's **Settings → Secrets and variables → Actions → Variables** and confirm:

- Name: `VITE_REDDIT_WORKER_URL`
- Value: `https://eco-reddit-automation.simoouahbi-483.workers.dev` (no trailing slash)

Do not add `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET`, or `REDDIT_ENCRYPTION_KEY` to GitHub. The Pages variable is already set, and the page is deployed at:

```text
https://simoouahbighalinoa.github.io/reddit-automation.html
```

After adding the two Reddit credentials to Cloudflare, open the page and choose **Connect Reddit**. Sign in as the configured Reddit owner account and approve the `identity` and `submit` permissions. Then set the subreddit, time, and prompt. Generate a preview first. Automatic posting starts only after you check the enable box and save.

The initial time is 09:00 in `Africa/Casablanca` (Beni Mellal). Choose only a subreddit where your account may post. The first automatic post is made at the next matching scheduled time, not immediately.

## Security and limits

- Never put Reddit credentials or the encryption key in Git, frontend variables, or chat.
- The Worker grants settings access only to the configured Reddit owner account. Its random management session is stored in this browser tab and expires after 30 days.
- Reddit API terms, access approval, subreddit rules, and rate limits apply. Cloudflare plan limits also apply; check current limits before relying on the free tier.
- The `0661619230.com` Vercel site is a separate frontend. Its origin is permitted by Worker CORS, but this repository's Pages workflow does not modify that site's UI. The Reddit page is hosted by GitHub Pages.
- The Worker generates text only. It does not create images or claim that a real 3D rendering exists.
- Cloudflare currently documents a 10,000-Neuron daily free allocation for Workers AI; usage above the free allocation requires a paid Workers plan. Check current Cloudflare pricing and model availability before enabling automation.
