# Queue design and operations

```mermaid
stateDiagram-v2
    [*] --> PENDING: accepted
    PENDING --> RUNNING: claim
    RETRY_WAIT --> RUNNING: due and claimed
    RUNNING --> COMPLETED: handler succeeded
    RUNNING --> RETRY_WAIT: retryable failure with budget
    RUNNING --> DEAD_LETTER: retryable failure with exhausted budget
    RUNNING --> FAILED: permanent failure
    PENDING --> CANCELLED: owner cancelled
    RETRY_WAIT --> CANCELLED: owner cancelled
    FAILED --> PENDING: manual retry
    DEAD_LETTER --> PENDING: manual retry
```

## Claiming, recovery and ordering

1. A scheduler dispatches at most one task per idle slot in the fixed-size pool. Each worker starts a short transaction and selects one ready row with `FOR UPDATE SKIP LOCKED`. The row enters `RUNNING`, gets a lease and token, and an attempt and event are inserted before commit.
2. Work runs outside the transaction. Workers can operate across multiple processes backed by the same database. Priority rank is LOW=0, MEDIUM=1, HIGH=2, CRITICAL=3; the effective score adds one per aging interval since `available_at`. Ties favor older eligibility, then UUID. Ready work can overtake newly arriving high-priority jobs; no future retry accrues age before it is eligible.
3. A second short transaction checks the token and lease under a row lock, commits the result and closes the attempt, and appends a new event. Invalid or expired results are ignored. The worker never performs a handler under a row lock.
4. A reaper locks batches of expired leases with `SKIP LOCKED`, records an `ABANDONED` attempt, and follows the same retry budget policy. A shutdown stops new claims, lets jobs finish within the grace period, and relies on lease recovery if interrupted or killed.

The queue prevents concurrent valid claims for a single job. It does not promise exactly-once external effects: a process could stop after performing work but before persisting the result. Keep real handlers idempotent or use downstream fencing/deduplication. The demo handlers have bounded duration, so the default 60-second lease does not require renewal. Longer custom handlers would need lease heartbeats or a verified longer lease and idempotent external effects.

## Retry semantics

`maxAttempts` includes the first run. Retryable failures below the limit schedule `availableAt = now + min(maxBackoff, baseBackoff × 2^(cycleAttempts−1))`. Permanent failures skip retries and become `FAILED`; exhausted retryable jobs become `DEAD_LETTER`. Manual retry is allowed from either state. It reuses the same job, resets the cycle budget, clears terminal timing and the current error, and preserves all historical attempts and events. Attempt ordinals increase for the entire lifetime of the job. `CANCELLED` is terminal and can only be applied before a claim or while waiting to retry. If cancellation races with a claim, one row lock wins and the other transition sees the new state.

The dashboard counts each job once at its current status. Success rate is `COMPLETED / (COMPLETED + FAILED + DEAD_LETTER)`, rounded to one decimal place; no finished outcomes yields zero. Cancelled jobs and active work are excluded from this ratio.

## Persistence and isolation

```mermaid
erDiagram
  USERS ||--o{ JOBS : owns
  JOBS ||--o{ JOB_ATTEMPTS : records
  JOBS ||--o{ JOB_EVENTS : emits
```

Flyway is the source of truth for schema and indexes. Ownership is part of the read or write predicate; missing and other users’ resources both return `404`. An idempotency key is scoped to one account. `ON CONFLICT DO NOTHING` with a uniqueness constraint handles concurrent submissions without a check-then-insert race. The first successful insert owns the key even if replay parameters differ. The only durable state is PostgreSQL; job queue progress survives Spring and Nginx restarts.

## Operating guidance

- Inspect Spring `/actuator/health`, container health, queue wait time, FAILED and DEAD_LETTER totals, and lease-expiration rate. Keep JDBC pool capacity above the typical number of concurrent transactions.
- For multiple Spring instances, configure the same database, JWT settings, backoff policy, and lease behavior. Set `WORKER_ENABLED=false` for API-only replicas if desired.
- Keep user-supplied payloads free of secrets. Plan access controls, retention, PostgreSQL backups, and migration procedures before a production deployment. History is not auto-pruned.
- Rotating the HMAC key invalidates all JWTs. The application does not issue refresh tokens or keep a revocation list. Place the application behind TLS and use your edge’s abuse controls for exposed endpoints.
