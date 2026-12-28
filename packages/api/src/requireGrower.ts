import { defaultFieldResolver, GraphQLError, type GraphQLSchema } from 'graphql';
import type { Context } from './context.ts';

/*
 * Makes every query and mutation refuse a request that isn't from the signed-in Grower, except those named as
 * public. A field added later is refused until it is named here, so nothing is left open by forgetting.
 */
export const requireGrowerExcept = (schema: GraphQLSchema, publicFieldNames: string[]) => {
	const rootTypes = [
		schema.getQueryType(),
		schema.getMutationType(),
		schema.getSubscriptionType(),
	];
	for (const rootType of rootTypes) {
		const fields = Object.values(rootType?.getFields() ?? {});
		const privateFields = fields.filter((field) => !publicFieldNames.includes(field.name));
		for (const field of privateFields) {
			const resolve = field.resolve ?? defaultFieldResolver;
			field.resolve = (source, args, context: Context, info) => {
				if (!context.viewer.isGrower) {
					throw new GraphQLError('Sign in as the Grower first.', {
						extensions: { code: 'UNAUTHENTICATED' },
					});
				}
				return resolve(source, args, context, info);
			};
		}
	}
};
