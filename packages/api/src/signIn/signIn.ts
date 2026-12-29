/*
 * Signing the Grower in and out. The Grower asks for sign-in by email and gets one email holding a 6-digit code,
 * which the phone app exchanges for a session token, and a link, which signs a browser in with a session cookie.
 * Only the Grower's email (GROWER_EMAIL) is ever sent one, and every other email gets the same answer.
 *
 * Better Auth, the sign-in library, keeps the codes and sessions in the database: a code is stored only as a hash,
 * works once, expires after 10 minutes and is refused after 3 wrong guesses. A session lasts 90 days from when it
 * was last used. Its own HTTP routes are not served: everything goes through the functions below, which the
 * GraphQL resolvers and the link route call.
 */
import type { Database } from '@dahlia/db';
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { bearer } from 'better-auth/plugins/bearer';
import { emailOTP } from 'better-auth/plugins/email-otp';
import type { Email, EmailSender } from './email.ts';
import { countSignInRequestAsync } from './rateLimit.ts';

export type SignInSettings = {
	db: Database;
	// The one email that can sign in.
	growerEmail: string;
	// The key sessions are signed with (AUTH_SECRET): at least 32 random characters.
	authSecret: string;
	sendEmailAsync: EmailSender;
	/*
	 * Lets the task finish after the response has gone, such as Next.js's after(). Sign-in makes, stores and emails
	 * its codes this way, so a request for the Grower's email takes no longer to answer than any other, and says no
	 * more if Resend fails.
	 */
	runAfterResponse: (task: Promise<unknown>) => void;
	// The web app's address, such as https://dahlia.example.com: sign-in links and session cookies are for it.
	webUrl: string;
};

// Who a request comes from.
export type Viewer = {
	isSignedIn: boolean;
	isGrower: boolean;
};

// The path of the route that signs a browser in with a sign-in link's code, which the web app mounts.
export const signInFromLinkPath = '/api/sign-in/link';

// The path of the web app's page that a sign-in link opens, with the code in its query string.
export const signInLinkPagePath = '/sign-in/link';

// How long a code and its link work for, in seconds.
const codeLifetimeSeconds = 10 * 60;

// The days a session lasts after it was last used.
const sessionLifetimeDays = 90;

const secondsPerDay = 24 * 60 * 60;

/*
 * How long sending one sign-in email may take before it counts as failed. Each sign-in email waits for the one
 * before it, so without this an email that never finishes sending, such as when Resend hangs, would hold up every
 * one after it.
 */
const sendTimeLimitSeconds = 10;

/*
 * Sends the email, or fails once the time limit passes first. A send that runs out of time is not cancelled, only
 * no longer waited for.
 */
const sendWithinTimeLimitAsync = async (sendEmailAsync: EmailSender, email: Email) => {
	let timeLimitTimer: ReturnType<typeof setTimeout> | undefined;
	const timeLimitPassed = new Promise<never>((_resolve, reject) => {
		timeLimitTimer = setTimeout(() => {
			reject(new Error(`Sending took longer than ${sendTimeLimitSeconds} seconds.`));
		}, sendTimeLimitSeconds * 1000);
	});
	try {
		await Promise.race([sendEmailAsync(email), timeLimitPassed]);
	} finally {
		clearTimeout(timeLimitTimer);
	}
};

// Returns the sign-in email for the code, with the link that does the same in a browser.
const composeSignInEmail = ({
	to,
	code,
	linkUrl,
}: {
	to: string;
	code: string;
	linkUrl: string;
}) => ({
	to,
	subject: `Your Dahlia Tracker sign-in code is ${code}`,
	text: [
		`Your sign-in code is ${code}. Type it into the Dahlia Tracker app on your phone.`,
		`To sign in on a computer instead, open this link in its browser:\n${linkUrl}`,
		'The code and the link work once, for the next 10 minutes. If you didn’t ask to sign in, ignore this email.',
	].join('\n\n'),
});

// Returns the email in the form every comparison uses: no surrounding spaces, and lower case.
const normalizeEmail = (email: string) => email.trim().toLowerCase();

