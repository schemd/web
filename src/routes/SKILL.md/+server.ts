import type { RequestHandler } from './$types';
import body from '#lib/server/ai-docs/SKILL.md?raw';

export const GET: RequestHandler = () =>
	new Response(body, {
		headers: {
			'content-type': 'text/markdown; charset=utf-8',
			'cache-control': 'public, max-age=3600'
		}
	});
