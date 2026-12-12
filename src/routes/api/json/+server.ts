/**
 * `POST /api/json` — the `@schemd/json` IR bridge, in both directions.
 *
 * Body: `{ direction: 'to-json', source, ...fence }` or
 * `{ direction: 'to-schemd', document }`.
 * Answers `501 unavailable` until `@schemd/json` is published and installed.
 */
import type { RequestHandler } from './$types';
import { handleCompanionRequest } from '#lib/server/companion-route.ts';

export const POST: RequestHandler = ({ request, getClientAddress }) =>
	handleCompanionRequest('json', request, getClientAddress);
