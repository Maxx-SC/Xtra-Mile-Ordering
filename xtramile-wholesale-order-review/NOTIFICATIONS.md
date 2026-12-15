# Admin notifications

Deploy from xtramile-wholesale-order-review, the active Vercel project root. Use the existing production Supabase project. Check that is_admin(), xm_portal_archive() and xm_retailer_readiness() return the same boolean and JSON maps used by Accounts. Verify that the owner login is Maxx@xtra-milebeverage.com and that pg_net and pg_cron are available. No customer migrations or approval actions are needed.

1. Apply supabase/approval-alerts.sql via Supabase SQL Editor. Check that the single xm-approval-alerts cron job is active. With no devices the job has nothing to send.
2. Deploy supabase/functions/xm-approval-push/index.ts as xm-approval-push with gateway JWT verification off. This allows the database callback to use a short-lived single-use ticket. The function independently validates the user and admin role for all device operations. Standard Supabase function secrets are used. Never place service keys in frontend settings.
3. Publish this branch through the normal GitHub/Vercel workflow. Use the production portal origin. Check /approval-sw.js serves JavaScript and /manifest.webmanifest serves the manifest.
4. On the laptop open the portal in Safari or Chrome. On iPhone use Safari > Share > Add to Home Screen, then launch the installed app. Sign in as the owner in each, choose Menu > Notifications > Enable on this device and allow notifications. Each device starts from its own registration date. Disable before giving away a device. Registration persists across logout. Notifications contain no customer details.
5. Verify on the next new verified pending signup. Check both devices and confirm tapping an alert opens Notifications after sign-in. Check only counts and last_status in xm_alerts.deliveries. A 2xx confirms push service acceptance, not receipt on screen. Failed sends retry up to five attempts with a stable tag. 404/410 retires an expired subscription. To stop delivery, unschedule only xm-approval-alerts.

The admin count covers verified applications, open operational order issues and unacknowledged tickets. Unverified signups are listed separately from actionable counts. The one-minute database check checks admin membership, active logins, archive status and verified email directly. No customer names, addresses or emails go into push payloads.

Local tests use Node 24 and @electric-sql/pglite 0.3.14 (dev only). Run node tests/alerts.mjs and node tests/push.mjs. PostgreSQL tests stub cron, HTTP and portal functions. Push tests mock external delivery. Neither test sends messages or accesses production.
