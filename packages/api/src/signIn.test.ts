import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { signInFromLinkPath } from './index.ts';
import type { Email, EmailSender } from './signIn/email.ts';
import { startTestApiAsync, testApiUrl, type TestApi } from './testing.ts';

let api: TestApi;

beforeAll(async () => {
	api = await startTestApiAsync();
});

/*
 * Each test starts a day after the one before it, on a clock only the tests move, so the counts that rate-limit
 * sign-in requests, by the day as well as by the quarter hour, start again from zero, and earlier tests' codes have
 * expired.
 */
let testStartTime = new Date('2027-03-01T08:00:00Z').getTime();
const dayMilliseconds = 24 * 60 * 60 * 1000;

// Moves the clock to a day after the last start, and empties the outbox once the sending before it has finished.
const startNextDayAsync = async () => {
	testStartTime += dayMilliseconds;
	vi.setSystemTime(testStartTime);
	await api.clearOutboxAsync();
};
beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'] });
	await startNextDayAsync();
});

afterEach(() => {
	vi.useRealTimers();
});

/*
 * Stops the API. If beforeAll couldn't start it, such as when Postgres isn't running, there is nothing to stop, and
 * the test run reports beforeAll's error.
 */
afterAll(async () => {
	await api?.stopAsync();
});

const requestSignInMutation = /* GraphQL */ `
	mutation RequestSignIn($email: String!) {
		requestSignIn(email: $email) {
			__typename
			... on SignInEmailSent {
				message
			}
			... on SignInRequestRefused {
				message
			}
		}
	}
`;

const signInWithCodeMutation = /* GraphQL */ `
	mutation SignInWithCode($email: String!, $code: String!) {
		signInWithCode(email: $email, code: $code) {
			__typename
			... on SignedIn {
				sessionToken
			}
			... on SignInCodeRefused {
				message
			}
		}
	}
`;

const viewerQuery = /* GraphQL */ `
	query Viewer {
		viewer {
			isSignedIn
			isGrower
		}
	}
`;

// The viewer query's answer for the signed-in Grower.
const growerViewerAnswer = { data: { viewer: { isSignedIn: true, isGrower: true } } };

// The viewer query's answer for someone not signed in.
const signedOutViewerAnswer = { data: { viewer: { isSignedIn: false, isGrower: false } } };

// The answer to a code that was refused.
const codeRefusedAnswer = {
	data: {
		signInWithCode: {
			__typename: 'SignInCodeRefused',
			message: 'That code is wrong, used, or expired. Check it, or ask for a new one.',
		},
	},
};

// Returns the 6-digit code in the sign-in email.
const readSignInCode = (signInEmail: Email | undefined) => {
	const [code] = signInEmail?.text.match(/\b\d{6}\b/) ?? [];
	if (!code) {
		throw new Error('The Grower got no sign-in code.');
	}
	return code;
};

// Asks for sign-in as the Grower and returns the 6-digit code from the email it sends.
const requestSignInCodeAsync = async () => {
	await api.queryAsync(requestSignInMutation, { email: api.growerEmail });
	const outboxEmails = await api.readOutboxAsync();
	return readSignInCode(outboxEmails.at(-1));
};

// Sends the code as the phone app does and returns the answer.
const sendSignInCodeAsync = (code: string) =>
	api.queryAsync(signInWithCodeMutation, { email: api.growerEmail, code });

// Signs in as the Grower with a code, as the phone app does, and returns the session's token.
const signInOnPhoneAsync = async () => {
	const code = await requestSignInCodeAsync();
	const result = (await sendSignInCodeAsync(code)) as {
		data: { signInWithCode: { sessionToken: string } };
	};
	return result.data.signInWithCode.sessionToken;
};

// Sends the operation with the session token in an Authorization header, as the phone app does.
const queryOnPhoneAsync = (operation: string, sessionToken: string) =>
	api.queryAsync(operation, undefined, { headers: { authorization: `Bearer ${sessionToken}` } });

// Asks who the viewer is, as the phone app does.
const queryViewerOnPhoneAsync = (sessionToken: string) =>
	queryOnPhoneAsync(viewerQuery, sessionToken);

