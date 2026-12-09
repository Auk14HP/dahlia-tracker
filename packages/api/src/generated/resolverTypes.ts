import type { GraphQLResolveInfo } from 'graphql';
import type { Context } from '../context.ts';
export type Maybe<T> = T | null;
export type InputMaybe<T> = Maybe<T>;
export type RequireFields<T, K extends keyof T> = Omit<T, K> & { [P in K]-?: NonNullable<T[P]> };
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



export type ResolverTypeWrapper<T> = Promise<T> | T;


export type ResolverWithResolve<TResult, TParent, TContext, TArgs> = {
  resolve: ResolverFn<TResult, TParent, TContext, TArgs>;
};
export type Resolver<TResult, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>, TArgs = Record<PropertyKey, never>> = ResolverFn<TResult, TParent, TContext, TArgs> | ResolverWithResolve<TResult, TParent, TContext, TArgs>;

export type ResolverFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => Promise<TResult> | TResult;

export type SubscriptionSubscribeFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => AsyncIterable<TResult> | Promise<AsyncIterable<TResult>>;

export type SubscriptionResolveFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => TResult | Promise<TResult>;

export interface SubscriptionSubscriberObject<TResult, TKey extends string, TParent, TContext, TArgs> {
  subscribe: SubscriptionSubscribeFn<{ [key in TKey]: TResult }, TParent, TContext, TArgs>;
  resolve?: SubscriptionResolveFn<TResult, { [key in TKey]: TResult }, TContext, TArgs>;
}

export interface SubscriptionResolverObject<TResult, TParent, TContext, TArgs> {
  subscribe: SubscriptionSubscribeFn<any, TParent, TContext, TArgs>;
  resolve: SubscriptionResolveFn<TResult, any, TContext, TArgs>;
}

export type SubscriptionObject<TResult, TKey extends string, TParent, TContext, TArgs> =
  | SubscriptionSubscriberObject<TResult, TKey, TParent, TContext, TArgs>
  | SubscriptionResolverObject<TResult, TParent, TContext, TArgs>;

export type SubscriptionResolver<TResult, TKey extends string, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>, TArgs = Record<PropertyKey, never>> =
  | ((...args: any[]) => SubscriptionObject<TResult, TKey, TParent, TContext, TArgs>)
  | SubscriptionObject<TResult, TKey, TParent, TContext, TArgs>;

export type TypeResolveFn<TTypes, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>> = (
  parent: TParent,
  context: TContext,
  info: GraphQLResolveInfo
) => Maybe<TTypes> | Promise<Maybe<TTypes>>;

export type IsTypeOfResolverFn<T = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>> = (obj: T, context: TContext, info: GraphQLResolveInfo) => boolean | Promise<boolean>;

export type NextResolverFn<T> = () => Promise<T>;

