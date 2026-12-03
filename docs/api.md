# TaskFlow REST API

Swagger UI: `/swagger-ui/index.html`. OpenAPI JSON: `/v3/api-docs`. Send JSON for POST request bodies. Authenticated requests use `Authorization: Bearer <accessToken>`. IDs are UUIDs; timestamps are ISO 8601 in UTC.

| Method | Path | Auth | Success |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | No | `201` session, with token and profile |
| POST | `/api/auth/login` | No | `200` session |
| GET | `/api/auth/me` | Yes | `200` profile |
| POST | `/api/jobs` | Yes | `201` job + `Location`; `200` on replay |
| GET | `/api/jobs` | Yes | `200` paginated jobs |
| GET | `/api/jobs/{id}` | Yes | `200` job, payload, current error/result, timestamps |
| POST | `/api/jobs/{id}/cancel` | Yes | `200` updated job |
| POST | `/api/jobs/{id}/retry` | Yes | `200` requeued job |
| GET | `/api/jobs/{id}/attempts` | Yes | `200` array of attempts in execution order |
| GET | `/api/jobs/{id}/events` | Yes | `200` array of job events in time order |
| GET | `/api/dashboard/stats` | Yes | `200` total, counts by status/priority, success rate and recent activity |
| GET | `/api/dashboard/recent-jobs` | Yes | `200` array of newest jobs (`limit=5` by default, 1–25) |
| GET | `/actuator/health` | No | `200` with status `UP`; `503` when unhealthy |

Register accepts `name`, `email`, `password`. Login accepts `email`, `password`. Passwords must be 8–72 characters at registration and cannot exceed 72 UTF‑8 bytes. Response: `{accessToken, tokenType, expiresAt, user: {id, name, email, createdAt}}`. Logout removes the token from `sessionStorage`; stateless tokens remain valid until expiration or signing-key rotation.

Example submission:

```json
{
  "type": "DATA_PROCESSING",
  "priority": "HIGH",
  "maxAttempts": 3,
  "idempotencyKey": "week-15-summary",
  "payload": {"values": [2, 3, 5], "failuresBeforeSuccess": 1}
}
```

- `type`: `EMAIL`, `REPORT`, or `DATA_PROCESSING`.
- `priority`: `LOW`, `MEDIUM` (default), `HIGH`, or `CRITICAL`.
- `payload`: JSON object, up to 32 KiB serialized, with no null characters.
- `maxAttempts`: 1–10; omitted values use the server default. Includes the initial attempt.
- Provide an optional `Idempotency-Key` HTTP header or body `idempotencyKey`. Both must match if supplied. The key is at most 128 printable, non-space ASCII characters. Reusing it returns the current representation of the original job and `Idempotency-Replayed: true`.
- Lists accept zero-based `page` (default 0), `size` (default 20, max 100), `status`, `priority`, and `q` (case-insensitive partial search by job type). Results order by newest first, with `{items, page, size, totalElements, totalPages}`.

Handlers run safe local simulations. `EMAIL` records a simulated delivery; it does not send a message. `REPORT` records a section count (provide an optional `sections` array). `DATA_PROCESSING` produces a count and sum for optional numeric `values`. Optional `durationMs` (0–2000), `scenario` (`success`, `retryable`, `permanent`), and `failuresBeforeSuccess` (0–10) let you exercise timing and failures. Unknown payload keys are preserved for inspection but do not trigger network or production operations.

A typical error has shape `{ "code": "VALIDATION_ERROR", "message": "Check the highlighted fields and try again.", "fieldErrors": {"maxAttempts": "must be less than or equal to 10"} }`. Common responses: `400` malformed or invalid request, `401` missing/invalid token or credentials, `404` missing or other-account job, `409` duplicate account or invalid transition, and `415` unsupported content type. Actuator returns Spring’s health response rather than the API error envelope.