// Returns the code that the sign-in link in the Grower's latest email carries.
const readSignInLinkCodeAsync = async () => {
	const outboxEmails = await api.readOutboxAsync();
	const signInEmail = outboxEmails.at(-1);
	const [linkUrl] = signInEmail?.text.match(/https?:\/\/\S+/) ?? [];
	const code = linkUrl && new URL(linkUrl).searchParams.get('code');
	if (!code) {
		throw new Error('The Grower got no sign-in link.');
	}
	return code;
};

// The API's sign-in route, which the sign-in link's page posts its code to.
const signInRouteUrl = new URL(signInFromLinkPath, testApiUrl);

/*
 * Presses the Sign in button on the page the Grower's latest sign-in link opens, as a browser does: the button
 * posts the link's code to the API's sign-in route. Returns the route's response.
 */
const pressSignInOnLinkPageAsync = async () => {
	const code = await readSignInLinkCodeAsync();
	return api.fetch(signInRouteUrl, {
		method: 'POST',
		headers: { 'content-type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams({ code }).toString(),
	});
};

// Returns the session cookie a response sets, in the form a browser sends it back.
const readSessionCookie = (response: Response) => {
	const [sessionSetCookie] = response.headers.getSetCookie();
	const [sessionCookie] = sessionSetCookie?.split(';') ?? [];
	return sessionCookie;
};

// Asks who the viewer is, sending the session cookie as a browser does.
const queryViewerInBrowserAsync = (sessionCookie: string) =>
	api.queryAsync(viewerQuery, undefined, { headers: { cookie: sessionCookie } });

// The answer to a sign-in request that went through, the same whichever email it named.
const emailSentAnswer = {
	data: {
		requestSignIn: {
			__typename: 'SignInEmailSent',
			message:
				'Check your inbox for a sign-in email. If none arrives in a few minutes, check the email you typed and try again.',
		},
	},
};

describe('requesting sign-in', () => {
	test('for the Grower’s email sends them one email with a sign-in link and a 6-digit code', async () => {
		const result = await api.queryAsync(requestSignInMutation, { email: api.growerEmail });

		expect(result).toEqual(emailSentAnswer);
		const outboxEmails = await api.readOutboxAsync();
		expect(outboxEmails).toHaveLength(1);
		const [signInEmail] = outboxEmails;
		expect(signInEmail.to).toBe(api.growerEmail);
		expect(signInEmail.text).toMatch(/\b\d{6}\b/);
		expect(signInEmail.text).toContain(`${testApiUrl}/sign-in/link?code=`);
	});

	test('for any other email sends nothing and answers the same', async () => {
		const result = await api.queryAsync(requestSignInMutation, {
			email: 'someone.else@example.com',
		});

		expect(result).toEqual(emailSentAnswer);
		expect(await api.readOutboxAsync()).toEqual([]);
	});
});

/*
 * Returns a sender whose first email never finishes sending, such as when Resend hangs, and which keeps every email
 * after it in sentEmails. sendingStarted settles once the first email has been handed to it.
 */
const createSenderThatHangsOnFirstEmail = () => {
	let markSendingStarted = () => {};
	const sendingStarted = new Promise<void>((resolve) => {
		markSendingStarted = resolve;
	});
	let hasHung = false;
	const sentEmails: Email[] = [];
	const sendAsync: EmailSender = async (email) => {
		if (!hasHung) {
			hasHung = true;
			markSendingStarted();
			return new Promise<void>(() => {});
		}
		sentEmails.push(email);
	};
	return { sendAsync, sendingStarted, sentEmails };
};

describe('requesting sign-in for the Grower’s email', () => {
	test('is answered without waiting for the email to finish sending', async () => {
		const { sendAsync, sendingStarted } = createSenderThatHangsOnFirstEmail();
		const stalledApi = await startTestApiAsync({ sendEmailAsync: sendAsync });
		try {
			const result = await stalledApi.queryAsync(requestSignInMutation, {
				email: stalledApi.growerEmail,
			});

			expect(result).toEqual(emailSentAnswer);
		} finally {
			// The code is stored before sending starts, so the database can go once sending has started.
			await sendingStarted;
			await stalledApi.stopAsync();
		}
	});

	test('still emails the next code 10 seconds after an email that never finishes sending', async () => {
		const { sendAsync, sendingStarted, sentEmails } = createSenderThatHangsOnFirstEmail();
		const hangingApi = await startTestApiAsync({ sendEmailAsync: sendAsync });
		vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: testStartTime });
		// The hung email's failure is logged, by Better Auth, which the test expects instead of failing on.
		const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
		try {
			await hangingApi.queryAsync(requestSignInMutation, { email: hangingApi.growerEmail });
			await sendingStarted;
			await hangingApi.queryAsync(requestSignInMutation, { email: hangingApi.growerEmail });

			const sendTimeLimitMilliseconds = 10_000;
			await vi.advanceTimersByTimeAsync(sendTimeLimitMilliseconds);
			// Reading the outbox waits for the sending that requests started, whatever the outbox holds.
			await hangingApi.readOutboxAsync();

			expect(sentEmails).toHaveLength(1);
			expect(consoleError).toHaveBeenCalledWith(
				expect.stringContaining('Failed to run background task'),
				new Error('Sending took longer than 10 seconds.'),
			);
		} finally {
			consoleError.mockRestore();
			await hangingApi.stopAsync();
		}
	});

	test('several times at once, as a quick run of taps does, emails every one', async () => {
		/*
		 * Overlapping requests lost an email only now and then, so the burst is repeated, each a day after the last to
		 * stay within the rate limits.
		 */
		const burstCount = 20;
		const requestsPerBurst = 5;
		for (let burst = 1; burst <= burstCount; burst += 1) {
			await startNextDayAsync();
			const requests = Array.from({ length: requestsPerBurst }, () =>
				api.queryAsync(requestSignInMutation, { email: api.growerEmail }),
			);

			await Promise.all(requests);

			expect(await api.readOutboxAsync(), `burst ${burst}`).toHaveLength(requestsPerBurst);
		}
	});

	test('several times at once leaves only the code in the last email working', async () => {
		const requestCount = 5;
		const requests = Array.from({ length: requestCount }, () =>
			api.queryAsync(requestSignInMutation, { email: api.growerEmail }),
		);
		await Promise.all(requests);
		const outboxEmails = await api.readOutboxAsync();
		const firstCode = readSignInCode(outboxEmails.at(0));
		const lastCode = readSignInCode(outboxEmails.at(-1));

		const firstCodeResult = await sendSignInCodeAsync(firstCode);
		const lastCodeResult = await sendSignInCodeAsync(lastCode);

		expect(firstCodeResult).toEqual(codeRefusedAnswer);
		expect(lastCodeResult).toMatchObject({
			data: { signInWithCode: { __typename: 'SignedIn' } },
		});
	});
});