export type DirectiveResolverFn<TResult = Record<PropertyKey, never>, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>, TArgs = Record<PropertyKey, never>> = (
  next: NextResolverFn<TResult>,
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => TResult | Promise<TResult>;



/** Mapping of union types */
export type ResolversUnionTypes<_RefType extends Record<string, unknown>> = {
  RequestSignInResult:
    | ( SignInEmailSent )
    | ( SignInRequestRefused )
  ;
  SignInWithCodeResult:
    | ( SignInCodeRefused )
    | ( SignedIn )
  ;
};


/** Mapping between all available schema types and the resolvers types */
export type ResolversTypes = {
  Boolean: ResolverTypeWrapper<Scalars['Boolean']['output']>;
  Mutation: ResolverTypeWrapper<Record<PropertyKey, never>>;
  Query: ResolverTypeWrapper<Record<PropertyKey, never>>;
  RequestSignInResult: ResolverTypeWrapper<ResolversUnionTypes<ResolversTypes>['RequestSignInResult']>;
  SignInCodeRefused: ResolverTypeWrapper<SignInCodeRefused>;
  SignInEmailSent: ResolverTypeWrapper<SignInEmailSent>;
  SignInRequestRefused: ResolverTypeWrapper<SignInRequestRefused>;
  SignInWithCodeResult: ResolverTypeWrapper<ResolversUnionTypes<ResolversTypes>['SignInWithCodeResult']>;
  SignedIn: ResolverTypeWrapper<SignedIn>;
  String: ResolverTypeWrapper<Scalars['String']['output']>;
  Viewer: ResolverTypeWrapper<Viewer>;
};

/** Mapping between all available schema types and the resolvers parents */
export type ResolversParentTypes = {
  Boolean: Scalars['Boolean']['output'];
  Mutation: Record<PropertyKey, never>;
  Query: Record<PropertyKey, never>;
  RequestSignInResult: ResolversUnionTypes<ResolversParentTypes>['RequestSignInResult'];
  SignInCodeRefused: SignInCodeRefused;
  SignInEmailSent: SignInEmailSent;
  SignInRequestRefused: SignInRequestRefused;
  SignInWithCodeResult: ResolversUnionTypes<ResolversParentTypes>['SignInWithCodeResult'];
  SignedIn: SignedIn;
  String: Scalars['String']['output'];
  Viewer: Viewer;
};

export type MutationResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Mutation'] = ResolversParentTypes['Mutation']> = {
  requestSignIn?: Resolver<ResolversTypes['RequestSignInResult'], ParentType, ContextType, RequireFields<MutationRequestSignInArgs, 'email'>>;
  signInWithCode?: Resolver<ResolversTypes['SignInWithCodeResult'], ParentType, ContextType, RequireFields<MutationSignInWithCodeArgs, 'code' | 'email'>>;
  signOut?: Resolver<ResolversTypes['Viewer'], ParentType, ContextType>;
};

export type QueryResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Query'] = ResolversParentTypes['Query']> = {
  viewer?: Resolver<ResolversTypes['Viewer'], ParentType, ContextType>;
};

export type RequestSignInResultResolvers<ContextType = Context, ParentType extends ResolversParentTypes['RequestSignInResult'] = ResolversParentTypes['RequestSignInResult']> = {
  __resolveType: TypeResolveFn<'SignInEmailSent' | 'SignInRequestRefused', ParentType, ContextType>;
};

export type SignInCodeRefusedResolvers<ContextType = Context, ParentType extends ResolversParentTypes['SignInCodeRefused'] = ResolversParentTypes['SignInCodeRefused']> = {
  message?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
};

export type SignInEmailSentResolvers<ContextType = Context, ParentType extends ResolversParentTypes['SignInEmailSent'] = ResolversParentTypes['SignInEmailSent']> = {
  message?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
};

export type SignInRequestRefusedResolvers<ContextType = Context, ParentType extends ResolversParentTypes['SignInRequestRefused'] = ResolversParentTypes['SignInRequestRefused']> = {
  message?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
};

export type SignInWithCodeResultResolvers<ContextType = Context, ParentType extends ResolversParentTypes['SignInWithCodeResult'] = ResolversParentTypes['SignInWithCodeResult']> = {
  __resolveType: TypeResolveFn<'SignInCodeRefused' | 'SignedIn', ParentType, ContextType>;
};

export type SignedInResolvers<ContextType = Context, ParentType extends ResolversParentTypes['SignedIn'] = ResolversParentTypes['SignedIn']> = {
  sessionToken?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  viewer?: Resolver<ResolversTypes['Viewer'], ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
};

export type ViewerResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Viewer'] = ResolversParentTypes['Viewer']> = {
  isGrower?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  isSignedIn?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
};

export type Resolvers<ContextType = Context> = {
  Mutation?: MutationResolvers<ContextType>;
  Query?: QueryResolvers<ContextType>;
  RequestSignInResult?: RequestSignInResultResolvers<ContextType>;
  SignInCodeRefused?: SignInCodeRefusedResolvers<ContextType>;
  SignInEmailSent?: SignInEmailSentResolvers<ContextType>;
  SignInRequestRefused?: SignInRequestRefusedResolvers<ContextType>;
  SignInWithCodeResult?: SignInWithCodeResultResolvers<ContextType>;
  SignedIn?: SignedInResolvers<ContextType>;
  Viewer?: ViewerResolvers<ContextType>;
};