// Returns the sign-in functions for one deployment.
export const createSignIn = ({
	db,
	growerEmail,
	authSecret,
	sendEmailAsync,
	webUrl,
	runAfterResponse,
}: SignInSettings) => {
	const normalizedGrowerEmail = normalizeEmail(growerEmail);

	// Returns whether the email is the Grower's, however it was capitalized or spaced.
	const isGrowerEmail = (email: string) => normalizeEmail(email) === normalizedGrowerEmail;

	const auth = betterAuth({
		appName: 'Dahlia Tracker',
		baseURL: webUrl,
		secret: authSecret,
		database: prismaAdapter(db, { provider: 'postgresql' }),
		session: {
			expiresIn: sessionLifetimeDays * secondsPerDay,
			// Using a session pushes its expiry out again, at most once a day.
			updateAge: secondsPerDay,
		},
		// The GraphQL mutations apply their own rate limits (rateLimit.ts), and Better Auth's routes are not served.
		rateLimit: { enabled: false },
		databaseHooks: {
			user: {
				// Only the Grower is ever added, whatever reaches Better Auth.
				create: {
					before: async (user) => isGrowerEmail(user.email),
				},
			},
		},
		plugins: [
			emailOTP({
				expiresIn: codeLifetimeSeconds,
				storeOTP: 'hashed',
				sendVerificationOTP: async ({ email, otp }) => {
					const linkUrl = new URL(signInLinkPagePath, webUrl);
					linkUrl.searchParams.set('code', otp);
					const signInEmail = composeSignInEmail({
						to: email,
						code: otp,
						linkUrl: linkUrl.toString(),
					});
					await sendWithinTimeLimitAsync(sendEmailAsync, signInEmail);
				},
			}),
			/*
			 * Lets the phone app send its session token in an Authorization header instead of a cookie. Only a token
			 * with its signature is accepted, as in a cookie: the database stores tokens without one, so a
			 * token read from the database isn't enough to sign in.
			 */
			bearer({ requireSignature: true }),
		],
	});

	/*
	 * Exchanges the Grower's code for a new session. Returns the session's signed token and the Set-Cookie lines that
	 * hold it for a browser, or undefined when the email isn't the Grower's or the code is wrong, used, or expired.
	 * Throws if Better Auth accepts the code but gives no signed token, which the Grower can't fix by trying again.
	 */
	const startSessionAsync = async ({ email, code }: { email: string; code: string }) => {
		if (!isGrowerEmail(email)) {
			return undefined;
		}
		let headers: Headers;
		try {
			({ headers } = await auth.api.signInEmailOTP({
				body: { email: normalizedGrowerEmail, otp: code.trim() },
				returnHeaders: true,
			}));
		} catch {
			// Better Auth refuses a wrong, used, or expired code, and one guessed wrong too often, by throwing.
			return undefined;
		}
		// The bearer plugin puts the token and its signature here. The response's own token has no signature.
		const sessionToken = headers.get('set-auth-token');
		if (!sessionToken) {
			throw new Error(
				'Better Auth accepted the sign-in code but gave no signed session token.',
			);
		}
		return { sessionToken, setCookies: headers.getSetCookie() };
	};

	/*
	 * The newest sign-in email's background work: making and storing its code, then sending it. Better Auth keeps
	 * one stored code per email, deleting the old one before adding the new one, so two of these running at once
	 * can each delete the other's code and fail. Each new one therefore waits for this one to finish first. This
	 * holds within one running copy of the API only; two copies on Vercel would need two requests within
	 * milliseconds of each other to collide. It never fails, so a failed one can't stop the next: Better Auth logs a
	 * failure to send, and sendSignInEmailAfterAsync logs a failure to make or store the code.
	 */
	let latestSignInEmailTask: Promise<void> = Promise.resolve();

	/*
	 * Makes, stores and emails the Grower a new code once the sign-in email task before it is done. Better Auth
	 * catches and logs a failure to send ("Failed to run background task"); this logs a failure to make or store the
	 * code.
	 */
	const sendSignInEmailAfterAsync = async (previousSignInEmailTask: Promise<void>) => {
		await previousSignInEmailTask;
		try {
			await auth.api.sendVerificationOTP({
				body: { email: normalizedGrowerEmail, type: 'sign-in' },
			});
		} catch (error) {
			// The answer has already gone, so the failure can only be logged, for Vercel's logs.
			console.error('The Grower’s sign-in code could not be made or stored.', error);
		}
	};

	return {
		/*
		 * Counts a sign-in request against the rate limits and, if they allow it and the email is the Grower's,
		 * emails the Grower a new code and link. Returns whether the limits allowed it, and if not which one it
		 * went past, which is all the caller learns: the answer never says whether the email was the Grower's.
		 */
		requestSignInAsync: async ({ email, ipAddress }: { email: string; ipAddress: string }) => {
			const normalizedEmail = normalizeEmail(email);
			const verdict = await countSignInRequestAsync(db, {
				email: normalizedEmail,
				ipAddress,
			});
			if (verdict === 'allowed' && isGrowerEmail(email)) {
				latestSignInEmailTask = sendSignInEmailAfterAsync(latestSignInEmailTask);
				runAfterResponse(latestSignInEmailTask);
			}
			return verdict;
		},

		/*
		 * Exchanges the code for a session, for the phone app. Returns the session's signed token, or undefined when the
		 * email isn't the Grower's or the code is wrong, used, or expired.
		 */
		signInWithCodeAsync: async ({ email, code }: { email: string; code: string }) => {
			const session = await startSessionAsync({ email, code });
			return session?.sessionToken;
		},

		/*
		 * Signs in the browser whose sign-in link's page sent the code. Returns the Set-Cookie lines that give it a session, or
		 * undefined when the link's code is wrong, used, or expired.
		 */
		signInWithLinkAsync: async (code: string) => {
			const session = await startSessionAsync({ email: normalizedGrowerEmail, code });
			return session?.setCookies;
		},

		/*
		 * Returns who sent the request, from its session cookie or Authorization header, and pushes that session's
		 * expiry out. Also returns the Set-Cookie lines that push a browser's cookie expiry out with it.
		 */
		findViewerAsync: async (headers: Headers) => {
			const { headers: responseHeaders, response: session } = await auth.api.getSession({
				headers,
				returnHeaders: true,
			});
			const isGrower = isGrowerEmail(session?.user.email ?? '');
			const viewer: Viewer = { isSignedIn: Boolean(session), isGrower };
			return { viewer, setCookies: responseHeaders.getSetCookie() };
		},

		// Ends the request's session. Returns the Set-Cookie lines that clear a browser's cookie.
		signOutAsync: async (headers: Headers) => {
			const { headers: responseHeaders } = await auth.api.signOut({
				headers,
				returnHeaders: true,
			});
			return responseHeaders.getSetCookie();
		},
	};
};

export type SignIn = ReturnType<typeof createSignIn>;