describe('requesting sign-in too often', () => {
	const fifteenMinutesInMilliseconds = 15 * 60 * 1000;

	// The answer to a sign-in request past the limits.
	const requestRefusedAnswer = {
		data: {
			requestSignIn: {
				__typename: 'SignInRequestRefused',
				message: 'Too many sign-in requests. Wait 15 minutes, then try again.',
			},
		},
	};

	// Asks for sign-in for the email, from the IP address, and returns the answer.
	const requestSignInFromAsync = (email: string, ipAddress: string) =>
		api.queryAsync(
			requestSignInMutation,
			{ email },
			{ headers: { 'x-forwarded-for': ipAddress } },
		);

	test('for one email is refused after 5 requests, without sending', async () => {
		const allowedRequestCount = 5;
		for (let requestNumber = 1; requestNumber <= allowedRequestCount; requestNumber += 1) {
			await requestSignInFromAsync(api.growerEmail, `203.0.113.${requestNumber}`);
		}

		const result = await requestSignInFromAsync(api.growerEmail, '203.0.113.99');

		expect(result).toEqual(requestRefusedAnswer);
		expect(await api.readOutboxAsync()).toHaveLength(allowedRequestCount);
	});

	test('from one IP address is refused after 20 requests, without sending', async () => {
		const sharedIpAddress = '198.51.100.7';
		const allowedRequestCount = 20;
		for (let requestNumber = 1; requestNumber <= allowedRequestCount; requestNumber += 1) {
			await requestSignInFromAsync(`friend${requestNumber}@example.com`, sharedIpAddress);
		}

		const result = await requestSignInFromAsync(api.growerEmail, sharedIpAddress);

		expect(result).toEqual(requestRefusedAnswer);
		expect(await api.readOutboxAsync()).toEqual([]);
	});

	test('for one email is refused after 20 requests in a day, even spread out, without sending', async () => {
		const windowCount = 4;
		const requestsPerWindow = 5;
		const ipAddress = '203.0.113.60';
		for (let windowNumber = 1; windowNumber <= windowCount; windowNumber += 1) {
			for (let requestNumber = 1; requestNumber <= requestsPerWindow; requestNumber += 1) {
				await requestSignInFromAsync(api.growerEmail, ipAddress);
			}
			vi.setSystemTime(Date.now() + fifteenMinutesInMilliseconds);
		}

		const result = await requestSignInFromAsync(api.growerEmail, ipAddress);

		expect(result).toEqual({
			data: {
				requestSignIn: {
					__typename: 'SignInRequestRefused',
					message: 'Too many sign-in requests today. Try again tomorrow.',
				},
			},
		});
		expect(await api.readOutboxAsync()).toHaveLength(windowCount * requestsPerWindow);
	});

	test('is allowed again 15 minutes later', async () => {
		const allowedRequestCount = 5;
		for (let requestNumber = 1; requestNumber <= allowedRequestCount + 1; requestNumber += 1) {
			await requestSignInFromAsync(api.growerEmail, '203.0.113.50');
		}
		vi.setSystemTime(Date.now() + fifteenMinutesInMilliseconds);

		const result = await requestSignInFromAsync(api.growerEmail, '203.0.113.50');

		expect(result).toEqual(emailSentAnswer);
	});

	test('in a quick burst doesn’t use up the day, as only the requests that email a code count', async () => {
		const burstRequestCount = 21;
		const ipAddresses = ['203.0.113.70', '203.0.113.71'];
		for (let requestNumber = 1; requestNumber <= burstRequestCount; requestNumber += 1) {
			const ipAddress = ipAddresses[requestNumber % ipAddresses.length];
			await requestSignInFromAsync(api.growerEmail, ipAddress);
		}
		vi.setSystemTime(Date.now() + fifteenMinutesInMilliseconds);

		const result = await requestSignInFromAsync(api.growerEmail, '203.0.113.72');

		expect(result).toEqual(emailSentAnswer);
	});
});

