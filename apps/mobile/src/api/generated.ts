/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
import { baseApi } from './baseApi';
export type Maybe<T> = T | null;
export type InputMaybe<T> = Maybe<T>;
/** All built-in and custom scalars, mapped to their actual values */
export type Scalars = {
  ID: { input: string; output: string; }
  String: { input: string; output: string; }
  Boolean: { input: boolean; output: boolean; }
  Int: { input: number; output: number; }
  Float: { input: number; output: number; }
};

export type Mutation = {
  __typename?: 'Mutation';
  /**
   * Asks for a sign-in email. If the email is the Grower's, it gets a 6-digit code for the phone app and a link
   * that signs in a browser. The answer is the same whichever email it names.
   */
  requestSignIn: RequestSignInResult;
  /** Exchanges the code from a sign-in email for a session, for the phone app. */
  signInWithCode: SignInWithCodeResult;
  /** Ends the request's session. Returns who the request comes from afterwards. */
  signOut: Viewer;
};


export type MutationRequestSignInArgs = {
  email: Scalars['String']['input'];
};


export type MutationSignInWithCodeArgs = {
  code: Scalars['String']['input'];
  email: Scalars['String']['input'];
};

export type Query = {
  __typename?: 'Query';
  /** Who is making the request. */
  viewer: Viewer;
};

export type RequestSignInResult = SignInEmailSent | SignInRequestRefused;

/** The code was wrong, already used, or expired, or the email isn't the Grower's. */
export type SignInCodeRefused = {
  __typename?: 'SignInCodeRefused';
  /** Why, in a sentence to show beside the code field. */
  message: Scalars['String']['output'];
};

/** The request went through: if the email is the Grower's, the sign-in email is on its way. */
export type SignInEmailSent = {
  __typename?: 'SignInEmailSent';
  /** What to tell whoever asked. */
  message: Scalars['String']['output'];
};

/** Too many sign-in requests came from this email or this network lately, so nothing was sent. */
export type SignInRequestRefused = {
  __typename?: 'SignInRequestRefused';
  /** Why, in a sentence to show beside the email field. */
  message: Scalars['String']['output'];
};

export type SignInWithCodeResult = SignInCodeRefused | SignedIn;

/** The code was right: the phone app is signed in as the Grower. */
export type SignedIn = {
  __typename?: 'SignedIn';
  /**
   * The session's token. The phone app sends it in an Authorization header ("Bearer <token>") with every request.
   * It stays valid until 90 days after it was last used, or until sign-out.
   */
  sessionToken: Scalars['String']['output'];
  /** Who the session belongs to. */
  viewer: Viewer;
};

/** Whoever is making a request: the Grower once signed in, or anyone else. */
export type Viewer = {
  __typename?: 'Viewer';
  /** Whether the request comes from the Grower, signed in. */
  isGrower: Scalars['Boolean']['output'];
  /** Whether the request comes from someone signed in. */
  isSignedIn: Scalars['Boolean']['output'];
};

export type SignOutMutationVariables = Exact<{ [key: string]: never; }>;


export type SignOutMutation = { signOut: { isSignedIn: boolean } };

export type RequestSignInMutationVariables = Exact<{
  email: string;
}>;


export type RequestSignInMutation = { requestSignIn:
    | { __typename: 'SignInEmailSent', message: string }
    | { __typename: 'SignInRequestRefused', message: string }
   };

export type SignInWithCodeMutationVariables = Exact<{
  email: string;
  code: string;
}>;


export type SignInWithCodeMutation = { signInWithCode:
    | { __typename: 'SignInCodeRefused', message: string }
    | { __typename: 'SignedIn', sessionToken: string }
   };

export type ViewerQueryVariables = Exact<{ [key: string]: never; }>;


export type ViewerQuery = { viewer: { isSignedIn: boolean, isGrower: boolean } };

export class TypedDocumentString<TResult, TVariables>
  extends String
  implements DocumentTypeDecoration<TResult, TVariables>
{
  __apiType?: NonNullable<DocumentTypeDecoration<TResult, TVariables>['__apiType']>;
  private value: string;
  public __meta__?: Record<string, any> | undefined;

  constructor(value: string, __meta__?: Record<string, any> | undefined) {
    super(value);
    this.value = value;
    this.__meta__ = __meta__;
  }

  override toString(): string & DocumentTypeDecoration<TResult, TVariables> {
    return this.value;
  }
}

export const SignOutDocument = new TypedDocumentString(`
    mutation SignOut {
  signOut {
    isSignedIn
  }
}
    `);
export const RequestSignInDocument = new TypedDocumentString(`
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
    `);
export const SignInWithCodeDocument = new TypedDocumentString(`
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
    `);
export const ViewerDocument = new TypedDocumentString(`
    query Viewer {
  viewer {
    isSignedIn
    isGrower
  }
}
    `);

const injectedRtkApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    SignOut: build.mutation<SignOutMutation, SignOutMutationVariables | void>({
      query: (variables) => ({ document: SignOutDocument as unknown as string, variables })
    }),
    RequestSignIn: build.mutation<RequestSignInMutation, RequestSignInMutationVariables>({
      query: (variables) => ({ document: RequestSignInDocument as unknown as string, variables })
    }),
    SignInWithCode: build.mutation<SignInWithCodeMutation, SignInWithCodeMutationVariables>({
      query: (variables) => ({ document: SignInWithCodeDocument as unknown as string, variables })
    }),
    Viewer: build.query<ViewerQuery, ViewerQueryVariables | void>({
      query: (variables) => ({ document: ViewerDocument as unknown as string, variables })
    }),
  }),
});

export { injectedRtkApi as api };
export const { useSignOutMutation, useRequestSignInMutation, useSignInWithCodeMutation, useViewerQuery, useLazyViewerQuery } = injectedRtkApi;

