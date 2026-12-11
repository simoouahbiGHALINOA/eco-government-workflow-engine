# Security

## Controls

- Validate request shape and bounds before domain processing.
- Use `ECO_API_KEY` for local service authentication when configured.
- Production identity and authorization must be issued by ECO Identity.
- Never log credentials, personal data, or full request bodies.
- Keep health and readiness responses non-sensitive.
- Use least-privilege filesystem and container permissions.

## Threat model

Untrusted clients can submit malformed, oversized, duplicated, or unauthorized
requests. The repository mitigates these by strict parsing, size limits,
idempotency checks, and optional bearer authentication. External persistence,
identity, and secret management are deployment concerns.
