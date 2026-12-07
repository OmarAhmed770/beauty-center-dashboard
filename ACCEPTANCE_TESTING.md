# Isolated Acceptance Testing

This runbook creates a disposable local environment for authenticated browser acceptance. It is intentionally separate from development and production: it uses a different PostgreSQL database, a different JWT secret, a different backend port, and three clearly labelled test accounts.

Never point `ACCEPTANCE_DB_URL` at a development or production database. The acceptance user seeder has two guards—Spring profile `acceptance` and `ACCEPTANCE_SEED_ENABLED=true`—and additionally refuses to write unless the connected PostgreSQL database name contains `acceptance`.

## 1. Create the private configuration

```powershell
Set-Location C:\path\to\BeautyCenterManagementSystem
Copy-Item .env.acceptance.example .env.acceptance.local
```

Edit only `.env.acceptance.local`. It is ignored by Git. Replace every password and JWT placeholder privately; do not copy any existing development or production credentials.

At minimum, set these variables:

| Variable | Purpose |
|---|---|
| `ACCEPTANCE_DB_URL` | JDBC URL for the isolated database, normally `beauty_center_acceptance` |
| `ACCEPTANCE_DB_USERNAME` / `ACCEPTANCE_DB_PASSWORD` | Dedicated role for that database only |
| `ACCEPTANCE_JWT_SECRET` | New random secret of at least 32 UTF-8 bytes |
| `ACCEPTANCE_SEED_ENABLED` | Must be `true` to create the acceptance accounts |
| `ACCEPTANCE_OWNER_USERNAME` / `ACCEPTANCE_OWNER_PASSWORD` | Non-production OWNER account |
| `ACCEPTANCE_MANAGER_USERNAME` / `ACCEPTANCE_MANAGER_PASSWORD` | Non-production MANAGER account |
| `ACCEPTANCE_RECEPTIONIST_USERNAME` / `ACCEPTANCE_RECEPTIONIST_PASSWORD` | Non-production RECEPTIONIST account |
| `ACCEPTANCE_SERVER_PORT` | Backend port; `8081` avoids the ordinary local backend |
| `ACCEPTANCE_VITE_API_BASE_URL` | Frontend API target, normally `http://127.0.0.1:8081` |

Use lowercase usernames of 3–100 letters, numbers, dots, underscores, or hyphens. Each acceptance password must be 12–72 UTF-8 bytes. The source code has no default credentials and never logs password values.

## 2. Create `beauty_center_acceptance` in pgAdmin

1. Open pgAdmin and connect as a PostgreSQL administrator.
2. Connect the Query Tool to the administrative `postgres` database.
3. Create a dedicated role and an empty database. Replace all placeholders privately:

   ```sql
   CREATE ROLE <acceptance_application_role> LOGIN PASSWORD '<private_acceptance_password>';
   CREATE DATABASE beauty_center_acceptance OWNER <acceptance_application_role> ENCODING 'UTF8';
   ```

4. Connect the Query Tool to `beauty_center_acceptance` and grant the schema rights required by Flyway:

   ```sql
   GRANT ALL PRIVILEGES ON DATABASE beauty_center_acceptance TO <acceptance_application_role>;
   ALTER SCHEMA public OWNER TO <acceptance_application_role>;
   GRANT USAGE, CREATE ON SCHEMA public TO <acceptance_application_role>;
   ```

5. Set `ACCEPTANCE_DB_URL`, `ACCEPTANCE_DB_USERNAME`, and `ACCEPTANCE_DB_PASSWORD` in the private file to this database and role. Do not reuse the ordinary application database or role.

For a Docker-only acceptance database instead, keep the `POSTGRES_*` variables in the private file aligned with the `ACCEPTANCE_DB_*` values. Use port `5434` (or another unused port) and the dedicated Compose project described below.

## 3. Start the isolated services

The helper reads only `.env.acceptance.local` into its own PowerShell process, validates variable names without displaying values, and never resets or deletes a database.

For PostgreSQL already started locally or on a disposable hosted server:

```powershell
.\run-acceptance.ps1
```

For a Docker acceptance database with an isolated named volume:

```powershell
.\run-acceptance.ps1 -UseDockerPostgres
```

The Docker command uses `--project-name beauty-center-acceptance`, so its `postgres_data` volume is separate from the ordinary Compose project. The helper starts Spring Boot with `acceptance` on `http://127.0.0.1:8081` and Vite on `http://127.0.0.1:5173`; it deliberately uses `npm.cmd`, avoiding the broken PowerShell `npm.ps1` launcher.

Flyway runs the existing migrations normally on the empty isolated database. No special migration or account data migration is used. After startup, confirm in pgAdmin:

```sql
SELECT installed_rank, version, description, success
FROM flyway_schema_history
ORDER BY installed_rank;
```

Every row must report `success = true`.

When—and only when—`ACCEPTANCE_SEED_ENABLED=true`, the acceptance seeder creates or updates exactly these three accounts: one OWNER, one ADMIN, and one RECEPTIONIST. Their display names begin with `Acceptance Test -`; no password is printed. This isolated testing mechanism is separate from the normal one-time OWNER setup workflow.

## 4. Run the browser acceptance

1. Open `http://127.0.0.1:5173`.
2. Log in separately using the three private acceptance accounts.
3. Perform the Phase 4 acceptance checks at 360, 390, 430, 768, and 1280 pixels.
4. Create only disposable orders and expenses in this database. Existing Flyway defaults provide active payment methods and expense categories; no fake rows are inserted through migrations.

## PostgreSQL regression verification

With the isolated acceptance backend already running, run:

```powershell
.\verify-acceptance-postgresql.ps1
```

The script refuses a database URL that does not contain `acceptance` and a backend address that is not loopback. It uses the private acceptance OWNER account without displaying credentials, adds clearly labelled acceptance-only manual and catalog invoices plus one expense, and verifies PostgreSQL list filters, pagination/default ordering, empty optional filters, dashboard/report agreement, and the expense list after creation. It never deletes existing acceptance records or contacts a production database.

## 5. Stop and remove the environment

Stop the two application processes with the process IDs printed by `run-acceptance.ps1`:

```powershell
Stop-Process -Id <backend_process_id>, <frontend_process_id>
```

For the Docker acceptance database only, after the applications are stopped and after confirming the project name, remove its isolated volume:

```powershell
.\run-acceptance.ps1 -RemoveDockerPostgres
```

The helper applies the exact `beauty-center-acceptance` Compose project name and safely passes literal password characters to Docker. It does not affect the ordinary Docker project or any locally installed PostgreSQL database.

For locally installed PostgreSQL, first stop the backend, make any desired backup, then delete only `beauty_center_acceptance` through pgAdmin or with a reviewed `DROP DATABASE beauty_center_acceptance` command. Never use these cleanup commands for a development or production database.

## 6. Why acceptance must remain isolated

Acceptance checks intentionally create users, orders, expenses, JWT sessions, Flyway history, and test financial records. Connecting this profile to production would contaminate business data and could create known test accounts. Use a dedicated database name containing `acceptance`, a dedicated role, a separate JWT secret, and non-production credentials every time.
