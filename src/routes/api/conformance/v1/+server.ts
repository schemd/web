import { json } from '@sveltejs/kit';
import { reference } from '#lib/server/runtime-contract.ts';
export function GET() {
	return json(reference(), {
		headers: { 'cache-control': 'public, max-age=300, must-revalidate' }
	});
}
