/**
 * `POST /api/circuitikz` — convert a CircuiTikZ environment to schemd through
 * `@schemd/circuitikz`, preserving topology.
 *
 * Body: `{ tex }`. Answers `501 unavailable` until `@schemd/circuitikz` is
 * published and installed.
 */
import type { RequestHandler } from './$types';
import { handleCompanionRequest } from '#lib/server/companion-route.ts';

export const POST: RequestHandler = ({ request, getClientAddress }) =>
	handleCompanionRequest('circuitikz', request, getClientAddress);
