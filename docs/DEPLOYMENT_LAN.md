# Windows Local-Network Deployment

> Canonical Phase 11 instructions are maintained in `../LOCAL_NETWORK_DEPLOYMENT.md`.

Use one protected Windows host for PostgreSQL, backend, compiled frontend, backups, and the reverse proxy. Reception computers connect only to the reverse-proxy port; they never connect directly to PostgreSQL.

## Host configuration

1. Complete the single-computer procedure in `docs/DEPLOYMENT_WINDOWS.md`.
2. Assign the host a DHCP reservation/static private address or a stable local DNS name.
3. Keep `SERVER_ADDRESS=127.0.0.1` and PostgreSQL listening on localhost. Bind the reverse proxy to the LAN interface.
4. Build the frontend with blank `VITE_API_BASE_URL` so `/api` uses the same origin through the proxy.
5. Set `CORS_ALLOWED_ORIGINS` to the exact proxy origin if direct backend access is ever used. Do not use `*` with authenticated traffic.
6. Add one inbound Windows Firewall rule for the reverse-proxy TCP port from the trusted private subnet only. Do not expose PostgreSQL 5432 or backend 8080.

Example access URL: `http://beauty-center-host:8088`. Use HTTPS with an internally trusted certificate when the LAN is not fully trusted; JWT traffic over plain HTTP can be observed by other network participants.

## Reception workstation checks

- Resolve/ping the fixed host name, open the application, and confirm server status is online.
- Verify a RECEPTIONIST cannot open dashboard, reports, daily closing, settings, price history, cost views, invoice cancellation, or day reopening.
- Confirm simultaneous workstations see TanStack Query refreshes after normal navigation/refetch; this release does not use WebSocket push.
- Test printer selection locally on each workstation. Browser print preferences are per workstation.

## Operations and outage handling

- Use unique named accounts; do not share OWNER credentials.
- Keep host time synchronized and timezone `Africa/Cairo` unless the business formally changes it.
- A host outage stops all clients. Keep documented power, service-restart, and backup procedures near the host.
- Backups remain on the host unless copied to a second encrypted medium. Verify restores regularly using `docs/BACKUP_RESTORE.md`.
- Never enable an automatic destructive restore or expose database credentials to reception computers.
