# PostgreSQL and pgAdmin Setup

This guide supports one Spring Boot configuration for three PostgreSQL locations: a local Windows installation, the optional Docker Compose service, or a future hosted PostgreSQL server. The backend always uses `DB_URL`, `DB_USERNAME`, and `DB_PASSWORD`; there is no environment-specific code path.

pgAdmin is a PostgreSQL administration client. It helps create roles, databases, inspect tables, and run backup tools. It is not a second database engine and does not replace PostgreSQL.

## 1. Before changing a database environment

1. Confirm which PostgreSQL server currently contains the application data.
2. Take and verify a custom-format backup before changing `DB_URL` or moving data. Follow [BACKUP_AND_RESTORE.md](BACKUP_AND_RESTORE.md).
3. Do not edit an applied Flyway migration, delete a Docker volume, or restore over the only production database.
4. Stop the backend during the cutover so it cannot write to the old and new databases at the same time.

Example backup command; PostgreSQL prompts for the database password rather than placing it in the command:

```powershell
$pgDump = 'C:\Program Files\PostgreSQL\17\bin\pg_dump.exe'
& $pgDump --host 127.0.0.1 --port 5432 --username '<application_role>' --password `
  --format=custom --no-owner --no-privileges --file 'C:\BeautyCenterData\backups\before-cutover.dump' '<database_name>'
```

Check the exit code and verify the dump with `pg_restore --list`. Use a separate, disposable database for restore testing.

## 2. Install PostgreSQL and pgAdmin on Windows

1. Download the supported PostgreSQL Windows installer from the official PostgreSQL distribution channel.
2. Install PostgreSQL 17 or 18 and include the command-line tools (`psql`, `pg_dump`, and `pg_restore`).
3. Install pgAdmin 4 when offered by the installer, or install the supported pgAdmin 4 desktop application separately.
4. Set a strong password for the PostgreSQL administrator account during installation. Keep it in an approved password manager; do not put it in this repository or an environment example.
5. Start the PostgreSQL Windows service and open pgAdmin.

The PostgreSQL administrator account is for administration only. The Beauty Center backend should use a separate application login.

## 3. Create the application login and database

In pgAdmin, connect as a PostgreSQL administrator. Open **Tools → Query Tool** while connected to the administrative `postgres` database. For a new, empty application database only, run the following after replacing every angle-bracket placeholder privately:

```sql
CREATE ROLE <application_role> LOGIN PASSWORD '<set_a_strong_password_privately>';
CREATE DATABASE <database_name> OWNER <application_role> ENCODING 'UTF8';
```

Connect the query tool to `<database_name>`, then grant the application role the schema rights Flyway needs:

```sql
GRANT ALL PRIVILEGES ON DATABASE <database_name> TO <application_role>;
ALTER SCHEMA public OWNER TO <application_role>;
GRANT USAGE, CREATE ON SCHEMA public TO <application_role>;
```

Do not run these statements against an existing Beauty Center database unless the database administrator has reviewed the ownership implications. Do not use a PostgreSQL superuser for the running application.

## 4. Configure the backend connection

Set these variables in the backend process environment, a protected Windows service configuration, or another approved secret store:

| Variable | Purpose |
|---|---|
| `DB_URL` | JDBC URL for the chosen PostgreSQL server and database |
| `DB_USERNAME` | Dedicated application role |
| `DB_PASSWORD` | Password for that role; never commit it |

Examples of URL shapes, using placeholders only:

```text
jdbc:postgresql://127.0.0.1:5432/<database_name>
jdbc:postgresql://<docker_host>:<mapped_port>/<database_name>
jdbc:postgresql://<hosted_server>:5432/<database_name>?sslmode=require
```

Use an interactive prompt when setting a password for a temporary PowerShell session:

```powershell
$env:DB_URL = 'jdbc:postgresql://127.0.0.1:5432/<database_name>'
$env:DB_USERNAME = Read-Host 'PostgreSQL application username'
$securePassword = Read-Host 'PostgreSQL application password' -AsSecureString
$env:DB_PASSWORD = [System.Net.NetworkCredential]::new('', $securePassword).Password
```

Also configure `JWT_SECRET` independently with a random value of at least 32 characters. See the root [.env.example](.env.example) for all supported safe variable names. It is a checklist, not a secret store and not automatically loaded by Spring Boot.

## 5. Flyway startup and verification

The backend enables Flyway and reads migrations from `classpath:db/migration`. On a new database, starting Spring Boot applies the ordered migrations automatically. On an existing database, Flyway validates its stored history; it does not reapply already successful migrations.

After a successful first application start, pgAdmin should show `public.flyway_schema_history`. Confirm it with:

```sql
SELECT installed_rank, version, description, success
FROM flyway_schema_history
ORDER BY installed_rank;
```

Every listed migration should have `success = true`. A migration error requires investigation; do not edit applied migration files or manually alter the history table to bypass it.

## 6. Connect pgAdmin to local PostgreSQL

1. In pgAdmin, choose **Register → Server**.
2. Give the connection a local descriptive name, such as `Beauty Center - Local`.
3. On **Connection**, enter host `127.0.0.1`, the configured PostgreSQL port, the database name, and the application login or a separate administrator login.
4. Save the password only in pgAdmin's local protected credential store if your operating policy allows it.
5. Open the database tree: **Databases → `<database_name>` → Schemas → public → Tables**. `flyway_schema_history` appears after Spring Boot has started successfully.

Use the application role for schema/application inspection. Reserve the administrator login for controlled administration.

## 7. Connect pgAdmin to Docker PostgreSQL

Docker Compose remains an optional development method. The Compose file keeps PostgreSQL data in its named `postgres_data` volume.

1. Put private `POSTGRES_DB`, `POSTGRES_USER`, and `POSTGRES_PASSWORD` values in an ignored root `.env` file.
2. Start only the database service: `docker compose up -d postgres`.
3. Register a pgAdmin server using host `127.0.0.1`, `POSTGRES_PORT` (default `5432`), and the private Docker database/login values.
4. Set the backend `DB_URL`, `DB_USERNAME`, and `DB_PASSWORD` to that same server/database/role.

If locally installed PostgreSQL already occupies port `5432`, choose an unused Docker host port such as `5433` through `POSTGRES_PORT`; do not stop or delete either database. Never run `docker compose down -v` for an environment that may contain application data.

## 8. Connect pgAdmin to hosted PostgreSQL

Obtain the server hostname, port, database name, application login, password, and TLS requirements from the hosting provider. In pgAdmin, register a new server with those values and configure SSL to the provider's required mode, certificate, and server-name policy. Use the same host, port, database, and TLS settings in `DB_URL`.

Before moving application data to a hosted server:

1. Take and verify a backup of the source database.
2. Restore into a new hosted database according to the provider's procedure.
3. Preserve `flyway_schema_history` in that restore.
4. Start a non-production backend against the new database and let Flyway validate the history.
5. Verify login and representative reports before scheduling a production cutover.

## 9. Safe switching summary

Changing between local PostgreSQL, Docker PostgreSQL, and hosted PostgreSQL is a configuration change, not a code change. Update only the protected `DB_URL`, `DB_USERNAME`, and `DB_PASSWORD` values after a verified backup. Keep the old database unchanged until the replacement has been tested. Do not automatically move, restore, delete, or reinitialize database data.
