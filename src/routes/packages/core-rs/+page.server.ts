import { guide } from '#lib/server/rust-guide.ts';
import type { PageServerLoad } from './$types';
export const load: PageServerLoad = ({ url }) => guide(undefined, url.searchParams.get('example'));
