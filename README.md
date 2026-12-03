# TaskFlow

**Reliable Background Job Processing System**

TaskFlow accepts background jobs over HTTP, durably queues them in PostgreSQL, and executes them with concurrent Spring workers. The React dashboard shows live, account-scoped job state, execution history, errors, and queue statistics. The included handlers simulate work; they never send email or call a production service. A new account starts with an empty queue.

## Start on Windows with Docker Desktop

1. Install [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/) with the WSL 2 engine. Open Docker Desktop and wait for the Linux engine to be ready.
2. Extract `TaskFlow-Full-Stack.zip`, then open PowerShell in the extracted `TaskFlow` directory (where `docker-compose.yml` lives).
3. Create a local `.env` with fresh credentials and start the services:

   ```powershell
   function New-TaskFlowSecret([int]$length) {
     $bytes = New-Object byte[] $length
     $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
     try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
     ([BitConverter]::ToString($bytes)).Replace('-', '').ToLowerInvariant()
   }
   $dbSecret = New-TaskFlowSecret 24
   $jwtSecret = New-TaskFlowSecret 32
   (Get-Content .env.example -Raw).Replace("POSTGRES_PASSWORD=", "POSTGRES_PASSWORD=$dbSecret").Replace("JWT_SECRET=", "JWT_SECRET=$jwtSecret") | Set-Content .env -Encoding ascii
   docker compose up --build
   ```

4. Open **http://localhost:3000**, click **Create an account**, and create a job using a JSON object. The **Use example** button fills in a safe payload for the selected handler. Swagger UI is at **http://localhost:3000/swagger-ui/index.html**.
5. Stop foreground Compose with `Ctrl+C` or use `docker compose down`. The database volume persists. `docker compose down -v` deletes the local database; only use it deliberately.

On macOS/Linux, create the same `.env` first:

```sh
cp .env.example .env
sed '/^POSTGRES_PASSWORD=/d; /^JWT_SECRET=/d' .env.example > .env
printf '\nPOSTGRES_PASSWORD=%s\nJWT_SECRET=%s\n' "$(openssl rand -hex 24)" "$(openssl rand -hex 32)" >> .env
docker compose up --build
```

The default binding is loopback only. PostgreSQL and the backend stay on the Compose network. To launch detached, use `docker compose up --build -d --wait`.

## Capabilities

- Account registration and sign-in with BCrypt. The API validates signed, expiring JWT bearer tokens and scopes job access to the token subject.
- Asynchronous submission, idempotency, pagination and filters, cancel and manual retry, per-attempt errors, and a persistent event timeline.
- Configurable concurrent workers, priority aging, retries with capped exponential backoff, and a dead-letter queue. Expired `RUNNING` leases are recovered automatically.
- Overview charts, recent jobs and activity, responsive layout, light/dark/system modes, and a real health indicator.
- Flyway migrations, Spring Boot Actuator, OpenAPI, Docker Compose, and GitHub Actions.

## Architecture

```mermaid
flowchart LR
    U[Browser or API client] --> N[Nginx / same-origin gateway]
    N --> R[React dashboard assets]
    N --> A[Spring Boot REST API]
    A --> S[JWT security and account-scoped services]
    S --> D[(PostgreSQL)]
    Q[Worker scheduler] --> P[Bounded worker pool]
    P -->|Short claim and outcome transactions| D
    P -->|No database transaction| H[Simulated handlers]
    Q -->|Recover expired leases| D
```

Spring Boot 3.5 on Java 21 provides Web, Security, Validation, JPA/Hibernate, Actuator, and persistence using PostgreSQL and Flyway. The TypeScript frontend runs on React, Vite, Tailwind CSS, React Router, Axios, Recharts, and Lucide. Tests use JUnit 5, Mockito, MockMvc, PostgreSQL/Testcontainers, Vitest, and Testing Library. Nginx serves the frontend and proxies APIs. See [design and operations](docs/architecture.md) and the [HTTP reference](docs/api.md).

