# Government Workflow Engine Architecture

## Purpose

This service models two common government processes: permit applications and resident service requests. Each request carries an ordered dependency graph of approval steps, a list of exception records, and an append-only event history.

## Workflow model

Submission validates the request type, required fields, unique step identifiers, known dependency identifiers, and acyclicity. Steps begin as `pending`. An approval or rejection is recorded only after all declared dependencies have been approved. Decisions include the actor, timestamp, and optional note.

An approver may raise an exception with a reason instead of deciding the step. The request moves to `exception` while any exception is open. An authorized resolver explicitly chooses `approve` or `reject` and provides a note; the exception is closed, the corresponding step receives that decision, and history records both actions. A request is `approved` when all steps are approved, `rejected` when a step is rejected, `exception` while an exception remains open, and otherwise `pending`.

## API

| Route | Behavior |
| --- | --- |
| `GET /health` | Liveness response |
| `GET /requests`, `POST /requests` | List or submit permit/service-request workflows |
| `GET /requests/:id` | Read request, computed status, steps, exceptions, and history |
| `POST /requests/:id/decisions` | Approve/reject an eligible step or raise an exception |
| `POST /requests/:id/exceptions/:exceptionId/resolve` | Resolve an open exception to an approval or rejection |

Domain validation failures return JSON `400`; unknown request IDs return `404` on reads; unknown routes return `404`. The JSON store serializes writes in-process and uses atomic file replacement for each committed state snapshot.

## Persistence and security boundaries

`ECO_DATA_DIR` selects the local data directory. This single-process file-backed design is appropriate for development and demonstrations, not concurrent multi-instance production operation. It does not provide authentication, authorization, retention enforcement, or legal audit certification. Add those controls and a transactional database before processing real resident records.