describe('signing in with a code', () => {
	test('gives the phone a session in which the viewer is the Grower', async () => {
		const sessionToken = await signInOnPhoneAsync();

		const result = await queryViewerOnPhoneAsync(sessionToken);

		expect(result).toEqual(growerViewerAnswer);
	});

	test('refuses a wrong code', async () => {
		const code = await requestSignInCodeAsync();
		const wrongCode = code === '000000' ? '111111' : '000000';

		const result = await sendSignInCodeAsync(wrongCode);

		expect(result).toEqual(codeRefusedAnswer);
	});

	test('refuses a code already used', async () => {
		const code = await requestSignInCodeAsync();
		await sendSignInCodeAsync(code);

		const result = await sendSignInCodeAsync(code);

		expect(result).toEqual(codeRefusedAnswer);
	});

	test('refuses a code once 10 minutes have passed', async () => {
		const code = await requestSignInCodeAsync();
		const elevenMinutesInMilliseconds = 11 * 60 * 1000;
		vi.setSystemTime(Date.now() + elevenMinutesInMilliseconds);

		const result = await sendSignInCodeAsync(code);

		expect(result).toEqual(codeRefusedAnswer);
	});
});

describe('pressing Sign in on the sign-in link’s page', () => {
	test('signs the browser in with a session cookie and opens the home page', async () => {
		await requestSignInCodeAsync();

		const response = await pressSignInOnLinkPageAsync();

		expect(response.status).toBe(303);
		expect(response.headers.get('location')).toBe(`${testApiUrl}/`);
		const sessionCookie = readSessionCookie(response);
		expect(await queryViewerInBrowserAsync(sessionCookie)).toEqual(growerViewerAnswer);
	});

	test('a second time signs nobody in and opens the sign-in page, which says the link expired', async () => {
		await requestSignInCodeAsync();
		await pressSignInOnLinkPageAsync();

		const response = await pressSignInOnLinkPageAsync();

		expect(response.headers.get('location')).toBe(`${testApiUrl}/sign-in?link=expired`);
		expect(response.headers.getSetCookie()).toEqual([]);
	});

	test('still works after something opened the sign-in route without pressing, as an email scanner might', async () => {
		await requestSignInCodeAsync();
		const code = await readSignInLinkCodeAsync();
		const routeOpenedWithCode = new URL(signInRouteUrl);
		routeOpenedWithCode.searchParams.set('code', code);
		const scannerResponse = await api.fetch(routeOpenedWithCode);

		const response = await pressSignInOnLinkPageAsync();

		expect(scannerResponse.status).toBe(405);
		expect(response.headers.get('location')).toBe(`${testApiUrl}/`);
	});
});

