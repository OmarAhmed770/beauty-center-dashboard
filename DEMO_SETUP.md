# Run the public demo

Use Java 17, PostgreSQL 17 and Node.js 22. A fresh, dedicated database and login owned by the demo operator are required. Use a database name containing `demo`, a login named `beauty_demo_app` with schema creation rights, and a private password. Keep these shell variables outside Git.

| Backend variable | Value |
| --- | --- |
| SPRING_PROFILES_ACTIVE | demo |
| DEMO_DB_URL | jdbc:postgresql://127.0.0.1:5432/beauty_center_demo |
| DEMO_DB_USERNAME | beauty_demo_app |
| DEMO_DB_PASSWORD | Private database password |
| DEMO_JWT_SECRET | Independent, randomly generated secret of at least 32 bytes |
| DEMO_ALLOWED_DB_HOST | For remote PostgreSQL, exact hostname. Use port 5432 and append ?sslmode=require to the JDBC URL. |
| DEMO_CORS_ALLOWED_ORIGINS | Exact frontend origins |
| DEMO_SERVER_PORT | 8082 by default |

From `backend`, run `mvn package`. From the root run `.\Run-Demo.ps1`. In a second terminal run `npm ci` and `npm run dev -- --mode demo-local` from `frontend`. Open http://localhost:5175. Vite proxies API requests to loopback port 8082.

To share via ngrok, set DEMO_PUBLIC_HOST to the assigned hostname before starting Vite, add the exact HTTPS origin to DEMO_CORS_ALLOWED_ORIGINS, then run `ngrok http 5175`. For Render, select the public branch in render.yaml, supply the private backend environment and set VITE_API_BASE_URL to the backend origin. VITE_DEMO_MODE=true is a frontend build-time setting.

The demo creates fictional business records on the first empty startup, relative to the Cairo business day. Reopening a populated database preserves its records and dates. Use a new empty demo database for a freshly dated presentation. The UI opens at the dashboard. All HTTP business writes, login, registration and setup are blocked. Normal installations use their existing profiles.

Receipt branding is configurable at frontend build time through VITE_BUSINESS_NAME, VITE_RECEIPT_ADDRESS and VITE_RECEIPT_PHONE.
