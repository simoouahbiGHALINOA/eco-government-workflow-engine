# ECO Government Workflow Engine

A dependency-free Node.js engine for public-sector permit and service-request reviews. Define ordered approval steps, enforce dependencies, record decisions, and route exceptional cases for explicit resolution with an auditable history.

## Run locally

Requires Node.js 20 or later.

```powershell
npm ci
npm run lint
npm test
npm run build
npm start
```

By default the API listens on `127.0.0.1:4173`. Configure `PORT` and `ECO_DATA_DIR` through the environment.

## API

- `GET /health` — liveness and service identity.
- `GET /requests`, `POST /requests` — list or submit a `permit` or `service-request`.
- `GET /requests/:id` — retrieve workflow status, steps, exceptions, and audit history.
- `POST /requests/:id/decisions` — body includes `stepId`, `decision` (`approve`, `reject`, or `exception`), and `actor`. An exception decision also requires `reason`.
- `POST /requests/:id/exceptions/:exceptionId/resolve` — resolve an open exception with `resolution` (`approve` or `reject`), `actor`, and a required explanatory `note`.

Every step must name its approver and may list earlier or later steps as dependencies. A step cannot be decided until every dependency has been approved; cycles and unknown dependencies are rejected when the workflow is submitted.

## Example

```powershell
curl.exe -H "Content-Type: application/json" -d "{\"id\":\"permit-42\",\"type\":\"permit\",\"title\":\"Cafe renovation\",\"requester\":\"A. Resident\",\"steps\":[{\"id\":\"intake\",\"label\":\"Completeness review\",\"approver\":\"Clerk\"},{\"id\":\"safety\",\"label\":\"Fire-safety review\",\"approver\":\"Inspector\",\"dependsOn\":[\"intake\"]}]}" http://127.0.0.1:4173/requests
curl.exe -H "Content-Type: application/json" -d "{\"stepId\":\"intake\",\"decision\":\"approve\",\"actor\":\"Clerk\"}" http://127.0.0.1:4173/requests/permit-42/decisions
```

See [Architecture](docs/architecture.md) for workflow states and persistence boundaries.

## Scope

This is a small workflow demonstrator, not a legal determination or production case-management system. It stores only the requester and workflow data supplied by its operator; deployments should add authentication, retention controls, and privacy review before handling real cases.