describe('a session', () => {
	// Moves the tests' clock to the given number of days after the test started.
	const moveToDay = (dayNumber: number) => {
		vi.setSystemTime(testStartTime + dayNumber * dayMilliseconds);
	};

	test('used on day 89 is still valid on day 170', async () => {
		const sessionToken = await signInOnPhoneAsync();
		moveToDay(89);
		await queryViewerOnPhoneAsync(sessionToken);
		moveToDay(170);

		const result = await queryViewerOnPhoneAsync(sessionToken);

		expect(result).toEqual(growerViewerAnswer);
	});

	test('left unused for 90 days is refused', async () => {
		const sessionToken = await signInOnPhoneAsync();
		moveToDay(90);
		const oneMinuteInMilliseconds = 60 * 1000;
		vi.setSystemTime(Date.now() + oneMinuteInMilliseconds);

		const result = await queryViewerOnPhoneAsync(sessionToken);

		expect(result).toEqual(signedOutViewerAnswer);
	});
});

describe('a session, once AUTH_SECRET is changed,', () => {
	test('is refused on the phone', async () => {
		const sessionToken = await signInOnPhoneAsync();
		api.changeAuthSecret();

		const result = await queryViewerOnPhoneAsync(sessionToken);

		expect(result).toEqual(signedOutViewerAnswer);
	});

	test('is refused in the browser', async () => {
		await requestSignInCodeAsync();
		const response = await pressSignInOnLinkPageAsync();
		const sessionCookie = readSessionCookie(response);
		api.changeAuthSecret();

		const result = await queryViewerInBrowserAsync(sessionCookie);

		expect(result).toEqual(signedOutViewerAnswer);
	});
});

test('a phone’s session token without its signature, as the database stores it, is refused', async () => {
	const sessionToken = await signInOnPhoneAsync();
	const [unsignedToken] = sessionToken.split('.');

	const result = await queryViewerOnPhoneAsync(unsignedToken);

	expect(result).toEqual(signedOutViewerAnswer);
});

describe('signing out', () => {
	const signOutMutation = /* GraphQL */ `
		mutation SignOut {
			signOut {
				isSignedIn
			}
		}
	`;

	test('ends the phone’s session', async () => {
		const sessionToken = await signInOnPhoneAsync();
		await queryOnPhoneAsync(signOutMutation, sessionToken);

		const result = await queryViewerOnPhoneAsync(sessionToken);

		expect(result).toEqual(signedOutViewerAnswer);
	});

	test('without a session is refused, as every operation but signing in is', async () => {
		const result = await api.queryAsync(signOutMutation);

		expect(result).toEqual({
			data: null,
			errors: [
				expect.objectContaining({
					message: 'Sign in as the Grower first.',
					extensions: { code: 'UNAUTHENTICATED' },
				}),
			],
		});
	});
});
