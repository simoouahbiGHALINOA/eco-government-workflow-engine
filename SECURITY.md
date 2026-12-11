# Security policy

## Scope and ownership

This public GitHub Pages site and its source repository are maintained by
[@simoouahbiGHALINOA](https://github.com/simoouahbiGHALINOA) as part of the
ECO-SYS ecosystem. The static frontend includes a protected-users sign-in flow
backed by a separate API, as well as an aggregate profile-link click counter.
The API enforces access; hiding a route or frontend source does not secure an
account.

The site is public: a hidden route, client-side check, or unlisted file is not
access control. Do not store private visitor data or credentials in the
frontend or repository. API credentials, if used for deployment, belong only
in the service environment.

## Account and access

Repository ownership and access are managed by the account linked above.
Grant repository, deployment, and connected-service access only to people
approved by the owner, with the least privilege needed. The API stores profile
records and hashes of random session tokens; it does not store GitHub OAuth
access tokens. Keep OAuth client secrets and database credentials in the API
host's secret environment, never in the frontend or repository.

## Browser storage and media

The site stores the theme preference in the `eco-theme` cookie and browser
storage. The authentication API uses host-only, HttpOnly cookies for OAuth
state and protected-user sessions. The music player stores visitor-added files
in IndexedDB and saved audio URLs and playback position in the visitor's
browser. The site does not upload those files, encrypt them, or synchronize
them between devices. A saved audio URL is contacted only when the visitor
chooses to play it. See the [cookie and browser storage policy](./COOKIE_POLICY.md).

Never publish cookie values, passwords, access tokens, private signed URLs, or
sensitive personal information in screenshots, issues, playlists, browser
storage, or public content. If an authentication cookie is exposed, sign out
and revoke the affected session. Only publish audio you own or are authorized
to use.

## Vulnerability reporting

Do not publish details of an unpatched vulnerability in a public issue or
discussion. Use this repository's GitHub private vulnerability reporting when
available. Otherwise, contact
[@simoouahbiGHALINOA](https://github.com/simoouahbiGHALINOA) privately.
Include the affected URL or file, impact, and minimal reproduction; remove
credentials and personal data.
