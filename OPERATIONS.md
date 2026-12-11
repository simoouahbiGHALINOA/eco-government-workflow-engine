# Operations

## Checks

- `/health`: liveness and service identity.
- `/ready`: local readiness.
- `/metrics`: request counters and duration metrics.
- Logs are JSON and include timestamp, level, service, request ID, path, and status.

## Runbook

1. Check the latest deployment and repository revision.
2. Confirm health, readiness, and metrics.
3. Inspect structured logs by request ID.
4. Re-run the focused test command.
5. Roll back to the previous immutable image if the failure persists.

## Recovery

Persisted state is stored under `ECO_DATA_DIR`. Back up that directory before
schema or data migration. Recreate a failed instance from the last verified
backup and replay the ECO event outbox when one is configured.
