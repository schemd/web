import type { RequestHandler } from './$types';
import { sitemap } from '#lib/server/sitemap.ts';
export const GET: RequestHandler = ({ url, params }) => sitemap(url.origin, params.section);
