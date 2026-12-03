CREATE TABLE users (
    id uuid PRIMARY KEY,
    name varchar(100) NOT NULL,
    email varchar(254) NOT NULL UNIQUE,
    password_hash varchar(100) NOT NULL,
    created_at timestamptz NOT NULL
);
CREATE TABLE jobs (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type varchar(24) NOT NULL CHECK (type IN ('EMAIL','REPORT','DATA_PROCESSING')),
    status varchar(20) NOT NULL CHECK (status IN ('PENDING','RUNNING','COMPLETED','RETRY_WAIT','DEAD_LETTER','FAILED','CANCELLED')),
    priority varchar(12) NOT NULL CHECK (priority IN ('LOW','MEDIUM','HIGH','CRITICAL')),
    payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
    result jsonb,
    idempotency_key varchar(128),
    attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
    cycle_attempts integer NOT NULL DEFAULT 0 CHECK (cycle_attempts >= 0 AND cycle_attempts <= attempt_count),
    max_attempts integer NOT NULL CHECK (max_attempts BETWEEN 1 AND 10),
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    available_at timestamptz NOT NULL,
    started_at timestamptz,
    completed_at timestamptz,
    last_error varchar(1000),
    run_token uuid,
    lease_until timestamptz,
    CONSTRAINT uq_jobs_user_key UNIQUE (user_id, idempotency_key),
    CONSTRAINT ck_running_lease CHECK ((status = 'RUNNING' AND run_token IS NOT NULL AND lease_until IS NOT NULL)
      OR (status <> 'RUNNING' AND run_token IS NULL AND lease_until IS NULL))
);
CREATE TABLE job_attempts (
    id uuid PRIMARY KEY,
    job_id uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    number integer NOT NULL CHECK (number > 0),
    status varchar(16) NOT NULL CHECK (status IN ('RUNNING','SUCCEEDED','FAILED','ABANDONED')),
    started_at timestamptz NOT NULL,
    finished_at timestamptz,
    error varchar(1000),
    CONSTRAINT uq_attempt_number UNIQUE (job_id, number)
);
CREATE TABLE job_events (
    id uuid PRIMARY KEY,
    job_id uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    type varchar(22) NOT NULL CHECK (type IN ('SUBMITTED','CLAIMED','COMPLETED','RETRY_SCHEDULED','FAILED','DEAD_LETTERED','CANCELLED','MANUAL_RETRY','LEASE_EXPIRED')),
    message varchar(500) NOT NULL,
    created_at timestamptz NOT NULL
);
CREATE INDEX ix_jobs_owner_created ON jobs (user_id, created_at DESC, id DESC);
CREATE INDEX ix_jobs_owner_status_priority ON jobs (user_id, status, priority, created_at DESC);
CREATE INDEX ix_jobs_ready ON jobs (available_at, id) WHERE status IN ('PENDING', 'RETRY_WAIT');
CREATE INDEX ix_jobs_lease ON jobs (lease_until, id) WHERE status = 'RUNNING';
CREATE INDEX ix_events_job_created ON job_events (job_id, created_at DESC, id DESC);
