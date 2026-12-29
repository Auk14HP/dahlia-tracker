/*
 * Rate limits on sign-in requests, so nobody can flood the Grower's inbox or guess at codes by asking for new ones.
 * Each email and each IP address may make only so many requests in a quarter hour, and each email only so many in
 * a day, from midnight UTC to midnight UTC. Every request for the Grower's email emails them a code that can be
 * guessed at 3 times, so the daily limit caps the guesses anyone can make at 60 a day: up to 120 in the hours either
 * side of midnight, as each day's limit starts afresh. The counts live in Postgres, because on Vercel each request may run
 * in a different copy of the API.
 */
import type { Database } from '@dahlia/db';

// How long one window lasts. Counts start again from zero in the next one.
const windowMilliseconds = 15 * 60 * 1000;

// The most requests one email may make in one window.
const maxRequestsPerEmail = 5;

// The most requests one IP address may make in one window. Higher than an email's, as a household shares one address.
const maxRequestsPerIpAddress = 20;

const dayMilliseconds = 24 * 60 * 60 * 1000;

// The most requests one email may make in one day, counted from midnight UTC.
const maxRequestsPerEmailPerDay = 20;

// How long counts are kept before they are deleted. Only the current window's and the current day's are ever read.
const keepCountsMilliseconds = 2 * dayMilliseconds;

// Whether a sign-in request is within the limits, and if not, which one it went past.
export type SignInRequestVerdict = 'allowed' | 'tooManyRecently' | 'tooManyToday';

// Returns the start of the period of the given length that the moment falls in, counted from 1 January 1970 UTC.
const findPeriodStart = (moment: number, periodMilliseconds: number) =>
	new Date(moment - (moment % periodMilliseconds));

// Adds one to the count under the key in the window that starts then, and returns the new count.
const countRequestAsync = async (
	db: Database,
	{ key, windowStart }: { key: string; windowStart: Date },
) => {
	const [row] = await db.$queryRaw<{ count: number }[]>`
		INSERT INTO "SignInRequestCount" ("key", "windowStart", "count")
		VALUES (${key}, ${windowStart}, 1)
		ON CONFLICT ("key", "windowStart") DO UPDATE SET "count" = "SignInRequestCount"."count" + 1
		RETURNING "count"
	`;
	return row.count;
};

/*
 * Counts one sign-in request from the email and the IP address, and returns whether it is within the limits. Every
 * request counts toward its quarter hour, the refused ones too, so someone who keeps asking stays refused until the
 * window ends. Only a request the quarter hour allows counts toward the email's day, since only those email a code:
 * a quick burst of requests can't use up the Grower's day. Someone who spreads 20 out over an hour still can, which
 * is the price of capping the guesses (ADR-0005); the Grower's signed-in devices keep working meanwhile.
 */
export const countSignInRequestAsync = async (
	db: Database,
	{ email, ipAddress }: { email: string; ipAddress: string },
): Promise<SignInRequestVerdict> => {
	const now = Date.now();
	const windowStart = findPeriodStart(now, windowMilliseconds);
	const dayStart = findPeriodStart(now, dayMilliseconds);
	const oldestKept = new Date(now - keepCountsMilliseconds);
	await db.signInRequestCount.deleteMany({ where: { windowStart: { lt: oldestKept } } });

	const emailCount = await countRequestAsync(db, { key: `email:${email}`, windowStart });
	const ipAddressCount = await countRequestAsync(db, { key: `ip:${ipAddress}`, windowStart });
	const isWithinWindowLimits =
		emailCount <= maxRequestsPerEmail && ipAddressCount <= maxRequestsPerIpAddress;
	if (!isWithinWindowLimits) {
		return 'tooManyRecently';
	}
	const emailDayCount = await countRequestAsync(db, {
		key: `email-day:${email}`,
		windowStart: dayStart,
	});
	return emailDayCount <= maxRequestsPerEmailPerDay ? 'allowed' : 'tooManyToday';
};
