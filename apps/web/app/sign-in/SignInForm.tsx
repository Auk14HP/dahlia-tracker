'use client';

import { useState, type SubmitEvent } from 'react';

// Where the web app serves the API (@dahlia/api's graphqlPath, not imported so the browser's code leaves the API out).
const graphqlPath = '/api/graphql';

const requestSignInMutation = /* GraphQL */ `
	mutation RequestSignIn($email: String!) {
		requestSignIn(email: $email) {
			... on SignInEmailSent {
				message
			}
			... on SignInRequestRefused {
				message
			}
		}
	}
`;

type RequestSignInBody = {
	data?: { requestSignIn: { message: string } };
};

// Asks the API to email a sign-in link and returns the sentence to show beside the field.
const requestSignInEmailAsync = async (email: string) => {
	const requestBody = JSON.stringify({ query: requestSignInMutation, variables: { email } });
	const response = await fetch(graphqlPath, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: requestBody,
	});
	const body = (await response.json()) as RequestSignInBody;
	return body.data?.requestSignIn.message ?? 'Something went wrong. Try again.';
};

// The email field: the Grower types their email and gets an email with a sign-in link.
export const SignInForm = () => {
	const [email, setEmail] = useState('');
	const [message, setMessage] = useState<string>();

	const handleSubmitAsync = async (event: SubmitEvent<HTMLFormElement>) => {
		event.preventDefault();
		const answer = await requestSignInEmailAsync(email);
		setMessage(answer);
	};

	return (
		<form onSubmit={handleSubmitAsync}>
			<label>
				Email
				<input
					type="email"
					autoComplete="email"
					required
					value={email}
					onChange={(event) => setEmail(event.target.value)}
				/>
			</label>
			<button type="submit">Email me a sign-in link</button>
			{message && <p role="status">{message}</p>}
		</form>
	);
};
