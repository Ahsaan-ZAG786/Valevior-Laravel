# Stage 1: how to run and test

## Run
1. `npm install`
2. `cp .env.example .env`, then set `DATABASE_URL`, `AUTH_SECRET` (`openssl rand -base64 32`), `ADMIN_SEED_EMAIL`, `ADMIN_SEED_PASSWORD` (12+ characters).
3. `npx prisma migrate dev --name init` (creates the tables; this step needs internet access to download Prisma's schema engine)
4. `npm run db:seed` (creates your OWNER account)
5. `npm run dev`, open http://localhost:3000/admin and sign in.

## What to check
- Visiting /admin signed out sends you to /login.
- Wrong password, unknown email and a deactivated user all show the same message.
- After 5 failed attempts for the same email and IP you are locked out for 15 minutes.
- Dashboard numbers stay at £0 / 0 until orders exist (they come from the database). Date filters change the figures.
- Sign out ends the session; /admin redirects to /login again.
- Resize to phone width: the sidebar becomes a menu button.

## Known limits
- Login rate limiting is in memory (per server instance). Use the database or Redis if you run several instances.
- Dashboard days use UTC until the time zone setting exists.
- Sidebar sections other than Overview show "Not built yet".
