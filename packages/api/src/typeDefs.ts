/*
 * The GraphQL schema: the contract between the API and both apps. `npm run codegen` reads it from here to type
 * the resolvers (src/generated/) and the phone app's hooks (apps/mobile/src/api/generated.ts).
 */
export const typeDefs = /* GraphQL */ `
	type Query {
		"Who is making the request."
		viewer: Viewer!
	}

	type Mutation {
		"""
		Asks for a sign-in email. If the email is the Grower's, it gets a 6-digit code for the phone app and a link
		that signs in a browser. The answer is the same whichever email it names.
		"""
		requestSignIn(email: String!): RequestSignInResult!

		"Exchanges the code from a sign-in email for a session, for the phone app."
		signInWithCode(email: String!, code: String!): SignInWithCodeResult!

		"Ends the request's session. Returns who the request comes from afterwards."
		signOut: Viewer!
	}

	"Whoever is making a request: the Grower once signed in, or anyone else."
	type Viewer {
		"Whether the request comes from someone signed in."
		isSignedIn: Boolean!
		"Whether the request comes from the Grower, signed in."
		isGrower: Boolean!
	}

	union RequestSignInResult = SignInEmailSent | SignInRequestRefused

	"The request went through: if the email is the Grower's, the sign-in email is on its way."
	type SignInEmailSent {
		"What to tell whoever asked."
		message: String!
	}

	"Too many sign-in requests came from this email or this network lately, so nothing was sent."
	type SignInRequestRefused {
		"Why, in a sentence to show beside the email field."
		message: String!
	}

	union SignInWithCodeResult = SignedIn | SignInCodeRefused

	"The code was right: the phone app is signed in as the Grower."
	type SignedIn {
		"""
		The session's token. The phone app sends it in an Authorization header ("Bearer <token>") with every request.
		It stays valid until 90 days after it was last used, or until sign-out.
		"""
		sessionToken: String!
		"Who the session belongs to."
		viewer: Viewer!
	}

	"The code was wrong, already used, or expired, or the email isn't the Grower's."
	type SignInCodeRefused {
		"Why, in a sentence to show beside the code field."
		message: String!
	}
`;
