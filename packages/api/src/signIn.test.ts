import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { startTestApi, testApiUrl, type TestApi } from './testing.ts';

let api: TestApi;

beforeAll(async () => {
	api = await startTestApi();
});

/*
 * Each test starts an hour after the one before it, on a clock only the tests move, so the counts that rate-limit
 * sign-in requests start again from zero, and earlier tests' codes have expired.
 */
let testStartTime = new Date('2027-03-01T08:00:00Z').getTime();
const hourMilliseconds = 60 * 60 * 1000;
beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'] });
	testStartTime += hourMilliseconds;
	vi.setSystemTime(testStartTime);
	api.outbox.length = 0;
});

afterEach(() => {
	vi.useRealTimers();
});

// Stops the API if beforeAll started it. When Postgres isn't running it didn't, and that failure is the one to report.
afterAll(async () => {
	await api?.stop();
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

// Asks for sign-in as the Grower and returns the 6-digit code from the email it sends.
const requestSignInCode = async () => {
	await api.query(requestSignInMutation, { email: api.growerEmail });
	const signInEmail = api.outbox.at(-1);
	const [code] = signInEmail?.text.match(/\b\d{6}\b/) ?? [];
	if (!code) {
		throw new Error('The Grower got no sign-in code.');
	}
	return code;
};

// Sends the code as the phone app does and returns the answer.
const sendSignInCode = (code: string) =>
	api.query(signInWithCodeMutation, { email: api.growerEmail, code });

// Signs in as the Grower with a code, as the phone app does, and returns the session's token.
const signInOnPhone = async () => {
	const code = await requestSignInCode();
	const result = (await sendSignInCode(code)) as {
		data: { signInWithCode: { sessionToken: string } };
	};
	return result.data.signInWithCode.sessionToken;
};

// Asks who the viewer is, sending the session token as the phone app does.
const queryViewerOnPhone = (sessionToken: string) =>
	api.query(viewerQuery, undefined, { headers: { authorization: `Bearer ${sessionToken}` } });

// Opens the sign-in link from the Grower's latest email, as a browser does, and returns the response.
const openSignInLink = () => {
	const signInEmail = api.outbox.at(-1);
	const [linkUrl] = signInEmail?.text.match(/https?:\/\/\S+/) ?? [];
	if (!linkUrl) {
		throw new Error('The Grower got no sign-in link.');
	}
	return api.fetch(linkUrl);
};

// Returns the session cookie a response sets, in the form a browser sends it back.
const readSessionCookie = (response: Response) => {
	const [sessionSetCookie] = response.headers.getSetCookie();
	const [sessionCookie] = sessionSetCookie?.split(';') ?? [];
	return sessionCookie;
};

// Asks who the viewer is, sending the session cookie as a browser does.
const queryViewerInBrowser = (sessionCookie: string) =>
	api.query(viewerQuery, undefined, { headers: { cookie: sessionCookie } });

// The answer to a sign-in request that went through, the same whichever email it named.
const emailSentAnswer = {
	data: {
		requestSignIn: {
			__typename: 'SignInEmailSent',
			message: 'Check your inbox for a sign-in email.',
		},
	},
};

describe('requesting sign-in', () => {
	test('for the Grower’s email sends them one email with a sign-in link and a 6-digit code', async () => {
		const result = await api.query(requestSignInMutation, { email: api.growerEmail });

		expect(result).toEqual(emailSentAnswer);
		expect(api.outbox).toHaveLength(1);
		const [signInEmail] = api.outbox;
		expect(signInEmail.to).toBe(api.growerEmail);
		expect(signInEmail.text).toMatch(/\b\d{6}\b/);
		expect(signInEmail.text).toContain(`${testApiUrl}/api/sign-in/link?code=`);
	});

	test('for any other email sends nothing and answers the same', async () => {
		const result = await api.query(requestSignInMutation, {
			email: 'someone.else@example.com',
		});

		expect(result).toEqual(emailSentAnswer);
		expect(api.outbox).toEqual([]);
	});
});

describe('requesting sign-in too often', () => {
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
	const requestSignInFrom = (email: string, ipAddress: string) =>
		api.query(requestSignInMutation, { email }, { headers: { 'x-forwarded-for': ipAddress } });

	test('for one email is refused after 5 requests, without sending', async () => {
		const allowedRequestCount = 5;
		for (let requestNumber = 1; requestNumber <= allowedRequestCount; requestNumber += 1) {
			await requestSignInFrom(api.growerEmail, `203.0.113.${requestNumber}`);
		}

		const result = await requestSignInFrom(api.growerEmail, '203.0.113.99');

		expect(result).toEqual(requestRefusedAnswer);
		expect(api.outbox).toHaveLength(allowedRequestCount);
	});

	test('from one IP address is refused after 20 requests, without sending', async () => {
		const sharedIpAddress = '198.51.100.7';
		const allowedRequestCount = 20;
		for (let requestNumber = 1; requestNumber <= allowedRequestCount; requestNumber += 1) {
			await requestSignInFrom(`friend${requestNumber}@example.com`, sharedIpAddress);
		}

		const result = await requestSignInFrom(api.growerEmail, sharedIpAddress);

		expect(result).toEqual(requestRefusedAnswer);
		expect(api.outbox).toEqual([]);
	});

	test('is allowed again 15 minutes later', async () => {
		const allowedRequestCount = 5;
		for (let requestNumber = 1; requestNumber <= allowedRequestCount + 1; requestNumber += 1) {
			await requestSignInFrom(api.growerEmail, '203.0.113.50');
		}
		const fifteenMinutes = 15 * 60 * 1000;
		vi.setSystemTime(Date.now() + fifteenMinutes);

		const result = await requestSignInFrom(api.growerEmail, '203.0.113.50');

		expect(result).toEqual(emailSentAnswer);
	});
});

describe('signing in with a code', () => {
	test('gives the phone a session in which the viewer is the Grower', async () => {
		const sessionToken = await signInOnPhone();

		const result = await queryViewerOnPhone(sessionToken);

		expect(result).toEqual(growerViewerAnswer);
	});

	test('refuses a wrong code', async () => {
		const code = await requestSignInCode();
		const wrongCode = code === '000000' ? '111111' : '000000';

		const result = await sendSignInCode(wrongCode);

		expect(result).toEqual(codeRefusedAnswer);
	});

	test('refuses a code already used', async () => {
		const code = await requestSignInCode();
		await sendSignInCode(code);

		const result = await sendSignInCode(code);

		expect(result).toEqual(codeRefusedAnswer);
	});

	test('refuses a code once 10 minutes have passed', async () => {
		const code = await requestSignInCode();
		const elevenMinutes = 11 * 60 * 1000;
		vi.setSystemTime(Date.now() + elevenMinutes);

		const result = await sendSignInCode(code);

		expect(result).toEqual(codeRefusedAnswer);
	});
});

describe('opening the sign-in link', () => {
	test('signs the browser in with a session cookie and opens the home page', async () => {
		await requestSignInCode();

		const response = await openSignInLink();

		expect(response.status).toBe(303);
		expect(response.headers.get('location')).toBe(`${testApiUrl}/`);
		const sessionCookie = readSessionCookie(response);
		expect(await queryViewerInBrowser(sessionCookie)).toEqual(growerViewerAnswer);
	});

	test('a second time signs nobody in and opens the sign-in page, which says the link expired', async () => {
		await requestSignInCode();
		await openSignInLink();

		const response = await openSignInLink();

		expect(response.headers.get('location')).toBe(`${testApiUrl}/sign-in?link=expired`);
		expect(response.headers.getSetCookie()).toEqual([]);
	});
});

describe('a session', () => {
	const dayMilliseconds = 24 * 60 * 60 * 1000;

	// Moves the tests' clock to the given number of days after the test started.
	const moveToDay = (dayNumber: number) => {
		vi.setSystemTime(testStartTime + dayNumber * dayMilliseconds);
	};

	test('used on day 89 is still valid on day 170', async () => {
		const sessionToken = await signInOnPhone();
		moveToDay(89);
		await queryViewerOnPhone(sessionToken);
		moveToDay(170);

		const result = await queryViewerOnPhone(sessionToken);

		expect(result).toEqual(growerViewerAnswer);
	});

	test('left unused for 90 days is refused', async () => {
		const sessionToken = await signInOnPhone();
		moveToDay(90);
		const oneMinute = 60 * 1000;
		vi.setSystemTime(Date.now() + oneMinute);

		const result = await queryViewerOnPhone(sessionToken);

		expect(result).toEqual(signedOutViewerAnswer);
	});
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
		const sessionToken = await signInOnPhone();
		await api.query(signOutMutation, undefined, {
			headers: { authorization: `Bearer ${sessionToken}` },
		});

		const result = await queryViewerOnPhone(sessionToken);

		expect(result).toEqual(signedOutViewerAnswer);
	});

	test('without a session is refused, as every operation but signing in is', async () => {
		const result = await api.query(signOutMutation);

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
