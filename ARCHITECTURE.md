# Architecture

## Runtime

- Language: TypeScript
- Domain responsibility: Permit and service-request approval workflows
- Build: `npm run build`
- Test: `npm test`

## Boundaries

- Domain logic validates invariants and state transitions.
- Application/interface code translates requests to domain operations.
- Infrastructure code owns persistence, clocks, and external integrations.
- Configuration is supplied through environment variables.
- Observability is kept separate from domain behavior.

## ECO integration

Use the shared event envelope in `../platform/contracts/`. Publish only
domain facts, use `eventId` for deduplication, and retry transient delivery
failures with bounded backoff. Consumers must not depend on this repository's
database schema.
