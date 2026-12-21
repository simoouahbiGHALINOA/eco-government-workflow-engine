# Prisma database

This repository owns an isolated logical database named `eco_government_workflow_engine` per environment. Keep its credentials and records separate from other ECO-SYS projects. Its project-specific Prisma model is `EcosysGovernmentWorkflowEngineWorkflowRun` and includes `ecosystemProjectId` as the stable link to the ECO-SYS project registry.

## Schemas and connection

- MongoDB: `api/prisma/mongodb/schema.prisma`
- PostgreSQL: `api/prisma/postgresql/schema.prisma`

Generate the existing provider clients from `api/` with `npm run prisma:generate`. Set `DATABASE_URL` only in the deployment platform's secret manager; the selected provider URL must identify this repository's dedicated database. Use separate development, test, and production databases. No connection string is committed and this change does not provision a live database.

## ECO-SYS integration and security

Store only this service's domain records. Reference ecosystem entities through stable IDs and integrate through APIs/events; do not perform cross-repository database joins or duplicate central user/credential records. Restrict each database credential to this repository's database and rotate it through the secret manager. Review backups and migration plans before applying schema changes to production.

This addition does not change the license already declared by this repository.
