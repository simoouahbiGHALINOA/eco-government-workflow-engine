# API

## Contract

GET /requests; POST /requests; GET /requests/:id; POST /requests/:id/decisions; POST /requests/:id/exceptions/:exceptionId/resolve

## Common behavior

- JSON responses use `application/json; charset=utf-8`.
- Invalid input returns a stable error object with a message.
- Health checks are unauthenticated and contain no sensitive data.
- When `ECO_API_KEY` is configured, mutating and data routes require
  `Authorization: Bearer <key>`.
- Every response carries `x-request-id`; callers may supply one.

## Examples

Run the service and call the documented endpoint from the repository README.

```powershell
curl.exe -H "Authorization: Bearer $env:ECO_API_KEY" http://127.0.0.1:4173/health
```
