# Windows Setup

This runbook covers a trusted build machine and a single Windows application host. Normal packaged operation needs Java, PostgreSQL, the backend JAR, compiled frontend, and a reverse proxy; Maven and Node.js are build-time tools only.

## 1. Prerequisites

- Supported 64-bit Windows with current security updates.
- JDK 17 for the release runtime. Newer JDKs may build with `--release 17`, but validate production on JDK 17 before a client pilot.
- PostgreSQL 17 or 18, including `psql`, `pg_dump`, and `pg_restore` of the same or newer major version than the server.
- Maven 3.9+, Node.js 20.19+, and npm on the trusted build machine.
- Caddy, IIS, or another maintained reverse proxy.
- A dedicated non-administrator Windows service account for the backend and proxy.

Docker Compose is optional for development. It is not required for the Windows production topology.
For PostgreSQL role/database creation, pgAdmin connection, and safe environment switching, see [PGADMIN_SETUP.md](PGADMIN_SETUP.md).

## 2. Configure PostgreSQL

Create a database and a dedicated application role. Do not use the PostgreSQL superuser at runtime. Grant the role ownership/DDL rights required for Flyway on this one application database and no rights on unrelated databases.

For Docker-based development only:

```powershell
Copy-Item .env.example .env
# Fill POSTGRES_DB, POSTGRES_USER, and POSTGRES_PASSWORD privately.
docker compose up -d postgres
```

The populated `.env` is ignored. Do not place it in screenshots, support tickets, or source control.

## 3. Build and verify

```powershell
Set-Location C:\path\to\BeautyCenterManagementSystem\backend
mvn clean package

Set-Location ..\frontend
npm ci
npm run typecheck
npm run test
npm run build
```

Expected artifacts:

- `backend\target\beauty-center-backend-0.0.1-SNAPSHOT.jar`
- `frontend\dist\`

Do not deploy if tests, TypeScript, or either build fails.

## 4. Stage files

Suggested locations:

- Application: `C:\BeautyCenterApp\backend` and `C:\BeautyCenterApp\frontend`
- Operational data: `C:\BeautyCenterData\backups`, `C:\BeautyCenterData\logs`, and any approved receipt folder

Copy only the executable JAR and compiled `dist` contents. Grant the backend service account read access to its JAR and modify access only to operational folders it needs. Do not run the service as Administrator.

## 5. Runtime environment

Use `backend\.env.example` as a checklist, not as a secret store. Configure environment variables in the Windows service manager or another protected machine-level mechanism. `deployment\windows\backend-environment.example.ps1` demonstrates an interactive first run and generates a random JWT secret without storing it.

Required values:

| Variable | Production guidance |
|---|---|
| `DB_URL` | `jdbc:postgresql://127.0.0.1:5432/beauty_center` |
| `DB_USERNAME` / `DB_PASSWORD` | Dedicated application role; keep private |
| `JWT_SECRET` | Random 48+ bytes, process-only/protected storage |
| `SERVER_ADDRESS` | `127.0.0.1`; expose only the reverse proxy |
| `APP_TIMEZONE` | `Africa/Cairo` unless the business formally changes it |
| `CORS_ALLOWED_ORIGINS` | Exact trusted origin; never `*` for authenticated use |
| Springdoc flags | Both `false` in production |
| Backup variables | Configure only after the backup folder and tools are tested |

The frontend production build should use blank `VITE_API_BASE_URL`, causing same-origin `/api` calls through the proxy. Keep `frontend\.env.production` uncommitted.

## 6. First OWNER

1. Confirm the database is new and inaccessible to other users.
2. Start the backend and open the frontend application.
3. The application automatically opens the one-time setup screen. Create the first OWNER there with a strong password.
4. After it succeeds, the setup endpoint rejects additional initial-owner creation and the normal login screen is used.
5. The OWNER can create `ADMIN` and `RECEPTIONIST` accounts from **المستخدمون والصلاحيات**. An ADMIN cannot manage users or ownership.

No initial password is supplied through environment variables or saved by the launcher.

## 7. Services and reverse proxy

Install PostgreSQL, backend, and reverse proxy as delayed automatic services. Configure service recovery, bounded logs, and dependency ordering. Serve `frontend\dist` and proxy `/api/*` to `127.0.0.1:8080`. Use the hardened HTTPS example in [LOCAL_NETWORK_DEPLOYMENT.md](LOCAL_NETWORK_DEPLOYMENT.md) for LAN use.

## 8. Acceptance checks

- Flyway reports schema V8 and Hibernate validation succeeds.
- Production OpenAPI URLs return 404.
- OWNER, ADMIN, and RECEPTIONIST access matches the role matrix.
- A completed split-payment invoice retains price/cost/name snapshots after catalog changes.
- A closed date rejects invoice, expense, employee-transaction, and cash-adjustment writes.
- The stored closing report remains unchanged after later master-data edits.
- Manual backup succeeds, `pg_restore --list` succeeds, and a disposable restore passes login/report checks.
- Arabic RTL and both configured printer layouts are accepted on the target devices.

Use [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md) before moving beyond internal testing.
