# Architecture

How the pieces of Dahlia Tracker fit together. Keep this current: any change that adds, removes, or moves a piece of the system updates this file in the same PR. An arrow starts at the piece that makes the request and is labelled with what it sends; the answer goes back along the same arrow. Dashed lines are planned but not built yet.

```mermaid
flowchart LR
  subgraph Devices["The Grower's devices"]
    Phone["iPhone<br/>Expo app (React Native)<br/>Redux Toolkit + RTK Query"]
    Browser["Desktop browser"]
  end

  subgraph Vercel["Vercel (hosting)"]
    Web["Next.js web app<br/>sign-in and export pages"]
    API["API package<br/>GraphQL endpoint (Yoga)<br/>sign-in, export downloads"]
    Web --- API
  end

  Neon[("Neon<br/>Postgres database")]
  Resend["Resend<br/>the Grower's sign-in emails"]
  R2[("Cloudflare R2<br/>photos")]

  Phone -- "GraphQL, with its<br/>session token" --> API
  Browser -- "asks for pages" --> Web
  Browser -- "GraphQL and the sign-in link's code,<br/>with its session cookie" --> API
  API -- "Prisma" --> Neon
  Vercel -- "migrations, on each deploy" --> Neon
  API -- "sign-in code and link" --> Resend
  API -.-> R2
```

## The pieces

| Piece           | What it is                                                                                                                                    | Where it runs                                |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Expo app        | The phone app for the Spring Count and everyday inventory, written in React Native. During development it runs inside the Expo Go app.        | The Grower's iPhone                          |
| Next.js web app | The website: desktop pages for the Grower and, from M2, the Storefront for Friends, who sign in with Invite Links (ADR-0004).                 | Vercel                                       |
| API package     | The one GraphQL API both apps call. It holds the domain rules. It is deployed as a route inside the Next.js app (ADR-0003).                   | Vercel, inside the web app                   |
| Better Auth     | The sign-in library the API uses: it keeps the Grower's sign-in codes and sessions in the database (ADR-0005). Its own routes are not served. | Inside the API                               |
| Prisma          | The library the API uses to read and write the database, and to run migrations. Its schema and migrations live in the database package.       | Inside the API; migrations in Vercel's build |
| Neon            | The hosted Postgres database that holds all the data.                                                                                         | Neon's cloud                                 |
| Resend          | The service that sends the Grower's sign-in emails. Friends get none (ADR-0004).                                                              | Resend's cloud                               |
| Cloudflare R2   | Photo storage, planned for M3.                                                                                                                | Cloudflare's cloud                           |

## Environments

- **Production**: the Vercel deployment, the Grower's Neon database, and Resend. All three are free tiers. Each push to `main` deploys, applying pending migrations to the database before the build, over Neon's direct connection rather than its pooled one. A build that fails after migrating leaves the old deployment serving the migrated database, so a migration must keep working with the code before it. `scripts/setupProduction.sh` sets it up.
- **Previews**: each PR gets a Vercel preview deployment. Neon's Vercel integration gives it a copy of the database of its own (a Neon branch named `preview/<git branch>`), which its build migrates, so a PR's migration never touches the Grower's data. Neon deletes the copy after the git branch is merged or deleted.
- **Local development**: the web app and API run on the developer's machine, against Postgres in Docker. The Expo app runs in Expo Go and loads from the developer's machine. When the phone can't reach that machine over the home network, `npm run mobile:tunnel` serves the app through an ngrok tunnel and the API through a Cloudflare tunnel. With `EXPO_PUBLIC_API_URL` set, such as to production's address, it tunnels only the app, and the phone calls that API directly.
- **Tests and CI**: the API runs inside the test process, against a throwaway Postgres (Docker locally, a service container in GitHub Actions). Sign-in emails go to an in-memory outbox instead of Resend.

## Self-hosting (ADR-0002)

Each deployment serves one Grower. Another grower runs their own copy: their own Vercel project deployed from the public repo, their own Neon database, and their own Resend key. They connect these through environment variables in their Vercel project settings. Connection strings and keys are secrets: they are never committed, and no two deployments share a database. A copy must run on Vercel, not just any host: the per-IP limit on sign-in requests reads the visitor's address from the `X-Forwarded-For` header, which Vercel sets itself. A host that passes on whatever the visitor sends would let them dodge that limit.