### Database

| Table | Purpose |
| --- | --- |
| `users` | UUID account and unique normalized email, BCrypt hash, creation time |
| `jobs` | Owner, type, priority, lifecycle, retry budget, lease and fencing token, `jsonb` payload/result |
| `job_attempts` | Each claim and its outcome; unique attempt number within a job |
| `job_events` | Append-only lifecycle events for the dashboard audit trail |

A unique index enforces `(user_id, idempotency_key)`. Foreign keys link history to jobs and jobs to users. Partial indexes cover readiness and expired leases; owner, status, and priority indexes support listing and dashboard reads. Flyway runs automatically; Hibernate validates the resulting schema without mutating it.

### Repository layout

```text
TaskFlow/
  backend/                 Spring Boot Maven module, Flyway SQL and Java tests
  frontend/                Vite/React module, assets, tests and Nginx config
  docs/                    Architecture, REST reference and screenshot placeholders
  .github/workflows/       Backend, frontend and Compose validation
  .env.example             Configuration template with blank secrets
  docker-compose.yml       PostgreSQL, Spring and Nginx deployment
  README.md
```

## Environment

| Variable | Default | Purpose |
| --- | --- | --- |
| `POSTGRES_DB`, `POSTGRES_USER` | `taskflow` | Compose database and role |
| `POSTGRES_PASSWORD` | Required | Database password in Compose |
| `DB_URL`, `DB_USER`, `DB_PASSWORD` | `jdbc:postgresql://localhost:5432/taskflow`, `taskflow`, required | Spring datasource in local development; Compose sets these automatically |
| `APP_PORT` | `3000` | Local HTTP port for Compose |
| `SERVER_PORT` | `8080` | Spring HTTP port outside Compose |
| `DB_POOL_SIZE` | `12` | Maximum JDBC connections per Spring instance |
| `JWT_SECRET` | Required | High-entropy HMAC secret, at least 32 UTF-8 bytes; generate it, never commit it |
| `JWT_TTL` | `PT2H` | Access-token duration; between 30 seconds and one day |
| `WORKER_ENABLED`, `WORKER_THREADS` | `true`, `4` | Whether the instance runs workers; pool capacity |
| `WORKER_POLL_MS`, `WORKER_REAP_MS` | `300`, `2000` | Claim and lease recovery intervals |
| `WORKER_AGING_SECONDS`, `WORKER_LEASE` | `30`, `PT60S` | Eligibility aging interval and lease duration |
| `WORKER_DEFAULT_ATTEMPTS` | `3` | API default if caller omits a budget; range 1–10 |
| `WORKER_BASE_BACKOFF`, `WORKER_MAX_BACKOFF` | `PT5S`, `PT5M` | ISO-8601 retry delay bounds |
| `TASKFLOW_API_TARGET` | `http://localhost:8080` | Vite development/preview server proxy target only |
| `TEST_DATABASE_URL`, `TEST_DATABASE_USER`, `TEST_DATABASE_PASSWORD` | Optional | Dedicated PostgreSQL DB for tests instead of a disposable Testcontainers server |

## Local development and tests

Required: JDK 21, Maven 3.9+, Node.js 22.12+, npm, and PostgreSQL. Create a `taskflow` database owned by a dedicated login with a generated password. Spring creates the tables on startup. Compose’s database port is intentionally not published; for non-Compose development use a locally installed PostgreSQL server or a separate database container with a loopback port mapping.

PowerShell, from `TaskFlow` (using the same helper and database password as above):

```powershell
$env:DB_URL = 'jdbc:postgresql://localhost:5432/taskflow'
$env:DB_USER = 'taskflow'
$env:DB_PASSWORD = $dbSecret
$env:JWT_SECRET = New-TaskFlowSecret 32
Set-Location backend
mvn spring-boot:run
```

In another terminal, from `TaskFlow`:

