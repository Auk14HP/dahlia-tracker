# The Grower's sign-in uses Better Auth, not Auth.js

The roadmap planned the Grower's email sign-in on Auth.js. We use Better Auth instead, as a library only: its own HTTP routes are not served. The API's GraphQL mutations and its sign-in link route call it, so the Grower-only rule and the rate limits per email and per IP address, counted in Postgres, sit in front of everything it does.

## Why Better Auth

- By the time sign-in was built, Auth.js had become part of Better Auth, and its README recommends Better Auth for new projects.
- Auth.js's email provider sends only a link. The phone needs a 6-digit code it can type, a session token it can keep in the keychain, and the same answer for every email, so most of the sign-in would have been our own code wrapped around it.
- Better Auth's email-code plugin issues, hashes, expires and limits guesses at the codes. Its bearer plugin accepts the phone's token, and its sessions roll forward on use. All of it is stored through the Prisma adapter.

## The phone's session token is signed

The phone gets its session token with a signature made from `AUTH_SECRET`, as a browser's cookie does, and a token without one is refused. So the tokens in the database, which preview databases copy, can't be used to sign in by themselves, and changing `AUTH_SECRET` signs out every device.

## The link carries the code

- The link in the email carries the same code as the email, so a code and its link work once between them.
- The link opens a page whose Sign in button posts the code, rather than signing in on opening. Some email services open links to check them, which would use the code up first.

## The email is sent after the answer

The code is made, stored and emailed after the answer goes back, so a request for the Grower's email takes no longer to answer than any other.

The cost is that when Resend fails, the Grower sees "Check your inbox" and the failure shows only in Vercel's logs. Better Auth logs a failed send as "Failed to run background task", and the API logs a code it could not make or store.

## Emails are sent one at a time

Better Auth keeps one code per email, replacing the old one, so each sign-in email waits for the one before it to finish. The call to Resend is given up and cancelled after 10 seconds, so a hung one can't hold up the rest.

That ordering holds within one running copy of the API. Two requests reaching different copies at the same moment can still collide, and one of their emails is then lost, again shown only in the logs.

## A daily cap on codes

Asking for a code needs only the Grower's email, so a daily cap of 20 emailed codes per email, at 3 guesses each, bounds anyone's guessing at 60 a day.

The cost is that someone who knows the Grower's email and spreads 20 requests over an hour can stop the Grower getting a new code until midnight UTC. Only new sign-ins wait: the Grower's signed-in phone and browser keep working. We chose a bounded guess count over that inconvenience.
