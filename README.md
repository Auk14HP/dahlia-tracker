# Dahlia Tracker

[![CI](https://github.com/Auk14HP/dahlia-tracker/actions/workflows/ci.yml/badge.svg)](https://github.com/Auk14HP/dahlia-tracker/actions/workflows/ci.yml)

An app for one home grower's dahlia garden: the Varieties they keep, the yearly Spring Count of tubers on the phone, and, later, sharing surplus tubers with Friends. Domain words are defined in [GLOSSARY.md](GLOSSARY.md), and [docs/architecture.md](docs/architecture.md) shows how the pieces fit together.

## The repo

An npm workspaces monorepo:

| Folder         | What it is                                                                                   |
| -------------- | -------------------------------------------------------------------------------------------- |
| `apps/mobile`  | The phone app (Expo / React Native, Redux Toolkit and RTK Query), run in Expo Go.            |
| `apps/web`     | The Next.js web app. It serves the API at `/api/graphql`.                                    |
| `packages/api` | The GraphQL API (GraphQL Yoga): the domain rules, as one request handler the web app mounts. |
| `packages/db`  | The Prisma schema, migrations and client for the Postgres database.                          |

## Setting up

You'll need Node 24 and Docker Desktop. Docker runs the Postgres database in a container, so nothing database-related is installed on your Mac itself.

1. Install [Docker Desktop](https://www.docker.com/products/docker-desktop/) and open it once. It needs to be running (the whale icon in the menu bar) whenever you work on the app; `npm run db:up` opens it if it isn't.
2. Install the packages: `npm install`
3. Copy the settings file: `cp .env.example .env`
4. Start the database: `npm run db:up`. It starts Postgres in Docker and waits until it's ready. The data survives restarts; `npm run db:down` stops it.

Everything finds the database through `DATABASE_URL` in `.env`, so any Postgres 17 works in place of Docker's.

## Running it

1. Start the web app and API: `npm run dev`. It serves `http://localhost:3000` and listens on your home network too.
2. In another terminal, start the phone app: `npm run mobile`.
3. On the iPhone, on the same Wi-Fi as the Mac, install Expo Go from the App Store and scan the QR code the second command prints with the Camera app.

### Signing in locally

Only `GROWER_EMAIL` in `.env` can sign in, and locally no email is sent: the sign-in email, with its 6-digit code and its link, is printed in the terminal running `npm run dev`. Type the code into the phone app, or open the link in the Mac's browser. A `.env` copied before sign-in arrived lacks `GROWER_EMAIL` and `AUTH_SECRET`: copy both from `.env.example`.

### Which API the phone app calls

`EXPO_PUBLIC_API_URL` tells the phone app where the API is. It is set on the Mac, in the command that starts the app, and Expo builds it into the app; it is not one of Vercel's settings. The `EXPO_PUBLIC_` prefix means it goes into the app's code, so it must never hold a secret. Left unset, the app calls the API on the Mac that served it.

| Run                                                                           | The app calls                                                         | Data it shows                   |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------- |
| `npm run mobile`                                                              | the Mac, found automatically, such as `http://192.168.1.20:3000`      | Docker's local database         |
| `npm run mobile:tunnel`                                                       | a tunnel to the Mac, such as `https://random-words.trycloudflare.com` | Docker's local database         |
| `EXPO_PUBLIC_API_URL=https://dahlia-tracker.vercel.app npm run mobile:tunnel` | production on Vercel                                                  | The Grower's real data, in Neon |

### When the phone can't reach the Mac

If Expo Go says "The request timed out", and Safari on the iPhone can't open `http://<the Mac's address>:3000` either, the phone can't reach the Mac over the home network. A content filter or VPN on the phone, or a router that keeps devices apart, does this. Serve both the app and the API through public tunnels instead:

1. Once, set up:
    - Install Cloudflare's tunnel tool: `brew install cloudflared`
    - Expo Go opens a project served from outside the home network only when the phone and the Mac are signed into the same Expo account (free, at expo.dev). Sign in on the Mac with `npx expo login`, or `npx expo login --sso` for an account made with Google, and in Expo Go's Profile tab. Expo Go's form needs a password, so an account made with Google needs one set, or use an email-and-password account.
2. Start the web app and API as usual: `npm run dev`
3. In another terminal, instead of `npm run mobile`: `npm run mobile:tunnel`. It opens a Cloudflare tunnel to the API, builds the app pointing at it, and serves the app through an ngrok tunnel. The tunnels themselves need no account.
4. Scan the QR code it prints. Ctrl+C stops both tunnels.

Each run gets new tunnel addresses, so the first load takes a little longer while the app rebuilds.

## Production

Production runs on Vercel, with a Neon database and Resend for sign-in emails, all on free plans. Every push to `main` deploys it; each PR gets a preview deployment with a copy of the database of its own, which Neon deletes once the branch is merged. Deploying applies pending migrations first (`apps/web/vercel.json`). That file also sets how Vercel installs the packages. Vercel's default install skipped dev-only packages, but the build needs two of them: the Prisma CLI, which migrates, and husky, the tool the repo root's `prepare` script runs to set up the pre-commit hook. So the install includes dev-only packages, for the web app and the repo root only, since the phone app's packages aren't needed to build it.

To set it up, for this Grower or another one hosting their own copy (ADR-0002), run the wizard from the repo root. It opens each dashboard and says what to click:

```bash
bash scripts/setupProduction.sh
```

It sets these in Vercel's environment variables, for Production and Preview. None of them is ever committed:

| Variable                                | What it holds                                                                                                                |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`, `DATABASE_URL_UNPOOLED` | Two ways into the same Neon database: pooled, for the app, and direct, for migrations (below). Neon's integration sets both. |
| `AUTH_RESEND_KEY`                       | The Resend API key that sends sign-in emails.                                                                                |
| `GROWER_EMAIL`                          | The Grower's email, the only one that can sign in.                                                                           |
| `EMAIL_FROM`                            | The address sign-in emails come from: `onboarding@resend.dev`. Only the Grower gets them, so no domain is needed (ADR-0004). |
| `AUTH_SECRET`                           | The key sign-in signs sessions with: a different random one for Production and for Preview.                                  |

**Pooled and direct connections.** Postgres holds only so many connections at once, and on Vercel each request can start its own copy of the API, each wanting one. Neon's pooler sits in front and shares a few real connections among them all, handing one out for a single transaction at a time. `DATABASE_URL` goes through it (its host ends `-pooler`, as in `ep-cool-darkness-123456-pooler.us-east-1.aws.neon.tech`). A Prisma migration holds a lock across many statements, so it needs one connection throughout: `DATABASE_URL_UNPOOLED` connects straight to Postgres (the same host without `-pooler`), and migrations use it. Locally and in tests there is no pooler, only Docker's Postgres, so only `DATABASE_URL` is set.

To run the phone app against production, see [Which API the phone app calls](#which-api-the-phone-app-calls).

## Checks

- `npm run check` runs everything the pre-commit hook does: GraphQL codegen freshness, type-check, lint, formatting, and both test seams. The tests need the database running (`npm run db:up`).
- `npm run e2e` runs the Playwright browser tests, which CI also runs.
- `npm run codegen` regenerates the GraphQL types after the schema (`packages/api/src/typeDefs.ts`) or a phone app operation (`apps/mobile/src/**/*.graphql`) changes.

How code is written and tested here is in [CODING_STANDARDS.md](CODING_STANDARDS.md).
