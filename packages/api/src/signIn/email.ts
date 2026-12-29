/*
 * Sending email. Sign-in hands each email to an EmailSender, so where it goes is the deployment's choice: Resend in
 * production, an outbox in memory in tests, and the console in local development.
 */

// One email, in plain text.
export type Email = {
	to: string;
	subject: string;
	text: string;
};

export type EmailSender = (email: Email) => Promise<void>;

// The address of Resend's API for sending one email.
const resendEmailsUrl = 'https://api.resend.com/emails';

/*
 * How long a call to Resend may take before it is cancelled, so a hung call doesn't stay open, and an email that
 * sign-in has stopped waiting for isn't delivered late with a code already replaced. It matches sign-in's own limit.
 */
const resendTimeLimitMilliseconds = 10_000;

// Returns a sender that sends through Resend, from the given address, with the given API key.
export const createResendSender =
	({ apiKey, from }: { apiKey: string; from: string }): EmailSender =>
	async ({ to, subject, text }) => {
		const requestBody = JSON.stringify({ from, to, subject, text });
		const response = await fetch(resendEmailsUrl, {
			method: 'POST',
			headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
			body: requestBody,
			signal: AbortSignal.timeout(resendTimeLimitMilliseconds),
		});
		if (!response.ok) {
			const reason = await response.text();
			throw new Error(`Resend refused the email (${response.status}): ${reason}`);
		}
	};

// Returns a sender that prints each email on the console, for local development without a Resend key.
export const createConsoleSender =
	(): EmailSender =>
	async ({ to, subject, text }) => {
		console.info(`Email to ${to}: ${subject}\n\n${text}`);
	};

// An outbox: a sender that keeps every email it is given, in order, for tests to read.
export type Outbox = {
	sendAsync: EmailSender;
	emails: Email[];
};

// Returns an empty outbox.
export const createOutbox = (): Outbox => {
	const emails: Email[] = [];
	const sendAsync: EmailSender = async (email) => {
		emails.push(email);
	};
	return { sendAsync, emails };
};
