/**
 * `POST /api/layout` — deterministic auto-layout through `@schemd/layout`.
 *
 * Body: `{ source, bounds?: 'auto', width?, height?, title?, labels? }`.
 * Answers `501 unavailable` until `@schemd/layout` is published and installed.
 */
import type { RequestHandler } from './$types';
import { handleCompanionRequest } from '#lib/server/companion-route.ts';

export const POST: RequestHandler = ({ request, getClientAddress }) =>
	handleCompanionRequest('layout', request, getClientAddress);
