# Backup and Restore

The API creates manual PostgreSQL custom-format backups through `pg_dump`. Only OWNER can start one; OWNER and ADMIN can read sanitized status. Restore is intentionally unavailable from the API and UI.

## Configure backup

| Variable | Meaning |
|---|---|
| `BACKUP_ENABLED` | `true` only after folder/tool verification; default `false` |
| `BACKUP_DIRECTORY` | Absolute operational folder outside the repository |
| `BACKUP_RETENTION_COUNT` | Newest matching application dumps retained; default `30` |
| `PG_DUMP_PATH` | Absolute path to matching `pg_dump.exe` |
| `BACKUP_TIMEOUT` | Bounded duration such as `10m` |
| `BACKUP_FILENAME_PREFIX` | Safe application-specific prefix |

Grant the backend service account modify access only to the backup folder. The service writes a temporary file, runs `pg_dump --format=custom --no-owner --no-privileges`, checks nonzero size, completes the move, computes SHA-256, audits success, and removes only older matching `.dump` files. The password is passed in the child-process environment, not the command line or response.

## Required operating policy

Manual backup alone is not sufficient for a client pilot. Approve:

- Daily schedule and operator/service account.
- Collision policy with manual backups and application maintenance.
- Failure alert recipient and escalation window.
- Encrypted second copy on separate media/host.
- Retention periods required by the business.
- Monthly disposable restore test and recorded result.

Until this policy is approved and exercised, the release remains internal-testing only.

## Verify every backup

1. Start a backup from Settings as OWNER.
2. Confirm `SUCCESS`, plausible filename/size, SHA-256, and file presence.
3. Run `pg_restore --list` using the matching PostgreSQL tools.
4. Copy the verified dump to the approved encrypted off-host location.

```powershell
$pgRestore = 'C:\Program Files\PostgreSQL\17\bin\pg_restore.exe'
$dumpFile = 'C:\BeautyCenterData\backups\beauty-center-YYYYMMDD-HHMMSS.dump'
& $pgRestore --list $dumpFile
if ($LASTEXITCODE -ne 0) { throw 'Backup verification failed.' }
Get-FileHash -Algorithm SHA256 -LiteralPath $dumpFile
```

## Guarded restore drill

Restore changes database state. Obtain explicit owner approval and use a maintenance window for any production decision.

1. For a drill, leave production running and create a completely separate empty database with a clearly disposable name. For an incident, first disconnect users and stop the backend service.
2. Verify the dump SHA-256 against the recorded value.
3. Restore into the empty database; never overwrite the only production database.
4. Start a non-production backend process against the restored database. Let Flyway validate, not modify historical migrations unexpectedly.
5. Verify login, user roles, representative historical invoice snapshots, payment totals, employee statement, expense totals, reports, audit events, and stored closings.
6. Record dump time, hash, PostgreSQL version, operator, restore duration, and results outside the source repository.
7. For a production switch, take a fresh backup of the current database and obtain a second approval before changing the service connection.

Example for an already-created empty verification database:

```powershell
$pgRestore = 'C:\Program Files\PostgreSQL\17\bin\pg_restore.exe'
$dumpFile = 'C:\BeautyCenterData\backups\beauty-center-YYYYMMDD-HHMMSS.dump'
$restoreDatabase = 'beauty_center_restore_verify'
$databaseUser = Read-Host 'PostgreSQL application username'
$securePassword = Read-Host 'PostgreSQL password' -AsSecureString
$env:PGPASSWORD = [System.Net.NetworkCredential]::new('', $securePassword).Password

try {
    & $pgRestore --exit-on-error --no-owner --no-privileges `
        --username $databaseUser --dbname $restoreDatabase $dumpFile
    if ($LASTEXITCODE -ne 0) { throw 'Restore failed.' }
} finally {
    Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
}
```

Do not place passwords in command arguments, script files, browser storage, logs, or this repository. Do not automate a destructive restore.

## Phase 11 evidence

On 2026-07-27, a disposable PostgreSQL 18 cluster was migrated to V6, manually backed up to a 126,415-byte custom dump, restored into a separate database, and verified with 6 successful Flyway rows, 24 public tables, and the bootstrap user. A final fresh-database smoke run produced a 126,661-byte successful backup. All temporary databases, dumps, logs, and cluster files were removed after verification.
