# DCAlog

A self-hosted dollar-cost averaging tracker. Plan your recurring buys across multiple assets, set buying and sell rules, track every transaction, and watch your goals and portfolio projections, all running locally on your own machine.

DCAlog is built to run as a single-user app you host yourself. No account, no cloud, no subscription. Clone it, start it, and your data stays in your own database.

## What it does

- Track real buy and sell transactions across crypto, metals, stocks, and ETFs.
- Build DCA plans with multi-asset allocations and configurable frequency.
- Define buying rule sets (for example, buy more on a drawdown) and sell rule sets (take profit at a target).
- Set goals: accumulation targets, portfolio value, or investment commitments.
- See portfolio projections, a tax view, and a strategy simulator.
- Live prices and FX from public APIs (CoinGecko, Binance, Frankfurter) plus a Fear and Greed indicator.
- Export and import all your data as JSON for backup or migration.

## Stack

Frontend: Next.js (App Router) + TypeScript, Tailwind CSS, Zustand, TanStack Query, Recharts.

Backend: Node.js + Express + TypeScript, Prisma ORM, PostgreSQL, JWT auth (optional Google OAuth), node-cron.

## Quickstart (local, no login)

Prerequisites: Node.js 20+ and Docker Desktop.

```bash
# 1. Clone and install
git clone <your-fork-url> dcalog
cd dcalog
npm install

# 2. Create the server env file
cp server/.env.example server/.env
#    Then set JWT_SECRET to any long random string.
#    LOCAL_MODE=true is the default, so there is no login.

# 3. Start PostgreSQL (Docker) and apply the schema
npm run db:up
npm run db:migrate

# 4. Run both the frontend and backend
npm run dev
```

Open http://localhost:3000 and you go straight into the app. The backend runs on http://localhost:3001.

### Local mode

With `LOCAL_MODE=true` (the default in `.env.example`), DCAlog skips login entirely and runs as a single shared local user. This is the recommended way to run it for yourself.

To run it as a multi-user app instead, set `LOCAL_MODE=false`. Then users sign in with email and password, or with Google if you configure `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

### Bringing in your data

Use the in-app Export to download a JSON backup, and Import to restore it. Import reassigns everything to the current user and remaps IDs, so a backup taken from one instance loads cleanly into another. Price and FX caches are not exported. they rebuild automatically on first run.

## Optional integrations

All of these are off by default and the app runs fine without them.

- CoinGecko: the free public API works with no key. Set `COINGECKO_API_KEY` only if you have a Pro or Demo key and want higher rate limits.
- Google OAuth: only used when `LOCAL_MODE=false`. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_CALLBACK_URL`.
- Telegram notifications: set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHANNEL_ID` to receive reminders, otherwise notifications are skipped silently.

## Project structure

```
dcalog/
├── client/                  # Next.js frontend
│   └── src/
│       ├── app/             # App Router pages
│       ├── components/      # Shared UI
│       ├── views/           # Page-level components
│       ├── store/           # Zustand store
│       ├── hooks/           # Custom hooks
│       └── lib/             # API and query clients
└── server/                  # Express backend
    ├── src/
    │   ├── controllers/     # Route handlers
    │   ├── routes/          # Express routers
    │   ├── middleware/      # Auth, error handling
    │   ├── services/        # Business logic, cron jobs
    │   └── lib/             # Prisma client, local mode
    └── prisma/
        ├── schema.prisma    # Database schema
        └── migrations/      # Single squashed init
```

## Useful scripts

From the repo root:

| Command | Description |
|---|---|
| `npm run dev` | Start frontend and backend together |
| `npm run dev:client` | Frontend only |
| `npm run dev:server` | Backend only |
| `npm run db:up` | Start the PostgreSQL container |
| `npm run db:down` | Stop the container |
| `npm run db:reset` | Wipe the database volume and restart it |
| `npm run db:migrate` | Apply Prisma migrations |
| `npm run db:studio` | Open Prisma Studio (visual DB browser) |

## Optional: host it for other people

DCAlog also runs as a normal client plus server deployment with open registration. Host the Next.js client and the Express server on any Node host and point `DATABASE_URL` at a Postgres database.

Server environment:

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `LOCAL_MODE` | `false` |
| `JWT_SECRET` | output of `openssl rand -hex 32` |
| `DATABASE_URL` | your Postgres connection string |
| `CLIENT_ORIGIN` | public URL of the web app |
| `TRUST_PROXY` | number of reverse proxies in front of the server, usually `1` |

The server refuses to start if the secret is weak, `CLIENT_ORIGIN` is missing, or local mode is on.

Client environment: if the API has its own domain, set `NEXT_PUBLIC_API_URL` to it before building. If a reverse proxy serves `/api` on the same domain as the web app, leave it unset.

For Google sign-in, set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_CALLBACK_URL` (`<API URL>/api/auth/google/callback`).

Install, build, migrate, start:

```bash
npm ci
npm run build
npm run db:migrate:prod --workspace=server
npm run start --workspace=server
npm run start --workspace=client
```

### Making yourself admin

Register in the app, then run this against the database and reload the page. An Admin link appears in the sidebar.

```sql
UPDATE users SET is_admin = true WHERE email = 'you@example.com';
```

### Known limits

- Email addresses are not verified and there is no password reset.
- Changing a password does not sign out other sessions. Tokens expire after `JWT_EXPIRES_IN`.
- Signing in with Google on an email that already has a password account links the two and removes the password.
- Prices are cached per symbol for all users. For symbols outside the built-in list, the CoinGecko ID most users stored is used.

## License

MIT. See [LICENSE](LICENSE).

## Network access

In local mode there is no login, so the app and API listen on `127.0.0.1` only, and Postgres is published on `127.0.0.1` only (run `npm run db:up` once to apply that to an existing container).

To reach the app from your phone over Tailscale, bind the web app to your Tailscale address: `DEV_HOST=<tailscale-ip> npm run dev:host`. It is then reached at that address, on the computer too. Without `DEV_HOST`, `dev:host` listens on every network interface, and anyone on the same network gets in.