```powershell
Set-Location frontend
npm ci
npm run dev
```

Browse to `http://localhost:5173`. The Vite proxy routes API, Swagger, and health requests to Spring. To use a non-default backend port, set `TASKFLOW_API_TARGET` before starting Vite.

To test and compile:

```powershell
mvn -f backend/pom.xml verify
npm --prefix frontend ci
npm --prefix frontend test
npm --prefix frontend run typecheck
npm --prefix frontend run build
```

Backend integration tests use a disposable PostgreSQL container by default. Without Docker, point `TEST_DATABASE_URL`, `TEST_DATABASE_USER`, and `TEST_DATABASE_PASSWORD` to a separate empty test database. Tests truncate test tables; **never point them at a live or shared database**. To publish the CI workflow, initialize or clone your repository at the extracted `TaskFlow` directory so `.github/workflows/ci.yml` is at repository root.

## API example (PowerShell)

Generate a password for a new local account and put the returned token in a variable. Do not commit the token or expose it in logs.

```powershell
$base = 'http://localhost:3000'
$email = 'operator-' + ([guid]::NewGuid().ToString('N').Substring(0, 8)) + '@example.test'
$password = New-TaskFlowSecret 18
$account = @{ name = 'Queue Operator'; email = $email; password = $password } | ConvertTo-Json
$session = Invoke-RestMethod -Method Post -Uri "$base/api/auth/register" -ContentType 'application/json' -Body $account
$headers = @{ Authorization = "Bearer $($session.accessToken)"; 'Idempotency-Key' = [guid]::NewGuid().ToString() }
$body = @{ type = 'REPORT'; priority = 'HIGH'; maxAttempts = 3; payload = @{ title = 'Queue summary'; failuresBeforeSuccess = 1 } } | ConvertTo-Json -Depth 6
$job = Invoke-RestMethod -Method Post -Uri "$base/api/jobs" -Headers $headers -ContentType 'application/json' -Body $body
Invoke-RestMethod -Uri "$base/api/jobs/$($job.id)" -Headers $headers
Invoke-RestMethod -Uri "$base/api/jobs/$($job.id)/attempts" -Headers $headers
```

The first attempt fails intentionally, then the next succeeds after the configured delay. Use `scenario: "retryable"` to test exhaustion, or `scenario: "permanent"` for a terminal validation failure. Replace the type with `DATA_PROCESSING` and supply `values` to exercise a working calculation.

## Screenshots

See [screenshot placeholders and capture instructions](docs/screenshots/README.md).

## Troubleshooting

- **Compose asks for secrets:** Ensure `.env` is beside `docker-compose.yml`, is not named `.env.txt`, and contains non-empty generated secrets. Do not regenerate the PostgreSQL password after a volume has already been initialized without rotating the actual database role password.
- **First startup takes time:** `docker compose ps` shows health states; use `docker compose logs db backend frontend` to diagnose. `/actuator/health` should return `{"status":"UP"}`.
- **Port 3000 is occupied:** Change `APP_PORT` in `.env` and use the new port in the browser and examples.
- **Job stays in the queue:** Ensure at least one Spring instance has `WORKER_ENABLED=true`. Inspect `availableAt` and the event timeline; backoff jobs are not claimable until their scheduled time.
- **401 or lost session:** Sign in again. Tokens expire, and changing `JWT_SECRET` rejects all previous tokens. Logout removes the browser’s tab-scoped token. It is not server-side revocation.
- **Swagger or API proxy is unreachable in development:** Check the Spring port and set Vite’s `TASKFLOW_API_TARGET` if it differs from 8080.
- **Tests cannot find Docker:** Start Docker Desktop (Linux engine) or supply credentials for an isolated test PostgreSQL database.

Before internet deployment, configure HTTPS, restrict Actuator/Swagger exposure as needed, put rate limits at the gateway (especially on auth routes), use managed secrets, and arrange database backups and monitoring. The included HTTP defaults target a local workstation.
