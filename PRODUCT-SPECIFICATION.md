# eco-government-workflow-engine

## Product

- Domain: Government
- Responsibility: Permit and service-request approval workflows
- Primary users: domain operators, integration services, and ECO platform consumers.

## Core use cases

- Validate and apply domain commands with explicit errors.
- Preserve domain state and audit history.
- Expose a bounded, versioned API or library contract.
- Publish integration events using the shared ECO envelope.

## Functional requirements

- Enforce required fields, allowed states, and domain invariants.
- Reject duplicate identifiers and invalid references.
- Return deterministic diagnostics and stable error codes.
- Preserve working state across a restart where persistence is configured.

## Non-functional requirements

- Bounded request sizes and retained records.
- Structured logs, request IDs, readiness, and metrics.
- Reproducible build, test, container, and deployment workflow.
- No secrets in source, logs, or event payloads.

## Data ownership

This repository owns its domain records and persistence. It does not read or
write another repository's database. Cross-repository data moves through
versioned APIs or events.
