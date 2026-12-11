# ECO cookie and browser storage policy

**Effective date: December 2, 2026**

This notice describes the cookies and browser storage used by the ECO Pages
frontend and its separate authentication API. It lists cookie names and
purposes only; it never contains cookie values or credentials.

## GitHub Pages host scope

These URLs have the same host and origin; the second URL is a project-site path,
not a separate subdomain:

- <https://simoouahbighalinoa.github.io/>
- <https://simoouahbighalinoa.github.io/0661619230.github.io/>

The `eco-theme` preference cookie is host-only and uses `Path=/`, so the browser
can use that preference on both paths. It is not available to other users'
`*.github.io` sites. Local `localhost` and `127.0.0.1` cookies belong to
different hosts and are not copied to the deployed site.

## Cookies

| Name | Domain | Purpose | Lifetime and attributes |
| --- | --- | --- | --- |
| `eco-theme` | `simoouahbighalinoa.github.io` in production (host-only); the current dev host locally | Remembers the light/dark theme. It contains only a preference, not an authentication secret. | Up to 365 days; `Path=/`, `SameSite=Lax`, `Secure` on HTTPS. JavaScript-readable; no `Domain` attribute (host-only). |
| `eco_github_oauth_state` | Authentication API hostname (host-only) | Short-lived OAuth state check during GitHub sign-in. | 10 minutes; `Path=/auth/github/callback`, `HttpOnly`, `SameSite=Lax`, `Secure` on HTTPS. |
| `eco_protected_user_session` | Authentication API hostname (host-only) | Authenticates the protected-user API session after sign-in. | Up to 30 days; `Path=/`, `HttpOnly`; `SameSite=None; Secure` for HTTPS and `SameSite=Lax` for local HTTP development. |

The API cookies belong to the API's hostname, not `simoouahbighalinoa.github.io`.
GitHub Pages is static hosting and does not issue `HttpOnly` authentication
cookies. The API stores only a hash of the random session token and does not
store a GitHub access token. Browser privacy settings may block cross-site API
cookies.

The application also uses `eco:theme` in local storage, `eco:session:*` in
session storage, and IndexedDB for the visitor's private music library. Those
are browser storage entries, not cookies.

## Cookie scope and safety

Do not copy cookie values between hosts or put them in source code, environment
files committed to GitHub, screenshots, issues, or logs. Authentication secrets
belong on the API host only. The frontend source is public; login access is
enforced by the API, not by hiding source files or sharing cookies.

Cookies cannot be shared from `localhost` or `127.0.0.1` to GitHub Pages.
`github.io` is a public hosting domain; do not set `Domain=github.io` or try to
share cookies with every GitHub Pages user. For production authentication, use
an API host you control, allow only the exact frontend origin in CORS, and keep
the session cookie host-only. A custom frontend and API on domains you control
under the same site can improve browser compatibility; do not broaden cookie
scope unless it is required.

The app code described here does not define advertising or analytics cookies.
If optional tracking is added later, update this notice and implement any
consent required by the jurisdictions where the site is used before enabling
it.

This notice does not change the repository's MIT license. The MIT license
applies to the covered source code; it does not grant access to accounts,
credentials, or cookie data. This document is informational, not legal advice.
