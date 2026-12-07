# Windows Single-Computer Deployment

> Canonical Phase 11 instructions are maintained in `../SETUP_WINDOWS.md`.

This topology runs PostgreSQL, the Spring Boot backend, the compiled frontend, and the reverse proxy on one Windows computer. Normal operation does not require internet access.

## Prerequisites

- Supported 64-bit Windows with current security updates.
- Java 17 runtime.
- PostgreSQL 17 and its command-line tools (`pg_dump.exe`, `pg_restore.exe`).
- Maven and Node.js only on the trusted build machine; they are not required for normal packaged runtime.
- A static reverse proxy such as Caddy or IIS configured by an administrator.

## Build and stage

1. Run backend tests and `mvn clean package`.
2. Copy `frontend/.env.production.example` to `frontend/.env.production`, then build the frontend. A blank `VITE_API_BASE_URL` uses the browser origin. The real `.env.production` file stays uncommitted.
3. Copy the executable JAR to `C:\BeautyCenterApp\backend\` and `frontend\dist\` to `C:\BeautyCenterApp\frontend\`.
4. Create `C:\BeautyCenterData\backups` and grant the dedicated backend service account modify access. Do not grant broad user access.
5. Create a PostgreSQL database and a least-privilege application user. Keep PostgreSQL bound to localhost.

Use `deployment/windows/backend-environment.example.ps1` interactively for an initial console run. For a Windows service, configure equivalent environment variables through the service manager or a protected machine-level mechanism; never store plaintext secrets beside the JAR.

## First start

1. Set `SERVER_ADDRESS=127.0.0.1`, the database variables, a random `JWT_SECRET`, timezone, CORS origin, and backup values.
2. Start the JAR with `java -jar beauty-center-backend-0.0.1-SNAPSHOT.jar`.
3. On an empty database, use the application one-time setup screen to create the first OWNER; no password is supplied through environment variables.
4. Confirm Flyway reaches V8, `/v3/api-docs` is restricted or disabled according to the deployment policy, and Settings shows the expected backup folder.

## Reverse proxy example

Serve the compiled frontend and proxy API requests so the browser uses one origin. A minimal Caddy concept is:

```text
:8088 {
    handle /api/* {
        reverse_proxy 127.0.0.1:8080
    }
    handle {
        root * C:\BeautyCenterApp\frontend
        try_files {path} /index.html
        file_server
    }
}
```

On a single computer, keep Windows Firewall closed to inbound port 8088 and open `http://localhost:8088`. Configure both backend and proxy as delayed automatic Windows services under dedicated non-administrator accounts. Configure service recovery and log rotation.

## Operational checks

- Login/current-user loading, Arabic RTL, one draft and completed invoice, and print preview.
- Dashboard totals match a known day; expected cash is not presented as profit.
- Close a test date, confirm writes are rejected, reprint the stored snapshot, and reopen only with an OWNER.
- Create and verify a manual backup using `docs/BACKUP_RESTORE.md`.
- Confirm `.env`, logs, receipts, dumps, and real data are outside the application/source folders.
