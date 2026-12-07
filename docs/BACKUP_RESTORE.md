# PostgreSQL Backup and Restore Runbook

> Canonical Phase 11 instructions are maintained in `../BACKUP_AND_RESTORE.md`.

The application can create manual PostgreSQL custom-format backups through `pg_dump`. Only an `OWNER` can start a backup; `OWNER` and `ADMIN` may read the sanitized status. Restore is deliberately not exposed through the API or frontend.

## Configure manual backups

Set these environment variables for the backend process:

| Variable | Purpose |
|---|---|
| `BACKUP_ENABLED` | Set `true` only after the folder and PostgreSQL tools are verified. Default `false`. |
| `BACKUP_DIRECTORY` | Absolute folder outside the source tree, for example `C:\BeautyCenterData\backups`. |
| `BACKUP_RETENTION_COUNT` | Number of newest application dump files retained; default `30`. |
| `PG_DUMP_PATH` | Absolute path to the `pg_dump.exe` matching the installed PostgreSQL major version. |
| `BACKUP_TIMEOUT` | Maximum duration, such as `10m`. |
| `BACKUP_FILENAME_PREFIX` | Safe filename prefix; default `beauty-center`. |

Grant the Windows service account modify access only to the configured backup folder. Keep the folder off the application source drive when possible and copy verified backups to a second encrypted device.

The service writes an incomplete `.tmp` file, runs `pg_dump --format=custom`, verifies nonzero size, moves the completed file, calculates SHA-256, then removes only older `.dump` files matching its configured prefix. The database password is passed through the child process environment, not the command line or API response.

## Routine verification

1. Use **Settings → Backup** as an OWNER and create a manual backup.
2. Confirm the status is successful, the filename and size are plausible, and the file exists outside the repository.
3. Run `pg_restore --list` against the new dump.
4. At least monthly, restore the dump into a separate disposable PostgreSQL database and run application smoke checks.
5. Record the verification date and operator outside the source repository.

Example list verification:

```powershell
$pgRestore = 'C:\Program Files\PostgreSQL\17\bin\pg_restore.exe'
& $pgRestore --list 'C:\BeautyCenterData\backups\beauty-center-YYYYMMDD-HHMMSS.dump'
if ($LASTEXITCODE -ne 0) { throw 'Backup verification failed.' }
```

## Guarded manual restore

Restore is destructive to the target database. Perform it only with explicit owner approval and a maintenance window.

1. Disconnect users and stop the backend Windows service. Verify the exact service and target database names.
2. Copy the selected dump to a protected working folder and verify its SHA-256 against the recorded value.
3. Create a fresh database with a new temporary name. Do not restore directly over the only production database.
4. Restore into that empty database with the PostgreSQL application owner:

```powershell
$pgRestore = 'C:\Program Files\PostgreSQL\17\bin\pg_restore.exe'
$dumpFile = 'C:\BeautyCenterData\backups\beauty-center-YYYYMMDD-HHMMSS.dump'
$restoreDatabase = 'beauty_center_restore_verify'
$databaseUser = Read-Host 'PostgreSQL application username'
$securePassword = Read-Host 'PostgreSQL password' -AsSecureString
$env:PGPASSWORD = [System.Net.NetworkCredential]::new('', $securePassword).Password

& $pgRestore --exit-on-error --clean --if-exists --no-owner --no-privileges --username $databaseUser --dbname $restoreDatabase $dumpFile
$restoreExitCode = $LASTEXITCODE
Remove-Item Env:PGPASSWORD
if ($restoreExitCode -ne 0) { throw 'Restore failed. Keep production stopped and investigate.' }
```

5. Point a non-production backend process at the restored database, allow Flyway validation, and verify login, invoice totals, reports, and closing snapshots.
6. Only after verification, choose a controlled database switch or a separately approved production restore plan. Take a new backup of the current production database before any switch.
7. Start the production backend, verify `/api/v1/auth/me`, dashboard values, one historical invoice, and one stored closing report.

Never put a database password in the command, a script file, browser storage, or this repository. Never add an automatic restore button.
