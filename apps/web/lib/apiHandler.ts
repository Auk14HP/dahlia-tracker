/*
 * The API package's request handler, set up from this deployment's environment variables (README.md, Production).
 * The routes under app/api and the pages that ask who is signed in all reach the API, and so the database, only
 * through it (ADR-0003).
 */
import {
	createConsoleSender,
	createRequestHandler,
	createResendSender,
	type RequestHandler,
} from '@dahlia/api';
import { connectToDatabase, readDatabaseUrl } from '@dahlia/db';
import { after } from 'next/server';

// Returns the named environment variable, which must be set.
const readRequiredSetting = (name: string) => {
	const value = process.env[name];
	if (!value) {
		throw new Error(
			`${name} is not set. Locally, copy it from .env.example into .env (see README.md).`,
		);
	}
	return value;
};

/*
 * Returns this deployment's address, which sign-in links point at. Vercel gives production its project's address and
 * each preview its own. Locally it is the Mac's, where a link from the sign-in email opens in its browser.
 */
const findWebUrl = () => {
	if (process.env.VERCEL_ENV === 'production') {
		return `https://${readRequiredSetting('VERCEL_PROJECT_PRODUCTION_URL')}`;
	}
	if (process.env.VERCEL_URL) {
		return `https://${process.env.VERCEL_URL}`;
	}
	return 'http://localhost:3000';
};

/*
 * Returns how sign-in emails are sent: through Resend when AUTH_RESEND_KEY is set, which a deployment requires, or
 * otherwise printed in the terminal running `npm run dev`.
 */
const findEmailSender = (isProduction: boolean) => {
	const resendKey = process.env.AUTH_RESEND_KEY;
	if (resendKey) {
		return createResendSender({ apiKey: resendKey, from: readRequiredSetting('EMAIL_FROM') });
	}
	if (isProduction) {
		throw new Error(
			'AUTH_RESEND_KEY is not set, so the Grower’s sign-in emails can’t be sent.',
		);
	}
	return createConsoleSender();
};

// The API's handler, made on the first request, not at import, because `next build` imports this file without a database.
let handleRequestAsync: RequestHandler | undefined;

// Returns the API's handler, making it on first use.
export const findApiHandler = () => {
	if (!handleRequestAsync) {
		const isProduction = process.env.NODE_ENV === 'production';
		handleRequestAsync = createRequestHandler({
			db: connectToDatabase(readDatabaseUrl()),
			growerEmail: readRequiredSetting('GROWER_EMAIL'),
			authSecret: readRequiredSetting('AUTH_SECRET'),
			sendEmailAsync: findEmailSender(isProduction),
			webUrl: findWebUrl(),
			// Vercel keeps the request's function running until the task is done.
			runAfterResponse: after,
			isProduction,
		});
	}
	return handleRequestAsync;
};
