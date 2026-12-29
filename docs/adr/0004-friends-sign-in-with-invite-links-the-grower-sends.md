# Friends sign in with invite links the Grower sends

Only the Grower signs in by email. A Friend signs in by opening an **Invite Link**: the Grower adds the Friend by name, the app makes a one-time link, and the Grower sends it to them by text or however they usually reach that Friend.

## How a link signs a Friend in

Opening the link starts a session tied to that Friend, and every Reservation records the Friend from the session, never from the request. A Friend on a new device, or whose session has expired, gets a new link for the same Friend, so their Reservations stay theirs.

## Why not email them the link

- Sending email to anyone but the Resend account's owner needs a verified domain. That means buying one, which adds a yearly cost against the $0/month goal (ADR-0003).
- Sending links by hand suits how the Storefront is used: the Grower already knows every Friend personally and opens the Storefront once a year.

## Costs

- The Grower sends each link by hand, and most Friends will need a new link each spring.
- Anyone holding an unused link can sign in as that Friend. Links are therefore single-use, expire after a few days, are stored only as hashes, and can be cancelled by the Grower.
