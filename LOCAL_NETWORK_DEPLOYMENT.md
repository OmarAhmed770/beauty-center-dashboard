# Local-Network Deployment

Use one protected Windows host for PostgreSQL, backend, compiled frontend, reverse proxy, and primary backups. Reception computers connect only to the proxy. Never expose PostgreSQL 5432 or backend 8080 to the LAN.

## Topology

```text
Reception browsers --HTTPS--> Windows reverse proxy --HTTP/loopback--> Spring Boot
                                                        |
                                                        +--loopback--> PostgreSQL
```

Assign the host a DHCP reservation/static private address and a stable internal DNS name. Keep `SERVER_ADDRESS=127.0.0.1` and PostgreSQL bound to loopback. The host is a single point of failure, so document power, service recovery, and backup procedures.

## HTTPS and same-origin routing

Client-pilot traffic must use HTTPS with a certificate trusted by every workstation. Plain HTTP can expose JWT bearer tokens to other network participants. A Caddy concept using its internal CA is shown below; install/trust that CA on managed workstations or use an organization-issued certificate.

```text
beauty-center-host.internal {
    tls internal
    encode zstd gzip

    header {
        Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
        Referrer-Policy "no-referrer"
        X-Content-Type-Options "nosniff"
        X-Frame-Options "DENY"
        Permissions-Policy "camera=(), microphone=(), geolocation=()"
    }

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

Build the frontend with blank `VITE_API_BASE_URL` so API requests remain same-origin. If direct backend access is explicitly required, set exact HTTPS origins in `CORS_ALLOWED_ORIGINS`; never use a wildcard.

## Firewall

- Allow the proxy HTTPS port only from the trusted private subnet.
- Deny LAN access to PostgreSQL 5432 and backend 8080.
- Deny unsolicited inbound traffic on reception workstations.
- Do not port-forward the application through the internet router.
- Use a managed VPN rather than public exposure if remote support is later approved.

## Accounts and workstations

- Create unique named accounts; do not share OWNER credentials.
- Use RECEPTIONIST for normal cashier work and reserve OWNER for controlled tasks.
- Apply Windows updates, browser updates, screen locks, disk encryption, and malware protection.
- Keep workstation and host clocks synchronized; business dates assume the configured application timezone.
- Test each printer locally. Browser print preferences are per workstation.

## Multi-user acceptance

Before a client pilot, run at least two workstations concurrently and verify:

- Simultaneous invoice creation produces unique invoice numbers and stable totals.
- Closing a date blocks a concurrent financial write; PostgreSQL advisory locks serialize this boundary.
- Role-denied routes return 403 even if a user calls the API directly.
- Deactivating a user invalidates that user's existing token on the next request.
- Navigation/refetch makes changes visible; this release has no WebSocket push.
- Host restart restores PostgreSQL, backend, proxy, and the latest known backup status.

## Operational limitations

- One host outage stops all clients.
- JWT access tokens have no refresh/revocation list; active status and role are reloaded per request.
- Login rate limiting is not implemented; restrict the service to the protected LAN and monitor failed-login audit events.
- Backend cost-bearing DTOs can expose catalog/hair cost fields to an authenticated RECEPTIONIST using the API directly, although the UI hides them. Resolve this before a pilot if cost confidentiality is required.
- Automatic scheduled backup is not yet implemented by the application. Do not improvise a task without collision handling, failure alerting, off-host copy, and restore tests.

Follow [BACKUP_AND_RESTORE.md](BACKUP_AND_RESTORE.md) and [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md).
